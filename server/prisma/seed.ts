import bcrypt from 'bcryptjs';
import { Frequency, InvoiceStatus, PrismaClient } from '@prisma/client';
import { calculateGst } from '../src/services/gstService';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding InvoiceFlow database...');

  const email = 'demo@invoiceflow.in';
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log('Demo user already exists, skipping seed to remain idempotent.');
    return;
  }

  const passwordHash = await bcrypt.hash('Demo@1234', 10);

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      name: 'Bhavneet Singh',
      businessName: 'PixelCraft Digital Studio',
      gstin: '09AABCP1234F1Z5',
      address: '42 Gomti Nagar, Lucknow, Uttar Pradesh 226010',
      state: 'Uttar Pradesh',
      invoicePrefix: 'INV',
      nextInvoiceSeq: 9,
    },
  });

  const [upClient1, upClient2, mhClient, kaClient] = await Promise.all([
    prisma.client.create({
      data: {
        userId: user.id,
        name: 'Aarav Retail Pvt Ltd',
        email: 'billing@aaravretail.in',
        gstin: '09AADCA9981K1Z2',
        address: 'Sector 18, Noida, Uttar Pradesh 201301',
        state: 'Uttar Pradesh',
      },
    }),
    prisma.client.create({
      data: {
        userId: user.id,
        name: 'Kashi Wellness Studio',
        email: 'accounts@kashiwellness.in',
        gstin: '09BBBCK4421M1Z8',
        address: 'Sigra, Varanasi, Uttar Pradesh 221010',
        state: 'Uttar Pradesh',
      },
    }),
    prisma.client.create({
      data: {
        userId: user.id,
        name: 'Verma FinTech Solutions',
        email: 'finance@vermafintech.com',
        gstin: '27AAACV5512N1Z4',
        address: 'Bandra Kurla Complex, Mumbai, Maharashtra 400051',
        state: 'Maharashtra',
      },
    }),
    prisma.client.create({
      data: {
        userId: user.id,
        name: 'Deccan Cloud Labs',
        email: 'ap@deccancloud.io',
        gstin: '29AABCD7719P1Z9',
        address: 'Indiranagar, Bengaluru, Karnataka 560038',
        state: 'Karnataka',
      },
    }),
  ]);

  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
  const daysAhead = (d: number) => new Date(now.getTime() + d * 24 * 60 * 60 * 1000);
  const year = now.getFullYear();

  const specs = [
    {
      number: `INV-${year}-0001`,
      client: upClient1,
      status: InvoiceStatus.PAID,
      issueDate: daysAgo(75),
      dueDate: daysAgo(60),
      sentAt: daysAgo(75),
      paidAt: daysAgo(62),
      paidRatio: 1,
      notes: 'Thank you for your business! Paid via Stripe.',
      items: [
        { description: 'E-commerce UI/UX Redesign', quantity: 1, rate: 4500000, discount: 0, gstRate: 18 },
        { description: 'Design System Tokens', quantity: 10, rate: 150000, discount: 100000, gstRate: 18 },
      ],
    },
    {
      number: `INV-${year}-0002`,
      client: mhClient,
      status: InvoiceStatus.PAID,
      issueDate: daysAgo(50),
      dueDate: daysAgo(35),
      sentAt: daysAgo(50),
      paidAt: daysAgo(38),
      paidRatio: 1,
      notes: 'Inter-state SaaS consulting retainer.',
      items: [
        { description: 'Full-Stack Architecture Sprint', quantity: 40, rate: 250000, discount: 0, gstRate: 18 },
      ],
    },
    {
      number: `INV-${year}-0003`,
      client: kaClient,
      status: InvoiceStatus.PAID,
      issueDate: daysAgo(22),
      dueDate: daysAgo(8),
      sentAt: daysAgo(22),
      paidAt: daysAgo(10),
      paidRatio: 1,
      notes: 'API performance audit & optimization.',
      items: [
        { description: 'PostgreSQL Query Tuning', quantity: 12, rate: 300000, discount: 200000, gstRate: 18 },
        { description: 'Load Testing Report', quantity: 1, rate: 1200000, discount: 0, gstRate: 18 },
      ],
    },
    {
      number: `INV-${year}-0004`,
      client: upClient2,
      status: InvoiceStatus.PARTIALLY_PAID,
      issueDate: daysAgo(18),
      dueDate: daysAhead(12),
      sentAt: daysAgo(18),
      paidAt: null,
      paidRatio: 0.5,
      notes: '50% advance received via bank transfer.',
      items: [
        { description: 'Booking Portal Development', quantity: 1, rate: 6000000, discount: 500000, gstRate: 18 },
      ],
    },
    {
      number: `INV-${year}-0005`,
      client: mhClient,
      status: InvoiceStatus.OVERDUE,
      issueDate: daysAgo(30),
      dueDate: daysAgo(5),
      sentAt: daysAgo(30),
      paidAt: null,
      paidRatio: 0,
      notes: 'Payment overdue — kindly clear at earliest convenience.',
      items: [
        { description: 'Stripe Billing Integration', quantity: 1, rate: 3500000, discount: 0, gstRate: 18 },
      ],
    },
    {
      number: `INV-${year}-0006`,
      client: kaClient,
      status: InvoiceStatus.SENT,
      issueDate: daysAgo(5),
      dueDate: daysAhead(10),
      sentAt: daysAgo(5),
      paidAt: null,
      paidRatio: 0,
      notes: 'Net 15 payment terms.',
      items: [
        { description: 'Cloud Infrastructure Audit', quantity: 8, rate: 200000, discount: 0, gstRate: 18 },
        { description: 'SSL & Security Hardening', quantity: 1, rate: 800000, discount: 0, gstRate: 12 },
      ],
    },
    {
      number: `INV-${year}-0007`,
      client: upClient1,
      status: InvoiceStatus.DRAFT,
      issueDate: now,
      dueDate: daysAhead(15),
      sentAt: null,
      paidAt: null,
      paidRatio: 0,
      notes: 'Draft invoice awaiting client confirmation.',
      items: [
        { description: 'Monthly Frontend Maintenance', quantity: 1, rate: 2500000, discount: 0, gstRate: 18 },
      ],
    },
    {
      number: `INV-${year}-0008`,
      client: upClient2,
      status: InvoiceStatus.VOID,
      issueDate: daysAgo(40),
      dueDate: daysAgo(25),
      sentAt: daysAgo(40),
      paidAt: null,
      paidRatio: 0,
      notes: 'Cancelled due to scope revision.',
      items: [
        { description: 'Legacy Landing Page Mockup', quantity: 1, rate: 1000000, discount: 0, gstRate: 18 },
      ],
    },
  ];

  for (const spec of specs) {
    const gst = calculateGst(user.state, spec.client.state, spec.items);
    const amountPaid =
      spec.paidRatio === 1
        ? gst.total
        : spec.paidRatio > 0
          ? Math.floor(gst.total * spec.paidRatio)
          : 0;

    const invoice = await prisma.invoice.create({
      data: {
        userId: user.id,
        clientId: spec.client.id,
        number: spec.number,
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
        sentAt: spec.sentAt,
        paidAt: spec.paidAt,
        items: {
          create: gst.items,
        },
      },
    });

    if (amountPaid > 0) {
      await prisma.payment.create({
        data: {
          invoiceId: invoice.id,
          amount: amountPaid,
          method: spec.status === InvoiceStatus.PAID ? 'stripe' : 'bank_transfer',
          paidAt: spec.paidAt ?? daysAgo(12),
        },
      });
    }
  }

  await prisma.recurringInvoice.createMany({
    data: [
      {
        userId: user.id,
        clientId: upClient1.id,
        frequency: Frequency.MONTHLY,
        nextRunAt: daysAhead(7),
        active: true,
        templateJson: {
          dueInDays: 15,
          notes: 'Monthly design & frontend support retainer.',
          autoSend: false,
          items: [
            {
              description: 'Monthly Design & Frontend Retainer',
              quantity: 1,
              rate: 2500000,
              discount: 0,
              gstRate: 18,
            },
          ],
        },
      },
      {
        userId: user.id,
        clientId: mhClient.id,
        frequency: Frequency.QUARTERLY,
        nextRunAt: daysAhead(30),
        active: true,
        templateJson: {
          dueInDays: 14,
          notes: 'Quarterly architecture advisory.',
          autoSend: true,
          items: [
            {
              description: 'Quarterly Engineering Advisory',
              quantity: 1,
              rate: 7500000,
              discount: 0,
              gstRate: 18,
            },
          ],
        },
      },
    ],
  });

  console.log('Seed completed: demo@invoiceflow.in / Demo@1234');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
