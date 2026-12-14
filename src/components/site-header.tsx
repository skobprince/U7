import Link from "next/link";
import { signOutAction } from "@/app/actions/auth";
import { getViewer } from "@/lib/auth";
import { CATEGORIES } from "@/lib/constants";
import { CartLink } from "./cart/cart-link";
import { DismissableMenu } from "./dismissable-menu";
import { UserIcon } from "./icons";
import { Logo } from "./logo";
import { SearchForm } from "./search-form";
import { Container } from "./ui";

export async function SiteHeader() {
  const viewer = await getViewer();

  return (
    <header className="z-30 bg-brand-800 md:sticky md:top-0 text-white shadow-sm">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-ink"
      >
        Skip to main content
      </a>
      <Container className="flex items-center gap-3 py-2.5">
        <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="U7 home">
          <Logo />
        </Link>

        <SearchForm className="hidden max-w-xl flex-1 md:flex" id="search-desktop" />

        <nav aria-label="Account" className="ml-auto flex items-center gap-1">
          <Link
            href="/help"
            className="hidden min-h-11 items-center rounded-xl px-3 text-sm font-medium hover:bg-white/10 sm:flex"
          >
            Help
          </Link>

          {viewer ? (
            <DismissableMenu className="relative">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-sm font-medium hover:bg-white/10 [&::-webkit-details-marker]:hidden">
                <UserIcon className="text-xl" />
                <span className="hidden max-w-32 truncate sm:inline">
                  {viewer.fullName || "My account"}
                </span>
                <span className="sr-only sm:hidden">Account menu</span>
              </summary>
              <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-white py-1 text-sm text-ink shadow-lg">
                <p className="truncate border-b border-line px-4 py-2 text-xs text-muted">{viewer.email}</p>
                <Link href="/account" className="block px-4 py-2.5 hover:bg-brand-50">
                  My orders
                </Link>
                <Link href="/seller" className="block px-4 py-2.5 hover:bg-brand-50">
                  {viewer.seller ? "Seller dashboard" : "Start selling"}
                </Link>
                {viewer.role === "admin" ? (
                  <Link href="/admin" className="block px-4 py-2.5 hover:bg-brand-50">
                    Admin
                  </Link>
                ) : null}
                <form action={signOutAction} className="border-t border-line">
                  <button type="submit" className="w-full px-4 py-2.5 text-left hover:bg-brand-50">
                    Sign out
                  </button>
                </form>
              </div>
            </DismissableMenu>
          ) : (
            <Link
              href="/sign-in"
              className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium hover:bg-white/10"
            >
              <UserIcon className="text-xl" />
              <span>Sign in</span>
            </Link>
          )}

          <CartLink />
        </nav>
      </Container>

      <Container className="pb-3 md:hidden">
        <SearchForm id="search-mobile" />
      </Container>

      <nav aria-label="Categories" className="border-t border-white/10 bg-brand-900">
        <Container>
          <ul className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto py-1.5 text-sm">
            <li>
              <Link href="/products" className="block whitespace-nowrap rounded-lg px-3 py-1.5 hover:bg-white/10">
                All products
              </Link>
            </li>
            {CATEGORIES.map((category) => (
              <li key={category.slug}>
                <Link
                  href={`/products?category=${category.slug}`}
                  className="block whitespace-nowrap rounded-lg px-3 py-1.5 text-white/90 hover:bg-white/10 hover:text-white"
                >
                  {category.name}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/sell"
                className="block whitespace-nowrap rounded-lg px-3 py-1.5 font-semibold text-gold-400 hover:bg-white/10"
              >
                Sell on U7
              </Link>
            </li>
          </ul>
        </Container>
      </nav>
    </header>
  );
}
