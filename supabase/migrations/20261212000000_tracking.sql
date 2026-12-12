-- Parcel tracking and delivery codes.
--
-- * Every important change to an order is written to order_events by a
--   trigger, so the buyer sees a timeline: paid, confirmed, packed, sent,
--   updates from the seller, delivered, received, problems and refunds.
-- * When the seller sends the parcel they record how it travels: their own
--   rider, Yango, Bolt, STC, VIP, Ghana Post or other, with the rider's phone
--   or the waybill number, where to collect it, the expected date and an
--   optional photo of the parcel or waybill (private bucket).
-- * Each paid order gets a 4-digit DELIVERY CODE that only the buyer can see.
--   The buyer gives it to the rider (or seller, for pickup) when they have
--   the parcel, and the seller must enter it to mark the order delivered.
--   After 5 wrong codes, marking delivered is locked; the buyer can still
--   confirm receipt or report a problem, and admins can resolve the order.

-- ---------------------------------------------------------------------------
-- Courier details on orders
-- ---------------------------------------------------------------------------
alter table public.orders
  add column packed_at timestamptz,
  add column sent_at timestamptz,
  add column courier text check (courier is null or courier in
    ('own_rider', 'yango', 'bolt', 'stc', 'vip', 'ghana_post', 'other', 'pickup')),
  add column courier_name text check (courier_name is null or char_length(courier_name) <= 80),
  add column courier_phone text check (courier_phone is null or courier_phone ~ '^(\+?233|0)[2-5][0-9]{8}$'),
  add column tracking_number text check (tracking_number is null or char_length(tracking_number) <= 60),
  add column pickup_point text check (pickup_point is null or char_length(pickup_point) <= 200),
  add column expected_delivery date,
  add column parcel_photo text check (parcel_photo is null or char_length(parcel_photo) <= 200);

-- ---------------------------------------------------------------------------
-- Timeline
-- ---------------------------------------------------------------------------
create table public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  kind text not null check (kind in (
    'paid', 'confirmed', 'packed', 'sent', 'update', 'delivered', 'received',
    'released', 'problem', 'refund_started', 'refunded', 'cancelled', 'code_wrong', 'code_locked'
  )),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now()
);

create index order_events_order_idx on public.order_events (order_id, created_at);

alter table public.order_events enable row level security;
revoke all on public.order_events from public, anon, authenticated;
grant select on public.order_events to authenticated;
grant all on public.order_events to service_role;

-- Whoever can see the order (buyer, its seller, admins) can see its timeline.
create policy "Read events of visible orders" on public.order_events
  for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

-- ---------------------------------------------------------------------------
-- Delivery codes: readable only through get_delivery_code() by the buyer.
-- ---------------------------------------------------------------------------
create table public.order_delivery_codes (
  order_id uuid primary key references public.orders (id) on delete cascade,
  code text not null check (code ~ '^[0-9]{4}$'),
  wrong_attempts integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.order_delivery_codes enable row level security;
revoke all on public.order_delivery_codes from public, anon, authenticated;
grant all on public.order_delivery_codes to service_role;

create or replace function public.new_delivery_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select lpad(floor(random() * 10000)::int::text, 4, '0');
$$;

-- Codes for orders that are already paid and not yet delivered.
insert into public.order_delivery_codes (order_id, code)
select id, public.new_delivery_code() from public.orders
where escrow_status in ('held', 'disputed') and delivered_at is null
on conflict (order_id) do nothing;

-- ---------------------------------------------------------------------------
-- Trigger: write timeline events and create the delivery code on payment.
-- ---------------------------------------------------------------------------
create or replace function public.log_order_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.escrow_status = 'unpaid' and new.escrow_status = 'held' then
    insert into public.order_events (order_id, kind) values (new.id, 'paid');
    insert into public.order_delivery_codes (order_id, code)
    values (new.id, public.new_delivery_code())
    on conflict (order_id) do nothing;
  end if;
  if old.status = 'new' and new.status = 'confirmed' then
    insert into public.order_events (order_id, kind) values (new.id, 'confirmed');
  end if;
  if old.packed_at is null and new.packed_at is not null then
    insert into public.order_events (order_id, kind) values (new.id, 'packed');
  end if;
  if old.sent_at is null and new.sent_at is not null then
    insert into public.order_events (order_id, kind) values (new.id, 'sent');
  end if;
  if old.delivered_at is null and new.delivered_at is not null then
    insert into public.order_events (order_id, kind) values (new.id, 'delivered');
  end if;
  if old.received_at is null and new.received_at is not null then
    insert into public.order_events (order_id, kind) values (new.id, 'received');
  end if;
  if old.escrow_status <> 'released' and new.escrow_status = 'released' and new.received_at is null then
    insert into public.order_events (order_id, kind, note) values (new.id, 'released', new.resolution_note);
  end if;
  if old.escrow_status <> 'disputed' and new.escrow_status = 'disputed' then
    insert into public.order_events (order_id, kind, note) values (new.id, 'problem', left(new.dispute_reason, 500));
  end if;
  if old.escrow_status not in ('refund_pending', 'refunding') and new.escrow_status = 'refund_pending' then
    insert into public.order_events (order_id, kind, note) values (new.id, 'refund_started', new.resolution_note);
  end if;
  if old.escrow_status <> 'refunded' and new.escrow_status = 'refunded' then
    insert into public.order_events (order_id, kind) values (new.id, 'refunded');
  end if;
  if old.status <> 'cancelled' and new.status = 'cancelled' and new.escrow_status = 'cancelled' then
    insert into public.order_events (order_id, kind, note) values (new.id, 'cancelled', 'Not paid in time');
  end if;
  return new;
end;
$$;

revoke execute on function public.log_order_changes() from public, anon, authenticated;

create trigger orders_log_changes
  after update on public.orders
  for each row execute function public.log_order_changes();

-- ---------------------------------------------------------------------------
-- Private bucket for photos of packed parcels and waybills.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('parcel-photos', 'parcel-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Sellers upload parcel photos to their own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'parcel-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Seller, buyer and admins read parcel photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'parcel-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select public.is_admin())
      or exists (
        select 1 from public.orders o
        where o.parcel_photo = storage.objects.name and o.customer_id = (select auth.uid())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- Seller actions
-- ---------------------------------------------------------------------------

-- Confirm, pack or cancel. ("deliver" now needs the buyer's code: see
-- seller_mark_delivered.) Cancelling is only possible before sending.
create or replace function public.seller_update_order(p_order_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seller uuid := (select public.my_seller_id());
begin
  if v_seller is null then
    raise exception 'Only sellers can update orders.' using errcode = '42501';
  end if;

  if p_action = 'confirm' then
    update public.orders set status = 'confirmed'
    where id = p_order_id and seller_id = v_seller
      and escrow_status = 'held' and status = 'new';
  elsif p_action = 'pack' then
    update public.orders set status = 'confirmed', packed_at = now()
    where id = p_order_id and seller_id = v_seller
      and escrow_status = 'held' and packed_at is null and sent_at is null and delivered_at is null;
  elsif p_action = 'cancel' then
    update public.orders set status = 'cancelled', escrow_status = 'refund_pending',
      resolution_note = 'Cancelled by the seller'
    where id = p_order_id and seller_id = v_seller
      and escrow_status = 'held' and sent_at is null and delivered_at is null;
  elsif p_action = 'deliver' then
    raise exception 'Ask the buyer for their delivery code to mark this order delivered.' using errcode = '22023';
  else
    raise exception 'Unknown action.' using errcode = '22023';
  end if;

  if not found then
    raise exception 'This order cannot be changed now.' using errcode = '22023';
  end if;
end;
$$;

-- Records how the parcel is travelling (or that it is ready for pickup).
-- Can be called again to correct the details; that adds an "update" event.
create or replace function public.seller_mark_sent(
  p_order_id uuid,
  p_courier text,
  p_courier_name text,
  p_courier_phone text,
  p_tracking_number text,
  p_pickup_point text,
  p_expected_delivery date,
  p_note text,
  p_photo_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seller uuid := (select public.my_seller_id());
  v_order public.orders;
  v_phone text := nullif(regexp_replace(coalesce(p_courier_phone, ''), '[\s-]', '', 'g'), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_photo text := nullif(btrim(coalesce(p_photo_path, '')), '');
begin
  select * into v_order from public.orders
  where id = p_order_id and seller_id = v_seller and escrow_status = 'held' and delivered_at is null
  for update;
  if not found then
    raise exception 'This order cannot be sent now.' using errcode = '22023';
  end if;

  if p_courier is null or p_courier not in ('own_rider', 'yango', 'bolt', 'stc', 'vip', 'ghana_post', 'other', 'pickup') then
    raise exception 'Choose how the parcel is travelling.' using errcode = '22023';
  end if;
  if (p_courier = 'pickup') <> (v_order.delivery_preference = 'pickup') then
    raise exception 'That option does not match the buyer''s delivery choice.' using errcode = '22023';
  end if;
  if v_phone is not null and v_phone !~ '^(\+?233|0)[2-5][0-9]{8}$' then
    raise exception 'Enter a valid Ghana phone number for the rider or contact.' using errcode = '22023';
  end if;
  if p_expected_delivery is not null
     and (p_expected_delivery < current_date - 1 or p_expected_delivery > current_date + 60) then
    raise exception 'Choose an expected date within the next 60 days.' using errcode = '22023';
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
  set status = 'confirmed',
      sent_at = coalesce(sent_at, now()),
      courier = p_courier,
      courier_name = nullif(btrim(coalesce(p_courier_name, '')), ''),
      courier_phone = v_phone,
      tracking_number = nullif(btrim(coalesce(p_tracking_number, '')), ''),
      pickup_point = nullif(btrim(coalesce(p_pickup_point, '')), ''),
      expected_delivery = p_expected_delivery,
      parcel_photo = coalesce(v_photo, parcel_photo)
  where id = v_order.id;

  if v_order.sent_at is not null then
    insert into public.order_events (order_id, kind, note)
    values (v_order.id, 'update', coalesce(v_note, 'Delivery details updated'));
  elsif v_note is not null then
    insert into public.order_events (order_id, kind, note) values (v_order.id, 'update', v_note);
  end if;
end;
$$;

-- A short update for the buyer, e.g. "The bus left Accra at 2 pm".
create or replace function public.seller_add_tracking_note(p_order_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := btrim(coalesce(p_note, ''));
begin
  if char_length(v_note) < 3 or char_length(v_note) > 500 then
    raise exception 'Write an update of 3 to 500 characters.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.orders
    where id = p_order_id and seller_id = (select public.my_seller_id())
      and escrow_status in ('held', 'disputed')
  ) then
    raise exception 'This order cannot be updated now.' using errcode = '22023';
  end if;
  insert into public.order_events (order_id, kind, note) values (p_order_id, 'update', v_note);
end;
$$;

-- Marks the order delivered if the code matches. Returns 'ok', 'wrong'
-- (with attempts left in the timeline) or 'locked'. Does not raise on a wrong
-- code, so the failed attempt is counted.
create or replace function public.seller_mark_delivered(p_order_id uuid, p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code public.order_delivery_codes;
begin
  if not exists (
    select 1 from public.orders
    where id = p_order_id and seller_id = (select public.my_seller_id())
      and escrow_status = 'held' and delivered_at is null
  ) then
    raise exception 'This order cannot be marked delivered now.' using errcode = '22023';
  end if;

  select * into v_code from public.order_delivery_codes where order_id = p_order_id for update;
  if not found then
    raise exception 'This order has no delivery code. Ask the buyer to confirm receipt in U7.' using errcode = '22023';
  end if;
  if v_code.wrong_attempts >= 5 then
    return 'locked';
  end if;

  if btrim(coalesce(p_code, '')) <> v_code.code then
    update public.order_delivery_codes set wrong_attempts = wrong_attempts + 1 where order_id = p_order_id;
    if v_code.wrong_attempts + 1 >= 5 then
      insert into public.order_events (order_id, kind, note)
      values (p_order_id, 'code_locked', 'Too many wrong delivery codes. The buyer must confirm receipt in U7.');
      return 'locked';
    end if;
    insert into public.order_events (order_id, kind, note)
    values (p_order_id, 'code_wrong', format('Wrong delivery code entered (%s of 5)', v_code.wrong_attempts + 1));
    return 'wrong';
  end if;

  update public.orders
  set status = 'confirmed', delivered_at = now(), sent_at = coalesce(sent_at, now())
  where id = p_order_id;
  return 'ok';
end;
$$;

-- ---------------------------------------------------------------------------
-- Buyer: see the delivery code (only while the order is on its way).
-- ---------------------------------------------------------------------------
create or replace function public.get_delivery_code(p_order_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select c.code
  from public.order_delivery_codes c
  join public.orders o on o.id = c.order_id
  where c.order_id = p_order_id
    and o.customer_id = (select auth.uid())
    and o.escrow_status in ('held', 'disputed')
    and o.delivered_at is null;
$$;

revoke execute on function
  public.new_delivery_code(),
  public.seller_mark_sent(uuid, text, text, text, text, text, date, text, text),
  public.seller_add_tracking_note(uuid, text),
  public.seller_mark_delivered(uuid, text),
  public.get_delivery_code(uuid)
from public, anon;

revoke execute on function public.new_delivery_code() from authenticated;

grant execute on function
  public.seller_mark_sent(uuid, text, text, text, text, text, date, text, text),
  public.seller_add_tracking_note(uuid, text),
  public.seller_mark_delivered(uuid, text),
  public.get_delivery_code(uuid)
to authenticated;
