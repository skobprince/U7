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
select * from place_order('Yaw Anon','024 123 4567','Adum, Kumasi','delivery','cash_on_delivery',null,
  '[{"product_id":"b0000000-0000-4000-8000-000000000008","quantity":2},{"product_id":"b0000000-0000-4000-8000-000000000012","quantity":1}]');
select pg_temp.expect_fail($$select * from place_order('Yaw','0241234567','Adum','delivery','cash_on_delivery',null,'[{"product_id":"b0000000-0000-4000-8000-000000000010","quantity":1}]')$$, 'out of stock order');
select pg_temp.expect_fail($$select * from place_order('Yaw','0241234567','Adum','delivery','cash_on_delivery',null,'[{"product_id":"b0000000-0000-4000-8000-000000000018","quantity":1}]')$$, 'pickup-only item with delivery');
select pg_temp.expect_fail($$select * from place_order('Yaw','12345','Adum','delivery','cash_on_delivery',null,'[{"product_id":"b0000000-0000-4000-8000-000000000008","quantity":1}]')$$, 'bad phone');
select pg_temp.expect_fail($$select * from place_order('Yaw','0241234567','Adum','pickup','cash_on_delivery',null,'[{"product_id":"b0000000-0000-4000-8000-000000000008","quantity":1}]')$$, 'COD with pickup');
select pg_temp.expect_fail($$select * from place_order('Yaw','0241234567','Adum','delivery','cash_on_delivery',null,'[{"product_id":"b0000000-0000-4000-8000-000000000008","quantity":99}]')$$, 'quantity 99');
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

-- ===== customer
set role authenticated; set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
select reference, seller_name, subtotal, delivery_fee, total from place_order('Ama Mensah','+233241234567','East Legon, Accra','delivery','mobile_money','Call before coming',
  (select jsonb_agg(jsonb_build_object('product_id', id, 'quantity', 1)) from products where name in ('Kofi blender','Ankara wrap dress')));
select pg_temp.expect_count($$select * from orders$$, 2, 'customer sees own 2 orders (not anon order)');
select pg_temp.expect_count($$select * from order_items$$, 2, 'customer sees own order items');
do $$ declare n int; begin update orders set status='completed'; get diagnostics n = row_count; if n<>0 then raise exception 'FAIL customer updated order'; end if; raise notice 'OK customer cannot update order status'; end $$;
reset role;

-- ===== seller 1 sees their order
set role authenticated; set request.jwt.claim.sub = '22222222-2222-4222-8222-222222222222';
select pg_temp.expect_count($$select * from orders$$, 1, 'seller1 sees only own shop order');
update orders set status='confirmed';
select pg_temp.expect_fail($$update orders set total=1$$, 'seller change total');
reset role;

-- ===== seller 2 sees nothing
set role authenticated; set request.jwt.claim.sub = '33333333-3333-4333-8333-333333333333';
select pg_temp.expect_count($$select * from orders$$, 0, 'unrelated user sees no orders');
select pg_temp.expect_count($$select * from profiles$$, 1, 'user sees only own profile');
select pg_temp.expect_count($$select * from seller_documents$$, 0, 'other user cannot see seller documents');
select pg_temp.expect_count($$select * from storage.objects where bucket_id='seller-documents'$$, 0, 'other user cannot see document files');
reset role;

-- ===== admin
set role authenticated; set request.jwt.claim.sub = '44444444-4444-4444-8444-444444444444';
select admin_review_seller((select id from sellers where business_name='Kofi Shop'), true, null);
select admin_set_product_hidden('b0000000-0000-4000-8000-000000000001', true, 'Photo does not match');
select pg_temp.expect_count($$select * from orders$$, 4, 'admin sees all orders');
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
select 'ALL RLS TESTS PASSED';
