import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseSecretKey } from "../payments/config";
import { SUPABASE_URL } from "./config";

/**
 * Supabase client with the SECRET key. It bypasses Row Level Security, so use
 * it ONLY for the payment steps that have no signed-in user (Paystack
 * webhooks, scheduled jobs) and for the server-only money functions in the
 * database. Never import this from a Client Component.
 */
export function createAdminClient() {
  const key = supabaseSecretKey();
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createClient(SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
