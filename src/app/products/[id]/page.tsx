import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCart } from "@/components/cart/add-to-cart";
import { ArrowLeftIcon, PinIcon, ShieldIcon, StoreIcon, TruckIcon } from "@/components/icons";
import { ProductGallery } from "@/components/product-gallery";
import { ProductGrid } from "@/components/product-card";
import { SellerContactButtons } from "@/components/seller-contact";
import { Container, Notice } from "@/components/ui";
import { VerificationBadge } from "@/components/verification-badge";
import { PAYMENT_SAFETY_MESSAGE, STOCK_LABELS, getCategory } from "@/lib/constants";
import { getProduct, listSellerProducts } from "@/lib/data/catalog";
import { formatCedis, sellerLocation } from "@/lib/format";
import { vatIncluded } from "@/lib/vat";

export async function generateMetadata({ params }: PageProps<"/products/[id]">): Promise<Metadata> {
  const { id } = await params;
  const product = await getProduct(id);
  if (!product) return { title: "Product not found" };
  return {
    title: product.name,
    description: `${formatCedis(product.price)} from ${product.seller.businessName}, ${sellerLocation(product.seller)}. ${product.description.slice(0, 120)}`,
  };
}

export default async function ProductPage({ params }: PageProps<"/products/[id]">) {
  const { id } = await params;
  const product = await getProduct(id);
  if (!product) notFound();

  const { seller } = product;
  const category = getCategory(product.categorySlug);
  const moreFromSeller = (await listSellerProducts(seller.id)).filter((p) => p.id !== product.id).slice(0, 4);
  const stockTone =
    product.stockStatus === "in_stock"
      ? "bg-brand-100 text-brand-800"
      : product.stockStatus === "low_stock"
        ? "bg-gold-100 text-ink"
        : "bg-gray-200 text-ink";

  return (
    <Container className="py-6 sm:py-8">
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-muted">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link href="/products" className="inline-flex items-center gap-1 hover:text-ink hover:underline">
              <ArrowLeftIcon /> All products
            </Link>
          </li>
          {category ? (
            <>
              <li aria-hidden>/</li>
              <li>
                <Link href={`/products?category=${category.slug}`} className="hover:text-ink hover:underline">
                  {category.name}
                </Link>
              </li>
            </>
          ) : null}
        </ol>
      </nav>

      <div className="grid gap-8 lg:grid-cols-2">
        <ProductGallery images={product.images} name={product.name} categorySlug={product.categorySlug} />

        <div className="space-y-6">
          <div className="space-y-3">
            <h1 className="text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{product.name}</h1>
            <p className="text-3xl font-extrabold text-brand-800">{formatCedis(product.price)}</p>
            {product.seller.vatRegistered ? (
              <p className="text-sm text-muted">
                Includes VAT, NHIL and GETFund (20%): {formatCedis(vatIncluded(product.price))}
              </p>
            ) : null}
            <p>
              <span className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${stockTone}`}>
                {STOCK_LABELS[product.stockStatus]}
              </span>
            </p>
          </div>

          <AddToCart product={product} />

          {/* Delivery and pickup */}
          <section aria-labelledby="delivery-heading" className="rounded-2xl border border-line bg-white p-5">
            <h2 id="delivery-heading" className="mb-3 font-semibold">
              Delivery and pickup
            </h2>
            <ul className="space-y-4 text-sm">
              <li className="flex gap-3">
                <TruckIcon className="mt-0.5 shrink-0 text-xl text-brand-700" />
                {product.offersDelivery ? (
                  <div>
                    <p className="font-medium">
                      Delivery:{" "}
                      {product.deliveryFee === null
                        ? "fee agreed with the seller"
                        : product.deliveryFee === 0
                          ? "free"
                          : formatCedis(product.deliveryFee)}
                    </p>
                    {product.deliveryAreas ? <p className="text-muted">Areas: {product.deliveryAreas}</p> : null}
                    {product.deliveryTime ? <p className="text-muted">Usually takes: {product.deliveryTime}</p> : null}
                  </div>
                ) : (
                  <p className="text-muted">This seller does not deliver this item.</p>
                )}
              </li>
              <li className="flex gap-3">
                <StoreIcon className="mt-0.5 shrink-0 text-xl text-brand-700" />
                {product.offersPickup ? (
                  <div>
                    <p className="font-medium">Pickup available (free)</p>
                    {product.pickupLocation ? <p className="text-muted">From: {product.pickupLocation}</p> : null}
                  </div>
                ) : (
                  <p className="text-muted">Pickup is not available for this item.</p>
                )}
              </li>
            </ul>
          </section>

          {/* Seller */}
          <section aria-labelledby="seller-heading" className="space-y-4 rounded-2xl border border-line bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted">Sold by</p>
                <h2 id="seller-heading" className="text-lg font-semibold">
                  <Link href={`/sellers/${seller.id}`} className="hover:underline">
                    {seller.businessName}
                  </Link>
                </h2>
                <p className="mt-1 flex items-center gap-1 text-sm text-muted">
                  <PinIcon /> {seller.area ? `${seller.area}, ` : ""}
                  {sellerLocation(seller)}
                </p>
              </div>
              <VerificationBadge status={seller.verificationStatus} size="md" />
            </div>
            {seller.verificationStatus !== "verified" ? (
              <p className="text-sm text-muted">
                U7 has not yet verified this business. Confirm details with the seller and avoid paying
                in full before you see the item.{" "}
                <Link href="/help#verification" className="underline">
                  What does this mean?
                </Link>
              </p>
            ) : (
              <p className="text-sm text-muted">
                U7 has checked this seller&apos;s identity and business details.{" "}
                <Link href="/help#verification" className="underline">
                  Learn more
                </Link>
              </p>
            )}
            <SellerContactButtons
              seller={seller}
              message={`Hello, I saw "${product.name}" on U7. Is it available?`}
            />
          </section>

          <Notice tone="info" title="Pay safely on U7">
            {PAYMENT_SAFETY_MESSAGE}{" "}
            <Link href="/help#safety" className="font-semibold underline">
              Safety tips
            </Link>
          </Notice>

          <section aria-labelledby="description-heading">
            <h2 id="description-heading" className="mb-2 font-semibold">
              About this product
            </h2>
            <p className="whitespace-pre-line leading-relaxed text-ink/90">{product.description}</p>
          </section>

          <p className="flex items-center gap-2 text-xs text-muted">
            <ShieldIcon /> See something wrong with this listing?{" "}
            <Link href="/help#contact" className="underline">
              Report it to U7
            </Link>
          </p>
        </div>
      </div>

      {moreFromSeller.length > 0 ? (
        <section aria-labelledby="more-heading" className="mt-12 space-y-4">
          <h2 id="more-heading" className="text-xl font-bold">
            More from {seller.businessName}
          </h2>
          <ProductGrid products={moreFromSeller} />
        </section>
      ) : null}
    </Container>
  );
}
