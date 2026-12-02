import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { AUTH_COOKIE, cookieOptions, requireAuth, signToken } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { User, type UserDoc } from '../../models/User';
import { ApiError } from '../../utils/ApiError';

const router = Router();

const loginSchema = z.object({
  email: z.email('Enter a valid email').trim().toLowerCase(),
  password: z.string().min(1, 'Password is required').max(128),
  // false → session cookie that ends when the browser closes
  remember: z.boolean().optional().default(true),
});

// Brute-force protection: 10 attempts per 15 minutes per IP
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: (_req, res) =>
    res.status(429).json({
      success: false,
      error: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many login attempts. Try again in 15 minutes.' },
    }),
});

const publicUser = (u: UserDoc) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

router.post('/login', loginLimiter, validate({ body: loginSchema }), async (req, res) => {
  const { email, password, remember } = req.valid.body as z.infer<typeof loginSchema>;

  const user = (await User.findOne({ email }).select('+password')) as UserDoc | null;
  // Same message for unknown email and wrong password → no user enumeration
  if (!user || !(await user.comparePassword(password))) {
    throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signToken({ sub: user.id, email: user.email, name: user.name, role: user.role });
  res.cookie(AUTH_COOKIE, token, remember ? cookieOptions : { ...cookieOptions, maxAge: undefined });
  // Token is also returned for non-browser API clients (Postman etc.)
  res.json({ success: true, data: { user: publicUser(user), token } });
});

router.post('/logout', (_req, res) => {
  res.clearCookie(AUTH_COOKIE, { ...cookieOptions, maxAge: undefined });
  res.json({ success: true, data: { message: 'Logged out' } });
});

router.get('/me', requireAuth, async (req, res) => {
  const user = (await User.findById(req.user!.sub)) as UserDoc | null;
  if (!user) throw ApiError.unauthorized();
  res.json({ success: true, data: { user: publicUser(user) } });
});

export default router;
