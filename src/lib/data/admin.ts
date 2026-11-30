import "server-only";
import { createClient } from "../supabase/server";
import type { ProductWithSeller, Seller } from "../types";
import { SELLER_SUMMARY_COLUMNS, toProductWithSeller, toSeller } from "./mappers";

// Callers must check requireAdmin() first. RLS also only returns hidden
// listings to admins.

export async function listSellersForReview(): Promise<Seller[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sellers")
    .select("*")
    .order("verification_requested_at", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`Could not load sellers: ${error.message}`);
  return (data ?? []).map(toSeller);
}

export async function listProductsForReview(): Promise<ProductWithSeller[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select(`*, seller:sellers!inner(${SELLER_SUMMARY_COLUMNS})`)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`Could not load listings: ${error.message}`);
  return (data ?? []).map(toProductWithSeller);
}
