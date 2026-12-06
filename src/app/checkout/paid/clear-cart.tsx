"use client";

import { useEffect } from "react";
import { cartActions } from "@/components/cart/cart-store";

/** Empties the cart once the payment is confirmed. */
export function ClearCart() {
  useEffect(() => {
    cartActions.clear();
  }, []);
  return null;
}
