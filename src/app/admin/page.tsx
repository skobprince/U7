import type { Metadata } from "next";
import Link from "next/link";
import { SubmitButton } from "@/components/forms/submit-button";
import { ProductImage } from "@/components/product-image";
import { SetupRequired } from "@/components/setup-required";
import { Container, EmptyState, Notice, PageHeader, cn } from "@/components/ui";
import { VerificationBadge } from "@/components/verification-badge";
import { requireAdmin } from "@/lib/auth";
import { listProductsForReview, listSellersForReview } from "@/lib/data/admin";
import { listSellerDocuments } from "@/lib/data/documents";
import { formatCedis, formatDate, formatPhone, sellerLocation } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { SELLER_DOCUMENT_LABELS } from "@/lib/constants";
import type { Seller, SellerDocument } from "@/lib/types";
import { reviewSellerAction, setProductHiddenAction } from "./actions";

export const metadata: Metadata = { title: "Admin", robots: { index: false } };

const DONE: Record<string, string> = {
  approved: "Seller approved. They now show a verified badge.",
  rejected: "Seller marked as not verified.",
  hidden: "Listing hidden from customers.",
  shown: "Listing is visible again.",
};

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  if (!isSupabaseConfigured()) return <SetupRequired feature="Admin review" />;
  await requireAdmin();

  const params = await searchParams;
  const tab = params.tab === "listings" ? "listings" : "sellers";
  const done = typeof params.done === "string" ? DONE[params.done] : undefined;

  return (
    <Container className="space-y-6 py-8">
      <PageHeader title="U7 admin" description="Review seller verification requests and listings." />
      {done ? <Notice tone="success">{done}</Notice> : null}
      {params.error ? <Notice tone="error">That action did not work. Please try again.</Notice> : null}

      <nav aria-label="Admin sections" className="flex gap-2 border-b border-line">
        {(["sellers", "listings"] as const).map((t) => (
          <Link
            key={t}
            href={t === "sellers" ? "/admin" : "/admin?tab=listings"}
            aria-current={tab === t ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-4 py-2 text-sm font-semibold",
              tab === t ? "border-brand-700 text-brand-800" : "border-transparent text-muted hover:text-ink",
            )}
          >
            {t === "sellers" ? "Sellers" : "Listings"}
          </Link>
        ))}
      </nav>

      {tab === "sellers" ? <SellersTab /> : <ListingsTab />}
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
          <p className="text-xs text-muted">Joined {formatDate(seller.createdAt)}</p>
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
