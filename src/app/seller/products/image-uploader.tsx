"use client";

import Image from "next/image";
import { useId, useRef, useState } from "react";
import { ImageIcon, TrashIcon } from "@/components/icons";
import { MAX_IMAGE_BYTES, MAX_PRODUCT_IMAGES, PRODUCT_IMAGE_BUCKET } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";

const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];

/**
 * Uploads photos straight to Supabase Storage, into the seller's own folder
 * (the storage policy only allows `<user id>/...`). The resulting public URLs
 * are sent with the form in a hidden field.
 */
export function ImageUploader({
  userId,
  initialImages,
  error,
}: {
  userId: string;
  initialImages: string[];
  error?: string;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [images, setImages] = useState<string[]>(initialImages);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setMessage(null);

    const room = MAX_PRODUCT_IMAGES - images.length;
    const selected = Array.from(files).slice(0, room);
    if (files.length > room) setMessage(`You can add up to ${MAX_PRODUCT_IMAGES} photos.`);

    for (const file of selected) {
      if (!ACCEPTED.includes(file.type)) {
        setMessage("Please choose JPG, PNG or WebP photos.");
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setMessage("Each photo must be smaller than 5 MB.");
        return;
      }
    }

    setUploading(true);
    const supabase = createClient();
    const uploaded: string[] = [];
    for (const file of selected) {
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${userId}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from(PRODUCT_IMAGE_BUCKET)
        .upload(path, file, { contentType: file.type, cacheControl: "31536000" });
      if (uploadError) {
        setMessage("A photo could not be uploaded. Check your connection and try again.");
        break;
      }
      uploaded.push(supabase.storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(path).data.publicUrl);
    }
    setImages((current) => [...current, ...uploaded].slice(0, MAX_PRODUCT_IMAGES));
    setUploading(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  function removeImage(url: string) {
    setImages((current) => current.filter((u) => u !== url));
  }

  function makeMain(url: string) {
    setImages((current) => [url, ...current.filter((u) => u !== url)]);
  }

  return (
    <div className="space-y-3">
      <input type="hidden" name="images" value={JSON.stringify(images)} />
      <p className="text-sm font-medium">
        Photos <span className="font-normal text-muted">(up to {MAX_PRODUCT_IMAGES}, the first is the main photo)</span>
      </p>

      {images.length > 0 ? (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {images.map((url, index) => (
            <li key={url} className="space-y-1">
              <div className="relative aspect-square overflow-hidden rounded-xl border border-line">
                <Image src={url} alt={`Photo ${index + 1}`} fill sizes="120px" className="object-cover" />
                {index === 0 ? (
                  <span className="absolute left-1 top-1 rounded bg-brand-700 px-1.5 text-[10px] font-semibold text-white">
                    Main
                  </span>
                ) : null}
              </div>
              <div className="flex gap-1">
                {index > 0 ? (
                  <button type="button" onClick={() => makeMain(url)} className="flex-1 rounded-lg border border-line py-1 text-xs hover:bg-brand-50">
                    Make main
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => removeImage(url)}
                  className="flex flex-1 items-center justify-center rounded-lg border border-line py-1 text-xs text-red-700 hover:bg-red-50"
                  aria-label={`Remove photo ${index + 1}`}
                >
                  <TrashIcon />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {images.length < MAX_PRODUCT_IMAGES ? (
        <label
          htmlFor={inputId}
          className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line bg-canvas px-4 py-6 text-center text-sm hover:border-brand-600"
        >
          <ImageIcon className="text-3xl text-brand-700" />
          <span className="font-medium">{uploading ? "Uploading…" : "Tap to add photos"}</span>
          <span className="text-xs text-muted">JPG, PNG or WebP, up to 5 MB each. Use clear, bright photos.</span>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={ACCEPTED.join(",")}
            multiple
            disabled={uploading}
            onChange={(e) => handleFiles(e.target.files)}
            className="sr-only"
          />
        </label>
      ) : null}

      <div aria-live="polite">
        {message ? <p className="text-sm font-medium text-red-700">{message}</p> : null}
        {error ? <p className="text-sm font-medium text-red-700">{error}</p> : null}
      </div>
    </div>
  );
}
