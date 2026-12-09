import { Invoice, InvoiceItem, InvoiceStatus, Pagination, PaymentMethod } from '../types';
import { previewGst } from '../utils/format';
import { createMockId, mockDb, mockDelay } from './mockDb';

export interface InvoiceInputPayload {
  clientId: string;
  issueDate: string;
  dueDate: string;
  notes?: string | null;
  items: Array<{
    description: string;
    quantity: number;
    rate: number; // paise
    discount?: number; // paise
    gstRate: number;
  }>;
}

export type InvoiceSortField = 'issueDate' | 'dueDate' | 'total' | 'number' | 'client';
export type SortDirection = 'asc' | 'desc';

export async function listInvoicesApi(params: {
  status?: InvoiceStatus | '';
  clientId?: string;
  from?: string;
  to?: string;
  search?: string;
  sortBy?: InvoiceSortField;
  sortDir?: SortDirection;
  page?: number;
  limit?: number;
}): Promise<{
  items: Invoice[];
  pagination: Pagination;
  countsByStatus: Record<InvoiceStatus, number> & { ALL: number };
}> {
  await mockDelay(200);

  const countsByStatus: Record<InvoiceStatus, number> & { ALL: number } = {
    ALL: mockDb.invoices.length,
    DRAFT: 0,
    SENT: 0,
    PARTIALLY_PAID: 0,
    PAID: 0,
    OVERDUE: 0,
    VOID: 0,
  };
  for (const inv of mockDb.invoices) {
    countsByStatus[inv.status] += 1;
  }

  const q = (params.search ?? '').trim().toLowerCase();
  const fromTs = params.from ? new Date(params.from).getTime() : null;
  const toTs = params.to ? new Date(params.to).getTime() + 86_400_000 - 1 : null;

  let filtered = mockDb.invoices.filter((inv) => {
    if (params.status && inv.status !== params.status) return false;
    if (params.clientId && inv.clientId !== params.clientId) return false;
    const issueTs = new Date(inv.issueDate).getTime();
    if (fromTs !== null && issueTs < fromTs) return false;
    if (toTs !== null && issueTs > toTs) return false;
    if (q) {
      const hay = `${inv.number} ${inv.client?.name ?? ''} ${inv.client?.email ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sortBy = params.sortBy ?? 'issueDate';
  const dir = params.sortDir === 'asc' ? 1 : -1;
  filtered = [...filtered].sort((a, b) => {
    switch (sortBy) {
      case 'number':
        return a.number.localeCompare(b.number) * dir;
      case 'client':
        return (a.client?.name ?? '').localeCompare(b.client?.name ?? '') * dir;
      case 'dueDate':
        return (new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()) * dir;
      case 'total':
        return (a.total - b.total) * dir;
      case 'issueDate':
      default:
        return (new Date(a.issueDate).getTime() - new Date(b.issueDate).getTime()) * dir;
    }
  });

  const page = Math.max(1, params.page ?? 1);
  const limit = Math.max(1, params.limit ?? 10);
  const start = (page - 1) * limit;
  const items = filtered.slice(start, start + limit).map((i) => ({ ...i }));

  return {
    items,
    countsByStatus,
    pagination: {
      page,
      limit,
      total: filtered.length,
      totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
    },
  };
}

export async function getInvoiceApi(id: string): Promise<Invoice> {
  await mockDelay(180);
  const found = mockDb.invoices.find((i) => i.id === id);
  if (!found) {
    throw new Error('Invoice not found');
  }
  return {
    ...found,
    items: found.items ? found.items.map((it) => ({ ...it })) : [],
    payments: found.payments ? found.payments.map((p) => ({ ...p })) : [],
  };
}

export async function createInvoiceApi(
  payload: InvoiceInputPayload,
  options?: { sendImmediately?: boolean },
): Promise<Invoice> {
  await mockDelay(260);
  const client = mockDb.clients.find((c) => c.id === payload.clientId);
  if (!client) {
    throw new Error('Selected client was not found.');
  }

  const gst = previewGst(
    mockDb.user.state,
    client.state,
    payload.items.map((it) => ({
      quantity: it.quantity,
      ratePaise: it.rate,
      discountPaise: it.discount ?? 0,
      gstRate: it.gstRate,
    })),
  );

  const items: InvoiceItem[] = payload.items.map((it, idx) => ({
    id: createMockId('item'),
    description: it.description.trim(),
    quantity: it.quantity,
    rate: it.rate,
    discount: it.discount ?? 0,
    gstRate: it.gstRate,
    taxable: gst.computedItems[idx].taxable,
    taxAmount: gst.computedItems[idx].taxAmount,
  }));

  const seq = mockDb.user.nextInvoiceSeq;
  mockDb.user.nextInvoiceSeq += 1;
  const issueYear = new Date(payload.issueDate).getUTCFullYear();
  const number = `${mockDb.user.invoicePrefix || 'INV'}-${issueYear}-${String(seq).padStart(4, '0')}`;
  const nowIso = new Date().toISOString();
  const status: InvoiceStatus = options?.sendImmediately ? 'SENT' : 'DRAFT';

  const created: Invoice = {
    id: createMockId('inv'),
    userId: mockDb.user.id,
    clientId: client.id,
    number,
    status,
    issueDate: new Date(payload.issueDate).toISOString(),
    dueDate: new Date(payload.dueDate).toISOString(),
    currency: 'inr',
    subtotal: gst.subtotal,
    discountTotal: gst.discountTotal,
    cgst: gst.cgst,
    sgst: gst.sgst,
    igst: gst.igst,
    total: gst.total,
    amountPaid: 0,
    notes: payload.notes ?? null,
    publicToken: createMockId('pub'),
    sentAt: status === 'SENT' ? nowIso : null,
    viewedAt: null,
    paidAt: null,
    lastReminderAt: null,
    createdAt: nowIso,
    client: {
      id: client.id,
      name: client.name,
      email: client.email,
      gstin: client.gstin,
      address: client.address,
      state: client.state,
    },
    user: {
      name: mockDb.user.name,
      email: mockDb.user.email,
      businessName: mockDb.user.businessName,
      gstin: mockDb.user.gstin,
      address: mockDb.user.address,
      state: mockDb.user.state,
      logoUrl: mockDb.user.logoUrl,
    },
    items,
    payments: [],
  };

  mockDb.invoices.unshift(created);
  return { ...created };
}

export async function updateInvoiceApi(
  id: string,
  payload: Partial<InvoiceInputPayload>,
): Promise<Invoice> {
  await mockDelay(240);
  const target = mockDb.invoices.find((i) => i.id === id);
  if (!target) throw new Error('Invoice not found');
  if (target.status !== 'DRAFT') {
    throw new Error('Only draft invoices can be edited.');
  }

  const clientId = payload.clientId ?? target.clientId;
  const client = mockDb.clients.find((c) => c.id === clientId);
  if (!client) throw new Error('Client not found');

  const rawItems = payload.items ?? (target.items ?? []).map((it) => ({
    description: it.description,
    quantity: it.quantity,
    rate: it.rate,
    discount: it.discount,
    gstRate: it.gstRate,
  }));

  const gst = previewGst(
    mockDb.user.state,
    client.state,
    rawItems.map((it) => ({
      quantity: it.quantity,
      ratePaise: it.rate,
      discountPaise: it.discount ?? 0,
      gstRate: it.gstRate,
    })),
  );

  target.clientId = client.id;
  target.client = {
    id: client.id,
    name: client.name,
    email: client.email,
    gstin: client.gstin,
    address: client.address,
    state: client.state,
  };
  if (payload.issueDate) target.issueDate = new Date(payload.issueDate).toISOString();
  if (payload.dueDate) target.dueDate = new Date(payload.dueDate).toISOString();
  if (payload.notes !== undefined) target.notes = payload.notes ?? null;
  target.subtotal = gst.subtotal;
  target.discountTotal = gst.discountTotal;
  target.cgst = gst.cgst;
  target.sgst = gst.sgst;
  target.igst = gst.igst;
  target.total = gst.total;
  target.items = rawItems.map((it, idx) => ({
    id: createMockId('item'),
    description: it.description.trim(),
    quantity: it.quantity,
    rate: it.rate,
    discount: it.discount ?? 0,
    gstRate: it.gstRate,
    taxable: gst.computedItems[idx].taxable,
    taxAmount: gst.computedItems[idx].taxAmount,
  }));

  return { ...target };
}

export async function sendInvoiceApi(
  id: string,
): Promise<{ invoice: Invoice; email: { messageId: string } }> {
  await mockDelay(260);
  const target = mockDb.invoices.find((i) => i.id === id);
  if (!target) throw new Error('Invoice not found');
  if (target.status !== 'DRAFT') {
    throw new Error('Only draft invoices can be sent.');
  }
  target.status = 'SENT';
  target.sentAt = new Date().toISOString();
  return {
    invoice: { ...target },
    email: { messageId: createMockId('msg') },
  };
}

export async function voidInvoiceApi(id: string): Promise<Invoice> {
  await mockDelay(220);
  const target = mockDb.invoices.find((i) => i.id === id);
  if (!target) throw new Error('Invoice not found');
  if (target.status === 'PAID' || target.status === 'VOID') {
    throw new Error(`Cannot void an invoice with status ${target.status}.`);
  }
  target.status = 'VOID';
  return { ...target };
}

export async function bulkSendInvoicesApi(ids: string[]): Promise<{ sentCount: number }> {
  await mockDelay(260);
  let sentCount = 0;
  const nowIso = new Date().toISOString();
  for (const id of ids) {
    const inv = mockDb.invoices.find((i) => i.id === id);
    if (inv && inv.status === 'DRAFT') {
      inv.status = 'SENT';
      inv.sentAt = nowIso;
      sentCount += 1;
    }
  }
  return { sentCount };
}

export async function bulkVoidInvoicesApi(ids: string[]): Promise<{ voidedCount: number }> {
  await mockDelay(260);
  let voidedCount = 0;
  for (const id of ids) {
    const inv = mockDb.invoices.find((i) => i.id === id);
    if (inv && (inv.status === 'DRAFT' || inv.status === 'SENT' || inv.status === 'OVERDUE')) {
      inv.status = 'VOID';
      voidedCount += 1;
    }
  }
  return { voidedCount };
}

export async function recordPaymentApi(
  id: string,
  payload: { amount: number; method: PaymentMethod; reference?: string },
): Promise<{ invoice: Invoice }> {
  await mockDelay(240);
  const target = mockDb.invoices.find((i) => i.id === id);
  if (!target) throw new Error('Invoice not found');

  const remaining = Math.max(0, target.total - target.amountPaid);
  if (payload.amount <= 0 || payload.amount > remaining) {
    throw new Error('Payment amount must be greater than zero and cannot exceed balance due.');
  }

  const paidAt = new Date().toISOString();
  const payment = {
    id: createMockId('pay'),
    invoiceId: target.id,
    amount: payload.amount,
    method: payload.method,
    reference: payload.reference?.trim() || null,
    paidAt,
  };

  target.payments = [payment, ...(target.payments ?? [])];
  target.amountPaid += payload.amount;

  if (target.amountPaid >= target.total) {
    target.status = 'PAID';
    target.paidAt = paidAt;
  } else {
    target.status = 'PARTIALLY_PAID';
  }

  return { invoice: { ...target } };
}

export async function downloadInvoicePdfApi(_id: string, _filename: string): Promise<void> {
  void _id;
  void _filename;
  await mockDelay(120);
  window.print();
}
