import { ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS, DELIVERY_PREFERENCE_LABELS } from "@/lib/constants";
import { formatCedis, formatDate } from "@/lib/format";
import type { Order, OrderStatus } from "@/lib/types";
import type { ReactNode } from "react";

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

/** Order summary used on "My orders" and in the seller dashboard. */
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
      {details}
      {actions}
    </article>
  );
}
