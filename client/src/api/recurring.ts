import { Frequency, RecurringInvoice, RecurringTemplateItem } from '../types';
import { createMockId, mockDb, mockDelay } from './mockDb';

export interface RecurringPayload {
  clientId: string;
  frequency: Frequency;
  nextRunAt: string;
  endsAt?: string | null;
  active: boolean;
  templateJson: {
    dueInDays: number;
    notes?: string | null;
    autoSend: boolean;
    items: RecurringTemplateItem[];
  };
}

export async function listRecurringApi(): Promise<RecurringInvoice[]> {
  await mockDelay(190);
  return mockDb.recurring
    .slice()
    .sort((a, b) => new Date(a.nextRunAt).getTime() - new Date(b.nextRunAt).getTime())
    .map((r) => ({ ...r }));
}

export async function createRecurringApi(payload: RecurringPayload): Promise<RecurringInvoice> {
  await mockDelay(240);
  const client = mockDb.clients.find((c) => c.id === payload.clientId);
  if (!client) throw new Error('Client not found');

  const created: RecurringInvoice = {
    id: createMockId('rec'),
    userId: mockDb.user.id,
    clientId: client.id,
    frequency: payload.frequency,
    nextRunAt: new Date(payload.nextRunAt).toISOString(),
    endsAt: payload.endsAt ? new Date(payload.endsAt).toISOString() : null,
    active: payload.active,
    templateJson: payload.templateJson,
    client: {
      id: client.id,
      name: client.name,
      email: client.email,
      state: client.state,
    },
    _count: { invoices: 0 },
  };
  mockDb.recurring.unshift(created);
  return { ...created };
}

export async function updateRecurringApi(
  id: string,
  payload: Partial<RecurringPayload>,
): Promise<RecurringInvoice> {
  await mockDelay(220);
  const target = mockDb.recurring.find((r) => r.id === id);
  if (!target) throw new Error('Recurring schedule not found');

  if (payload.clientId) {
    const client = mockDb.clients.find((c) => c.id === payload.clientId);
    if (!client) throw new Error('Client not found');
    target.clientId = client.id;
    target.client = {
      id: client.id,
      name: client.name,
      email: client.email,
      state: client.state,
    };
  }
  if (payload.frequency) target.frequency = payload.frequency;
  if (payload.nextRunAt) target.nextRunAt = new Date(payload.nextRunAt).toISOString();
  if (payload.endsAt !== undefined) {
    target.endsAt = payload.endsAt ? new Date(payload.endsAt).toISOString() : null;
  }
  if (payload.active !== undefined) target.active = payload.active;
  if (payload.templateJson) target.templateJson = payload.templateJson;

  return { ...target };
}

export async function toggleRecurringApi(id: string, active: boolean): Promise<RecurringInvoice> {
  await mockDelay(160);
  const target = mockDb.recurring.find((r) => r.id === id);
  if (!target) throw new Error('Recurring schedule not found');
  target.active = active;
  return { ...target };
}

export async function deleteRecurringApi(id: string): Promise<{ deleted: boolean }> {
  await mockDelay(180);
  const idx = mockDb.recurring.findIndex((r) => r.id === id);
  if (idx === -1) throw new Error('Recurring schedule not found');
  mockDb.recurring.splice(idx, 1);
  return { deleted: true };
}
