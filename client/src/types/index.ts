export type InvoiceStatus =
  | 'DRAFT'
  | 'SENT'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'OVERDUE'
  | 'VOID';

export type Frequency = 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';

export type DateRangePreset = '7D' | '30D' | '12M';

export type PaymentMethod = 'stripe' | 'upi' | 'bank_transfer' | 'cash' | 'cheque' | 'other';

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
  defaultDueDays: number;
  defaultNotes: string | null;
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
  totalBilled?: number;
  totalPaid?: number;
}

export interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  rate: number; // integer paise
  discount: number; // integer paise
  gstRate: number; // 0 | 5 | 12 | 18 | 28
  taxable: number; // integer paise
  taxAmount: number; // integer paise
}

export interface Payment {
  id: string;
  invoiceId: string;
  amount: number; // integer paise
  method: PaymentMethod;
  reference?: string | null;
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
  viewedAt: string | null;
  paidAt: string | null;
  lastReminderAt: string | null;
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
  id: string;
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
  payments: Array<Pick<Payment, 'id' | 'amount' | 'method' | 'paidAt'>>;
}

export interface RecurringTemplateItem {
  description: string;
  quantity: number;
  rate: number; // paise
  discount: number; // paise
  gstRate: number;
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
    items: RecurringTemplateItem[];
  };
  client?: Pick<Client, 'id' | 'name' | 'email' | 'state'>;
  _count?: { invoices: number };
}

export interface DashboardSummary {
  totalRevenue: number;
  outstandingAmount: number;
  overdueAmount: number;
  paidThisMonth: number;
  trends: {
    revenuePct: number;
    outstandingPct: number;
    overdueCount: number;
    paidMonthPct: number;
  };
  countsByStatus: Record<InvoiceStatus, number>;
}

export interface RevenueMonthPoint {
  month: string;
  label: string;
  revenue: number; // paise
  invoiceCount: number;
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

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  timeAgo: string;
  invoiceId?: string;
  tone: 'sage' | 'amber' | 'rose' | 'accent';
  read: boolean;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
