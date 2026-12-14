import "server-only";
import { paystackSecretKey } from "./config";

// Minimal Paystack API client (https://paystack.com/docs/api/).
// Amounts are in pesewas (GH₵1 = 100 pesewas).

const API = "https://api.paystack.co";

export class PaystackError extends Error {}

async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${paystackSecretKey()}`,
      "Content-Type": "application/json",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => null)) as { status?: boolean; message?: string; data?: T } | null;
  if (!res.ok || !json?.status) {
    throw new PaystackError(json?.message ?? `Paystack request failed (${res.status})`);
  }
  return json.data as T;
}

export function toPesewas(cedis: number): number {
  return Math.round(cedis * 100);
}

export async function initializeTransaction(input: {
  email: string;
  amount: number; // pesewas
  reference: string;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}) {
  return call<{ authorization_url: string; access_code: string; reference: string }>("/transaction/initialize", {
    method: "POST",
    body: {
      email: input.email,
      amount: input.amount,
      currency: "GHS",
      reference: input.reference,
      callback_url: input.callbackUrl,
      channels: ["mobile_money", "card"],
      metadata: input.metadata,
    },
  });
}

export type VerifiedTransaction = {
  status: string; // "success", "failed", "abandoned", "ongoing"...
  reference: string;
  amount: number;
  currency: string;
  fees: number | null;
  channel: string;
};

export async function verifyTransaction(reference: string) {
  return call<VerifiedTransaction>(`/transaction/verify/${encodeURIComponent(reference)}`);
}

export type MobileMoneyProvider = { name: string; code: string };

/** Mobile Money networks Paystack can pay out to in Ghana. */
export async function listMobileMoneyProviders(): Promise<MobileMoneyProvider[]> {
  const banks = await call<Array<{ name: string; code: string; active: boolean }>>(
    "/bank?currency=GHS&type=mobile_money",
  );
  return banks.filter((b) => b.active).map((b) => ({ name: b.name, code: b.code }));
}

export async function createMobileMoneyRecipient(input: { name: string; accountNumber: string; providerCode: string }) {
  return call<{ recipient_code: string; details: { account_name: string | null } }>("/transferrecipient", {
    method: "POST",
    body: {
      type: "mobile_money",
      name: input.name,
      account_number: input.accountNumber,
      bank_code: input.providerCode,
      currency: "GHS",
    },
  });
}

export async function initiateTransfer(input: { amount: number; recipient: string; reference: string; reason: string }) {
  return call<{ status: string; transfer_code: string; reference: string }>("/transfer", {
    method: "POST",
    body: { source: "balance", currency: "GHS", ...input },
  });
}

export async function refundTransaction(input: { reference: string; amount: number }) {
  return call<{ id: number; status: string }>("/refund", {
    method: "POST",
    body: { transaction: input.reference, amount: input.amount, currency: "GHS" },
  });
}

/** Checks the x-paystack-signature header (HMAC SHA-512 of the raw body). */
export async function isValidWebhookSignature(rawBody: string, signature: string | null): Promise<boolean> {
  if (!signature) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(paystackSecretKey()),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  const expected = Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("");
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

export type RefundInfo = { id: number; status: string; transaction?: { reference?: string } | null };

/** A refund's current status at Paystack ("pending", "processing", "processed", "failed"...). */
export async function fetchRefund(refundId: string) {
  return call<RefundInfo>(`/refund/${encodeURIComponent(refundId)}`);
}
