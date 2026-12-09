import { Router } from 'express';
import Stripe from 'stripe';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import { stripeClient } from '../../config/stripe';
import { applyPaymentToInvoiceTx } from '../../services/paymentService';
import { AppError, asyncHandler } from '../../utils/errors';

export const stripeWebhookRouter = Router();

/**
 * Process a verified Stripe event idempotently inside a single Prisma transaction.
 * Exported separately so integration tests can exercise idempotency directly or via HTTP.
 */
export async function processStripeEvent(event: Stripe.Event): Promise<{
  processed: boolean;
  duplicate?: boolean;
}> {
  if (event.type !== 'checkout.session.completed') {
    return { processed: false };
  }

  const session = event.data.object as Stripe.Checkout.Session;
  const invoiceId = session.metadata?.invoiceId;
  const amountTotal = session.amount_total;

  if (!invoiceId || !amountTotal || amountTotal <= 0) {
    return { processed: false };
  }

  return prisma.$transaction(async (tx) => {
    const existingEvent = await tx.stripeEvent.findUnique({
      where: { id: event.id },
    });

    if (existingEvent) {
      return { processed: false, duplicate: true };
    }

    await tx.stripeEvent.create({
      data: {
        id: event.id,
        type: event.type,
      },
    });

    await applyPaymentToInvoiceTx(tx, {
      invoiceId,
      amount: amountTotal,
      method: 'stripe',
      stripeSessionId: session.id,
      stripePaymentIntentId:
        typeof session.payment_intent === 'string'
          ? session.payment_intent
          : session.payment_intent?.id ?? null,
    });

    return { processed: true };
  });
}

stripeWebhookRouter.post(
  '/stripe',
  asyncHandler(async (req, res) => {
    if (!stripeClient || !env.stripeWebhookSecret) {
      throw new AppError(
        503,
        'Stripe webhook secret is not configured',
        'STRIPE_NOT_CONFIGURED',
      );
    }

    const sig = req.headers['stripe-signature'];
    if (!sig || typeof sig !== 'string') {
      throw new AppError(400, 'Missing stripe-signature header', 'INVALID_STRIPE_SIGNATURE');
    }

    let event: Stripe.Event;
    try {
      event = stripeClient.webhooks.constructEvent(
        req.body as Buffer,
        sig,
        env.stripeWebhookSecret,
      );
    } catch (err) {
      throw new AppError(
        400,
        `Webhook signature verification failed: ${(err as Error).message}`,
        'INVALID_STRIPE_SIGNATURE',
      );
    }

    const result = await processStripeEvent(event);
    res.json({ received: true, ...result });
  }),
);
