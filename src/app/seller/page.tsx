import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SubmitButton } from "@/components/forms/submit-button";
import { EditIcon, EyeOffIcon, PlusIcon, StoreIcon } from "@/components/icons";
import { OrderCard } from "@/components/order-card";
import { ProductImage } from "@/components/product-image";
import { SetupRequired } from "@/components/setup-required";
import { ButtonLink, Card, Container, EmptyState, Notice, PageHeader, buttonStyles, cn } from "@/components/ui";
import { VerificationBadge } from "@/components/verification-badge";
import { requireViewer } from "@/lib/auth";
import { STOCK_LABELS } from "@/lib/constants";
import { listMySellerProducts, listOrdersForSeller } from "@/lib/data/account";
import { hasRegistrationDocument } from "@/lib/data/documents";
import { getMyPayoutAccount } from "@/lib/data/payouts";
import { isPaymentsConfigured } from "@/lib/payments/config";
import { formatCedis, formatPhone, sellerLocation, telLink } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { requestVerificationAction } from "./actions";
import { SellerOrderActions } from "./seller-order-actions";
import { DeleteProductButton } from "./delete-product-button";

export const metadata: Metadata = { title: "Seller dashboard" };

const SAVED_MESSAGES: Record<string, string> = {
  new: "Your seller profile is ready. Add your first product below, and upload your business registration document to get verified.",
  profile: "Your profile has been saved.",
  product: "Your listing has been updated.",
  "new-product": "Your listing is now live on U7.",
  deleted: "The listing has been removed.",
  verification: "Thanks! U7 will review your business and may call you.",
  "order-confirm": "Order confirmed. Deliver it, then mark it as delivered.",
  "order-deliver": "Marked as delivered. You will be paid when the customer confirms, or after 3 days.",
  "order-cancel": "Order cancelled. The customer is being refunded.",
};

const ERROR_MESSAGES: Record<string, string> = {
  verification: "We could not send your verification request. Please try again.",
  delete: "We could not remove that listing. Please try again.",
  order: "We could not update that order. It may have changed. Please refresh and try again.",
  documents: "Upload your business registration document before asking for verification.",
};

export default async function SellerDashboardPage({ searchParams }: PageProps<"/seller">) {
  if (!isSupabaseConfigured()) return <SetupRequired feature="Seller tools" />;

  const viewer = await requireViewer("/seller");
  if (!viewer.seller) redirect("/seller/profile");
  const seller = viewer.seller;
  const params = await searchParams;
  const saved = typeof params.saved === "string" ? SAVED_MESSAGES[params.saved] : undefined;
  const failed = typeof params.error === "string" ? ERROR_MESSAGES[params.error] : undefined;

  const paymentsReady = isPaymentsConfigured();
  const [products, orders, hasRegistration, payoutAccount] = await Promise.all([
    listMySellerProducts(seller.id),
    listOrdersForSeller(seller.id),
    hasRegistrationDocument(seller.id),
    paymentsReady ? getMyPayoutAccount(seller.id) : Promise.resolve(null),
  ]);
  const newOrders = orders.filter((o) => o.status === "new").length;

  return (
    <Container className="space-y-8 py-8">
      <PageHeader
        title={seller.businessName}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {sellerLocation(seller)} · <VerificationBadge status={seller.verificationStatus} />
          </span>
        }
        actions={
          <>
            <ButtonLink href={`/sellers/${seller.id}`} variant="secondary">
              <StoreIcon /> View my shop
            </ButtonLink>
            <ButtonLink href="/seller/profile" variant="secondary">
              <EditIcon /> Edit profile
            </ButtonLink>
          </>
        }
      />

      {saved ? <Notice tone="success">{saved}</Notice> : null}
      {paymentsReady && !payoutAccount ? (
        <Notice tone="warning" title="Add your payout details">
          Customers pay on U7 and we send the money to your Mobile Money wallet after they receive their order.{" "}
          <Link href="/seller/profile#payouts" className="font-semibold underline">
            Add your Mobile Money number
          </Link>{" "}
          so we can pay you.
        </Notice>
      ) : null}
      {failed ? <Notice tone="error">{failed}</Notice> : null}

      {/* Verification */}
      <section aria-labelledby="verification-heading">
        <Card className="space-y-3">
          <h2 id="verification-heading" className="font-semibold">
            Verification
          </h2>
          {seller.verificationStatus === "verified" ? (
            <p className="text-sm text-muted">
              Your business is verified. Customers see a green &ldquo;Verified seller&rdquo; badge on your
              products.
            </p>
          ) : seller.verificationStatus === "pending" ? (
            <p className="text-sm text-muted">
              Your request is with the U7 team. We may call you on {formatPhone(seller.phone)} to check
              your details. Until then, customers see &ldquo;Verification pending&rdquo;.
            </p>
          ) : (
            <>
              <p className="text-sm text-muted">
                U7 must review your business before a verified badge is shown. Make sure your profile
                has your correct phone number and location, upload your business registration document,
                then ask us to review you.
              </p>
              {seller.verificationStatus === "rejected" ? (
                <Notice tone="warning" title="Your last request was not approved">
                  {seller.verificationNote ?? "Update your profile and ask again, or contact U7 support."}
                </Notice>
              ) : null}
              {hasRegistration ? (
                <div className="flex flex-wrap items-center gap-3">
                  <form action={requestVerificationAction}>
                    <SubmitButton variant="gold" pendingLabel="Sending…">
                      Ask U7 to verify my business
                    </SubmitButton>
                  </form>
                  <Link href="/seller/profile#documents" className="text-sm text-brand-700 underline">
                    View my documents
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  <Notice tone="warning" title="Business registration document needed">
                    Upload your business registration certificate (from the Registrar of Companies) so U7 can
                    check your business.
                  </Notice>
                  <ButtonLink href="/seller/profile#documents" variant="gold">
                    Upload documents
                  </ButtonLink>
                </div>
              )}
            </>
          )}
        </Card>
      </section>

      {/* Listings */}
      <section aria-labelledby="listings-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 id="listings-heading" className="text-xl font-bold">
            Your listings ({products.length})
          </h2>
          <ButtonLink href="/seller/products/new">
            <PlusIcon /> Add listing
          </ButtonLink>
        </div>

        {products.length === 0 ? (
          <EmptyState icon={<StoreIcon />} title="You have no listings yet">
            Add your first product with a clear photo, a price in cedis and delivery details.
          </EmptyState>
        ) : (
          <ul className="space-y-3">
            {products.map((product) => (
              <li key={product.id} className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-3 sm:flex-row sm:items-center sm:p-4">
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
                      {product.isHidden ? (
                        product.name
                      ) : (
                        <Link href={`/products/${product.id}`} className="hover:underline">
                          {product.name}
                        </Link>
                      )}
                    </p>
                    <p className="text-sm text-muted">
                      {formatCedis(product.price)} · {STOCK_LABELS[product.stockStatus]}
                    </p>
                    {product.isHidden ? (
                      <p className="mt-1 flex items-center gap-1 text-sm font-medium text-red-700">
                        <EyeOffIcon /> Hidden by U7{product.hiddenReason ? `: ${product.hiddenReason}` : ""}
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link
                    href={`/seller/products/${product.id}/edit`}
                    className={cn(buttonStyles.secondary, "min-h-10 px-3 py-1.5")}
                  >
                    <EditIcon /> Edit
                  </Link>
                  <DeleteProductButton productId={product.id} name={product.name} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Orders */}
      <section id="orders" aria-labelledby="orders-heading" className="scroll-mt-32 space-y-4">
        <h2 id="orders-heading" className="text-xl font-bold">
          Orders {newOrders > 0 ? <span className="text-base font-medium text-muted">({newOrders} new)</span> : null}
        </h2>
        {orders.length === 0 ? (
          <EmptyState title="No orders yet">When customers order your products, they will show here.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {orders.map((order) => (
              <li key={order.id}>
                <OrderCard
                  order={order}
                  heading={order.customerName}
                  details={
                    <div className="space-y-1 rounded-xl bg-canvas p-3 text-sm">
                      <p>
                        <a href={telLink(order.customerPhone)} className="font-semibold text-brand-700 underline">
                          Call {formatPhone(order.customerPhone)}
                        </a>
                      </p>
                      <p>
                        <span className="text-muted">{order.deliveryPreference === "pickup" ? "Customer location: " : "Deliver to: "}</span>
                        {order.deliveryLocation}
                      </p>
                      {order.notes ? (
                        <p>
                          <span className="text-muted">Notes: </span>
                          {order.notes}
                        </p>
                      ) : null}
                    </div>
                  }
                  actions={<SellerOrderActions order={order} />}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </Container>
  );
}
