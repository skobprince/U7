-- Ghana VAT (VAT Act, 2025 (Act 1151), from 1 January 2026):
--   VAT 15% + NHIL 2.5% + GETFund 2.5% = 20% of the value of the supply.
-- Only VAT-registered businesses may charge it (registration is required
-- once taxable sales of goods pass GH₵750,000 in 12 months).
--
-- On U7, prices are VAT-inclusive. A VAT-registered seller's price already
-- includes the 20%; U7 shows customers how much of it is VAT and saves a
-- snapshot on each order. Sellers who are not registered charge no VAT.
-- The seller (not U7) accounts for the VAT to the Ghana Revenue Authority.

alter table public.sellers
  add column vat_registered boolean not null default false,
  add column vat_number text
    check (vat_number is null or vat_number ~ '^[A-Z0-9][A-Z0-9-]{8,18}[A-Z0-9]$'),
  add constraint sellers_vat_number_required check (not vat_registered or vat_number is not null);

grant insert (vat_registered, vat_number), update (vat_registered, vat_number)
  on public.sellers to authenticated;

-- VAT snapshot on each order (what was charged, at the rate of the day).
alter table public.orders
  add column vat_registered boolean not null default false,
  add column vat_number text,
  add column vat_rate numeric(5, 2),
  add column vat_amount numeric(12, 2);

-- Filled in when the order is created, from the seller's VAT status.
-- vat_amount is the VAT + NHIL + GETFund contained in the VAT-inclusive total:
-- total x 20 / 120.
create or replace function public.set_order_vat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_registered boolean;
  v_number text;
begin
  select s.vat_registered, s.vat_number into v_registered, v_number
  from public.sellers s where s.id = new.seller_id;

  if coalesce(v_registered, false) then
    new.vat_registered := true;
    new.vat_number := v_number;
    new.vat_rate := 20;
    new.vat_amount := round(new.total * 20 / 120, 2);
  else
    new.vat_registered := false;
    new.vat_number := null;
    new.vat_rate := null;
    new.vat_amount := null;
  end if;
  return new;
end;
$$;

revoke execute on function public.set_order_vat() from public, anon, authenticated;

create trigger orders_set_vat
  before insert on public.orders
  for each row execute function public.set_order_vat();

-- Sample data: the phone shop is VAT-registered (no change if it is gone).
update public.sellers set vat_registered = true, vat_number = 'C0012345678'
where id = 'a0000000-0000-4000-8000-000000000004';
