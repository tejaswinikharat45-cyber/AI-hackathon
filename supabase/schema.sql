-- =====================================================================
-- Dobara: Supabase (Postgres) schema
-- Shared by three front ends: customer app, restaurant (vendor) app, delivery (rider) app.
--
-- Applied to the project as a migration. IDs for restaurants and dishes are readable text
-- ("burger-house", "idli-sambar") so the apps, the seed data and the database all agree.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- enums ----------
create type user_role       as enum ('customer', 'vendor', 'rider', 'ngo');
create type order_mode      as enum ('pickup', 'delivery');
create type order_status    as enum ('placed', 'preparing', 'ready', 'rider_to_restaurant',
                                     'picked_up', 'on_the_way', 'collected', 'cancelled');
create type donation_status as enum ('confirmed', 'preparing', 'handed');

-- ---------- people ----------
create table profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  role       user_role not null default 'customer',
  full_name  text,
  veg_mode   boolean not null default false,
  created_at timestamptz not null default now()
);

-- Switches the whole project can flip. demo_mode=true lets a customer step their own order
-- through the kitchen/rider stages (the "Demo:" buttons). Set it to false for real use.
create table app_settings (
  key   text primary key,
  value jsonb not null
);
insert into app_settings (key, value) values ('demo_mode', 'true'::jsonb);

create or replace function current_role_name() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

-- Every new auth user gets a customer profile. Vendors and riders are promoted by an admin.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name) values (new.id, new.raw_user_meta_data ->> 'full_name');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

create table addresses (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles (id) on delete cascade,
  label   text not null check (label in ('Home', 'Work', 'Other')),
  line    text not null,
  area    text not null
);

-- ---------- restaurants and their surplus listings ----------
create table vendors (
  id          text primary key,                       -- slug, e.g. 'burger-house'
  owner_id    uuid references profiles (id),
  name        text not null,
  area        text not null,
  description text,
  created_at  timestamptz not null default now()
);

create table listings (
  id             text primary key,                    -- slug, e.g. 'idli-sambar'
  vendor_id      text not null references vendors (id) on delete cascade,
  name           text not null,
  category       text not null,
  veg            boolean not null,
  image_url      text,
  emoji          text,                                -- placeholder when there is no photo
  price          integer not null check (price >= 0),
  original_price integer not null,
  stock          integer not null check (stock >= 0),
  distance_km    numeric(4, 1) not null default 2,    -- demo value until real geo distance
  rating         numeric(2, 1) not null default 4.3,
  reviews        integer not null default 0,
  pickup_start   time not null,
  pickup_end     time not null,
  description    text,
  contains       text[] not null default '{}',
  allergens      text,
  prepared_at    timestamptz,
  best_before    timestamptz,
  status         text not null default 'active' check (status in ('active', 'paused', 'sold_out')),
  created_at     timestamptz not null default now(),
  constraint original_price_at_least_price check (original_price >= price)
);
create index listings_vendor_idx   on listings (vendor_id);
create index listings_category_idx on listings (category);

-- ---------- orders (one per restaurant) ----------
create table orders (
  id           text primary key default ('DBR-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 5))),
  customer_id  uuid not null references profiles (id),
  vendor_id    text not null references vendors (id),
  rider_id     uuid references profiles (id),
  mode         order_mode not null default 'pickup',
  status       order_status not null default 'placed',
  total        integer not null,
  savings      integer not null default 0,
  delivery_fee integer not null default 0,
  deliver_to   jsonb,                                  -- { address, area } for delivery orders
  payment      text not null default 'Cash',
  otp          text not null default lpad((floor(random() * 9000) + 1000)::int::text, 4, '0'),
  status_times jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index orders_customer_idx on orders (customer_id, created_at desc);
create index orders_vendor_idx   on orders (vendor_id, status);
create index orders_rider_idx    on orders (rider_id);

create table order_items (
  order_id       text not null references orders (id) on delete cascade,
  listing_id     text not null references listings (id),
  qty            integer not null check (qty > 0),
  price          integer not null,
  original_price integer not null,
  primary key (order_id, listing_id)
);

create table rider_locations (
  rider_id   uuid primary key references profiles (id) on delete cascade,
  lat        double precision not null,
  lng        double precision not null,
  updated_at timestamptz not null default now()
);

-- ---------- donations to NGOs ----------
create table ngo_orders (
  id           text primary key,                       -- e.g. 'ngo-hope-street'
  ngo_name     text not null,
  area         text,
  mission      text,
  vendor_id    text not null references vendors (id),
  ordered      text not null,
  paid_meals   integer not null,
  want_extra   integer not null,
  donated_base integer not null default 0,
  pickup_start time,
  pickup_end   time,
  created_at   timestamptz not null default now()
);

create table donations (
  id           text primary key default ('DON-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 5))),
  donor_id     uuid not null references profiles (id),
  ngo_order_id text not null references ngo_orders (id),
  meals        integer not null check (meals > 0),
  total        integer not null,
  note         text,
  status       donation_status not null default 'confirmed',
  status_times jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);

create table donation_items (
  donation_id text not null references donations (id) on delete cascade,
  listing_id  text not null references listings (id),
  qty         integer not null check (qty > 0),
  price       integer not null,
  primary key (donation_id, listing_id)
);

-- ---------- support and saved items ----------
create table reports (
  id         text primary key default ('HLP-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 5))),
  user_id    uuid not null references profiles (id),
  order_id   text references orders (id),
  type       text not null,
  details    text,
  status     text not null default 'open',
  created_at timestamptz not null default now()
);

create table saved_items (
  user_id uuid not null references profiles (id) on delete cascade,
  kind    text not null check (kind in ('listing', 'vendor')),
  ref     text not null,
  primary key (user_id, kind, ref)
);

-- =====================================================================
-- Money-critical logic lives in the database so two people can never
-- claim the same last portion (the PRD's "no overselling" rule).
-- =====================================================================

-- One restaurant, one order. Internal: clients call place_orders().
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

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'qty')::integer;
    if v_qty is null or v_qty < 1 then raise exception 'Invalid quantity.'; end if;

    -- Lock the row: concurrent buyers queue here, so the last portion can only be sold once.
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

-- A whole cart in ONE transaction: items are split per restaurant; if any line fails, nothing is ordered.
-- The delivery fee is charged once (on the first order). items = [{ "listing_id": "...", "qty": 2 }]
create or replace function place_orders(
  p_items jsonb, p_mode order_mode, p_deliver_to jsonb default null, p_payment text default 'Cash'
) returns text[]
language plpgsql security definer set search_path = public as $$
declare
  v_vendor text;
  v_ids    text[] := '{}';
  v_first  boolean := true;
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if p_items is null or jsonb_array_length(p_items) = 0 then raise exception 'Your cart is empty.'; end if;
  if p_mode = 'delivery' and p_deliver_to is null then raise exception 'Please choose a delivery address.'; end if;

  for v_vendor in
    select distinct l.vendor_id from listings l
    join jsonb_array_elements(p_items) e on l.id = e ->> 'listing_id'
    order by 1
  loop
    v_ids := v_ids || place_order(
      v_vendor,
      (select jsonb_agg(e) from jsonb_array_elements(p_items) e
         join listings l on l.id = e ->> 'listing_id' where l.vendor_id = v_vendor),
      p_mode, p_deliver_to, p_payment,
      case when p_mode = 'delivery' and v_first then 29 else 0 end
    );
    v_first := false;
  end loop;

  if array_length(v_ids, 1) is null then raise exception 'None of those items exist.'; end if;
  return v_ids;
end $$;

-- Real status changes: vendors drive the kitchen, riders the delivery, customers may only cancel
-- before pickup. Cancelling gives the stock back.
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
    if p_status = 'rider_to_restaurant' and v_rider is null then v_rider := auth.uid(); end if;
    if v_rider is distinct from auth.uid() then raise exception 'This is not your delivery.'; end if;
  elsif p_status = 'collected' then
    if not (r in ('vendor', 'rider')) then raise exception 'Not allowed.'; end if;
  else
    raise exception 'Not allowed.';
  end if;

  update orders
     set status = p_status, rider_id = v_rider,
         status_times = status_times || jsonb_build_object(p_status::text, now())
   where id = p_order_id;
end $$;

-- DEMO ONLY: lets a customer move their own order to the next stage so the app can be shown without
-- a restaurant and a rider. Refuses to run when app_settings.demo_mode is false.
create or replace function demo_advance_order(p_order_id text) returns order_status
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
  v_next order_status;
begin
  if coalesce((select (value)::boolean from app_settings where key = 'demo_mode'), false) is not true then
    raise exception 'Demo mode is off.';
  end if;
  select * into o from orders where id = p_order_id and customer_id = auth.uid() for update;
  if not found then raise exception 'No such order.'; end if;

  v_next := case
    when o.status = 'placed'     then 'preparing'
    when o.status = 'preparing'  then (case when o.mode = 'delivery' then 'rider_to_restaurant' else 'ready' end)
    when o.status = 'ready'      then 'collected'
    when o.status = 'rider_to_restaurant' then 'picked_up'
    when o.status = 'picked_up'  then 'on_the_way'
    when o.status = 'on_the_way' then 'collected'
    else null end;
  if v_next is null then raise exception 'This order cannot move on.'; end if;

  update orders set status = v_next, status_times = status_times || jsonb_build_object(v_next::text, now())
   where id = p_order_id;
  return v_next;
end $$;

-- Donate food for an NGO's existing order. Lists are locked like place_order; capped at what the NGO still needs.
-- p_items = [{ "listing_id": "...", "qty": 2 }]
create or replace function donate(p_ngo_order_id text, p_items jsonb, p_note text default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  n          ngo_orders%rowtype;
  v_id       text;
  v_item     jsonb;
  v_listing  listings%rowtype;
  v_qty      integer;
  v_meals    integer := 0;
  v_total    integer := 0;
  v_done     integer;
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  select * into n from ngo_orders where id = p_ngo_order_id;
  if not found then raise exception 'No such NGO order.'; end if;

  select n.donated_base + coalesce(sum(meals), 0) into v_done from donations where ngo_order_id = n.id;

  insert into donations (donor_id, ngo_order_id, meals, total, note, status_times)
  values (auth.uid(), n.id, 1, 0, left(p_note, 160), jsonb_build_object('confirmed', now()))
  returning id into v_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'qty')::integer;
    if v_qty is null or v_qty < 1 then continue; end if;

    select * into v_listing from listings
      where id = v_item ->> 'listing_id' and vendor_id = n.vendor_id and status = 'active'
      for update;
    if not found then raise exception 'That item is not available from this restaurant.'; end if;
    if v_listing.stock < v_qty then raise exception 'Only % of % left.', v_listing.stock, v_listing.name; end if;

    update listings set stock = stock - v_qty,
           status = case when stock - v_qty = 0 then 'sold_out' else status end
     where id = v_listing.id;
    insert into donation_items (donation_id, listing_id, qty, price) values (v_id, v_listing.id, v_qty, v_listing.price);
    v_meals := v_meals + v_qty;
    v_total := v_total + v_listing.price * v_qty;
  end loop;

  if v_meals = 0 then raise exception 'Choose at least one item to donate.'; end if;
  if v_meals > greatest(0, n.want_extra - v_done) then
    raise exception 'That is more than this NGO still needs.';
  end if;

  update donations set meals = v_meals, total = v_total where id = v_id;
  return v_id;
end $$;

-- DEMO ONLY: step a donation forward (confirmed -> preparing -> handed).
create or replace function demo_advance_donation(p_donation_id text) returns donation_status
language plpgsql security definer set search_path = public as $$
declare
  d donations%rowtype;
  v_next donation_status;
begin
  if coalesce((select (value)::boolean from app_settings where key = 'demo_mode'), false) is not true then
    raise exception 'Demo mode is off.';
  end if;
  select * into d from donations where id = p_donation_id and donor_id = auth.uid() for update;
  if not found then raise exception 'No such donation.'; end if;
  v_next := case d.status when 'confirmed' then 'preparing' when 'preparing' then 'handed' else null end;
  if v_next is null then raise exception 'Already handed over.'; end if;
  update donations set status = v_next, status_times = status_times || jsonb_build_object(v_next::text, now())
   where id = p_donation_id;
  return v_next;
end $$;

-- Progress bars on the Donate screen: totals across ALL donors without exposing anyone's donations.
create or replace function ngo_donated() returns table (ngo_order_id text, meals bigint)
language sql stable security definer set search_path = public as $$
  select n.id, n.donated_base + coalesce(sum(d.meals), 0)
    from ngo_orders n left join donations d on d.ngo_order_id = n.id
   group by n.id, n.donated_base
$$;

-- =====================================================================
-- Row-level security: lock everything, then open up on purpose.
-- =====================================================================
alter table profiles        enable row level security;
alter table app_settings    enable row level security;
alter table addresses       enable row level security;
alter table vendors         enable row level security;
alter table listings        enable row level security;
alter table orders          enable row level security;
alter table order_items     enable row level security;
alter table rider_locations enable row level security;
alter table ngo_orders      enable row level security;
alter table donations       enable row level security;
alter table donation_items  enable row level security;
alter table reports         enable row level security;
alter table saved_items     enable row level security;

-- Anyone (even signed out) can browse restaurants, dishes and NGO orders.
create policy "public read vendors"    on vendors    for select using (true);
create policy "public read listings"   on listings   for select using (true);
create policy "public read ngo orders" on ngo_orders for select using (true);
create policy "read demo flag" on app_settings for select using (key = 'demo_mode');

-- Restaurants manage only their own restaurant and dishes.
create policy "vendor edits own vendor" on vendors for update
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "vendor manages own listings" on listings for all
  using (exists (select 1 from vendors v where v.id = vendor_id and v.owner_id = auth.uid()))
  with check (exists (select 1 from vendors v where v.id = vendor_id and v.owner_id = auth.uid()));

-- People see and edit their own profile (but cannot change their own role), addresses and saved items.
create policy "own profile"    on profiles for select using (id = auth.uid());
create policy "update profile" on profiles for update
  using (id = auth.uid()) with check (id = auth.uid() and role = current_role_name());
create policy "own addresses"  on addresses   for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own saved"      on saved_items for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Orders: the customer, the restaurant's owner, the assigned rider, and riders looking for work.
-- Writes go through place_orders / set_order_status, never direct updates.
create policy "read own orders" on orders for select using (
  customer_id = auth.uid()
  or rider_id = auth.uid()
  or exists (select 1 from vendors v where v.id = vendor_id and v.owner_id = auth.uid())
  or (current_role_name() = 'rider' and mode = 'delivery' and rider_id is null and status in ('preparing', 'ready'))
);
create policy "read own order items" on order_items for select using (
  exists (select 1 from orders o where o.id = order_id)      -- inherits the orders policy above
);

create policy "rider writes own location" on rider_locations for all
  using (rider_id = auth.uid()) with check (rider_id = auth.uid());
create policy "customer reads their rider location" on rider_locations for select using (
  exists (select 1 from orders o where o.rider_id = rider_locations.rider_id and o.customer_id = auth.uid()
          and o.status in ('rider_to_restaurant', 'picked_up', 'on_the_way'))
);

create policy "own donations"      on donations      for select using (donor_id = auth.uid());
create policy "own donation items" on donation_items for select using (exists (select 1 from donations d where d.id = donation_id));
create policy "own reports read"   on reports for select using (user_id = auth.uid());
create policy "own reports write"  on reports for insert with check (user_id = auth.uid());

-- =====================================================================
-- Permissions: signed-out visitors may only read the public menu;
-- the money-moving functions are for signed-in users only.
-- =====================================================================
revoke all on all tables    in schema public from anon;
revoke all on all functions in schema public from public, anon;
grant select on vendors, listings, ngo_orders to anon;
grant execute on function ngo_donated() to anon, authenticated;
grant execute on function current_role_name() to authenticated;   -- used inside the security rules

grant execute on function place_orders(jsonb, order_mode, jsonb, text)  to authenticated;
grant execute on function set_order_status(text, order_status)           to authenticated;
grant execute on function demo_advance_order(text)                        to authenticated;
grant execute on function donate(text, jsonb, text)                       to authenticated;
grant execute on function demo_advance_donation(text)                     to authenticated;

-- Live updates for the tracking screens and the restaurant / rider dashboards.
alter publication supabase_realtime add table orders, listings, rider_locations, donations;
