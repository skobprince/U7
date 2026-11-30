"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";
import { buttonStyles, cn } from "../ui";

/** Submit button that shows a pending label while the form is sending. */
export function SubmitButton({
  children,
  pendingLabel = "Please wait…",
  variant = "primary",
  className,
  name,
  value,
  formAction,
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: keyof typeof buttonStyles;
  className?: string;
  name?: string;
  value?: string;
  formAction?: (formData: FormData) => void | Promise<void>;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      formAction={formAction}
      disabled={pending}
      aria-disabled={pending}
      className={cn(buttonStyles[variant], className)}
    >
      {pending ? (
        <>
          <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          {pendingLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}
