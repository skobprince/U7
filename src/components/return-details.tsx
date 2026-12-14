import { RETURN_COURIER_LABELS } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import type { Order } from "@/lib/types";
import { ReturnIcon } from "./icons";

/** Where a return stands: the address to send to, how it was sent, and whether it arrived. */
export function ReturnDetails({ order, photoUrl, viewer }: { order: Order; photoUrl?: string | null; viewer: "buyer" | "seller" | "admin" }) {
  if (!order.returnStatus) return null;

  const headline =
    order.returnStatus === "awaiting_shipment"
      ? viewer === "buyer"
        ? "Send the item back to get your refund"
        : "Waiting for the buyer to send the item back"
      : order.returnStatus === "shipped"
        ? viewer === "seller"
          ? "The buyer has sent the item back"
          : "Item sent back. Waiting for the seller to confirm"
        : order.returnStatus === "received"
          ? "The seller received the returned item"
          : "The seller reported a problem with the return. U7 is reviewing it";

  return (
    <section
      className={`space-y-2 rounded-2xl border p-4 text-sm sm:p-5 ${order.returnStatus === "problem" ? "border-red-200 bg-red-50" : "border-line bg-white"}`}
      aria-labelledby={`return-${order.id}`}
    >
      <h2 id={`return-${order.id}`} className="flex items-center gap-2 font-semibold">
        <ReturnIcon className="text-brand-700" /> {headline}
      </h2>
      <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
        {order.returnAddress ? (
          <>
            <dt className="text-muted">Send to</dt>
            <dd className="font-medium">{order.returnAddress}</dd>
          </>
        ) : null}
        {order.returnInstructions ? (
          <>
            <dt className="text-muted">Seller&apos;s instructions</dt>
            <dd>{order.returnInstructions}</dd>
          </>
        ) : null}
        {order.returnRequestedAt ? (
          <>
            <dt className="text-muted">Asked for</dt>
            <dd>{formatDate(order.returnRequestedAt)}</dd>
          </>
        ) : null}
        {order.returnCourier ? (
          <>
            <dt className="text-muted">Sent back by</dt>
            <dd>
              {RETURN_COURIER_LABELS[order.returnCourier]}
              {order.returnShippedAt ? ` on ${formatDate(order.returnShippedAt)}` : ""}
            </dd>
          </>
        ) : null}
        {order.returnTracking ? (
          <>
            <dt className="text-muted">Waybill / tracking</dt>
            <dd className="font-mono font-semibold">{order.returnTracking}</dd>
          </>
        ) : null}
        {order.returnNote ? (
          <>
            <dt className="text-muted">Buyer&apos;s note</dt>
            <dd>{order.returnNote}</dd>
          </>
        ) : null}
        {order.returnReceivedAt ? (
          <>
            <dt className="text-muted">Received</dt>
            <dd>{formatDate(order.returnReceivedAt)}</dd>
          </>
        ) : null}
      </dl>
      {photoUrl ? (
        <a href={photoUrl} target="_blank" rel="noopener noreferrer" className="block w-fit">
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link */}
          <img src={photoUrl} alt="Photo of the returned parcel" className="h-28 rounded-xl border border-line object-cover" />
          <span className="text-xs text-brand-700 underline">Open photo</span>
        </a>
      ) : null}
    </section>
  );
}
