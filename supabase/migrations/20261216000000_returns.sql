-- Returns: refund only once the seller has the item back.
--
-- When a buyer reports a problem (escrow "disputed", money still held), the
-- seller can now:
--   * agree and refund the buyer straight away (nothing to send back), or
--   * ask for the item back, giving a return address and instructions.
-- The buyer then records how they sent it back (courier, waybill, photo).
-- The seller confirms "I received the returned item" -> the buyer is refunded
-- automatically, or reports that it did not arrive / is not as sent -> an
-- admin decides. Admins can still pay the seller or refund the buyer at any
-- time, and see returns that are stuck.

alter table public.orders
  add column return_status text check (return_status is null or return_status in
    ('awaiting_shipment', 'shipped', 'received', 'problem')),
  add column return_address text check (return_address is null or char_length(return_address) <= 300),
  add column return_instructions text check (return_instructions is null or char_length(return_instructions) <= 500),
  add column return_requested_at timestamptz,
  add column return_shipped_at timestamptz,
  add column return_received_at timestamptz,
  add column return_courier text check (return_courier is null or return_courier in
    ('in_person', 'own_rider', 'yango', 'bolt', 'stc', 'vip', 'ghana_post', 'other')),
  add column return_tracking text check (return_tracking is null or char_length(return_tracking) <= 60),
  add column return_note text check (return_note is null or char_length(return_note) <= 500),
  add column return_photo text check (return_photo is null or char_length(return_photo) <= 200);

alter table public.order_events drop constraint if exists order_events_kind_check;
alter table public.order_events add constraint order_events_kind_check check (kind in (
  'paid', 'confirmed', 'packed', 'sent', 'update', 'delivered', 'received',
  'released', 'problem', 'refund_started', 'refunded', 'cancelled', 'code_wrong', 'code_locked',
  'refund_completed', 'refund_failed',
  'seller_refund', 'return_requested', 'return_sent', 'return_received', 'return_problem'
));

-- The seller can see a photo the buyer took of the returned parcel.
create policy "Sellers read return photos of their orders"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'parcel-photos'
    and exists (
      select 1 from public.orders o
      where o.return_photo = storage.objects.name and o.seller_id = (select public.my_seller_id())
    )
  );

-- ---------------------------------------------------------------------------
-- Seller: agree to refund now (only while the item is not on its way back).
-- ---------------------------------------------------------------------------
create or replace function public.seller_accept_refund(p_order_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'The note is too long (500 characters at most).' using errcode = '22023';
  end if;
  update public.orders
  set escrow_status = 'refund_pending', status = 'cancelled',
      resolution_note = coalesce(v_note, 'The seller agreed to refund you')
  where id = p_order_id and seller_id = (select public.my_seller_id())
    and escrow_status = 'disputed'
    and (return_status is null or return_status = 'awaiting_shipment');
  if not found then
    raise exception 'This order cannot be refunded by you now.' using errcode = '22023';
  end if;
  insert into public.order_events (order_id, kind, note) values (p_order_id, 'seller_refund', v_note);
end;
$$;

-- ---------------------------------------------------------------------------
-- Seller: ask for the item back before refunding.
-- ---------------------------------------------------------------------------
create or replace function public.seller_request_return(p_order_id uuid, p_address text, p_instructions text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_address text := btrim(coalesce(p_address, ''));
  v_instructions text := nullif(btrim(coalesce(p_instructions, '')), '');
begin
  if char_length(v_address) < 5 or char_length(v_address) > 300 then
    raise exception 'Enter the address or place where the buyer should send the item (5 to 300 characters).'
      using errcode = '22023';
  end if;
  if v_instructions is not null and char_length(v_instructions) > 500 then
    raise exception 'The instructions are too long (500 characters at most).' using errcode = '22023';
  end if;
  update public.orders
  set return_status = 'awaiting_shipment', return_address = v_address, return_instructions = v_instructions,
      return_requested_at = now()
  where id = p_order_id and seller_id = (select public.my_seller_id())
    and escrow_status = 'disputed' and return_status is null;
  if not found then
    raise exception 'A return cannot be requested for this order now.' using errcode = '22023';
  end if;
  insert into public.order_events (order_id, kind, note)
  values (p_order_id, 'return_requested', 'Send the item back to: ' || v_address);
end;
$$;

-- ---------------------------------------------------------------------------
-- Buyer: record how the item was sent back.
-- ---------------------------------------------------------------------------
create or replace function public.buyer_mark_return_sent(
  p_order_id uuid,
  p_courier text,
  p_tracking text,
  p_note text,
  p_photo_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_photo text := nullif(btrim(coalesce(p_photo_path, '')), '');
begin
  if p_courier is null or p_courier not in ('in_person', 'own_rider', 'yango', 'bolt', 'stc', 'vip', 'ghana_post', 'other') then
    raise exception 'Choose how you sent the item back.' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'The note is too long (500 characters at most).' using errcode = '22023';
  end if;
  if v_photo is not null and (
    split_part(v_photo, '/', 1) <> (select auth.uid())::text
    or not exists (select 1 from storage.objects o where o.bucket_id = 'parcel-photos' and o.name = v_photo)
  ) then
    raise exception 'The photo could not be found. Please upload it again.' using errcode = '22023';
  end if;

  update public.orders
  set return_status = 'shipped', return_shipped_at = now(), return_courier = p_courier,
      return_tracking = nullif(btrim(coalesce(p_tracking, '')), ''), return_note = v_note, return_photo = v_photo
  where id = p_order_id and customer_id = (select auth.uid())
    and escrow_status = 'disputed' and return_status = 'awaiting_shipment';
  if not found then
    raise exception 'This return cannot be updated now.' using errcode = '22023';
  end if;
  insert into public.order_events (order_id, kind, note) values (p_order_id, 'return_sent', v_note);
end;
$$;

-- ---------------------------------------------------------------------------
-- Seller: the returned item arrived (-> refund) or did not / is not right.
-- ---------------------------------------------------------------------------
create or replace function public.seller_confirm_return(p_order_id uuid, p_received boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not p_received and (v_note is null or char_length(v_note) < 10) then
    raise exception 'Explain what is wrong in at least 10 characters.' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'The note is too long (500 characters at most).' using errcode = '22023';
  end if;

  if p_received then
    update public.orders
    set return_status = 'received', return_received_at = now(),
        escrow_status = 'refund_pending', status = 'cancelled',
        resolution_note = 'The seller received the returned item'
    where id = p_order_id and seller_id = (select public.my_seller_id())
      and escrow_status = 'disputed' and return_status in ('awaiting_shipment', 'shipped');
  else
    update public.orders
    set return_status = 'problem'
    where id = p_order_id and seller_id = (select public.my_seller_id())
      and escrow_status = 'disputed' and return_status = 'shipped';
  end if;
  if not found then
    raise exception 'This return cannot be updated now.' using errcode = '22023';
  end if;
  insert into public.order_events (order_id, kind, note)
  values (p_order_id, case when p_received then 'return_received' else 'return_problem' end, v_note);
end;
$$;

revoke execute on function
  public.seller_accept_refund(uuid, text),
  public.seller_request_return(uuid, text, text),
  public.buyer_mark_return_sent(uuid, text, text, text, text),
  public.seller_confirm_return(uuid, boolean, text)
from public, anon;

grant execute on function
  public.seller_accept_refund(uuid, text),
  public.seller_request_return(uuid, text, text),
  public.buyer_mark_return_sent(uuid, text, text, text, text),
  public.seller_confirm_return(uuid, boolean, text)
to authenticated;
