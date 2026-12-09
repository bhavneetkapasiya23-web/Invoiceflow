import { Router } from 'express';
import { InvoiceStatus } from '@prisma/client';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import { stripeClient } from '../../config/stripe';
import { publicRouteLimiter } from '../../middleware/rateLimiters';
import { generateInvoicePdfBuffer } from '../../services/pdfService';
import { AppError, asyncHandler } from '../../utils/errors';

export const publicRouter = Router();

publicRouter.use(publicRouteLimiter);

async function loadPublicInvoice(token: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { publicToken: token },
    include: {
      user: {
        select: {
          name: true,
          email: true,
          businessName: true,
          gstin: true,
          address: true,
          state: true,
          logoUrl: true,
        },
      },
      client: {
        select: {
          name: true,
          email: true,
          gstin: true,
          address: true,
          state: true,
        },
      },
      items: {
        select: {
          id: true,
          description: true,
          quantity: true,
          rate: true,
          discount: true,
          gstRate: true,
          taxable: true,
          taxAmount: true,
        },
      },
      payments: {
        select: {
          amount: true,
          method: true,
          paidAt: true,
        },
        orderBy: { paidAt: 'desc' },
      },
    },
  });

  if (!invoice || invoice.status === InvoiceStatus.DRAFT) {
    throw new AppError(404, 'Invoice not found or not yet published', 'PUBLIC_INVOICE_NOT_FOUND');
  }

  return invoice;
}

publicRouter.get(
  '/invoices/:token',
  asyncHandler(async (req, res) => {
    const invoice = await loadPublicInvoice(String(req.params.token));

    res.json({
      invoice: {
        number: invoice.number,
        status: invoice.status,
        issueDate: invoice.issueDate,
        dueDate: invoice.dueDate,
        currency: invoice.currency,
        subtotal: invoice.subtotal,
        discountTotal: invoice.discountTotal,
        cgst: invoice.cgst,
        sgst: invoice.sgst,
        igst: invoice.igst,
        total: invoice.total,
        amountPaid: invoice.amountPaid,
        balanceDue: Math.max(0, invoice.total - invoice.amountPaid),
        notes: invoice.notes,
        sentAt: invoice.sentAt,
        paidAt: invoice.paidAt,
        publicToken: invoice.publicToken,
        business: {
          name: invoice.user.name,
          email: invoice.user.email,
          businessName: invoice.user.businessName,
          gstin: invoice.user.gstin,
          address: invoice.user.address,
          state: invoice.user.state,
          logoUrl: invoice.user.logoUrl,
        },
        client: {
          name: invoice.client.name,
          email: invoice.client.email,
          gstin: invoice.client.gstin,
          address: invoice.client.address,
          state: invoice.client.state,
        },
        items: invoice.items,
        payments: invoice.payments,
      },
    });
  }),
);

publicRouter.get(
  '/invoices/:token/pdf',
  asyncHandler(async (req, res) => {
    const invoice = await loadPublicInvoice(String(req.params.token));
    const buffer = await generateInvoicePdfBuffer(invoice);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoice.number}.pdf"`);
    res.send(buffer);
  }),
);

publicRouter.post(
  '/invoices/:token/pay',
  asyncHandler(async (req, res) => {
    const token = String(req.params.token);
    const invoice = await loadPublicInvoice(token);

    if (
      invoice.status !== InvoiceStatus.SENT &&
      invoice.status !== InvoiceStatus.PARTIALLY_PAID &&
      invoice.status !== InvoiceStatus.OVERDUE
    ) {
      throw new AppError(
        400,
        `Invoice cannot be paid while in status ${invoice.status}`,
        'PAYMENT_NOT_ALLOWED',
      );
    }

    const remaining = invoice.total - invoice.amountPaid;
    if (remaining <= 0) {
      throw new AppError(400, 'Invoice is already fully paid', 'ALREADY_PAID');
    }

    if (!stripeClient) {
      throw new AppError(
        503,
        'Stripe is not configured on the server (missing STRIPE_SECRET_KEY)',
        'STRIPE_NOT_CONFIGURED',
      );
    }

    const baseUrl = env.publicAppUrl.replace(/\/$/, '');
    const session = await stripeClient.checkout.sessions.create({
      mode: 'payment',
      customer_email: invoice.client.email,
      line_items: [
        {
          price_data: {
            currency: invoice.currency,
            product_data: {
              name: `Invoice ${invoice.number}`,
              description: `Payment to ${invoice.user.businessName || invoice.user.name}`,
            },
            unit_amount: remaining,
          },
          quantity: 1,
        },
      ],
      metadata: {
        invoiceId: invoice.id,
        publicToken: invoice.publicToken,
        invoiceNumber: invoice.number,
      },
      success_url: `${baseUrl}/pay/${invoice.publicToken}?payment=success`,
      cancel_url: `${baseUrl}/pay/${invoice.publicToken}?payment=cancelled`,
    });

    res.json({ url: session.url, sessionId: session.id });
  }),
);
