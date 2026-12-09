import { Client, Invoice, Pagination } from '../types';
import { createMockId, mockDb, mockDelay } from './mockDb';

export interface ClientPayload {
  name: string;
  email: string;
  gstin?: string | null;
  address?: string | null;
  state?: string | null;
}

function enrichClient(client: Client): Client {
  const clientInvoices = mockDb.invoices.filter((i) => i.clientId === client.id);
  const billable = clientInvoices.filter((i) => i.status !== 'DRAFT' && i.status !== 'VOID');
  return {
    ...client,
    _count: { invoices: clientInvoices.length },
    totalBilled: billable.reduce((sum, i) => sum + i.total, 0),
    totalPaid: billable.reduce((sum, i) => sum + i.amountPaid, 0),
  };
}

export async function listClientsApi(params: {
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ items: Client[]; pagination: Pagination }> {
  await mockDelay(190);
  const q = (params.search ?? '').trim().toLowerCase();
  const filtered = mockDb.clients
    .filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.state ?? '').toLowerCase().includes(q) ||
        (c.gstin ?? '').toLowerCase().includes(q)
      );
    })
    .map(enrichClient);

  const page = Math.max(1, params.page ?? 1);
  const limit = Math.max(1, params.limit ?? 50);
  const start = (page - 1) * limit;
  const items = filtered.slice(start, start + limit);

  return {
    items,
    pagination: {
      page,
      limit,
      total: filtered.length,
      totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
    },
  };
}

export async function getClientApi(id: string): Promise<Client> {
  await mockDelay(150);
  const found = mockDb.clients.find((c) => c.id === id);
  if (!found) {
    throw new Error('Client not found');
  }
  return enrichClient(found);
}

export async function getClientInvoicesApi(clientId: string): Promise<Invoice[]> {
  await mockDelay(170);
  return mockDb.invoices
    .filter((i) => i.clientId === clientId)
    .sort((a, b) => new Date(b.issueDate).getTime() - new Date(a.issueDate).getTime())
    .map((i) => ({ ...i }));
}

export async function createClientApi(payload: ClientPayload): Promise<Client> {
  await mockDelay(230);
  const created: Client = {
    id: createMockId('cli'),
    userId: mockDb.user.id,
    name: payload.name.trim(),
    email: payload.email.trim(),
    gstin: payload.gstin?.trim() ? payload.gstin.trim().toUpperCase() : null,
    address: payload.address?.trim() || null,
    state: payload.state || null,
    createdAt: new Date().toISOString(),
  };
  mockDb.clients.unshift(created);
  return enrichClient(created);
}

export async function updateClientApi(
  id: string,
  payload: Partial<ClientPayload>,
): Promise<Client> {
  await mockDelay(220);
  const target = mockDb.clients.find((c) => c.id === id);
  if (!target) {
    throw new Error('Client not found');
  }
  if (payload.name !== undefined) target.name = payload.name.trim();
  if (payload.email !== undefined) target.email = payload.email.trim();
  if (payload.gstin !== undefined) {
    target.gstin = payload.gstin?.trim() ? payload.gstin.trim().toUpperCase() : null;
  }
  if (payload.address !== undefined) target.address = payload.address?.trim() || null;
  if (payload.state !== undefined) target.state = payload.state || null;

  for (const inv of mockDb.invoices) {
    if (inv.clientId === target.id) {
      inv.client = {
        id: target.id,
        name: target.name,
        email: target.email,
        gstin: target.gstin,
        address: target.address,
        state: target.state,
      };
    }
  }
  return enrichClient(target);
}

export async function deleteClientApi(id: string): Promise<{ deleted: boolean }> {
  await mockDelay(200);
  const hasInvoices = mockDb.invoices.some((i) => i.clientId === id);
  if (hasInvoices) {
    throw new Error('Cannot delete a client with existing invoices.');
  }
  const idx = mockDb.clients.findIndex((c) => c.id === id);
  if (idx === -1) {
    throw new Error('Client not found');
  }
  mockDb.clients.splice(idx, 1);
  return { deleted: true };
}
