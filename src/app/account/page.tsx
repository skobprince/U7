import type { Metadata } from "next";
import Link from "next/link";
import { CartIcon, TruckIcon } from "@/components/icons";
import { OrderCard } from "@/components/order-card";
import { SetupRequired } from "@/components/setup-required";
import {
  ButtonLink,
  Card,
  Container,
  EmptyState,
  Notice,
  PageHeader,
  buttonStyles,
  cn,
} from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { listMyOrders } from "@/lib/data/account";
import { formatPhone } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { CustomerOrderActions } from "./order-actions";
import { ProfileForm } from "./profile-form";

const DONE: Record<string, string> = {
  password: "Your new password is saved.",
  received: "Thank you! The seller is being paid.",
  reported:
    "Your problem report was sent. The money stays on hold while U7 reviews it.",
};
const ERRORS: Record<string, string> = {
  order:
    "That did not work. The order may have changed. Please refresh and try again.",
  reason: "Please describe the problem in 10 to 1000 characters.",
};

export const metadata: Metadata = { title: "My orders" };

export default async function AccountPage({
  searchParams,
}: PageProps<"/account">) {
  if (!isSupabaseConfigured()) return <SetupRequired feature="My orders" />;

  const viewer = await requireViewer("/account");
  const orders = await listMyOrders(viewer.userId);
  const params = await searchParams;
  const done = typeof params.done === "string" ? DONE[params.done] : undefined;
  const failed =
    typeof params.error === "string" ? ERRORS[params.error] : undefined;

  return (
    <Container className="py-8">
      <PageHeader
        title="My orders"
        description={`Signed in as ${viewer.email}`}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
        <section aria-label="Your orders" className="space-y-3">
          {done ? <Notice tone="success">{done}</Notice> : null}
          {failed ? <Notice tone="error">{failed}</Notice> : null}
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
                  <Link
                    href={`/sellers/${order.sellerId}`}
                    className="hover:underline"
                  >
                    {order.sellerName}
                  </Link>
                }
                details={
                  <>
                    {order.paymentMethod === "in_app" &&
                    order.escrowStatus !== "unpaid" &&
                    order.escrowStatus !== "cancelled" ? (
                      <Link
                        href={`/account/orders/${order.id}`}
                        className={cn(
                          buttonStyles.primary,
                          "min-h-10 w-full py-1.5 sm:w-auto",
                        )}
                      >
                        <TruckIcon />{" "}
                        {order.sentAt && !order.deliveredAt
                          ? "Track parcel"
                          : "Track order"}
                      </Link>
                    ) : null}
                    <p className="text-sm text-muted">
                      Questions? Use your order reference when you contact the
                      seller or{" "}
                      <Link href="/help#contact" className="underline">
                        U7 support
                      </Link>
                      .
                    </p>
                  </>
                }
                actions={<CustomerOrderActions order={order} />}
              />
            ))
          )}
        </section>

        <Card>
          <h2 className="mb-4 font-semibold">Your details</h2>
          <ProfileForm
            fullName={viewer.fullName}
            phone={viewer.phone ? formatPhone(viewer.phone) : ""}
          />
          <p className="mt-4 border-t border-line pt-4 text-sm">
            <Link href="/reset-password" className="font-semibold text-brand-700 underline">
              Change password
            </Link>
          </p>
          {viewer.seller ? (
            <p className="mt-4 border-t border-line pt-4 text-sm">
              You also sell on U7.{" "}
              <Link
                href="/seller"
                className="font-semibold text-brand-700 underline"
              >
                Go to your seller dashboard
              </Link>
            </p>
          ) : null}
        </Card>
      </div>
    </Container>
  );
}
