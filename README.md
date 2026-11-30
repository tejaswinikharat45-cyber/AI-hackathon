# Dobara: Good Food. Again.

A hyperlocal marketplace that connects restaurants, bakeries and cafes with nearby customers and NGOs, so edible surplus food is sold at a discount (or donated) instead of being thrown away.

Built for a hackathon. Product brief: *Food Rescue Marketplace, MVP v1.0*.

## What's here

| Path | What it is |
|---|---|
| [`dobara/`](dobara) | **Customer app**: Next.js 16, React 19, Tailwind 4. Browse restaurants, order for pickup or delivery, track a delivery on a map (mock), donate meals to NGOs. |
| [`supabase/schema.sql`](supabase/schema.sql) | Starting database schema (tables, row-level security, order and donation functions) for connecting all three apps to Supabase. |
| [`docs/SUPABASE.md`](docs/SUPABASE.md) | How to connect the customer, vendor and rider apps to one Supabase project. |

Planned next: **vendor app** (list surplus, confirm orders, see impact) and **rider app** (accept and deliver orders).

## Run the customer app

```bash
cd dobara
npm install
npm run dev        # http://localhost:3000
```

Production build: `npm run build && npm start`.

## Current state (read this first)

- All data is **demo data kept in the browser** (`localStorage`). Nothing is shared between devices yet. That layer lives in `dobara/lib/store.tsx` and is meant to be swapped for Supabase. See `docs/SUPABASE.md`.
- Payments are **not real**: cash on pickup or delivery, and a "demo" donation payment. No money moves.
- The delivery map and rider are a **front-end mock-up**.
- NGO orders, reviews and the rider are **sample data**.
- Some food photos came from stock/blog sources and include watermarks. Replace them before any public launch.

## Screens (customer app)

Splash, Home, Restaurant, Food details, Cart, Checkout (pickup / delivery), Orders, Track Order (map), Order Delivered, Donate, Profile, Saved, Help, Select a location, All categories.
Layouts adapt to phone, tablet and desktop.
