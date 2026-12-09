import { CookieOptions, Request, Response, Router } from 'express';
import { env } from '../../config/env';
import { authLimiter } from '../../middleware/rateLimiters';
import { requireAuth } from '../../middleware/requireAuth';
import { asyncHandler } from '../../utils/errors';
import { loginSchema, registerSchema, updateBusinessSchema } from './auth.schema';
import {
  REFRESH_COOKIE_NAME,
  getCurrentUser,
  loginUser,
  refreshSession,
  registerUser,
  updateBusinessProfile,
} from './auth.service';

export const authRouter = Router();
export const meRouter = Router();

function refreshCookieOptions(req: Request): CookieOptions {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    env.nodeEnv === 'production';
  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  };
}

function setRefreshCookie(req: Request, res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, refreshCookieOptions(req));
}

authRouter.post(
  '/register',
  authLimiter,
  asyncHandler(async (req, res) => {
    const parsed = registerSchema.parse(req.body);
    const result = await registerUser(parsed);
    setRefreshCookie(req, res, result.refreshToken);
    res.status(201).json({
      user: result.user,
      accessToken: result.accessToken,
    });
  }),
);

authRouter.post(
  '/login',
  authLimiter,
  asyncHandler(async (req, res) => {
    const parsed = loginSchema.parse(req.body);
    const result = await loginUser(parsed);
    setRefreshCookie(req, res, result.refreshToken);
    res.json({
      user: result.user,
      accessToken: result.accessToken,
    });
  }),
);

authRouter.post(
  '/refresh',
  authLimiter,
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const result = await refreshSession(token);
    setRefreshCookie(req, res, result.refreshToken);
    res.json({
      user: result.user,
      accessToken: result.accessToken,
    });
  }),
);

authRouter.post('/logout', (req, res) => {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    ...refreshCookieOptions(req),
    maxAge: undefined,
  });
  res.json({ message: 'Logged out' });
});

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await getCurrentUser(req.user!.userId);
    res.json({ user });
  }),
);

meRouter.patch(
  '/business',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = updateBusinessSchema.parse(req.body);
    const user = await updateBusinessProfile(req.user!.userId, parsed);
    res.json({ user });
  }),
);
