import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import Stripe from 'stripe';

const { sendInvoiceEmailMock } = vi.hoisted(() => ({
  sendInvoiceEmailMock: vi.fn(async () => ({
    messageId: 'mock-msg-id',
    previewUrl: 'https://ethereal.email/message/mock',
  })),
}));

vi.mock('../src/config/prisma', async () => {
  const { createMockPrisma } = await import('./helpers/mockPrisma');
  return { prisma: createMockPrisma() };
});

vi.mock('../src/services/emailService', () => ({
  sendInvoiceEmail: sendInvoiceEmailMock,
  sendOverdueReminderEmail: vi.fn(async () => ({ messageId: 'mock-rem-id' })),
}));

import { prisma } from '../src/config/prisma';
import { createApp } from '../src/app';
import { processStripeEvent } from '../src/modules/webhooks/stripe.routes';

const prismaInstance = prisma as any;
const app = createApp();

describe('InvoiceFlow API Integration Tests', () => {
  beforeEach(() => {
    prismaInstance.reset();
    sendInvoiceEmailMock.mockClear();
  });

  async function registerAndLogin(email: string, state = 'Uttar Pradesh') {
    const res = await request(app).post('/auth/register').send({
      name: 'Test User',
      email,
      password: 'Password@123',
      businessName: 'Studio Test',
      state,
    });
    expect(res.status).toBe(201);
    expect(res.body.user.passwordHash).toBeUndefined();
    return {
      token: res.body.accessToken as string,
      user: res.body.user,
      cookies: res.headers['set-cookie'],
    };
  }

  it('validates GSTIN and logoUrl on PATCH /me/business and never leaks passwordHash', async () => {
    const { token } = await registerAndLogin('biz@test.in');

    const badGstin = await request(app)
      .patch('/me/business')
      .set('Authorization', `Bearer ${token}`)
      .send({ gstin: 'INVALID123' });
    expect(badGstin.status).toBe(400);

    const badLogo = await request(app)
      .patch('/me/business')
      .set('Authorization', `Bearer ${token}`)
      .send({ logoUrl: 'javascript:alert(1)' });
    expect(badLogo.status).toBe(400);

    const good = await request(app)
      .patch('/me/business')
      .set('Authorization', `Bearer ${token}`)
      .send({
        gstin: '09AABCP1234F1Z5',
        logoUrl: 'https://example.com/logo.png',
        invoicePrefix: 'PFX',
      });
    expect(good.status).toBe(200);
    expect(good.body.user.gstin).toBe('09AABCP1234F1Z5');
    expect(good.body.user.passwordHash).toBeUndefined();
  });

  it('blocks cross-user (IDOR) access on clients and invoices and prevents deleting client with invoices', async () => {
    const userA = await registerAndLogin('a@test.in', 'Uttar Pradesh');
    const userB = await registerAndLogin('b@test.in', 'Maharashtra');

    // User A creates a client
    const clientRes = await request(app)
      .post('/clients')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        name: 'Client Alpha',
        email: 'alpha@client.in',
        state: 'Uttar Pradesh',
      });
    expect(clientRes.status).toBe(201);
    const clientId = clientRes.body.client.id;

    // User B tries to read/edit/delete User A's client
    const bGet = await request(app)
      .get(`/clients/${clientId}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(bGet.status).toBe(404);

    const bPatch = await request(app)
      .patch(`/clients/${clientId}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ name: 'Hacked' });
    expect(bPatch.status).toBe(404);

    // User A creates an invoice (server recomputes GST even if bogus total sent)
    const invRes = await request(app)
      .post('/invoices')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        clientId,
        issueDate: '2026-06-01',
        dueDate: '2026-06-15',
        total: 1, // ignored by Zod/server!
        items: [{ description: 'Design', quantity: 1, rate: 100000, gstRate: 18 }],
      });
    expect(invRes.status).toBe(201);
    const invoiceId = invRes.body.invoice.id;
    expect(invRes.body.invoice.cgst).toBe(9000);
    expect(invRes.body.invoice.sgst).toBe(9000);
    expect(invRes.body.invoice.total).toBe(118000);

    // User B cannot view User A's invoice
    const bInv = await request(app)
      .get(`/invoices/${invoiceId}`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(bInv.status).toBe(404);

    // User A cannot delete Client Alpha while invoice exists -> 409
    const delClient = await request(app)
      .delete(`/clients/${clientId}`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(delClient.status).toBe(409);
  });

  it('sends invoice, exposes safe public view, handles partial + webhook idempotent payments', async () => {
    const owner = await registerAndLogin('owner@test.in', 'Uttar Pradesh');

    const clientRes = await request(app)
      .post('/clients')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        name: 'Beta Corp',
        email: 'ap@betacorp.in',
        state: 'Maharashtra',
      });
    const clientId = clientRes.body.client.id;

    const invRes = await request(app)
      .post('/invoices')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        clientId,
        issueDate: '2026-06-01',
        dueDate: '2026-06-20',
        items: [{ description: 'API Build', quantity: 2, rate: 50000, gstRate: 18 }],
      });
    expect(invRes.status).toBe(201);
    const invoiceId = invRes.body.invoice.id;
    const publicToken = invRes.body.invoice.publicToken;
    // Inter-state: 100000 + 18000 IGST = 118000
    expect(invRes.body.invoice.igst).toBe(18000);
    expect(invRes.body.invoice.total).toBe(118000);

    // Draft should NOT be visible publicly
    const draftPublic = await request(app).get(`/public/invoices/${publicToken}`);
    expect(draftPublic.status).toBe(404);

    // Send invoice (mocked email)
    const sendRes = await request(app)
      .post(`/invoices/${invoiceId}/send`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(sendRes.status).toBe(200);
    expect(sendRes.body.invoice.status).toBe('SENT');
    expect(sendInvoiceEmailMock).toHaveBeenCalledTimes(1);

    // Sent invoice IS visible publicly and omits internal IDs / passwordHash
    const publicRes = await request(app).get(`/public/invoices/${publicToken}`);
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.invoice.business.passwordHash).toBeUndefined();
    expect(publicRes.body.invoice.userId).toBeUndefined();
    expect(publicRes.body.invoice.total).toBe(118000);

    // Partial manual payment of 50,000 paise
    const partialRes = await request(app)
      .post(`/invoices/${invoiceId}/record-payment`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ amount: 50000, method: 'upi' });
    expect(partialRes.status).toBe(201);
    expect(partialRes.body.invoice.status).toBe('PARTIALLY_PAID');
    expect(partialRes.body.invoice.amountPaid).toBe(50000);

    // Stripe webhook completes remaining 68,000 paise
    const stripeEvent = {
      id: 'evt_test_123',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_123',
          amount_total: 68000,
          payment_intent: 'pi_test_123',
          metadata: { invoiceId },
        },
      },
    } as unknown as Stripe.Event;

    const firstWebhook = await processStripeEvent(stripeEvent);
    expect(firstWebhook.processed).toBe(true);

    // Duplicate webhook event must be skipped (idempotency)
    const duplicateWebhook = await processStripeEvent(stripeEvent);
    expect(duplicateWebhook.processed).toBe(false);
    expect(duplicateWebhook.duplicate).toBe(true);

    // Final invoice check
    const finalInv = await request(app)
      .get(`/invoices/${invoiceId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(finalInv.status).toBe(200);
    expect(finalInv.body.invoice.status).toBe('PAID');
    expect(finalInv.body.invoice.amountPaid).toBe(118000);
    expect(finalInv.body.invoice.payments).toHaveLength(2);
  });
});
