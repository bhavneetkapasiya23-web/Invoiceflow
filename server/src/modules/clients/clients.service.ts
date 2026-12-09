import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/errors';

export async function listClients(
  userId: string,
  params: { search?: string; page: number; limit: number },
) {
  const where: Prisma.ClientWhereInput = {
    userId,
    ...(params.search
      ? {
          OR: [
            { name: { contains: params.search, mode: 'insensitive' } },
            { email: { contains: params.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const skip = (params.page - 1) * params.limit;
  const [items, total] = await Promise.all([
    prisma.client.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: params.limit,
      include: {
        _count: { select: { invoices: true } },
      },
    }),
    prisma.client.count({ where }),
  ]);

  return {
    items,
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function getClientById(userId: string, clientId: string) {
  const client = await prisma.client.findFirst({
    where: { id: clientId, userId },
    include: { _count: { select: { invoices: true } } },
  });
  if (!client) {
    throw new AppError(404, 'Client not found', 'CLIENT_NOT_FOUND');
  }
  return client;
}

export async function createClient(
  userId: string,
  data: {
    name: string;
    email: string;
    gstin?: string | null;
    address?: string | null;
    state?: string | null;
  },
) {
  return prisma.client.create({
    data: {
      userId,
      name: data.name,
      email: data.email,
      gstin: data.gstin ?? null,
      address: data.address ?? null,
      state: data.state ?? null,
    },
  });
}

export async function updateClient(
  userId: string,
  clientId: string,
  data: {
    name?: string;
    email?: string;
    gstin?: string | null;
    address?: string | null;
    state?: string | null;
  },
) {
  const existing = await prisma.client.findFirst({
    where: { id: clientId, userId },
    select: { id: true },
  });
  if (!existing) {
    throw new AppError(404, 'Client not found', 'CLIENT_NOT_FOUND');
  }

  return prisma.client.update({
    where: { id: clientId },
    data,
  });
}

export async function deleteClient(userId: string, clientId: string) {
  const existing = await prisma.client.findFirst({
    where: { id: clientId, userId },
    include: { _count: { select: { invoices: true } } },
  });
  if (!existing) {
    throw new AppError(404, 'Client not found', 'CLIENT_NOT_FOUND');
  }
  if (existing._count.invoices > 0) {
    throw new AppError(
      409,
      'Cannot delete a client who has existing invoices',
      'CLIENT_HAS_INVOICES',
    );
  }

  await prisma.client.delete({ where: { id: clientId } });
  return { deleted: true };
}
