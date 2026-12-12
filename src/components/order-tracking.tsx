import { COURIER_LABELS, ORDER_EVENT_LABELS, STATION_COURIERS } from "@/lib/constants";
import { formatDate, formatPhone, telLink } from "@/lib/format";
import type { Order, OrderEvent } from "@/lib/types";
import { CheckIcon, PhoneIcon, TruckIcon } from "./icons";
import { buttonStyles, cn } from "./ui";

const TIME = new Intl.DateTimeFormat("en-GH", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Africa/Accra",
});

function formatDay(iso: string) {
  return new Intl.DateTimeFormat("en-GH", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Accra" }).format(
    new Date(`${iso}T12:00:00Z`),
  );
}

/** The main steps of an order, ticked off as they happen. */
export function OrderProgress({ order }: { order: Order }) {
  const pickup = order.deliveryPreference === "pickup";
  const steps = [
    { label: "Paid", done: Boolean(order.paidAt) },
    { label: "Confirmed", done: order.status !== "new" || Boolean(order.packedAt || order.sentAt) },
    { label: "Packed", done: Boolean(order.packedAt || order.sentAt) },
    { label: pickup ? "Ready for pickup" : "On the way", done: Boolean(order.sentAt) },
    { label: pickup ? "Collected" : "Delivered", done: Boolean(order.deliveredAt || order.receivedAt) },
  ];
  const current = steps.findIndex((s) => !s.done);

  return (
    <ol className="grid grid-cols-5 gap-1 text-center text-[11px] font-medium sm:text-xs" aria-label="Order progress">
      {steps.map((step, i) => (
        <li key={step.label} className="space-y-1.5" aria-current={i === current ? "step" : undefined}>
          <span
            className={cn(
              "mx-auto flex size-8 items-center justify-center rounded-full border-2 text-sm",
              step.done
                ? "border-brand-700 bg-brand-700 text-white"
                : i === current
                  ? "border-brand-700 bg-white text-brand-800"
                  : "border-line bg-white text-muted",
            )}
          >
            {step.done ? <CheckIcon /> : i + 1}
          </span>
          <span className={step.done || i === current ? "text-ink" : "text-muted"}>{step.label}</span>
        </li>
      ))}
    </ol>
  );
}

/** How the parcel is travelling: courier, contact, waybill, where to collect, when. */
export function CourierDetails({ order, photoUrl }: { order: Order; photoUrl?: string | null }) {
  if (!order.sentAt || !order.courier) return null;
  const station = STATION_COURIERS.includes(order.courier);
  return (
    <section className="space-y-3 rounded-2xl border border-line bg-white p-4 sm:p-5" aria-labelledby="courier-heading">
      <h2 id="courier-heading" className="flex items-center gap-2 font-semibold">
        <TruckIcon className="text-brand-700" /> {COURIER_LABELS[order.courier]}
        {order.courierName ? <span className="font-normal text-muted">· {order.courierName}</span> : null}
      </h2>
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
        {order.trackingNumber ? (
          <>
            <dt className="text-muted">{station ? "Waybill number" : "Tracking number"}</dt>
            <dd className="font-mono font-semibold">{order.trackingNumber}</dd>
          </>
        ) : null}
        {order.pickupPoint ? (
          <>
            <dt className="text-muted">{order.courier === "pickup" ? "Collect from" : station ? "Collect at" : "Drop-off point"}</dt>
            <dd>{order.pickupPoint}</dd>
          </>
        ) : null}
        {order.expectedDelivery ? (
          <>
            <dt className="text-muted">{order.courier === "pickup" || station ? "Ready from" : "Expected"}</dt>
            <dd>{formatDay(order.expectedDelivery)}</dd>
          </>
        ) : null}
        <dt className="text-muted">Sent</dt>
        <dd>{TIME.format(new Date(order.sentAt))}</dd>
      </dl>
      {order.courierPhone ? (
        <a href={telLink(order.courierPhone)} className={cn(buttonStyles.secondary, "w-full sm:w-auto")}>
          <PhoneIcon /> Call {order.courier === "own_rider" || order.courier === "yango" || order.courier === "bolt" ? "the rider" : "the contact"}:{" "}
          {formatPhone(order.courierPhone)}
        </a>
      ) : null}
      {photoUrl ? (
        <a href={photoUrl} target="_blank" rel="noopener noreferrer" className="block w-fit">
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link */}
          <img src={photoUrl} alt="Photo of the parcel or waybill" className="h-32 rounded-xl border border-line object-cover" />
          <span className="text-xs text-brand-700 underline">Open photo</span>
        </a>
      ) : null}
    </section>
  );
}

/** Everything that has happened to the order, newest first. */
export function OrderTimeline({ events, createdAt }: { events: OrderEvent[]; createdAt: string }) {
  const items = [...events].reverse();
  return (
    <section className="space-y-3" aria-labelledby="timeline-heading">
      <h2 id="timeline-heading" className="font-semibold">
        Tracking history
      </h2>
      <ol className="relative space-y-4 border-l-2 border-line pl-5">
        {items.map((e, i) => (
          <li key={e.id} className="relative">
            <span
              className={cn(
                "absolute -left-[27px] top-1 size-3 rounded-full border-2 border-white",
                i === 0 ? "bg-brand-700" : e.kind === "problem" || e.kind.startsWith("code") ? "bg-red-500" : "bg-gray-300",
              )}
            />
            <p className="text-sm font-semibold">{ORDER_EVENT_LABELS[e.kind]}</p>
            {e.note ? <p className="text-sm text-ink/90">{e.note}</p> : null}
            <p className="text-xs text-muted">{TIME.format(new Date(e.createdAt))}</p>
          </li>
        ))}
        <li className="relative">
          <span className="absolute -left-[27px] top-1 size-3 rounded-full border-2 border-white bg-gray-300" />
          <p className="text-sm font-semibold">Order placed</p>
          <p className="text-xs text-muted">{formatDate(createdAt)}</p>
        </li>
      </ol>
    </section>
  );
}
