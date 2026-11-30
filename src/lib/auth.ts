import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { isSupabaseConfigured } from "./supabase/config";
import { toSeller } from "./data/mappers";
import type { Seller, UserRole } from "./types";

export type Viewer = {
  userId: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  seller: Seller | null;
};

/**
 * The signed-in user, or null. Uses getClaims(), which verifies the session
 * token, so it is safe for access checks. Cached for the current request.
 */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;

  const userId = data.claims.sub;
  const [{ data: profile }, { data: sellerRow }] = await Promise.all([
    supabase.from("profiles").select("full_name, phone, role").eq("id", userId).maybeSingle(),
    supabase.from("sellers").select("*").eq("user_id", userId).maybeSingle(),
  ]);

  return {
    userId,
    email: typeof data.claims.email === "string" ? data.claims.email : "",
    fullName: profile?.full_name ?? "",
    phone: profile?.phone ?? null,
    role: (profile?.role as UserRole) ?? "customer",
    seller: sellerRow ? toSeller(sellerRow) : null,
  };
});

/** Sends signed-out visitors to the sign-in page, then back to `next`. */
export async function requireViewer(next: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  return viewer;
}

/**
 * Admin-only pages. Non-admins get a 404 so the page's existence is not
 * revealed. The database checks is_admin() again for every admin action.
 */
export async function requireAdmin(): Promise<Viewer> {
  const viewer = await requireViewer("/admin");
  if (viewer.role !== "admin") notFound();
  return viewer;
}

/** Only allow redirects to paths on this site (no open redirects). */
export function safeNextPath(value: unknown, fallback = "/"): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}
