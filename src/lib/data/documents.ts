import "server-only";
import { SELLER_DOCUMENT_BUCKET } from "../constants";
import { createClient } from "../supabase/server";
import type { SellerDocument, SellerDocumentType } from "../types";

// Documents are private. Row Level Security returns them only to the seller
// who uploaded them and to admins, and the links below expire after 10 minutes.

const LINK_SECONDS = 600;

/** True when the seller_documents migration has not been run yet. */
function isMissingTable(error: { code?: string } | null) {
  return error?.code === "PGRST205" || error?.code === "42P01";
}

type DocumentRow = {
  id: string;
  seller_id: string;
  doc_type: SellerDocumentType;
  file_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
};

async function withSignedLinks(rows: DocumentRow[]): Promise<SellerDocument[]> {
  if (rows.length === 0) return [];
  const supabase = await createClient();
  const { data: links } = await supabase.storage
    .from(SELLER_DOCUMENT_BUCKET)
    .createSignedUrls(
      rows.map((r) => r.file_path),
      LINK_SECONDS,
    );
  const urlByPath = new Map((links ?? []).map((l) => [l.path, l.signedUrl]));

  return rows.map((r) => ({
    id: r.id,
    sellerId: r.seller_id,
    docType: r.doc_type,
    fileName: r.file_name,
    mimeType: r.mime_type,
    sizeBytes: r.size_bytes,
    createdAt: r.created_at,
    url: urlByPath.get(r.file_path) ?? null,
  }));
}

/** Documents for the given sellers (the caller's own, or any seller for admins). */
export async function listSellerDocuments(sellerIds: string[]): Promise<SellerDocument[]> {
  if (sellerIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("seller_documents")
    .select("id, seller_id, doc_type, file_path, file_name, mime_type, size_bytes, created_at")
    .in("seller_id", sellerIds)
    .order("created_at", { ascending: true });
  if (isMissingTable(error)) return [];
  if (error) throw new Error(`Could not load documents: ${error.message}`);
  return withSignedLinks((data ?? []) as DocumentRow[]);
}

export async function hasRegistrationDocument(sellerId: string): Promise<boolean> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("seller_documents")
    .select("id", { count: "exact", head: true })
    .eq("seller_id", sellerId)
    .eq("doc_type", "business_registration");
  if (isMissingTable(error)) return false;
  if (error) throw new Error(`Could not check documents: ${error.message}`);
  return (count ?? 0) > 0;
}
