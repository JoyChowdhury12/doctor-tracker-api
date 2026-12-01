import type { NextFunction, Request, Response } from 'express';
import { z, type ZodType } from 'zod';

// Friendlier message for missing fields than Zod's default "expected string, received undefined"
z.config({
  customError: (issue) => {
    if (issue.code === 'invalid_type' && issue.input === undefined) {
      const field = String(issue.path?.at(-1) ?? 'This field');
      return `${field.charAt(0).toUpperCase()}${field.slice(1)} is required`;
    }
    return undefined;
  },
});

type Schemas ={ body?: ZodType; query?: ZodType; params?: ZodType };

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Parsed, validated and coerced input. Use this instead of req.body/query/params. */
      valid: { body?: any; query?: any; params?: any };
    }
  }
}

/**
 * Validates body / query / params with Zod and exposes the parsed result on
 * `req.valid`. (Express 5 makes `req.query` read-only, so we never mutate it.)
 * Errors are thrown as ZodError and formatted by the central error handler.
 */
export const validate =
  (schemas: Schemas) => (req: Request, _res: Response, next: NextFunction) => {
    req.valid = {
      body: schemas.body ? schemas.body.parse(req.body ?? {}) : undefined,
      query: schemas.query ? schemas.query.parse(req.query) : undefined,
      params: schemas.params ? schemas.params.parse(req.params) : undefined,
    };
    next();
  };

/* ───────────── Shared field schemas ───────────── */

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const idParams = z.object({ id: objectId });

export const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9\s-]{6,18}$/, 'Enter a valid phone number');

/** Accepts "2026-01-31" or a full ISO string. */
export const dateParam = z.coerce.date({ error: 'Invalid date' });

/** "a,b,c" or ?x=a&x=b → string[] */
export const csvList = <T extends [string, ...string[]]>(values: T) =>
  z
    .union([z.string(), z.array(z.string())])
    .transform((v) => (Array.isArray(v) ? v : v.split(',')).map((s) => s.trim()).filter(Boolean))
    .pipe(z.array(z.enum(values)));

export const listQueryBase = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(100).optional(),
  sort: z.enum(['newest', 'oldest', 'name_asc', 'name_desc']).default('newest'),
  from: dateParam.optional(),
  to: dateParam.optional(),
});
