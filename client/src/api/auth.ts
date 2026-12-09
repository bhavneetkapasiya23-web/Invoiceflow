import { User } from '../types';
import { mockDb, mockDelay } from './mockDb';

const SESSION_KEY = 'invoiceflow_mock_signed_in';

function setSignedIn(value: boolean) {
  if (typeof window === 'undefined') return;
  try {
    if (value) {
      window.sessionStorage.setItem(SESSION_KEY, '1');
    } else {
      window.sessionStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // storage unavailable; ignore
  }
}

function isSignedIn(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export interface AuthResponse {
  user: User;
  accessToken: string;
}

export async function loginApi(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  await mockDelay(260);
  const email = payload.email.trim().toLowerCase();
  if (!email || payload.password.length < 6) {
    throw new Error('Please enter a valid email and password (min 6 characters).');
  }
  setSignedIn(true);
  if (email !== mockDb.user.email) {
    mockDb.user = {
      ...mockDb.user,
      email,
    };
  }
  return {
    user: { ...mockDb.user },
    accessToken: 'mock_jwt_access_token',
  };
}

export async function registerApi(payload: {
  name: string;
  email: string;
  password: string;
  businessName?: string;
  state?: string;
}): Promise<AuthResponse> {
  await mockDelay(280);
  setSignedIn(true);
  mockDb.user = {
    ...mockDb.user,
    name: payload.name.trim(),
    email: payload.email.trim().toLowerCase(),
    businessName: payload.businessName?.trim() || mockDb.user.businessName,
    state: payload.state || mockDb.user.state,
  };
  return {
    user: { ...mockDb.user },
    accessToken: 'mock_jwt_access_token',
  };
}

export async function refreshApi(): Promise<AuthResponse> {
  await mockDelay(140);
  if (!isSignedIn()) {
    throw new Error('Not signed in');
  }
  return {
    user: { ...mockDb.user },
    accessToken: 'mock_jwt_access_token',
  };
}

export async function logoutApi(): Promise<void> {
  await mockDelay(150);
  setSignedIn(false);
}

export async function fetchMeApi(): Promise<User> {
  await mockDelay(150);
  return { ...mockDb.user };
}

export async function updateBusinessApi(payload: {
  name?: string;
  businessName?: string | null;
  gstin?: string | null;
  address?: string | null;
  state?: string | null;
  logoUrl?: string | null;
  invoicePrefix?: string;
  defaultDueDays?: number;
  defaultNotes?: string | null;
}): Promise<User> {
  await mockDelay(240);
  mockDb.user = {
    ...mockDb.user,
    ...payload,
  };
  // Keep user snapshot on invoices synced
  for (const inv of mockDb.invoices) {
    inv.user = {
      name: mockDb.user.name,
      email: mockDb.user.email,
      businessName: mockDb.user.businessName,
      gstin: mockDb.user.gstin,
      address: mockDb.user.address,
      state: mockDb.user.state,
      logoUrl: mockDb.user.logoUrl,
    };
  }
  return { ...mockDb.user };
}

export async function changePasswordApi(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ updated: boolean }> {
  await mockDelay(260);
  if (payload.currentPassword.length < 4) {
    throw new Error('Current password is required.');
  }
  if (payload.newPassword.length < 8) {
    throw new Error('New password must be at least 8 characters.');
  }
  return { updated: true };
}