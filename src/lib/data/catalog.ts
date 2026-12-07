import "server-only";
import { cache } from "react";
import { SAMPLE_PRODUCTS, SAMPLE_SELLERS } from "../sample-data";
import { createClient } from "../supabase/server";
import { isSupabaseConfigured } from "../supabase/config";
import type { ProductFilters, ProductWithSeller, Seller } from "../types";
import { UUID_PATTERN } from "../validation";
import { SELLER_SUMMARY_COLUMNS, toProductWithSeller, toSeller } from "./mappers";

const PRODUCT_WITH_SELLER = `*, seller:sellers!inner(${SELLER_SUMMARY_COLUMNS})`;
const MAX_RESULTS = 60;

/** Removes characters that have special meaning in PostgREST filters. */
function cleanSearch(query: string): string {
  return query.replace(/[%_,()*\\.:"']/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

// ---------------------------------------------------------------------------
// Demo mode (no Supabase): read from sample data
// ---------------------------------------------------------------------------
function demoProducts(): ProductWithSeller[] {
  return SAMPLE_PRODUCTS.filter((p) => !p.isHidden).map((p) => {
    const s = SAMPLE_SELLERS.find((seller) => seller.id === p.sellerId)!;
    return {
      ...p,
      seller: {
        id: s.id,
        businessName: s.businessName,
        phone: s.phone,
        whatsapp: s.whatsapp,
        region: s.region,
        city: s.city,
        area: s.area,
        verificationStatus: s.verificationStatus,
        vatRegistered: s.vatRegistered,
      },
    };
  });
}

function sortProducts(list: ProductWithSeller[], sort: ProductFilters["sort"]) {
  const sorted = [...list];
  if (sort === "price_asc") sorted.sort((a, b) => a.price - b.price);
  else if (sort === "price_desc") sorted.sort((a, b) => b.price - a.price);
  else sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return sorted;
}

// ---------------------------------------------------------------------------
// Public catalogue
// ---------------------------------------------------------------------------
export async function listProducts(filters: ProductFilters = {}): Promise<ProductWithSeller[]> {
  const query = cleanSearch(filters.query ?? "");

  if (!isSupabaseConfigured()) {
    const words = query.toLowerCase().split(" ").filter(Boolean);
    const results = demoProducts().filter((p) => {
      if (filters.category && p.categorySlug !== filters.category) return false;
      if (filters.region && p.seller.region !== filters.region) return false;
      if (filters.verifiedOnly && p.seller.verificationStatus !== "verified") return false;
      const haystack = `${p.name} ${p.description}`.toLowerCase();
      return words.every((w) => haystack.includes(w));
    });
    return sortProducts(results, filters.sort).slice(0, MAX_RESULTS);
  }

  const supabase = await createClient();
  let request = supabase.from("products").select(PRODUCT_WITH_SELLER).eq("is_hidden", false);

  if (query) {
    // "black soap" -> %black%soap% (words in order, anything in between).
    const pattern = `%${query.replace(/ /g, "%")}%`;
    request = request.or(`name.ilike.${pattern},description.ilike.${pattern}`);
  }
  if (filters.category) request = request.eq("category_slug", filters.category);
  if (filters.region) request = request.eq("seller.region", filters.region);
  if (filters.verifiedOnly) request = request.eq("seller.verification_status", "verified");

  if (filters.sort === "price_asc") request = request.order("price", { ascending: true });
  else if (filters.sort === "price_desc") request = request.order("price", { ascending: false });
  else request = request.order("created_at", { ascending: false });

  const { data, error } = await request.limit(MAX_RESULTS);
  if (error) throw new Error(`Could not load products: ${error.message}`);
  return (data ?? []).map(toProductWithSeller);
}

export async function listFeaturedProducts(limit = 8): Promise<ProductWithSeller[]> {
  if (!isSupabaseConfigured()) {
    return sortProducts(
      demoProducts().filter((p) => p.isFeatured),
      "newest",
    ).slice(0, limit);
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_WITH_SELLER)
    .eq("is_hidden", false)
    .eq("is_featured", true)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Could not load featured products: ${error.message}`);

  const featured = (data ?? []).map(toProductWithSeller);
  // Fall back to the newest listings so the home page is never empty.
  return featured.length > 0 ? featured : (await listProducts({ sort: "newest" })).slice(0, limit);
}

export const getProduct = cache(async (id: string): Promise<ProductWithSeller | null> => {
  if (!UUID_PATTERN.test(id)) return null;

  if (!isSupabaseConfigured()) {
    return demoProducts().find((p) => p.id === id) ?? null;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_WITH_SELLER)
    .eq("id", id)
    .eq("is_hidden", false)
    .maybeSingle();
  if (error) throw new Error(`Could not load product: ${error.message}`);
  return data ? toProductWithSeller(data) : null;
});

export const getSeller = cache(async (id: string): Promise<Seller | null> => {
  if (!UUID_PATTERN.test(id)) return null;

  if (!isSupabaseConfigured()) {
    return SAMPLE_SELLERS.find((s) => s.id === id) ?? null;
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sellers")
    .select("id, business_name, description, phone, whatsapp, email, region, city, area, verification_status, created_at")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load seller: ${error.message}`);
  return data ? toSeller(data) : null;
});

export async function listSellerProducts(sellerId: string): Promise<ProductWithSeller[]> {
  if (!UUID_PATTERN.test(sellerId)) return [];

  if (!isSupabaseConfigured()) {
    return sortProducts(
      demoProducts().filter((p) => p.sellerId === sellerId),
      "newest",
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select(PRODUCT_WITH_SELLER)
    .eq("seller_id", sellerId)
    .eq("is_hidden", false)
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load seller products: ${error.message}`);
  return (data ?? []).map(toProductWithSeller);
}

/** Used by demo-mode checkout to re-check prices on the server. */
export function getDemoProductsByIds(ids: string[]): ProductWithSeller[] {
  return demoProducts().filter((p) => ids.includes(p.id));
}
