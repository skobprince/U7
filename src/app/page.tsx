import Link from "next/link";
import { Suspense } from "react";
import { CategoryGrid } from "@/components/category-grid";
import { ArrowRightIcon, MoneyIcon, ShieldIcon, StoreIcon, TruckIcon, VerifiedIcon } from "@/components/icons";
import { ProductGrid, ProductGridSkeleton } from "@/components/product-card";
import { SearchForm } from "@/components/search-form";
import { ButtonLink, Container } from "@/components/ui";
import { listFeaturedProducts } from "@/lib/data/catalog";

export default function HomePage() {
  return (
    <>
      <section className="bg-brand-700 text-white">
        <Container className="grid gap-8 py-10 sm:py-14 lg:grid-cols-[1.3fr_1fr] lg:items-center">
          <div className="space-y-5">
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm">
              <VerifiedIcon className="text-gold-400" /> Local businesses across Ghana
            </p>
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Shop from Ghanaian sellers you can trust.
            </h1>
            <p className="max-w-xl text-base text-white/85 sm:text-lg">
              Clear prices in cedis. Delivery or pickup details on every product. Call or WhatsApp the
              seller before you pay.
            </p>
            <SearchForm size="lg" id="search-hero" className="max-w-xl" />
          </div>

          <ul className="grid grid-cols-2 gap-3 text-sm">
            {[
              { icon: <VerifiedIcon />, title: "Verified sellers", text: "U7 checks a business before it gets a badge." },
              { icon: <MoneyIcon />, title: "Safe payments", text: "Pay with MoMo or card. U7 holds your money until you receive your order." },
              { icon: <TruckIcon />, title: "Delivery or pickup", text: "Fees and areas shown before you order." },
              { icon: <ShieldIcon />, title: "Shop safely", text: "Simple tips and a team you can contact." },
            ].map((item) => (
              <li key={item.title} className="rounded-2xl bg-white/10 p-4">
                <span className="text-2xl text-gold-400">{item.icon}</span>
                <p className="mt-2 font-semibold">{item.title}</p>
                <p className="mt-1 text-white/75">{item.text}</p>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <Container className="space-y-12 py-10">
        <section aria-labelledby="categories-heading" className="space-y-4">
          <h2 id="categories-heading" className="text-xl font-bold sm:text-2xl">
            Shop by category
          </h2>
          <CategoryGrid />
        </section>

        <section aria-labelledby="featured-heading" className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <h2 id="featured-heading" className="text-xl font-bold sm:text-2xl">
              Featured products
            </h2>
            <Link href="/products" className="flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
              See all <ArrowRightIcon />
            </Link>
          </div>
          <Suspense fallback={<ProductGridSkeleton />}>
            <FeaturedProducts />
          </Suspense>
        </section>

        <section className="grid gap-6 overflow-hidden rounded-3xl bg-gold-100 p-6 sm:p-10 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="space-y-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-brand-800">
              <StoreIcon className="text-lg" /> For businesses
            </p>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Sell on U7 and reach customers across Ghana
            </h2>
            <p className="max-w-2xl text-muted">
              Create a free seller profile, list your products with prices in cedis, and get orders by
              phone. Ask U7 to verify your business to earn a verified badge.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row lg:flex-col">
            <ButtonLink href="/sell">Join as a seller</ButtonLink>
            <ButtonLink href="/help#verification" variant="secondary">
              How verification works
            </ButtonLink>
          </div>
        </section>
      </Container>
    </>
  );
}

async function FeaturedProducts() {
  const products = await listFeaturedProducts(8);
  if (products.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-line bg-white p-8 text-center text-muted">
        No products yet. Check back soon.
      </p>
    );
  }
  return <ProductGrid products={products} />;
}
