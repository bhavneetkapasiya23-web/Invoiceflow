export type InvoiceStatus =
  | 'DRAFT'
  | 'SENT'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'OVERDUE'
  | 'VOID';

export type Frequency = 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';

export interface User {
  id: string;
  email: string;
  name: string;
  businessName: string | null;
  gstin: string | null;
  address: string | null;
  state: string | null;
  logoUrl: string | null;
  invoicePrefix: string;
  nextInvoiceSeq: number;
  createdAt: string;
}

export interface Client {
  id: string;
  userId: string;
  name: string;
  email: string;
  gstin: string | null;
  address: string | null;
  state: string | null;
  createdAt: string;
  _count?: { invoices: number };
}

export interface InvoiceItem {
  id?: string;
  description: string;
  quantity: number;
  rate: number; // paise
  discount: number; // paise
  gstRate: number;
  taxable: number; // paise
  taxAmount: number; // paise
}

export interface Payment {
  id: string;
  invoiceId?: string;
  amount: number; // paise
  method: string;
  stripeSessionId?: string | null;
  paidAt: string;
}

export interface Invoice {
  id: string;
  userId: string;
  clientId: string;
  number: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  currency: string;
  subtotal: number;
  discountTotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  amountPaid: number;
  notes: string | null;
  publicToken: string;
  sentAt: string | null;
  paidAt: string | null;
  lastReminderAt?: string | null;
  createdAt: string;
  client?: Pick<Client, 'id' | 'name' | 'email' | 'gstin' | 'address' | 'state'>;
  user?: Pick<
    User,
    'name' | 'email' | 'businessName' | 'gstin' | 'address' | 'state' | 'logoUrl'
  >;
  items?: InvoiceItem[];
  payments?: Payment[];
}

export interface PublicInvoice {
  number: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  currency: string;
  subtotal: number;
  discountTotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
  notes: string | null;
  sentAt: string | null;
  paidAt: string | null;
  publicToken: string;
  business: Pick<
    User,
    'name' | 'email' | 'businessName' | 'gstin' | 'address' | 'state' | 'logoUrl'
  >;
  client: Pick<Client, 'name' | 'email' | 'gstin' | 'address' | 'state'>;
  items: InvoiceItem[];
  payments: Array<Pick<Payment, 'amount' | 'method' | 'paidAt'>>;
}

export interface RecurringInvoice {
  id: string;
  userId: string;
  clientId: string;
  frequency: Frequency;
  nextRunAt: string;
  endsAt: string | null;
  active: boolean;
  templateJson: {
    dueInDays: number;
    notes?: string | null;
    autoSend: boolean;
    items: Array<{
      description: string;
      quantity: number;
      rate: number;
      discount?: number;
      gstRate: number;
    }>;
  };
  client?: Pick<Client, 'id' | 'name' | 'email' | 'state'>;
  _count?: { invoices: number };
}

export interface DashboardSummary {
  totalRevenue: number;
  outstandingAmount: number;
  overdueAmount: number;
  paidThisMonth: number;
  countsByStatus: Record<InvoiceStatus, number>;
}

export interface RevenueMonthPoint {
  month: string;
  label: string;
  revenue: number;
}

export interface TopClient {
  clientId: string;
  name: string;
  email: string;
  state: string | null;
  invoiceCount: number;
  totalBilled: number;
  totalPaid: number;
  outstanding: number;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
