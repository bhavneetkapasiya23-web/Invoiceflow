import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Router } from 'express';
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

function mountApiRouters(target: Router) {
  target.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'invoiceflow-server', timestamp: new Date().toISOString() });
  });

  target.use('/auth', authRouter);
  target.use('/me', meRouter);
  target.use('/clients', clientsRouter);
  target.use('/invoices', invoicesRouter);
  target.use('/public', publicRouter);
  target.use('/recurring', recurringRouter);
  target.use('/dashboard', dashboardRouter);
  target.use('/ai', aiRouter);
}

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use(
    cors({
      origin: true,
      credentials: true,
    }),
  );

  // Stripe webhook requires the raw Buffer body for signature verification
  app.use(
    '/webhooks',
    express.raw({ type: 'application/json', limit: '256kb' }),
    stripeWebhookRouter,
  );
  app.use(
    '/api/webhooks',
    express.raw({ type: 'application/json', limit: '256kb' }),
    stripeWebhookRouter,
  );

  app.use(express.json({ limit: '256kb' }));
  app.use(express.urlencoded({ extended: false, limit: '256kb' }));
  app.use(cookieParser());

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'invoiceflow-server', timestamp: new Date().toISOString() });
  });

  const apiRouter = Router();
  apiRouter.use(generalApiLimiter);
  mountApiRouters(apiRouter);
  app.use('/api', apiRouter);

  if (env.nodeEnv === 'test') {
    app.use(generalApiLimiter);
    mountApiRouters(app);
  }

  const clientDistPath = path.resolve(__dirname, '../../client/dist');
  if (env.nodeEnv !== 'test' && fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath));
    app.get('*', (req, res, next) => {
      if (
        req.path === '/api' ||
        req.path.startsWith('/api/') ||
        req.path.startsWith('/webhooks')
      ) {
        return next();
      }
      res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }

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
