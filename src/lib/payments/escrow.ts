import "server-only";
import { notifyBuyerRefundCompleted, notifyBuyerRefundStarted, notifySellersOrderPaid } from "../notifications";
import { createAdminClient } from "../supabase/admin";
import {
  PaystackError,
  fetchRefund,
  initiateTransfer,
  refundTransaction,
  toPesewas,
  verifyTransaction,
} from "./paystack";

// Every money step goes through a database function that only the server
// (secret key) may call, and each step is safe to repeat: Paystack can send
// the same webhook more than once, and the scheduled job retries failures.

export type PaymentCheck = "paid" | "pending" | "failed";

/**
 * Asks Paystack whether a payment succeeded and, if so, holds the money for
 * its orders. Never trusts the browser: the amount comes from Paystack.
 */
export async function confirmPayment(reference: string): Promise<PaymentCheck> {
  let tx;
  try {
    tx = await verifyTransaction(reference);
  } catch (error) {
    if (error instanceof PaystackError) return "pending";
    throw error;
  }
  if (tx.status !== "success") {
    return tx.status === "failed" || tx.status === "abandoned" || tx.status === "reversed" ? "failed" : "pending";
  }
  if (tx.currency !== "GHS") throw new Error(`Unexpected currency ${tx.currency} for ${reference}`);

  const admin = createAdminClient();
  const { data: newlyPaid, error } = await admin.rpc("mark_payment_paid", {
    p_reference: tx.reference,
    p_amount: tx.amount,
    p_fee: tx.fees ?? 0,
    p_channel: tx.channel,
  });
  if (error) throw new Error(`mark_payment_paid failed for ${reference}: ${error.message}`);

  // Email the sellers only the first time (Paystack can confirm more than once).
  if (newlyPaid === true) await notifySellersOrderPaid(tx.reference);

  // A late payment for an order that was already cancelled is refunded.
  const { data: refunds } = await admin
    .from("orders")
    .select("id, payments!inner(reference)")
    .eq("payments.reference", tx.reference)
    .eq("escrow_status", "refund_pending");
  for (const row of refunds ?? []) await processRefund(row.id as string);

  return "paid";
}

/** Sends a released order's money to the seller's Mobile Money wallet. */
export async function processPayout(orderId: string): Promise<void> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("claim_payout", { p_order_id: orderId });
  if (error) throw new Error(`claim_payout failed: ${error.message}`);
  const claim = (data as Array<{ order_reference: string; transfer_reference: string; recipient_code: string; amount: number }>)?.[0];
  if (!claim) return; // not due, already paid, or the seller has no payout account yet

  try {
    const transfer = await initiateTransfer({
      amount: toPesewas(Number(claim.amount)),
      recipient: claim.recipient_code,
      reference: claim.transfer_reference,
      reason: `U7 order ${claim.order_reference}`,
    });
    await admin.rpc("record_payout_result", {
      p_transfer_reference: claim.transfer_reference,
      p_status: transfer.status === "success" ? "paid" : transfer.status === "failed" ? "failed" : "processing",
      p_transfer_code: transfer.transfer_code,
      p_error: transfer.status === "otp" ? "Paystack asked for an OTP. Turn off OTP for transfers in Paystack settings." : null,
    });
  } catch (err) {
    await admin.rpc("record_payout_result", {
      p_transfer_reference: claim.transfer_reference,
      p_status: "failed",
      p_error: err instanceof Error ? err.message : "Transfer failed",
    });
  }
}

/** Refunds an order's full amount to the customer. */
export async function processRefund(orderId: string): Promise<void> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("claim_refund", { p_order_id: orderId });
  if (error) throw new Error(`claim_refund failed: ${error.message}`);
  const claim = (data as Array<{ payment_reference: string; amount: number }>)?.[0];
  if (!claim) return;

  try {
    const refund = await refundTransaction({ reference: claim.payment_reference, amount: toPesewas(Number(claim.amount)) });
    await admin.rpc("record_refund_result", {
      p_order_id: orderId,
      p_ok: true,
      p_refund_reference: String(refund.id),
      p_error: null,
    });
    await notifyBuyerRefundStarted(orderId);
  } catch (err) {
    await admin.rpc("record_refund_result", {
      p_order_id: orderId,
      p_ok: false,
      p_refund_reference: null,
      p_error: err instanceof Error ? err.message : "Refund failed",
    });
  }
}

/**
 * Runs every few minutes (Cloudflare cron): releases orders 3 days after
 * delivery, cancels unpaid orders, re-checks recent unpaid payments with
 * Paystack, and retries payouts and refunds.
 */
export async function runScheduledJobs() {
  const admin = createAdminClient();
  const summary = { released: 0, cancelled: 0, confirmed: 0, payouts: 0, refunds: 0 };

  // Catch payments whose webhook was missed.
  const since = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const { data: pending } = await admin
    .from("payments")
    .select("reference")
    .eq("status", "pending")
    .gte("created_at", since)
    .lte("created_at", new Date(Date.now() - 5 * 60 * 1000).toISOString())
    .limit(20);
  for (const p of pending ?? []) {
    if ((await confirmPayment(p.reference as string)) === "paid") summary.confirmed++;
  }

  const { data: maint, error } = await admin.rpc("run_escrow_maintenance");
  if (error) throw new Error(`run_escrow_maintenance failed: ${error.message}`);
  const row = (maint as Array<{ released: number; cancelled: number }>)?.[0];
  summary.released = row?.released ?? 0;
  summary.cancelled = row?.cancelled ?? 0;

  const { data: payouts } = await admin
    .from("orders")
    .select("id")
    .eq("escrow_status", "released")
    .in("payout_status", ["pending", "failed", "waiting_for_account"])
    .lt("payout_attempts", 5)
    .limit(25);
  for (const o of payouts ?? []) {
    await processPayout(o.id as string);
    summary.payouts++;
  }

  // Refunds that Paystack said failed wait for an admin to retry them.
  const { data: refunds } = await admin
    .from("orders")
    .select("id")
    .eq("escrow_status", "refund_pending")
    .or("refund_status.is.null,refund_status.neq.failed")
    .limit(25);
  for (const o of refunds ?? []) {
    await processRefund(o.id as string);
    summary.refunds++;
  }

  // Catch refund results whose webhook was missed.
  const { data: waiting } = await admin
    .from("orders")
    .select("refund_reference")
    .eq("escrow_status", "refunded")
    .eq("refund_status", "requested")
    .lt("refunded_at", new Date(Date.now() - 30 * 60 * 1000).toISOString())
    .not("refund_reference", "is", null)
    .limit(20);
  for (const o of waiting ?? []) await checkRefund(o.refund_reference as string);

  return summary;
}

/**
 * Asks Paystack for a refund's status and records it when it is final:
 * "processed" (money returned to the buyer) or "failed" (U7 must retry).
 */
export async function checkRefund(refundReference: string): Promise<void> {
  let info;
  try {
    info = await fetchRefund(refundReference);
  } catch {
    return; // not a refund we know, or Paystack unavailable: try again later
  }
  const status = info.status === "processed" ? "processed" : info.status === "failed" ? "failed" : null;
  if (!status) return;

  const { data: orderId, error } = await createAdminClient().rpc("record_refund_outcome", {
    p_refund_reference: String(info.id),
    p_status: status,
    p_note: status === "processed" ? `Paystack refund ${info.id}` : "Paystack could not complete the refund",
  });
  if (error) throw new Error(`record_refund_outcome failed: ${error.message}`);
  if (status === "processed" && typeof orderId === "string") await notifyBuyerRefundCompleted(orderId);
}

/** Called from Paystack webhooks about transfers to sellers. */
export async function recordTransferEvent(event: string, data: { reference?: string; transfer_code?: string; reason?: string }) {
  if (!data.reference) return;
  const status = event === "transfer.success" ? "paid" : "failed";
  const admin = createAdminClient();
  await admin.rpc("record_payout_result", {
    p_transfer_reference: data.reference,
    p_status: status,
    p_transfer_code: data.transfer_code ?? null,
    p_error: status === "failed" ? `Paystack: ${event}` : null,
  });
}
