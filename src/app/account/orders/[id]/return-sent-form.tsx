"use client";

import { useActionState, useId, useState } from "react";
import { SubmitButton } from "@/components/forms/submit-button";
import { ImageIcon } from "@/components/icons";
import { Notice } from "@/components/ui";
import { MAX_IMAGE_BYTES, PARCEL_PHOTO_BUCKET, RETURN_COURIER_LABELS } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import type { ReturnCourier } from "@/lib/types";
import { buyerReturnSentAction, type ReturnFormState } from "../../actions";

const initial: ReturnFormState = { status: "idle" };
const input = "block w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-base sm:text-sm";

/** "I've sent it back": how the buyer returned the item, with an optional photo. */
export function ReturnSentForm({ orderId, userId }: { orderId: string; userId: string }) {
  const [state, formAction] = useActionState(buyerReturnSentAction, initial);
  const [photoPath, setPhotoPath] = useState("");
  const [photoMessage, setPhotoMessage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const id = useId();

  async function upload(file: File | undefined) {
    if (!file) return;
    setPhotoMessage(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > MAX_IMAGE_BYTES) {
      setPhotoMessage("Please choose a JPG, PNG or WebP photo under 5 MB.");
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

  return (
    <form action={formAction} className="space-y-3 rounded-2xl border border-line bg-white p-4 sm:p-5" noValidate>
      <h2 className="font-semibold">I&apos;ve sent it back</h2>
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="photoPath" value={photoPath} />
      {state.status === "error" && state.message ? <Notice tone="error">{state.message}</Notice> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor={`${id}-courier`} className="block text-sm font-medium">
            How did you send it?
          </label>
          <select id={`${id}-courier`} name="courier" defaultValue="in_person" className={input}>
            {(Object.keys(RETURN_COURIER_LABELS) as ReturnCourier[]).map((c) => (
              <option key={c} value={c}>
                {RETURN_COURIER_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-tracking`} className="block text-sm font-medium">
            Waybill or tracking number <span className="font-normal text-muted">(if any)</span>
          </label>
          <input id={`${id}-tracking`} name="tracking" maxLength={60} className={input} />
        </div>
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`${id}-note`} className="block text-sm font-medium">
          Note for the seller <span className="font-normal text-muted">(optional)</span>
        </label>
        <textarea id={`${id}-note`} name="note" rows={2} maxLength={500} placeholder="For example: Handed to Kofi at the shop at 3 pm." className={input} />
      </div>
      <label className="flex w-fit cursor-pointer items-center gap-2 rounded-xl border border-dashed border-line px-4 py-2 text-sm hover:border-brand-600">
        <ImageIcon className="text-brand-700" />
        {uploading ? "Uploading…" : photoPath ? "Change photo" : "Add a photo of the parcel or waybill"}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={(e) => upload(e.target.files?.[0])} />
      </label>
      {photoMessage ? <p className="text-sm font-medium" aria-live="polite">{photoMessage}</p> : null}
      <p className="text-xs text-muted">A photo or waybill number helps U7 if the seller says it did not arrive.</p>
      <SubmitButton pendingLabel="Saving…" disabled={uploading}>
        I&apos;ve sent it back
      </SubmitButton>
    </form>
  );
}
