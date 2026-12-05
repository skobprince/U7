"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireViewer, type Viewer } from "@/lib/auth";
import {
  DOCUMENT_MIME_TYPES,
  MAX_DOCUMENT_BYTES,
  PRODUCT_IMAGE_BUCKET,
  SELLER_DOCUMENT_BUCKET,
  SELLER_DOCUMENT_LABELS,
} from "@/lib/constants";
import { valuesFrom, type FormState } from "@/lib/form-state";
import { SUPABASE_URL } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { OrderStatus, SellerDocumentType } from "@/lib/types";
import {
  UUID_PATTERN,
  formToObject,
  validateProduct,
  validateSellerProfile,
  type ProductFormData,
  type SellerProfileData,
} from "@/lib/validation";

async function requireSeller(): Promise<Viewer & { seller: NonNullable<Viewer["seller"]> }> {
  const viewer = await requireViewer("/seller");
  if (!viewer.seller) redirect("/seller/profile");
  return viewer as Viewer & { seller: NonNullable<Viewer["seller"]> };
}

/** Photos must live in the seller's own folder in Supabase Storage. */
function imagePrefixFor(userId: string) {
  return `${SUPABASE_URL}/storage/v1/object/public/${PRODUCT_IMAGE_BUCKET}/${userId}/`;
}

// ---------------------------------------------------------------------------
// Seller profile
// ---------------------------------------------------------------------------
export async function saveSellerProfileAction(
  _prev: FormState<keyof SellerProfileData>,
  formData: FormData,
): Promise<FormState<keyof SellerProfileData>> {
  const viewer = await requireViewer("/seller/profile");
  const values = valuesFrom(formData);
  const result = validateSellerProfile(formToObject(formData));
  if (!result.ok) {
    return { status: "error", message: "Please fix the highlighted fields.", errors: result.errors, values };
  }

  const d = result.data;
  const row = {
    business_name: d.businessName,
    description: d.description,
    phone: d.phone,
    whatsapp: d.whatsapp,
    email: d.email,
    region: d.region,
    city: d.city,
    area: d.area,
  };

  const supabase = await createClient();
  const { error } = viewer.seller
    ? await supabase.from("sellers").update(row).eq("id", viewer.seller.id)
    : await supabase.from("sellers").insert({ ...row, user_id: viewer.userId });

  if (error) {
    console.error("save seller profile failed", error);
    return { status: "error", message: "We could not save your profile. Please try again.", values };
  }

  revalidatePath("/", "layout");
  redirect(viewer.seller ? "/seller?saved=profile" : "/seller?saved=new");
}

export async function requestVerificationAction() {
  await requireSeller();
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_seller_verification");
  if (error) {
    redirect(error.message.includes("registration") ? "/seller?error=documents" : "/seller?error=verification");
  }
  revalidatePath("/seller");
  redirect("/seller?saved=verification");
}

// ---------------------------------------------------------------------------
// Business documents (private, for verification)
// ---------------------------------------------------------------------------
export type AddDocumentResult = { ok: true } | { ok: false; message: string };

/**
 * Records a document the seller has just uploaded to their own folder in the
 * private `seller-documents` bucket. The database also checks that the file
 * exists in that folder.
 */
export async function addSellerDocumentAction(input: {
  docType: string;
  path: string;
  fileName: string;
  mimeType: string;
  size: number;
}): Promise<AddDocumentResult> {
  const viewer = await requireViewer("/seller/profile");
  if (!viewer.seller) return { ok: false, message: "Save your seller profile first." };

  const docType = input.docType as SellerDocumentType;
  const ext = DOCUMENT_MIME_TYPES[input.mimeType];
  const pathPattern = new RegExp(`^${viewer.userId}/[0-9a-f-]{36}\\.(pdf|jpg|png|webp)$`);
  const fileName = String(input.fileName ?? "")
    .replace(/[\u0000-\u001f\\/]/g, "")
    .trim()
    .slice(0, 200);
  if (
    !(docType in SELLER_DOCUMENT_LABELS) ||
    !ext ||
    !pathPattern.test(input.path) ||
    !input.path.endsWith(`.${ext}`) ||
    !Number.isInteger(input.size) ||
    input.size <= 0 ||
    input.size > MAX_DOCUMENT_BYTES
  ) {
    return { ok: false, message: "This file could not be added. Please try again." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("seller_documents").insert({
    seller_id: viewer.seller.id,
    doc_type: docType,
    file_path: input.path,
    file_name: fileName || `document.${ext}`,
    mime_type: input.mimeType,
    size_bytes: input.size,
  });
  if (error) {
    console.error("add seller document failed", error);
    await supabase.storage.from(SELLER_DOCUMENT_BUCKET).remove([input.path]);
    return {
      ok: false,
      message: error.message.includes("up to 10")
        ? "You can upload up to 10 documents. Remove one first."
        : "This file could not be saved. Please try again.",
    };
  }

  revalidatePath("/seller/profile");
  revalidatePath("/seller");
  return { ok: true };
}

export async function deleteSellerDocumentAction(formData: FormData) {
  const viewer = await requireSeller();
  const documentId = String(formData.get("documentId") ?? "");
  if (!UUID_PATTERN.test(documentId)) redirect("/seller/profile?error=document#documents");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("seller_documents")
    .delete()
    .eq("id", documentId)
    .eq("seller_id", viewer.seller.id)
    .select("file_path");
  if (error || !data?.length) redirect("/seller/profile?error=document#documents");

  await supabase.storage.from(SELLER_DOCUMENT_BUCKET).remove([data[0].file_path as string]);

  revalidatePath("/seller/profile");
  revalidatePath("/seller");
  redirect("/seller/profile?saved=document-removed#documents");
}

// ---------------------------------------------------------------------------
// Product listings
// ---------------------------------------------------------------------------
export async function saveProductAction(
  _prev: FormState<keyof ProductFormData>,
  formData: FormData,
): Promise<FormState<keyof ProductFormData>> {
  const viewer = await requireSeller();
  const values = valuesFrom(formData);
  const productId = String(formData.get("productId") ?? "");
  if (productId && !UUID_PATTERN.test(productId)) {
    return { status: "error", message: "This listing could not be found.", values };
  }

  const result = validateProduct(formToObject(formData), imagePrefixFor(viewer.userId));
  if (!result.ok) {
    return { status: "error", message: "Please fix the highlighted fields.", errors: result.errors, values };
  }

  const d = result.data;
  const row = {
    name: d.name,
    description: d.description,
    price: d.price,
    category_slug: d.categorySlug,
    images: d.images,
    stock_status: d.stockStatus,
    offers_delivery: d.offersDelivery,
    delivery_fee: d.deliveryFee,
    delivery_areas: d.deliveryAreas,
    delivery_time: d.deliveryTime,
    offers_pickup: d.offersPickup,
    pickup_location: d.pickupLocation,
  };

  const supabase = await createClient();
  if (productId) {
    const { data, error } = await supabase
      .from("products")
      .update(row)
      .eq("id", productId)
      .eq("seller_id", viewer.seller.id)
      .select("id");
    if (error || !data?.length) {
      if (error) console.error("update product failed", error);
      return { status: "error", message: "We could not save this listing. Please try again.", values };
    }
  } else {
    const { error } = await supabase.from("products").insert({ ...row, seller_id: viewer.seller.id });
    if (error) {
      console.error("insert product failed", error);
      return { status: "error", message: "We could not add this listing. Please try again.", values };
    }
  }

  revalidatePath("/", "layout");
  redirect(`/seller?saved=${productId ? "product" : "new-product"}`);
}

export async function deleteProductAction(formData: FormData) {
  const viewer = await requireSeller();
  const productId = String(formData.get("productId") ?? "");
  if (!UUID_PATTERN.test(productId)) redirect("/seller?error=delete");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .delete()
    .eq("id", productId)
    .eq("seller_id", viewer.seller.id)
    .select("images");
  if (error || !data?.length) redirect("/seller?error=delete");

  // Best effort: remove the listing's photos from storage.
  const prefix = imagePrefixFor(viewer.userId);
  const paths = ((data[0].images as string[]) ?? [])
    .filter((url) => url.startsWith(prefix))
    .map((url) => `${viewer.userId}/${url.slice(prefix.length)}`);
  if (paths.length > 0) await supabase.storage.from(PRODUCT_IMAGE_BUCKET).remove(paths);

  revalidatePath("/", "layout");
  redirect("/seller?saved=deleted");
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------
const ORDER_STATUSES: OrderStatus[] = ["new", "confirmed", "completed", "cancelled"];

export async function updateOrderStatusAction(formData: FormData) {
  const viewer = await requireSeller();
  const orderId = String(formData.get("orderId") ?? "");
  const status = String(formData.get("status") ?? "") as OrderStatus;
  if (!UUID_PATTERN.test(orderId) || !ORDER_STATUSES.includes(status)) redirect("/seller?error=order");

  const supabase = await createClient();
  const { error } = await supabase
    .from("orders")
    .update({ status })
    .eq("id", orderId)
    .eq("seller_id", viewer.seller.id);
  if (error) redirect("/seller?error=order");

  revalidatePath("/seller");
  redirect("/seller?saved=order#orders");
}
