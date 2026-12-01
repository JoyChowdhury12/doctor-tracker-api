import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  // Comma-separated list of allowed browser origins (e.g. the Vercel URL)
  CLIENT_ORIGIN: z.string().default('http://localhost:3000'),
  ADMIN_NAME: z.string().default('Admin'),
  ADMIN_EMAIL: z.email().default('admin@doctortracker.com'),
  ADMIN_PASSWORD: z.string().min(8).default('Admin@12345'),
  // When true, an empty database is seeded with the admin user and demo data on boot
  AUTO_SEED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:');
  for (const issue of parsed.error.issues) {
    console.error(`   - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = {
  ...parsed.data,
  isProd: parsed.data.NODE_ENV === 'production',
  clientOrigins: parsed.data.CLIENT_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean),
};
