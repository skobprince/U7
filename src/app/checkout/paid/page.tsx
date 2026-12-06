import type { Metadata } from "next";
import Link from "next/link";
import { CheckIcon, ClockIcon, ShieldIcon } from "@/components/icons";
import { ButtonLink, Container, Notice } from "@/components/ui";
import { requireViewer } from "@/lib/auth";
import { formatCedis } from "@/lib/format";
import { isPaymentsConfigured } from "@/lib/payments/config";
import { confirmPayment, type PaymentCheck } from "@/lib/payments/escrow";
import { createClient } from "@/lib/supabase/server";
import { ClearCart } from "./clear-cart";

export const metadata: Metadata = { title: "Payment", robots: { index: false } };

// Paystack sends the customer here after paying: /checkout/paid?reference=...
export default async function PaymentResultPage({ searchParams }: PageProps<"/checkout/paid">) {
  const params = await searchParams;
  const reference = typeof params.reference === "string" ? params.reference : typeof params.trxref === "string" ? params.trxref : "";
  await requireViewer(`/checkout/paid?reference=${encodeURIComponent(reference)}`);

  const supabase = await createClient();
  // Row Level Security only returns the customer's own payment.
  const { data: payment } = reference
    ? await supabase.from("payments").select("id, reference, amount, status").eq("reference", reference).maybeSingle()
    : { data: null };

  if (!payment) {
    return (
      <Container className="max-w-2xl py-10">
        <Notice tone="error" title="We could not find this payment">
          If money left your account, contact U7 support with the payment reference from your SMS or email.
        </Notice>
      </Container>
    );
  }

  let result: PaymentCheck = payment.status === "paid" ? "paid" : "pending";
  if (payment.status === "pending" && isPaymentsConfigured()) {
    try {
      result = await confirmPayment(payment.reference);
    } catch (error) {
      console.error("confirmPayment failed", error);
    }
  } else if (payment.status === "abandoned") {
    result = "failed";
  }

  const { data: orders } = await supabase
    .from("orders")
    .select("id, reference, total, seller:sellers(business_name)")
    .eq("payment_id", payment.id)
    .order("created_at");

  return (
    <Container className="max-w-2xl space-y-6 py-10">
      {result === "paid" ? (
        <>
          <ClearCart />
          <div className="space-y-3 text-center">
            <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-brand-100 text-3xl text-brand-700">
              <CheckIcon />
            </span>
            <h1 className="text-2xl font-bold">Payment received</h1>
            <p className="text-muted">
              You paid {formatCedis(Number(payment.amount))}. U7 is holding your money safely until you receive your
              order.
            </p>
          </div>
        </>
      ) : result === "pending" ? (
        <div className="space-y-3 text-center">
          <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-gold-100 text-3xl text-ink">
            <ClockIcon />
          </span>
          <h1 className="text-2xl font-bold">Waiting for your payment</h1>
          <p className="text-muted">
            If you approved a Mobile Money prompt, it can take a minute. This page will update when you refresh it.
          </p>
          <ButtonLink href={`/checkout/paid?reference=${encodeURIComponent(payment.reference)}`} variant="secondary">
            Refresh
          </ButtonLink>
        </div>
      ) : (
        <div className="space-y-3 text-center">
          <h1 className="text-2xl font-bold">Payment not completed</h1>
          <p className="text-muted">No money was taken. Your cart is still saved, so you can try again.</p>
          <ButtonLink href="/checkout">Try again</ButtonLink>
        </div>
      )}

      {orders && orders.length > 0 ? (
        <ul className="space-y-3">
          {orders.map((order) => {
            const seller = order.seller as unknown as { business_name: string } | null;
            return (
              <li key={order.id} className="flex flex-wrap justify-between gap-2 rounded-2xl border border-line bg-white p-5">
                <div>
                  <p className="font-semibold">{seller?.business_name ?? "Seller"}</p>
                  <p className="font-mono text-sm text-muted">Order {order.reference}</p>
                </div>
                <p className="font-semibold">{formatCedis(Number(order.total))}</p>
              </li>
            );
          })}
        </ul>
      ) : null}

      {result === "paid" ? (
        <section className="space-y-2 rounded-2xl border border-line bg-white p-5 text-sm">
          <h2 className="flex items-center gap-2 font-semibold">
            <ShieldIcon className="text-brand-700" /> What happens next
          </h2>
          <ol className="list-decimal space-y-1 pl-5 text-ink/90">
            <li>The seller confirms your order and may call you about delivery or pickup.</li>
            <li>When your order arrives, check it, then tap &ldquo;I received my order&rdquo; in My orders.</li>
            <li>
              If something is wrong, tap &ldquo;Report a problem&rdquo; before the money is released. U7 will review it
              and can refund you.
            </li>
            <li>If you do nothing, the money is released to the seller 3 days after they mark it delivered.</li>
          </ol>
          <p className="pt-2 text-muted">
            Never pay the seller again or send money to anyone claiming to be from U7.{" "}
            <Link href="/help#safety" className="underline">
              Safety tips
            </Link>
          </p>
        </section>
      ) : null}

      <div className="flex flex-wrap justify-center gap-2">
        <ButtonLink href="/account">View my orders</ButtonLink>
        <ButtonLink href="/products" variant="secondary">
          Continue shopping
        </ButtonLink>
      </div>
    </Container>
  );
}
