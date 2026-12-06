"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { isPaymentsConfigured } from "@/lib/payments/config";
import { processPayout, processRefund } from "@/lib/payments/escrow";
import { createClient } from "@/lib/supabase/server";
import { UUID_PATTERN } from "@/lib/validation";

// Every admin action checks requireAdmin() here AND is_admin() inside the
// database function, so a non-admin cannot use them even by calling the API.

export async function reviewSellerAction(formData: FormData) {
  await requireAdmin();
  const sellerId = String(formData.get("sellerId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);
  if (!UUID_PATTERN.test(sellerId) || !["approve", "reject"].includes(decision)) {
    redirect("/admin?error=1");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_review_seller", {
    p_seller_id: sellerId,
    p_approve: decision === "approve",
    p_note: note || null,
  });
  if (error) redirect("/admin?error=1");

  revalidatePath("/", "layout");
  redirect(`/admin?done=${decision === "approve" ? "approved" : "rejected"}`);
}

export async function setProductHiddenAction(formData: FormData) {
  await requireAdmin();
  const productId = String(formData.get("productId") ?? "");
  const hidden = formData.get("hidden") === "true";
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);
  if (!UUID_PATTERN.test(productId)) redirect("/admin?tab=listings&error=1");

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_product_hidden", {
    p_product_id: productId,
    p_hidden: hidden,
    p_reason: reason || null,
  });
  if (error) redirect("/admin?tab=listings&error=1");

  revalidatePath("/", "layout");
  redirect(`/admin?tab=listings&done=${hidden ? "hidden" : "shown"}`);
}

// ---------------------------------------------------------------------------
// Escrow: release money to the seller or refund the customer.
// ---------------------------------------------------------------------------
export async function resolveOrderAction(formData: FormData) {
  await requireAdmin();
  const orderId = String(formData.get("orderId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);
  if (!UUID_PATTERN.test(orderId) || !["release", "refund"].includes(decision)) {
    redirect("/admin?tab=payments&error=1");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_resolve_order", {
    p_order_id: orderId,
    p_release: decision === "release",
    p_note: note || null,
  });
  if (error) redirect("/admin?tab=payments&error=1");

  if (isPaymentsConfigured()) {
    try {
      if (decision === "release") await processPayout(orderId);
      else await processRefund(orderId);
    } catch (err) {
      console.error("admin resolve follow-up failed", err);
    }
  }
  revalidatePath("/admin");
  redirect(`/admin?tab=payments&done=${decision === "release" ? "released" : "refunded"}`);
}

/** Tries a failed payout or refund again now instead of waiting for the scheduled job. */
export async function retryMoneyAction(formData: FormData) {
  await requireAdmin();
  const orderId = String(formData.get("orderId") ?? "");
  const kind = String(formData.get("kind") ?? "");
  if (!UUID_PATTERN.test(orderId) || !["payout", "refund"].includes(kind) || !isPaymentsConfigured()) {
    redirect("/admin?tab=payments&error=1");
  }
  try {
    if (kind === "payout") await processPayout(orderId);
    else await processRefund(orderId);
  } catch (err) {
    console.error("retry failed", err);
    redirect("/admin?tab=payments&error=1");
  }
  revalidatePath("/admin");
  redirect("/admin?tab=payments&done=retried");
}
