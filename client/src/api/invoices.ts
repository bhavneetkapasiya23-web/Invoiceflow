import { Invoice, InvoiceStatus, Pagination } from '../types';
import { http } from './http';

export interface InvoiceInputPayload {
  clientId: string;
  issueDate: string;
  dueDate: string;
  notes?: string | null;
  items: Array<{
    description: string;
    quantity: number;
    rate: number;
    discount?: number;
    gstRate: number;
  }>;
}

export async function listInvoicesApi(params: {
  status?: InvoiceStatus | '';
  clientId?: string;
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ items: Invoice[]; pagination: Pagination }> {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== undefined),
  );
  const { data } = await http.get<{ items: Invoice[]; pagination: Pagination }>('/invoices', {
    params: cleanParams,
  });
  return data;
}

export async function getInvoiceApi(id: string): Promise<Invoice> {
  const { data } = await http.get<{ invoice: Invoice }>(`/invoices/${id}`);
  return data.invoice;
}

export async function createInvoiceApi(payload: InvoiceInputPayload): Promise<Invoice> {
  const { data } = await http.post<{ invoice: Invoice }>('/invoices', payload);
  return data.invoice;
}

export async function updateInvoiceApi(
  id: string,
  payload: Partial<InvoiceInputPayload>,
): Promise<Invoice> {
  const { data } = await http.patch<{ invoice: Invoice }>(`/invoices/${id}`, payload);
  return data.invoice;
}

export async function sendInvoiceApi(
  id: string,
): Promise<{ invoice: Invoice; email: { messageId: string; previewUrl?: string } }> {
  const { data } = await http.post<{
    invoice: Invoice;
    email: { messageId: string; previewUrl?: string };
  }>(`/invoices/${id}/send`);
  return data;
}

export async function voidInvoiceApi(id: string): Promise<Invoice> {
  const { data } = await http.post<{ invoice: Invoice }>(`/invoices/${id}/void`);
  return data.invoice;
}

export async function recordPaymentApi(
  id: string,
  payload: { amount: number; method: 'cash' | 'bank_transfer' | 'upi' | 'cheque' | 'other' },
): Promise<{ invoice: Invoice }> {
  const { data } = await http.post<{ invoice: Invoice }>(`/invoices/${id}/record-payment`, payload);
  return data;
}

export async function downloadInvoicePdfApi(id: string, filename: string): Promise<void> {
  const response = await http.get(`/invoices/${id}/pdf`, { responseType: 'blob' });
  const blobUrl = URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = `${filename}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(blobUrl);
}
