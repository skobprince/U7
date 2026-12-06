import "server-only";
import { createClient } from "../supabase/server";
import { listMobileMoneyProviders, type MobileMoneyProvider } from "../payments/paystack";

export type PayoutAccount = {
  providerCode: string;
  providerName: string;
  accountNumber: string;
  accountName: string;
};

/** The seller's own payout account (Row Level Security). */
export async function getMyPayoutAccount(sellerId: string): Promise<PayoutAccount | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("seller_payout_accounts")
    .select("provider_code, provider_name, account_number, account_name")
    .eq("seller_id", sellerId)
    .maybeSingle();
  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") return null; // migration not run yet
    throw new Error(`Could not load payout details: ${error.message}`);
  }
  return data
    ? {
        providerCode: data.provider_code,
        providerName: data.provider_name,
        accountNumber: data.account_number,
        accountName: data.account_name,
      }
    : null;
}

/** Mobile Money networks from Paystack, or an empty list if it cannot be reached. */
export async function getMobileMoneyProviders(): Promise<MobileMoneyProvider[]> {
  try {
    return await listMobileMoneyProviders();
  } catch (error) {
    console.error("Could not load Mobile Money providers", error);
    return [];
  }
}
