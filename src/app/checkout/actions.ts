"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { groupCartBySeller, type CartLine } from "@/lib/cart";
import { MAX_CART_QUANTITY } from "@/lib/constants";
import { getDemoProductsByIds } from "@/lib/data/catalog";
import { valuesFrom } from "@/lib/form-state";
import { isPaymentsConfigured } from "@/lib/payments/config";
import { initializeTransaction, toPesewas } from "@/lib/payments/paystack";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { DeliveryPreference, PlacedOrder } from "@/lib/types";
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
    };

type RequestedItem = { productId: string; quantity: number; size: string | null; colour: string | null };

function optionValue(value: unknown): string | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || value.length > 30) return undefined; // invalid
  return value;
}

function parseItems(raw: FormDataEntryValue | null): RequestedItem[] | null {
  if (typeof raw !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > 50) return null;
    const items = parsed.map((item) => ({
      productId: String(item?.productId ?? ""),
      quantity: Number(item?.quantity),
      size: optionValue(item?.size),
      colour: optionValue(item?.colour),
    }));
    const valid = items.every(
      (i) =>
        UUID_PATTERN.test(i.productId) &&
        Number.isInteger(i.quantity) &&
        i.quantity >= 1 &&
        i.quantity <= MAX_CART_QUANTITY &&
        i.size !== undefined &&
        i.colour !== undefined,
    );
    return valid ? (items as RequestedItem[]) : null;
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
      const sizeOk = p.sizes.length > 0 ? item.size !== null && p.sizes.includes(item.size) : item.size === null;
      const colourOk = p.colours.length > 0 ? item.colour !== null && p.colours.includes(item.colour) : item.colour === null;
      if (!sizeOk || !colourOk) {
        return { status: "error", message: `Please choose an available size and colour for "${p.name}".`, values };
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
        size: item.size,
        colour: item.colour,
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
    };
  }

  // ---- Live: create unpaid orders, then send the customer to Paystack -------
  const viewer = await getViewer();
  if (!viewer) {
    return { status: "error", message: "Please sign in to pay for your order.", values };
  }
  if (!isPaymentsConfigured()) {
    return { status: "error", message: "Payments are not available yet. Please try again later.", values };
  }

  const supabase = await createClient();
  const { data: rows, error } = await supabase.rpc("start_checkout", {
    p_customer_name: data.customerName,
    p_customer_phone: data.customerPhone,
    p_delivery_location: data.deliveryLocation,
    p_delivery_preference: data.deliveryPreference,
    p_notes: data.notes,
    p_items: items.map((i) => ({ product_id: i.productId, quantity: i.quantity, size: i.size, colour: i.colour })),
  });

  if (error) {
    // 22023 = a friendly validation message raised by start_checkout().
    const message =
      error.code === "22023" ? error.message : "We could not start your payment. Please try again.";
    if (error.code !== "22023") console.error("start_checkout failed", error);
    return { status: "error", message, values };
  }

  const payment = (rows as Array<{ payment_reference: string; amount: number }>)?.[0];
  const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";
  let paystackUrl: string;
  try {
    const tx = await initializeTransaction({
      email: viewer.email,
      amount: toPesewas(Number(payment.amount)),
      reference: payment.payment_reference,
      callbackUrl: `${origin}/checkout/paid`,
      metadata: { customer_id: viewer.userId },
    });
    paystackUrl = tx.authorization_url;
  } catch (err) {
    console.error("Paystack initialize failed", err);
    return {
      status: "error",
      message: "We could not connect to the payment service. Please try again in a moment.",
      values,
    };
  }

  redirect(paystackUrl);
}
