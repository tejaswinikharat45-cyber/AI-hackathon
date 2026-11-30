-- =====================================================================
-- Dobara: starting schema for Supabase (Postgres)
-- Serves three front ends that share one backend:
--   customer app, vendor (restaurant) app, rider (delivery) app.
--
-- STATUS: written from the current app's data model. NOT yet run against a
-- live Supabase project. Run it in the SQL editor on a fresh project, then
-- fix anything it reports. Review the policies before going live.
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

-- Role helper used by the policies below.
create or replace function current_role_name() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

-- Every new auth user gets a customer profile. Vendors and riders are promoted by an admin (or a trusted function).
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name) values (new.id, new.raw_user_meta_data ->> 'full_name');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

create table addresses (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null references profiles (id) on delete cascade,
  label    text not null check (label in ('Home', 'Work', 'Other')),
  line     text not null,
  area     text not null
);

-- ---------- restaurants and their surplus listings ----------
create table vendors (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid references profiles (id),
  name        text not null,
  slug        text not null unique,
  area        text not null,
  description text,
  created_at  timestamptz not null default now()
);

create table listings (
  id             uuid primary key default gen_random_uuid(),
  vendor_id      uuid not null references vendors (id) on delete cascade,
  name           text not null,
  category       text not null,
  veg            boolean not null,
  image_url      text,                         -- Supabase Storage public URL
  price          integer not null check (price >= 0),
  original_price integer not null check (original_price >= price),
  stock          integer not null check (stock >= 0),   -- units still available
  pickup_start   time not null,
  pickup_end     time not null,
  description    text,
  contains       text[] not null default '{}',
  allergens      text,
  prepared_at    timestamptz,
  best_before    timestamptz,
  status         text not null default 'active' check (status in ('active', 'paused', 'sold_out')),
  created_at     timestamptz not null default now()
);
create index on listings (vendor_id);
create index on listings (category);

-- ---------- orders ----------
-- One order per restaurant (the app splits a mixed cart at checkout).
create table orders (
  id           text primary key default ('DBR-' || upper(substr(md5(random()::text), 1, 5))),
  customer_id  uuid not null references profiles (id),
  vendor_id    uuid not null references vendors (id),
  rider_id     uuid references profiles (id),
  mode         order_mode not null default 'pickup',
  status       order_status not null default 'placed',
  total        integer not null,
  savings      integer not null default 0,
  delivery_fee integer not null default 0,
  deliver_to   jsonb,                           -- { address, area } for delivery orders
  payment      text not null default 'Cash',
  otp          text not null default lpad((floor(random() * 9000) + 1000)::int::text, 4, '0'),
  status_times jsonb not null default '{}'::jsonb,   -- { "placed": "...", "preparing": "..." }
  created_at   timestamptz not null default now()
);
create index on orders (customer_id);
create index on orders (vendor_id, status);
create index on orders (rider_id);

create table order_items (
  order_id       text not null references orders (id) on delete cascade,
  listing_id     uuid not null references listings (id),
  qty            integer not null check (qty > 0),
  price          integer not null,
  original_price integer not null,
  primary key (order_id, listing_id)
);

-- Live rider position (the tracking map subscribes to this).
create table rider_locations (
  rider_id   uuid primary key references profiles (id) on delete cascade,
  lat        double precision not null,
  lng        double precision not null,
  updated_at timestamptz not null default now()
);

-- ---------- donations to NGOs ----------
create table ngo_orders (
  id           uuid primary key default gen_random_uuid(),
  ngo_name     text not null,
  area         text,
  mission      text,
  vendor_id    uuid not null references vendors (id),
  ordered      text not null,                    -- what the NGO already ordered and pays for
  paid_meals   integer not null,
  want_extra   integer not null,                 -- extra meals the NGO could use
  pickup_start time,
  pickup_end   time,
  created_at   timestamptz not null default now()
);

create table donations (
  id          text primary key default ('DON-' || upper(substr(md5(random()::text), 1, 5))),
  donor_id    uuid not null references profiles (id),
  ngo_order_id uuid not null references ngo_orders (id),
  meals       integer not null check (meals > 0),
  total       integer not null,
  note        text,
  status      donation_status not null default 'confirmed',
  created_at  timestamptz not null default now()
);

create table donation_items (
  donation_id text not null references donations (id) on delete cascade,
  listing_id  uuid not null references listings (id),
  qty         integer not null check (qty > 0),
  price       integer not null,
  primary key (donation_id, listing_id)
);

-- ---------- support ----------
create table reports (
  id         text primary key default ('HLP-' || upper(substr(md5(random()::text), 1, 5))),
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
-- Money-critical logic lives in the database, so two people can never
-- claim the same last portion (the PRD's "no overselling" rule).
-- =====================================================================

-- Place one order for one restaurant. items = [{ "listing_id": "...", "qty": 2 }]
create or replace function place_order(
  p_vendor_id uuid, p_items jsonb, p_mode order_mode, p_deliver_to jsonb default null, p_payment text default 'Cash'
) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_order_id text;
  v_item     jsonb;
  v_listing  listings%rowtype;
  v_total    integer := 0;
  v_savings  integer := 0;
  v_fee      integer := case when p_mode = 'delivery' then 29 else 0 end;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;

  insert into orders (customer_id, vendor_id, mode, deliver_to, payment, delivery_fee, total, status_times)
  values (auth.uid(), p_vendor_id, p_mode, p_deliver_to, p_payment, v_fee, 0, jsonb_build_object('placed', now()))
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    -- Lock the row so concurrent buyers queue up here.
    select * into v_listing from listings
      where id = (v_item ->> 'listing_id')::uuid and vendor_id = p_vendor_id and status = 'active'
      for update;
    if not found then raise exception 'item unavailable'; end if;
    if v_listing.stock < (v_item ->> 'qty')::int then raise exception 'not enough stock for %', v_listing.name; end if;

    update listings set stock = stock - (v_item ->> 'qty')::int,
                        status = case when stock - (v_item ->> 'qty')::int = 0 then 'sold_out' else status end
      where id = v_listing.id;

    insert into order_items (order_id, listing_id, qty, price, original_price)
      values (v_order_id, v_listing.id, (v_item ->> 'qty')::int, v_listing.price, v_listing.original_price);

    v_total   := v_total   + v_listing.price * (v_item ->> 'qty')::int;
    v_savings := v_savings + (v_listing.original_price - v_listing.price) * (v_item ->> 'qty')::int;
  end loop;

  update orders set total = v_total + v_fee, savings = v_savings where id = v_order_id;
  return v_order_id;
end $$;

-- Move an order forward. Vendors drive the kitchen steps, riders the delivery steps,
-- customers can only cancel before pickup. Cancelling gives the stock back.
create or replace function set_order_status(p_order_id text, p_status order_status) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
  r user_role := current_role_name();
begin
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'no such order'; end if;

  if p_status = 'cancelled' then
    if not ((r = 'customer' and o.customer_id = auth.uid() and o.status in ('placed', 'preparing', 'ready', 'rider_to_restaurant'))
         or (r = 'vendor' and exists (select 1 from vendors v where v.id = o.vendor_id and v.owner_id = auth.uid()))) then
      raise exception 'not allowed';
    end if;
    update listings l set stock = l.stock + oi.qty, status = 'active'
      from order_items oi where oi.order_id = o.id and oi.listing_id = l.id;
  elsif p_status in ('preparing', 'ready') then
    if not (r = 'vendor' and exists (select 1 from vendors v where v.id = o.vendor_id and v.owner_id = auth.uid())) then
      raise exception 'only the restaurant can do this';
    end if;
  elsif p_status in ('rider_to_restaurant', 'picked_up', 'on_the_way') then
    if r <> 'rider' then raise exception 'only a rider can do this'; end if;
    if p_status = 'rider_to_restaurant' then o.rider_id := auth.uid(); end if;
    if o.rider_id is distinct from auth.uid() then raise exception 'not your delivery'; end if;
  elsif p_status = 'collected' then
    if not (r in ('vendor', 'rider')) then raise exception 'not allowed'; end if;
  end if;

  update orders set status = p_status, rider_id = coalesce(o.rider_id, rider_id),
                    status_times = status_times || jsonb_build_object(p_status::text, now())
    where id = p_order_id;
end $$;

-- =====================================================================
-- Row-level security: every table is locked down, then opened up on purpose.
-- =====================================================================
alter table profiles        enable row level security;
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

-- Anyone (even signed out) can browse restaurants, listings and NGO orders.
create policy "public read vendors"   on vendors   for select using (true);
create policy "public read listings"  on listings  for select using (true);
create policy "public read ngo orders" on ngo_orders for select using (true);

-- Vendors manage only their own restaurant and listings.
create policy "vendor edits own vendor" on vendors for update using (owner_id = auth.uid());
create policy "vendor manages own listings" on listings for all
  using (exists (select 1 from vendors v where v.id = vendor_id and v.owner_id = auth.uid()))
  with check (exists (select 1 from vendors v where v.id = vendor_id and v.owner_id = auth.uid()));

-- People see and edit their own profile and addresses.
create policy "own profile"   on profiles  for select using (id = auth.uid());
create policy "update profile" on profiles for update using (id = auth.uid()) with check (id = auth.uid() and role = (select role from profiles where id = auth.uid()));
create policy "own addresses" on addresses for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own saved"     on saved_items for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Orders: the customer, the restaurant's owner, the assigned rider, and any rider looking for work.
-- (Writes go through place_order / set_order_status, not direct updates.)
create policy "read own orders" on orders for select using (
  customer_id = auth.uid()
  or rider_id = auth.uid()
  or exists (select 1 from vendors v where v.id = vendor_id and v.owner_id = auth.uid())
  or (current_role_name() = 'rider' and mode = 'delivery' and rider_id is null and status in ('preparing', 'ready'))
);
create policy "read own order items" on order_items for select using (
  exists (select 1 from orders o where o.id = order_id)   -- inherits the policy above
);

-- Riders publish their own position; the customer of that rider's active order can read it.
create policy "rider writes own location" on rider_locations for all
  using (rider_id = auth.uid()) with check (rider_id = auth.uid());
create policy "customer reads their rider location" on rider_locations for select using (
  exists (select 1 from orders o where o.rider_id = rider_locations.rider_id
          and o.customer_id = auth.uid() and o.status in ('rider_to_restaurant', 'picked_up', 'on_the_way'))
);

-- Donations and support tickets belong to the person who made them.
create policy "own donations"      on donations      for select using (donor_id = auth.uid());
create policy "own donation items" on donation_items for select using (exists (select 1 from donations d where d.id = donation_id));
create policy "own reports read"   on reports for select using (user_id = auth.uid());
create policy "own reports write"  on reports for insert with check (user_id = auth.uid());

-- Live updates (the tracking screen and the vendor/rider dashboards use these).
alter publication supabase_realtime add table orders;
alter publication supabase_realtime add table rider_locations;
alter publication supabase_realtime add table listings;

-- TODO before launch:
--   * a donate() function mirroring place_order (lock listings, cap at the NGO's remaining need)
--   * seed data: the sample vendors, listings and NGO orders from dobara/lib/data.ts
--   * Storage bucket "food" for listing photos
--   * an admin-only way to promote a user to vendor or rider
