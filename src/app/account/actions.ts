"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { valuesFrom, type FormState } from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";
import { isPaymentsConfigured } from "@/lib/payments/config";
import { processPayout } from "@/lib/payments/escrow";
import { UUID_PATTERN, isValidGhanaPhone, normalizePhone } from "@/lib/validation";

type ProfileFields = "fullName" | "phone";

export async function updateProfileAction(
  _prev: FormState<ProfileFields>,
  formData: FormData,
): Promise<FormState<ProfileFields>> {
  const viewer = await requireViewer("/account");
  const values = valuesFrom(formData);
  const fullName = String(formData.get("fullName") ?? "").trim();
  const phone = normalizePhone(String(formData.get("phone") ?? "").trim());

  const errors: Partial<Record<ProfileFields, string>> = {};
  if (fullName.length < 2 || fullName.length > 120) errors.fullName = "Enter your full name.";
  if (phone && !isValidGhanaPhone(phone)) errors.phone = "Enter a Ghana phone number, for example 024 123 4567.";
  if (Object.keys(errors).length > 0) return { status: "error", errors, values };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: fullName, phone: phone || null })
    .eq("id", viewer.userId);
  if (error) return { status: "error", message: "We could not save your details. Please try again.", values };

  revalidatePath("/", "layout");
  return { status: "success", message: "Your details have been saved.", values };
}

// ---------------------------------------------------------------------------
// Escrow: confirm receipt (releases the money) or report a problem.
// ---------------------------------------------------------------------------
export async function confirmReceivedAction(formData: FormData) {
  await requireViewer("/account");
  const orderId = String(formData.get("orderId") ?? "");
  if (!UUID_PATTERN.test(orderId)) redirect("/account?error=order");

  const supabase = await createClient();
  const { error } = await supabase.rpc("customer_confirm_received", { p_order_id: orderId });
  if (error) redirect("/account?error=order");

  // Pay the seller now. If it fails, the scheduled job retries it.
  if (isPaymentsConfigured()) {
    try {
      await processPayout(orderId);
    } catch (err) {
      console.error("payout after confirmation failed", err);
    }
  }
  revalidatePath("/account");
  redirect("/account?done=received");
}

export async function reportProblemAction(formData: FormData) {
  await requireViewer("/account");
  const orderId = String(formData.get("orderId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  if (!UUID_PATTERN.test(orderId)) redirect("/account?error=order");
  if (reason.length < 10 || reason.length > 1000) redirect("/account?error=reason");

  const supabase = await createClient();
  const { error } = await supabase.rpc("customer_report_problem", { p_order_id: orderId, p_reason: reason });
  if (error) redirect("/account?error=order");

  revalidatePath("/account");
  redirect("/account?done=reported");
}
