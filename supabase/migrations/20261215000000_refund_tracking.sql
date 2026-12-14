-- Follow each refund until it reaches the buyer.
--
-- Until now an order became "refunded" as soon as Paystack ACCEPTED the
-- refund request. Paystack then processes it (Mobile Money is usually quick;
-- cards can take 5-10 working days) and reports the result by webhook.
-- refund_status records that result:
--   requested -> processed (money returned to the buyer)
--             -> failed    (U7 must retry; shown to admins)

alter table public.orders
  add column refund_status text check (refund_status is null or refund_status in ('requested', 'processed', 'failed')),
  add column refund_completed_at timestamptz;

-- Timeline: two new kinds of event.
alter table public.order_events drop constraint if exists order_events_kind_check;
alter table public.order_events add constraint order_events_kind_check check (kind in (
  'paid', 'confirmed', 'packed', 'sent', 'update', 'delivered', 'received',
  'released', 'problem', 'refund_started', 'refunded', 'cancelled', 'code_wrong', 'code_locked',
  'refund_completed', 'refund_failed'
));

-- Refunds already accepted by Paystack before this change.
update public.orders set refund_status = 'requested'
where escrow_status = 'refunded' and refund_status is null;

-- A new refund attempt starts fresh.
create or replace function public.claim_refund(p_order_id uuid)
returns table (payment_reference text, amount numeric)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  update public.orders o
  set escrow_status = 'refunding', refund_error = null, refund_status = null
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
        refund_status = 'requested', payout_status = 'not_due'
    where id = p_order_id and escrow_status = 'refunding';
  else
    update public.orders
    set escrow_status = 'refund_pending', refund_error = left(p_error, 500)
    where id = p_order_id and escrow_status = 'refunding';
  end if;
end;
$$;

-- Paystack's final answer for a refund (from the webhook or a status check).
-- Returns the order id it updated, or null.
create or replace function public.record_refund_outcome(
  p_refund_reference text,
  p_status text,
  p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
begin
  if p_status not in ('processed', 'failed') then
    raise exception 'Unknown refund status %', p_status;
  end if;

  select * into v_order from public.orders
  where refund_reference = p_refund_reference and escrow_status = 'refunded'
  for update;
  if not found or v_order.refund_status = p_status then
    return null; -- unknown refund, or already recorded (webhooks can repeat)
  end if;

  if p_status = 'processed' then
    update public.orders
    set refund_status = 'processed', refund_completed_at = now(), refund_error = null
    where id = v_order.id;
    insert into public.order_events (order_id, kind, note)
    values (v_order.id, 'refund_completed', left(p_note, 500));
  else
    -- Not returned: put it back for U7 to retry. The scheduled job does not
    -- retry failed refunds by itself; an admin retries from the Payments tab.
    update public.orders
    set refund_status = 'failed', escrow_status = 'refund_pending',
        refund_error = left(coalesce(p_note, 'Paystack could not complete the refund'), 500)
    where id = v_order.id;
    insert into public.order_events (order_id, kind, note)
    values (v_order.id, 'refund_failed', 'U7 will retry the refund.');
  end if;
  return v_order.id;
end;
$$;

revoke execute on function
  public.claim_refund(uuid),
  public.record_refund_result(uuid, boolean, text, text),
  public.record_refund_outcome(text, text, text)
from public, anon, authenticated;

grant execute on function
  public.claim_refund(uuid),
  public.record_refund_result(uuid, boolean, text, text),
  public.record_refund_outcome(text, text, text)
to service_role;
