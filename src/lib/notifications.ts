import "server-only";
import { RETURN_COURIER_LABELS } from "./constants";
import { isEmailConfigured, sendEmail } from "./email/send";
import {
  buyerOrderDeliveredEmail,
  buyerOrderSentEmail,
  buyerRefundCompletedEmail,
  buyerRefundStartedEmail,
  buyerReturnRequestedEmail,
  sellerOrderPaidEmail,
  sellerProblemReportedEmail,
  sellerReturnSentEmail,
  type EmailItem,
} from "./email/templates";
import { AUTO_RELEASE_DAYS, supabaseSecretKey } from "./payments/config";
import { createAdminClient } from "./supabase/admin";
import type { ReturnCourier } from "./types";

// Order emails. Each one is "best effort": if email is not set up or a send
// fails, the order carries on and the person still sees everything in U7.
// Uses the secret key because login emails are private (auth.users).

function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "") || "https://u7.skobprince.workers.dev";
}

function ready() {
  return isEmailConfigured() && supabaseSecretKey().length > 0;
}

async function loginEmail(userId: string | null): Promise<string | null> {
  if (!userId) return null;
  const { data } = await createAdminClient().auth.admin.getUserById(userId);
  return data?.user?.email ?? null;
}

type ItemRow = { product_name: string; quantity: number; size: string | null; colour: string | null; line_total: number };
const toItems = (rows: ItemRow[] | null): EmailItem[] =>
  (rows ?? []).map((r) => ({
    name: r.product_name,
    quantity: r.quantity,
    size: r.size ?? null,
    colour: r.colour ?? null,
    lineTotal: Number(r.line_total),
  }));

/** Tells each seller in a newly paid checkout about their order. */
export async function notifySellersOrderPaid(paymentReference: string) {
  if (!ready()) return;
  try {
    const admin = createAdminClient();
    const { data: orders } = await admin
      .from("orders")
      .select(
        "id, reference, customer_name, customer_phone, delivery_preference, delivery_location, payout_amount, seller:sellers(business_name, email, user_id), items:order_items(*), payments!inner(reference)",
      )
      .eq("payments.reference", paymentReference)
      .eq("escrow_status", "held");

    for (const o of orders ?? []) {
      const seller = o.seller as unknown as { business_name: string; email: string | null; user_id: string | null } | null;
      if (!seller) continue;
      // The business email if the seller gave one, otherwise their login email.
      const to = seller.email || (await loginEmail(seller.user_id));
      if (!to) continue;
      const mail = sellerOrderPaidEmail({
        businessName: seller.business_name,
        reference: o.reference,
        customerName: o.customer_name,
        customerPhone: o.customer_phone,
        delivery: o.delivery_preference,
        location: o.delivery_location,
        items: toItems(o.items as ItemRow[]),
        payoutAmount: o.payout_amount === null ? null : Number(o.payout_amount),
        url: `${siteUrl()}/seller/orders/${o.id}`,
      });
      await sendEmail({ to, ...mail });
    }
  } catch (error) {
    console.error("notifySellersOrderPaid failed", error);
  }
}

async function loadForBuyer(orderId: string) {
  const { data } = await createAdminClient()
    .from("orders")
    .select(
      "id, reference, customer_id, customer_name, delivery_preference, courier, courier_name, courier_phone, tracking_number, pickup_point, expected_delivery, seller:sellers(business_name, email)",
    )
    .eq("id", orderId)
    .maybeSingle();
  return data;
}

/** Tells the buyer their order was sent (or is ready for pickup). */
export async function notifyBuyerOrderSent(orderId: string) {
  if (!ready()) return;
  try {
    const o = await loadForBuyer(orderId);
    const to = await loginEmail(o?.customer_id ?? null);
    if (!o || !to) return;
    const seller = o.seller as unknown as { business_name: string; email: string | null } | null;
    const mail = buyerOrderSentEmail({
      customerName: o.customer_name,
      reference: o.reference,
      sellerName: seller?.business_name ?? "The seller",
      courier: o.courier,
      courierName: o.courier_name,
      courierPhone: o.courier_phone,
      trackingNumber: o.tracking_number,
      pickupPoint: o.pickup_point,
      expectedDelivery: o.expected_delivery,
      url: `${siteUrl()}/account/orders/${o.id}`,
    });
    await sendEmail({ to, ...mail, replyTo: seller?.email });
  } catch (error) {
    console.error("notifyBuyerOrderSent failed", error);
  }
}

/** Tells the buyer the seller marked the order delivered with their code. */
export async function notifyBuyerOrderDelivered(orderId: string) {
  if (!ready()) return;
  try {
    const o = await loadForBuyer(orderId);
    const to = await loginEmail(o?.customer_id ?? null);
    if (!o || !to) return;
    const seller = o.seller as unknown as { business_name: string; email: string | null } | null;
    const mail = buyerOrderDeliveredEmail({
      customerName: o.customer_name,
      reference: o.reference,
      sellerName: seller?.business_name ?? "The seller",
      pickup: o.delivery_preference === "pickup",
      autoReleaseDays: AUTO_RELEASE_DAYS,
      url: `${siteUrl()}/account/orders/${o.id}`,
    });
    await sendEmail({ to, ...mail, replyTo: seller?.email });
  } catch (error) {
    console.error("notifyBuyerOrderDelivered failed", error);
  }
}

async function loadRefund(orderId: string) {
  const { data } = await createAdminClient()
    .from("orders")
    .select("id, reference, customer_id, customer_name, total, refund_reference")
    .eq("id", orderId)
    .maybeSingle();
  return data;
}

/** Tells the buyer their refund has been sent to Paystack. */
export async function notifyBuyerRefundStarted(orderId: string) {
  if (!ready()) return;
  try {
    const o = await loadRefund(orderId);
    const to = await loginEmail(o?.customer_id ?? null);
    if (!o || !to) return;
    await sendEmail({
      to,
      ...buyerRefundStartedEmail({
        customerName: o.customer_name,
        reference: o.reference,
        amount: Number(o.total),
        url: `${siteUrl()}/account/orders/${o.id}`,
      }),
    });
  } catch (error) {
    console.error("notifyBuyerRefundStarted failed", error);
  }
}

/** Tells the buyer Paystack has returned the money. */
export async function notifyBuyerRefundCompleted(orderId: string) {
  if (!ready()) return;
  try {
    const o = await loadRefund(orderId);
    const to = await loginEmail(o?.customer_id ?? null);
    if (!o || !to) return;
    await sendEmail({
      to,
      ...buyerRefundCompletedEmail({
        customerName: o.customer_name,
        reference: o.reference,
        amount: Number(o.total),
        refundId: o.refund_reference,
        url: `${siteUrl()}/account/orders/${o.id}`,
      }),
    });
  } catch (error) {
    console.error("notifyBuyerRefundCompleted failed", error);
  }
}

async function loadForSeller(orderId: string) {
  const { data } = await createAdminClient()
    .from("orders")
    .select(
      "id, reference, customer_id, customer_name, dispute_reason, return_address, return_instructions, return_courier, return_tracking, seller:sellers(business_name, email, user_id)",
    )
    .eq("id", orderId)
    .maybeSingle();
  return data;
}

async function sellerEmail(seller: { email: string | null; user_id: string | null } | null) {
  return seller?.email || (await loginEmail(seller?.user_id ?? null));
}

/** Tells the seller a buyer reported a problem (money is on hold). */
export async function notifySellerProblemReported(orderId: string) {
  if (!ready()) return;
  try {
    const o = await loadForSeller(orderId);
    const seller = o?.seller as unknown as { business_name: string; email: string | null; user_id: string | null } | null;
    const to = await sellerEmail(seller);
    if (!o || !seller || !to) return;
    await sendEmail({
      to,
      ...sellerProblemReportedEmail({
        businessName: seller.business_name,
        reference: o.reference,
        customerName: o.customer_name,
        reason: o.dispute_reason ?? "",
        url: `${siteUrl()}/seller/orders/${o.id}`,
      }),
    });
  } catch (error) {
    console.error("notifySellerProblemReported failed", error);
  }
}

/** Tells the buyer where to send the item back. */
export async function notifyBuyerReturnRequested(orderId: string) {
  if (!ready()) return;
  try {
    const o = await loadForSeller(orderId);
    const seller = o?.seller as unknown as { business_name: string; email: string | null } | null;
    const to = await loginEmail(o?.customer_id ?? null);
    if (!o || !to || !o.return_address) return;
    await sendEmail({
      to,
      ...buyerReturnRequestedEmail({
        customerName: o.customer_name,
        reference: o.reference,
        sellerName: seller?.business_name ?? "The seller",
        address: o.return_address,
        instructions: o.return_instructions,
        url: `${siteUrl()}/account/orders/${o.id}`,
      }),
      replyTo: seller?.email,
    });
  } catch (error) {
    console.error("notifyBuyerReturnRequested failed", error);
  }
}

/** Tells the seller the buyer has sent the item back. */
export async function notifySellerReturnSent(orderId: string) {
  if (!ready()) return;
  try {
    const o = await loadForSeller(orderId);
    const seller = o?.seller as unknown as { business_name: string; email: string | null; user_id: string | null } | null;
    const to = await sellerEmail(seller);
    if (!o || !seller || !to) return;
    await sendEmail({
      to,
      ...sellerReturnSentEmail({
        businessName: seller.business_name,
        reference: o.reference,
        customerName: o.customer_name,
        courier: o.return_courier ? RETURN_COURIER_LABELS[o.return_courier as ReturnCourier] : "Not given",
        tracking: o.return_tracking,
        url: `${siteUrl()}/seller/orders/${o.id}`,
      }),
    });
  } catch (error) {
    console.error("notifySellerReturnSent failed", error);
  }
}
