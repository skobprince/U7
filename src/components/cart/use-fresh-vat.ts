"use client";

import { useEffect, useMemo, useState } from "react";
import { getSellerVatStatus } from "@/app/actions/vat";
import type { CartLine } from "@/lib/cart";

/** Cart lines with each seller's VAT status refreshed from the server. */
export function useFreshVat(lines: CartLine[]): CartLine[] {
  const [status, setStatus] = useState<Record<string, boolean>>({});
  const sellerKey = [...new Set(lines.map((l) => l.sellerId))].sort().join(",");

  useEffect(() => {
    if (!sellerKey) return;
    let cancelled = false;
    getSellerVatStatus(sellerKey.split(","))
      .then((result) => {
        if (!cancelled) setStatus(result);
      })
      .catch(() => {
        // Keep the stored values if the check fails.
      });
    return () => {
      cancelled = true;
    };
  }, [sellerKey]);

  return useMemo(
    () =>
      lines.map((l) => (l.sellerId in status ? { ...l, sellerVatRegistered: status[l.sellerId] } : l)),
    [lines, status],
  );
}
