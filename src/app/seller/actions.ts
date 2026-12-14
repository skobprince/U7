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
import { toLocalPhone } from "@/lib/format";
import { notifyBuyerOrderDelivered, notifyBuyerOrderSent, notifyBuyerReturnRequested } from "@/lib/notifications";
import { isPaymentsConfigured } from "@/lib/payments/config";
import { processRefund } from "@/lib/payments/escrow";
import { createMobileMoneyRecipient, listMobileMoneyProviders } from "@/lib/payments/paystack";
import { createAdminClient } from "@/lib/supabase/admin";
import { SUPABASE_URL } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { SellerDocumentType } from "@/lib/types";
import {
  UUID_PATTERN,
  formToObject,
  isValidGhanaPhone,
  normalizePhone,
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
    vat_registered: d.vatRegistered,
    vat_number: d.vatNumber,
  };

  const supabase = await createClient();
  const save = (values: Record<string, unknown>) =>
    viewer.seller
      ? supabase.from("sellers").update(values).eq("id", viewer.seller.id)
      : supabase.from("sellers").insert({ ...values, user_id: viewer.userId });
  let { error } = await save(row);
  // Before the VAT migration is run, save the rest of the profile without VAT.
  if (error?.code === "PGRST204") {
    const { vat_registered: _r, vat_number: _n, ...withoutVat } = row;
    void _r;
    void _n;
    ({ error } = await save(withoutVat));
  }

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
    sizes: d.sizes,
    colours: d.colours,
  };

  const supabase = await createClient();
  // Until the product-options migration is run, the sizes/colours columns do
  // not exist (PGRST204). Save without them rather than blocking sellers.
  const withoutOptions = () => {
    const { sizes: _sizes, colours: _colours, ...rest } = row;
    void _sizes;
    void _colours;
    return rest;
  };

  if (productId) {
    const update = (values: Record<string, unknown>) =>
      supabase.from("products").update(values).eq("id", productId).eq("seller_id", viewer.seller.id).select("id");
    let { data, error } = await update(row);
    if (error?.code === "PGRST204") ({ data, error } = await update(withoutOptions()));
    if (error || !data?.length) {
      if (error) console.error("update product failed", error);
      return { status: "error", message: "We could not save this listing. Please try again.", values };
    }
  } else {
    const insert = (values: Record<string, unknown>) =>
      supabase.from("products").insert({ ...values, seller_id: viewer.seller.id });
    let { error } = await insert(row);
    if (error?.code === "PGRST204") ({ error } = await insert(withoutOptions()));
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
// Orders (paid on U7 and held in escrow)
// ---------------------------------------------------------------------------
const ORDER_ACTIONS = ["confirm", "pack", "cancel"] as const;

function orderPage(orderId: string, query: string) {
  return `/seller/orders/${orderId}?${query}`;
}

export async function sellerOrderAction(formData: FormData) {
  await requireSeller();
  const orderId = String(formData.get("orderId") ?? "");
  const action = String(formData.get("action") ?? "") as (typeof ORDER_ACTIONS)[number];
  if (!UUID_PATTERN.test(orderId)) redirect("/seller?error=order#orders");
  if (!ORDER_ACTIONS.includes(action)) redirect(orderPage(orderId, "error=order"));

  const supabase = await createClient();
  const { error } = await supabase.rpc("seller_update_order", { p_order_id: orderId, p_action: action });
  if (error) redirect(orderPage(orderId, "error=order"));

  // A cancelled paid order is refunded to the customer straight away (the
  // scheduled job retries if Paystack is unavailable).
  if (action === "cancel" && isPaymentsConfigured()) {
    try {
      await processRefund(orderId);
    } catch (err) {
      console.error("refund after seller cancel failed", err);
    }
  }

  revalidatePath("/seller");
  revalidatePath(`/seller/orders/${orderId}`);
  redirect(orderPage(orderId, `saved=${action}`));
}

// ---------------------------------------------------------------------------
// Tracking: send the parcel, post updates, deliver with the buyer's code
// ---------------------------------------------------------------------------
export type TrackingFormState = { status: "idle" | "error"; message?: string };

const COURIERS = ["own_rider", "yango", "bolt", "stc", "vip", "ghana_post", "other", "pickup"];

export async function markSentAction(_prev: TrackingFormState, formData: FormData): Promise<TrackingFormState> {
  const viewer = await requireSeller();
  const orderId = String(formData.get("orderId") ?? "");
  if (!UUID_PATTERN.test(orderId)) return { status: "error", message: "This order could not be found." };

  const courier = String(formData.get("courier") ?? "");
  if (!COURIERS.includes(courier)) return { status: "error", message: "Choose how the parcel is travelling." };
  const field = (name: string, max: number) => String(formData.get(name) ?? "").trim().slice(0, max) || null;
  const phone = field("courierPhone", 20);
  if (phone && !isValidGhanaPhone(phone)) {
    return { status: "error", message: "Enter a valid Ghana phone number, for example 024 123 4567." };
  }
  const expected = field("expectedDelivery", 10);
  if (expected && !/^\d{4}-\d{2}-\d{2}$/.test(expected)) return { status: "error", message: "Choose a valid date." };
  const photo = field("photoPath", 200);
  if (photo && !photo.startsWith(`${viewer.userId}/`)) return { status: "error", message: "Please upload the photo again." };

  const supabase = await createClient();
  // Was it already sent? Then this is a correction: no new email to the buyer.
  const { data: before } = await supabase.from("orders").select("sent_at").eq("id", orderId).maybeSingle();
  const { error } = await supabase.rpc("seller_mark_sent", {
    p_order_id: orderId,
    p_courier: courier,
    p_courier_name: field("courierName", 80),
    p_courier_phone: phone ? normalizePhone(phone) : null,
    p_tracking_number: field("trackingNumber", 60),
    p_pickup_point: field("pickupPoint", 200),
    p_expected_delivery: expected,
    p_note: field("note", 500),
    p_photo_path: photo,
  });
  if (error) {
    return {
      status: "error",
      message: error.code === "22023" ? error.message : "We could not save the delivery details. Please try again.",
    };
  }
  if (!before?.sent_at) await notifyBuyerOrderSent(orderId);
  revalidatePath("/seller");
  revalidatePath(`/seller/orders/${orderId}`);
  redirect(orderPage(orderId, "saved=sent"));
}

export async function addTrackingNoteAction(formData: FormData) {
  await requireSeller();
  const orderId = String(formData.get("orderId") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  if (!UUID_PATTERN.test(orderId)) redirect("/seller?error=order#orders");
  const supabase = await createClient();
  const { error } = await supabase.rpc("seller_add_tracking_note", { p_order_id: orderId, p_note: note });
  if (error) redirect(orderPage(orderId, "error=note"));
  revalidatePath(`/seller/orders/${orderId}`);
  redirect(orderPage(orderId, "saved=note"));
}

export async function markDeliveredAction(_prev: TrackingFormState, formData: FormData): Promise<TrackingFormState> {
  await requireSeller();
  const orderId = String(formData.get("orderId") ?? "");
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!UUID_PATTERN.test(orderId)) return { status: "error", message: "This order could not be found." };
  if (!/^\d{4}$/.test(code)) return { status: "error", message: "Enter the 4-digit code from the buyer." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("seller_mark_delivered", { p_order_id: orderId, p_code: code });
  if (error) {
    return { status: "error", message: error.code === "22023" ? error.message : "Something went wrong. Please try again." };
  }
  if (data === "wrong") {
    return { status: "error", message: "That code is not right. Ask the buyer to check the code in their U7 order." };
  }
  if (data === "locked") {
    return {
      status: "error",
      message: "Too many wrong codes. The buyer must now tap \u201cI received my order\u201d in U7, or contact U7 support.",
    };
  }
  await notifyBuyerOrderDelivered(orderId);
  revalidatePath("/seller");
  revalidatePath(`/seller/orders/${orderId}`);
  redirect(orderPage(orderId, "saved=delivered"));
}

// ---------------------------------------------------------------------------
// Payout details (where U7 sends the seller's money)
// ---------------------------------------------------------------------------
export type PayoutFormState = { status: "idle" | "error" | "success"; message?: string };

export async function savePayoutAccountAction(_prev: PayoutFormState, formData: FormData): Promise<PayoutFormState> {
  const viewer = await requireSeller();
  if (!isPaymentsConfigured()) return { status: "error", message: "Payouts are not available yet." };

  const providerCode = String(formData.get("providerCode") ?? "").trim();
  const accountName = String(formData.get("accountName") ?? "").trim().slice(0, 100);
  const accountNumber = normalizePhone(String(formData.get("accountNumber") ?? "").trim());
  if (!providerCode) return { status: "error", message: "Choose your Mobile Money network." };
  if (accountName.length < 2) return { status: "error", message: "Enter the name on the Mobile Money account." };
  if (!isValidGhanaPhone(accountNumber)) return { status: "error", message: "Enter a valid Mobile Money number." };
  const localNumber = toLocalPhone(accountNumber);

  let providers;
  try {
    providers = await listMobileMoneyProviders();
  } catch {
    return { status: "error", message: "We could not reach the payment service. Please try again." };
  }
  const provider = providers.find((p) => p.code === providerCode);
  if (!provider) return { status: "error", message: "Choose your Mobile Money network." };

  let recipient;
  try {
    recipient = await createMobileMoneyRecipient({ name: accountName, accountNumber: localNumber, providerCode });
  } catch (err) {
    return {
      status: "error",
      message: `Paystack could not use this account: ${err instanceof Error ? err.message : "please check the details"}.`,
    };
  }

  // Written with the secret key: sellers cannot change payout details
  // directly, only through this check with Paystack.
  const { error } = await createAdminClient().from("seller_payout_accounts").upsert({
    seller_id: viewer.seller.id,
    provider_code: provider.code,
    provider_name: provider.name,
    account_number: localNumber,
    account_name: recipient.details?.account_name || accountName,
    recipient_code: recipient.recipient_code,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    console.error("save payout account failed", error);
    return { status: "error", message: "We could not save your payout details. Please try again." };
  }

  revalidatePath("/seller");
  revalidatePath("/seller/profile");
  return { status: "success", message: "Payout details saved. Released payments will be sent to this account." };
}

// ---------------------------------------------------------------------------
// Problems and returns
// ---------------------------------------------------------------------------
export async function sellerAcceptRefundAction(formData: FormData) {
  await requireSeller();
  const orderId = String(formData.get("orderId") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 500) || null;
  if (!UUID_PATTERN.test(orderId)) redirect("/seller?error=order#orders");

  const supabase = await createClient();
  const { error } = await supabase.rpc("seller_accept_refund", { p_order_id: orderId, p_note: note });
  if (error) redirect(orderPage(orderId, "error=order"));
  if (isPaymentsConfigured()) {
    try {
      await processRefund(orderId);
    } catch (err) {
      console.error("refund after seller agreed failed", err);
    }
  }
  revalidatePath("/seller");
  revalidatePath(`/seller/orders/${orderId}`);
  redirect(orderPage(orderId, "saved=refunded"));
}

export async function sellerRequestReturnAction(_prev: TrackingFormState, formData: FormData): Promise<TrackingFormState> {
  await requireSeller();
  const orderId = String(formData.get("orderId") ?? "");
  if (!UUID_PATTERN.test(orderId)) return { status: "error", message: "This order could not be found." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("seller_request_return", {
    p_order_id: orderId,
    p_address: String(formData.get("address") ?? "").trim(),
    p_instructions: String(formData.get("instructions") ?? "").trim() || null,
  });
  if (error) {
    return { status: "error", message: error.code === "22023" ? error.message : "We could not save this. Please try again." };
  }
  await notifyBuyerReturnRequested(orderId);
  revalidatePath(`/seller/orders/${orderId}`);
  redirect(orderPage(orderId, "saved=return-requested"));
}

export async function sellerConfirmReturnAction(_prev: TrackingFormState, formData: FormData): Promise<TrackingFormState> {
  await requireSeller();
  const orderId = String(formData.get("orderId") ?? "");
  const received = formData.get("received") === "yes";
  const note = String(formData.get("note") ?? "").trim() || null;
  if (!UUID_PATTERN.test(orderId)) return { status: "error", message: "This order could not be found." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("seller_confirm_return", { p_order_id: orderId, p_received: received, p_note: note });
  if (error) {
    return { status: "error", message: error.code === "22023" ? error.message : "We could not save this. Please try again." };
  }
  if (received && isPaymentsConfigured()) {
    try {
      await processRefund(orderId);
    } catch (err) {
      console.error("refund after return failed", err);
    }
  }
  revalidatePath("/seller");
  revalidatePath(`/seller/orders/${orderId}`);
  redirect(orderPage(orderId, received ? "saved=return-received" : "saved=return-problem"));
}
