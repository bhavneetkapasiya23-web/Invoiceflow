import { Client, Pagination } from '../types';
import { http } from './http';

export async function listClientsApi(params: {
  search?: string;
  page?: number;
  limit?: number;
}): Promise<{ items: Client[]; pagination: Pagination }> {
  const { data } = await http.get<{ items: Client[]; pagination: Pagination }>('/clients', {
    params,
  });
  return data;
}

export async function createClientApi(payload: {
  name: string;
  email: string;
  gstin?: string | null;
  address?: string | null;
  state?: string | null;
}): Promise<Client> {
  const { data } = await http.post<{ client: Client }>('/clients', payload);
  return data.client;
}

export async function updateClientApi(
  id: string,
  payload: {
    name?: string;
    email?: string;
    gstin?: string | null;
    address?: string | null;
    state?: string | null;
  },
): Promise<Client> {
  const { data } = await http.patch<{ client: Client }>(`/clients/${id}`, payload);
  return data.client;
}

export async function deleteClientApi(id: string): Promise<void> {
  await http.delete(`/clients/${id}`);
}
