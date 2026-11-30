// Shape returned by Server Actions to forms using useActionState.
export type FormState<Fields extends string = string> = {
  status: "idle" | "error" | "success";
  message?: string;
  errors?: Partial<Record<Fields, string>>;
  /** Submitted values, so the form keeps what the user typed after an error. */
  values?: Partial<Record<Fields, string>>;
};

export const initialFormState: FormState = { status: "idle" };

export function valuesFrom(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !key.startsWith("$ACTION")) values[key] = value;
  }
  return values;
}
