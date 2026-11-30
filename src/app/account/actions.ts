"use server";

import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/auth";
import { valuesFrom, type FormState } from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";
import { isValidGhanaPhone, normalizePhone } from "@/lib/validation";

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
