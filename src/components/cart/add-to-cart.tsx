"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MAX_CART_QUANTITY } from "@/lib/constants";
import type { ProductWithSeller } from "@/lib/types";
import { CheckIcon, MinusIcon, PlusIcon } from "../icons";
import { buttonStyles, cn } from "../ui";
import { cartActions } from "./cart-store";

export function AddToCart({ product }: { product: ProductWithSeller }) {
  const router = useRouter();
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const outOfStock = product.stockStatus === "out_of_stock";

  function addToCart() {
    cartActions.add(
      {
        productId: product.id,
        name: product.name,
        price: product.price,
        image: product.images[0] ?? null,
        categorySlug: product.categorySlug,
        sellerId: product.sellerId,
        sellerName: product.seller.businessName,
        offersDelivery: product.offersDelivery,
        offersPickup: product.offersPickup,
        deliveryFee: product.deliveryFee,
      },
      quantity,
    );
  }

  if (outOfStock) {
    return (
      <p className="rounded-xl bg-canvas p-4 text-sm text-muted">
        This item is out of stock. Contact the seller to ask when it will be available again.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <span id="qty-label" className="text-sm font-medium">
          Quantity
        </span>
        <div className="flex items-center rounded-xl border border-line bg-white" role="group" aria-labelledby="qty-label">
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            disabled={quantity <= 1}
            className="flex size-11 items-center justify-center disabled:opacity-40"
            aria-label="Decrease quantity"
          >
            <MinusIcon />
          </button>
          <span className="w-10 text-center font-semibold" aria-live="polite">
            {quantity}
          </span>
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.min(MAX_CART_QUANTITY, q + 1))}
            disabled={quantity >= MAX_CART_QUANTITY}
            className="flex size-11 items-center justify-center disabled:opacity-40"
            aria-label="Increase quantity"
          >
            <PlusIcon />
          </button>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          className={buttonStyles.primary}
          onClick={() => {
            addToCart();
            router.push("/checkout");
          }}
        >
          Order now
        </button>
        <button
          type="button"
          className={buttonStyles.secondary}
          onClick={() => {
            addToCart();
            setAdded(true);
          }}
        >
          Add to cart
        </button>
      </div>

      <div aria-live="polite">
        {added ? (
          <p className="flex items-center gap-2 text-sm text-brand-800">
            <CheckIcon /> Added to your cart.
            <Link href="/cart" className={cn("font-semibold underline")}>
              View cart
            </Link>
          </p>
        ) : null}
      </div>
    </div>
  );
}
