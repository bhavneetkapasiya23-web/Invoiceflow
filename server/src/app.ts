import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { generalApiLimiter } from './middleware/rateLimiters';
import { aiRouter } from './modules/ai/ai.routes';
import { authRouter, meRouter } from './modules/auth/auth.routes';
import { clientsRouter } from './modules/clients/clients.routes';
import { dashboardRouter } from './modules/dashboard/dashboard.routes';
import { invoicesRouter } from './modules/invoices/invoices.routes';
import { publicRouter } from './modules/public/public.routes';
import { recurringRouter } from './modules/recurring/recurring.routes';
import { stripeWebhookRouter } from './modules/webhooks/stripe.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.clientUrl.split(',').map((o) => o.trim()),
      credentials: true,
    }),
  );

  // Stripe webhook requires the raw Buffer body for signature verification
  app.use(
    '/webhooks',
    express.raw({ type: 'application/json', limit: '256kb' }),
    stripeWebhookRouter,
  );

  app.use(express.json({ limit: '256kb' }));
  app.use(express.urlencoded({ extended: false, limit: '256kb' }));
  app.use(cookieParser());
  app.use(generalApiLimiter);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'invoiceflow-server', timestamp: new Date().toISOString() });
  });

  app.use('/auth', authRouter);
  app.use('/me', meRouter);
  app.use('/clients', clientsRouter);
  app.use('/invoices', invoicesRouter);
  app.use('/public', publicRouter);
  app.use('/recurring', recurringRouter);
  app.use('/dashboard', dashboardRouter);
  app.use('/ai', aiRouter);

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: 'Endpoint not found',
      },
    });
  });

  app.use(errorHandler);

  return app;
}
