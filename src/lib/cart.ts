// Cart maths shared by the cart page, checkout and demo-mode ordering.
// The database function place_order() uses the same rules, and its numbers are final.
import type { DeliveryPreference } from "./types";
import { vatIncluded } from "./vat";

export type CartLine = {
  productId: string;
  quantity: number;
  /** The size and colour the customer picked (null if the product has none). */
  size?: string | null;
  colour?: string | null;
  // Snapshot for display. Prices are checked again when the order is placed.
  name: string;
  price: number;
  image: string | null;
  categorySlug: string;
  sellerId: string;
  sellerName: string;
  offersDelivery: boolean;
  offersPickup: boolean;
  deliveryFee: number | null;
  /** The seller is VAT-registered, so the price includes 20% VAT. */
  sellerVatRegistered?: boolean;
};

/** The same product in another size or colour is a separate cart line. */
export function cartLineKey(line: Pick<CartLine, "productId" | "size" | "colour">): string {
  return `${line.productId}|${line.size ?? ""}|${line.colour ?? ""}`;
}

/** "Size M · Colour Red", or "" if there are no options. */
export function describeOptions(line: { size?: string | null; colour?: string | null }): string {
  return [line.size ? `Size ${line.size}` : null, line.colour ? `Colour ${line.colour}` : null]
    .filter(Boolean)
    .join(" · ");
}

export type SellerGroup = {
  sellerId: string;
  sellerName: string;
  lines: CartLine[];
  subtotal: number;
  /** null means the seller will confirm the delivery fee. */
  deliveryFee: number | null;
  total: number;
  /** VAT included in the total, if the seller is VAT-registered. */
  vatIncluded: number | null;
};

export function groupCartBySeller(
  lines: CartLine[],
  preference: DeliveryPreference | null,
): SellerGroup[] {
  const groups = new Map<string, CartLine[]>();
  for (const line of lines) {
    groups.set(line.sellerId, [...(groups.get(line.sellerId) ?? []), line]);
  }

  return [...groups.entries()]
    .map(([sellerId, sellerLines]) => {
      const subtotal = sellerLines.reduce((sum, l) => sum + l.price * l.quantity, 0);
      let deliveryFee: number | null;
      if (preference === "pickup") {
        deliveryFee = 0;
      } else if (sellerLines.some((l) => l.deliveryFee === null)) {
        deliveryFee = null;
      } else {
        deliveryFee = Math.max(...sellerLines.map((l) => l.deliveryFee ?? 0));
      }
      return {
        sellerId,
        sellerName: sellerLines[0].sellerName,
        lines: sellerLines,
        subtotal,
        deliveryFee,
        total: subtotal + (deliveryFee ?? 0),
        vatIncluded: sellerLines[0].sellerVatRegistered ? vatIncluded(subtotal + (deliveryFee ?? 0)) : null,
      };
    })
    .sort((a, b) => a.sellerName.localeCompare(b.sellerName));
}

/** Which delivery choices every item in the cart supports. */
export function availablePreferences(lines: CartLine[]): DeliveryPreference[] {
  const options: DeliveryPreference[] = [];
  if (lines.length > 0 && lines.every((l) => l.offersDelivery)) options.push("delivery");
  if (lines.length > 0 && lines.every((l) => l.offersPickup)) options.push("pickup");
  return options;
}
