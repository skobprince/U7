"use client";

import { useActionState, useId } from "react";
import { SubmitButton } from "@/components/forms/submit-button";
import { Notice } from "@/components/ui";
import { markDeliveredAction, type TrackingFormState } from "../../actions";

const initial: TrackingFormState = { status: "idle" };

/** The seller types the buyer's 4-digit code at handover. */
export function DeliverForm({ orderId, pickup }: { orderId: string; pickup: boolean }) {
  const [state, formAction] = useActionState(markDeliveredAction, initial);
  const id = useId();
  return (
    <form action={formAction} className="space-y-3" noValidate>
      <input type="hidden" name="orderId" value={orderId} />
      {state.status === "error" && state.message ? <Notice tone="error">{state.message}</Notice> : null}
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <label htmlFor={`${id}-code`} className="block text-sm font-medium">
            Buyer&apos;s delivery code
          </label>
          <input
            id={`${id}-code`}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{4}"
            maxLength={4}
            placeholder="0000"
            className="block w-32 rounded-xl border border-line bg-white px-3.5 py-2.5 text-center font-mono text-2xl tracking-[0.3em]"
          />
        </div>
        <SubmitButton pendingLabel="Checking…">{pickup ? "Mark as collected" : "Mark as delivered"}</SubmitButton>
      </div>
      <p className="text-xs text-muted">
        The buyer sees this code in their U7 order and gives it to you or your rider only when they have the parcel.
        After 5 wrong codes, the buyer must confirm in U7 instead.
      </p>
    </form>
  );
}
