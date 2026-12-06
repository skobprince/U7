import type { Metadata } from "next";
import Link from "next/link";
import { SetupRequired } from "@/components/setup-required";
import { Card, Container, Notice, PageHeader } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { listSellerDocuments } from "@/lib/data/documents";
import { getMobileMoneyProviders, getMyPayoutAccount } from "@/lib/data/payouts";
import { isPaymentsConfigured } from "@/lib/payments/config";
import { formatPhone } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { BusinessDocuments } from "./business-documents";
import { PayoutForm } from "./payout-form";
import { SellerProfileForm } from "./seller-profile-form";

export const metadata: Metadata = { title: "Seller profile" };

export default async function SellerProfilePage({ searchParams }: PageProps<"/seller/profile">) {
  if (!isSupabaseConfigured()) return <SetupRequired feature="Seller tools" />;
  const viewer = await requireViewer("/seller/profile");
  const seller = viewer.seller;
  const params = await searchParams;
  const documents = seller ? await listSellerDocuments([seller.id]) : [];
  const hasRegistration = documents.some((d) => d.docType === "business_registration");
  const paymentsReady = isPaymentsConfigured();
  const [payoutAccount, providers] =
    seller && paymentsReady ? await Promise.all([getMyPayoutAccount(seller.id), getMobileMoneyProviders()]) : [null, []];

  return (
    <Container className="max-w-3xl space-y-6 py-8">
      <PageHeader
        title={seller ? "Edit seller profile" : "Set up your seller profile"}
        description="Customers see these details on your products and shop page."
      />
      {seller ? (
        <p className="text-sm">
          <Link href="/seller" className="text-brand-700 underline">
            Back to dashboard
          </Link>
        </p>
      ) : null}
      <Notice tone="info" title="About the verified badge">
        U7 must review your business before a verified badge appears on your profile. Save your profile,
        upload your business registration document below, then ask U7 to verify you from your dashboard.
      </Notice>
      <Card>
        <SellerProfileForm seller={seller} defaultPhone={viewer.phone ? formatPhone(viewer.phone) : ""} />
      </Card>

      <section id="documents" aria-labelledby="documents-heading" className="scroll-mt-24">
        <Card className="space-y-4">
          <div>
            <h2 id="documents-heading" className="text-lg font-bold">
              Business documents
            </h2>
            <p className="text-sm text-muted">
              Upload your business registration certificate so U7 can verify your business. You can also add
              your TIN certificate, the owner&apos;s Ghana Card or a trading licence.
            </p>
          </div>
          {params.saved === "document-removed" ? <Notice tone="success">Document removed.</Notice> : null}
          {params.error === "document" ? (
            <Notice tone="error">That document could not be removed. Please try again.</Notice>
          ) : null}
          {seller ? (
            <>
              {!hasRegistration ? (
                <Notice tone="warning">
                  A business registration document is required before you can ask for verification.
                </Notice>
              ) : null}
              <BusinessDocuments
                userId={viewer.userId}
                documents={documents}
                canDelete={seller.verificationStatus === "unverified" || seller.verificationStatus === "rejected"}
              />
            </>
          ) : (
            <p className="rounded-xl bg-canvas p-4 text-sm text-muted">
              Save your seller profile first. You can then upload your documents here.
            </p>
          )}
        </Card>
      </section>
      {seller ? (
        <section id="payouts" aria-labelledby="payouts-heading" className="scroll-mt-24">
          <Card className="space-y-4">
            <div>
              <h2 id="payouts-heading" className="text-lg font-bold">
                Payout details
              </h2>
              <p className="text-sm text-muted">
                Customers pay on U7 and we hold the money until they receive their order. Then we send it to
                your Mobile Money wallet, minus the payment fee (about 2%).
              </p>
            </div>
            {!paymentsReady ? (
              <p className="rounded-xl bg-canvas p-4 text-sm text-muted">Payouts will be available soon.</p>
            ) : providers.length === 0 ? (
              <Notice tone="warning">We could not load the Mobile Money networks. Please refresh the page.</Notice>
            ) : (
              <>
                {payoutAccount ? (
                  <p className="rounded-xl bg-brand-50 p-3 text-sm">
                    Payouts go to <strong>{payoutAccount.providerName}</strong> {payoutAccount.accountNumber} (
                    {payoutAccount.accountName}).
                  </p>
                ) : (
                  <Notice tone="warning">Add your Mobile Money details so we can pay you for your orders.</Notice>
                )}
                <PayoutForm
                  providers={providers}
                  current={
                    payoutAccount
                      ? {
                          providerCode: payoutAccount.providerCode,
                          accountNumber: payoutAccount.accountNumber,
                          accountName: payoutAccount.accountName,
                        }
                      : null
                  }
                />
              </>
            )}
          </Card>
        </section>
      ) : null}
    </Container>
  );
}
