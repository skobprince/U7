import Link from "next/link";
import { STOCK_LABELS } from "@/lib/constants";
import { formatCedis, sellerLocation } from "@/lib/format";
import type { ProductWithSeller } from "@/lib/types";
import { PinIcon } from "./icons";
import { ProductImage } from "./product-image";
import { VerificationBadge } from "./verification-badge";

export function ProductCard({ product }: { product: ProductWithSeller }) {
  const outOfStock = product.stockStatus === "out_of_stock";

  return (
    <article className="group relative flex w-full flex-col overflow-hidden rounded-2xl border border-line bg-white transition-shadow hover:shadow-md">
      <div className="relative">
        <ProductImage
          src={product.images[0]}
          alt={product.name}
          categorySlug={product.categorySlug}
          className={outOfStock ? "opacity-60" : undefined}
        />
        {product.stockStatus !== "in_stock" ? (
          <span
            className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-xs font-semibold ${
              outOfStock ? "bg-ink text-white" : "bg-gold-400 text-ink"
            }`}
          >
            {STOCK_LABELS[product.stockStatus]}
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-3 sm:p-4">
        <h3 className="line-clamp-2 text-sm font-medium leading-snug sm:text-base">
          {/* The link covers the whole card for an easy tap target. */}
          <Link href={`/products/${product.id}`} className="after:absolute after:inset-0">
            {product.name}
          </Link>
        </h3>
        <p className="text-lg font-bold text-brand-800">{formatCedis(product.price)}</p>
        <div className="mt-auto space-y-1 pt-1 text-xs text-muted sm:text-sm">
          <p className="truncate font-medium text-ink">{product.seller.businessName}</p>
          <p className="flex items-center gap-1 truncate">
            <PinIcon className="shrink-0" /> {sellerLocation(product.seller)}
          </p>
          <VerificationBadge status={product.seller.verificationStatus} showUnverified={false} />
        </div>
      </div>
    </article>
  );
}

export function ProductGrid({ products }: { products: ProductWithSeller[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {products.map((product) => (
        <li key={product.id} className="flex">
          <ProductCard product={product} />
        </li>
      ))}
    </ul>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border border-line bg-white">
          <div className="aspect-square animate-pulse bg-line/60" />
          <div className="space-y-2 p-4">
            <div className="h-4 w-3/4 animate-pulse rounded bg-line/60" />
            <div className="h-5 w-1/3 animate-pulse rounded bg-line/60" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-line/60" />
          </div>
        </div>
      ))}
    </div>
  );
}
