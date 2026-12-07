"use client";

import { useState } from "react";
import { FieldError } from "@/components/forms/fields";
import { parseOptionList } from "@/lib/validation";

/**
 * A comma-separated list of options (sizes or colours), with quick-fill
 * buttons and a preview of the choices customers will see.
 */
export function OptionsField({
  id,
  label,
  placeholder,
  hint,
  defaultValue,
  presets,
  error,
}: {
  id: string;
  label: string;
  placeholder: string;
  hint: string;
  defaultValue: string;
  presets: Array<{ label: string; value: string }>;
  error?: string;
}) {
  const [value, setValue] = useState(defaultValue);
  const options = parseOptionList(value) ?? [];

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium">
        {label} <span className="font-normal text-muted">(optional)</span>
      </label>
      <input
        id={id}
        name={id}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
        aria-invalid={error ? true : undefined}
        className={`block w-full rounded-xl border bg-white px-3.5 py-2.5 text-base sm:text-sm ${error ? "border-red-400" : "border-line"}`}
      />
      <p id={`${id}-hint`} className="text-xs text-muted">
        {hint}
      </p>
      <div className="flex flex-wrap gap-2">
        {presets.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => setValue(preset.value)}
            className="rounded-full border border-line px-3 py-1 text-xs font-medium hover:bg-brand-50"
          >
            {preset.label}
          </button>
        ))}
        {value ? (
          <button
            type="button"
            onClick={() => setValue("")}
            className="rounded-full px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
          >
            Clear
          </button>
        ) : null}
      </div>
      {options.length > 0 ? (
        <div className="space-y-1">
          <p className="text-xs text-muted">Customers will choose from:</p>
          <ul className="flex flex-wrap gap-1.5">
            {options.map((o) => (
              <li key={o} className="rounded-lg border border-brand-600 bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800">
                {o}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <FieldError id={id} error={error} />
    </div>
  );
}
