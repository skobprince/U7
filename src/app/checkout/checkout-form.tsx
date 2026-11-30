"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { cartActions, useCart } from "@/components/cart/cart-store";
import { RadioCard, TextAreaField, TextField, FieldError } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/submit-button";
import { CartIcon, CheckIcon, PhoneIcon } from "@/components/icons";
import { ButtonLink, EmptyState, Notice, buttonStyles } from "@/components/ui";
import { availablePreferences, groupCartBySeller } from "@/lib/cart";
import {
  DELIVERY_PREFERENCE_LABELS,
  PAYMENT_METHOD_HELP,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS_FOR,
} from "@/lib/constants";
import { formatCedis, formatPhone, telLink } from "@/lib/format";
import type { DeliveryPreference, PaymentMethod } from "@/lib/types";
import { placeOrderAction, type CheckoutState } from "./actions";

const initialState: CheckoutState = { status: "idle" };

export function CheckoutForm({
  defaults,
  signedIn,
  demo,
}: {
  defaults: { customerName: string; customerPhone: string };
  signedIn: boolean;
  demo: boolean;
}) {
  const lines = useCart();
  const [state, formAction] = useActionState(placeOrderAction, initialState);
  const options = availablePreferences(lines);
  const [chosenPreference, setPreference] = useState<DeliveryPreference | null>(null);
  const [chosenPayment, setPayment] = useState<PaymentMethod | null>(null);

  // Fall back to a valid choice if the cart changes.
  const preference =
    chosenPreference && options.includes(chosenPreference) ? chosenPreference : (options[0] ?? null);
  const paymentOptions = preference ? PAYMENT_METHODS_FOR[preference] : [];
  const payment = chosenPayment && paymentOptions.includes(chosenPayment) ? chosenPayment : null;

  useEffect(() => {
    if (state.status === "success") {
      cartActions.clear();
      window.scrollTo({ top: 0 });
    }
  }, [state]);

  if (state.status === "success") {
    return <OrderConfirmation state={state} signedIn={signedIn} />;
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
  const errors = state.errors ?? {};
  const values = state.values ?? {};

  return (
    <form action={formAction} className="grid gap-6 lg:grid-cols-[1fr_340px] lg:items-start" noValidate>
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(lines.map((l) => ({ productId: l.productId, quantity: l.quantity })))}
      />

      <div className="space-y-6">
        {state.status === "error" && state.message ? (
          <Notice tone="error" title="Your order was not sent">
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
            hint="The seller will call this number to confirm your order."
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
          <legend className="px-1 text-lg font-semibold">3. How you will pay</legend>
          <Notice tone="warning" title="Payment is arranged with the seller">
            U7 does not take any payment. Choose how you would like to pay. The seller will confirm
            with you by phone first.
          </Notice>
          <div className="grid gap-3">
            {paymentOptions.map((method) => (
              <RadioCard
                key={method}
                name="paymentMethod"
                value={method}
                checked={payment === method}
                onChange={(v) => setPayment(v as PaymentMethod)}
                title={PAYMENT_METHOD_LABELS[method]}
                description={PAYMENT_METHOD_HELP[method]}
                describedById={errors.paymentMethod ? "paymentMethod-error" : undefined}
              />
            ))}
          </div>
          <FieldError id="paymentMethod" error={errors.paymentMethod} />
          <TextAreaField
            id="notes"
            label="Notes for the seller"
            optional
            rows={3}
            maxLength={500}
            placeholder="Size, colour, best time to call…"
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
                <li key={line.productId} className="flex justify-between gap-2">
                  <span>
                    {line.quantity} × {line.name}
                  </span>
                  <span className="shrink-0">{formatCedis(line.price * line.quantity)}</span>
                </li>
              ))}
            </ul>
            <p className="flex justify-between">
              <span>Delivery</span>
              <span>
                {group.deliveryFee === null
                  ? "Seller will confirm"
                  : group.deliveryFee === 0
                    ? preference === "pickup"
                      ? "Pickup (free)"
                      : "Free"
                    : formatCedis(group.deliveryFee)}
              </span>
            </p>
          </div>
        ))}
        <p className="flex justify-between text-lg font-bold">
          <span>Total</span>
          <span>{formatCedis(grandTotal)}</span>
        </p>
        {anyUnknownFee ? (
          <p className="text-xs text-muted">Plus any delivery fee the seller confirms with you.</p>
        ) : null}
        <SubmitButton pendingLabel="Sending your order…" className="w-full">
          {demo ? "Place demo order" : "Send order request"}
        </SubmitButton>
        <p className="text-xs text-muted">
          {demo
            ? "Demo mode: this order will not be saved or sent to a seller."
            : "You will not be charged. The seller will call you to confirm."}
        </p>
        {!signedIn && !demo ? (
          <p className="text-xs text-muted">
            <Link href="/sign-in?next=/checkout" className="underline">
              Sign in
            </Link>{" "}
            to see this order later in &ldquo;My orders&rdquo;.
          </p>
        ) : null}
      </aside>
    </form>
  );
}

function OrderConfirmation({
  state,
  signedIn,
}: {
  state: Extract<CheckoutState, { status: "success" }>;
  signedIn: boolean;
}) {
  const many = state.orders.length > 1;
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-3 text-center">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-brand-100 text-3xl text-brand-700">
          <CheckIcon />
        </span>
        <h2 className="text-2xl font-bold" tabIndex={-1}>
          {state.demo ? "Demo order received" : "Your order request has been sent"}
        </h2>
        <p className="text-muted">
          {many
            ? `Your cart had items from ${state.orders.length} sellers, so we sent ${state.orders.length} orders.`
            : "The seller will call you soon to confirm your order."}
        </p>
      </div>

      {state.demo ? (
        <Notice tone="warning" title="This was a demo">
          U7 is running without a database, so this order was not saved and no seller was told about
          it.
        </Notice>
      ) : null}

      <ul className="space-y-3">
        {state.orders.map((order) => (
          <li key={order.reference} className="space-y-3 rounded-2xl border border-line bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-semibold">{order.sellerName}</p>
              <p className="font-mono text-sm">
                Order reference: <strong>{order.reference}</strong>
              </p>
            </div>
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Items</dt>
                <dd>{formatCedis(order.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Delivery</dt>
                <dd>
                  {order.deliveryFee === null
                    ? "Seller will confirm"
                    : order.deliveryFee === 0
                      ? "Free"
                      : formatCedis(order.deliveryFee)}
                </dd>
              </div>
              <div className="flex justify-between font-semibold">
                <dt>Total</dt>
                <dd>{formatCedis(order.total)}</dd>
              </div>
            </dl>
            <a href={telLink(order.sellerPhone)} className={buttonStyles.secondary}>
              <PhoneIcon /> Call the seller: {formatPhone(order.sellerPhone)}
            </a>
          </li>
        ))}
      </ul>

      <section className="rounded-2xl border border-line bg-white p-5 text-sm">
        <h3 className="mb-2 font-semibold">What happens next</h3>
        <ol className="list-decimal space-y-1 pl-5 text-ink/90">
          <li>The seller calls you to confirm the item, price and delivery details.</li>
          <li>
            You pay by <strong>{PAYMENT_METHOD_LABELS[state.paymentMethod]}</strong>.{" "}
            {PAYMENT_METHOD_HELP[state.paymentMethod]}
          </li>
          <li>
            {state.deliveryPreference === "pickup"
              ? "You collect your item from the seller."
              : "The seller delivers your item. Check it before the rider leaves."}
          </li>
        </ol>
        <p className="mt-3 text-muted">
          Keep your order reference. If you have a problem, see{" "}
          <Link href="/help#contact" className="underline">
            how to contact U7
          </Link>
          .
        </p>
      </section>

      <div className="flex flex-wrap justify-center gap-2">
        <ButtonLink href="/products">Continue shopping</ButtonLink>
        {signedIn && !state.demo ? (
          <ButtonLink href="/account" variant="secondary">
            View my orders
          </ButtonLink>
        ) : null}
      </div>
    </div>
  );
}
