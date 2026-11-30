# Dobara

**Good food. Second chances.** A food-rescue platform prototype. Frontend only, using mock data. There is no backend.

## What's inside

| Path | What it is |
|---|---|
| `index.html`, `css/`, `js/`, `data/`, `assets/` | Restaurant partner portal |
| `deliver/` | Delivery partner platform: onboarding, approval status, and the operational app (Home, My Orders, Earnings, Help & Support, Profile, Settings, Notifications) |

## Run it

No build step. Serve the folder with any static server and open the pages:

```
npx http-server -p 8123
```

- Restaurant portal: `http://localhost:8123/`
- Delivery partner app: `http://localhost:8123/deliver/index.html?dev=1`

Opening `deliver/index.html` directly from disk also works in most browsers.

## Delivery partner demo

- Click **Demo controls** on the landing page to open a sample applicant (the approved one is Farhan Qureshi).
- Or sign in with mobile `9876500005` and the mock OTP `123456`.
- Developer controls (demo orders, earnings, payouts, support tickets) appear only on localhost or with `?dev=1`.
- Real users start with empty Orders, Earnings and Support.

## Supabase (delivery partner data)

Partner accounts, onboarding applications, orders, earnings, payouts and support tickets sync to Supabase (`js/dp-cloud.js`). The app still works from `localStorage` first, so it keeps running if Supabase is unreachable. Add `?nocloud=1` to the URL to turn syncing off.

Tables, all prefixed `dp_` so the customer app's tables are untouched: `dp_accounts`, `dp_orders`, `dp_payouts`, `dp_tickets`. Only the public browser (anon) key is in the code. Never commit a secret or `service_role` key.

**Prototype security note:** sign-in is a mock OTP, so the database policies let the anon role read and write the `dp_` tables. Use fictional data only until real Supabase Auth is added and the policies are tightened to `auth.uid()`.

## What is mocked

Sign-in and OTP, document uploads, application review, orders, earnings, payouts and support tickets. Everything is stored in the browser (`localStorage`). Passwords and file contents are never stored.

## Needs real data or a backend

Official contact details and emergency information, payout rules and earnings formula, the Dobara logo file for the delivery app (a text wordmark is used for now), and real authentication, storage and support systems.

## Customer app (`dobara/`)

The customer-facing app: browse restaurants, order for pickup or delivery, track a delivery on a map (mock), and donate meals to NGOs. Built with Next.js 16, React 19 and Tailwind 4; layouts adapt to phone, tablet and desktop.

```
cd dobara
npm install
npm run dev        # http://localhost:3000
```

Like the other apps it uses **mock data in the browser** (`dobara/lib/store.tsx`). Payments, the delivery map and the NGO orders are demos.

## The three apps and Supabase

| App | Where | Role |
|---|---|---|
| Customer app | `dobara/` | `customer` |
| Restaurant partner portal | `index.html`, `js/`, `css/`, `data/` | `vendor` |
| NGO page | `ngo.html` | `ngo` |
| Delivery partner app | `deliver/` | `rider` |

To connect all of them to one shared Supabase project, see [`docs/SUPABASE.md`](docs/SUPABASE.md) and the starting schema in [`supabase/schema.sql`](supabase/schema.sql) (not yet run against a live project).