import crypto from 'node:crypto';
import { Frequency, InvoiceStatus } from '@prisma/client';

export interface InMemoryDb {
  users: any[];
  clients: any[];
  invoices: any[];
  invoiceItems: any[];
  payments: any[];
  recurringInvoices: any[];
  stripeEvents: any[];
}

function cuid() {
  return `c_${crypto.randomBytes(8).toString('hex')}`;
}

function matchWhere(row: any, where: any): boolean {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    if (key === 'OR' && Array.isArray(cond)) {
      if (!cond.some((sub) => matchWhere(row, sub))) return false;
      continue;
    }
    if (cond === undefined) continue;
    if (cond === null) {
      if (row[key] !== null && row[key] !== undefined) return false;
      continue;
    }
    if (typeof cond === 'object' && !(cond instanceof Date)) {
      const c = cond as Record<string, any>;
      if ('in' in c && !c.in.includes(row[key])) return false;
      if ('notIn' in c && c.notIn.includes(row[key])) return false;
      if ('lt' in c && !(new Date(row[key]) < new Date(c.lt))) return false;
      if ('lte' in c && !(new Date(row[key]) <= new Date(c.lte))) return false;
      if ('gte' in c && !(new Date(row[key]) >= new Date(c.gte))) return false;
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

function pickSelect(obj: any, select?: Record<string, boolean>) {
  if (!obj) return null;
  if (!select) return { ...obj };
  const out: any = {};
  for (const k of Object.keys(select)) {
    if (select[k]) out[k] = obj[k];
  }
  return out;
}

function applySelectOrInclude(db: InMemoryDb, row: any, table: string, args?: any): any {
  if (!row) return null;
  const copy: any = { ...row };
  if (args?.include) {
    if (table === 'client' && args.include._count?.select?.invoices) {
      copy._count = {
        invoices: db.invoices.filter((i) => i.clientId === row.id).length,
      };
    }
    if (table === 'invoice') {
      if (args.include.client) {
        const cl = db.clients.find((c) => c.id === row.clientId) ?? null;
        copy.client = pickSelect(cl, args.include.client.select);
      }
      if (args.include.user) {
        const u = db.users.find((x) => x.id === row.userId) ?? null;
        copy.user = pickSelect(u, args.include.user.select);
      }
      if (args.include.items) {
        copy.items = db.invoiceItems
          .filter((it) => it.invoiceId === row.id)
          .map((it) => pickSelect(it, args.include.items.select));
      }
      if (args.include.payments) {
        copy.payments = db.payments
          .filter((p) => p.invoiceId === row.id)
          .map((p) => pickSelect(p, args.include.payments.select));
      }
    }
  }
  if (args?.select) {
    return pickSelect(copy, args.select);
  }
  return copy;
}

export function createMockPrisma() {
  const db: InMemoryDb = {
    users: [],
    clients: [],
    invoices: [],
    invoiceItems: [],
    payments: [],
    recurringInvoices: [],
    stripeEvents: [],
  };

  const client: any = {
    __db: db,
    reset() {
      db.users = [];
      db.clients = [];
      db.invoices = [];
      db.invoiceItems = [];
      db.payments = [];
      db.recurringInvoices = [];
      db.stripeEvents = [];
    },
    $transaction: async (fn: (tx: any) => Promise<any>) => {
      return fn(client);
    },
    $queryRaw: async () => [],
    user: {
      findUnique: async ({ where, select }: any) => {
        const found = db.users.find((u) => matchWhere(u, where)) ?? null;
        return applySelectOrInclude(db, found, 'user', { select });
      },
      create: async ({ data }: any) => {
        const row = {
          id: cuid(),
          businessName: null,
          gstin: null,
          address: null,
          state: null,
          logoUrl: null,
          invoicePrefix: 'INV',
          nextInvoiceSeq: 1,
          createdAt: new Date(),
          ...data,
        };
        db.users.push(row);
        return { ...row };
      },
      update: async ({ where, data, select }: any) => {
        const row = db.users.find((u) => matchWhere(u, where));
        if (!row) throw new Error('User not found');
        for (const [k, v] of Object.entries(data)) {
          if (v && typeof v === 'object' && 'increment' in (v as any)) {
            row[k] = (row[k] ?? 0) + (v as any).increment;
          } else {
            row[k] = v;
          }
        }
        return applySelectOrInclude(db, row, 'user', { select });
      },
    },
    client: {
      findMany: async ({ where, skip = 0, take = 100, include }: any = {}) => {
        const filtered = db.clients.filter((c) => matchWhere(c, where));
        return filtered
          .slice(skip, skip + take)
          .map((c) => applySelectOrInclude(db, c, 'client', { include }));
      },
      count: async ({ where }: any = {}) => {
        return db.clients.filter((c) => matchWhere(c, where)).length;
      },
      findFirst: async ({ where, include, select }: any) => {
        const found = db.clients.find((c) => matchWhere(c, where)) ?? null;
        return applySelectOrInclude(db, found, 'client', { include, select });
      },
      create: async ({ data }: any) => {
        const row = {
          id: cuid(),
          gstin: null,
          address: null,
          state: null,
          createdAt: new Date(),
          ...data,
        };
        db.clients.push(row);
        return { ...row };
      },
      update: async ({ where, data }: any) => {
        const row = db.clients.find((c) => matchWhere(c, where));
        if (!row) throw new Error('Client not found');
        Object.assign(row, data);
        return { ...row };
      },
      delete: async ({ where }: any) => {
        const idx = db.clients.findIndex((c) => matchWhere(c, where));
        if (idx === -1) throw new Error('Client not found');
        const [removed] = db.clients.splice(idx, 1);
        return removed;
      },
    },
    invoice: {
      findMany: async ({ where, skip = 0, take = 100, include }: any = {}) => {
        const filtered = db.invoices.filter((i) => {
          if (where?.OR) {
            const orMatch = where.OR.some((sub: any) => {
              if (sub.client) {
                const cl = db.clients.find((c) => c.id === i.clientId);
                return cl && matchWhere(cl, sub.client);
              }
              return matchWhere(i, sub);
            });
            if (!orMatch) return false;
            const { OR: _or, ...rest } = where;
            return matchWhere(i, rest);
          }
          return matchWhere(i, where);
        });
        return filtered
          .slice(skip, skip + take)
          .map((i) => applySelectOrInclude(db, i, 'invoice', { include }));
      },
      count: async ({ where }: any = {}) => {
        return db.invoices.filter((i) => matchWhere(i, where)).length;
      },
      findFirst: async ({ where, include, select }: any) => {
        const found = db.invoices.find((i) => matchWhere(i, where)) ?? null;
        return applySelectOrInclude(db, found, 'invoice', { include, select });
      },
      findUnique: async ({ where, include }: any) => {
        const found = db.invoices.find((i) => matchWhere(i, where)) ?? null;
        return applySelectOrInclude(db, found, 'invoice', { include });
      },
      create: async ({ data, include }: any) => {
        const { items, ...rest } = data;
        const row = {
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
        if (items?.create) {
          for (const it of items.create) {
            db.invoiceItems.push({ id: cuid(), invoiceId: row.id, ...it });
          }
        }
        return applySelectOrInclude(db, row, 'invoice', { include });
      },
      update: async ({ where, data, include }: any) => {
        const row = db.invoices.find((i) => matchWhere(i, where));
        if (!row) throw new Error('Invoice not found');
        const { items, ...rest } = data;
        Object.assign(row, rest);
        if (items?.create) {
          for (const it of items.create) {
            db.invoiceItems.push({ id: cuid(), invoiceId: row.id, ...it });
          }
        }
        return applySelectOrInclude(db, row, 'invoice', { include });
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const row of db.invoices) {
          if (matchWhere(row, where)) {
            Object.assign(row, data);
            count += 1;
          }
        }
        return { count };
      },
    },
    invoiceItem: {
      deleteMany: async ({ where }: any) => {
        const before = db.invoiceItems.length;
        db.invoiceItems = db.invoiceItems.filter((it) => !matchWhere(it, where));
        return { count: before - db.invoiceItems.length };
      },
    },
    payment: {
      create: async ({ data }: any) => {
        const row = { id: cuid(), paidAt: new Date(), ...data };
        db.payments.push(row);
        return { ...row };
      },
    },
    recurringInvoice: {
      findMany: async ({ where, include }: any = {}) => {
        return db.recurringInvoices
          .filter((r) => matchWhere(r, where))
          .map((r) => {
            const copy = { ...r };
            if (include?.client) {
              copy.client = db.clients.find((c) => c.id === r.clientId) ?? null;
            }
            return copy;
          });
      },
      findFirst: async ({ where }: any) => {
        return db.recurringInvoices.find((r) => matchWhere(r, where)) ?? null;
      },
      create: async ({ data }: any) => {
        const row = {
          id: cuid(),
          frequency: Frequency.MONTHLY,
          endsAt: null,
          active: true,
          ...data,
        };
        db.recurringInvoices.push(row);
        return { ...row };
      },
      update: async ({ where, data }: any) => {
        const row = db.recurringInvoices.find((r) => matchWhere(r, where));
        if (!row) throw new Error('Recurring not found');
        Object.assign(row, data);
        return { ...row };
      },
    },
    stripeEvent: {
      findUnique: async ({ where }: any) => {
        return db.stripeEvents.find((e) => matchWhere(e, where)) ?? null;
      },
      create: async ({ data }: any) => {
        const row = { createdAt: new Date(), ...data };
        db.stripeEvents.push(row);
        return { ...row };
      },
    },
  };

  return client;
}
