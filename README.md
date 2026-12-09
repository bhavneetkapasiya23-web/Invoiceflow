# InvoiceFlow — GST-Aware SaaS Invoice & Billing System

InvoiceFlow is a full-stack SaaS billing platform built for Indian freelancers and small businesses. It handles client management, India-specific GST calculations (**CGST + SGST** vs **IGST**), transactional sequential invoice numbering, PDF generation, email delivery, public Stripe-payable invoice links, idempotent webhooks, recurring billing schedules, overdue reminders, revenue analytics, and LLM-assisted invoice drafting.

> [!NOTE]
> **GST Disclaimer:** InvoiceFlow uses a simplified GST model for billing demonstration purposes. For production tax filing, e-invoicing (IRN), HSN/SAC compliance, and reverse-charge rules, please consult a qualified Chartered Accountant (CA).

---

## Screenshots

| Dashboard & Revenue Analytics | Invoice Editor (Live GST + AI Draft) | Public Payable Invoice |
| --- | --- | --- |
| _Add screenshot: `docs/dashboard.png`_ | _Add screenshot: `docs/editor.png`_ | _Add screenshot: `docs/public-pay.png`_ |

---

## Key Features

- **Authentication & Business Profile:** JWT access tokens (`15m`) + `httpOnly` refresh cookies (`7d`), `bcrypt` password hashing, GSTIN regex validation, Indian state selection, and customizable invoice prefixes.
- **Client Management:** Scoped per-user CRUD, search, pagination, and `409 Conflict` guard preventing deletion of clients linked to existing invoices.
- **GST-Ready Invoice Engine:**
  - Server-side calculation in **integer paise** (zero floating-point drift).
  - Automatic intra-state (`CGST + SGST`) vs inter-state (`IGST`) tax splitting.
  - Transactional per-user sequential numbering (`INV-2026-0001`).
  - Immutable once sent (only `DRAFT` invoices are editable).
- **PDF Generation & Email Delivery:** PDFKit invoices with Indian digit grouping (`₹1,23,456.00`), tax breakup, `PAID`/`VOID` watermarks, and Nodemailer delivery (auto-Ethereal in dev, SMTP/Resend in production).
- **Public Payable Links & Stripe Webhooks:** Unguessable `publicToken` page with Stripe Checkout redirect, raw-body webhook signature verification, `StripeEvent` idempotency table, and manual cash/UPI/bank-transfer partial payment recording.
- **Automated Jobs (`node-cron`):** Daily overdue status transitions + 3-day throttled reminder emails, and hourly row-locked recurring invoice generation.
- **Dashboard Analytics:** Prisma `groupBy` + SQL `DATE_TRUNC` monthly revenue series, top clients, and date-range filtering rendered with Recharts.
- **AI Assistant (OpenRouter):** Natural-language `POST /ai/invoice-draft` with fuzzy client matching (pre-fills `DRAFT` only) and `POST /ai/reminder-draft` with `friendly`/`firm` tones.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form + Zod, Recharts, Axios
- **Backend:** Node.js, Express, TypeScript, Zod, Helmet, Express Rate Limit
- **Database:** PostgreSQL (Neon) + Prisma ORM
- **Payments, PDF, Email, Jobs, AI:** Stripe Checkout & Webhooks, PDFKit, Nodemailer, `node-cron`, OpenRouter API
- **Testing & DevOps:** Vitest, Supertest, Docker Compose, GitHub Actions

---

## Architecture Diagram

```mermaid
flowchart LR
  ClientApp["React + Vite Client"] -->|"REST JSON + Cookies"| API["Express + TypeScript API"]
  API -->|"Prisma ORM"| DB["PostgreSQL (Neon)"]
  API -->|"Checkout Sessions"| Stripe["Stripe API"]
  Stripe -->|"POST /webhooks/stripe (raw)"| API
  API -->|"PDFKit Buffer + SMTP"| Mail["Nodemailer / Ethereal / Resend"]
  API -->|"JSON Prompts"| AI["OpenRouter LLM API"]
  Cron["node-cron Jobs (Overdue + Recurring)"] --> API
  Cron --> DB
```

## Invoice Status State Machine

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> SENT: Send Invoice
  DRAFT --> VOID: Cancel Draft
  SENT --> PARTIALLY_PAID: Partial Payment
  SENT --> PAID: Full Payment
  SENT --> OVERDUE: Cron (past dueDate)
  SENT --> VOID: Cancel Sent
  PARTIALLY_PAID --> PARTIALLY_PAID: Partial Payment
  PARTIALLY_PAID --> PAID: Final Payment
  PARTIALLY_PAID --> OVERDUE: Cron (past dueDate)
  OVERDUE --> PARTIALLY_PAID: Partial Payment
  OVERDUE --> PAID: Full Payment
```

---

## GST Calculation & Rounding Rule

1. Every monetary value is stored and computed in **integer paise** (`₹100.00` = `10000` paise).
2. For each line item:
   - `taxable = quantity * rate - discount`
   - `taxAmount = Math.round((taxable * gstRate) / 100)` *(round each line item to integer paise first, then sum)*.
3. **Intra-state** (`business.state === client.state`, case-insensitive):
   - `cgst = Math.floor(taxTotal / 2)`, `sgst = taxTotal - cgst`, `igst = 0`.
4. **Inter-state** (`business.state !== client.state` or either unset):
   - `igst = taxTotal`, `cgst = 0`, `sgst = 0`.

**Worked Example:**
- Business in `Uttar Pradesh`, Client in `Uttar Pradesh`
- Line 1: `5 × ₹1,000.00` (`100000` paise), discount `₹0`, GST `18%` → `taxable = 500000`, `taxAmount = 90000`
- `CGST = ₹450.00` (`45000`), `SGST = ₹450.00` (`45000`), `Grand Total = ₹5,900.00` (`590000` paise).

---

## Local Setup

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Variables
Copy `.env.example` in both `server/` and `client/`:
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```
Update `DATABASE_URL` in `server/.env` to your Neon or local PostgreSQL connection string.

### 3. Database Migration & Seed
```bash
cd server
npx prisma generate
npx prisma migrate dev --name init
npm run prisma:seed
```
Demo account seeded: `demo@invoiceflow.in` / `Demo@1234` (4 clients + 8 invoices across all statuses).

### 4. Run Dev Servers
```bash
# Terminal 1
npm run dev:server

# Terminal 2
npm run dev:client
```

### 5. Docker Compose (Optional)
```bash
docker compose up --build
```

---

## Environment Variables

| Variable | Location | Description |
| --- | --- | --- |
| `PORT` | `server/.env` | Express server port (default `4000`) |
| `NODE_ENV` | `server/.env` | `development` or `production` |
| `DATABASE_URL` | `server/.env` | PostgreSQL connection string |
| `JWT_ACCESS_SECRET` | `server/.env` | Secret for signing 15m access JWTs |
| `JWT_REFRESH_SECRET` | `server/.env` | Secret for signing 7d refresh JWTs |
| `CLIENT_URL` | `server/.env` | Allowed CORS origin(s) for frontend |
| `PUBLIC_APP_URL` | `server/.env` | Base URL used in email payment links & Stripe redirects |
| `STRIPE_SECRET_KEY` | `server/.env` | Stripe secret key (`sk_test_...`) |
| `STRIPE_WEBHOOK_SECRET` | `server/.env` | Stripe webhook signing secret (`whsec_...`) |
| `SMTP_HOST` / `PORT` / `USER` / `PASS` / `FROM` | `server/.env` | SMTP settings (leave blank in dev to use Ethereal) |
| `OPENROUTER_API_KEY` | `server/.env` | OpenRouter API key for AI drafting |
| `OPENROUTER_MODEL` | `server/.env` | Model ID (default `openai/gpt-4o-mini`) |
| `ENABLE_CRON` | `server/.env` | Set `true` on persistent backend server |
| `VITE_API_URL` | `client/.env` | Backend API base URL |

---

## API Summary

- **Health:** `GET /health`
- **Auth & Profile:** `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `PATCH /me/business`
- **Clients:** `GET /clients`, `POST /clients`, `GET /clients/:id`, `PATCH /clients/:id`, `DELETE /clients/:id`
- **Invoices:** `GET /invoices`, `POST /invoices`, `GET /invoices/:id`, `PATCH /invoices/:id`, `POST /invoices/:id/send`, `POST /invoices/:id/void`, `GET /invoices/:id/pdf`, `POST /invoices/:id/record-payment`
- **Public:** `GET /public/invoices/:token`, `POST /public/invoices/:token/pay`, `GET /public/invoices/:token/pdf`
- **Recurring:** `GET /recurring`, `POST /recurring`, `PATCH /recurring/:id`, `POST /recurring/:id/pause`, `POST /recurring/:id/resume`
- **Dashboard:** `GET /dashboard/summary`, `GET /dashboard/revenue-by-month`, `GET /dashboard/top-clients`
- **Webhooks:** `POST /webhooks/stripe`
- **AI:** `POST /ai/invoice-draft`, `POST /ai/reminder-draft`

---

## Testing

```bash
cd server
npm test
npm run test:coverage
```
Covers GST edge cases, invoice state transitions, concurrent sequential numbering, IDOR isolation, email send flow, Stripe webhook idempotency, partial payments, overdue job, and recurring job.

---

## Design Decisions

- **Integer Money (Paise):** Avoids IEEE-754 floating-point rounding bugs (`0.1 + 0.2 !== 0.3`).
- **Server-Side Totals:** Client previews are informational only; the server recomputes line taxable values, GST split, and grand total on every create/update.
- **Transactional Invoice Numbering:** Increments `User.nextInvoiceSeq` inside the same Prisma transaction as invoice creation, preventing duplicate numbers under concurrent requests.
- **Idempotent Webhooks:** Records processed `StripeEvent.id` in the same transaction as `Payment` creation and `Invoice` status update so Stripe retries never double-credit an invoice.
- **Persistent Node Server for Cron:** `node-cron` schedules require a persistent server (Render/Railway) rather than serverless functions.

---

## Production Deployment Checklist (Render + Vercel + Neon)

1. **Neon PostgreSQL:** Provision DB and run `npx prisma migrate deploy`.
2. **Render / Railway (Backend):**
   - Set `NODE_ENV=production`, `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CLIENT_URL=https://your-app.vercel.app`, `PUBLIC_APP_URL=https://your-app.vercel.app`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SMTP_*`, `OPENROUTER_API_KEY`, `ENABLE_CRON=true`.
   - Note: In production (`NODE_ENV=production`), refresh cookies automatically use `SameSite=None; Secure; HttpOnly` for cross-site Vercel → Render auth, and `app.set('trust proxy', 1)` is enabled for rate limiters.
3. **Stripe Webhook:** Register `https://your-api.onrender.com/webhooks/stripe` listening to `checkout.session.completed` and copy its signing secret to `STRIPE_WEBHOOK_SECRET`.
4. **Vercel (Frontend):** Set Root Directory to `client`, `VITE_API_URL=https://your-api.onrender.com`, and deploy. Add `client/vercel.json` or SPA rewrite if needed.
