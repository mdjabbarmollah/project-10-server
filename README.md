# BloodBondhu — Server

**Purpose:** REST API for the BloodBondhu blood donation platform. Handles users, donation requests, funding, AI chatbot, ImageBB avatar uploads and Stripe payments.

**Live URL:** https://project-10-client.vercel.app (API: https://project-10-server-nu.vercel.app)

**Tech stack:** Express.js, TypeScript, MongoDB (Mongoose), BetterAuth + MongoDB adapter, JWT with role-based access control, Stripe, modular folder pattern.

**npm packages:** `express`, `mongoose`, `better-auth`, `mongodb`, `jsonwebtoken`, `cors`, `dotenv`, `stripe`; dev tools: `typescript`, `tsx`, `@types/*`.

## Key features
- BetterAuth email/password registration and login, JWT-secured private APIs with role-based access control.
- Donation request CRUD, public pending list, status workflow and donor assignment.
- Donor search by blood group, district and upazila.
- Admin user management (block/unblock, make volunteer/admin) and dashboard statistics.
- Community funding with Stripe Checkout, webhook and funding records.
- AI-powered blood donation chatbot with Gemini and a built-in knowledge fallback.
- ImageBB avatar upload.

## Modules
| Module | Base path | Description |
|---|---|---|
| auth | `/api/auth` | BetterAuth endpoints + JWT register/login wrappers |
| users | `/api/users` | user listing, role/status management, donor search, stats |
| donations | `/api/donations` | CRUD + status transitions + public pending list |
| fundings | `/api/fundings` | community contributions |
| ai | `/api/ai` | AI-powered donation chatbot |
| upload | `/api/upload` | ImageBB avatar upload |
| funding | `/api/funding` | Hosted Checkout session, session verify, records & total |
| payments | `/api/payments` | Stripe webhook (idempotent funding record) |

## Setup
```bash
cp .env.example .env     # fill in real credentials
npm install
npm run dev              # tsx watch
npm run build && npm start
```

## Environment variables
See `.env.example`. All credentials (MongoDB, JWT, BetterAuth, ImageBB, AI, Stripe) are read from environment variables — never hardcoded.

## Status workflow

`pending -> inprogress -> done | canceled`. Invalid transitions (and any change from a final status) are rejected by the API. Admin and Volunteer can move statuses on all requests: they can set `pending -> inprogress`, `pending -> canceled`, `inprogress -> done` and `inprogress -> canceled`. A manager status update changes the status only and does not assign a donor. Donors can mark their own in-progress requests done or canceled, and a donor confirms a pending request through the Donate action on the request details page (adds donor name and email and moves `pending -> inprogress`). Delete is destructive and remains restricted to owners and admins.

## Roles
- **donor** — register, create/respond to requests, manage own profile and requests
- **volunteer** — view all requests and update statuses only
- **admin** — full access including user role/block management and statistics

Demo admin can also be created by editing a user's `role` field directly in MongoDB.

## Seeded account credentials

| Role | Email | Password |
|---|---|---|
| Donor | donor@bloodbondhu.demo | fahad123 |
| Volunteer | volunteer@bloodbondhu.demo | fahad123 |
| Admin | admin@bloodbondhu.demo | fahad123 |
| Donor | sabbir@example.com | fahad123 |

`npm run seed` uses `SEED_PASSWORD` (default `fahad123`).

## Payments

- `POST /api/funding/create-checkout-session` — Stripe Checkout (`mode: payment`), returns `{ url }`
- `POST /api/funding/verify-session` — verifies the returning session and records it
- `GET /api/funding` — contribution records and total (BDT equivalent)
- `POST /api/payments/webhook` — idempotent; handles `checkout.session.completed`

For local webhook testing: `stripe listen --api-key <sk_test> --forward-to localhost:5000/api/payments/webhook --events checkout.session.completed`, then put the printed `whsec_...` into `STRIPE_WEBHOOK_SECRET`. For production, create a webhook endpoint in the Stripe Dashboard pointing at `<backend-url>/api/payments/webhook` and use its signing secret.
