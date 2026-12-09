import {
  Client,
  Frequency,
  Invoice,
  InvoiceItem,
  InvoiceStatus,
  NotificationItem,
  Payment,
  PaymentMethod,
  RecurringInvoice,
  User,
} from '../types';
import { previewGst } from '../utils/format';

export function mockDelay(ms = 220): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export function createMockId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

const NOW = new Date();
const YEAR = NOW.getFullYear();

function daysAgo(days: number): string {
  return new Date(NOW.getTime() - days * 86_400_000).toISOString();
}

function daysAhead(days: number): string {
  return new Date(NOW.getTime() + days * 86_400_000).toISOString();
}

function monthsAgoDate(monthsBack: number, dayOfMonth = 14): string {
  const d = new Date(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth() - monthsBack, dayOfMonth, 9, 30));
  return d.toISOString();
}

export interface MockStore {
  user: User;
  clients: Client[];
  invoices: Invoice[];
  recurring: RecurringInvoice[];
  notifications: NotificationItem[];
}

function buildSeedStore(): MockStore {
  const user: User = {
    id: 'usr_pixelcraft',
    email: 'demo@invoiceflow.in',
    name: 'Bhavneet Singh',
    businessName: 'PixelCraft Digital Studio',
    gstin: '09AABCP1234F1Z5',
    address: '42 Gomti Nagar, Lucknow, Uttar Pradesh 226010',
    state: 'Uttar Pradesh',
    logoUrl: null,
    invoicePrefix: 'INV',
    nextInvoiceSeq: 19,
    defaultDueDays: 15,
    defaultNotes:
      'Thank you for your business. Please reference the invoice number during NEFT/UPI transfers.',
    createdAt: monthsAgoDate(14, 4),
  };

  const clients: Client[] = [
    {
      id: 'cli_aarav',
      userId: user.id,
      name: 'Aarav Retail Pvt Ltd',
      email: 'billing@aaravretail.in',
      gstin: '09AADCA9981K1Z2',
      address: 'Sector 18, Noida, Uttar Pradesh 201301',
      state: 'Uttar Pradesh',
      createdAt: monthsAgoDate(13, 6),
    },
    {
      id: 'cli_kashi',
      userId: user.id,
      name: 'Kashi Wellness Studio',
      email: 'accounts@kashiwellness.in',
      gstin: '09BBBCK4421M1Z8',
      address: 'Sigra Main Road, Varanasi, Uttar Pradesh 221010',
      state: 'Uttar Pradesh',
      createdAt: monthsAgoDate(12, 11),
    },
    {
      id: 'cli_verma',
      userId: user.id,
      name: 'Verma FinTech Solutions',
      email: 'finance@vermafintech.com',
      gstin: '27AAACV5512N1Z4',
      address: 'Bandra Kurla Complex, Mumbai, Maharashtra 400051',
      state: 'Maharashtra',
      createdAt: monthsAgoDate(11, 2),
    },
    {
      id: 'cli_deccan',
      userId: user.id,
      name: 'Deccan Cloud Labs',
      email: 'ap@deccancloud.io',
      gstin: '29AABCD7719P1Z9',
      address: '100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038',
      state: 'Karnataka',
      createdAt: monthsAgoDate(10, 19),
    },
    {
      id: 'cli_sabarmati',
      userId: user.id,
      name: 'Sabarmati Logistics Co.',
      email: 'payables@sabarmatilogistics.in',
      gstin: '24AAACS3381R1Z6',
      address: 'SG Highway, Bodakdev, Ahmedabad, Gujarat 380054',
      state: 'Gujarat',
      createdAt: monthsAgoDate(8, 8),
    },
    {
      id: 'cli_indraprastha',
      userId: user.id,
      name: 'Indraprastha Media House',
      email: 'accounts@indraprasthamedia.in',
      gstin: '07AAACI6129D1Z1',
      address: 'Connaught Place, Block H, New Delhi, Delhi 110001',
      state: 'Delhi',
      createdAt: monthsAgoDate(6, 15),
    },
  ];

  const clientById = new Map(clients.map((c) => [c.id, c]));

  interface SeedInvoiceSpec {
    seq: number;
    clientId: string;
    status: InvoiceStatus;
    issueDate: string;
    dueDate: string;
    sentAt: string | null;
    viewedAt: string | null;
    paidAt: string | null;
    paidRatio: number;
    method: PaymentMethod;
    notes: string;
    token: string;
    items: Array<{
      description: string;
      quantity: number;
      rate: number; // paise
      discount: number; // paise
      gstRate: number;
    }>;
  }

  const invoiceSpecs: SeedInvoiceSpec[] = [
    {
      seq: 1,
      clientId: 'cli_aarav',
      status: 'PAID',
      issueDate: monthsAgoDate(11, 5),
      dueDate: monthsAgoDate(11, 20),
      sentAt: monthsAgoDate(11, 5),
      viewedAt: monthsAgoDate(11, 6),
      paidAt: monthsAgoDate(11, 16),
      paidRatio: 1,
      method: 'bank_transfer',
      notes: 'Storefront discovery sprint and wireframes.',
      token: 'pub_inv_0001',
      items: [
        { description: 'UX Discovery & Storefront Audit', quantity: 1, rate: 3800000, discount: 0, gstRate: 18 },
        { description: 'Interactive Figma Prototype', quantity: 1, rate: 2200000, discount: 150000, gstRate: 18 },
      ],
    },
    {
      seq: 2,
      clientId: 'cli_verma',
      status: 'PAID',
      issueDate: monthsAgoDate(10, 7),
      dueDate: monthsAgoDate(10, 22),
      sentAt: monthsAgoDate(10, 7),
      viewedAt: monthsAgoDate(10, 8),
      paidAt: monthsAgoDate(10, 18),
      paidRatio: 1,
      method: 'stripe',
      notes: 'Inter-state design system consulting.',
      token: 'pub_inv_0002',
      items: [
        { description: 'Design System Architecture', quantity: 30, rate: 250000, discount: 0, gstRate: 18 },
      ],
    },
    {
      seq: 3,
      clientId: 'cli_kashi',
      status: 'PAID',
      issueDate: monthsAgoDate(9, 10),
      dueDate: monthsAgoDate(9, 25),
      sentAt: monthsAgoDate(9, 10),
      viewedAt: monthsAgoDate(9, 11),
      paidAt: monthsAgoDate(9, 21),
      paidRatio: 1,
      method: 'upi',
      notes: 'Brand refresh and wellness appointment landing page.',
      token: 'pub_inv_0003',
      items: [
        { description: 'Brand Identity & Typography Guide', quantity: 1, rate: 3200000, discount: 0, gstRate: 18 },
        { description: 'Responsive Website Build', quantity: 1, rate: 2800000, discount: 200000, gstRate: 18 },
      ],
    },
    {
      seq: 4,
      clientId: 'cli_deccan',
      status: 'PAID',
      issueDate: monthsAgoDate(8, 4),
      dueDate: monthsAgoDate(8, 19),
      sentAt: monthsAgoDate(8, 4),
      viewedAt: monthsAgoDate(8, 5),
      paidAt: monthsAgoDate(8, 15),
      paidRatio: 1,
      method: 'bank_transfer',
      notes: 'Cloud console dashboard React migration.',
      token: 'pub_inv_0004',
      items: [
        { description: 'Frontend Engineering Sprint (React + TS)', quantity: 40, rate: 220000, discount: 0, gstRate: 18 },
      ],
    },
    {
      seq: 5,
      clientId: 'cli_sabarmati',
      status: 'PAID',
      issueDate: monthsAgoDate(7, 9),
      dueDate: monthsAgoDate(7, 24),
      sentAt: monthsAgoDate(7, 9),
      viewedAt: monthsAgoDate(7, 10),
      paidAt: monthsAgoDate(7, 19),
      paidRatio: 1,
      method: 'bank_transfer',
      notes: 'Fleet tracking portal UI and dispatch views.',
      token: 'pub_inv_0005',
      items: [
        { description: 'Logistics Portal Interface Design', quantity: 1, rate: 5400000, discount: 300000, gstRate: 18 },
        { description: 'Shipment Label Print Templates', quantity: 4, rate: 350000, discount: 0, gstRate: 12 },
      ],
    },
    {
      seq: 6,
      clientId: 'cli_aarav',
      status: 'PAID',
      issueDate: monthsAgoDate(6, 11),
      dueDate: monthsAgoDate(6, 26),
      sentAt: monthsAgoDate(6, 11),
      viewedAt: monthsAgoDate(6, 12),
      paidAt: monthsAgoDate(6, 20),
      paidRatio: 1,
      method: 'upi',
      notes: 'E-commerce checkout conversion optimization.',
      token: 'pub_inv_0006',
      items: [
        { description: 'Checkout UX Redesign & A/B Testing', quantity: 1, rate: 4800000, discount: 0, gstRate: 18 },
        { description: 'Design System Tokens', quantity: 10, rate: 150000, discount: 100000, gstRate: 18 },
      ],
    },
    {
      seq: 7,
      clientId: 'cli_indraprastha',
      status: 'PAID',
      issueDate: monthsAgoDate(5, 6),
      dueDate: monthsAgoDate(5, 21),
      sentAt: monthsAgoDate(5, 6),
      viewedAt: monthsAgoDate(5, 7),
      paidAt: monthsAgoDate(5, 17),
      paidRatio: 1,
      method: 'bank_transfer',
      notes: 'Editorial CMS and subscription paywall design.',
      token: 'pub_inv_0007',
      items: [
        { description: 'Editorial Reader Experience Redesign', quantity: 1, rate: 6200000, discount: 200000, gstRate: 18 },
        { description: 'Subscription Paywall Components', quantity: 1, rate: 1800000, discount: 0, gstRate: 18 },
      ],
    },
    {
      seq: 8,
      clientId: 'cli_verma',
      status: 'PAID',
      issueDate: monthsAgoDate(4, 8),
      dueDate: monthsAgoDate(4, 23),
      sentAt: monthsAgoDate(4, 8),
      viewedAt: monthsAgoDate(4, 9),
      paidAt: monthsAgoDate(4, 18),
      paidRatio: 1,
      method: 'stripe',
      notes: 'Q2 Architecture & Design Retainer.',
      token: 'pub_inv_0008',
      items: [
        { description: 'Full-Stack Architecture Sprint', quantity: 40, rate: 250000, discount: 0, gstRate: 18 },
      ],
    },
    {
      seq: 9,
      clientId: 'cli_deccan',
      status: 'PAID',
      issueDate: monthsAgoDate(3, 5),
      dueDate: monthsAgoDate(3, 20),
      sentAt: monthsAgoDate(3, 5),
      viewedAt: monthsAgoDate(3, 6),
      paidAt: monthsAgoDate(3, 14),
      paidRatio: 1,
      method: 'bank_transfer',
      notes: 'Observability dashboard & query profiling.',
      token: 'pub_inv_0009',
      items: [
        { description: 'API Performance Audit & Optimization', quantity: 16, rate: 300000, discount: 200000, gstRate: 18 },
        { description: 'Load Testing Report & Runbook', quantity: 1, rate: 1400000, discount: 0, gstRate: 18 },
      ],
    },
    {
      seq: 10,
      clientId: 'cli_sabarmati',
      status: 'PAID',
      issueDate: monthsAgoDate(2, 10),
      dueDate: monthsAgoDate(2, 25),
      sentAt: monthsAgoDate(2, 10),
      viewedAt: monthsAgoDate(2, 11),
      paidAt: monthsAgoDate(2, 20),
      paidRatio: 1,
      method: 'bank_transfer',
      notes: 'Warehouse mobile scanner PWA.',
      token: 'pub_inv_0010',
      items: [
        { description: 'Barcode Scanner Web App (PWA)', quantity: 1, rate: 7200000, discount: 0, gstRate: 18 },
      ],
    },
    {
      seq: 11,
      clientId: 'cli_kashi',
      status: 'VOID',
      issueDate: monthsAgoDate(2, 3),
      dueDate: monthsAgoDate(2, 18),
      sentAt: monthsAgoDate(2, 3),
      viewedAt: monthsAgoDate(2, 4),
      paidAt: null,
      paidRatio: 0,
      method: 'upi',
      notes: 'Cancelled due to revised campaign scope.',
      token: 'pub_inv_0011',
      items: [
        { description: 'Legacy Landing Page Mockup', quantity: 1, rate: 1200000, discount: 0, gstRate: 18 },
      ],
    },
    {
      seq: 12,
      clientId: 'cli_aarav',
      status: 'PAID',
      issueDate: monthsAgoDate(1, 9),
      dueDate: monthsAgoDate(1, 24),
      sentAt: monthsAgoDate(1, 9),
      viewedAt: monthsAgoDate(1, 10),
      paidAt: monthsAgoDate(1, 19),
      paidRatio: 1,
      method: 'stripe',
      notes: 'Monthly storefront maintenance & analytics.',
      token: 'pub_inv_0012',
      items: [
        { description: 'Monthly Frontend Retainer', quantity: 1, rate: 3200000, discount: 0, gstRate: 18 },
        { description: 'Festival Campaign Micro-site', quantity: 1, rate: 2600000, discount: 100000, gstRate: 18 },
      ],
    },
    {
      seq: 13,
      clientId: 'cli_deccan',
      status: 'PAID',
      issueDate: daysAgo(14),
      dueDate: daysAgo(2),
      sentAt: daysAgo(14),
      viewedAt: daysAgo(13),
      paidAt: daysAgo(3),
      paidRatio: 1,
      method: 'bank_transfer',
      notes: 'Billing portal UI & real-time usage graphs.',
      token: 'pub_inv_0013',
      items: [
        { description: 'Usage Metering Dashboard UI', quantity: 1, rate: 5800000, discount: 0, gstRate: 18 },
        { description: 'Accessibility WCAG AA Audit', quantity: 1, rate: 1600000, discount: 0, gstRate: 18 },
      ],
    },
    {
      seq: 14,
      clientId: 'cli_kashi',
      status: 'PARTIALLY_PAID',
      issueDate: daysAgo(18),
      dueDate: daysAhead(12),
      sentAt: daysAgo(18),
      viewedAt: daysAgo(17),
      paidAt: null,
      paidRatio: 0.5,
      method: 'bank_transfer',
      notes: '50% advance received via NEFT; balance due on launch.',
      token: 'pub_inv_0014',
      items: [
        { description: 'Booking Portal Development', quantity: 1, rate: 6400000, discount: 400000, gstRate: 18 },
      ],
    },
    {
      seq: 15,
      clientId: 'cli_verma',
      status: 'OVERDUE',
      issueDate: daysAgo(29),
      dueDate: daysAgo(6),
      sentAt: daysAgo(29),
      viewedAt: daysAgo(27),
      paidAt: null,
      paidRatio: 0,
      method: 'stripe',
      notes: 'Stripe billing & webhook integration milestone.',
      token: 'pub_inv_0015',
      items: [
        { description: 'Stripe Billing & Webhook Integration', quantity: 1, rate: 4200000, discount: 0, gstRate: 18 },
      ],
    },
    {
      seq: 16,
      clientId: 'cli_indraprastha',
      status: 'OVERDUE',
      issueDate: daysAgo(24),
      dueDate: daysAgo(4),
      sentAt: daysAgo(24),
      viewedAt: daysAgo(21),
      paidAt: null,
      paidRatio: 0,
      method: 'bank_transfer',
      notes: 'Newsletter archive search & performance sprint.',
      token: 'pub_inv_0016',
      items: [
        { description: 'Search Indexing & Reader Speedups', quantity: 12, rate: 220000, discount: 0, gstRate: 18 },
        { description: 'SEO Structured Data Setup', quantity: 1, rate: 800000, discount: 0, gstRate: 12 },
      ],
    },
    {
      seq: 17,
      clientId: 'cli_sabarmati',
      status: 'SENT',
      issueDate: daysAgo(4),
      dueDate: daysAhead(11),
      sentAt: daysAgo(4),
      viewedAt: daysAgo(3),
      paidAt: null,
      paidRatio: 0,
      method: 'bank_transfer',
      notes: 'Net 15 payment terms. Please share UTR once remitted.',
      token: 'pub_inv_0017',
      items: [
        { description: 'Cloud Infrastructure Audit', quantity: 8, rate: 250000, discount: 0, gstRate: 18 },
        { description: 'TLS & Security Hardening', quantity: 1, rate: 1200000, discount: 0, gstRate: 12 },
      ],
    },
    {
      seq: 18,
      clientId: 'cli_aarav',
      status: 'DRAFT',
      issueDate: daysAgo(1),
      dueDate: daysAhead(14),
      sentAt: null,
      viewedAt: null,
      paidAt: null,
      paidRatio: 0,
      method: 'upi',
      notes: 'Draft invoice awaiting client approval on extra hours.',
      token: 'pub_inv_0018',
      items: [
        { description: 'Monthly Frontend Maintenance Retainer', quantity: 1, rate: 2800000, discount: 0, gstRate: 18 },
        { description: 'Product Filtering UX Polish', quantity: 6, rate: 180000, discount: 0, gstRate: 18 },
      ],
    },
  ];

  const invoices: Invoice[] = invoiceSpecs.map((spec) => {
    const client = clientById.get(spec.clientId)!;
    const gst = previewGst(
      user.state,
      client.state,
      spec.items.map((it) => ({
        quantity: it.quantity,
        ratePaise: it.rate,
        discountPaise: it.discount,
        gstRate: it.gstRate,
      })),
    );

    const items: InvoiceItem[] = spec.items.map((it, idx) => ({
      id: `item_${spec.seq}_${idx + 1}`,
      description: it.description,
      quantity: it.quantity,
      rate: it.rate,
      discount: it.discount,
      gstRate: it.gstRate,
      taxable: gst.computedItems[idx].taxable,
      taxAmount: gst.computedItems[idx].taxAmount,
    }));

    const amountPaid =
      spec.paidRatio === 1
        ? gst.total
        : spec.paidRatio > 0
          ? Math.floor(gst.total * spec.paidRatio)
          : 0;

    const invoiceId = `inv_${String(spec.seq).padStart(4, '0')}`;
    const payments: Payment[] =
      amountPaid > 0
        ? [
            {
              id: `pay_${spec.seq}_1`,
              invoiceId,
              amount: amountPaid,
              method: spec.method,
              reference:
                spec.method === 'upi'
                  ? `UPI/${YEAR}${spec.seq}9842`
                  : spec.method === 'stripe'
                    ? `ch_3Q${spec.seq}Flow9X`
                    : `NEFT/HDFC${YEAR}${spec.seq}102`,
              paidAt: spec.paidAt ?? daysAgo(10),
            },
          ]
        : [];

    const invYear = new Date(spec.issueDate).getUTCFullYear();
    return {
      id: invoiceId,
      userId: user.id,
      clientId: client.id,
      number: `INV-${invYear}-${String(spec.seq).padStart(4, '0')}`,
      status: spec.status,
      issueDate: spec.issueDate,
      dueDate: spec.dueDate,
      currency: 'inr',
      subtotal: gst.subtotal,
      discountTotal: gst.discountTotal,
      cgst: gst.cgst,
      sgst: gst.sgst,
      igst: gst.igst,
      total: gst.total,
      amountPaid,
      notes: spec.notes,
      publicToken: spec.token,
      sentAt: spec.sentAt,
      viewedAt: spec.viewedAt,
      paidAt: spec.paidAt,
      lastReminderAt: null,
      createdAt: spec.issueDate,
      client: {
        id: client.id,
        name: client.name,
        email: client.email,
        gstin: client.gstin,
        address: client.address,
        state: client.state,
      },
      user: {
        name: user.name,
        email: user.email,
        businessName: user.businessName,
        gstin: user.gstin,
        address: user.address,
        state: user.state,
        logoUrl: user.logoUrl,
      },
      items,
      payments,
    };
  });

  const recurring: RecurringInvoice[] = [
    {
      id: 'rec_1',
      userId: user.id,
      clientId: 'cli_aarav',
      frequency: 'MONTHLY' as Frequency,
      nextRunAt: daysAhead(6),
      endsAt: null,
      active: true,
      templateJson: {
        dueInDays: 15,
        notes: 'Monthly storefront design & frontend maintenance retainer.',
        autoSend: true,
        items: [
          {
            description: 'Monthly Frontend & UX Retainer',
            quantity: 1,
            rate: 2800000,
            discount: 0,
            gstRate: 18,
          },
        ],
      },
      client: {
        id: 'cli_aarav',
        name: 'Aarav Retail Pvt Ltd',
        email: 'billing@aaravretail.in',
        state: 'Uttar Pradesh',
      },
      _count: { invoices: 4 },
    },
    {
      id: 'rec_2',
      userId: user.id,
      clientId: 'cli_verma',
      frequency: 'QUARTERLY' as Frequency,
      nextRunAt: daysAhead(24),
      endsAt: null,
      active: true,
      templateJson: {
        dueInDays: 14,
        notes: 'Quarterly design systems & architecture advisory.',
        autoSend: true,
        items: [
          {
            description: 'Quarterly Engineering & Design Advisory',
            quantity: 1,
            rate: 8500000,
            discount: 0,
            gstRate: 18,
          },
        ],
      },
      client: {
        id: 'cli_verma',
        name: 'Verma FinTech Solutions',
        email: 'finance@vermafintech.com',
        state: 'Maharashtra',
      },
      _count: { invoices: 3 },
    },
    {
      id: 'rec_3',
      userId: user.id,
      clientId: 'cli_deccan',
      frequency: 'MONTHLY' as Frequency,
      nextRunAt: daysAhead(12),
      endsAt: null,
      active: true,
      templateJson: {
        dueInDays: 10,
        notes: 'Monthly cloud console UI support hours.',
        autoSend: false,
        items: [
          {
            description: 'Frontend Support Block (15 hrs)',
            quantity: 15,
            rate: 240000,
            discount: 0,
            gstRate: 18,
          },
        ],
      },
      client: {
        id: 'cli_deccan',
        name: 'Deccan Cloud Labs',
        email: 'ap@deccancloud.io',
        state: 'Karnataka',
      },
      _count: { invoices: 2 },
    },
    {
      id: 'rec_4',
      userId: user.id,
      clientId: 'cli_kashi',
      frequency: 'WEEKLY' as Frequency,
      nextRunAt: daysAhead(3),
      endsAt: null,
      active: false,
      templateJson: {
        dueInDays: 7,
        notes: 'Paused during off-season campaign break.',
        autoSend: false,
        items: [
          {
            description: 'Weekly Social & Landing Page Updates',
            quantity: 1,
            rate: 950000,
            discount: 0,
            gstRate: 18,
          },
        ],
      },
      client: {
        id: 'cli_kashi',
        name: 'Kashi Wellness Studio',
        email: 'accounts@kashiwellness.in',
        state: 'Uttar Pradesh',
      },
      _count: { invoices: 5 },
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: 'notif_1',
      title: 'Payment received from Deccan Cloud Labs',
      detail: `INV-${YEAR}-0013 settled in full via NEFT.`,
      timeAgo: '3 days ago',
      invoiceId: 'inv_0013',
      tone: 'sage',
      read: false,
    },
    {
      id: 'notif_2',
      title: 'Invoice overdue — Verma FinTech',
      detail: `INV-${YEAR}-0015 is 6 days past due date.`,
      timeAgo: '6 days ago',
      invoiceId: 'inv_0015',
      tone: 'rose',
      read: false,
    },
    {
      id: 'notif_3',
      title: 'Sabarmati Logistics viewed invoice',
      detail: `INV-${YEAR}-0017 opened via public payment link.`,
      timeAgo: '3 days ago',
      invoiceId: 'inv_0017',
      tone: 'accent',
      read: true,
    },
    {
      id: 'notif_4',
      title: 'Partial payment logged',
      detail: `Kashi Wellness Studio paid 50% advance on INV-${YEAR}-0014.`,
      timeAgo: '10 days ago',
      invoiceId: 'inv_0014',
      tone: 'amber',
      read: true,
    },
  ];

  return { user, clients, invoices, recurring, notifications };
}

export const mockDb: MockStore = buildSeedStore();
