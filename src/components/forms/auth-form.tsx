"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signInAction, signUpAction } from "@/app/actions/auth";
import type { FormState } from "@/lib/form-state";
import { Notice } from "../ui";
import { TextField } from "./fields";
import { SubmitButton } from "./submit-button";

const initial: FormState<"fullName" | "email" | "password"> = { status: "idle" };

export function AuthForm({ mode, next }: { mode: "sign-in" | "sign-up"; next: string }) {
  const [state, formAction] = useActionState(mode === "sign-in" ? signInAction : signUpAction, initial);
  const errors = state.errors ?? {};
  const values = state.values ?? {};

  if (state.status === "success") {
    return (
      <Notice tone="success" title="Check your email">
        {state.message}
      </Notice>
    );
  }

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      {state.status === "error" && state.message ? <Notice tone="error">{state.message}</Notice> : null}

      {mode === "sign-up" ? (
        <TextField
          id="fullName"
          label="Full name"
          autoComplete="name"
          required
          defaultValue={values.fullName}
          error={errors.fullName}
        />
      ) : null}
      <TextField
        id="email"
        label="Email address"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        defaultValue={values.email}
        error={errors.email}
      />
      <TextField
        id="password"
        label="Password"
        type="password"
        autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
        required
        minLength={8}
        hint={mode === "sign-up" ? "At least 8 characters." : undefined}
        error={errors.password}
      />
      {mode === "sign-in" ? (
        <p className="-mt-2 text-right text-sm">
          <Link href="/forgot-password" className="font-medium text-brand-700 underline">
            Forgot password?
          </Link>
        </p>
      ) : null}
      <SubmitButton className="w-full" pendingLabel={mode === "sign-in" ? "Signing in…" : "Creating account…"}>
        {mode === "sign-in" ? "Sign in" : "Create account"}
      </SubmitButton>

      <p className="text-center text-sm text-muted">
        {mode === "sign-in" ? (
          <>
            New to U7?{" "}
            <Link href={`/sign-up?next=${encodeURIComponent(next)}`} className="font-semibold text-brand-700 underline">
              Create an account
            </Link>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <Link href={`/sign-in?next=${encodeURIComponent(next)}`} className="font-semibold text-brand-700 underline">
              Sign in
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
