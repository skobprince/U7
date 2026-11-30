import type { Metadata } from "next";
import Link from "next/link";
import { SearchIcon } from "@/components/icons";
import { ProductGrid } from "@/components/product-card";
import { buttonStyles, ButtonLink, cn, Container, EmptyState } from "@/components/ui";
import { CATEGORIES, GHANA_REGIONS, getCategory, isCategorySlug } from "@/lib/constants";
import { listProducts } from "@/lib/data/catalog";
import type { ProductFilters, ProductSort } from "@/lib/types";

type SearchParams = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

function parseFilters(params: SearchParams): ProductFilters {
  const category = first(params.category);
  const region = first(params.region);
  const sort = first(params.sort);
  return {
    query: first(params.q).slice(0, 80),
    category: isCategorySlug(category) ? category : undefined,
    region: (GHANA_REGIONS as readonly string[]).includes(region) ? region : undefined,
    verifiedOnly: first(params.verified) === "1",
    sort: (["newest", "price_asc", "price_desc"] as const).includes(sort as ProductSort)
      ? (sort as ProductSort)
      : "newest",
  };
}

export async function generateMetadata({
  searchParams,
}: PageProps<"/products">): Promise<Metadata> {
  const filters = parseFilters(await searchParams);
  const category = getCategory(filters.category);
  if (filters.query) return { title: `Search: ${filters.query}` };
  return { title: category ? category.name : "All products" };
}

export default async function ProductsPage({ searchParams }: PageProps<"/products">) {
  const filters = parseFilters(await searchParams);
  const products = await listProducts(filters);
  const category = getCategory(filters.category);

  const heading = filters.query
    ? `Results for “${filters.query}”`
    : category
      ? category.name
      : "All products";

  const hasFilters = Boolean(filters.query || filters.category || filters.region || filters.verifiedOnly);

  // Build links that keep the other filters.
  const linkWith = (changes: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const merged: Record<string, string | undefined> = {
      q: filters.query || undefined,
      category: filters.category,
      region: filters.region,
      verified: filters.verifiedOnly ? "1" : undefined,
      sort: filters.sort !== "newest" ? filters.sort : undefined,
      ...changes,
    };
    for (const [key, value] of Object.entries(merged)) if (value) params.set(key, value);
    const qs = params.toString();
    return qs ? `/products?${qs}` : "/products";
  };

  return (
    <Container className="py-8">
      <div className="mb-5">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{heading}</h1>
        <p className="mt-1 text-sm text-muted" aria-live="polite">
          {products.length === 0
            ? "No products found"
            : `${products.length} product${products.length === 1 ? "" : "s"}`}
          {category && filters.query ? ` in ${category.name}` : ""}
        </p>
      </div>

      {/* Category chips */}
      <nav aria-label="Filter by category" className="no-scrollbar -mx-4 mb-4 overflow-x-auto px-4">
        <ul className="flex gap-2">
          <li>
            <Link
              href={linkWith({ category: undefined })}
              aria-current={!filters.category ? "page" : undefined}
              className={cn(
                "block whitespace-nowrap rounded-full border px-4 py-2 text-sm",
                !filters.category ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-white hover:bg-brand-50",
              )}
            >
              All
            </Link>
          </li>
          {CATEGORIES.map((c) => (
            <li key={c.slug}>
              <Link
                href={linkWith({ category: c.slug })}
                aria-current={filters.category === c.slug ? "page" : undefined}
                className={cn(
                  "block whitespace-nowrap rounded-full border px-4 py-2 text-sm",
                  filters.category === c.slug
                    ? "border-brand-700 bg-brand-700 text-white"
                    : "border-line bg-white hover:bg-brand-50",
                )}
              >
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {/* More filters: a plain GET form so it works without JavaScript */}
      <form
        action="/products"
        method="get"
        className="mb-6 grid gap-3 rounded-2xl border border-line bg-white p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto_auto] lg:items-end"
      >
        {filters.category ? <input type="hidden" name="category" value={filters.category} /> : null}
        <div className="space-y-1">
          <label htmlFor="filter-q" className="text-sm font-medium">
            Search
          </label>
          <input
            id="filter-q"
            name="q"
            type="search"
            defaultValue={filters.query}
            placeholder="Product name"
            className="block h-11 w-full rounded-xl border border-line px-3 text-base sm:text-sm"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="filter-region" className="text-sm font-medium">
            Seller region
          </label>
          <select
            id="filter-region"
            name="region"
            defaultValue={filters.region ?? ""}
            className="block h-11 w-full rounded-xl border border-line bg-white px-3 text-base sm:text-sm"
          >
            <option value="">All of Ghana</option>
            {GHANA_REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="filter-sort" className="text-sm font-medium">
            Sort by
          </label>
          <select
            id="filter-sort"
            name="sort"
            defaultValue={filters.sort}
            className="block h-11 w-full rounded-xl border border-line bg-white px-3 text-base sm:text-sm"
          >
            <option value="newest">Newest first</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
          </select>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="verified"
            value="1"
            defaultChecked={filters.verifiedOnly}
            className="size-4 accent-brand-700"
          />
          Verified sellers only
        </label>
        <button type="submit" className={buttonStyles.primary}>
          Apply
        </button>
      </form>

      {products.length > 0 ? (
        <ProductGrid products={products} />
      ) : (
        <EmptyState
          icon={<SearchIcon />}
          title="We could not find any products"
          action={
            hasFilters ? (
              <ButtonLink href="/products" variant="secondary">
                Clear filters
              </ButtonLink>
            ) : null
          }
        >
          {hasFilters
            ? "Try a different word, another category, or remove some filters."
            : "Sellers have not listed any products yet. Please check back soon."}
        </EmptyState>
      )}
    </Container>
  );
}
