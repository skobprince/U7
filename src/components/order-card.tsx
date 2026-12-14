import {
  DELIVERY_PREFERENCE_LABELS,
  ESCROW_STATUS_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
} from "@/lib/constants";
import { formatCedis, formatDate } from "@/lib/format";
import type { EscrowStatus, Order, OrderStatus } from "@/lib/types";
import { Fragment, type ReactNode } from "react";
import { vatBreakdown } from "@/lib/vat";

const STATUS_TONES: Record<OrderStatus, string> = {
  new: "bg-gold-100 text-ink",
  confirmed: "bg-sky-100 text-sky-900",
  completed: "bg-brand-100 text-brand-800",
  cancelled: "bg-gray-200 text-muted",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_TONES[status]}`}>
      {ORDER_STATUS_LABELS[status]}
    </span>
  );
}

const ESCROW_TONES: Record<EscrowStatus, string> = {
  unpaid: "bg-gray-100 text-muted",
  held: "bg-brand-50 text-brand-800",
  disputed: "bg-red-50 text-red-800",
  released: "bg-brand-100 text-brand-800",
  refund_pending: "bg-sky-50 text-sky-900",
  refunding: "bg-sky-50 text-sky-900",
  refunded: "bg-sky-100 text-sky-900",
  cancelled: "bg-gray-100 text-muted",
};

export function EscrowBadge({ status }: { status: EscrowStatus }) {
  return (
    <span className={`inline-flex rounded-lg px-2.5 py-1 text-xs font-semibold ${ESCROW_TONES[status]}`}>
      {ESCROW_STATUS_LABELS[status]}
    </span>
  );
}

/** Where the refund is: sent to Paystack, completed, or failed. */
function RefundLine({ order }: { order: Order }) {
  if (order.refundStatus === "processed") {
    return (
      <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-900">
        <strong>Refund completed</strong>
        {order.refundCompletedAt ? ` on ${formatDate(order.refundCompletedAt)}` : ""}: {formatCedis(order.total)} returned
        to the card or MoMo wallet used.{order.refundReference ? ` Reference: ${order.refundReference}.` : ""}
      </p>
    );
  }
  if (order.refundStatus === "failed") {
    return (
      <p className="rounded-xl bg-red-50 p-3 text-sm text-red-900">
        <strong>Refund not completed yet.</strong> Paystack could not return the money the first time. U7 is retrying it.
      </p>
    );
  }
  return (
    <p className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900">
      <strong>Refund on the way:</strong> {formatCedis(order.total)}
      {order.refundedAt ? ` sent to Paystack on ${formatDate(order.refundedAt)}` : ""}. Mobile Money is usually quick;
      cards can take 5 to 10 working days.
    </p>
  );
}

/** The VAT inside a VAT-registered seller's order total, split into its parts. */
function VatLine({ order }: { order: Order }) {
  const { net, parts } = vatBreakdown(order.total);
  return (
    <details className="text-xs text-muted">
      <summary className="cursor-pointer">
        Includes VAT, NHIL and GETFund (20%): {formatCedis(order.vatAmount ?? 0)}
        {order.vatNumber ? ` · Seller VAT no. ${order.vatNumber}` : ""}
      </summary>
      <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 pl-4">
        <dt>Price before tax</dt>
        <dd className="text-right">{formatCedis(net)}</dd>
        {parts.map((p) => (
          <Fragment key={p.name}>
            <dt>
              {p.name} ({p.rate}%)
            </dt>
            <dd className="text-right">{formatCedis(p.amount)}</dd>
          </Fragment>
        ))}
      </dl>
    </details>
  );
}

/** Order summary used on "My orders", the seller dashboard and the admin page. */
export function OrderCard({
  order,
  heading,
  details,
  actions,
}: {
  order: Order;
  heading: ReactNode;
  details?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <article className="space-y-3 rounded-2xl border border-line bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{heading}</p>
          <p className="text-xs text-muted">
            <span className="font-mono">{order.reference}</span> · {formatDate(order.createdAt)}
          </p>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>
      <ul className="space-y-1 text-sm">
        {order.items.map((item, i) => (
          <li key={`${item.productId}-${i}`} className="flex justify-between gap-2">
            <span>
              {item.quantity} × {item.productName}
              {item.size || item.colour ? (
                <span className="ml-1 rounded-md bg-gold-100 px-1.5 py-0.5 text-xs font-semibold text-ink">
                  {[item.size ? `Size ${item.size}` : null, item.colour].filter(Boolean).join(" · ")}
                </span>
              ) : null}
            </span>
            <span className="shrink-0">{formatCedis(item.lineTotal)}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-3 text-sm">
        <span className="text-muted">
          {DELIVERY_PREFERENCE_LABELS[order.deliveryPreference]} · {PAYMENT_METHOD_LABELS[order.paymentMethod]}
          {order.deliveryFee === null ? " · delivery fee to be confirmed" : ""}
        </span>
        <span className="font-semibold">Total {formatCedis(order.total)}</span>
      </div>
      {order.vatRegistered && order.vatAmount !== null ? <VatLine order={order} /> : null}
      {order.paymentMethod === "in_app" ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <EscrowBadge status={order.escrowStatus} />
          {order.deliveredAt && order.escrowStatus === "held" ? (
            <span className="text-muted">Delivered {formatDate(order.deliveredAt)}</span>
          ) : null}
        </div>
      ) : null}
      {order.disputeReason && (order.escrowStatus === "disputed" || order.resolutionNote) ? (
        <p className="rounded-xl bg-red-50 p-3 text-sm text-red-900">
          <span className="font-semibold">Problem reported: </span>
          {order.disputeReason}
        </p>
      ) : null}
      {order.paymentMethod === "in_app" && (order.escrowStatus === "refunded" || order.refundStatus === "failed") ? (
        <RefundLine order={order} />
      ) : null}
      {order.resolutionNote && order.escrowStatus !== "held" ? (

        <p className="text-sm text-muted">U7 note: {order.resolutionNote}</p>
      ) : null}
      {details}
      {actions}
    </article>
  );
}
