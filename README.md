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

## What is mocked

Sign-in and OTP, document uploads, application review, orders, earnings, payouts and support tickets. Everything is stored in the browser (`localStorage`). Passwords and file contents are never stored.

## Needs real data or a backend

Official contact details and emergency information, payout rules and earnings formula, the Dobara logo file for the delivery app (a text wordmark is used for now), and real authentication, storage and support systems.
