"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MAX_CART_QUANTITY } from "@/lib/constants";
import type { ProductWithSeller } from "@/lib/types";
import { CheckIcon, MinusIcon, PlusIcon } from "../icons";
import { buttonStyles, cn } from "../ui";
import { cartActions } from "./cart-store";

/** A row of buttons to pick one option (a size or a colour). */
function OptionPicker({
  label,
  options,
  value,
  onChange,
  missing,
}: {
  label: string;
  options: string[];
  value: string | null;
  onChange: (value: string) => void;
  missing: boolean;
}) {
  const id = `${label.toLowerCase()}-label`;
  return (
    <div className="space-y-2">
      <p id={id} className="text-sm font-medium">
        {label}: <span className="font-semibold">{value ?? <span className="font-normal text-muted">choose one</span>}</span>
      </p>
      <div role="radiogroup" aria-labelledby={id} className="flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = option === value;
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option)}
              className={cn(
                "min-h-11 min-w-11 rounded-xl border px-3 text-sm font-semibold transition-colors",
                selected
                  ? "border-brand-700 bg-brand-700 text-white"
                  : missing
                    ? "border-red-400 bg-white hover:bg-brand-50"
                    : "border-line bg-white hover:border-brand-600 hover:bg-brand-50",
              )}
            >
              {option}
            </button>
          );
        })}
      </div>
      {missing ? <p className="text-sm font-medium text-red-700">Please choose a {label.toLowerCase()}.</p> : null}
    </div>
  );
}

export function AddToCart({ product }: { product: ProductWithSeller }) {
  const router = useRouter();
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [size, setSize] = useState<string | null>(product.sizes.length === 1 ? product.sizes[0] : null);
  const [colour, setColour] = useState<string | null>(product.colours.length === 1 ? product.colours[0] : null);
  const [triedWithoutOptions, setTried] = useState(false);
  const outOfStock = product.stockStatus === "out_of_stock";
  const needsSize = product.sizes.length > 0 && !size;
  const needsColour = product.colours.length > 0 && !colour;

  /** Returns false (and shows what is missing) if a size or colour is not chosen. */
  function addToCart(): boolean {
    if (needsSize || needsColour) {
      setTried(true);
      return false;
    }
    cartActions.add(
      {
        productId: product.id,
        size,
        colour,
        name: product.name,
        price: product.price,
        image: product.images[0] ?? null,
        categorySlug: product.categorySlug,
        sellerId: product.sellerId,
        sellerName: product.seller.businessName,
        sellerVatRegistered: product.seller.vatRegistered,
        offersDelivery: product.offersDelivery,
        offersPickup: product.offersPickup,
        deliveryFee: product.deliveryFee,
      },
      quantity,
    );
    return true;
  }

  if (outOfStock) {
    return (
      <p className="rounded-xl bg-canvas p-4 text-sm text-muted">
        This item is out of stock. Contact the seller to ask when it will be available again.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {product.sizes.length > 0 ? (
        <OptionPicker
          label="Size"
          options={product.sizes}
          value={size}
          onChange={(v) => {
            setSize(v);
            setAdded(false);
          }}
          missing={triedWithoutOptions && needsSize}
        />
      ) : null}
      {product.colours.length > 0 ? (
        <OptionPicker
          label="Colour"
          options={product.colours}
          value={colour}
          onChange={(v) => {
            setColour(v);
            setAdded(false);
          }}
          missing={triedWithoutOptions && needsColour}
        />
      ) : null}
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
            if (addToCart()) router.push("/checkout");
          }}
        >
          Order now
        </button>
        <button
          type="button"
          className={buttonStyles.secondary}
          onClick={() => {
            if (addToCart()) setAdded(true);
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
