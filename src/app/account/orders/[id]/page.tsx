import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, ShieldIcon } from "@/components/icons";
import { OrderCard } from "@/components/order-card";
import { CourierDetails, OrderProgress, OrderTimeline } from "@/components/order-tracking";
import { SetupRequired } from "@/components/setup-required";
import { Container, Notice } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getDeliveryCode, getOrder, getParcelPhotoUrl, listOrderEvents } from "@/lib/data/tracking";
import { formatPhone, isOlderThan, telLink } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { CustomerOrderActions } from "../../order-actions";

export const metadata: Metadata = { title: "Track order", robots: { index: false } };

const NOT_SENT_DAYS = 3;

export default async function TrackOrderPage({ params }: PageProps<"/account/orders/[id]">) {
  if (!isSupabaseConfigured()) return <SetupRequired feature="Order tracking" />;
  const { id } = await params;
  const viewer = await requireViewer(`/account/orders/${id}`);

  const order = await getOrder(id);
  if (!order || order.paymentMethod !== "in_app") notFound();
  // Sellers and admins have their own pages; this one is for the buyer.
  if (viewer.role !== "admin" && order.sellerId === viewer.seller?.id) notFound();

  const [events, code, photoUrl] = await Promise.all([
    listOrderEvents(order.id),
    getDeliveryCode(order.id),
    getParcelPhotoUrl(order.parcelPhoto),
  ]);
  const pickup = order.deliveryPreference === "pickup";
  const notSentYet =
    order.escrowStatus === "held" &&
    !order.sentAt &&
    isOlderThan(order.paidAt, NOT_SENT_DAYS);

  return (
    <Container className="max-w-3xl space-y-6 py-8">
      <Link href="/account" className="inline-flex items-center gap-1 text-sm text-brand-700 underline">
        <ArrowLeftIcon /> My orders
      </Link>
      <div>
        <h1 className="text-2xl font-bold">Track your order</h1>
        <p className="text-sm text-muted">
          <span className="font-mono">{order.reference}</span> from{" "}
          <Link href={`/sellers/${order.sellerId}`} className="underline">
            {order.sellerName}
          </Link>
        </p>
      </div>

      {order.escrowStatus === "unpaid" || order.escrowStatus === "cancelled" ? (
        <Notice tone="warning">This order was not paid, so it is not being sent.</Notice>
      ) : (
        <OrderProgress order={order} />
      )}

      {code ? (
        <section className="space-y-2 rounded-2xl border-2 border-brand-700 bg-brand-50 p-4 sm:p-5" aria-labelledby="code-heading">
          <h2 id="code-heading" className="flex items-center gap-2 font-semibold">
            <ShieldIcon className="text-brand-700" /> Your delivery code
          </h2>
          <p className="font-mono text-4xl font-extrabold tracking-[0.4em] text-brand-800">{code}</p>
          <p className="text-sm text-ink/90">
            Give this code to the {pickup ? "seller" : "rider"} <strong>only when you have your parcel and have checked it</strong>.
            The seller needs it to mark the order delivered. Never share it on the phone before you have the item.
          </p>
        </section>
      ) : null}

      {notSentYet ? (
        <Notice tone="warning" title="Not sent yet">
          The seller has not sent your order {NOT_SENT_DAYS} days after you paid. Call them on{" "}
          <a href={telLink(order.sellerPhone ?? "")} className="font-semibold underline">
            {order.sellerPhone ? formatPhone(order.sellerPhone) : "their number"}
          </a>
          , or report a problem below. Your money is still held safely.
        </Notice>
      ) : null}

      <CourierDetails order={order} photoUrl={photoUrl} />

      <CustomerOrderActions order={order} />

      <OrderTimeline events={events} createdAt={order.createdAt} />

      <OrderCard order={order} heading={order.sellerName} />
    </Container>
  );
}
