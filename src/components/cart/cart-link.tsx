"use client";

import Link from "next/link";
import { CartIcon } from "../icons";
import { useCartCount } from "./cart-store";

export function CartLink() {
  const count = useCartCount();
  return (
    <Link
      href="/cart"
      className="relative flex min-h-11 items-center gap-2 rounded-xl px-3 text-white hover:bg-white/10"
      aria-label={count > 0 ? `Cart, ${count} item${count === 1 ? "" : "s"}` : "Cart"}
    >
      <CartIcon className="text-2xl" />
      <span className="hidden text-sm font-medium sm:inline">Cart</span>
      {count > 0 ? (
        <span className="absolute right-0.5 top-0.5 flex min-w-5 items-center justify-center rounded-full bg-gold-400 px-1 text-xs font-bold text-ink sm:static">
          {count}
        </span>
      ) : null}
    </Link>
  );
}
