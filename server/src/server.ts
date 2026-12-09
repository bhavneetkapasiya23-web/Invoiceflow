import { createApp } from './app';
import { env, validateProdEnv } from './config/env';
import { prisma } from './config/prisma';
import { scheduleOverdueJob } from './jobs/overdueJob';
import { scheduleRecurringJob } from './jobs/recurringJob';

validateProdEnv();

const app = createApp();

const server = app.listen(env.port, '0.0.0.0', () => {
  console.log(`InvoiceFlow server running on http://0.0.0.0:${env.port} (${env.nodeEnv})`);
});

const overdueTask = env.enableCron ? scheduleOverdueJob() : null;
const recurringTask = env.enableCron ? scheduleRecurringJob() : null;

async function shutdown(signal: string) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  overdueTask?.stop();
  recurringTask?.stop();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
