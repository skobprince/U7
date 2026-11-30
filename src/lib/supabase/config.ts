// Public Supabase settings. These are safe to expose to the browser: access is
// controlled by Row Level Security in the database, not by hiding this key.
// Never put a service role / secret key in a NEXT_PUBLIC_ variable.

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  "";

/**
 * When Supabase is not configured, U7 runs in demo mode: the catalogue comes
 * from src/lib/sample-data.ts, orders are not saved, and sign-in is disabled.
 */
export function isSupabaseConfigured(): boolean {
  return SUPABASE_URL.length > 0 && SUPABASE_PUBLISHABLE_KEY.length > 0;
}
