-- Business documents that sellers upload for verification (business
-- registration certificate, TIN, owner ID).
--
-- These are PRIVATE. Files go into the non-public `seller-documents` bucket,
-- inside the uploader's own folder (seller-documents/<user id>/...). Only the
-- seller who uploaded a document and U7 admins can read it; the app shows
-- them through short-lived signed links.
--
-- A seller must upload a business registration document before they can ask
-- for verification. While a request is pending or after approval, documents
-- cannot be deleted, so admins always see what they reviewed.

create type public.seller_document_type as enum (
  'business_registration',
  'tin_certificate',
  'owner_id',
  'other'
);

create table public.seller_documents (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers (id) on delete cascade,
  doc_type public.seller_document_type not null,
  file_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 200),
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  created_at timestamptz not null default now()
);

create index seller_documents_seller_id_idx on public.seller_documents (seller_id);

alter table public.seller_documents enable row level security;

revoke all on public.seller_documents from public, anon, authenticated;
grant select, delete on public.seller_documents to authenticated;
grant insert (seller_id, doc_type, file_path, file_name, mime_type, size_bytes)
  on public.seller_documents to authenticated;

create policy "Sellers and admins read seller documents" on public.seller_documents
  for select to authenticated
  using (
    seller_id = (select public.my_seller_id())
    or (select public.is_admin())
  );

-- The file must already be uploaded to the seller's own folder.
create policy "Sellers add their own documents" on public.seller_documents
  for insert to authenticated
  with check (
    seller_id = (select public.my_seller_id())
    and split_part(file_path, '/', 1) = (select auth.uid())::text
    and exists (
      select 1 from storage.objects o
      where o.bucket_id = 'seller-documents' and o.name = file_path
    )
  );

-- At most 10 documents per seller.
create or replace function public.limit_seller_documents()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.seller_documents where seller_id = new.seller_id) >= 10 then
    raise exception 'You can upload up to 10 documents.' using errcode = '22023';
  end if;
  return new;
end;
$$;

revoke execute on function public.limit_seller_documents() from public, anon, authenticated;

create trigger seller_documents_limit
  before insert on public.seller_documents
  for each row execute function public.limit_seller_documents();

create policy "Sellers delete documents before review" on public.seller_documents
  for delete to authenticated
  using (
    seller_id = (select public.my_seller_id())
    and exists (
      select 1 from public.sellers s
      where s.id = seller_documents.seller_id
        and s.verification_status in ('unverified', 'rejected')
    )
  );

-- ---------------------------------------------------------------------------
-- Private storage bucket
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'seller-documents',
  'seller-documents',
  false,
  10485760, -- 10 MB
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Users upload documents to their own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'seller-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users and admins read seller documents"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'seller-documents'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select public.is_admin())
    )
  );

create policy "Users delete their documents before review"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'seller-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (
      select 1 from public.sellers s
      where s.user_id = (select auth.uid())
        and s.verification_status in ('pending', 'verified')
    )
  );

-- ---------------------------------------------------------------------------
-- Verification now needs a business registration document.
-- ---------------------------------------------------------------------------
create or replace function public.request_seller_verification()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seller_id uuid;
begin
  select id into v_seller_id
  from public.sellers
  where user_id = (select auth.uid())
    and verification_status in ('unverified', 'rejected');

  if v_seller_id is null then
    raise exception 'There is no seller profile that can be sent for review.' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.seller_documents
    where seller_id = v_seller_id and doc_type = 'business_registration'
  ) then
    raise exception 'Upload your business registration document first.' using errcode = '22023';
  end if;

  update public.sellers
  set verification_status = 'pending',
      verification_requested_at = now(),
      verification_note = null
  where id = v_seller_id;
end;
$$;

revoke execute on function public.request_seller_verification() from public, anon;
grant execute on function public.request_seller_verification() to authenticated;
