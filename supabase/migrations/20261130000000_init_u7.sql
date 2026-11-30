-- U7 marketplace: initial schema
--
-- Security model (summary)
--  * Everyone (including signed-out visitors) can read categories, seller
--    profiles and visible products.
--  * Sellers can create and edit only their own seller profile and products.
--    They can NOT change their verification status, the "featured" flag or the
--    "hidden" flag. Column-level grants enforce this.
--  * Orders are created only through the place_order() function, which looks up
--    real prices from the database. Customers can read only their own orders;
--    sellers can read and update only orders sent to their shop.
--  * Admin actions (verify sellers, hide listings) go through SECURITY DEFINER
--    functions that check is_admin() first.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('customer', 'seller', 'admin');
create type public.verification_status as enum ('unverified', 'pending', 'verified', 'rejected');
create type public.stock_status as enum ('in_stock', 'low_stock', 'out_of_stock');
create type public.delivery_preference as enum ('delivery', 'pickup');
create type public.payment_method as enum ('mobile_money', 'cash_on_delivery', 'pay_on_pickup');
create type public.order_status as enum ('new', 'confirmed', 'completed', 'cancelled');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  phone text check (phone is null or char_length(phone) <= 20),
  role public.user_role not null default 'customer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  slug text primary key,
  name text not null,
  description text not null default '',
  sort_order integer not null default 0
);

create table public.sellers (
  id uuid primary key default gen_random_uuid(),
  -- Nullable so sample sellers can exist without a login.
  user_id uuid unique references auth.users (id) on delete set null,
  business_name text not null check (char_length(business_name) between 2 and 80),
  description text not null default '' check (char_length(description) <= 1000),
  phone text not null check (char_length(phone) between 9 and 20),
  whatsapp text check (whatsapp is null or char_length(whatsapp) <= 20),
  email text check (email is null or char_length(email) <= 254),
  region text not null,
  city text not null check (char_length(city) between 2 and 60),
  area text check (area is null or char_length(area) <= 120),
  verification_status public.verification_status not null default 'unverified',
  verification_note text,
  verification_requested_at timestamptz,
  verified_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.sellers (id) on delete cascade,
  name text not null check (char_length(name) between 3 and 120),
  description text not null default '' check (char_length(description) <= 3000),
  price numeric(12, 2) not null check (price > 0 and price <= 1000000),
  category_slug text not null references public.categories (slug),
  images text[] not null default '{}' check (cardinality(images) <= 5),
  stock_status public.stock_status not null default 'in_stock',
  offers_delivery boolean not null default true,
  delivery_fee numeric(10, 2) check (delivery_fee is null or delivery_fee >= 0),
  delivery_areas text check (delivery_areas is null or char_length(delivery_areas) <= 200),
  delivery_time text check (delivery_time is null or char_length(delivery_time) <= 100),
  offers_pickup boolean not null default false,
  pickup_location text check (pickup_location is null or char_length(pickup_location) <= 200),
  is_featured boolean not null default false,
  is_hidden boolean not null default false,
  hidden_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_has_fulfilment check (offers_delivery or offers_pickup)
);

create index products_seller_idx on public.products (seller_id);
create index products_category_idx on public.products (category_slug) where not is_hidden;
create index products_featured_idx on public.products (is_featured) where is_featured and not is_hidden;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  customer_id uuid references auth.users (id) on delete set null,
  seller_id uuid not null references public.sellers (id) on delete cascade,
  customer_name text not null,
  customer_phone text not null,
  delivery_location text not null,
  delivery_preference public.delivery_preference not null,
  payment_method public.payment_method not null,
  notes text,
  subtotal numeric(12, 2) not null,
  delivery_fee numeric(10, 2),
  total numeric(12, 2) not null,
  status public.order_status not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index orders_customer_idx on public.orders (customer_id);
create index orders_seller_idx on public.orders (seller_id);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  product_name text not null,
  unit_price numeric(12, 2) not null,
  quantity integer not null check (quantity between 1 and 20),
  line_total numeric(12, 2) not null
);

create index order_items_order_idx on public.order_items (order_id);

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger sellers_updated_at before update on public.sellers
  for each row execute function public.set_updated_at();
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

-- True when the signed-in user is a U7 admin.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- The seller id owned by the signed-in user, or null.
create or replace function public.my_seller_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.sellers where user_id = (select auth.uid());
$$;

-- Create a profile row whenever someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Mark a user as a seller when they create a seller profile (admins stay admins).
create or replace function public.handle_new_seller()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is not null then
    update public.profiles set role = 'seller'
    where id = new.user_id and role = 'customer';
  end if;
  return new;
end;
$$;

create trigger on_seller_created
  after insert on public.sellers
  for each row execute function public.handle_new_seller();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.sellers enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Profiles: you can see and edit your own profile; admins can see all.
create policy "Users read own profile" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy "Users update own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Categories: public.
create policy "Anyone reads categories" on public.categories
  for select to anon, authenticated using (true);

-- Sellers: public profiles; owners manage their own.
create policy "Anyone reads sellers" on public.sellers
  for select to anon, authenticated using (true);
create policy "Users create their seller profile" on public.sellers
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Sellers update own profile" on public.sellers
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Products: visible listings are public; owners and admins also see hidden ones.
create policy "Anyone reads visible products" on public.products
  for select to anon, authenticated
  using (
    not is_hidden
    or seller_id = (select public.my_seller_id())
    or (select public.is_admin())
  );
create policy "Sellers add own products" on public.products
  for insert to authenticated
  with check (seller_id = (select public.my_seller_id()));
create policy "Sellers update own products" on public.products
  for update to authenticated
  using (seller_id = (select public.my_seller_id()))
  with check (seller_id = (select public.my_seller_id()));
create policy "Sellers delete own products" on public.products
  for delete to authenticated
  using (seller_id = (select public.my_seller_id()));

-- Orders: customers see their own; sellers see orders for their shop.
create policy "Customers and sellers read their orders" on public.orders
  for select to authenticated
  using (
    customer_id = (select auth.uid())
    or seller_id = (select public.my_seller_id())
    or (select public.is_admin())
  );
create policy "Sellers update their orders" on public.orders
  for update to authenticated
  using (seller_id = (select public.my_seller_id()))
  with check (seller_id = (select public.my_seller_id()));

create policy "Read items of visible orders" on public.order_items
  for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

-- ---------------------------------------------------------------------------
-- Grants
-- Supabase grants everything on new tables to anon/authenticated by default,
-- so start from nothing and add back only what each role needs. Column lists
-- stop sellers from changing protected fields even on their own rows.
-- ---------------------------------------------------------------------------
revoke all on public.profiles, public.categories, public.sellers, public.products,
  public.orders, public.order_items from anon, authenticated;

grant select on public.categories, public.sellers, public.products to anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

grant insert (user_id, business_name, description, phone, whatsapp, email, region, city, area)
  on public.sellers to authenticated;
grant update (business_name, description, phone, whatsapp, email, region, city, area)
  on public.sellers to authenticated;

grant insert (seller_id, name, description, price, category_slug, images, stock_status,
  offers_delivery, delivery_fee, delivery_areas, delivery_time, offers_pickup, pickup_location)
  on public.products to authenticated;
grant update (name, description, price, category_slug, images, stock_status,
  offers_delivery, delivery_fee, delivery_areas, delivery_time, offers_pickup, pickup_location)
  on public.products to authenticated;
grant delete on public.products to authenticated;

grant select on public.orders, public.order_items to authenticated;
grant update (status) on public.orders to authenticated;

-- Functions are executable by PUBLIC by default; lock them down and re-grant.
revoke execute on function public.is_admin(), public.my_seller_id(),
  public.handle_new_user(), public.handle_new_seller() from public, anon, authenticated;
grant execute on function public.is_admin(), public.my_seller_id() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- place_order: the only way to create orders.
-- Prices, delivery fees and availability come from the database, never from
-- the browser. Creates one order per seller and returns a summary of each.
-- p_items is a JSON array like [{"product_id": "...", "quantity": 2}].
-- ---------------------------------------------------------------------------
create or replace function public.place_order(
  p_customer_name text,
  p_customer_phone text,
  p_delivery_location text,
  p_delivery_preference public.delivery_preference,
  p_payment_method public.payment_method,
  p_notes text,
  p_items jsonb
)
returns table (
  reference text,
  seller_id uuid,
  seller_name text,
  seller_phone text,
  subtotal numeric,
  delivery_fee numeric,
  total numeric
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_customer_name, ''));
  v_phone text := regexp_replace(coalesce(p_customer_phone, ''), '[\s-]', '', 'g');
  v_location text := btrim(coalesce(p_delivery_location, ''));
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_seller record;
  v_order_id uuid;
  v_reference text;
  v_subtotal numeric;
  v_fee numeric;
  v_unknown_fee boolean;
begin
  -- Basic input checks (the app validates too; this is the last line of defence).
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
  if (p_delivery_preference = 'delivery' and p_payment_method = 'pay_on_pickup')
     or (p_delivery_preference = 'pickup' and p_payment_method = 'cash_on_delivery') then
    raise exception 'That payment option does not match your delivery choice.' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    raise exception 'Your cart is empty.' using errcode = '22023';
  end if;

  -- Normalise the requested items into a temp table (merging duplicates).
  create temp table if not exists _u7_order_lines (
    product_id uuid primary key,
    quantity integer not null
  ) on commit drop;
  truncate _u7_order_lines;

  insert into _u7_order_lines (product_id, quantity)
  select (item ->> 'product_id')::uuid, sum((item ->> 'quantity')::integer)
  from jsonb_array_elements(p_items) as item
  group by 1;

  if exists (select 1 from _u7_order_lines where quantity < 1 or quantity > 20) then
    raise exception 'Quantities must be between 1 and 20.' using errcode = '22023';
  end if;

  if exists (
    select 1 from _u7_order_lines l
    left join public.products p on p.id = l.product_id
    where p.id is null or p.is_hidden or p.stock_status = 'out_of_stock'
  ) then
    raise exception 'One or more items are no longer available. Please check your cart.'
      using errcode = '22023';
  end if;

  if p_delivery_preference = 'delivery' and exists (
    select 1 from _u7_order_lines l join public.products p on p.id = l.product_id
    where not p.offers_delivery
  ) then
    raise exception 'Some items are pickup only. Choose pickup or remove them.' using errcode = '22023';
  end if;
  if p_delivery_preference = 'pickup' and exists (
    select 1 from _u7_order_lines l join public.products p on p.id = l.product_id
    where not p.offers_pickup
  ) then
    raise exception 'Some items are delivery only. Choose delivery or remove them.' using errcode = '22023';
  end if;

  -- One order per seller.
  for v_seller in
    select s.id, s.business_name, s.phone
    from public.sellers s
    where s.id in (
      select p.seller_id from _u7_order_lines l join public.products p on p.id = l.product_id
    )
    order by s.business_name
  loop
    select sum(p.price * l.quantity),
           max(p.delivery_fee),
           bool_or(p.delivery_fee is null)
      into v_subtotal, v_fee, v_unknown_fee
    from _u7_order_lines l join public.products p on p.id = l.product_id
    where p.seller_id = v_seller.id;

    -- Delivery fee: the highest fee among the seller's items. If any item has
    -- no fee set, the seller confirms the fee with the customer (null).
    if p_delivery_preference = 'pickup' then
      v_fee := 0;
    elsif v_unknown_fee then
      v_fee := null;
    end if;

    -- Short, readable reference such as U7-7KQ4MZ.
    -- (No 0/O or 1/I, so it is easy to read out over the phone.)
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
      subtotal, delivery_fee, total
    ) values (
      v_reference, auth.uid(), v_seller.id, v_name, v_phone,
      v_location, p_delivery_preference, p_payment_method, v_notes,
      v_subtotal, v_fee, v_subtotal + coalesce(v_fee, 0)
    )
    returning id into v_order_id;

    insert into public.order_items (order_id, product_id, product_name, unit_price, quantity, line_total)
    select v_order_id, p.id, p.name, p.price, l.quantity, p.price * l.quantity
    from _u7_order_lines l join public.products p on p.id = l.product_id
    where p.seller_id = v_seller.id;

    reference := v_reference;
    seller_id := v_seller.id;
    seller_name := v_seller.business_name;
    seller_phone := v_seller.phone;
    subtotal := v_subtotal;
    delivery_fee := v_fee;
    total := v_subtotal + coalesce(v_fee, 0);
    return next;
  end loop;
end;
$$;

revoke execute on function public.place_order(text, text, text, public.delivery_preference,
  public.payment_method, text, jsonb) from public;
grant execute on function public.place_order(text, text, text, public.delivery_preference,
  public.payment_method, text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Seller: ask U7 to review the business.
-- ---------------------------------------------------------------------------
create or replace function public.request_seller_verification()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_updated integer;
begin
  update public.sellers
  set verification_status = 'pending',
      verification_requested_at = now(),
      verification_note = null
  where user_id = (select auth.uid())
    and verification_status in ('unverified', 'rejected');
  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    raise exception 'There is no seller profile that can be sent for review.' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.request_seller_verification() from public, anon;
grant execute on function public.request_seller_verification() to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: approve or reject a seller.
-- ---------------------------------------------------------------------------
create or replace function public.admin_review_seller(
  p_seller_id uuid,
  p_approve boolean,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only U7 admins can review sellers.' using errcode = '42501';
  end if;

  update public.sellers
  set verification_status = case when p_approve then 'verified' else 'rejected' end::public.verification_status,
      verification_note = nullif(btrim(coalesce(p_note, '')), ''),
      verified_at = case when p_approve then now() else null end,
      reviewed_by = (select auth.uid())
  where id = p_seller_id;

  if not found then
    raise exception 'Seller not found.' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.admin_review_seller(uuid, boolean, text) from public, anon;
grant execute on function public.admin_review_seller(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: hide or show a listing.
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_product_hidden(
  p_product_id uuid,
  p_hidden boolean,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Only U7 admins can hide listings.' using errcode = '42501';
  end if;

  update public.products
  set is_hidden = p_hidden,
      hidden_reason = case when p_hidden then nullif(btrim(coalesce(p_reason, '')), '') else null end
  where id = p_product_id;

  if not found then
    raise exception 'Listing not found.' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.admin_set_product_hidden(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_product_hidden(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Reference data: product categories (keep in sync with src/lib/constants.ts)
-- ---------------------------------------------------------------------------
insert into public.categories (slug, name, description, sort_order) values
  ('clothing-shoes-bags', 'Clothing, shoes and bags', 'Kente, ankara, sneakers, sandals and bags', 1),
  ('appliances', 'Appliances', 'Fridges, blenders, fans and kitchen items', 2),
  ('phones-electronics', 'Phones and electronics', 'Phones, laptops, chargers and speakers', 3),
  ('books-school-supplies', 'Books and school supplies', 'Textbooks, exercise books and school bags', 4),
  ('beauty-personal-care', 'Beauty and personal care', 'Shea butter, black soap, hair and skin care', 5),
  ('food-groceries', 'Food and groceries', 'Shito, gari, spices and local favourites', 6)
on conflict (slug) do update
set name = excluded.name, description = excluded.description, sort_order = excluded.sort_order;
