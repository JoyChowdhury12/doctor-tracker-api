import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate';
import { getDashboard } from './dashboard.service';

const router = Router();

const isValidTimeZone = (tz: string) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

const dashboardQuery = z.object({
  range: z.enum(['7d', '30d', '90d', '12m']).default('30d'),
  // Buckets are computed in the viewer's timezone so "today" means their today
  tz: z.string().max(64).refine(isValidTimeZone, 'Invalid timezone').default('UTC'),
});

/** GET /api/dashboard?range=30d&tz=Asia/Dhaka */
router.get('/', validate({ query: dashboardQuery }), async (req, res) => {
  const { range, tz } = req.valid.query;
  res.set('Cache-Control', 'private, max-age=30');
  res.json({ success: true, data: await getDashboard(range, tz) });
});

export default router;
