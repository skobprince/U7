"use client";

import { useActionState } from "react";
import { SelectField, TextAreaField, TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/submit-button";
import { Notice } from "@/components/ui";
import { GHANA_REGIONS } from "@/lib/constants";
import type { FormState } from "@/lib/form-state";
import { formatPhone } from "@/lib/format";
import type { Seller } from "@/lib/types";
import type { SellerProfileData } from "@/lib/validation";
import { saveSellerProfileAction } from "../actions";
import { VatFields } from "./vat-fields";

const initial: FormState<keyof SellerProfileData> = { status: "idle" };

export function SellerProfileForm({ seller, defaultPhone }: { seller: Seller | null; defaultPhone: string }) {
  const [state, formAction] = useActionState(saveSellerProfileAction, initial);
  const errors = state.errors ?? {};
  const v = state.values ?? {};

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {state.status === "error" && state.message ? <Notice tone="error">{state.message}</Notice> : null}

      <TextField
        id="businessName"
        label="Business name"
        required
        maxLength={80}
        autoComplete="organization"
        defaultValue={v.businessName ?? seller?.businessName}
        error={errors.businessName}
      />
      <TextAreaField
        id="description"
        label="About your business"
        optional
        maxLength={1000}
        placeholder="What do you sell? How long have you been in business?"
        defaultValue={v.description ?? seller?.description}
        error={errors.description}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          id="phone"
          label="Phone number for customers"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          placeholder="024 123 4567"
          defaultValue={v.phone ?? (seller ? formatPhone(seller.phone) : defaultPhone)}
          hint="Customers will call this number about orders."
          error={errors.phone}
        />
        <TextField
          id="whatsapp"
          label="WhatsApp number"
          type="tel"
          inputMode="tel"
          optional
          placeholder="024 123 4567"
          defaultValue={v.whatsapp ?? (seller?.whatsapp ? formatPhone(seller.whatsapp) : "")}
          error={errors.whatsapp}
        />
      </div>

      <TextField
        id="email"
        label="Business email"
        type="email"
        inputMode="email"
        optional
        defaultValue={v.email ?? seller?.email ?? ""}
        error={errors.email}
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          id="region"
          label="Region"
          required
          defaultValue={v.region ?? seller?.region ?? ""}
          error={errors.region}
        >
          <option value="" disabled>
            Choose a region
          </option>
          {GHANA_REGIONS.map((region) => (
            <option key={region} value={region}>
              {region}
            </option>
          ))}
        </SelectField>
        <TextField
          id="city"
          label="Town or city"
          required
          placeholder="For example: Kumasi"
          defaultValue={v.city ?? seller?.city}
          error={errors.city}
        />
      </div>
      <TextField
        id="area"
        label="Area, market or landmark"
        optional
        placeholder="For example: Kejetia Market, Block C"
        defaultValue={v.area ?? seller?.area ?? ""}
        error={errors.area}
      />

      <VatFields
        defaultRegistered={state.values ? v.vatRegistered === "on" : (seller?.vatRegistered ?? false)}
        defaultNumber={v.vatNumber ?? seller?.vatNumber ?? ""}
        error={errors.vatNumber}
      />

      <SubmitButton pendingLabel="Saving…">{seller ? "Save changes" : "Create seller profile"}</SubmitButton>
    </form>
  );
}
