import { http } from './http';

export interface AiInvoiceDraftResult {
  draft: {
    clientName: string;
    items: Array<{
      description: string;
      quantity: number;
      rate: number; // paise
      gstRate: number;
    }>;
    dueInDays: number;
    notes: string;
  };
  matchedClientId: string | null;
  needsClientSelection: boolean;
  clientCandidates: Array<{
    id: string;
    name: string;
    email: string;
    state: string | null;
    confidence: number;
  }>;
}

export async function generateAiInvoiceDraftApi(prompt: string): Promise<AiInvoiceDraftResult> {
  const { data } = await http.post<AiInvoiceDraftResult>('/ai/invoice-draft', { prompt });
  return data;
}

export async function generateAiReminderDraftApi(
  invoiceId: string,
  tone: 'friendly' | 'firm',
): Promise<{ invoiceId: string; invoiceNumber: string; tone: string; emailText: string }> {
  const { data } = await http.post<{
    invoiceId: string;
    invoiceNumber: string;
    tone: string;
    emailText: string;
  }>('/ai/reminder-draft', { invoiceId, tone });
  return data;
}
