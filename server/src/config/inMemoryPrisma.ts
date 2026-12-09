import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Frequency, InvoiceStatus, PrismaClient } from '@prisma/client';
import { calculateGst } from '../services/gstService';

type Row = Record<string, unknown>;

interface InMemoryDb {
  users: Row[];
  clients: Row[];
  invoices: Row[];
  invoiceItems: Row[];
  payments: Row[];
  recurringInvoices: Row[];
  stripeEvents: Row[];
}

function cuid(): string {
  return `c_${crypto.randomBytes(8).toString('hex')}`;
}

function toTimestamp(val: unknown): number {
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'string' || typeof val === 'number') {
    const t = new Date(val).getTime();
    return Number.isNaN(t) ? 0 : t;
  }
  return 0;
}

function matchWhere(row: Row, where: Row | undefined, db?: InMemoryDb, table?: string): boolean {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    if (key === 'OR' && Array.isArray(cond)) {
      const matched = cond.some((sub) => matchWhere(row, sub as Row, db, table));
      if (!matched) return false;
      continue;
    }
    if (cond === undefined) continue;
    if (cond === null) {
      if (row[key] !== null && row[key] !== undefined) return false;
      continue;
    }

    // Relation filters
    if (table === 'invoice' && key === 'client' && db && typeof cond === 'object') {
      const cl = db.clients.find((c) => c.id === row.clientId);
      if (!cl || !matchWhere(cl, cond as Row, db, 'client')) return false;
      continue;
    }
    if (table === 'payment' && key === 'invoice' && db && typeof cond === 'object') {
      const inv = db.invoices.find((i) => i.id === row.invoiceId);
      if (!inv || !matchWhere(inv, cond as Row, db, 'invoice')) return false;
      continue;
    }

    if (typeof cond === 'object' && !(cond instanceof Date)) {
      const c = cond as Row;
      if ('in' in c && Array.isArray(c.in) && !c.in.includes(row[key])) return false;
      if ('notIn' in c && Array.isArray(c.notIn) && c.notIn.includes(row[key])) return false;
      if ('lt' in c && !(toTimestamp(row[key]) < toTimestamp(c.lt))) return false;
      if ('lte' in c && !(toTimestamp(row[key]) <= toTimestamp(c.lte))) return false;
      if ('gte' in c && !(toTimestamp(row[key]) >= toTimestamp(c.gte))) return false;
      if ('gt' in c && !(toTimestamp(row[key]) > toTimestamp(c.gt))) return false;
      if ('contains' in c) {
        const val = String(row[key] ?? '').toLowerCase();
        if (!val.includes(String(c.contains).toLowerCase())) return false;
      }
      continue;
    }

    if (row[key] !== cond) return false;
  }
  return true;
}

function sortRows(rows: Row[], orderBy?: Row): Row[] {
  if (!orderBy) return rows;
  const entries = Object.entries(orderBy);
  if (entries.length === 0) return rows;
  const [field, dir] = entries[0];
  const factor = dir === 'desc' ? -1 : 1;
  return [...rows].sort((a, b) => {
    const va = a[field];
    const vb = b[field];
    if (va instanceof Date || vb instanceof Date) {
      return (toTimestamp(va) - toTimestamp(vb)) * factor;
    }
    if (typeof va === 'number' && typeof vb === 'number') {
      return (va - vb) * factor;
    }
    return String(va ?? '').localeCompare(String(vb ?? '')) * factor;
  });
}

function pickSelect(obj: Row | null, select?: Record<string, boolean>): Row | null {
  if (!obj) return null;
  if (!select) return { ...obj };
  const out: Row = {};
  for (const k of Object.keys(select)) {
    if (select[k]) out[k] = obj[k];
  }
  return out;
}

interface QueryArgs {
  where?: Row;
  data?: Row | Row[];
  include?: Record<string, unknown>;
  select?: Record<string, boolean>;
  orderBy?: Row;
  skip?: number;
  take?: number;
  by?: string[];
  _count?: { _all?: boolean };
  _sum?: Record<string, boolean>;
}

function applySelectOrInclude(db: InMemoryDb, row: Row | null, table: string, args?: QueryArgs): Row | null {
  if (!row) return null;
  const copy: Row = { ...row };
  const include = args?.include;

  if (include) {
    if (table === 'client') {
      const countSpec = include._count as { select?: { invoices?: boolean } } | undefined;
      if (countSpec?.select?.invoices) {
        copy._count = {
          invoices: db.invoices.filter((i) => i.clientId === row.id).length,
        };
      }
    }

    if (table === 'recurringInvoice') {
      if (include.client) {
        const cl = db.clients.find((c) => c.id === row.clientId) ?? null;
        const clSpec = include.client as { select?: Record<string, boolean> };
        copy.client = pickSelect(cl, clSpec.select);
      }
      const countSpec = include._count as { select?: { invoices?: boolean } } | undefined;
      if (countSpec?.select?.invoices) {
        copy._count = {
          invoices: db.invoices.filter((i) => i.recurringId === row.id).length,
        };
      }
    }

    if (table === 'invoice') {
      if (include.client) {
        const cl = db.clients.find((c) => c.id === row.clientId) ?? null;
        const clSpec = include.client as { select?: Record<string, boolean> };
        copy.client = pickSelect(cl, clSpec.select);
      }
      if (include.user) {
        const u = db.users.find((x) => x.id === row.userId) ?? null;
        const uSpec = include.user as { select?: Record<string, boolean> };
        copy.user = pickSelect(u, uSpec.select);
      }
      if (include.items) {
        const itemSpec = include.items as { select?: Record<string, boolean> };
        copy.items = db.invoiceItems
          .filter((it) => it.invoiceId === row.id)
          .map((it) => pickSelect(it, itemSpec.select));
      }
      if (include.payments) {
        const paySpec = include.payments as { select?: Record<string, boolean>; orderBy?: Row };
        const matchedPayments = sortRows(
          db.payments.filter((p) => p.invoiceId === row.id),
          paySpec.orderBy,
        );
        copy.payments = matchedPayments.map((p) => pickSelect(p, paySpec.select));
      }
    }
  }

  if (args?.select) {
    return pickSelect(copy, args.select);
  }
  return copy;
}

function seedInMemoryDb(db: InMemoryDb): void {
  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
  const daysAhead = (d: number) => new Date(now.getTime() + d * 24 * 60 * 60 * 1000);
  const year = now.getFullYear();

  const userId = cuid();
  const user: Row = {
    id: userId,
    email: 'demo@invoiceflow.in',
    passwordHash: bcrypt.hashSync('Demo@1234', 10),
    name: 'Bhavneet Singh',
    businessName: 'PixelCraft Digital Studio',
    gstin: '09AABCP1234F1Z5',
    address: '42 Gomti Nagar, Lucknow, Uttar Pradesh 226010',
    state: 'Uttar Pradesh',
    logoUrl: null,
    invoicePrefix: 'INV',
    nextInvoiceSeq: 9,
    createdAt: daysAgo(90),
  };
  db.users.push(user);

  const clientDefs = [
    {
      name: 'Aarav Retail Pvt Ltd',
      email: 'billing@aaravretail.in',
      gstin: '09AADCA9981K1Z2',
      address: 'Sector 18, Noida, Uttar Pradesh 201301',
      state: 'Uttar Pradesh',
    },
    {
      name: 'Kashi Wellness Studio',
      email: 'accounts@kashiwellness.in',
      gstin: '09BBBCK4421M1Z8',
      address: 'Sigra, Varanasi, Uttar Pradesh 221010',
      state: 'Uttar Pradesh',
    },
    {
      name: 'Verma FinTech Solutions',
      email: 'finance@vermafintech.com',
      gstin: '27AAACV5512N1Z4',
      address: 'Bandra Kurla Complex, Mumbai, Maharashtra 400051',
      state: 'Maharashtra',
    },
    {
      name: 'Deccan Cloud Labs',
      email: 'ap@deccancloud.io',
      gstin: '29AABCD7719P1Z9',
      address: 'Indiranagar, Bengaluru, Karnataka 560038',
      state: 'Karnataka',
    },
  ];

  const [upClient1, upClient2, mhClient, kaClient] = clientDefs.map((c, idx) => {
    const row: Row = {
      id: cuid(),
      userId,
      ...c,
      createdAt: daysAgo(85 - idx * 5),
    };
    db.clients.push(row);
    return row;
  });

  const specs = [
    {
      number: `INV-${year}-0001`,
      client: upClient1,
      status: InvoiceStatus.PAID,
      issueDate: daysAgo(75),
      dueDate: daysAgo(60),
      sentAt: daysAgo(75),
      paidAt: daysAgo(62),
      paidRatio: 1,
      notes: 'Thank you for your business! Paid via Stripe.',
      items: [
        { description: 'E-commerce UI/UX Redesign', quantity: 1, rate: 4500000, discount: 0, gstRate: 18 },
        { description: 'Design System Tokens', quantity: 10, rate: 150000, discount: 100000, gstRate: 18 },
      ],
    },
    {
      number: `INV-${year}-0002`,
      client: mhClient,
      status: InvoiceStatus.PAID,
      issueDate: daysAgo(50),
      dueDate: daysAgo(35),
      sentAt: daysAgo(50),
      paidAt: daysAgo(38),
      paidRatio: 1,
      notes: 'Inter-state SaaS consulting retainer.',
      items: [
        { description: 'Full-Stack Architecture Sprint', quantity: 40, rate: 250000, discount: 0, gstRate: 18 },
      ],
    },
    {
      number: `INV-${year}-0003`,
      client: kaClient,
      status: InvoiceStatus.PAID,
      issueDate: daysAgo(22),
      dueDate: daysAgo(8),
      sentAt: daysAgo(22),
      paidAt: daysAgo(10),
      paidRatio: 1,
      notes: 'API performance audit & optimization.',
      items: [
        { description: 'PostgreSQL Query Tuning', quantity: 12, rate: 300000, discount: 200000, gstRate: 18 },
        { description: 'Load Testing Report', quantity: 1, rate: 1200000, discount: 0, gstRate: 18 },
      ],
    },
    {
      number: `INV-${year}-0004`,
      client: upClient2,
      status: InvoiceStatus.PARTIALLY_PAID,
      issueDate: daysAgo(18),
      dueDate: daysAhead(12),
      sentAt: daysAgo(18),
      paidAt: null,
      paidRatio: 0.5,
      notes: '50% advance received via bank transfer.',
      items: [
        { description: 'Booking Portal Development', quantity: 1, rate: 6000000, discount: 500000, gstRate: 18 },
      ],
    },
    {
      number: `INV-${year}-0005`,
      client: mhClient,
      status: InvoiceStatus.OVERDUE,
      issueDate: daysAgo(30),
      dueDate: daysAgo(5),
      sentAt: daysAgo(30),
      paidAt: null,
      paidRatio: 0,
      notes: 'Payment overdue — kindly clear at earliest convenience.',
      items: [
        { description: 'Stripe Billing Integration', quantity: 1, rate: 3500000, discount: 0, gstRate: 18 },
      ],
    },
    {
      number: `INV-${year}-0006`,
      client: kaClient,
      status: InvoiceStatus.SENT,
      issueDate: daysAgo(5),
      dueDate: daysAhead(10),
      sentAt: daysAgo(5),
      paidAt: null,
      paidRatio: 0,
      notes: 'Net 15 payment terms.',
      items: [
        { description: 'Cloud Infrastructure Audit', quantity: 8, rate: 200000, discount: 0, gstRate: 18 },
        { description: 'SSL & Security Hardening', quantity: 1, rate: 800000, discount: 0, gstRate: 12 },
      ],
    },
    {
      number: `INV-${year}-0007`,
      client: upClient1,
      status: InvoiceStatus.DRAFT,
      issueDate: now,
      dueDate: daysAhead(15),
      sentAt: null,
      paidAt: null,
      paidRatio: 0,
      notes: 'Draft invoice awaiting client confirmation.',
      items: [
        { description: 'Monthly Frontend Maintenance', quantity: 1, rate: 2500000, discount: 0, gstRate: 18 },
      ],
    },
    {
      number: `INV-${year}-0008`,
      client: upClient2,
      status: InvoiceStatus.VOID,
      issueDate: daysAgo(40),
      dueDate: daysAgo(25),
      sentAt: daysAgo(40),
      paidAt: null,
      paidRatio: 0,
      notes: 'Cancelled due to scope revision.',
      items: [
        { description: 'Legacy Landing Page Mockup', quantity: 1, rate: 1000000, discount: 0, gstRate: 18 },
      ],
    },
  ];

  for (const spec of specs) {
    const gst = calculateGst(String(user.state), String(spec.client.state), spec.items);
    const amountPaid =
      spec.paidRatio === 1
        ? gst.total
        : spec.paidRatio > 0
          ? Math.floor(gst.total * spec.paidRatio)
          : 0;

    const invoiceId = cuid();
    db.invoices.push({
      id: invoiceId,
      userId,
      clientId: spec.client.id,
      number: spec.number,
      status: spec.status,
      issueDate: spec.issueDate,
      dueDate: spec.dueDate,
      currency: 'inr',
      subtotal: gst.subtotal,
      discountTotal: gst.discountTotal,
      cgst: gst.cgst,
      sgst: gst.sgst,
      igst: gst.igst,
      total: gst.total,
      amountPaid,
      notes: spec.notes,
      publicToken: cuid(),
      sentAt: spec.sentAt,
      paidAt: spec.paidAt,
      lastReminderAt: null,
      recurringId: null,
      createdAt: spec.issueDate,
    });

    for (const item of gst.items) {
      db.invoiceItems.push({
        id: cuid(),
        invoiceId,
        ...item,
      });
    }

    if (amountPaid > 0) {
      db.payments.push({
        id: cuid(),
        invoiceId,
        amount: amountPaid,
        method: spec.status === InvoiceStatus.PAID ? 'stripe' : 'bank_transfer',
        stripeSessionId: null,
        stripePaymentIntentId: null,
        paidAt: spec.paidAt ?? daysAgo(12),
      });
    }
  }

  db.recurringInvoices.push(
    {
      id: cuid(),
      userId,
      clientId: upClient1.id,
      frequency: Frequency.MONTHLY,
      nextRunAt: daysAhead(7),
      endsAt: null,
      active: true,
      templateJson: {
        dueInDays: 15,
        notes: 'Monthly design & frontend support retainer.',
        autoSend: false,
        items: [
          {
            description: 'Monthly Design & Frontend Retainer',
            quantity: 1,
            rate: 2500000,
            discount: 0,
            gstRate: 18,
          },
        ],
      },
    },
    {
      id: cuid(),
      userId,
      clientId: mhClient.id,
      frequency: Frequency.QUARTERLY,
      nextRunAt: daysAhead(30),
      endsAt: null,
      active: true,
      templateJson: {
        dueInDays: 14,
        notes: 'Quarterly architecture advisory.',
        autoSend: true,
        items: [
          {
            description: 'Quarterly Engineering Advisory',
            quantity: 1,
            rate: 7500000,
            discount: 0,
            gstRate: 18,
          },
        ],
      },
    },
  );
}

export function createInMemoryPrisma(): PrismaClient {
  const db: InMemoryDb = {
    users: [],
    clients: [],
    invoices: [],
    invoiceItems: [],
    payments: [],
    recurringInvoices: [],
    stripeEvents: [],
  };

  seedInMemoryDb(db);

  const client: Record<string, unknown> = {
    $disconnect: async () => {},
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => fn(client),
    $queryRaw: async (query: unknown) => {
      // Handle dashboard revenue-by-month SQL aggregation
      const sqlObj = query as { strings?: string[]; values?: unknown[] } | undefined;
      const sqlText = Array.isArray(sqlObj?.strings) ? sqlObj.strings.join(' ') : '';
      if (sqlText.includes('DATE_TRUNC') && Array.isArray(sqlObj?.values)) {
        const [userId, from, to] = sqlObj.values;
        const fromTs = toTimestamp(from);
        const toTs = toTimestamp(to);
        const monthTotals = new Map<string, number>();

        for (const p of db.payments) {
          const inv = db.invoices.find((i) => i.id === p.invoiceId);
          if (!inv || inv.userId !== userId || inv.status === InvoiceStatus.VOID) continue;
          const paidTs = toTimestamp(p.paidAt);
          if (paidTs < fromTs || paidTs > toTs) continue;
          const d = new Date(paidTs);
          const ym = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
          monthTotals.set(ym, (monthTotals.get(ym) ?? 0) + Number(p.amount ?? 0));
        }

        return Array.from(monthTotals.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([month, revenue]) => ({ month, revenue }));
      }
      return [];
    },
    user: {
      findUnique: async ({ where, select }: QueryArgs) => {
        const found = db.users.find((u) => matchWhere(u, where)) ?? null;
        return applySelectOrInclude(db, found, 'user', { select });
      },
      create: async ({ data }: QueryArgs) => {
        const row: Row = {
          id: cuid(),
          businessName: null,
          gstin: null,
          address: null,
          state: null,
          logoUrl: null,
          invoicePrefix: 'INV',
          nextInvoiceSeq: 1,
          createdAt: new Date(),
          ...(data as Row),
        };
        db.users.push(row);
        return { ...row };
      },
      update: async ({ where, data, select }: QueryArgs) => {
        const row = db.users.find((u) => matchWhere(u, where));
        if (!row) throw new Error('User not found');
        for (const [k, v] of Object.entries((data as Row) ?? {})) {
          if (v && typeof v === 'object' && 'increment' in (v as Row)) {
            row[k] = Number(row[k] ?? 0) + Number((v as Row).increment ?? 0);
          } else {
            row[k] = v;
          }
        }
        return applySelectOrInclude(db, row, 'user', { select });
      },
    },
    client: {
      findMany: async ({ where, orderBy, skip = 0, take = 100, include, select }: QueryArgs = {}) => {
        const filtered = sortRows(
          db.clients.filter((c) => matchWhere(c, where, db, 'client')),
          orderBy,
        );
        return filtered
          .slice(skip, skip + take)
          .map((c) => applySelectOrInclude(db, c, 'client', { include, select }));
      },
      count: async ({ where }: QueryArgs = {}) => {
        return db.clients.filter((c) => matchWhere(c, where, db, 'client')).length;
      },
      findFirst: async ({ where, include, select }: QueryArgs) => {
        const found = db.clients.find((c) => matchWhere(c, where, db, 'client')) ?? null;
        return applySelectOrInclude(db, found, 'client', { include, select });
      },
      create: async ({ data }: QueryArgs) => {
        const row: Row = {
          id: cuid(),
          gstin: null,
          address: null,
          state: null,
          createdAt: new Date(),
          ...(data as Row),
        };
        db.clients.push(row);
        return { ...row };
      },
      update: async ({ where, data }: QueryArgs) => {
        const row = db.clients.find((c) => matchWhere(c, where, db, 'client'));
        if (!row) throw new Error('Client not found');
        Object.assign(row, data);
        return { ...row };
      },
      delete: async ({ where }: QueryArgs) => {
        const idx = db.clients.findIndex((c) => matchWhere(c, where, db, 'client'));
        if (idx === -1) throw new Error('Client not found');
        const [removed] = db.clients.splice(idx, 1);
        return removed;
      },
    },
    invoice: {
      findMany: async ({ where, orderBy, skip = 0, take = 100, include, select }: QueryArgs = {}) => {
        const filtered = sortRows(
          db.invoices.filter((i) => matchWhere(i, where, db, 'invoice')),
          orderBy,
        );
        return filtered
          .slice(skip, skip + take)
          .map((i) => applySelectOrInclude(db, i, 'invoice', { include, select }));
      },
      count: async ({ where }: QueryArgs = {}) => {
        return db.invoices.filter((i) => matchWhere(i, where, db, 'invoice')).length;
      },
      findFirst: async ({ where, include, select }: QueryArgs) => {
        const found = db.invoices.find((i) => matchWhere(i, where, db, 'invoice')) ?? null;
        return applySelectOrInclude(db, found, 'invoice', { include, select });
      },
      findUnique: async ({ where, include, select }: QueryArgs) => {
        const found = db.invoices.find((i) => matchWhere(i, where, db, 'invoice')) ?? null;
        return applySelectOrInclude(db, found, 'invoice', { include, select });
      },
      create: async ({ data, include }: QueryArgs) => {
        const { items, ...rest } = (data as Row) ?? {};
        const row: Row = {
          id: cuid(),
          status: InvoiceStatus.DRAFT,
          currency: 'inr',
          discountTotal: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          amountPaid: 0,
          notes: null,
          publicToken: cuid(),
          sentAt: null,
          paidAt: null,
          lastReminderAt: null,
          recurringId: null,
          createdAt: new Date(),
          ...rest,
        };
        db.invoices.push(row);
        const itemsSpec = items as { create?: Row[] } | undefined;
        if (itemsSpec?.create) {
          for (const it of itemsSpec.create) {
            db.invoiceItems.push({ id: cuid(), invoiceId: row.id, ...it });
          }
        }
        return applySelectOrInclude(db, row, 'invoice', { include });
      },
      update: async ({ where, data, include }: QueryArgs) => {
        const row = db.invoices.find((i) => matchWhere(i, where, db, 'invoice'));
        if (!row) throw new Error('Invoice not found');
        const { items, ...rest } = (data as Row) ?? {};
        Object.assign(row, rest);
        const itemsSpec = items as { create?: Row[] } | undefined;
        if (itemsSpec?.create) {
          for (const it of itemsSpec.create) {
            db.invoiceItems.push({ id: cuid(), invoiceId: row.id, ...it });
          }
        }
        return applySelectOrInclude(db, row, 'invoice', { include });
      },
      updateMany: async ({ where, data }: QueryArgs) => {
        let count = 0;
        for (const row of db.invoices) {
          if (matchWhere(row, where, db, 'invoice')) {
            Object.assign(row, data);
            count += 1;
          }
        }
        return { count };
      },
      groupBy: async ({ by = [], where, _count, _sum, orderBy, take }: QueryArgs) => {
        const filtered = db.invoices.filter((i) => matchWhere(i, where, db, 'invoice'));
        const field = by[0];
        const groups = new Map<unknown, Row[]>();
        for (const row of filtered) {
          const k = row[field];
          const list = groups.get(k) ?? [];
          list.push(row);
          groups.set(k, list);
        }

        let results: Row[] = Array.from(groups.entries()).map(([keyVal, rows]) => {
          const entry: Row = { [field]: keyVal };
          if (_count?._all) {
            entry._count = { _all: rows.length };
          }
          if (_sum) {
            const sumObj: Row = {};
            for (const sumField of Object.keys(_sum)) {
              if (_sum[sumField]) {
                sumObj[sumField] = rows.reduce((acc, r) => acc + Number(r[sumField] ?? 0), 0);
              }
            }
            entry._sum = sumObj;
          }
          return entry;
        });

        if (orderBy && '_sum' in orderBy) {
          const sumOrder = orderBy._sum as Record<string, string>;
          const [sumField, dir] = Object.entries(sumOrder)[0] ?? [];
          if (sumField) {
            const factor = dir === 'desc' ? -1 : 1;
            results = results.sort((a, b) => {
              const va = Number(((a._sum as Row) ?? {})[sumField] ?? 0);
              const vb = Number(((b._sum as Row) ?? {})[sumField] ?? 0);
              return (va - vb) * factor;
            });
          }
        }

        if (typeof take === 'number') {
          results = results.slice(0, take);
        }

        return results;
      },
      aggregate: async ({ where, _sum }: QueryArgs) => {
        const filtered = db.invoices.filter((i) => matchWhere(i, where, db, 'invoice'));
        const sumObj: Row = {};
        if (_sum) {
          for (const sumField of Object.keys(_sum)) {
            if (_sum[sumField]) {
              sumObj[sumField] = filtered.reduce((acc, r) => acc + Number(r[sumField] ?? 0), 0);
            }
          }
        }
        return { _sum: sumObj };
      },
    },
    invoiceItem: {
      deleteMany: async ({ where }: QueryArgs) => {
        const before = db.invoiceItems.length;
        db.invoiceItems = db.invoiceItems.filter((it) => !matchWhere(it, where));
        return { count: before - db.invoiceItems.length };
      },
    },
    payment: {
      create: async ({ data }: QueryArgs) => {
        const row: Row = { id: cuid(), paidAt: new Date(), ...(data as Row) };
        db.payments.push(row);
        return { ...row };
      },
      aggregate: async ({ where, _sum }: QueryArgs) => {
        const filtered = db.payments.filter((p) => matchWhere(p, where, db, 'payment'));
        const sumObj: Row = {};
        if (_sum) {
          for (const sumField of Object.keys(_sum)) {
            if (_sum[sumField]) {
              sumObj[sumField] = filtered.reduce((acc, r) => acc + Number(r[sumField] ?? 0), 0);
            }
          }
        }
        return { _sum: sumObj };
      },
    },
    recurringInvoice: {
      findMany: async ({ where, include, orderBy, select }: QueryArgs = {}) => {
        const filtered = sortRows(
          db.recurringInvoices.filter((r) => matchWhere(r, where, db, 'recurringInvoice')),
          orderBy,
        );
        return filtered.map((r) =>
          applySelectOrInclude(db, r, 'recurringInvoice', { include, select }),
        );
      },
      findFirst: async ({ where, include, select }: QueryArgs) => {
        const found =
          db.recurringInvoices.find((r) => matchWhere(r, where, db, 'recurringInvoice')) ?? null;
        return applySelectOrInclude(db, found, 'recurringInvoice', { include, select });
      },
      create: async ({ data, include }: QueryArgs) => {
        const row: Row = {
          id: cuid(),
          frequency: Frequency.MONTHLY,
          endsAt: null,
          active: true,
          ...(data as Row),
        };
        db.recurringInvoices.push(row);
        return applySelectOrInclude(db, row, 'recurringInvoice', { include });
      },
      createMany: async ({ data }: QueryArgs) => {
        const rows = Array.isArray(data) ? data : [];
        for (const item of rows) {
          db.recurringInvoices.push({
            id: cuid(),
            frequency: Frequency.MONTHLY,
            endsAt: null,
            active: true,
            ...item,
          });
        }
        return { count: rows.length };
      },
      update: async ({ where, data, include }: QueryArgs) => {
        const row = db.recurringInvoices.find((r) => matchWhere(r, where, db, 'recurringInvoice'));
        if (!row) throw new Error('Recurring not found');
        Object.assign(row, data);
        return applySelectOrInclude(db, row, 'recurringInvoice', { include });
      },
    },
    stripeEvent: {
      findUnique: async ({ where }: QueryArgs) => {
        return db.stripeEvents.find((e) => matchWhere(e, where)) ?? null;
      },
      create: async ({ data }: QueryArgs) => {
        const row: Row = { createdAt: new Date(), ...(data as Row) };
        db.stripeEvents.push(row);
        return { ...row };
      },
    },
  };

  return client as unknown as PrismaClient;
}
