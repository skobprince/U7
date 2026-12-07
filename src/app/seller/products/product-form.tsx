"use client";

import { useActionState, useState } from "react";
import { FieldError, SelectField, TextAreaField, TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/submit-button";
import { Notice } from "@/components/ui";
import { CATEGORIES, STOCK_LABELS } from "@/lib/constants";
import type { FormState } from "@/lib/form-state";
import type { Product } from "@/lib/types";
import type { ProductFormData } from "@/lib/validation";
import { saveProductAction } from "../actions";
import { ImageUploader } from "./image-uploader";
import { OptionsField } from "./options-field";

const initial: FormState<keyof ProductFormData> = { status: "idle" };

export function ProductForm({
  product,
  userId,
  defaultPickupLocation,
}: {
  product: Product | null;
  userId: string;
  defaultPickupLocation: string;
}) {
  const [state, formAction] = useActionState(saveProductAction, initial);
  const errors = state.errors ?? {};
  const v = state.values ?? {};
  const [offersDelivery, setOffersDelivery] = useState(product?.offersDelivery ?? true);
  const [offersPickup, setOffersPickup] = useState(product?.offersPickup ?? true);

  return (
    <form action={formAction} className="space-y-6" noValidate>
      {product ? <input type="hidden" name="productId" value={product.id} /> : null}
      {state.status === "error" && state.message ? <Notice tone="error">{state.message}</Notice> : null}

      <fieldset className="space-y-5">
        <legend className="mb-1 text-lg font-semibold">Product details</legend>
        <TextField
          id="name"
          label="Product name"
          required
          maxLength={120}
          placeholder="For example: Handwoven kente stole"
          defaultValue={v.name ?? product?.name}
          error={errors.name}
        />
        <TextAreaField
          id="description"
          label="Description"
          required
          rows={5}
          maxLength={3000}
          placeholder="Size, colour, material, condition, warranty…"
          defaultValue={v.description ?? product?.description}
          error={errors.description}
        />
        <div className="grid gap-5 sm:grid-cols-3">
          <TextField
            id="price"
            label="Price (GH₵)"
            required
            inputMode="decimal"
            placeholder="150.00"
            defaultValue={v.price ?? (product ? String(product.price) : "")}
            error={errors.price}
          />
          <SelectField
            id="categorySlug"
            label="Category"
            required
            defaultValue={v.categorySlug ?? product?.categorySlug ?? ""}
            error={errors.categorySlug}
          >
            <option value="" disabled>
              Choose a category
            </option>
            {CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            id="stockStatus"
            label="Stock"
            defaultValue={v.stockStatus ?? product?.stockStatus ?? "in_stock"}
            error={errors.stockStatus}
          >
            {Object.entries(STOCK_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
        </div>
      </fieldset>

      <fieldset className="space-y-5">
        <legend className="mb-1 text-lg font-semibold">Sizes and colours</legend>
        <p className="text-sm text-muted">
          If this product comes in different sizes or colours, list them here. Customers must pick one before
          they can buy, so they never have to type it.
        </p>
        <OptionsField
          id="sizes"
          label="Sizes"
          placeholder="S, M, L, XL"
          hint="Separate sizes with commas. Leave empty if there is only one size."
          defaultValue={v.sizes ?? (product?.sizes ?? []).join(", ")}
          presets={[
            { label: "Clothing S–XXL", value: "S, M, L, XL, XXL" },
            { label: "Dress 8–18", value: "8, 10, 12, 14, 16, 18" },
            { label: "Shoes 38–45", value: "38, 39, 40, 41, 42, 43, 44, 45" },
            { label: "Kids 2–12 yrs", value: "2-3 yrs, 4-5 yrs, 6-7 yrs, 8-9 yrs, 10-12 yrs" },
          ]}
          error={errors.sizes}
        />
        <OptionsField
          id="colours"
          label="Colours"
          placeholder="Black, White, Red"
          hint="Separate colours with commas. Leave empty if there is only one colour."
          defaultValue={v.colours ?? (product?.colours ?? []).join(", ")}
          presets={[
            { label: "Black, White", value: "Black, White" },
            { label: "Common colours", value: "Black, White, Red, Blue, Green, Brown" },
          ]}
          error={errors.colours}
        />
      </fieldset>

      <ImageUploader userId={userId} initialImages={product?.images ?? []} error={errors.images} />

      <fieldset className="space-y-4" aria-describedby={errors.offersDelivery ? "offersDelivery-error" : undefined}>
        <legend className="mb-1 text-lg font-semibold">Delivery and pickup</legend>
        <p className="text-sm text-muted">Choose at least one.</p>

        <div className="space-y-4 rounded-xl border border-line p-4">
          <label className="flex items-center gap-3 font-medium">
            <input
              type="checkbox"
              name="offersDelivery"
              checked={offersDelivery}
              onChange={(e) => setOffersDelivery(e.target.checked)}
              className="size-5 accent-brand-700"
            />
            I deliver this item
          </label>
          {offersDelivery ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id="deliveryFee"
                label="Delivery fee (GH₵)"
                required
                inputMode="decimal"
                placeholder="30"
                hint="Customers pay this upfront on U7. Use 0 for free delivery."
                defaultValue={v.deliveryFee ?? (product?.deliveryFee != null ? String(product.deliveryFee) : "")}
                error={errors.deliveryFee}
              />
              <TextField
                id="deliveryTime"
                label="How long delivery takes"
                optional
                placeholder="1 to 2 days"
                defaultValue={v.deliveryTime ?? product?.deliveryTime ?? ""}
                error={errors.deliveryTime}
              />
              <div className="sm:col-span-2">
                <TextField
                  id="deliveryAreas"
                  label="Where you deliver"
                  required
                  placeholder="For example: Accra and Tema. Other regions by bus courier."
                  defaultValue={v.deliveryAreas ?? product?.deliveryAreas ?? ""}
                  error={errors.deliveryAreas}
                />
              </div>
            </div>
          ) : null}
        </div>

        <div className="space-y-4 rounded-xl border border-line p-4">
          <label className="flex items-center gap-3 font-medium">
            <input
              type="checkbox"
              name="offersPickup"
              checked={offersPickup}
              onChange={(e) => setOffersPickup(e.target.checked)}
              className="size-5 accent-brand-700"
            />
            Customers can pick up this item
          </label>
          {offersPickup ? (
            <TextField
              id="pickupLocation"
              label="Pickup location"
              required
              placeholder="For example: Makola Market, Kojo Thompson Road"
              defaultValue={v.pickupLocation ?? product?.pickupLocation ?? defaultPickupLocation}
              error={errors.pickupLocation}
            />
          ) : null}
        </div>
        <FieldError id="offersDelivery" error={errors.offersDelivery} />
      </fieldset>

      {product?.isHidden ? (
        <Notice tone="warning" title="U7 has hidden this listing">
          {product.hiddenReason ?? "Contact U7 support to find out why."} Saving changes does not make it
          visible again. U7 will review it.
        </Notice>
      ) : null}

      <SubmitButton pendingLabel="Saving…">{product ? "Save changes" : "Add listing"}</SubmitButton>
    </form>
  );
}
