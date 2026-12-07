-- Product options: sellers list the sizes and colours they sell, and the
-- customer picks one of each (no typing) before adding to the cart.
-- The choice is saved on each order item, and checkout rejects a missing or
-- unknown option.

-- An option list: at most 30 entries, each 1-30 characters, no blanks.
create or replace function public.is_valid_option_list(p_values text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(cardinality(p_values), 0) <= 30
    and not exists (
      select 1 from unnest(coalesce(p_values, '{}')) as v
      where v is null or char_length(btrim(v)) = 0 or char_length(v) > 30 or v <> btrim(v)
    );
$$;

alter table public.products
  add column sizes text[] not null default '{}' check (public.is_valid_option_list(sizes)),
  add column colours text[] not null default '{}' check (public.is_valid_option_list(colours));

alter table public.order_items
  add column size text check (size is null or char_length(size) <= 30),
  add column colour text check (colour is null or char_length(colour) <= 30);

grant insert (sizes, colours), update (sizes, colours) on public.products to authenticated;

-- Sample listings that come in sizes or colours (no change if they are gone).
update public.products set sizes = array['8', '10', '12', '14', '16', '18'],
  description = 'Knee-length wrap dress in 100% cotton ankara print. Choose your size below.'
where id = 'b0000000-0000-4000-8000-000000000003';
update public.products set sizes = array['S', 'M', 'L', 'XL', 'XXL'], colours = array['Blue print', 'Red print', 'Green print']
where id = 'b0000000-0000-4000-8000-000000000004';
update public.products set sizes = array['39', '40', '41', '42', '43', '44', '45', '46']
where id = 'b0000000-0000-4000-8000-000000000005';
update public.products set colours = array['Black', 'Cream']
where id = 'b0000000-0000-4000-8000-000000000006';
update public.products set colours = array['Black', 'Blue']
where id = 'b0000000-0000-4000-8000-000000000011';
update public.products set colours = array['Black', 'Navy blue', 'Grey']
where id = 'b0000000-0000-4000-8000-000000000019';

-- ---------------------------------------------------------------------------
-- start_checkout: same as before, but each cart line can carry a size and a
-- colour: [{"product_id": "...", "quantity": 1, "size": "M", "colour": "Red"}]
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
  v_bad record;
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

  create temp table if not exists _u7_checkout_items (
    product_id uuid not null,
    size text,
    colour text,
    quantity integer not null
  ) on commit drop;
  truncate _u7_checkout_items;

  -- The same product in the same size and colour is one line.
  insert into _u7_checkout_items (product_id, size, colour, quantity)
  select (item ->> 'product_id')::uuid,
         nullif(btrim(coalesce(item ->> 'size', '')), ''),
         nullif(btrim(coalesce(item ->> 'colour', '')), ''),
         sum((item ->> 'quantity')::integer)
  from jsonb_array_elements(p_items) as item
  group by 1, 2, 3;

  if exists (select 1 from _u7_checkout_items where quantity < 1 or quantity > 20) then
    raise exception 'Quantities must be between 1 and 20.' using errcode = '22023';
  end if;
  if exists (
    select 1 from _u7_checkout_items l
    left join public.products p on p.id = l.product_id
    where p.id is null or p.is_hidden or p.stock_status = 'out_of_stock'
  ) then
    raise exception 'One or more items are no longer available. Please check your cart.'
      using errcode = '22023';
  end if;

  -- Sizes and colours must be one the seller offers (and given when offered).
  select p.name,
         case when cardinality(p.sizes) > 0 and (l.size is null or not l.size = any (p.sizes)) then 'size'
              when cardinality(p.sizes) = 0 and l.size is not null then 'size'
              else 'colour' end as what
    into v_bad
  from _u7_checkout_items l join public.products p on p.id = l.product_id
  where (cardinality(p.sizes) > 0 and (l.size is null or not l.size = any (p.sizes)))
     or (cardinality(p.sizes) = 0 and l.size is not null)
     or (cardinality(p.colours) > 0 and (l.colour is null or not l.colour = any (p.colours)))
     or (cardinality(p.colours) = 0 and l.colour is not null)
  limit 1;
  if found then
    raise exception 'Please choose an available % for "%". The seller may have changed the options.', v_bad.what, v_bad.name
      using errcode = '22023';
  end if;

  if p_delivery_preference = 'delivery' and exists (
    select 1 from _u7_checkout_items l join public.products p on p.id = l.product_id
    where not p.offers_delivery
  ) then
    raise exception 'Some items are pickup only. Choose pickup or remove them.' using errcode = '22023';
  end if;
  if p_delivery_preference = 'pickup' and exists (
    select 1 from _u7_checkout_items l join public.products p on p.id = l.product_id
    where not p.offers_pickup
  ) then
    raise exception 'Some items are delivery only. Choose delivery or remove them.' using errcode = '22023';
  end if;
  if exists (
    select 1 from _u7_checkout_items l
    join public.products p on p.id = l.product_id
    where p.seller_id = (select public.my_seller_id())
  ) then
    raise exception 'You cannot buy from your own shop.' using errcode = '22023';
  end if;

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
      select p.seller_id from _u7_checkout_items l join public.products p on p.id = l.product_id
    )
    order by s.business_name
  loop
    select sum(p.price * l.quantity), max(p.delivery_fee), bool_or(p.delivery_fee is null)
      into v_subtotal, v_fee, v_unknown_fee
    from _u7_checkout_items l join public.products p on p.id = l.product_id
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

    insert into public.order_items (order_id, product_id, product_name, unit_price, quantity, line_total, size, colour)
    select v_order_id, p.id, p.name, p.price, l.quantity, p.price * l.quantity, l.size, l.colour
    from _u7_checkout_items l join public.products p on p.id = l.product_id
    where p.seller_id = v_seller.id
    order by p.name, l.size, l.colour;

    v_total := v_total + v_subtotal + v_fee;
  end loop;

  update public.payments set amount = v_total where id = v_payment_id;

  payment_id := v_payment_id;
  payment_reference := v_payment_ref;
  amount := v_total;
  return next;
end;
$$;

revoke execute on function public.start_checkout(text, text, text, public.delivery_preference, text, jsonb)
  from public, anon;
grant execute on function public.start_checkout(text, text, text, public.delivery_preference, text, jsonb)
  to authenticated;
