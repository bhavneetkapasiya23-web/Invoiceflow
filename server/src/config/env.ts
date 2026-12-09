import dotenv from 'dotenv';

dotenv.config();

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL ?? '',
  jwtAccessSecret:
    process.env.JWT_ACCESS_SECRET || 'dev-access-secret-key-min-32-chars!!',
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-key-min-32-chars!',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '7d',
  clientUrl: process.env.APP_URL || process.env.CLIENT_URL || 'http://localhost:3000',
  publicAppUrl:
    process.env.APP_URL ||
    (process.env.PUBLIC_APP_URL && !process.env.PUBLIC_APP_URL.includes('localhost:5173')
      ? process.env.PUBLIC_APP_URL
      : 'http://localhost:3000'),
  stripeSecretKey: process.env.STRIPE_SECRET_KEY ?? '',
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? '',
  smtpHost: process.env.SMTP_HOST ?? '',
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpUser: process.env.SMTP_USER ?? '',
  smtpPass: process.env.SMTP_PASS ?? '',
  smtpFrom: process.env.SMTP_FROM ?? 'InvoiceFlow <no-reply@invoiceflow.local>',
  openRouterApiKey: process.env.OPENROUTER_API_KEY ?? '',
  openRouterModel: process.env.OPENROUTER_MODEL ?? 'openai/gpt-4o-mini',
  enableCron: (process.env.ENABLE_CRON ?? 'true') === 'true',
};

export function validateProdEnv(): void {
  if (env.nodeEnv !== 'production') return;
  const recommended: Array<[string, string | undefined]> = [
    ['DATABASE_URL', process.env.DATABASE_URL],
    ['JWT_ACCESS_SECRET', process.env.JWT_ACCESS_SECRET],
    ['JWT_REFRESH_SECRET', process.env.JWT_REFRESH_SECRET],
  ];
  const missing = recommended.filter(([, val]) => !val).map(([key]) => key);
  if (missing.length > 0) {
    console.warn(
      `[AI Studio] Running with fallback configuration (unset env vars: ${missing.join(', ')})`,
    );
  }
}
