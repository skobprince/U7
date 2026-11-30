"use server";

import { groupCartBySeller, type CartLine } from "@/lib/cart";
import { MAX_CART_QUANTITY } from "@/lib/constants";
import { getDemoProductsByIds } from "@/lib/data/catalog";
import { valuesFrom } from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { DeliveryPreference, PaymentMethod, PlacedOrder } from "@/lib/types";
import { UUID_PATTERN, formToObject, validateCheckout, type CheckoutData } from "@/lib/validation";

export type CheckoutFields = keyof CheckoutData | "items";

export type CheckoutState =
  | {
      status: "idle" | "error";
      message?: string;
      errors?: Partial<Record<CheckoutFields, string>>;
      values?: Record<string, string>;
    }
  | {
      status: "success";
      demo: boolean;
      orders: PlacedOrder[];
      deliveryPreference: DeliveryPreference;
      paymentMethod: PaymentMethod;
    };

type RequestedItem = { productId: string; quantity: number };

function parseItems(raw: FormDataEntryValue | null): RequestedItem[] | null {
  if (typeof raw !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > 50) return null;
    const items = parsed.map((item) => ({
      productId: String(item?.productId ?? ""),
      quantity: Number(item?.quantity),
    }));
    const valid = items.every(
      (i) =>
        UUID_PATTERN.test(i.productId) &&
        Number.isInteger(i.quantity) &&
        i.quantity >= 1 &&
        i.quantity <= MAX_CART_QUANTITY,
    );
    return valid ? items : null;
  } catch {
    return null;
  }
}

export async function placeOrderAction(
  _prev: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  const values = valuesFrom(formData);
  delete values.items;

  const items = parseItems(formData.get("items"));
  if (!items) {
    return { status: "error", message: "Your cart is empty or could not be read. Please refresh the page.", values };
  }

  const result = validateCheckout(formToObject(formData));
  if (!result.ok) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      errors: result.errors,
      values,
    };
  }
  const data = result.data;

  // ---- Demo mode: check against sample data, save nothing -------------------
  if (!isSupabaseConfigured()) {
    const products = getDemoProductsByIds(items.map((i) => i.productId));
    const lines: CartLine[] = [];
    for (const item of items) {
      const p = products.find((x) => x.id === item.productId);
      if (!p || p.stockStatus === "out_of_stock") {
        return { status: "error", message: "One or more items are no longer available. Please check your cart.", values };
      }
      if (data.deliveryPreference === "delivery" && !p.offersDelivery) {
        return { status: "error", message: `"${p.name}" is pickup only. Choose pickup or remove it.`, values };
      }
      if (data.deliveryPreference === "pickup" && !p.offersPickup) {
        return { status: "error", message: `"${p.name}" is delivery only. Choose delivery or remove it.`, values };
      }
      lines.push({
        productId: p.id,
        quantity: item.quantity,
        name: p.name,
        price: p.price,
        image: p.images[0] ?? null,
        categorySlug: p.categorySlug,
        sellerId: p.sellerId,
        sellerName: p.seller.businessName,
        offersDelivery: p.offersDelivery,
        offersPickup: p.offersPickup,
        deliveryFee: p.deliveryFee,
      });
    }

    const orders = groupCartBySeller(lines, data.deliveryPreference).map((group, index) => ({
      reference: `DEMO-${String(index + 1).padStart(3, "0")}`,
      sellerId: group.sellerId,
      sellerName: group.sellerName,
      sellerPhone: products.find((p) => p.sellerId === group.sellerId)!.seller.phone,
      subtotal: group.subtotal,
      deliveryFee: group.deliveryFee,
      total: group.total,
    }));

    return {
      status: "success",
      demo: true,
      orders,
      deliveryPreference: data.deliveryPreference,
      paymentMethod: data.paymentMethod,
    };
  }

  // ---- Live: the database checks prices and stock, then saves the orders ----
  const supabase = await createClient();
  const { data: rows, error } = await supabase.rpc("place_order", {
    p_customer_name: data.customerName,
    p_customer_phone: data.customerPhone,
    p_delivery_location: data.deliveryLocation,
    p_delivery_preference: data.deliveryPreference,
    p_payment_method: data.paymentMethod,
    p_notes: data.notes,
    p_items: items.map((i) => ({ product_id: i.productId, quantity: i.quantity })),
  });

  if (error) {
    // 22023 = a friendly validation message raised by place_order().
    const message =
      error.code === "22023" ? error.message : "We could not send your order. Please try again.";
    if (error.code !== "22023") console.error("place_order failed", error);
    return { status: "error", message, values };
  }

  const orders: PlacedOrder[] = (rows ?? []).map((row: Record<string, unknown>) => ({
    reference: String(row.reference),
    sellerId: String(row.seller_id),
    sellerName: String(row.seller_name),
    sellerPhone: String(row.seller_phone),
    subtotal: Number(row.subtotal),
    deliveryFee: row.delivery_fee === null ? null : Number(row.delivery_fee),
    total: Number(row.total),
  }));

  return {
    status: "success",
    demo: false,
    orders,
    deliveryPreference: data.deliveryPreference,
    paymentMethod: data.paymentMethod,
  };
}
