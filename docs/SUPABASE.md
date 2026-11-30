# Connecting Dobara to Supabase (customer + vendor + rider apps)

Short version: **all three apps talk to the same Supabase project.** Supabase is the shared memory. When a customer places an order, the vendor's screen and the rider's screen see it within a second, on whatever device they're using.

```
 Customer app ─┐                       ┌─ Postgres tables (orders, listings, ...)
 Vendor app  ──┼── supabase-js ──────► ├─ Auth (who are you, and what role)
 Rider app   ──┘   (same URL + key)    ├─ Realtime (live order + rider updates)
                                       └─ Storage (food photos)
```

Today the customer app keeps everything in the browser (`dobara/lib/store.tsx`, `localStorage`), so nothing is shared. Connecting Supabase replaces that one file's internals; the screens barely change.

## 1. Create the project (about 10 minutes)

1. Sign up at supabase.com and create a **New project** (pick the Mumbai region for India). Save the database password somewhere safe.
2. Open **SQL Editor**, paste all of [`supabase/schema.sql`](../supabase/schema.sql) and run it. This creates the tables, the "can't oversell" order function, the security rules and the realtime feeds. (It hasn't been run against a live project yet. If it reports an error, send it to me.)
3. **Authentication → Providers:** turn on Email (and Phone/OTP if you want it). For a demo, switch off "Confirm email" so test accounts work instantly.
4. **Storage:** create a public bucket called `food` and upload the photos from `dobara/public/food`. Save the public URLs into `listings.image_url`.
5. **Project Settings → API:** copy the **Project URL** and the **anon public key**.

## 2. Give each app the keys

The customer app (Next.js) gets a file called `.env.local` (it is git-ignored, never commit it). The plain HTML apps use the config file shown in step 3 instead:

```
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...   # the anon/public key
```

- The **anon key is safe in a front end.** It only does what the row-level security rules allow.
- The **service_role key is NOT safe.** Never put it in any app or in GitHub. It bypasses all security.
- On Vercel, add the same two variables under Project → Settings → Environment Variables.

Install the client once per app: `npm install @supabase/supabase-js`.

## 3. How three apps on different devices fit together

The three front ends already exist in this repository as separate apps, so keep them separate and point all three at the **same Supabase project**:

| App | Where it lives | Role in Supabase | Built with |
|---|---|---|---|
| Customer app | `dobara/` | `customer` | Next.js (npm) |
| Restaurant portal | repo root: `index.html`, `js/`, `css/`, `data/` | `vendor` | plain HTML/JS, mock data in `localStorage` and `data/*.json` |
| NGO page | `ngo.html` | `ngo` | plain HTML/JS |
| Delivery partner app | `deliver/` | `rider` | plain HTML/JS, mock data in `localStorage` |

The apps run on different devices (a customer's phone, a restaurant's tablet, a rider's phone), and each one just needs the Supabase URL and anon key. The database, the security rules and the keys are the same for all of them.

**How each kind of app connects**

- **Customer app (Next.js):** `npm install @supabase/supabase-js`, keys in `dobara/.env.local` (see step 2).
- **The plain HTML apps:** no build step needed. Create one small file in each app, for example `js/supabase-config.js`:

  ```js
  import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
  export const supabase = createClient(
    'https://YOUR-PROJECT.supabase.co',
    'YOUR-ANON-PUBLIC-KEY'            // the anon key is meant to be public
  );
  ```

  and load your scripts as `<script type="module">`. Pin the library version before launch.
- Where the plain apps keep mock data in `localStorage` or `data/*.json` (listings, store, support tickets), replace those reads and writes with `supabase.from(...)` calls. The table for each is in `supabase/schema.sql`.

Sign-in: customers use Supabase Auth; the restaurant and rider apps sign in with accounts whose `role` in `profiles` is `vendor` or `rider`. The mock OTP sign-in in `deliver/` is replaced by Supabase phone/email auth.

## 4. What each app does with the data

| | Reads | Writes (through) |
|---|---|---|
| **Customer** | listings, vendors, their own orders, their rider's live location | `place_order()`, cancel via `set_order_status()`, donations, reports, addresses |
| **Vendor** | their own listings and incoming orders (live) | create/edit/pause listings, `set_order_status()` → preparing / ready |
| **Rider** | delivery orders waiting for a rider, their own deliveries | `set_order_status()` → rider heading / picked up / on the way / delivered, their location into `rider_locations` |

Live updates use Supabase **Realtime**: the tracking screen subscribes to its own order row and to the rider's `rider_locations` row, so the demo buttons ("Demo: Rider picks up the order") become real events fired from the rider app.

## 5. Where the current code changes

Everything the screens use goes through `useStore()` in `dobara/lib/store.tsx`. Swap its functions one at a time:

| Today (browser) | Becomes (Supabase) |
|---|---|
| `LISTINGS`, `VENDORS` in `lib/data.ts` | `supabase.from('listings').select('*, vendors(*)')` |
| `placeOrder()` | `supabase.rpc('place_order', { p_vendor_id, p_items, p_mode, p_deliver_to })` |
| `setStatus()` (demo buttons) | `supabase.rpc('set_order_status', ...)`, called by the vendor/rider apps |
| `orders` | `from('orders').select('*, order_items(*)')` + a realtime subscription |
| `donate()` | a `donate()` function like `place_order` (listed as TODO in the schema) |
| `saved`, `addresses`, `reports`, `vegMode`, `name` | `saved_items`, `addresses`, `reports`, `profiles` |
| `cart`, `location` | stay in the browser (they're per-device and temporary) |

Sign-in is new: add a login screen (Supabase Auth) before ordering. Browsing can stay open to signed-out visitors.

## 6. Order of work I'd suggest

1. Run the schema, add 3 demo accounts (customer, vendor, rider) and set the roles in the `profiles` table.
2. Seed the sample vendors, listings and NGO orders from `lib/data.ts`.
3. Customer app: read listings from Supabase, add login, wire `place_order`. (Now orders exist for real.)
4. Vendor screens: incoming-orders list with "Start preparing" and "Ready", plus create-listing.
5. Rider screens: available deliveries, "Pick up", "On the way", "Delivered", and a location update every few seconds.
6. Customer tracking screen: subscribe to the order and rider location.

## 7. Things to watch

- **Security rules (RLS) are the real lock.** Anyone can see the anon key in the browser, so the rules in `schema.sql` are what stop a customer from marking their own order delivered. Test them with the demo accounts.
- **Stock safety:** the database function locks the listing row, so two customers can't both buy the last portion.
- **Phone numbers and addresses are personal data.** Only store what you need, and keep it behind the rules above.
- **Payments:** none are real yet. Adding real payments (UPI/cards) is a separate step with its own provider and legal requirements.
- **Photos:** a few current photos have stock-site watermarks. Replace before launch.
