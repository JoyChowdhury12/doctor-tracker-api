import type { NextFunction, Request, Response, CookieOptions } from 'express';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';

export const AUTH_COOKIE = 'dt_token';

export interface AuthPayload {
  sub: string;
  email: string;
  name: string;
  role: 'admin';
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

export function signToken(payload: AuthPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
    algorithm: 'HS256',
  });
}

const sevenDays = 7 * 24 * 60 * 60 * 1000;

export const cookieOptions: CookieOptions = {
  httpOnly: true, // not readable from JS → immune to token theft via XSS
  secure: env.isProd,
  // The frontend proxies /api/* through its own domain, so the cookie is
  // first-party and Lax is enough (no third-party-cookie problems).
  sameSite: 'lax',
  path: '/',
  maxAge: sevenDays,
};

function extractToken(req: Request): string | undefined {
  const fromCookie = req.cookies?.[AUTH_COOKIE];
  if (fromCookie) return fromCookie;
  // Bearer token is also accepted (useful for Postman / API clients)
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);
  return undefined;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (!token) throw ApiError.unauthorized();
  try {
    req.user = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] }) as AuthPayload;
    next();
  } catch {
    throw ApiError.unauthorized('Your session has expired. Please sign in again.');
  }
}

export const requireRole =
  (...roles: AuthPayload['role'][]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) throw ApiError.forbidden();
    next();
  };
