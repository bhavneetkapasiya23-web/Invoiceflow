# InvoiceFlow — Project Context

This file captures the canonical architecture, rules, database schema, and API contract for **InvoiceFlow**. All implementation tasks must adhere strictly to these specifications.

## Core Engineering Rules
- TypeScript `strict` mode everywhere.
- Zod validation on all request inputs.
- Never hardcode secrets; read all secrets from `.env`.
- Store all money values as **integer paise** (never floating point).
- Put business logic in `services/` (not controllers).
- Keep functions small, focused, and well-tested.
- Every private query must be scoped by `userId` (no IDOR).
- Server is the source of truth for invoice totals, numbering, and status transitions.

---

## Tech Stack (Section 3)
- **Frontend:** React + TypeScript + Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form + Zod, Recharts, Axios
- **Backend:** Node.js + Express + TypeScript
- **Database:** PostgreSQL (Neon) + Prisma ORM
- **Auth:** JWT (access token 15m + refresh token 7d in `httpOnly` cookie), `bcrypt`
- **Payments:** Stripe Checkout + Webhooks (test mode)
- **PDF:** PDFKit
- **Email:** Nodemailer (Ethereal/Mailtrap in dev, Resend/SMTP in prod)
- **Jobs:** `node-cron`
- **AI:** OpenRouter API
- **Testing:** Vitest + Supertest
- **DevOps:** Docker, GitHub Actions
- **Deploy:** Frontend Vercel, Backend Render/Railway

---

## Invoice Status Flow (Section 5)
```
DRAFT -> SENT -> PARTIALLY_PAID -> PAID
SENT / PARTIALLY_PAID -> OVERDUE (cron when dueDate passes)
DRAFT / SENT -> VOID (cancel)
```
Rules:
1. Only `DRAFT` invoices can be edited. Once sent, numbers freeze so PDF and DB never mismatch.
2. Invoice number is generated at creation time inside a Prisma transaction (`(userId, number)` unique), not at send time.
3. Money is always stored as integer paise, never float.
4. All status transitions must go through `services/invoiceStateService.ts`.

---

## India GST Logic (Section 6)
- If business state and client state match (case-insensitive, trimmed): split tax equally into **CGST + SGST** (`cgst = Math.floor(tax / 2)`, `sgst = tax - cgst` when odd paise, so `cgst + sgst === tax`).
- If states differ (or either is unset): entire tax is **IGST**.
- Per line item:
  - `taxable = quantity * rate - discount` (in paise)
  - `taxAmount = Math.round((taxable * gstRate) / 100)`
- Rounding rule: Round each line item's tax to integer paise first, then sum across line items. Use this single rounding rule across the entire project.
- Invoice totals: `subtotal`, `discountTotal`, `cgst`, `sgst`, `igst`, `total` (in integer paise).
- Disclaimer: Simplified GST calculation for demo purposes; production tax filing/e-invoicing/HSN compliance should be verified with a Chartered Accountant.

---

## Database Schema (Section 7)
```prisma
enum InvoiceStatus {
  DRAFT
  SENT
  PARTIALLY_PAID
  PAID
  OVERDUE
  VOID
}

enum Frequency {
  WEEKLY
  MONTHLY
  QUARTERLY
  YEARLY
}

model User {
  id             String             @id @default(cuid())
  email          String             @unique
  passwordHash   String
  name           String
  businessName   String?
  gstin          String?
  address        String?
  state          String?
  logoUrl        String?
  invoicePrefix  String             @default("INV")
  nextInvoiceSeq Int                @default(1)
  createdAt      DateTime           @default(now())
  clients        Client[]
  invoices       Invoice[]
  recurring      RecurringInvoice[]
}

model Client {
  id        String             @id @default(cuid())
  userId    String
  user      User               @relation(fields: [userId], references: [id])
  name      String
  email     String
  gstin     String?
  address   String?
  state     String?
  invoices  Invoice[]
  recurring RecurringInvoice[]
  createdAt DateTime           @default(now())
}

model Invoice {
  id             String            @id @default(cuid())
  userId         String
  user           User              @relation(fields: [userId], references: [id])
  clientId       String
  client         Client            @relation(fields: [clientId], references: [id])
  number         String
  status         InvoiceStatus     @default(DRAFT)
  issueDate      DateTime
  dueDate        DateTime
  currency       String            @default("inr")
  subtotal       Int
  discountTotal  Int               @default(0)
  cgst           Int               @default(0)
  sgst           Int               @default(0)
  igst           Int               @default(0)
  total          Int
  amountPaid     Int               @default(0)
  notes          String?
  publicToken    String            @unique @default(cuid())
  sentAt         DateTime?
  paidAt         DateTime?
  lastReminderAt DateTime?
  recurringId    String?
  recurring      RecurringInvoice? @relation(fields: [recurringId], references: [id])
  items          InvoiceItem[]
  payments       Payment[]
  createdAt      DateTime          @default(now())

  @@unique([userId, number])
}

model InvoiceItem {
  id          String  @id @default(cuid())
  invoiceId   String
  invoice     Invoice @relation(fields: [invoiceId], references: [id], onDelete: Cascade)
  description String
  quantity    Int
  rate        Int
  discount    Int     @default(0)
  gstRate     Int
  taxable     Int
  taxAmount   Int
}

model Payment {
  id                    String   @id @default(cuid())
  invoiceId             String
  invoice               Invoice  @relation(fields: [invoiceId], references: [id])
  amount                Int
  method                String   @default("stripe")
  stripeSessionId       String?  @unique
  stripePaymentIntentId String?  @unique
  paidAt                DateTime @default(now())
}

model RecurringInvoice {
  id           String    @id @default(cuid())
  userId       String
  user         User      @relation(fields: [userId], references: [id])
  clientId     String
  client       Client    @relation(fields: [clientId], references: [id])
  frequency    Frequency
  nextRunAt    DateTime
  endsAt       DateTime?
  active       Boolean   @default(true)
  templateJson Json
  invoices     Invoice[]
}

model StripeEvent {
  id        String   @id
  type      String
  createdAt DateTime @default(now())
}
```

---

## API Endpoints (Section 8)
- **Health:** `GET /health`
- **Auth:** `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `PATCH /me/business`
- **Clients:** `GET /clients`, `POST /clients`, `GET /clients/:id`, `PATCH /clients/:id`, `DELETE /clients/:id`
- **Invoices:** `GET /invoices` (filter: `status`, `clientId`, `from`, `to`, `search`, `page`, `limit`), `POST /invoices`, `GET /invoices/:id`, `PATCH /invoices/:id`, `POST /invoices/:id/send`, `POST /invoices/:id/void`, `GET /invoices/:id/pdf`, `POST /invoices/:id/record-payment`
- **Public (token-based):** `GET /public/invoices/:token`, `POST /public/invoices/:token/pay`, `GET /public/invoices/:token/pdf`
- **Recurring:** `GET /recurring`, `POST /recurring`, `PATCH /recurring/:id`, `POST /recurring/:id/pause`
- **Dashboard:** `GET /dashboard/summary`, `GET /dashboard/revenue-by-month`, `GET /dashboard/top-clients`
- **Stripe:** `POST /webhooks/stripe` (raw body)
- **AI:** `POST /ai/invoice-draft`, `POST /ai/reminder-draft`
