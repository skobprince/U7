import "server-only";

// Server-only secrets. These are read at request time (never built into the
// app) and must be set as encrypted secrets in Cloudflare, or in .env.local
// for local development. Never prefix them with NEXT_PUBLIC_.

export function paystackSecretKey(): string {
  return process.env.PAYSTACK_SECRET_KEY ?? "";
}

export function supabaseSecretKey(): string {
  return process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
}

export function cronSecret(): string {
  return process.env.CRON_SECRET ?? "";
}

/** Payments work only when both server secrets are set. */
export function isPaymentsConfigured(): boolean {
  return paystackSecretKey().length > 0 && supabaseSecretKey().length > 0;
}

/** Paystack test keys start with sk_test_. No real money moves in test mode. */
export function isPaystackTestMode(): boolean {
  return paystackSecretKey().startsWith("sk_test_");
}

/** Days after the seller marks an order delivered before money is released. */
export const AUTO_RELEASE_DAYS = 3;
