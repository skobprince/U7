"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { cartActions, useCart } from "@/components/cart/cart-store";
import { useFreshVat } from "@/components/cart/use-fresh-vat";
import { RadioCard, TextAreaField, TextField, FieldError } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/submit-button";
import { CartIcon, CheckIcon, ShieldIcon } from "@/components/icons";
import { ButtonLink, EmptyState, Notice } from "@/components/ui";
import { availablePreferences, cartLineKey, describeOptions, groupCartBySeller } from "@/lib/cart";
import { DELIVERY_PREFERENCE_LABELS, PAYMENT_SAFETY_MESSAGE } from "@/lib/constants";
import { formatCedis } from "@/lib/format";
import type { DeliveryPreference } from "@/lib/types";
import { placeOrderAction, type CheckoutState } from "./actions";

const initialState: CheckoutState = { status: "idle" };

export function CheckoutForm({
  defaults,
  demo,
  paymentsReady,
  testMode,
}: {
  defaults: { customerName: string; customerPhone: string };
  demo: boolean;
  paymentsReady: boolean;
  testMode: boolean;
}) {
  const lines = useFreshVat(useCart());
  const [state, formAction] = useActionState(placeOrderAction, initialState);
  const options = availablePreferences(lines);
  const [chosenPreference, setPreference] = useState<DeliveryPreference | null>(null);

  // Fall back to a valid choice if the cart changes.
  const preference =
    chosenPreference && options.includes(chosenPreference) ? chosenPreference : (options[0] ?? null);

  useEffect(() => {
    if (state.status === "success") {
      cartActions.clear();
      window.scrollTo({ top: 0 });
    }
  }, [state]);

  if (state.status === "success") {
    return <DemoConfirmation state={state} />;
  }

  if (lines.length === 0) {
    return (
      <EmptyState
        icon={<CartIcon />}
        title="Your cart is empty"
        action={<ButtonLink href="/products">Browse products</ButtonLink>}
      >
        Add a product to your cart before you check out.
      </EmptyState>
    );
  }

  const groups = groupCartBySeller(lines, preference);
  const grandTotal = groups.reduce((sum, g) => sum + g.total, 0);
  const anyUnknownFee = groups.some((g) => g.deliveryFee === null);
  const blocked = !paymentsReady || anyUnknownFee || options.length === 0;
  const errors = state.errors ?? {};
  const values = state.values ?? {};

  return (
    <form action={formAction} className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start" noValidate>
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(
          lines.map((l) => ({ productId: l.productId, quantity: l.quantity, size: l.size ?? null, colour: l.colour ?? null })),
        )}
      />

      <div className="space-y-6">
        {state.status === "error" && state.message ? (
          <Notice tone="error" title="Your payment was not started">
            {state.message}
          </Notice>
        ) : null}

        <fieldset className="space-y-4 rounded-2xl border border-line bg-white p-5">
          <legend className="px-1 text-lg font-semibold">1. Your details</legend>
          <TextField
            id="customerName"
            label="Full name"
            autoComplete="name"
            required
            defaultValue={values.customerName ?? defaults.customerName}
            error={errors.customerName}
          />
          <TextField
            id="customerPhone"
            label="Phone number"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="024 123 4567"
            required
            defaultValue={values.customerPhone ?? defaults.customerPhone}
            hint="The seller may call this number about your order."
            error={errors.customerPhone}
          />
        </fieldset>

        <fieldset className="space-y-4 rounded-2xl border border-line bg-white p-5" aria-describedby={errors.deliveryPreference ? "deliveryPreference-error" : undefined}>
          <legend className="px-1 text-lg font-semibold">2. Delivery or pickup</legend>
          {options.length === 0 ? (
            <Notice tone="warning" title="These items cannot be ordered together">
              Some items are delivery only and others are pickup only. Please{" "}
              <Link href="/cart" className="underline">
                edit your cart
              </Link>{" "}
              and order them separately.
            </Notice>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {(["delivery", "pickup"] as const).map((option) => (
                <RadioCard
                  key={option}
                  name="deliveryPreference"
                  value={option}
                  checked={preference === option}
                  onChange={(v) => setPreference(v as DeliveryPreference)}
                  disabled={!options.includes(option)}
                  title={DELIVERY_PREFERENCE_LABELS[option]}
                  description={
                    !options.includes(option)
                      ? `Not available for every item in your cart.`
                      : option === "delivery"
                        ? "The seller sends it to you. Delivery fee below."
                        : "Collect from the seller. No delivery fee."
                  }
                />
              ))}
            </div>
          )}
          <FieldError id="deliveryPreference" error={errors.deliveryPreference} />
          <TextField
            id="deliveryLocation"
            label={preference === "pickup" ? "Your town or area" : "Delivery address or landmark"}
            autoComplete="street-address"
            placeholder={
              preference === "pickup"
                ? "For example: Madina, Accra"
                : "For example: House 12, near Shell filling station, Adum, Kumasi"
            }
            required
            defaultValue={values.deliveryLocation}
            hint="Include a landmark to help the rider find you. A digital address (GhanaPost GPS) also helps."
            error={errors.deliveryLocation}
          />
        </fieldset>

        <fieldset className="space-y-4 rounded-2xl border border-line bg-white p-5">
          <legend className="px-1 text-lg font-semibold">3. Pay securely on U7</legend>
          <p className="flex items-start gap-3 rounded-xl bg-brand-50 p-4 text-sm text-ink/90">
            <ShieldIcon className="mt-0.5 shrink-0 text-xl text-brand-700" />
            <span>
              <strong className="block">{PAYMENT_SAFETY_MESSAGE}</strong>
              You pay with Mobile Money (MTN, Telecel, AirtelTigo) or a card on the secure Paystack page.
              The seller is paid only after you tap &ldquo;I received my order&rdquo;, or 3 days after delivery if
              you do not report a problem.
            </span>
          </p>
          <TextAreaField
            id="notes"
            label="Notes for the seller"
            optional
            rows={3}
            maxLength={500}
            placeholder="Best time to call, gate colour, extra directions…"
            defaultValue={values.notes}
            error={errors.notes}
          />
        </fieldset>
      </div>

      <aside className="space-y-4 rounded-2xl border border-line bg-white p-5 lg:sticky lg:top-28">
        <h2 className="text-lg font-semibold">Order summary</h2>
        {groups.map((group) => (
          <div key={group.sellerId} className="space-y-2 border-b border-line pb-4 text-sm last:border-0">
            <p className="font-semibold">{group.sellerName}</p>
            <ul className="space-y-1 text-muted">
              {group.lines.map((line) => (
                <li key={cartLineKey(line)} className="flex justify-between gap-2">
                  <span>
                    {line.quantity} × {line.name}
                    {describeOptions(line) ? <span className="block text-xs">{describeOptions(line)}</span> : null}
                  </span>
                  <span className="shrink-0">{formatCedis(line.price * line.quantity)}</span>
                </li>
              ))}
            </ul>
            <p className="flex justify-between">
              <span>Delivery</span>
              <span>
                {group.deliveryFee === null
                  ? "Not set by seller"
                  : group.deliveryFee === 0
                    ? preference === "pickup"
                      ? "Pickup (free)"
                      : "Free"
                    : formatCedis(group.deliveryFee)}
              </span>
            </p>
            {group.vatIncluded !== null ? (
              <p className="flex justify-between text-xs text-muted">
                <span>Includes VAT, NHIL and GETFund (20%)</span>
                <span>{formatCedis(group.vatIncluded)}</span>
              </p>
            ) : null}
          </div>
        ))}
        <p className="flex justify-between text-lg font-bold">
          <span>Total</span>
          <span>{formatCedis(grandTotal)}</span>
        </p>
        {anyUnknownFee ? (
          <Notice tone="warning">
            A seller has not set a delivery fee for some items, so they cannot be paid for with delivery. Choose
            pickup, or remove those items.
          </Notice>
        ) : null}
        {!paymentsReady ? (
          <Notice tone="warning" title="Payments are not available yet">
            U7 is still setting up secure payments. Please check back soon.
          </Notice>
        ) : null}
        {testMode ? (
          <Notice tone="info" title="Test mode">
            Payments are in Paystack test mode. No real money is taken. Use Paystack&apos;s test card or test
            Mobile Money number.
          </Notice>
        ) : null}
        <SubmitButton pendingLabel="Opening secure payment…" className="w-full" disabled={blocked}>
          {demo ? "Place demo order" : `Pay ${formatCedis(grandTotal)} securely`}
        </SubmitButton>
        <p className="text-xs text-muted">
          {demo
            ? "Demo mode: this order will not be saved or sent to a seller."
            : "You will go to Paystack to pay, then come back to U7."}
        </p>
      </aside>
    </form>
  );
}

function DemoConfirmation({ state }: { state: Extract<CheckoutState, { status: "success" }> }) {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-3 text-center">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-brand-100 text-3xl text-brand-700">
          <CheckIcon />
        </span>
        <h2 className="text-2xl font-bold" tabIndex={-1}>
          Demo order received
        </h2>
      </div>
      <Notice tone="warning" title="This was a demo">
        U7 is running without a database, so no payment was taken and no seller was told about it. With
        payments set up, the customer would now pay on Paystack.
      </Notice>
      <ul className="space-y-3">
        {state.orders.map((order) => (
          <li key={order.reference} className="flex justify-between gap-2 rounded-2xl border border-line bg-white p-5">
            <span className="font-semibold">{order.sellerName}</span>
            <span>{formatCedis(order.total)}</span>
          </li>
        ))}
      </ul>
      <div className="flex justify-center">
        <ButtonLink href="/products">Continue shopping</ButtonLink>
      </div>
    </div>
  );
}
