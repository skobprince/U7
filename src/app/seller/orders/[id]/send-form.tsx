"use client";

import { useActionState, useId, useRef, useState } from "react";
import { SubmitButton } from "@/components/forms/submit-button";
import { ImageIcon } from "@/components/icons";
import { Notice } from "@/components/ui";
import { COURIER_LABELS, MAX_IMAGE_BYTES, PARCEL_PHOTO_BUCKET, STATION_COURIERS } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import type { Courier, Order } from "@/lib/types";
import { markSentAction, type TrackingFormState } from "../../actions";

const initial: TrackingFormState = { status: "idle" };
const DELIVERY_COURIERS: Courier[] = ["own_rider", "yango", "bolt", "stc", "vip", "ghana_post", "other"];
const input = "block w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-base sm:text-sm";

/** "Send the parcel" (or "Ready for pickup"), also used to correct the details later. */
export function SendForm({ order, userId }: { order: Order; userId: string }) {
  const pickup = order.deliveryPreference === "pickup";
  const [state, formAction] = useActionState(markSentAction, initial);
  const [courier, setCourier] = useState<Courier>(order.courier ?? (pickup ? "pickup" : "own_rider"));
  const [photoPath, setPhotoPath] = useState<string>("");
  const [photoMessage, setPhotoMessage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const station = STATION_COURIERS.includes(courier);
  const rider = courier === "own_rider" || courier === "yango" || courier === "bolt";

  async function upload(file: File | undefined) {
    if (!file) return;
    setPhotoMessage(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPhotoMessage("Please choose a JPG, PNG or WebP photo.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setPhotoMessage("The photo must be smaller than 5 MB.");
      return;
    }
    setUploading(true);
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient().storage.from(PARCEL_PHOTO_BUCKET).upload(path, file, { contentType: file.type });
    setUploading(false);
    if (error) {
      setPhotoMessage("The photo could not be uploaded. Please try again.");
      return;
    }
    setPhotoPath(path);
    setPhotoMessage("Photo added.");
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <input type="hidden" name="orderId" value={order.id} />
      <input type="hidden" name="photoPath" value={photoPath} />
      {state.status === "error" && state.message ? <Notice tone="error">{state.message}</Notice> : null}

      {pickup ? (
        <input type="hidden" name="courier" value="pickup" />
      ) : (
        <div className="space-y-1.5">
          <label htmlFor={`${id}-courier`} className="block text-sm font-medium">
            How is the parcel travelling?
          </label>
          <select
            id={`${id}-courier`}
            name="courier"
            value={courier}
            onChange={(e) => setCourier(e.target.value as Courier)}
            className={input}
          >
            {DELIVERY_COURIERS.map((c) => (
              <option key={c} value={c}>
                {COURIER_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {!pickup ? (
          <div className="space-y-1.5">
            <label htmlFor={`${id}-name`} className="block text-sm font-medium">
              {rider ? "Rider's name" : courier === "other" ? "Courier company" : "Branch or office"}{" "}
              <span className="font-normal text-muted">(optional)</span>
            </label>
            <input id={`${id}-name`} name="courierName" maxLength={80} defaultValue={order.courierName ?? ""} className={input} />
          </div>
        ) : null}
        <div className="space-y-1.5">
          <label htmlFor={`${id}-phone`} className="block text-sm font-medium">
            {rider ? "Rider's phone" : "Contact phone"} <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id={`${id}-phone`}
            name="courierPhone"
            type="tel"
            inputMode="tel"
            placeholder="024 123 4567"
            defaultValue={order.courierPhone ?? ""}
            className={input}
          />
        </div>
        {!pickup ? (
          <div className="space-y-1.5">
            <label htmlFor={`${id}-tracking`} className="block text-sm font-medium">
              {station ? "Waybill number" : "Tracking number"} <span className="font-normal text-muted">(optional)</span>
            </label>
            <input id={`${id}-tracking`} name="trackingNumber" maxLength={60} defaultValue={order.trackingNumber ?? ""} className={input} />
          </div>
        ) : null}
        {pickup || station ? (
          <div className="space-y-1.5">
            <label htmlFor={`${id}-point`} className="block text-sm font-medium">
              {pickup ? "Where to collect it" : "Station or office where the buyer collects it"}
            </label>
            <input
              id={`${id}-point`}
              name="pickupPoint"
              maxLength={200}
              placeholder={pickup ? "For example: Makola Market, shop 12" : "For example: VIP station, Kumasi (Asafo)"}
              defaultValue={order.pickupPoint ?? ""}
              className={input}
            />
          </div>
        ) : null}
        <div className="space-y-1.5">
          <label htmlFor={`${id}-date`} className="block text-sm font-medium">
            {pickup || station ? "Ready to collect from" : "Expected delivery date"}{" "}
            <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id={`${id}-date`}
            name="expectedDelivery"
            type="date"
            min={today}
            defaultValue={order.expectedDelivery ?? ""}
            className={input}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor={`${id}-note`} className="block text-sm font-medium">
          Message for the buyer <span className="font-normal text-muted">(optional)</span>
        </label>
        <textarea
          id={`${id}-note`}
          name="note"
          rows={2}
          maxLength={500}
          placeholder={pickup ? "For example: Ask for Ama at the shop." : "For example: Sent on the 10 am bus. Bring your Ghana Card."}
          className={input}
        />
      </div>

      <div className="space-y-1.5">
        <p className="text-sm font-medium">
          Photo of the packed parcel or waybill <span className="font-normal text-muted">(optional)</span>
        </p>
        <label className="flex w-fit cursor-pointer items-center gap-2 rounded-xl border border-dashed border-line px-4 py-2 text-sm hover:border-brand-600">
          <ImageIcon className="text-brand-700" />
          {uploading ? "Uploading…" : photoPath || order.parcelPhoto ? "Change photo" : "Add a photo"}
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={uploading}
            onChange={(e) => upload(e.target.files?.[0])}
          />
        </label>
        <p className="text-xs text-muted">Only the buyer and U7 can see it.</p>
        {photoMessage ? <p className="text-sm font-medium" aria-live="polite">{photoMessage}</p> : null}
      </div>

      <SubmitButton pendingLabel="Saving…" disabled={uploading}>
        {order.sentAt ? "Save changes" : pickup ? "Mark ready for pickup" : "Mark as sent"}
      </SubmitButton>
    </form>
  );
}
