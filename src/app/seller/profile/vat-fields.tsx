"use client";

import { useState } from "react";
import { TextField } from "@/components/forms/fields";
import { formatCedis } from "@/lib/format";
import { VAT_LAW, VAT_REGISTRATION_THRESHOLD } from "@/lib/vat";

/** "Are you VAT-registered?" with the VAT number field shown when ticked. */
export function VatFields({
  defaultRegistered,
  defaultNumber,
  error,
}: {
  defaultRegistered: boolean;
  defaultNumber: string;
  error?: string;
}) {
  const [registered, setRegistered] = useState(defaultRegistered);
  return (
    <fieldset className="space-y-3 rounded-2xl border border-line p-4">
      <legend className="px-1 font-semibold">VAT</legend>
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          name="vatRegistered"
          checked={registered}
          onChange={(e) => setRegistered(e.target.checked)}
          className="mt-1 size-5 accent-brand-700"
        />
        <span>
          <span className="font-medium">My business is registered for VAT with the Ghana Revenue Authority</span>
          <span className="block text-sm text-muted">
            Under the {VAT_LAW}, businesses must register once their sales of goods pass{" "}
            {formatCedis(VAT_REGISTRATION_THRESHOLD)} in 12 months. If you are not registered, do not charge VAT.
          </span>
        </span>
      </label>
      {registered ? (
        <>
          <TextField
            id="vatNumber"
            label="VAT number (TIN)"
            required
            autoCapitalize="characters"
            placeholder="C0012345678"
            defaultValue={defaultNumber}
            error={error}
            hint="Customers see it on their orders."
          />
          <p className="rounded-xl bg-gold-100 p-3 text-sm text-ink/90">
            Your prices on U7 must <strong>include</strong> VAT (20%: VAT 15%, NHIL 2.5%, GETFund 2.5%). U7 shows
            customers the VAT in each price. You pay the VAT to the GRA in your VAT returns.
          </p>
        </>
      ) : null}
    </fieldset>
  );
}
