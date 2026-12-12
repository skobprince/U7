import "server-only";
import { PARCEL_PHOTO_BUCKET } from "../constants";
import { createClient } from "../supabase/server";
import type { Order, OrderEvent } from "../types";
import { UUID_PATTERN } from "../validation";
import { ORDER_COLUMNS, toOrder } from "./mappers";

// Everything here runs as the signed-in user, so Row Level Security only
// returns an order to its buyer, its seller or an admin.

const isMissing = (code?: string) => code === "PGRST205" || code === "42P01" || code === "PGRST202";

export async function getOrder(orderId: string): Promise<Order | null> {
  if (!UUID_PATTERN.test(orderId)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("orders").select(ORDER_COLUMNS).eq("id", orderId).maybeSingle();
  if (error) throw new Error(`Could not load the order: ${error.message}`);
  return data ? toOrder(data) : null;
}

export async function listOrderEvents(orderId: string): Promise<OrderEvent[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("order_events")
    .select("id, kind, note, created_at")
    .eq("order_id", orderId)
    .order("created_at", { ascending: true });
  if (error) {
    if (isMissing(error.code)) return []; // tracking migration not run yet
    throw new Error(`Could not load the tracking timeline: ${error.message}`);
  }
  return (data ?? []).map((e) => ({ id: e.id, kind: e.kind, note: e.note, createdAt: e.created_at }));
}

/** The buyer's 4-digit delivery code (null for anyone else, or once delivered). */
export async function getDeliveryCode(orderId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_delivery_code", { p_order_id: orderId });
  if (error) return null;
  return typeof data === "string" ? data : null;
}

/** A 10-minute link to the parcel photo, if the viewer may see it. */
export async function getParcelPhotoUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const supabase = await createClient();
  const { data } = await supabase.storage.from(PARCEL_PHOTO_BUCKET).createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}
