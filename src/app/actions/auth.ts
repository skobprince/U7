"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { safeNextPath } from "@/lib/auth";
import type { FormState } from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type AuthFields = "fullName" | "email" | "password";

const NOT_CONFIGURED: FormState<AuthFields> = {
  status: "error",
  message: "Sign-in is turned off in demo mode. Connect Supabase to create accounts (see README).",
};

function readEmailAndPassword(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const errors: Partial<Record<AuthFields, string>> = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email address.";
  if (password.length < 8) errors.password = "Your password must be at least 8 characters.";
  return { email, password, errors };
}

export async function signInAction(
  _prev: FormState<AuthFields>,
  formData: FormData,
): Promise<FormState<AuthFields>> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;

  const { email, password, errors } = readEmailAndPassword(formData);
  const values = { email };
  if (Object.keys(errors).length > 0) return { status: "error", errors, values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const message =
      error.code === "email_not_confirmed"
        ? "Please confirm your email first. Check your inbox for the link we sent."
        : "Email or password is not correct.";
    return { status: "error", message, values };
  }

  redirect(safeNextPath(formData.get("next")));
}

export async function signUpAction(
  _prev: FormState<AuthFields>,
  formData: FormData,
): Promise<FormState<AuthFields>> {
  if (!isSupabaseConfigured()) return NOT_CONFIGURED;

  const fullName = String(formData.get("fullName") ?? "").trim();
  const { email, password, errors } = readEmailAndPassword(formData);
  if (fullName.length < 2) errors.fullName = "Enter your full name.";
  else if (fullName.length > 120) errors.fullName = "Name is too long.";
  const values = { fullName, email };
  if (Object.keys(errors).length > 0) return { status: "error", errors, values };

  const next = safeNextPath(formData.get("next"));
  const origin = (await headers()).get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "";

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });

  if (error) {
    const message =
      error.code === "user_already_exists"
        ? "An account with this email already exists. Try signing in."
        : error.code === "weak_password"
          ? "Please choose a stronger password."
          : "We could not create your account. Please try again.";
    return { status: "error", message, values };
  }

  // If email confirmation is on, there is no session yet.
  if (!data.session) {
    return {
      status: "success",
      message: `We sent a confirmation link to ${email}. Open it to finish creating your account.`,
    };
  }

  redirect(next);
}

export async function signOutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/");
}
