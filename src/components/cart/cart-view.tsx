"use client";

import Link from "next/link";
import { cartLineKey, describeOptions, groupCartBySeller } from "@/lib/cart";
import { MAX_CART_QUANTITY, PAYMENT_SAFETY_MESSAGE } from "@/lib/constants";
import { formatCedis } from "@/lib/format";
import { vatIncluded } from "@/lib/vat";
import type { CategorySlug } from "@/lib/types";
import { CartIcon, MinusIcon, PlusIcon, ShieldIcon, TrashIcon } from "../icons";
import { ProductImage } from "../product-image";
import { ButtonLink, EmptyState, Notice } from "../ui";
import { cartActions, useCart } from "./cart-store";
import { useFreshVat } from "./use-fresh-vat";

export function CartView() {
  const lines = useFreshVat(useCart());
  // Assume delivery on the cart page; the customer chooses at checkout.
  const groups = groupCartBySeller(lines, "delivery");
  const subtotal = groups.reduce((sum, g) => sum + g.subtotal, 0);
  // VAT inside the item prices of VAT-registered sellers (delivery is added at checkout).
  const itemsVat = groups.reduce((sum, g) => sum + (g.vatIncluded !== null ? vatIncluded(g.subtotal) : 0), 0);

  if (lines.length === 0) {
    return (
      <EmptyState
        icon={<CartIcon />}
        title="Your cart is empty"
        action={<ButtonLink href="/products">Browse products</ButtonLink>}
      >
        Find something you like and tap &ldquo;Add to cart&rdquo;.
      </EmptyState>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
      <div className="space-y-4">
        {groups.length > 1 ? (
          <Notice tone="info">
            Your cart has items from {groups.length} sellers. Each seller gets a separate order and
            will contact you about their part.
          </Notice>
        ) : null}

        {groups.map((group) => (
          <section key={group.sellerId} className="rounded-2xl border border-line bg-white">
            <h2 className="border-b border-line px-4 py-3 text-sm font-semibold">
              Sold by{" "}
              <Link href={`/sellers/${group.sellerId}`} className="text-brand-700 underline">
                {group.sellerName}
              </Link>
            </h2>
            <ul className="divide-y divide-line">
              {group.lines.map((line) => (
                <li key={cartLineKey(line)} className="flex gap-3 p-4">
                  <ProductImage
                    src={line.image}
                    alt={line.name}
                    categorySlug={line.categorySlug as CategorySlug}
                    sizes="80px"
                    className="size-20 shrink-0 rounded-xl"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex justify-between gap-2">
                      <Link href={`/products/${line.productId}`} className="font-medium hover:underline">
                        {line.name}
                      </Link>
                      <p className="shrink-0 font-semibold">{formatCedis(line.price * line.quantity)}</p>
                    </div>
                    {describeOptions(line) ? (
                      <p className="text-sm font-medium text-ink/90">{describeOptions(line)}</p>
                    ) : null}
                    <p className="text-sm text-muted">{formatCedis(line.price)} each</p>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center rounded-lg border border-line">
                        <button
                          type="button"
                          className="flex size-10 items-center justify-center disabled:opacity-40"
                          onClick={() => cartActions.setQuantity(cartLineKey(line), line.quantity - 1)}
                          disabled={line.quantity <= 1}
                          aria-label={`Decrease quantity of ${line.name}`}
                        >
                          <MinusIcon />
                        </button>
                        <span className="w-8 text-center text-sm font-semibold">{line.quantity}</span>
                        <button
                          type="button"
                          className="flex size-10 items-center justify-center disabled:opacity-40"
                          onClick={() => cartActions.setQuantity(cartLineKey(line), line.quantity + 1)}
                          disabled={line.quantity >= MAX_CART_QUANTITY}
                          aria-label={`Increase quantity of ${line.name}`}
                        >
                          <PlusIcon />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => cartActions.remove(cartLineKey(line))}
                        className="flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm text-red-700 hover:bg-red-50"
                      >
                        <TrashIcon /> Remove
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <aside className="space-y-4 rounded-2xl border border-line bg-white p-5 lg:sticky lg:top-24">
        <h2 className="font-semibold">Summary</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt>Items</dt>
            <dd>{formatCedis(subtotal)}</dd>
          </div>
          <div className="flex justify-between text-muted">
            <dt>Delivery</dt>
            <dd>Chosen at checkout</dd>
          </div>
          {itemsVat > 0 ? (
            <div className="flex justify-between text-muted">
              <dt>Includes VAT (20%)</dt>
              <dd>{formatCedis(itemsVat)}</dd>
            </div>
          ) : null}
        </dl>
        <ButtonLink href="/checkout" className="w-full">
          Continue to checkout
        </ButtonLink>
        <p className="flex items-start gap-2 rounded-xl bg-brand-50 p-3 text-xs text-ink/90">
          <ShieldIcon className="mt-0.5 shrink-0 text-brand-700" />
          <span>{PAYMENT_SAFETY_MESSAGE}</span>
        </p>
      </aside>
    </div>
  );
}
