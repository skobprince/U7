"use client";

import { useActionState } from "react";
import { SelectField, TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/submit-button";
import { Notice } from "@/components/ui";
import { savePayoutAccountAction, type PayoutFormState } from "../actions";

const initial: PayoutFormState = { status: "idle" };

export function PayoutForm({
  providers,
  current,
}: {
  providers: Array<{ name: string; code: string }>;
  current: { providerCode: string; accountNumber: string; accountName: string } | null;
}) {
  const [state, formAction] = useActionState(savePayoutAccountAction, initial);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state.status === "error" && state.message ? <Notice tone="error">{state.message}</Notice> : null}
      {state.status === "success" && state.message ? <Notice tone="success">{state.message}</Notice> : null}
      <SelectField id="providerCode" label="Mobile Money network" defaultValue={current?.providerCode ?? ""} required>
        <option value="" disabled>
          Choose your network
        </option>
        {providers.map((p) => (
          <option key={p.code} value={p.code}>
            {p.name}
          </option>
        ))}
      </SelectField>
      <TextField
        id="accountNumber"
        label="Mobile Money number"
        type="tel"
        inputMode="tel"
        placeholder="024 123 4567"
        required
        defaultValue={current?.accountNumber ?? ""}
      />
      <TextField
        id="accountName"
        label="Name on the Mobile Money account"
        required
        maxLength={100}
        defaultValue={current?.accountName ?? ""}
        hint="Use the exact registered name so the transfer is not rejected."
      />
      <SubmitButton pendingLabel="Checking with Paystack…">{current ? "Update payout details" : "Save payout details"}</SubmitButton>
    </form>
  );
}
