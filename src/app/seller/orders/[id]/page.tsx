import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SubmitButton } from "@/components/forms/submit-button";
import { ArrowLeftIcon } from "@/components/icons";
import { OrderCard } from "@/components/order-card";
import { ReturnDetails } from "@/components/return-details";
import { CourierDetails, OrderProgress, OrderTimeline } from "@/components/order-tracking";
import { SetupRequired } from "@/components/setup-required";
import { Card, Container, Notice } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { getOrder, getParcelPhotoUrl, listOrderEvents } from "@/lib/data/tracking";
import { formatPhone, telLink, whatsappLink } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { addTrackingNoteAction } from "../../actions";
import { OrderActionButton, PayoutSummary } from "../../seller-order-actions";
import { DeliverForm } from "./deliver-form";
import { AcceptRefundForm, ConfirmReturnForm, RequestReturnForm } from "./return-forms";
import { SendForm } from "./send-form";

export const metadata: Metadata = { title: "Order", robots: { index: false } };

const SAVED: Record<string, string> = {
  confirm: "Order confirmed. Pack it next.",
  pack: "Marked as packed.",
  sent: "Delivery details saved. The buyer can now track the parcel.",
  note: "Update sent to the buyer.",
  delivered: "Marked as delivered. You will be paid when the buyer confirms, or automatically after 3 days.",
  cancel: "Order cancelled. The buyer is being refunded in full.",
  refunded: "You agreed to refund the buyer. The refund has been sent.",
  "return-requested": "The buyer has been asked to send the item back. You will be told when they send it.",
  "return-received": "Thanks. The buyer is being refunded.",
  "return-problem": "Problem reported. U7 will review it with you and the buyer.",
};
const ERRORS: Record<string, string> = {
  order: "That did not work. The order may have changed. Please refresh and try again.",
  note: "The update could not be sent. Write 3 to 500 characters and try again.",
};

export default async function SellerOrderPage({ params, searchParams }: PageProps<"/seller/orders/[id]">) {
  if (!isSupabaseConfigured()) return <SetupRequired feature="Seller tools" />;
  const { id } = await params;
  const viewer = await requireViewer(`/seller/orders/${id}`);
  if (!viewer.seller) redirect("/seller/profile");

  const order = await getOrder(id);
  if (!order || order.sellerId !== viewer.seller.id) notFound();
  const query = await searchParams;
  const saved = typeof query.saved === "string" ? SAVED[query.saved] : undefined;
  const failed = typeof query.error === "string" ? ERRORS[query.error] : undefined;

  const [events, photoUrl, returnPhotoUrl] = await Promise.all([
    listOrderEvents(order.id),
    getParcelPhotoUrl(order.parcelPhoto),
    getParcelPhotoUrl(order.returnPhoto),
  ]);
  const pickup = order.deliveryPreference === "pickup";
  const active = order.escrowStatus === "held" && !order.deliveredAt;

  return (
    <Container className="max-w-3xl space-y-6 py-8">
      <Link href="/seller#orders" className="inline-flex items-center gap-1 text-sm text-brand-700 underline">
        <ArrowLeftIcon /> Seller dashboard
      </Link>
      <div>
        <h1 className="text-2xl font-bold">Order {order.reference}</h1>
        <p className="text-sm text-muted">
          {order.customerName} · {pickup ? "Pickup" : "Delivery"}
        </p>
      </div>

      {saved ? <Notice tone="success">{saved}</Notice> : null}
      {failed ? <Notice tone="error">{failed}</Notice> : null}

      <OrderProgress order={order} />

      <Card className="space-y-2 text-sm">
        <h2 className="font-semibold">Buyer</h2>
        <p>
          {order.customerName} ·{" "}
          <a href={telLink(order.customerPhone)} className="font-semibold text-brand-700 underline">
            {formatPhone(order.customerPhone)}
          </a>{" "}
          ·{" "}
          <a href={whatsappLink(order.customerPhone, `Hello, this is about your U7 order ${order.reference}.`)} className="text-brand-700 underline">
            WhatsApp
          </a>
        </p>
        <p>
          <span className="text-muted">{pickup ? "Buyer's area: " : "Deliver to: "}</span>
          {order.deliveryLocation}
        </p>
        {order.notes ? (
          <p>
            <span className="text-muted">Notes: </span>
            {order.notes}
          </p>
        ) : null}
        <PayoutSummary order={order} />
      </Card>

      {order.escrowStatus === "disputed" ? (
        <Card className="space-y-4">
          <div>
            <h2 className="font-semibold text-red-800">The buyer reported a problem</h2>
            <p className="text-sm">&ldquo;{order.disputeReason}&rdquo;</p>
            <p className="mt-1 text-sm text-muted">
              The money stays on hold. Call the buyer first, then choose what to do. If you disagree, do nothing here:
              U7 will review it and decide.
            </p>
          </div>
          {order.returnStatus === null ? (
            <div className="grid gap-6 sm:grid-cols-2">
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Nothing to send back?</h3>
                <AcceptRefundForm orderId={order.id} total={order.total} />
              </div>
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Want the item back first?</h3>
                <RequestReturnForm
                  orderId={order.id}
                  defaultAddress={[viewer.seller.area, viewer.seller.city].filter(Boolean).join(", ")}
                />
              </div>
            </div>
          ) : order.returnStatus === "awaiting_shipment" ? (
            <div className="space-y-3">
              <p className="text-sm">Waiting for the buyer to send the item back. If you already have it, confirm below.</p>
              <ConfirmReturnForm orderId={order.id} total={order.total} canReportProblem={false} />
              <details className="text-sm">
                <summary className="cursor-pointer text-brand-700 underline">Changed your mind? Refund without the item</summary>
                <div className="mt-2">
                  <AcceptRefundForm orderId={order.id} total={order.total} />
                </div>
              </details>
            </div>
          ) : order.returnStatus === "shipped" ? (
            <ConfirmReturnForm orderId={order.id} total={order.total} canReportProblem />
          ) : (
            <p className="text-sm">U7 is reviewing the return and will contact you.</p>
          )}
        </Card>
      ) : null}
      <ReturnDetails order={order} photoUrl={returnPhotoUrl} viewer="seller" />

      {active ? (
        <>
          {order.status === "new" || (!order.packedAt && !order.sentAt) ? (
            <Card className="space-y-3">
              <h2 className="font-semibold">1. Confirm and pack</h2>
              <div className="flex flex-wrap gap-2">
                {order.status === "new" ? (
                  <OrderActionButton orderId={order.id} action="confirm" label="Confirm order" variant="primary" />
                ) : null}
                {!order.packedAt && !order.sentAt ? <OrderActionButton orderId={order.id} action="pack" label="Mark as packed" /> : null}
              </div>
            </Card>
          ) : null}

          <Card className="space-y-3">
            <h2 className="font-semibold">
              {order.sentAt ? "Delivery details" : pickup ? "2. Ready for pickup" : "2. Send the parcel"}
            </h2>
            <p className="text-sm text-muted">
              {pickup
                ? "Tell the buyer where and when to collect it."
                : "Tell the buyer how the parcel is travelling, so they can track it."}
            </p>
            <SendForm order={order} userId={viewer.userId} />
          </Card>

          {order.sentAt ? (
            <Card className="space-y-3">
              <h2 className="font-semibold">Send the buyer an update</h2>
              <form action={addTrackingNoteAction} className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <input type="hidden" name="orderId" value={order.id} />
                <div className="flex-1 space-y-1.5">
                  <label htmlFor="note" className="block text-sm font-medium">
                    Update
                  </label>
                  <input
                    id="note"
                    name="note"
                    required
                    minLength={3}
                    maxLength={500}
                    placeholder="For example: The bus has reached Kintampo."
                    className="block w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-base sm:text-sm"
                  />
                </div>
                <SubmitButton variant="secondary" pendingLabel="Sending…">
                  Send update
                </SubmitButton>
              </form>
            </Card>
          ) : null}

          <Card className="space-y-3">
            <h2 className="font-semibold">{pickup ? "3. Buyer collects it" : "3. Hand over the parcel"}</h2>
            <DeliverForm orderId={order.id} pickup={pickup} />
          </Card>

          {!order.sentAt ? (
            <div>
              <OrderActionButton
                orderId={order.id}
                action="cancel"
                label="Cancel and refund the buyer"
                variant="danger"
                confirmText="Cancel this order? The buyer will get all their money back."
              />
            </div>
          ) : null}
        </>
      ) : null}

      <CourierDetails order={order} photoUrl={photoUrl} />
      <OrderTimeline events={events} createdAt={order.createdAt} />
      <OrderCard order={order} heading={order.customerName} />
    </Container>
  );
}
