"use client";

import { useActionState } from "react";
import { TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/submit-button";
import { Notice } from "@/components/ui";
import type { FormState } from "@/lib/form-state";
import { updateProfileAction } from "./actions";

export function ProfileForm({ fullName, phone }: { fullName: string; phone: string }) {
  const [state, formAction] = useActionState(updateProfileAction, { status: "idle" } as FormState<"fullName" | "phone">);
  const values = state.values ?? {};
  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state.message ? <Notice tone={state.status === "error" ? "error" : "success"}>{state.message}</Notice> : null}
      <TextField id="fullName" label="Full name" autoComplete="name" defaultValue={values.fullName ?? fullName} error={state.errors?.fullName} />
      <TextField
        id="phone"
        label="Phone number"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        optional
        placeholder="024 123 4567"
        defaultValue={values.phone ?? phone}
        hint="We fill this in for you at checkout."
        error={state.errors?.phone}
      />
      <SubmitButton pendingLabel="Saving…">Save details</SubmitButton>
    </form>
  );
}
