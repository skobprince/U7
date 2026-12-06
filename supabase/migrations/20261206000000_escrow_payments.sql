-- In-app escrow payments with Paystack.
--
-- How money moves:
--   1. start_checkout() creates one payment for the whole cart and one order
--      per seller, all "unpaid". The app sends the customer to Paystack.
--   2. When Paystack confirms the payment, the server calls mark_payment_paid()
--      and every order becomes "held": U7 holds the money.
--   3. The seller confirms and delivers the order. The customer taps
--      "I received my order" (or 3 days pass after delivery without a problem
--      report) and the order is "released": the seller is paid out, minus the
--      Paystack fee.
--   4. If the customer reports a problem, the order is "disputed" until an
--      admin releases it or refunds the customer. If the seller cancels a paid
--      order, the customer is refunded.
--
-- Functions that move money (mark_payment_paid, claim_payout, claim_refund...)
-- can only be called by the server with the Supabase secret key (role
-- service_role), after the server has checked the payment with Paystack.
-- Customers, sellers and admins use the other functions, which check who is
-- calling.

-- Not used in this file, so it is safe to add inside one transaction.
alter type public.payment_method add value if not exists 'in_app';

create type public.escrow_status as enum (
  'unpaid',          -- waiting for the customer to pay
  'held',            -- paid; U7 holds the money
  'disputed',        -- customer reported a problem; an admin decides
  'released',        -- money is (being) paid out to the seller
  'refund_pending',  -- the customer will be refunded
  'refunding',       -- the refund request is being sent to Paystack
  'refunded',        -- the customer has been refunded
  'cancelled'        -- never paid
);

create type public.payout_status as enum (
  'not_due',              -- money is not released yet
  'pending',              -- released; payout not sent yet
  'waiting_for_account',  -- the seller has not added payout details
  'processing',           -- transfer sent to Paystack
  'paid',                 -- seller received the money
  'failed'                -- transfer failed; will be retried
);

-- ---------------------------------------------------------------------------
-- Payments: one per checkout (may cover several sellers' orders).
-- ---------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  customer_id uuid references auth.users (id) on delete set null,
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'GHS',
  status text not null default 'pending' check (status in ('pending', 'paid', 'abandoned')),
  paystack_fee numeric(10, 2),
  channel text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index payments_customer_idx on public.payments (customer_id);
create trigger payments_updated_at before update on public.payments
  for each row execute function public.set_updated_at();

alter table public.orders
  add column payment_id uuid references public.payments (id) on delete set null,
  add column escrow_status public.escrow_status not null default 'unpaid',
  add column fee_amount numeric(10, 2),
  add column payout_amount numeric(12, 2),
  add column payout_status public.payout_status not null default 'not_due',
  add column payout_reference text unique,
  add column payout_transfer_code text,
  add column payout_attempts integer not null default 0,
  add column payout_error text,
  add column paid_at timestamptz,
  add column delivered_at timestamptz,
  add column received_at timestamptz,
  add column released_at timestamptz,
  add column refunded_at timestamptz,
  add column refund_reference text,
  add column refund_error text,
  add column disputed_at timestamptz,
  add column dispute_reason text check (dispute_reason is null or char_length(dispute_reason) <= 1000),
  add column resolution_note text check (resolution_note is null or char_length(resolution_note) <= 500);

create index orders_payment_idx on public.orders (payment_id);
create index orders_escrow_idx on public.orders (escrow_status);

-- ---------------------------------------------------------------------------
-- Where each seller is paid (Paystack transfer recipient).
-- Written only by the server after Paystack accepts the details.
-- ---------------------------------------------------------------------------
create table public.seller_payout_accounts (
  seller_id uuid primary key references public.sellers (id) on delete cascade,
  provider_code text not null,
  provider_name text not null,
  account_number text not null,
  account_name text not null,
  recipient_code text not null,
  updated_at timestamptz not null default now()
);

alter table public.payments enable row level security;
alter table public.seller_payout_accounts enable row level security;

revoke all on public.payments, public.seller_payout_accounts from public, anon, authenticated;
grant select on public.payments to authenticated;
grant select on public.seller_payout_accounts to authenticated;
grant all on public.payments, public.seller_payout_accounts to service_role;

create policy "Customers and admins read payments" on public.payments
  for select to authenticated
  using (customer_id = (select auth.uid()) or (select public.is_admin()));

create policy "Sellers and admins read payout accounts" on public.seller_payout_accounts
  for select to authenticated
  using (seller_id = (select public.my_seller_id()) or (select public.is_admin()));

-- Sellers no longer see unpaid orders (so nobody ships before payment), and
-- order changes now go through the functions below.
drop policy "Customers and sellers read their orders" on public.orders;
create policy "Customers and sellers read their orders" on public.orders
  for select to authenticated
  using (
    customer_id = (select auth.uid())
    or (
      seller_id = (select public.my_seller_id())
      and (escrow_status <> 'unpaid' or payment_method::text <> 'in_app')
    )
    or (select public.is_admin())
  );

drop policy "Sellers update their orders" on public.orders;
revoke update on public.orders from authenticated;
grant all on public.orders, public.order_items to service_role;

-- The old checkout (pay the seller directly) is switched off.
revoke execute on function public.place_order(text, text, text, public.delivery_preference,
  public.payment_method, text, jsonb) from anon, authenticated;

-- ---------------------------------------------------------------------------
-- start_checkout: signed-in customers only. Same checks as place_order, but
-- every item must have a known delivery fee, and the orders wait for payment.
-- ---------------------------------------------------------------------------
create or replace function public.start_checkout(
  p_customer_name text,
  p_customer_phone text,
  p_delivery_location text,
  p_delivery_preference public.delivery_preference,
  p_notes text,
  p_items jsonb
)
returns table (payment_id uuid, payment_reference text, amount numeric)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := btrim(coalesce(p_customer_name, ''));
  v_phone text := regexp_replace(coalesce(p_customer_phone, ''), '[\s-]', '', 'g');
  v_location text := btrim(coalesce(p_delivery_location, ''));
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_seller record;
  v_payment_id uuid;
  v_payment_ref text;
  v_order_id uuid;
  v_reference text;
  v_subtotal numeric;
  v_fee numeric;
  v_unknown_fee boolean;
  v_total numeric := 0;
begin
  if v_uid is null then
    raise exception 'Please sign in to pay for your order.' using errcode = '22023';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'Please enter your full name.' using errcode = '22023';
  end if;
  if v_phone !~ '^(\+?233|0)[2-5][0-9]{8}$' then
    raise exception 'Please enter a valid Ghana phone number.' using errcode = '22023';
  end if;
  if char_length(v_location) < 3 or char_length(v_location) > 200 then
    raise exception 'Please enter your delivery or pickup location.' using errcode = '22023';
  end if;
  if v_notes is not null and char_length(v_notes) > 500 then
    raise exception 'Notes must be 500 characters or fewer.' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    raise exception 'Your cart is empty.' using errcode = '22023';
  end if;

  create temp table if not exists _u7_checkout_lines (
    product_id uuid primary key,
    quantity integer not null
  ) on commit drop;
  truncate _u7_checkout_lines;

  insert into _u7_checkout_lines (product_id, quantity)
  select (item ->> 'product_id')::uuid, sum((item ->> 'quantity')::integer)
  from jsonb_array_elements(p_items) as item
  group by 1;

  if exists (select 1 from _u7_checkout_lines where quantity < 1 or quantity > 20) then
    raise exception 'Quantities must be between 1 and 20.' using errcode = '22023';
  end if;
  if exists (
    select 1 from _u7_checkout_lines l
    left join public.products p on p.id = l.product_id
    where p.id is null or p.is_hidden or p.stock_status = 'out_of_stock'
  ) then
    raise exception 'One or more items are no longer available. Please check your cart.'
      using errcode = '22023';
  end if;
  if p_delivery_preference = 'delivery' and exists (
    select 1 from _u7_checkout_lines l join public.products p on p.id = l.product_id
    where not p.offers_delivery
  ) then
    raise exception 'Some items are pickup only. Choose pickup or remove them.' using errcode = '22023';
  end if;
  if p_delivery_preference = 'pickup' and exists (
    select 1 from _u7_checkout_lines l join public.products p on p.id = l.product_id
    where not p.offers_pickup
  ) then
    raise exception 'Some items are delivery only. Choose delivery or remove them.' using errcode = '22023';
  end if;
  if exists (
    select 1 from _u7_checkout_lines l
    join public.products p on p.id = l.product_id
    where p.seller_id = (select public.my_seller_id())
  ) then
    raise exception 'You cannot buy from your own shop.' using errcode = '22023';
  end if;

  -- Payment reference such as U7P-4K7QZ2MXA8.
  loop
    select 'U7P-' || string_agg(
             substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
      into v_payment_ref
    from generate_series(1, 10);
    exit when not exists (select 1 from public.payments p where p.reference = v_payment_ref);
  end loop;

  insert into public.payments (reference, customer_id, amount)
  values (v_payment_ref, v_uid, 1) -- real amount set below
  returning id into v_payment_id;

  for v_seller in
    select s.id
    from public.sellers s
    where s.id in (
      select p.seller_id from _u7_checkout_lines l join public.products p on p.id = l.product_id
    )
    order by s.business_name
  loop
    select sum(p.price * l.quantity), max(p.delivery_fee), bool_or(p.delivery_fee is null)
      into v_subtotal, v_fee, v_unknown_fee
    from _u7_checkout_lines l join public.products p on p.id = l.product_id
    where p.seller_id = v_seller.id;

    if p_delivery_preference = 'pickup' then
      v_fee := 0;
    elsif v_unknown_fee then
      raise exception 'A seller has not set a delivery fee for some items. Choose pickup, or ask the seller to add a fee.'
        using errcode = '22023';
    end if;

    loop
      select 'U7-' || string_agg(
               substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
        into v_reference
      from generate_series(1, 6);
      exit when not exists (select 1 from public.orders o where o.reference = v_reference);
    end loop;

    insert into public.orders (
      reference, customer_id, seller_id, customer_name, customer_phone,
      delivery_location, delivery_preference, payment_method, notes,
      subtotal, delivery_fee, total, payment_id, escrow_status
    ) values (
      v_reference, v_uid, v_seller.id, v_name, v_phone,
      v_location, p_delivery_preference, 'in_app'::text::public.payment_method, v_notes,
      v_subtotal, v_fee, v_subtotal + v_fee, v_payment_id, 'unpaid'
    )
    returning id into v_order_id;

    insert into public.order_items (order_id, product_id, product_name, unit_price, quantity, line_total)
    select v_order_id, p.id, p.name, p.price, l.quantity, p.price * l.quantity
    from _u7_checkout_lines l join public.products p on p.id = l.product_id
    where p.seller_id = v_seller.id;

    v_total := v_total + v_subtotal + v_fee;
  end loop;

  update public.payments set amount = v_total where id = v_payment_id;

  payment_id := v_payment_id;
  payment_reference := v_payment_ref;
  amount := v_total;
  return next;
end;
$$;

-- ---------------------------------------------------------------------------
-- Customer actions
-- ---------------------------------------------------------------------------
create or replace function public.customer_confirm_received(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.orders
  set escrow_status = 'released',
      received_at = now(),
      released_at = now(),
      status = 'completed',
      payout_status = 'pending'
  where id = p_order_id
    and customer_id = (select auth.uid())
    and escrow_status = 'held';
  if not found then
    raise exception 'This order cannot be confirmed.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.customer_report_problem(p_order_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if char_length(v_reason) < 10 or char_length(v_reason) > 1000 then
    raise exception 'Please describe the problem in 10 to 1000 characters.' using errcode = '22023';
  end if;
  update public.orders
  set escrow_status = 'disputed', disputed_at = now(), dispute_reason = v_reason
  where id = p_order_id
    and customer_id = (select auth.uid())
    and escrow_status = 'held';
  if not found then
    raise exception 'A problem can no longer be reported for this order.' using errcode = '22023';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Seller actions
-- ---------------------------------------------------------------------------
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
  elsif p_action = 'deliver' then
    update public.orders set status = 'confirmed', delivered_at = now()
    where id = p_order_id and seller_id = v_seller
      and escrow_status = 'held' and status in ('new', 'confirmed') and delivered_at is null;
  elsif p_action = 'cancel' then
    update public.orders set status = 'cancelled', escrow_status = 'refund_pending',
      resolution_note = 'Cancelled by the seller'
    where id = p_order_id and seller_id = v_seller
      and escrow_status = 'held' and delivered_at is null;
  else
    raise exception 'Unknown action.' using errcode = '22023';
  end if;

  if not found then
    raise exception 'This order cannot be changed now.' using errcode = '22023';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin: release a held or disputed order to the seller, or refund it.
-- ---------------------------------------------------------------------------
create or replace function public.admin_resolve_order(p_order_id uuid, p_release boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Only U7 admins can resolve orders.' using errcode = '42501';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'The note is too long.' using errcode = '22023';
  end if;

  if p_release then
    update public.orders
    set escrow_status = 'released', released_at = now(), status = 'completed',
        payout_status = 'pending', resolution_note = coalesce(v_note, 'Released by U7')
    where id = p_order_id and escrow_status in ('held', 'disputed');
  else
    update public.orders
    set escrow_status = 'refund_pending', status = 'cancelled',
        resolution_note = coalesce(v_note, 'Refunded by U7')
    where id = p_order_id and escrow_status in ('held', 'disputed');
  end if;

  if not found then
    raise exception 'This order is not waiting for a decision.' using errcode = '22023';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Server-only functions (service_role). The server calls these after checking
-- with Paystack.
-- ---------------------------------------------------------------------------

-- Marks a payment paid and holds the money for every order in it.
-- p_amount and p_fee are in pesewas, exactly as Paystack reports them.
create or replace function public.mark_payment_paid(
  p_reference text,
  p_amount bigint,
  p_fee bigint,
  p_channel text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
  v_fee numeric := round(coalesce(p_fee, 0) / 100.0, 2);
  v_left numeric;
  v_order record;
  v_count integer;
  v_i integer := 0;
  v_share numeric;
begin
  select * into v_payment from public.payments where reference = p_reference for update;
  if not found then
    raise exception 'Unknown payment %', p_reference;
  end if;
  if v_payment.status = 'paid' then
    return false; -- already done (Paystack can notify more than once)
  end if;
  if p_amount <> round(v_payment.amount * 100) then
    raise exception 'Amount mismatch for %: expected %, got %', p_reference, round(v_payment.amount * 100), p_amount;
  end if;

  update public.payments
  set status = 'paid', paid_at = now(), paystack_fee = v_fee, channel = left(p_channel, 40)
  where id = v_payment.id;

  -- Share the Paystack fee between the orders by value. The last order takes
  -- any rounding difference so the shares add up exactly.
  select count(*) into v_count from public.orders where payment_id = v_payment.id;
  v_left := v_fee;
  for v_order in
    select id, total from public.orders where payment_id = v_payment.id order by created_at, id
  loop
    v_i := v_i + 1;
    v_share := case when v_i = v_count then v_left
                    else round(v_fee * v_order.total / v_payment.amount, 2) end;
    v_left := v_left - v_share;
    update public.orders
    set escrow_status = 'held', paid_at = now(),
        -- Orders cancelled before the late payment arrived are refunded.
        status = case when status = 'cancelled' then 'cancelled'::public.order_status else 'new' end,
        fee_amount = v_share,
        payout_amount = total - v_share
    where id = v_order.id;
  end loop;

  update public.orders set escrow_status = 'refund_pending',
    resolution_note = 'Paid after the order was cancelled'
  where payment_id = v_payment.id and status = 'cancelled';

  return true;
end;
$$;

-- Releases orders whose delivery was marked more than 3 days ago without a
-- problem report. Cancels orders that were never paid after 2 hours.
create or replace function public.run_escrow_maintenance()
returns table (released integer, cancelled integer)
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.orders
  set escrow_status = 'released', released_at = now(), status = 'completed', payout_status = 'pending',
      resolution_note = 'Released automatically 3 days after delivery'
  where escrow_status = 'held' and delivered_at < now() - interval '3 days';
  get diagnostics released = row_count;

  update public.orders
  set escrow_status = 'cancelled', status = 'cancelled'
  where escrow_status = 'unpaid' and created_at < now() - interval '2 hours';
  get diagnostics cancelled = row_count;

  update public.payments
  set status = 'abandoned'
  where status = 'pending' and created_at < now() - interval '2 hours';

  return next;
end;
$$;

-- Picks a released order for payout. Returns nothing if it is not due or the
-- seller has no payout account yet (then marks it waiting_for_account).
create or replace function public.claim_payout(p_order_id uuid)
returns table (order_reference text, transfer_reference text, recipient_code text, amount numeric)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_recipient text;
begin
  select * into v_order from public.orders
  where id = p_order_id
    and escrow_status = 'released'
    and payout_status in ('pending', 'waiting_for_account', 'failed')
  for update;
  if not found then
    return;
  end if;

  select a.recipient_code into v_recipient
  from public.seller_payout_accounts a where a.seller_id = v_order.seller_id;
  if v_recipient is null then
    update public.orders set payout_status = 'waiting_for_account' where id = v_order.id;
    return;
  end if;

  update public.orders
  set payout_status = 'processing',
      payout_attempts = payout_attempts + 1,
      -- Paystack needs 16-50 lowercase letters, digits, - or _: u7-payout-u7-7kq4mz-1
      payout_reference = 'u7-payout-' || lower(reference) || '-' || (payout_attempts + 1),
      payout_error = null
  where id = v_order.id
  returning reference, payout_reference into order_reference, transfer_reference;

  recipient_code := v_recipient;
  amount := v_order.payout_amount;
  return next;
end;
$$;

create or replace function public.record_payout_result(
  p_transfer_reference text,
  p_status text,
  p_transfer_code text default null,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.orders
  set payout_status = case p_status
        when 'paid' then 'paid'::public.payout_status
        when 'processing' then 'processing'::public.payout_status
        else 'failed'::public.payout_status end,
      payout_transfer_code = coalesce(p_transfer_code, payout_transfer_code),
      payout_error = left(p_error, 500)
  where payout_reference = p_transfer_reference
    and payout_status <> 'paid';
end;
$$;

-- Picks an order that needs a refund.
create or replace function public.claim_refund(p_order_id uuid)
returns table (payment_reference text, amount numeric)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  update public.orders o
  set escrow_status = 'refunding', refund_error = null
  from public.payments p
  where o.id = p_order_id and o.escrow_status = 'refund_pending'
    and p.id = o.payment_id and p.status = 'paid'
  returning p.reference, o.total;
end;
$$;

create or replace function public.record_refund_result(p_order_id uuid, p_ok boolean, p_refund_reference text, p_error text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_ok then
    update public.orders
    set escrow_status = 'refunded', refunded_at = now(), refund_reference = left(p_refund_reference, 100),
        payout_status = 'not_due'
    where id = p_order_id and escrow_status = 'refunding';
  else
    update public.orders
    set escrow_status = 'refund_pending', refund_error = left(p_error, 500)
    where id = p_order_id and escrow_status = 'refunding';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Function permissions
-- ---------------------------------------------------------------------------
revoke execute on function
  public.start_checkout(text, text, text, public.delivery_preference, text, jsonb),
  public.customer_confirm_received(uuid),
  public.customer_report_problem(uuid, text),
  public.seller_update_order(uuid, text),
  public.admin_resolve_order(uuid, boolean, text),
  public.mark_payment_paid(text, bigint, bigint, text),
  public.run_escrow_maintenance(),
  public.claim_payout(uuid),
  public.record_payout_result(text, text, text, text),
  public.claim_refund(uuid),
  public.record_refund_result(uuid, boolean, text, text)
from public, anon, authenticated;

grant execute on function
  public.start_checkout(text, text, text, public.delivery_preference, text, jsonb),
  public.customer_confirm_received(uuid),
  public.customer_report_problem(uuid, text),
  public.seller_update_order(uuid, text),
  public.admin_resolve_order(uuid, boolean, text)
to authenticated;

grant execute on function
  public.mark_payment_paid(text, bigint, bigint, text),
  public.run_escrow_maintenance(),
  public.claim_payout(uuid),
  public.record_payout_result(text, text, text, text),
  public.claim_refund(uuid),
  public.record_refund_result(uuid, boolean, text, text)
to service_role;
