import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { AppError } from '../../utils/errors';
import { PublicUser, sanitizeUser } from '../../utils/format';

export const REFRESH_COOKIE_NAME = 'invoiceflow_refresh';

export function signAccessToken(user: { id: string; email: string }): string {
  return jwt.sign({ userId: user.id, email: user.email }, env.jwtAccessSecret, {
    expiresIn: env.jwtAccessExpiresIn as SignOptions['expiresIn'],
  });
}

export function signRefreshToken(user: { id: string; email: string }): string {
  return jwt.sign({ userId: user.id, email: user.email }, env.jwtRefreshSecret, {
    expiresIn: env.jwtRefreshExpiresIn as SignOptions['expiresIn'],
  });
}

export async function registerUser(input: {
  email: string;
  password: string;
  name: string;
  businessName?: string | null;
  state?: string | null;
}): Promise<{ user: PublicUser; accessToken: string; refreshToken: string }> {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new AppError(409, 'An account with this email already exists', 'EMAIL_IN_USE');
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const created = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      name: input.name,
      businessName: input.businessName ?? null,
      state: input.state ?? null,
    },
  });

  return {
    user: sanitizeUser(created),
    accessToken: signAccessToken(created),
    refreshToken: signRefreshToken(created),
  };
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<{ user: PublicUser; accessToken: string; refreshToken: string }> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const valid = await bcrypt.compare(input.password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  return {
    user: sanitizeUser(user),
    accessToken: signAccessToken(user),
    refreshToken: signRefreshToken(user),
  };
}

export async function refreshSession(refreshToken?: string): Promise<{
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}> {
  if (!refreshToken) {
    throw new AppError(401, 'Refresh token missing', 'UNAUTHORIZED');
  }

  let payload: { userId?: string; email?: string };
  try {
    payload = jwt.verify(refreshToken, env.jwtRefreshSecret) as {
      userId?: string;
      email?: string;
    };
  } catch {
    throw new AppError(401, 'Invalid or expired refresh token', 'UNAUTHORIZED');
  }

  if (!payload.userId) {
    throw new AppError(401, 'Invalid refresh token payload', 'UNAUTHORIZED');
  }

  const user = await prisma.user.findUnique({ where: { id: payload.userId } });
  if (!user) {
    throw new AppError(401, 'User no longer exists', 'UNAUTHORIZED');
  }

  return {
    user: sanitizeUser(user),
    accessToken: signAccessToken(user),
    refreshToken: signRefreshToken(user),
  };
}

export async function getCurrentUser(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(404, 'User not found', 'USER_NOT_FOUND');
  }
  return sanitizeUser(user);
}

export async function updateBusinessProfile(
  userId: string,
  data: {
    name?: string;
    businessName?: string | null;
    gstin?: string | null;
    address?: string | null;
    state?: string | null;
    logoUrl?: string | null;
    invoicePrefix?: string;
  },
): Promise<PublicUser> {
  const updated = await prisma.user.update({
    where: { id: userId },
    data,
  });
  return sanitizeUser(updated);
}
