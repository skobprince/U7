"use client";

// A tiny cart store kept in localStorage, read with useSyncExternalStore so
// the server render and first client render always match (empty cart).
import { useSyncExternalStore } from "react";
import { cartLineKey, type CartLine } from "@/lib/cart";
import { MAX_CART_QUANTITY } from "@/lib/constants";

const STORAGE_KEY = "u7-cart-v1";
const EMPTY: CartLine[] = [];

let cache: CartLine[] | null = null;
const listeners = new Set<() => void>();

function read(): CartLine[] {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cache = Array.isArray(parsed) ? (parsed as CartLine[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(lines: CartLine[]) {
  cache = lines;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  } catch {
    // Storage may be full or blocked (private mode). The cart still works for this visit.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useCart(): CartLine[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function useCartCount(): number {
  const lines = useCart();
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}

export const cartActions = {
  add(line: Omit<CartLine, "quantity">, quantity = 1) {
    const lines = read();
    const key = cartLineKey(line);
    const existing = lines.find((l) => cartLineKey(l) === key);
    if (existing) {
      write(
        lines.map((l) =>
          cartLineKey(l) === key ? { ...line, quantity: Math.min(MAX_CART_QUANTITY, l.quantity + quantity) } : l,
        ),
      );
    } else {
      write([...lines, { ...line, quantity: Math.min(MAX_CART_QUANTITY, quantity) }]);
    }
  },
  /** `key` comes from cartLineKey(line). */
  setQuantity(key: string, quantity: number) {
    const q = Math.max(1, Math.min(MAX_CART_QUANTITY, Math.round(quantity)));
    write(read().map((l) => (cartLineKey(l) === key ? { ...l, quantity: q } : l)));
  },
  remove(key: string) {
    write(read().filter((l) => cartLineKey(l) !== key));
  },
  clear() {
    write([]);
  },
};
