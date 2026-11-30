import type { Metadata } from "next";
import Link from "next/link";
import { CartIcon } from "@/components/icons";
import { OrderCard } from "@/components/order-card";
import { SetupRequired } from "@/components/setup-required";
import { ButtonLink, Card, Container, EmptyState, PageHeader } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { listMyOrders } from "@/lib/data/account";
import { formatPhone } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "My orders" };

export default async function AccountPage() {
  if (!isSupabaseConfigured()) return <SetupRequired feature="My orders" />;

  const viewer = await requireViewer("/account");
  const orders = await listMyOrders(viewer.userId);

  return (
    <Container className="py-8">
      <PageHeader title="My orders" description={`Signed in as ${viewer.email}`} />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
        <section aria-label="Your orders" className="space-y-3">
          {orders.length === 0 ? (
            <EmptyState
              icon={<CartIcon />}
              title="No orders yet"
              action={<ButtonLink href="/products">Start shopping</ButtonLink>}
            >
              Orders you place while signed in will appear here.
            </EmptyState>
          ) : (
            orders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                heading={
                  <Link href={`/sellers/${order.sellerId}`} className="hover:underline">
                    {order.sellerName}
                  </Link>
                }
                details={
                  <p className="text-sm text-muted">
                    Questions? Use your order reference when you contact the seller or{" "}
                    <Link href="/help#contact" className="underline">
                      U7 support
                    </Link>
                    .
                  </p>
                }
              />
            ))
          )}
        </section>

        <Card>
          <h2 className="mb-4 font-semibold">Your details</h2>
          <ProfileForm fullName={viewer.fullName} phone={viewer.phone ? formatPhone(viewer.phone) : ""} />
          {viewer.seller ? (
            <p className="mt-4 border-t border-line pt-4 text-sm">
              You also sell on U7.{" "}
              <Link href="/seller" className="font-semibold text-brand-700 underline">
                Go to your seller dashboard
              </Link>
            </p>
          ) : null}
        </Card>
      </div>
    </Container>
  );
}
