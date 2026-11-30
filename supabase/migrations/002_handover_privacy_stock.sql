-- =====================================================================
-- Dobara: follow-up migrations applied to the live project AFTER schema.sql.
-- (handover_code_and_rider_privacy, place_orders_reject_unknown_items,
--  grant_authenticated_table_access, listing_status_follows_stock)
--
-- A NEW project: run schema.sql first, then this file, then seed.sql.
-- The project this repo is connected to already has all of it applied.
-- =====================================================================

-- ---------- hand-over code lives in its own table ----------
-- Only the customer can read it; the restaurant / rider must type it in (confirm_handover).
create table if not exists order_secrets (
  order_id text primary key references orders (id) on delete cascade,
  otp      text not null default lpad((floor(random() * 9000) + 1000)::int::text, 4, '0')
);
alter table order_secrets enable row level security;
create policy "customer reads own handover code" on order_secrets for select using (
  exists (select 1 from orders o where o.id = order_secrets.order_id and o.customer_id = auth.uid())
);
insert into order_secrets (order_id, otp) select id, otp from orders on conflict do nothing;
alter table orders drop column if exists otp;

-- ---------- riders see a limited list until they accept a delivery ----------
drop policy if exists "read own orders" on orders;
create policy "read own orders" on orders for select using (
  customer_id = auth.uid()
  or rider_id = auth.uid()
  or exists (select 1 from vendors v where v.id = vendor_id and v.owner_id = auth.uid())
);

create or replace function open_deliveries()
returns table (id text, vendor_name text, vendor_area text, deliver_area text, total integer, status order_status, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select o.id, v.name, v.area, o.deliver_to ->> 'area', o.total, o.status, o.created_at
    from orders o join vendors v on v.id = o.vendor_id
   where current_role_name() = 'rider' and o.mode = 'delivery' and o.rider_id is null
     and o.status in ('preparing', 'ready')
   order by o.created_at
$$;

create or replace function confirm_handover(p_order_id text, p_otp text) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
  r user_role := current_role_name();
begin
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'No such order.'; end if;

  if not ((r = 'rider' and o.rider_id = auth.uid() and o.mode = 'delivery' and o.status = 'on_the_way')
       or (r = 'vendor' and o.mode = 'pickup' and o.status = 'ready'
           and exists (select 1 from vendors v where v.id = o.vendor_id and v.owner_id = auth.uid()))) then
    raise exception 'Not allowed.';
  end if;
  if not exists (select 1 from order_secrets s where s.order_id = o.id and s.otp = p_otp) then
    raise exception 'That code is not right.';
  end if;

  update orders set status = 'collected', status_times = status_times || jsonb_build_object('collected', now())
   where id = p_order_id;
end $$;

-- place_order now also creates the hand-over code (the rest is unchanged from schema.sql;
-- unknown dishes are refused instead of silently skipped).
create or replace function place_order(
  p_vendor_id text, p_items jsonb, p_mode order_mode, p_deliver_to jsonb, p_payment text, p_fee integer
) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_order_id text;
  v_item     jsonb;
  v_listing  listings%rowtype;
  v_qty      integer;
  v_total    integer := 0;
  v_savings  integer := 0;
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;

  insert into orders (customer_id, vendor_id, mode, deliver_to, payment, delivery_fee, total, status_times)
  values (auth.uid(), p_vendor_id, p_mode, p_deliver_to, p_payment, p_fee, 0, jsonb_build_object('placed', now()))
  returning id into v_order_id;
  insert into order_secrets (order_id) values (v_order_id);

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'qty')::integer;
    if v_qty is null or v_qty < 1 then raise exception 'Invalid quantity.'; end if;

    select * into v_listing from listings
      where id = v_item ->> 'listing_id' and vendor_id = p_vendor_id and status = 'active'
      for update;
    if not found then raise exception 'Sorry, % is no longer available.', v_item ->> 'listing_id'; end if;
    if v_listing.stock < v_qty then raise exception 'Only % of % left.', v_listing.stock, v_listing.name; end if;

    update listings
       set stock  = stock - v_qty,
           status = case when stock - v_qty = 0 then 'sold_out' else status end
     where id = v_listing.id;

    insert into order_items (order_id, listing_id, qty, price, original_price)
    values (v_order_id, v_listing.id, v_qty, v_listing.price, v_listing.original_price);

    v_total   := v_total   + v_listing.price * v_qty;
    v_savings := v_savings + (v_listing.original_price - v_listing.price) * v_qty;
  end loop;

  update orders set total = v_total + p_fee, savings = v_savings where id = v_order_id;
  return v_order_id;
end $$;

-- Riders accept a delivery with set_order_status('rider_to_restaurant'); 'collected' needs the code.
create or replace function set_order_status(p_order_id text, p_status order_status) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
  r user_role := current_role_name();
  v_rider uuid;
begin
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'No such order.'; end if;
  v_rider := o.rider_id;

  if p_status = 'cancelled' then
    if not ((r = 'customer' and o.customer_id = auth.uid() and o.status in ('placed', 'preparing', 'ready', 'rider_to_restaurant'))
         or (r = 'vendor' and exists (select 1 from vendors v where v.id = o.vendor_id and v.owner_id = auth.uid()))) then
      raise exception 'You cannot cancel this order now.';
    end if;
    if o.status <> 'cancelled' then
      update listings l set stock = l.stock + oi.qty, status = 'active'
        from order_items oi where oi.order_id = o.id and oi.listing_id = l.id;
    end if;
  elsif p_status in ('preparing', 'ready') then
    if not (r = 'vendor' and exists (select 1 from vendors v where v.id = o.vendor_id and v.owner_id = auth.uid())) then
      raise exception 'Only the restaurant can do this.';
    end if;
  elsif p_status in ('rider_to_restaurant', 'picked_up', 'on_the_way') then
    if r <> 'rider' then raise exception 'Only a delivery partner can do this.'; end if;
    if p_status = 'rider_to_restaurant' then
      if v_rider is not null and v_rider <> auth.uid() then raise exception 'Another rider already took this delivery.'; end if;
      if o.mode <> 'delivery' or o.status not in ('preparing', 'ready') then raise exception 'This order is not open for delivery.'; end if;
      v_rider := auth.uid();
    elsif v_rider is distinct from auth.uid() then
      raise exception 'This is not your delivery.';
    end if;
  else
    raise exception 'Use the hand-over code to complete an order.';
  end if;

  update orders
     set status = p_status, rider_id = v_rider,
         status_times = status_times || jsonb_build_object(p_status::text, now())
   where id = p_order_id;
end $$;

-- ---------- listing status follows stock (also when a restaurant edits stock directly) ----------
create or replace function sync_listing_status() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status <> 'paused' then
    new.status := case when new.stock <= 0 then 'sold_out' else 'active' end;
  end if;
  return new;
end $$;
drop trigger if exists listings_sync_status on listings;
create trigger listings_sync_status before insert or update of stock, status on listings
  for each row execute function sync_listing_status();

-- ---------- table access for signed-in users (row-level security still decides which rows) ----------
grant select on orders, order_items, donations, donation_items, order_secrets, app_settings, vendors, listings, ngo_orders to authenticated;
grant select, insert, update, delete on addresses to authenticated;
grant select, insert, delete on saved_items to authenticated;
grant select, insert on reports to authenticated;
grant select on profiles to authenticated;
grant update (full_name, veg_mode) on profiles to authenticated;
grant update on vendors, listings to authenticated;       -- limited to the owner's own rows by policy
grant insert, delete on listings to authenticated;
grant select, insert, update, delete on rider_locations to authenticated;

grant execute on function open_deliveries()              to authenticated;
grant execute on function confirm_handover(text, text)   to authenticated;
revoke execute on function open_deliveries(), confirm_handover(text, text) from public, anon;
