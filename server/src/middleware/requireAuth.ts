import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../utils/errors';

export interface AuthPayload {
  userId: string;
  email: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'));
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    next(new AppError(401, 'Authentication token missing', 'UNAUTHORIZED'));
    return;
  }

  try {
    const payload = jwt.verify(token, env.jwtAccessSecret) as AuthPayload;
    if (!payload.userId || !payload.email) {
      next(new AppError(401, 'Invalid authentication token', 'UNAUTHORIZED'));
      return;
    }
    req.user = { userId: payload.userId, email: payload.email };
    next();
  } catch {
    next(new AppError(401, 'Invalid or expired access token', 'TOKEN_EXPIRED'));
  }
}
