"use client";

import { SubmitButton } from "@/components/forms/submit-button";
import { PAYOUT_STATUS_LABELS } from "@/lib/constants";
import { formatCedis } from "@/lib/format";
import type { Order } from "@/lib/types";
import { sellerOrderAction } from "./actions";

function ActionButton({
  order,
  action,
  label,
  variant = "secondary",
  confirmText,
}: {
  order: Order;
  action: "confirm" | "deliver" | "cancel";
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
      <input type="hidden" name="orderId" value={order.id} />
      <input type="hidden" name="action" value={action} />
      <SubmitButton variant={variant} className="min-h-10 py-1.5" pendingLabel="Saving…">
        {label}
      </SubmitButton>
    </form>
  );
}

/** What a seller can do with a paid order, and what they will be paid. */
export function SellerOrderActions({ order }: { order: Order }) {
  if (order.paymentMethod !== "in_app") return null;

  const payout =
    order.payoutAmount !== null ? (
      <p className="text-sm text-muted">
        You receive <strong className="text-ink">{formatCedis(order.payoutAmount)}</strong>
        {order.feeAmount ? ` (after the ${formatCedis(order.feeAmount)} payment fee)` : ""}
        {order.escrowStatus === "released" ? ` · ${PAYOUT_STATUS_LABELS[order.payoutStatus]}` : ""}
      </p>
    ) : null;

  if (order.escrowStatus !== "held") {
    return (
      <div className="space-y-1">
        {order.escrowStatus === "disputed" ? (
          <p className="text-sm font-medium text-red-800">
            The customer reported a problem. U7 will contact you before deciding.
          </p>
        ) : null}
        {order.escrowStatus === "released" || order.escrowStatus === "disputed" ? payout : null}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-sm text-ink/90">
        {order.deliveredAt
          ? "Marked as delivered. You will be paid when the customer confirms, or automatically after 3 days."
          : "The customer has paid. U7 is holding the money. Deliver the order, then mark it as delivered."}
      </p>
      {payout}
      {!order.deliveredAt ? (
        <div className="flex flex-wrap gap-2">
          {order.status === "new" ? <ActionButton order={order} action="confirm" label="Confirm order" variant="primary" /> : null}
          <ActionButton
            order={order}
            action="deliver"
            label={order.deliveryPreference === "pickup" ? "Mark as collected" : "Mark as delivered"}
            confirmText="Has the customer received this order?"
          />
          <ActionButton
            order={order}
            action="cancel"
            label="Cancel and refund"
            variant="danger"
            confirmText="Cancel this order? The customer will get all their money back."
          />
        </div>
      ) : null}
    </div>
  );
}
