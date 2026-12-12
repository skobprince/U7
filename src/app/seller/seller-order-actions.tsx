"use client";

import Link from "next/link";
import { SubmitButton } from "@/components/forms/submit-button";
import { buttonStyles, cn } from "@/components/ui";
import { PAYOUT_STATUS_LABELS } from "@/lib/constants";
import { formatCedis } from "@/lib/format";
import type { Order } from "@/lib/types";
import { sellerOrderAction } from "./actions";

export function OrderActionButton({
  orderId,
  action,
  label,
  variant = "secondary",
  confirmText,
}: {
  orderId: string;
  action: "confirm" | "pack" | "cancel";
  label: string;
  variant?: "primary" | "secondary" | "danger";
  confirmText?: string;
}) {
  return (
    <form
      action={sellerOrderAction}
      onSubmit={(e) => {
        if (confirmText && !window.confirm(confirmText)) e.preventDefault();
      }}
    >
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="action" value={action} />
      <SubmitButton variant={variant} className="min-h-10 py-1.5" pendingLabel="Saving…">
        {label}
      </SubmitButton>
    </form>
  );
}

/** What the seller will be paid for an order. */
export function PayoutSummary({ order }: { order: Order }) {
  if (order.payoutAmount === null) return null;
  return (
    <p className="text-sm text-muted">
      You receive <strong className="text-ink">{formatCedis(order.payoutAmount)}</strong>
      {order.feeAmount ? ` (after the ${formatCedis(order.feeAmount)} payment fee)` : ""}
      {order.escrowStatus === "released" ? ` · ${PAYOUT_STATUS_LABELS[order.payoutStatus]}` : ""}
    </p>
  );
}

/** Short status and next step on the dashboard, with a link to the full order page. */
export function SellerOrderActions({ order }: { order: Order }) {
  if (order.paymentMethod !== "in_app") return null;
  const pickup = order.deliveryPreference === "pickup";
  const next =
    order.escrowStatus === "disputed"
      ? "The customer reported a problem. U7 will contact you before deciding."
      : order.escrowStatus !== "held"
        ? null
        : order.deliveredAt
          ? "Delivered. You will be paid when the customer confirms, or automatically after 3 days."
          : order.sentAt
            ? pickup
              ? "Ready for pickup. Enter the buyer's code when they collect it."
              : "On the way. Enter the buyer's delivery code when it is handed over."
            : order.packedAt
              ? `Packed. Next: ${pickup ? "mark it ready for pickup" : "send it and add the delivery details"}.`
              : "Paid. U7 is holding the money. Confirm and pack the order.";

  return (
    <div className="space-y-2">
      {next ? <p className={cn("text-sm", order.escrowStatus === "disputed" ? "font-medium text-red-800" : "text-ink/90")}>{next}</p> : null}
      {order.escrowStatus === "held" || order.escrowStatus === "released" || order.escrowStatus === "disputed" ? (
        <PayoutSummary order={order} />
      ) : null}
      <Link href={`/seller/orders/${order.id}`} className={cn(buttonStyles.secondary, "min-h-10 py-1.5")}>
        {order.escrowStatus === "held" && !order.deliveredAt ? "Manage and track order" : "View order"}
      </Link>
    </div>
  );
}
