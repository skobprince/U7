"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { CheckIcon, ShieldIcon, TrashIcon } from "@/components/icons";
import { buttonStyles, cn } from "@/components/ui";
import {
  DOCUMENT_MIME_TYPES,
  MAX_DOCUMENT_BYTES,
  MAX_SELLER_DOCUMENTS,
  SELLER_DOCUMENT_BUCKET,
  SELLER_DOCUMENT_HELP,
  SELLER_DOCUMENT_LABELS,
} from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import type { SellerDocument, SellerDocumentType } from "@/lib/types";
import { addSellerDocumentAction, deleteSellerDocumentAction } from "../actions";

const TYPES = Object.keys(SELLER_DOCUMENT_LABELS) as SellerDocumentType[];

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Uploads business documents to the seller's own folder in the private
 * `seller-documents` bucket, then records them with a Server Action.
 * Only the seller and U7 admins can open them.
 */
export function BusinessDocuments({
  userId,
  documents,
  canDelete,
}: {
  userId: string;
  documents: SellerDocument[];
  canDelete: boolean;
}) {
  const router = useRouter();
  const typeId = useId();
  const fileId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState<SellerDocumentType>(
    documents.some((d) => d.docType === "business_registration") ? "tin_certificate" : "business_registration",
  );
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const full = documents.length >= MAX_SELLER_DOCUMENTS;

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setMessage(null);
    const ext = DOCUMENT_MIME_TYPES[file.type];
    if (!ext) {
      setMessage({ tone: "error", text: "Please choose a PDF, JPG, PNG or WebP file." });
      return;
    }
    if (file.size > MAX_DOCUMENT_BYTES) {
      setMessage({ tone: "error", text: "The file must be smaller than 10 MB." });
      return;
    }

    setUploading(true);
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient()
      .storage.from(SELLER_DOCUMENT_BUCKET)
      .upload(path, file, { contentType: file.type });
    if (error) {
      setUploading(false);
      setMessage({ tone: "error", text: "The file could not be uploaded. Check your connection and try again." });
      return;
    }

    const result = await addSellerDocumentAction({
      docType,
      path,
      fileName: file.name,
      mimeType: file.type,
      size: file.size,
    });
    setUploading(false);
    if (inputRef.current) inputRef.current.value = "";
    if (!result.ok) {
      setMessage({ tone: "error", text: result.message });
      return;
    }
    setMessage({ tone: "success", text: `${SELLER_DOCUMENT_LABELS[docType]} uploaded.` });
    if (docType === "business_registration") setDocType("tin_certificate");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <p className="flex items-start gap-2 rounded-xl bg-brand-50 p-3 text-sm text-ink/90">
        <ShieldIcon className="mt-0.5 shrink-0 text-brand-700" />
        <span>
          Documents are private. Only you and the U7 review team can see them. Customers never see them.
        </span>
      </p>

      {documents.length > 0 ? (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {documents.map((doc) => (
            <li key={doc.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                  <CheckIcon className="shrink-0 text-brand-700" />
                  {SELLER_DOCUMENT_LABELS[doc.docType]}
                </p>
                <p className="truncate text-xs text-muted">
                  {doc.fileName} · {formatSize(doc.sizeBytes)}
                </p>
              </div>
              <div className="flex gap-2">
                {doc.url ? (
                  <a
                    href={doc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(buttonStyles.secondary, "min-h-10 px-3 py-1.5")}
                  >
                    View
                  </a>
                ) : null}
                {canDelete ? (
                  <form
                    action={deleteSellerDocumentAction}
                    onSubmit={(event) => {
                      if (!window.confirm(`Remove "${doc.fileName}"?`)) event.preventDefault();
                    }}
                  >
                    <input type="hidden" name="documentId" value={doc.id} />
                    <button type="submit" className={cn(buttonStyles.danger, "min-h-10 px-3 py-1.5")}>
                      <TrashIcon /> Remove
                    </button>
                  </form>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {!canDelete ? (
        <p className="text-xs text-muted">
          Documents cannot be removed while U7 is reviewing your business or after you are verified. You can
          still add more.
        </p>
      ) : null}

      {full ? (
        <p className="text-sm text-muted">You have uploaded the maximum of {MAX_SELLER_DOCUMENTS} documents.</p>
      ) : (
        <div className="space-y-3">
          <div className="space-y-1">
            <label htmlFor={typeId} className="block text-sm font-medium">
              Document type
            </label>
            <select
              id={typeId}
              value={docType}
              onChange={(e) => setDocType(e.target.value as SellerDocumentType)}
              disabled={uploading}
              className="h-12 w-full rounded-xl border border-line bg-white px-3"
            >
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {SELLER_DOCUMENT_LABELS[t]}
                  {t === "business_registration" ? " (required)" : ""}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted">{SELLER_DOCUMENT_HELP[docType]}</p>
          </div>

          <label
            htmlFor={fileId}
            className={cn(
              "flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-line bg-canvas px-4 py-6 text-center text-sm hover:border-brand-600",
              uploading && "cursor-wait opacity-70",
            )}
          >
            <span className="font-medium">{uploading ? "Uploading…" : "Tap to choose a file"}</span>
            <span className="text-xs text-muted">PDF, JPG, PNG or WebP, up to 10 MB. A clear scan or photo.</span>
            <input
              ref={inputRef}
              id={fileId}
              type="file"
              accept={Object.keys(DOCUMENT_MIME_TYPES).join(",")}
              disabled={uploading}
              onChange={(e) => handleFile(e.target.files?.[0])}
              className="sr-only"
            />
          </label>
        </div>
      )}

      <div aria-live="polite">
        {message ? (
          <p className={cn("text-sm font-medium", message.tone === "error" ? "text-red-700" : "text-brand-800")}>
            {message.text}
          </p>
        ) : null}
      </div>
    </div>
  );
}
