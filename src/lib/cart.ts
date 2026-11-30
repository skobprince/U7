// Cart maths shared by the cart page, checkout and demo-mode ordering.
// The database function place_order() uses the same rules, and its numbers are final.
import type { DeliveryPreference } from "./types";

export type CartLine = {
  productId: string;
  quantity: number;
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
};

export type SellerGroup = {
  sellerId: string;
  sellerName: string;
  lines: CartLine[];
  subtotal: number;
  /** null means the seller will confirm the delivery fee. */
  deliveryFee: number | null;
  total: number;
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
