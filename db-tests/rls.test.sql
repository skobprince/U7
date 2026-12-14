-- Row Level Security and permission tests for U7. Run with: scripts/test-db.sh
\set ON_ERROR_STOP 1
-- Users
insert into auth.users (id, email, raw_user_meta_data) values
 ('11111111-1111-4111-8111-111111111111','cust@example.com','{"full_name":"Ama Mensah"}'),
 ('22222222-2222-4222-8222-222222222222','seller1@example.com','{"full_name":"Kofi Boateng"}'),
 ('33333333-3333-4333-8333-333333333333','seller2@example.com','{}'),
 ('44444444-4444-4444-8444-444444444444','admin@example.com','{}');
update profiles set role='admin' where id='44444444-4444-4444-8444-444444444444';

create or replace function pg_temp.expect_fail(sql text, label text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then raise notice 'OK (blocked) %: %', label, sqlerrm; return; end;
  raise exception 'FAIL: % should have been blocked', label;
end $$;
create or replace function pg_temp.expect_count(sql text, n int, label text) returns void language plpgsql as $$
declare c int; begin execute 'select count(*) from (' || sql || ') x' into c;
  if c <> n then raise exception 'FAIL: % expected % got %', label, n, c; end if; raise notice 'OK % = %', label, c; end $$;

-- ===== anon
reset request.jwt.claim.sub; set role anon;
select pg_temp.expect_count('select * from products', 25, 'anon sees products');
select pg_temp.expect_fail($$insert into products (seller_id,name,price,category_slug) values ('a0000000-0000-4000-8000-000000000001','Hack',1,'appliances')$$, 'anon insert product');
select pg_temp.expect_fail($$select * from orders$$, 'anon read orders');
select pg_temp.expect_fail($$select * from profiles$$, 'anon read profiles');
select pg_temp.expect_fail($$select * from place_order('Yaw','0241234567','Adum','delivery','cash_on_delivery',null,'[{"product_id":"b0000000-0000-4000-8000-000000000008","quantity":1}]')$$, 'old pay-the-seller checkout is off');
select pg_temp.expect_fail($$select * from start_checkout('Yaw','0241234567','Adum','delivery',null,'[{"product_id":"b0000000-0000-4000-8000-000000000008","quantity":1}]')$$, 'anon cannot check out');
select pg_temp.expect_fail($$select admin_review_seller('a0000000-0000-4000-8000-000000000003', true)$$, 'anon admin review');
reset role;

-- ===== seller 1
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.expect_fail($$insert into sellers (user_id,business_name,phone,region,city,verification_status) values ('22222222-2222-4222-8222-222222222222','Kofi Shop','0241112222','Ashanti','Kumasi','verified')$$, 'seller self-verify on insert');
select pg_temp.expect_fail($$insert into sellers (user_id,business_name,phone,region,city) values ('33333333-3333-4333-8333-333333333333','Fake','0241112222','Ashanti','Kumasi')$$, 'create seller for other user');
insert into sellers (user_id,business_name,phone,region,city) values ('22222222-2222-4222-8222-222222222222','Kofi Shop','0241112222','Ashanti','Kumasi');
select pg_temp.expect_count($$select * from profiles where role='seller'$$, 1, 'seller sees own profile with role seller');
select pg_temp.expect_fail($$update profiles set role='admin'$$, 'seller self-promote');
select pg_temp.expect_fail($$update sellers set verification_status='verified' where user_id='22222222-2222-4222-8222-222222222222'$$, 'seller self-verify update');
insert into products (seller_id,name,price,category_slug,offers_delivery,delivery_fee) values (my_seller_id(),'Kofi blender',300,'appliances',true,20);
select pg_temp.expect_fail($$insert into products (seller_id,name,price,category_slug,is_featured) values (my_seller_id(),'Featured hack',300,'appliances',true)$$, 'seller set featured');
select pg_temp.expect_fail($$insert into products (seller_id,name,price,category_slug) values ('a0000000-0000-4000-8000-000000000001','Other seller',300,'appliances')$$, 'insert into other seller');
select pg_temp.expect_fail($$update products set is_hidden=false$$, 'seller unhide');
select pg_temp.expect_count($$select 1 from (select 1) z where false$$, 0, 'noop');
do $$ declare n int; begin update products set price=1 where seller_id='a0000000-0000-4000-8000-000000000001'; get diagnostics n = row_count; if n<>0 then raise exception 'FAIL updated other sellers products'; end if; raise notice 'OK cannot update other sellers products'; end $$;
do $$ declare n int; begin delete from products where seller_id='a0000000-0000-4000-8000-000000000001'; get diagnostics n = row_count; if n<>0 then raise exception 'FAIL deleted other sellers products'; end if; raise notice 'OK cannot delete other sellers products'; end $$;
-- business documents
select pg_temp.expect_fail($$select request_seller_verification()$$, 'verification without registration document');
select pg_temp.expect_fail($$insert into seller_documents (seller_id,doc_type,file_path,file_name,mime_type,size_bytes) values (my_seller_id(),'business_registration','22222222-2222-4222-8222-222222222222/missing.pdf','reg.pdf','application/pdf',1000)$$, 'document row without uploaded file');
insert into storage.objects (bucket_id, name) values ('seller-documents', '22222222-2222-4222-8222-222222222222/reg.pdf');
select pg_temp.expect_fail($$insert into storage.objects (bucket_id, name) values ('seller-documents', '33333333-3333-4333-8333-333333333333/x.pdf')$$, 'upload document into other user folder');
insert into seller_documents (seller_id,doc_type,file_path,file_name,mime_type,size_bytes) values (my_seller_id(),'business_registration','22222222-2222-4222-8222-222222222222/reg.pdf','reg.pdf','application/pdf',1000);
select pg_temp.expect_fail($$insert into seller_documents (seller_id,doc_type,file_path,file_name,mime_type,size_bytes) values ('a0000000-0000-4000-8000-000000000001','other','22222222-2222-4222-8222-222222222222/reg.pdf','x.pdf','application/pdf',1000)$$, 'document for another seller');
select pg_temp.expect_fail($$insert into seller_documents (seller_id,doc_type,file_path,file_name,mime_type,size_bytes) values (my_seller_id(),'other','22222222-2222-4222-8222-222222222222/reg.pdf','x.exe','application/x-msdownload',1000)$$, 'document with bad file type');
select pg_temp.expect_count($$select * from seller_documents$$, 1, 'seller sees own document');
select request_seller_verification();
do $$ declare n int; begin delete from seller_documents; get diagnostics n = row_count; if n<>0 then raise exception 'FAIL deleted document while pending'; end if; raise notice 'OK cannot delete documents while review is pending'; end $$;
do $$ declare n int; begin delete from storage.objects where bucket_id='seller-documents'; get diagnostics n = row_count; if n<>0 then raise exception 'FAIL deleted document file while pending'; end if; raise notice 'OK cannot delete document files while review is pending'; end $$;
select pg_temp.expect_count($$select * from sellers where user_id=auth.uid() and verification_status='pending'$$, 1, 'verification pending');
select pg_temp.expect_fail($$select admin_review_seller(my_seller_id(), true)$$, 'seller admin review self');
select pg_temp.expect_fail($$select admin_set_product_hidden('b0000000-0000-4000-8000-000000000001', true)$$, 'seller hide product');
select pg_temp.expect_count($$select * from orders$$, 0, 'seller1 sees no orders yet');
reset role;

-- ===== customer starts a checkout (2 sellers: blender 300+20, dress 280+30 = 630)
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select * from start_checkout('Ama Mensah','+233241234567','East Legon, Accra','delivery','Call before coming',
  (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('product_id', id, 'quantity', 1, 'size', case when sizes <> '{}' then sizes[1] end))) from products where name in ('Kofi blender','Ankara wrap dress')));
select pg_temp.expect_count($$select * from orders where escrow_status='unpaid'$$, 2, 'customer sees own 2 unpaid orders');
select pg_temp.expect_count($$select * from order_items$$, 2, 'customer sees own order items');
select pg_temp.expect_count($$select * from payments where amount=630$$, 1, 'one payment for the whole cart');
select pg_temp.expect_fail($$select * from start_checkout('Yaw','0241234567','Adum','delivery',null,'[{"product_id":"b0000000-0000-4000-8000-000000000010","quantity":1}]')$$, 'out of stock order');
select pg_temp.expect_fail($$select * from start_checkout('Yaw','0241234567','Adum','delivery',null,'[{"product_id":"b0000000-0000-4000-8000-000000000018","quantity":1}]')$$, 'pickup-only item with delivery');
select pg_temp.expect_fail($$select * from start_checkout('Yaw','12345','Adum','delivery',null,'[{"product_id":"b0000000-0000-4000-8000-000000000008","quantity":1}]')$$, 'bad phone');
select pg_temp.expect_fail($$select * from start_checkout('Yaw','0241234567','Adum','delivery',null,'[{"product_id":"b0000000-0000-4000-8000-000000000008","quantity":99}]')$$, 'quantity 99');
select pg_temp.expect_fail($$select mark_payment_paid((select reference from payments limit 1), 63000, 0, 'card')$$, 'customer cannot mark payment paid');
select pg_temp.expect_fail($$select customer_confirm_received((select id from orders limit 1))$$, 'confirm an unpaid order');
select pg_temp.expect_fail($$update orders set status='completed'$$, 'customer update order directly');
reset role;

select o.id as kofi_order from orders o join sellers s on s.id=o.seller_id where s.business_name='Kofi Shop' \gset
select o.id as dress_order from orders o where o.payment_id is not null and o.id <> :'kofi_order' \gset
select reference as pay_ref from payments \gset

-- sellers cannot see unpaid orders
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.expect_count($$select * from orders$$, 0, 'seller cannot see unpaid order');
select pg_temp.expect_fail(format('select seller_update_order(%L, %L)', :'kofi_order', 'confirm'), 'seller confirm unpaid order');
reset role;

-- ===== server (service_role) confirms the payment with the amount Paystack reported
set role service_role;
select pg_temp.expect_fail(format('select mark_payment_paid(%L, 1000, 0, %L)', :'pay_ref', 'card'), 'payment amount mismatch');
select mark_payment_paid(:'pay_ref', 63000, 1229, 'mobile_money');
select pg_temp.expect_count($$select * from orders where escrow_status='held'$$, 2, 'both orders held after payment');
select pg_temp.expect_count($$select 1 where (select sum(fee_amount) from orders) = 12.29 and (select sum(payout_amount) from orders) = 617.71$$, 1, 'fee shared between orders exactly');
select pg_temp.expect_count(format('select 1 where not mark_payment_paid(%L, 63000, 1229, %L)', :'pay_ref', 'card'), 1, 'second payment notice is ignored');
reset role;

-- ===== seller 1 handles their order
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.expect_count($$select * from orders$$, 1, 'seller1 sees only own shop order');
select pg_temp.expect_fail($$update orders set total=1$$, 'seller change total');
select pg_temp.expect_fail($$update orders set escrow_status='released'$$, 'seller release own money');
select pg_temp.expect_fail(format('select seller_update_order(%L, %L)', :'dress_order', 'confirm'), 'seller update another shop order');
select seller_update_order(:'kofi_order', 'confirm');
select seller_update_order(:'kofi_order', 'pack');
select pg_temp.expect_fail($$select * from order_delivery_codes$$, 'seller read delivery codes');
select pg_temp.expect_count(format('select 1 where get_delivery_code(%L) is null', :'kofi_order'), 1, 'seller cannot see the delivery code');
select pg_temp.expect_fail(format('select seller_update_order(%L, %L)', :'kofi_order', 'deliver'), 'deliver without a code');
select pg_temp.expect_fail(format('select seller_mark_sent(%L, %L, null, null, null, null, null, null, null)', :'kofi_order', 'pickup'), 'pickup courier on a delivery order');
select pg_temp.expect_fail(format('select seller_mark_sent(%L, %L, %L, %L, null, null, null, null, null)', :'kofi_order', 'own_rider', 'Kwame', '12345'), 'bad rider phone');
select seller_mark_sent(:'kofi_order', 'vip', 'VIP Bus', '0241112233', 'WB-778812', 'VIP station, Kumasi', current_date + 2, 'Sent on the 10 am bus', null);
select seller_add_tracking_note(:'kofi_order', 'The bus has left Accra');
select pg_temp.expect_fail(format('select seller_update_order(%L, %L)', :'kofi_order', 'cancel'), 'seller cancel after sending');
reset role;
select code as kofi_code from order_delivery_codes where order_id = :'kofi_order' \gset
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select pg_temp.expect_count(format('select 1 where get_delivery_code(%L) = %L', :'kofi_order', :'kofi_code'), 1, 'buyer sees own delivery code');
select pg_temp.expect_count(format('select * from order_events where order_id = %L', :'kofi_order'), 6, 'buyer sees timeline: paid, confirmed, packed, sent, note, update');
reset role;
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.expect_count(format('select 1 where seller_mark_delivered(%L, %L) = %L', :'kofi_order', '0000x', 'wrong'), 1, 'wrong delivery code refused');
select pg_temp.expect_count(format('select * from order_events where order_id = %L and kind = %L', :'kofi_order', 'code_wrong'), 1, 'wrong code attempt logged');
select pg_temp.expect_count(format('select 1 where seller_mark_delivered(%L, %L) = %L', :'kofi_order', :'kofi_code', 'ok'), 1, 'right delivery code marks delivered');
select pg_temp.expect_count(format('select * from orders where id = %L and delivered_at is not null', :'kofi_order'), 1, 'order delivered');
reset role;
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select pg_temp.expect_count(format('select 1 where get_delivery_code(%L) is null', :'kofi_order'), 1, 'code hidden after delivery');
reset role;
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.expect_fail(format('select seller_update_order(%L, %L)', :'kofi_order', 'cancel'), 'seller cancel after delivery');
select pg_temp.expect_fail(format('select customer_confirm_received(%L)', :'kofi_order'), 'seller confirm receipt for customer');
reset role;

-- ===== customer confirms one order and reports a problem with the other
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select customer_confirm_received(:'kofi_order');
select pg_temp.expect_fail(format('select customer_report_problem(%L, %L)', :'dress_order', 'bad'), 'problem report too short');
select customer_report_problem(:'dress_order', 'The dress is the wrong size and colour.');
select pg_temp.expect_count($$select * from orders where escrow_status='released' and payout_status='pending'$$, 1, 'confirmed order released');
select pg_temp.expect_count($$select * from orders where escrow_status='disputed'$$, 1, 'other order disputed');
select pg_temp.expect_fail(format('select admin_resolve_order(%L, true)', :'dress_order'), 'customer resolve own dispute');
reset role;

-- ===== seller 2 sees nothing
set role authenticated; set request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
select pg_temp.expect_count($$select * from orders$$, 0, 'unrelated user sees no orders');
select pg_temp.expect_count($$select * from payments$$, 0, 'unrelated user sees no payments');
select pg_temp.expect_count($$select * from order_events$$, 0, 'unrelated user sees no order events');
select pg_temp.expect_count($$select * from profiles$$, 1, 'user sees only own profile');
select pg_temp.expect_count($$select * from seller_documents$$, 0, 'other user cannot see seller documents');
select pg_temp.expect_count($$select * from storage.objects where bucket_id='seller-documents'$$, 0, 'other user cannot see document files');
reset role;

-- ===== admin
set role authenticated; set request.jwt.claim.sub = '44444444-4444-4444-8444-444444444444';
select admin_review_seller((select id from sellers where business_name='Kofi Shop'), true, null);
select admin_set_product_hidden('b0000000-0000-4000-8000-000000000001', true, 'Photo does not match');
select pg_temp.expect_count($$select * from orders$$, 2, 'admin sees all orders');
select pg_temp.expect_count($$select * from payments$$, 1, 'admin sees payments');
select admin_resolve_order(:'dress_order', false, 'Seller sent the wrong item');
select pg_temp.expect_count($$select * from orders where escrow_status='refund_pending'$$, 1, 'admin refund decision');
select pg_temp.expect_fail(format('select admin_resolve_order(%L, true)', :'dress_order'), 'resolve the same order twice');
select pg_temp.expect_fail($$select claim_refund(id) from orders$$, 'admin cannot call server-only refund');
select pg_temp.expect_fail($$select record_refund_outcome('x', 'processed')$$, 'admin cannot mark a refund processed');
select pg_temp.expect_count($$select * from products$$, 26, 'admin sees hidden product');
select pg_temp.expect_count($$select * from seller_documents$$, 1, 'admin sees seller documents');
select pg_temp.expect_count($$select * from storage.objects where bucket_id='seller-documents'$$, 1, 'admin can read document files');
reset role;

reset request.jwt.claim.sub; set role anon;
select pg_temp.expect_count($$select * from products$$, 25, 'anon cannot see hidden product');
select pg_temp.expect_fail($$select * from seller_documents$$, 'anon read seller documents');
reset role;
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.expect_count($$select * from sellers where user_id=auth.uid() and verification_status='verified'$$, 1, 'seller now verified');
reset role;
-- storage policy
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
insert into storage.objects (bucket_id, name) values ('product-images', '22222222-2222-4222-8222-222222222222/a.jpg');
select pg_temp.expect_fail($$insert into storage.objects (bucket_id, name) values ('product-images', '33333333-3333-4333-8333-333333333333/a.jpg')$$, 'upload into other user folder');
reset role;
-- ===== server: payouts and refunds
set role service_role;
select pg_temp.expect_count(format('select * from claim_payout(%L)', :'kofi_order'), 0, 'no payout without payout account');
select pg_temp.expect_count($$select * from orders where payout_status='waiting_for_account'$$, 1, 'payout waits for account');
insert into seller_payout_accounts (seller_id, provider_code, provider_name, account_number, account_name, recipient_code)
  values ((select id from sellers where business_name='Kofi Shop'), 'MTN', 'MTN Mobile Money', '0241112222', 'Kofi Boateng', 'RCP_test123');
select transfer_reference as po_ref from claim_payout(:'kofi_order') \gset
select pg_temp.expect_count(format('select * from claim_payout(%L)', :'kofi_order'), 0, 'payout cannot be claimed twice');
select record_payout_result(:'po_ref', 'paid', 'TRF_1', null);
select pg_temp.expect_count($$select * from orders where payout_status='paid' and payout_amount=313.76$$, 1, 'seller paid minus fee share');
select pg_temp.expect_count(format('select * from claim_refund(%L) where amount=310', :'dress_order'), 1, 'refund claimed for full order total');
select pg_temp.expect_count(format('select * from claim_refund(%L)', :'dress_order'), 0, 'refund cannot be claimed twice');
select record_refund_result(:'dress_order', true, '12345', null);
select pg_temp.expect_count($$select * from orders where escrow_status='refunded'$$, 1, 'order refunded');
select pg_temp.expect_count($$select * from orders where refund_status='requested'$$, 1, 'refund waits for Paystack');
select pg_temp.expect_count($$select 1 where record_refund_outcome('12345', 'failed', 'Card closed') is not null$$, 1, 'failed refund recorded');
select pg_temp.expect_count($$select * from orders where escrow_status='refund_pending' and refund_status='failed' and refund_error='Card closed'$$, 1, 'failed refund back to pending with reason');
select pg_temp.expect_count(format('select * from claim_refund(%L)', :'dress_order'), 1, 'admin retry claims the failed refund');
select record_refund_result(:'dress_order', true, '12346', null);
select pg_temp.expect_count($$select 1 where record_refund_outcome('12346', 'processed', 'Paystack ref RF-1') is not null$$, 1, 'processed refund recorded');
select pg_temp.expect_count($$select 1 where record_refund_outcome('12346', 'processed', null) is null$$, 1, 'repeated webhook ignored');
select pg_temp.expect_count($$select 1 where record_refund_outcome('99999', 'processed', null) is null$$, 1, 'unknown refund ignored');
select pg_temp.expect_count($$select * from orders where refund_status='processed' and refund_completed_at is not null$$, 1, 'refund completed with date');
select pg_temp.expect_count(format('select * from order_events where order_id=%L and kind in (%L,%L)', :'dress_order', 'refund_completed', 'refund_failed'), 2, 'refund events in timeline');
reset role;

-- seller sees own payout account; other users do not
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.expect_count($$select * from seller_payout_accounts$$, 1, 'seller sees own payout account');
select pg_temp.expect_fail($$insert into seller_payout_accounts values (my_seller_id(),'MTN','x','1','x','RCP_fake',now())$$, 'seller writes payout account directly');
reset role;
set role authenticated; set request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
select pg_temp.expect_count($$select * from seller_payout_accounts$$, 0, 'other user cannot see payout accounts');
reset role;

-- ===== auto-release after 3 days, and unpaid orders cancelled after 2 hours
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select payment_reference as pay2 from start_checkout('Ama Mensah','0241234567','East Legon','delivery',null,
  (select jsonb_agg(jsonb_build_object('product_id', id, 'quantity', 2)) from products where name = 'Kofi blender')) \gset
select payment_reference as pay3 from start_checkout('Ama Mensah','0241234567','East Legon','delivery',null,
  (select jsonb_agg(jsonb_build_object('product_id', id, 'quantity', 1)) from products where name = 'Kofi blender')) \gset
reset role;
set role service_role;
select mark_payment_paid(:'pay2', 62000, 1209, 'card');
reset role;
update orders set delivered_at = now() - interval '4 days' where payment_id = (select id from payments where reference = :'pay2');
update orders set created_at = now() - interval '3 hours' where payment_id = (select id from payments where reference = :'pay3');
set role service_role;
select pg_temp.expect_count($$select * from run_escrow_maintenance() where released = 1 and cancelled = 1$$, 1, 'maintenance released 1 and cancelled 1');
reset role;
select pg_temp.expect_count(format('select * from orders o join payments p on p.id=o.payment_id where p.reference=%L and o.escrow_status=%L', :'pay3', 'cancelled'), 1, 'unpaid order cancelled');

-- ===== product options (sizes and colours)
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
update products set sizes = array['S','M','L'], colours = array['Red','Blue'] where name = 'Kofi blender';
select pg_temp.expect_fail($$update products set sizes = array['   '] where name = 'Kofi blender'$$, 'blank size option');
select pg_temp.expect_fail($$update products set colours = array['This colour name is far too long to show'] where name = 'Kofi blender'$$, 'option too long');
reset role;
select id as blender from products where name = 'Kofi blender' \gset
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select pg_temp.expect_fail(format('select * from start_checkout(%L,%L,%L,%L,null,%L)', 'Ama','0241234567','Adum','delivery', json_build_array(json_build_object('product_id', :'blender', 'quantity', 1))), 'checkout without a size');
select pg_temp.expect_fail(format('select * from start_checkout(%L,%L,%L,%L,null,%L)', 'Ama','0241234567','Adum','delivery', json_build_array(json_build_object('product_id', :'blender', 'quantity', 1, 'size', 'XXL', 'colour', 'Red'))), 'checkout with a size the seller does not offer');
select pg_temp.expect_fail(format('select * from start_checkout(%L,%L,%L,%L,null,%L)', 'Ama','0241234567','Adum','delivery', json_build_array(json_build_object('product_id', :'blender', 'quantity', 1, 'size', 'M'))), 'checkout without a colour');
select pg_temp.expect_fail(format('select * from start_checkout(%L,%L,%L,%L,null,%L)', 'Ama','0241234567','Adum','delivery', json_build_array(json_build_object('product_id', 'b0000000-0000-4000-8000-000000000012', 'quantity', 1, 'size', 'M'))), 'size on a product without sizes');
select payment_reference as pay4 from start_checkout('Ama','0241234567','Adum','delivery',null,
  json_build_array(json_build_object('product_id', :'blender', 'quantity', 1, 'size', 'M', 'colour', 'Red'),
                   json_build_object('product_id', :'blender', 'quantity', 2, 'size', 'L', 'colour', 'Blue'),
                   json_build_object('product_id', :'blender', 'quantity', 1, 'size', 'M', 'colour', 'Red'))::jsonb) \gset
select pg_temp.expect_count(format('select * from order_items i join orders o on o.id=i.order_id join payments p on p.id=o.payment_id where p.reference=%L and ((i.size=%L and i.colour=%L and i.quantity=2) or (i.size=%L and i.colour=%L and i.quantity=2))', :'pay4', 'M', 'Red', 'L', 'Blue'), 2, 'each size and colour saved as its own line');
select pg_temp.expect_count(format('select * from payments where reference=%L and amount=1220', :'pay4'), 1, 'total covers all lines (4 x 300 + 20)');
reset role;

-- ===== VAT
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.expect_fail($$update sellers set vat_registered = true where user_id = auth.uid()$$, 'VAT-registered without a VAT number');
select pg_temp.expect_fail($$update sellers set vat_registered = true, vat_number = 'abc' where user_id = auth.uid()$$, 'invalid VAT number');
update sellers set vat_registered = true, vat_number = 'C0098765432' where user_id = auth.uid();
reset role;
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select payment_reference as pay5 from start_checkout('Ama','0241234567','Adum','delivery',null,
  json_build_array(json_build_object('product_id', :'blender', 'quantity', 1, 'size', 'M', 'colour', 'Red'))::jsonb) \gset
select pg_temp.expect_count(format('select * from orders o join payments p on p.id=o.payment_id where p.reference=%L and o.vat_registered and o.vat_number=%L and o.vat_rate=20 and o.vat_amount=53.33 and o.total=320', :'pay5', 'C0098765432'), 1, 'VAT snapshot on order from VAT-registered seller (320 x 20/120)');
select pg_temp.expect_count(format('select * from orders o join payments p on p.id=o.payment_id where p.reference=%L and not o.vat_registered and o.vat_amount is null', :'pay4'), 1, 'no VAT on earlier order before registration');
select pg_temp.expect_fail($$update orders set vat_amount = 0$$, 'customer change VAT on order');
reset role;

-- ===== delivery code locks after 5 wrong tries
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select payment_reference as pay6 from start_checkout('Ama','0241234567','Adum','delivery',null,
  json_build_array(json_build_object('product_id', 'b0000000-0000-4000-8000-000000000012', 'quantity', 1))::jsonb) \gset
reset role;
set role service_role;
select mark_payment_paid(:'pay6', 30500, 595, 'card');
reset role;
select o.id as lock_order, c.code as lock_code from orders o join payments p on p.id = o.payment_id join order_delivery_codes c on c.order_id = o.id where p.reference = :'pay6' \gset
update sellers set user_id = '33333333-3333-4333-8333-333333333333' where id = (select seller_id from orders where id = :'lock_order');
set role authenticated; set request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
select seller_mark_delivered(:'lock_order', 'x1'), seller_mark_delivered(:'lock_order', 'x2'), seller_mark_delivered(:'lock_order', 'x3'), seller_mark_delivered(:'lock_order', 'x4');
select pg_temp.expect_count(format('select 1 where seller_mark_delivered(%L, %L) = %L', :'lock_order', 'x5', 'locked'), 1, 'fifth wrong code locks');
select pg_temp.expect_count(format('select 1 where seller_mark_delivered(%L, %L) = %L', :'lock_order', :'lock_code', 'locked'), 1, 'right code refused once locked');
reset role;
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select customer_confirm_received(:'lock_order');
select pg_temp.expect_count(format('select * from orders where id = %L and escrow_status = %L', :'lock_order', 'released'), 1, 'buyer can still confirm after lock');
reset role;

-- ===== returns
create or replace function pg_temp.paid_disputed_order() returns uuid language plpgsql as $f$
declare v_ref text; v_id uuid;
begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  select payment_reference into v_ref from start_checkout('Ama','0241234567','Adum','delivery',null,
    jsonb_build_array(jsonb_build_object('product_id', (select id from products where name='Kofi blender'), 'quantity', 1, 'size', 'M', 'colour', 'Red')));
  reset role;
  perform mark_payment_paid(v_ref, 32000, 600, 'card');
  select o.id into v_id from orders o join payments p on p.id = o.payment_id where p.reference = v_ref;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
  perform customer_report_problem(v_id, 'The blender does not switch on at all.');
  reset role;
  return v_id;
end $f$;
select pg_temp.paid_disputed_order() as ret_a \gset
select pg_temp.paid_disputed_order() as ret_b \gset
select pg_temp.paid_disputed_order() as ret_c \gset

-- A: return disputed by the seller -> admin decides
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.expect_fail(format('select seller_confirm_return(%L, true)', :'ret_a'), 'confirm a return that was never requested');
select pg_temp.expect_fail(format('select seller_request_return(%L, %L, null)', :'ret_a', 'x'), 'return address too short');
select seller_request_return(:'ret_a', 'Kejetia Market, Block C, shop 5', 'Bring the box and receipt');
select pg_temp.expect_fail(format('select seller_request_return(%L, %L, null)', :'ret_a', 'Somewhere else'), 'request the return twice');
reset role;
set role authenticated; set request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
select pg_temp.expect_fail(format('select buyer_mark_return_sent(%L, %L, null, null, null)', :'ret_a', 'vip'), 'stranger marks return sent');
reset role;
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select pg_temp.expect_fail(format('select buyer_mark_return_sent(%L, %L, null, null, null)', :'ret_a', 'camel'), 'unknown return courier');
select buyer_mark_return_sent(:'ret_a', 'vip', 'WB-1001', 'Sent on the 2 pm bus', null);
reset role;
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.expect_fail(format('select seller_accept_refund(%L)', :'ret_a'), 'refund-now once the item is on its way back');
select pg_temp.expect_fail(format('select seller_confirm_return(%L, false, %L)', :'ret_a', 'bad'), 'return problem needs a reason');
select seller_confirm_return(:'ret_a', false, 'The box arrived empty and torn.');
select pg_temp.expect_count(format('select * from orders where id=%L and escrow_status=%L and return_status=%L', :'ret_a', 'disputed', 'problem'), 1, 'return problem keeps money on hold');
reset role;
set role authenticated; set request.jwt.claim.sub = '44444444-4444-4444-8444-444444444444';
select admin_resolve_order(:'ret_a', false, 'Courier confirmed delivery of the full box');
select pg_temp.expect_count(format('select * from orders where id=%L and escrow_status=%L', :'ret_a', 'refund_pending'), 1, 'admin refunds after return problem');
reset role;

-- B: happy path -> refund once the seller has the item
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select seller_request_return(:'ret_b', 'Kejetia Market, Block C, shop 5', null);
reset role;
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select buyer_mark_return_sent(:'ret_b', 'in_person', null, 'Dropped at the shop', null);
select pg_temp.expect_fail(format('select seller_confirm_return(%L, true)', :'ret_b'), 'buyer confirms own return');
reset role;
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select seller_confirm_return(:'ret_b', true);
select pg_temp.expect_count(format('select * from orders where id=%L and escrow_status=%L and return_status=%L and return_received_at is not null', :'ret_b', 'refund_pending', 'received'), 1, 'refund starts when the seller has the item');
select pg_temp.expect_count(format('select * from order_events where order_id=%L and kind in (%L,%L,%L)', :'ret_b', 'return_requested', 'return_sent', 'return_received'), 3, 'return steps in timeline');
reset role;

-- C: seller agrees to refund straight away
set role authenticated; set request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
select pg_temp.expect_fail(format('select seller_accept_refund(%L)', :'ret_c'), 'another seller refunds the order');
reset role;
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select seller_accept_refund(:'ret_c', 'Sorry, we sent the wrong model.');
select pg_temp.expect_count(format('select * from orders where id=%L and escrow_status=%L', :'ret_c', 'refund_pending'), 1, 'seller refund-now');
select pg_temp.expect_fail(format('select seller_accept_refund(%L)', :'ret_c'), 'refund the same order twice');
reset role;

select 'ALL RLS TESTS PASSED';
