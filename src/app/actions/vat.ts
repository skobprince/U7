"use server";

import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { SAMPLE_SELLERS } from "@/lib/sample-data";
import { UUID_PATTERN } from "@/lib/validation";

/**
 * Current VAT registration of the given sellers. The cart stores a copy from
 * when the item was added; this keeps the cart and checkout up to date if a
 * seller registers (or deregisters) later. Public information only.
 */
export async function getSellerVatStatus(sellerIds: string[]): Promise<Record<string, boolean>> {
  const ids = [...new Set(sellerIds)].filter((id) => UUID_PATTERN.test(id)).slice(0, 50);
  if (ids.length === 0) return {};

  if (!isSupabaseConfigured()) {
    return Object.fromEntries(SAMPLE_SELLERS.filter((s) => ids.includes(s.id)).map((s) => [s.id, s.vatRegistered]));
  }

  const supabase = await createClient();
  const { data, error } = await supabase.from("sellers").select("*").in("id", ids);
  if (error) return {};
  return Object.fromEntries((data ?? []).map((s) => [s.id as string, Boolean(s.vat_registered)]));
}
