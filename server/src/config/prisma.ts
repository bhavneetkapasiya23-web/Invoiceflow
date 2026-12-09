import { PrismaClient } from '@prisma/client';
import { env } from './env';
import { createInMemoryPrisma } from './inMemoryPrisma';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaReady?: Promise<PrismaClient>;
};

async function resolvePrismaClient(): Promise<PrismaClient> {
  if (!env.databaseUrl) {
    console.warn(
      '[AI Studio] DATABASE_URL not configured — using in-memory store seeded with demo@invoiceflow.in / Demo@1234',
    );
    return createInMemoryPrisma();
  }

  try {
    const realClient = new PrismaClient({
      log: env.nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
    });
    await Promise.race([
      realClient.$connect(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Database connection timed out')), 2500),
      ),
    ]);
    return realClient;
  } catch (err) {
    console.warn(
      '[AI Studio] PostgreSQL unreachable — falling back to in-memory store seeded with demo@invoiceflow.in / Demo@1234:',
      err instanceof Error ? err.message : err,
    );
    return createInMemoryPrisma();
  }
}

function getReadyClient(): Promise<PrismaClient> {
  if (!globalForPrisma.prismaReady) {
    globalForPrisma.prismaReady = resolvePrismaClient();
  }
  return globalForPrisma.prismaReady;
}

function createResilientPrismaProxy(): PrismaClient {
  const ready = getReadyClient();

  const wrapDelegate = (modelProp: string | symbol) =>
    new Proxy(
      {},
      {
        get(_target, methodProp) {
          return async (...args: unknown[]) => {
            const client = await ready;
            const delegate = (client as unknown as Record<PropertyKey, unknown>)[modelProp] as
              | Record<PropertyKey, (...a: unknown[]) => unknown>
              | undefined;
            if (!delegate || typeof delegate[methodProp] !== 'function') {
              throw new Error(`Prisma method ${String(modelProp)}.${String(methodProp)} not available`);
            }
            return delegate[methodProp](...args);
          };
        },
      },
    );

  return new Proxy({} as PrismaClient, {
    get(_target, prop) {
      if (prop === 'then') return undefined;
      if (typeof prop === 'string' && prop.startsWith('$')) {
        return async (...args: unknown[]) => {
          const client = await ready;
          const fn = (client as unknown as Record<PropertyKey, (...a: unknown[]) => unknown>)[prop];
          if (typeof fn !== 'function') return undefined;
          return fn.apply(client, args);
        };
      }
      return wrapDelegate(prop);
    },
  });
}

export const prisma: PrismaClient = globalForPrisma.prisma ?? createResilientPrismaProxy();

if (env.nodeEnv !== 'production') {
  globalForPrisma.prisma = prisma;
}
