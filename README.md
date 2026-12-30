# VitalDrop — Blood Donation Application (Server API)

Express + TypeScript + MongoDB REST API powering the **VitalDrop** blood donation platform.

- **Live API URL:** https://vital-drop-server.vercel.app
- **Live Client URL:** https://vital-dropp.vercel.app

## Purpose
Provides secure JWT-authenticated APIs (verified against Better Auth JWKS), role-based authorization (`admin`, `volunteer`, `donor`), atomic donation workflow transitions, dual payment gateway integration (**SSLCommerz** + **Stripe**), dashboard analytics aggregations, and an AI blood donation assistant endpoint.

## API Endpoints
- **Root & Health:** `GET /`, `GET /api/health`
- **Contact:** `POST /api/contact`
- **Donation Requests:**
  - `GET /api/requests/public` (pending only)
  - `GET /api/requests/my` (authenticated user's requests with filter & pagination)
  - `GET /api/requests/all` (admin/volunteer with filter & pagination)
  - `POST /api/requests` (active users only)
  - `GET /api/requests/:id` (phone-gated to owner, staff, or accepted donor)
  - `PATCH /api/requests/:id` (owner/admin edit)
  - `PATCH /api/requests/:id/donate` (atomic `pending` → `inprogress`, self-donation blocked)
  - `PATCH /api/requests/:id/status` (strict state machine; updates donor `lastDonationDate` on `done`)
  - `DELETE /api/requests/:id` (owner/admin delete)
- **Users & Profile:** `GET /api/users/profile`, `PATCH /api/users/profile`
- **Admin:** `GET /api/admin/users`, `PATCH /api/admin/users/:id/status`, `PATCH /api/admin/users/:id/role`
- **Donor Search:** `GET /api/donors/search` (active donors only, safe projection, 90-day eligibility)
- **Dashboard Stats:** `GET /api/dashboard/stats` (counts + daily/weekly/monthly request aggregations)
- **Funding (SSLCommerz + Stripe):**
  - `GET /api/fundings` (paginated completed records + total sum)
  - `POST /api/fundings/create-payment` (initiates Stripe Checkout or SSLCommerz session)
  - `GET /api/fundings/stripe/verify` (idempotent Stripe verification)
  - `POST /api/fundings/sslcommerz/success`, `/fail`, `/cancel`, `/ipn`
- **AI Chatbot:** `POST /api/chat` (Gemini API with built-in fallback & mandatory medical disclaimer)

## Tech Stack & Key npm Packages
- `express`, `typescript`, `cors`, `dotenv`
- `mongodb` (native driver)
- `jose` (JWKS JWT verification)
- `stripe` (Stripe Checkout SDK)
- Native `fetch` for SSLCommerz and Gemini API

## Environment Variables (`.env` — keys only)
```env
PORT=5000
MONGODB_URI=
DB_NAME=vitaldrop
CLIENT_URL=http://localhost:3000
SERVER_URL=http://localhost:5000
BETTER_AUTH_URL=http://localhost:3000
STRIPE_SECRET_KEY=
SSLC_STORE_ID=
SSLC_STORE_PASS=
SSLC_IS_LIVE=false
GEMINI_API_KEY=
```

## Local Development & Seeding
```powershell
npm install
npm run dev
```

Seed realistic Bangladesh sample data (optional role promotion for real registered accounts):
```powershell
$env:SEED_ADMIN_EMAIL="your-admin-email@example.com"; $env:SEED_VOLUNTEER_EMAIL="your-volunteer-email@example.com"; npx tsx src/scripts/seed.ts
```

## Production Build
```powershell
npx tsc --noEmit; npm run build
```