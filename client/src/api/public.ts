import { PaymentMethod, PublicInvoice } from '../types';
import { createMockId, mockDb, mockDelay } from './mockDb';

export async function getPublicInvoiceApi(token: string): Promise<PublicInvoice> {
  await mockDelay(210);
  const inv = mockDb.invoices.find((i) => i.publicToken === token);
  if (!inv || inv.status === 'DRAFT') {
    throw new Error('This invoice link is invalid or has not been published yet.');
  }

  // Mark viewed if not already viewed
  if (!inv.viewedAt) {
    inv.viewedAt = new Date().toISOString();
  }

  return {
    id: inv.id,
    number: inv.number,
    status: inv.status,
    issueDate: inv.issueDate,
    dueDate: inv.dueDate,
    currency: inv.currency,
    subtotal: inv.subtotal,
    discountTotal: inv.discountTotal,
    cgst: inv.cgst,
    sgst: inv.sgst,
    igst: inv.igst,
    total: inv.total,
    amountPaid: inv.amountPaid,
    balanceDue: Math.max(0, inv.total - inv.amountPaid),
    notes: inv.notes,
    sentAt: inv.sentAt,
    paidAt: inv.paidAt,
    publicToken: inv.publicToken,
    business: {
      name: mockDb.user.name,
      email: mockDb.user.email,
      businessName: mockDb.user.businessName,
      gstin: mockDb.user.gstin,
      address: mockDb.user.address,
      state: mockDb.user.state,
      logoUrl: mockDb.user.logoUrl,
    },
    client: {
      name: inv.client?.name ?? 'Client',
      email: inv.client?.email ?? '',
      gstin: inv.client?.gstin ?? null,
      address: inv.client?.address ?? null,
      state: inv.client?.state ?? null,
    },
    items: (inv.items ?? []).map((it) => ({ ...it })),
    payments: (inv.payments ?? []).map((p) => ({
      id: p.id,
      amount: p.amount,
      method: p.method,
      paidAt: p.paidAt,
    })),
  };
}

export async function payPublicInvoiceApi(
  token: string,
  method: PaymentMethod = 'upi',
): Promise<PublicInvoice> {
  await mockDelay(650);
  const inv = mockDb.invoices.find((i) => i.publicToken === token);
  if (!inv) {
    throw new Error('Invoice not found.');
  }
  const remaining = Math.max(0, inv.total - inv.amountPaid);
  if (remaining <= 0) {
    throw new Error('Invoice is already paid.');
  }

  const paidAt = new Date().toISOString();
  inv.payments = [
    {
      id: createMockId('pay'),
      invoiceId: inv.id,
      amount: remaining,
      method,
      reference: `ONLINE/${Date.now().toString().slice(-6)}`,
      paidAt,
    },
    ...(inv.payments ?? []),
  ];
  inv.amountPaid = inv.total;
  inv.status = 'PAID';
  inv.paidAt = paidAt;

  return getPublicInvoiceApi(token);
}
