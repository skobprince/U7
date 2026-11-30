import "server-only";
import { createClient } from "../supabase/server";
import type { Order, Product } from "../types";
import { ORDER_COLUMNS, toOrder, toProduct } from "./mappers";

// All queries below run as the signed-in user, so Row Level Security limits
// results to that user's own data.

export async function listMyOrders(userId: string): Promise<Order[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_COLUMNS)
    .eq("customer_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`Could not load your orders: ${error.message}`);
  return (data ?? []).map(toOrder);
}

export async function listMySellerProducts(sellerId: string): Promise<Product[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("seller_id", sellerId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load your listings: ${error.message}`);
  return (data ?? []).map(toProduct);
}

export async function getMySellerProduct(sellerId: string, productId: string): Promise<Product | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("seller_id", sellerId)
    .eq("id", productId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the listing: ${error.message}`);
  return data ? toProduct(data) : null;
}

export async function listOrdersForSeller(sellerId: string): Promise<Order[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_COLUMNS)
    .eq("seller_id", sellerId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`Could not load orders: ${error.message}`);
  return (data ?? []).map(toOrder);
}
