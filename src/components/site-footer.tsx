import Link from "next/link";
import { SUPPORT_EMAIL, SUPPORT_PHONE } from "@/lib/constants";
import { Logo } from "./logo";
import { Container } from "./ui";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line bg-white">
      <Container className="grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-3">
          <Logo tone="dark" />
          <p className="text-sm text-muted">
            Shop from Ghanaian businesses. See clear prices in cedis, delivery details and who you
            are buying from.
          </p>
        </div>

        <nav aria-label="Shop" className="text-sm">
          <h2 className="mb-3 font-semibold">Shop</h2>
          <ul className="space-y-2 text-muted">
            <li><Link href="/products" className="hover:text-ink hover:underline">All products</Link></li>
            <li><Link href="/products?verified=1" className="hover:text-ink hover:underline">Verified sellers only</Link></li>
            <li><Link href="/cart" className="hover:text-ink hover:underline">Cart</Link></li>
            <li><Link href="/account" className="hover:text-ink hover:underline">My orders</Link></li>
          </ul>
        </nav>

        <nav aria-label="Help and support" className="text-sm">
          <h2 className="mb-3 font-semibold">Help and safety</h2>
          <ul className="space-y-2 text-muted">
            <li><Link href="/help#ordering" className="hover:text-ink hover:underline">How ordering works</Link></li>
            <li><Link href="/help#payment" className="hover:text-ink hover:underline">Paying for your order</Link></li>
            <li><Link href="/help#returns" className="hover:text-ink hover:underline">Returns and refunds</Link></li>
            <li><Link href="/help#safety" className="hover:text-ink hover:underline">Shopping safely</Link></li>
            <li><Link href="/help#contact" className="hover:text-ink hover:underline">Contact U7</Link></li>
          </ul>
        </nav>

        <div className="text-sm">
          <h2 className="mb-3 font-semibold">For businesses</h2>
          <ul className="space-y-2 text-muted">
            <li><Link href="/sell" className="hover:text-ink hover:underline">Sell on U7</Link></li>
            <li><Link href="/seller" className="hover:text-ink hover:underline">Seller dashboard</Link></li>
            <li><Link href="/help#verification" className="hover:text-ink hover:underline">How verification works</Link></li>
          </ul>
          <p className="mt-4 text-muted">
            Call {SUPPORT_PHONE}
            <br />
            {SUPPORT_EMAIL}
          </p>
        </div>
      </Container>
      <div className="border-t border-line">
        <Container className="flex flex-col gap-2 py-5 text-xs text-muted sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} U7. Early version.</p>
          <p>U7 does not take payments. You pay the seller directly by MoMo or cash.</p>
        </Container>
      </div>
    </footer>
  );
}
