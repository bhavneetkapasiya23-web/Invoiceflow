import { Frequency, RecurringInvoice } from '../types';
import { http } from './http';

export async function listRecurringApi(): Promise<RecurringInvoice[]> {
  const { data } = await http.get<{ items: RecurringInvoice[] }>('/recurring');
  return data.items;
}

export async function createRecurringApi(payload: {
  clientId: string;
  frequency: Frequency;
  nextRunAt: string;
  endsAt?: string | null;
  templateJson: RecurringInvoice['templateJson'];
}): Promise<RecurringInvoice> {
  const { data } = await http.post<{ recurring: RecurringInvoice }>('/recurring', payload);
  return data.recurring;
}

export async function pauseRecurringApi(id: string): Promise<RecurringInvoice> {
  const { data } = await http.post<{ recurring: RecurringInvoice }>(`/recurring/${id}/pause`);
  return data.recurring;
}

export async function resumeRecurringApi(id: string): Promise<RecurringInvoice> {
  const { data } = await http.post<{ recurring: RecurringInvoice }>(`/recurring/${id}/resume`);
  return data.recurring;
}
