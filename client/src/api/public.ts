import { PublicInvoice } from '../types';
import { API_BASE_URL, http } from './http';

export async function getPublicInvoiceApi(token: string): Promise<PublicInvoice> {
  const { data } = await http.get<{ invoice: PublicInvoice }>(`/public/invoices/${token}`);
  return data.invoice;
}

export async function createPublicCheckoutApi(token: string): Promise<{ url: string }> {
  const { data } = await http.post<{ url: string }>(`/public/invoices/${token}/pay`);
  return data;
}

export function getPublicPdfUrl(token: string): string {
  return `${API_BASE_URL}/public/invoices/${token}/pdf`;
}
