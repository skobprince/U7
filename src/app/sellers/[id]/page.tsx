import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PinIcon, StoreIcon } from "@/components/icons";
import { ProductGrid } from "@/components/product-card";
import { SellerContactButtons } from "@/components/seller-contact";
import { Container, EmptyState } from "@/components/ui";
import { VerificationBadge } from "@/components/verification-badge";
import { getSeller, listSellerProducts } from "@/lib/data/catalog";
import { formatDate, sellerLocation } from "@/lib/format";

export async function generateMetadata({ params }: PageProps<"/sellers/[id]">): Promise<Metadata> {
  const { id } = await params;
  const seller = await getSeller(id);
  return seller
    ? { title: seller.businessName, description: seller.description }
    : { title: "Seller not found" };
}

export default async function SellerPage({ params }: PageProps<"/sellers/[id]">) {
  const { id } = await params;
  const seller = await getSeller(id);
  if (!seller) notFound();
  const products = await listSellerProducts(seller.id);

  return (
    <Container className="space-y-8 py-8">
      <section className="rounded-3xl border border-line bg-white p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-3xl text-brand-700">
                <StoreIcon />
              </span>
              <div>
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{seller.businessName}</h1>
                <p className="mt-1 flex items-center gap-1 text-sm text-muted">
                  <PinIcon /> {seller.area ? `${seller.area}, ` : ""}
                  {sellerLocation(seller)}
                </p>
              </div>
            </div>
            <VerificationBadge status={seller.verificationStatus} size="md" />
            {seller.description ? <p className="max-w-2xl text-ink/90">{seller.description}</p> : null}
            <p className="text-xs text-muted">
              On U7 since {formatDate(seller.createdAt)}
              {seller.vatRegistered && seller.vatNumber
                ? ` · VAT-registered (VAT no. ${seller.vatNumber}). Prices include 20% VAT.`
                : ""}
            </p>
          </div>
          <div className="w-full space-y-2 lg:w-80">
            <SellerContactButtons seller={seller} className="sm:grid-cols-1" />
            {seller.verificationStatus !== "verified" ? (
              <p className="text-xs text-muted">
                This seller is not verified yet.{" "}
                <Link href="/help#safety" className="underline">
                  Read our safety tips
                </Link>{" "}
                before paying.
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <section aria-labelledby="seller-products" className="space-y-4">
        <h2 id="seller-products" className="text-xl font-bold">
          Products ({products.length})
        </h2>
        {products.length > 0 ? (
          <ProductGrid products={products} />
        ) : (
          <EmptyState icon={<StoreIcon />} title="No products yet">
            This seller has not listed any products yet.
          </EmptyState>
        )}
      </section>
    </Container>
  );
}
