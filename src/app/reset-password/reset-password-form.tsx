"use client";

import { useActionState } from "react";
import { updatePasswordAction } from "@/app/actions/auth";
import { TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/submit-button";
import { Notice } from "@/components/ui";
import type { FormState } from "@/lib/form-state";

const initial: FormState<"password" | "confirm"> = { status: "idle" };

export function ResetPasswordForm() {
  const [state, formAction] = useActionState(updatePasswordAction, initial);
  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state.status === "error" && state.message ? <Notice tone="error">{state.message}</Notice> : null}
      <TextField
        id="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        hint="At least 8 characters."
        error={state.errors?.password}
      />
      <TextField
        id="confirm"
        label="Type the new password again"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        error={state.errors?.confirm}
      />
      <SubmitButton className="w-full" pendingLabel="Saving…">
        Save new password
      </SubmitButton>
    </form>
  );
}
