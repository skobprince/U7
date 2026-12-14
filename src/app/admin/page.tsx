import type { Metadata } from "next";
import Link from "next/link";
import { SubmitButton } from "@/components/forms/submit-button";
import { ProductImage } from "@/components/product-image";
import { SetupRequired } from "@/components/setup-required";
import { Container, EmptyState, Notice, PageHeader, cn } from "@/components/ui";
import { VerificationBadge } from "@/components/verification-badge";
import { requireAdmin } from "@/lib/auth";
import { listEscrowOrders, listProductsForReview, listSellersForReview } from "@/lib/data/admin";
import { listSellerDocuments } from "@/lib/data/documents";
import { formatCedis, formatDate, formatPhone, isOlderThan, sellerLocation } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { SELLER_DOCUMENT_LABELS } from "@/lib/constants";
import type { Seller, SellerDocument } from "@/lib/types";
import { OrderCard } from "@/components/order-card";
import { ReturnDetails } from "@/components/return-details";
import { PAYOUT_STATUS_LABELS, RETURN_OVERDUE_DAYS } from "@/lib/constants";
import type { Order } from "@/lib/types";
import { resolveOrderAction, retryMoneyAction, reviewSellerAction, setProductHiddenAction } from "./actions";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

const DONE: Record<string, string> = {
  approved: "Seller approved. They now show a verified badge.",
  rejected: "Seller marked as not verified.",
  hidden: "Listing hidden from customers.",
  shown: "Listing is visible again.",
  released: "Money released. The seller is being paid.",
  refunded: "The customer is being refunded.",
  retried: "Tried again. Check the status below.",
};

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  if (!isSupabaseConfigured()) return <SetupRequired feature="Admin review" />;
  await requireAdmin();

  const params = await searchParams;
  const tab = params.tab === "listings" ? "listings" : params.tab === "payments" ? "payments" : "sellers";
  const done = typeof params.done === "string" ? DONE[params.done] : undefined;

  return (
    <Container className="space-y-6 py-8">
      <PageHeader title="U7 admin" description="Review seller verification requests and listings." />
      {done ? <Notice tone="success">{done}</Notice> : null}
      {params.error ? <Notice tone="error">That action did not work. Please try again.</Notice> : null}

      <nav aria-label="Admin sections" className="flex gap-2 border-b border-line">
        {(["sellers", "listings", "payments"] as const).map((t) => (
          <Link
            key={t}
            href={t === "sellers" ? "/admin" : `/admin?tab=${t}`}
            aria-current={tab === t ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-4 py-2 text-sm font-semibold",
              tab === t ? "border-brand-700 text-brand-800" : "border-transparent text-muted hover:text-ink",
            )}
          >
            {t === "sellers" ? "Sellers" : t === "listings" ? "Listings" : "Payments"}
          </Link>
        ))}
      </nav>

      {tab === "sellers" ? <SellersTab /> : tab === "listings" ? <ListingsTab /> : <PaymentsTab />}
    </Container>
  );
}

async function SellersTab() {
  const sellers = await listSellersForReview();
  const pending = sellers.filter((s) => s.verificationStatus === "pending");
  const others = sellers.filter((s) => s.verificationStatus !== "pending");
  const documents = await listSellerDocuments(sellers.map((s) => s.id));
  const docsFor = (sellerId: string) => documents.filter((d) => d.sellerId === sellerId);

  return (
    <div className="space-y-8">
      <section aria-labelledby="pending-heading" className="space-y-3">
        <h2 id="pending-heading" className="text-lg font-bold">
          Waiting for review ({pending.length})
        </h2>
        {pending.length === 0 ? (
          <EmptyState title="No requests waiting">New verification requests will show here.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {pending.map((seller) => (
              <SellerReviewCard key={seller.id} seller={seller} documents={docsFor(seller.id)} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="all-heading" className="space-y-3">
        <h2 id="all-heading" className="text-lg font-bold">
          All other sellers ({others.length})
        </h2>
        <ul className="space-y-3">
          {others.map((seller) => (
            <SellerReviewCard key={seller.id} seller={seller} documents={docsFor(seller.id)} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function SellerReviewCard({ seller, documents }: { seller: Seller; documents: SellerDocument[] }) {
  return (
    <li className="space-y-3 rounded-2xl border border-line bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Link href={`/sellers/${seller.id}`} className="font-semibold hover:underline">
            {seller.businessName}
          </Link>
          <p className="text-sm text-muted">
            {seller.area ? `${seller.area}, ` : ""}
            {sellerLocation(seller)} · {formatPhone(seller.phone)}
            {seller.email ? ` · ${seller.email}` : ""}
          </p>
          <p className="text-xs text-muted">
            Joined {formatDate(seller.createdAt)} ·{" "}
            {seller.vatRegistered ? `VAT-registered, VAT no. ${seller.vatNumber}` : "Not VAT-registered"}
          </p>
        </div>
        <VerificationBadge status={seller.verificationStatus} />
      </div>
      {seller.description ? <p className="text-sm text-ink/90">{seller.description}</p> : null}
      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Business documents</p>
        {documents.length === 0 ? (
          <p className="text-sm text-muted">No documents uploaded.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {documents.map((doc) => (
              <li key={doc.id}>
                {doc.url ? (
                  <a
                    href={doc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center rounded-lg border border-line px-3 py-1.5 text-sm text-brand-800 hover:bg-brand-50"
                    title={doc.fileName}
                  >
                    {SELLER_DOCUMENT_LABELS[doc.docType]}
                  </a>
                ) : (
                  <span className="inline-flex rounded-lg border border-line px-3 py-1.5 text-sm text-muted">
                    {SELLER_DOCUMENT_LABELS[doc.docType]} (link unavailable)
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {documents.length > 0 ? (
          <p className="text-xs text-muted">Links expire after 10 minutes. Reload the page for new links.</p>
        ) : null}
      </div>
      {seller.verificationNote ? (
        <p className="text-sm text-muted">Last note: {seller.verificationNote}</p>
      ) : null}
      <form action={reviewSellerAction} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <input type="hidden" name="sellerId" value={seller.id} />
        <div className="flex-1 space-y-1">
          <label htmlFor={`note-${seller.id}`} className="block text-xs font-medium">
            Note to seller (shown if rejected)
          </label>
          <input
            id={`note-${seller.id}`}
            name="note"
            maxLength={500}
            placeholder="For example: We could not reach your phone number."
            className="h-10 w-full rounded-lg border border-line px-3 text-sm"
          />
        </div>
        <div className="flex gap-2">
          {seller.verificationStatus !== "verified" ? (
            <SubmitButton name="decision" value="approve" className="min-h-10 py-1.5" pendingLabel="Saving…">
              Approve
            </SubmitButton>
          ) : null}
          <SubmitButton name="decision" value="reject" variant="danger" className="min-h-10 py-1.5" pendingLabel="Saving…">
            {seller.verificationStatus === "verified" ? "Remove badge" : "Reject"}
          </SubmitButton>
        </div>
      </form>
    </li>
  );
}

async function ListingsTab() {
  const products = await listProductsForReview();
  if (products.length === 0) return <EmptyState title="No listings yet" />;

  return (
    <ul className="space-y-3">
      {products.map((product) => (
        <li
          key={product.id}
          className={cn(
            "flex flex-col gap-3 rounded-2xl border bg-white p-3 sm:flex-row sm:items-center sm:p-4",
            product.isHidden ? "border-red-200" : "border-line",
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <ProductImage
              src={product.images[0]}
              alt={product.name}
              categorySlug={product.categorySlug}
              sizes="64px"
              className="size-16 shrink-0 rounded-xl"
            />
            <div className="min-w-0">
              <p className="truncate font-medium">
                {product.isHidden ? product.name : (
                  <Link href={`/products/${product.id}`} className="hover:underline">
                    {product.name}
                  </Link>
                )}
              </p>
              <p className="text-sm text-muted">
                {formatCedis(product.price)} · {product.seller.businessName}
              </p>
              {product.isHidden ? (
                <p className="text-sm font-medium text-red-700">
                  Hidden{product.hiddenReason ? `: ${product.hiddenReason}` : ""}
                </p>
              ) : null}
            </div>
          </div>
          <form action={setProductHiddenAction} className="flex flex-col gap-2 sm:w-80 sm:flex-row sm:items-center">
            <input type="hidden" name="productId" value={product.id} />
            <input type="hidden" name="hidden" value={product.isHidden ? "false" : "true"} />
            {!product.isHidden ? (
              <>
                <label htmlFor={`reason-${product.id}`} className="sr-only">
                  Reason for hiding {product.name}
                </label>
                <input
                  id={`reason-${product.id}`}
                  name="reason"
                  maxLength={300}
                  placeholder="Reason (seller sees this)"
                  className="h-10 min-w-0 flex-1 rounded-lg border border-line px-3 text-sm"
                />
              </>
            ) : null}
            <SubmitButton
              variant={product.isHidden ? "secondary" : "danger"}
              className="min-h-10 py-1.5"
              pendingLabel="Saving…"
            >
              {product.isHidden ? "Show again" : "Hide"}
            </SubmitButton>
          </form>
        </li>
      ))}
    </ul>
  );
}

/** Why a return needs an admin decision, if it does. */
function returnNeedsAdmin(order: Order): string | null {
  if (order.returnStatus === "problem") return "The seller says the return did not arrive or is not as sent. Please decide.";
  if (order.returnStatus === "shipped" && isOlderThan(order.returnShippedAt, RETURN_OVERDUE_DAYS)) {
    return `The buyer sent the item back over ${RETURN_OVERDUE_DAYS} days ago and the seller has not confirmed it. Please check.`;
  }
  if (order.returnStatus === "awaiting_shipment" && isOlderThan(order.returnRequestedAt, RETURN_OVERDUE_DAYS)) {
    return `The seller asked for the item back over ${RETURN_OVERDUE_DAYS} days ago and the buyer has not sent it.`;
  }
  return null;
}

async function PaymentsTab() {
  const orders = await listEscrowOrders();
  const disputed = orders.filter((o) => o.escrowStatus === "disputed");
  const refunds = orders.filter((o) => o.escrowStatus === "refund_pending" || o.escrowStatus === "refunding");
  const refundsAtPaystack = orders.filter((o) => o.escrowStatus === "refunded" && o.refundStatus === "requested");
  const payouts = orders.filter(
    (o) => o.escrowStatus === "released" && ["failed", "waiting_for_account", "processing"].includes(o.payoutStatus),
  );
  const held = orders.filter((o) => o.escrowStatus === "held");
  const notSent = held.filter((o) => !o.sentAt && isOlderThan(o.paidAt, 3));
  const heldTotal = held.reduce((sum, o) => sum + o.total, 0);

  return (
    <div className="space-y-8">
      <p className="rounded-2xl border border-line bg-white p-4 text-sm">
        U7 is holding <strong>{formatCedis(heldTotal)}</strong> for {held.length} paid{" "}
        {held.length === 1 ? "order" : "orders"}. Money is released when the customer confirms, or 3 days after
        the seller marks it delivered.
      </p>

      <EscrowSection title="Problems reported by customers" empty="No open problem reports." orders={disputed}>
        {(order) => (
          <div className="space-y-3">
            <ReturnDetails order={order} viewer="admin" />
            {returnNeedsAdmin(order) ? (
              <p className="text-sm font-medium text-red-800">{returnNeedsAdmin(order)}</p>
            ) : !order.returnStatus ? (
              <p className="text-sm text-muted">Waiting for the seller to refund or ask for the item back.</p>
            ) : null}
            <ResolveForm order={order} />
          </div>
        )}
      </EscrowSection>

      <EscrowSection title="Paid but not sent after 3 days" empty="No late orders." orders={notSent}>
        {(order) => (
          <div className="space-y-2 text-sm">
            <p className="text-red-800">
              Paid {order.paidAt ? formatDate(order.paidAt) : ""}, not sent yet. Call the seller on{" "}
              {order.sellerPhone ? formatPhone(order.sellerPhone) : "their number"}, or refund the customer.
            </p>
            <ResolveForm order={order} />
          </div>
        )}
      </EscrowSection>

      <EscrowSection title="Refunds in progress" empty="No refunds waiting." orders={refunds}>
        {(order) => (
          <div className="space-y-2 text-sm">
            {order.refundStatus === "failed" ? (
              <p className="font-medium text-red-800">Paystack could not complete this refund. Retry it, or refund the buyer another way.</p>
            ) : null}
            {order.refundError ? <p className="text-red-700">Last error: {order.refundError}</p> : null}
            {order.escrowStatus === "refund_pending" ? (
              <RetryForm order={order} kind="refund" label="Try the refund again" />
            ) : (
              <p className="text-muted">
                Sent to Paystack. If this stays here, check the refund in the Paystack dashboard.
              </p>
            )}
          </div>
        )}
      </EscrowSection>

      <EscrowSection
        title="Refunds sent, waiting for Paystack to complete"
        empty="No refunds waiting."
        orders={refundsAtPaystack}
      >
        {(order) => (
          <p className="text-sm text-muted">
            Sent {order.refundedAt ? formatDate(order.refundedAt) : ""}
            {order.refundReference ? ` · Paystack refund ${order.refundReference}` : ""}. U7 checks Paystack every 10
            minutes; cards can take 5 to 10 working days.
          </p>
        )}
      </EscrowSection>

      <EscrowSection title="Seller payouts needing attention" empty="All payouts are fine." orders={payouts}>
        {(order) => (
          <div className="space-y-2 text-sm">
            <p>
              {formatCedis(order.payoutAmount ?? 0)} · {PAYOUT_STATUS_LABELS[order.payoutStatus]}
            </p>
            {order.payoutError ? <p className="text-red-700">Last error: {order.payoutError}</p> : null}
            {order.payoutStatus !== "processing" ? (
              <RetryForm order={order} kind="payout" label="Try the payout again" />
            ) : null}
          </div>
        )}
      </EscrowSection>

      <EscrowSection title="Paid orders on hold" empty="No money on hold." orders={held}>
        {(order) => <ResolveForm order={order} />}
      </EscrowSection>
    </div>
  );
}

function EscrowSection({
  title,
  empty,
  orders,
  children,
}: {
  title: string;
  empty: string;
  orders: Order[];
  children: (order: Order) => React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold">
        {title} ({orders.length})
      </h2>
      {orders.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="space-y-3">
          {orders.map((order) => (
            <li key={order.id}>
              <OrderCard
                order={order}
                heading={
                  <>
                    {order.sellerName} <span className="font-normal text-muted">← {order.customerName}</span>
                  </>
                }
                details={
                  <p className="text-sm text-muted">
                    Customer: {formatPhone(order.customerPhone)} · {order.deliveryLocation}
                  </p>
                }
                actions={children(order)}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ResolveForm({ order }: { order: Order }) {
  return (
    <form action={resolveOrderAction} className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <input type="hidden" name="orderId" value={order.id} />
      <div className="flex-1 space-y-1">
        <label htmlFor={`resolve-${order.id}`} className="block text-xs font-medium">
          Note (customer and seller see this)
        </label>
        <input
          id={`resolve-${order.id}`}
          name="note"
          maxLength={500}
          placeholder="For example: Seller confirmed the item was damaged."
          className="h-10 w-full rounded-lg border border-line px-3 text-sm"
        />
      </div>
      <div className="flex gap-2">
        <SubmitButton name="decision" value="release" className="min-h-10 py-1.5" pendingLabel="Saving…">
          Pay seller
        </SubmitButton>
        <SubmitButton name="decision" value="refund" variant="danger" className="min-h-10 py-1.5" pendingLabel="Saving…">
          Refund customer
        </SubmitButton>
      </div>
    </form>
  );
}

function RetryForm({ order, kind, label }: { order: Order; kind: "payout" | "refund"; label: string }) {
  return (
    <form action={retryMoneyAction}>
      <input type="hidden" name="orderId" value={order.id} />
      <input type="hidden" name="kind" value={kind} />
      <SubmitButton variant="secondary" className="min-h-10 py-1.5" pendingLabel="Trying…">
        {label}
      </SubmitButton>
    </form>
  );
}
