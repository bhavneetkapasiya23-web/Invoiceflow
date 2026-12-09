import { User } from '../types';
import { http, setAccessToken } from './http';

export interface AuthResponse {
  user: User;
  accessToken: string;
}

export async function loginApi(payload: { email: string; password: string }): Promise<AuthResponse> {
  const { data } = await http.post<AuthResponse>('/auth/login', payload);
  setAccessToken(data.accessToken);
  return data;
}

export async function registerApi(payload: {
  name: string;
  email: string;
  password: string;
  businessName?: string;
  state?: string;
}): Promise<AuthResponse> {
  const { data } = await http.post<AuthResponse>('/auth/register', payload);
  setAccessToken(data.accessToken);
  return data;
}

export async function refreshApi(): Promise<AuthResponse> {
  const { data } = await http.post<AuthResponse>('/auth/refresh');
  setAccessToken(data.accessToken);
  return data;
}

export async function logoutApi(): Promise<void> {
  await http.post('/auth/logout');
  setAccessToken(null);
}

export async function fetchMeApi(): Promise<User> {
  const { data } = await http.get<{ user: User }>('/auth/me');
  return data.user;
}

export async function updateBusinessApi(payload: {
  name?: string;
  businessName?: string | null;
  gstin?: string | null;
  address?: string | null;
  state?: string | null;
  logoUrl?: string | null;
  invoicePrefix?: string;
}): Promise<User> {
  const { data } = await http.patch<{ user: User }>('/me/business', payload);
  return data.user;
}
