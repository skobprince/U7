import "server-only";
import { createClient } from "../supabase/server";
import type { Order, ProductWithSeller, Seller } from "../types";
import { ORDER_COLUMNS, SELLER_SUMMARY_COLUMNS, toOrder, toProductWithSeller, toSeller } from "./mappers";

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

/** Paid orders an admin may need to act on, plus everything still held. */
export async function listEscrowOrders(): Promise<Order[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_COLUMNS)
    .or(
      "escrow_status.in.(held,disputed,refund_pending,refunding),payout_status.in.(failed,waiting_for_account,processing),refund_status.eq.requested",
    )
    .order("created_at", { ascending: true })
    .limit(300);
  if (error) {
    if (error.code === "42703" || error.code === "PGRST204") return []; // escrow migration not run yet
    throw new Error(`Could not load payments: ${error.message}`);
  }
  return (data ?? []).map(toOrder);
}
