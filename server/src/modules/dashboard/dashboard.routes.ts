import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/requireAuth';
import { asyncHandler } from '../../utils/errors';
import {
  getDashboardSummary,
  getRevenueByMonth,
  getTopClients,
} from './dashboard.service';

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);

const rangeQuerySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

dashboardRouter.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const range = rangeQuerySchema.parse(req.query);
    const summary = await getDashboardSummary(req.user!.userId, range);
    res.json(summary);
  }),
);

dashboardRouter.get(
  '/revenue-by-month',
  asyncHandler(async (req, res) => {
    const range = rangeQuerySchema.parse(req.query);
    const series = await getRevenueByMonth(req.user!.userId, range);
    res.json({ series });
  }),
);

dashboardRouter.get(
  '/top-clients',
  asyncHandler(async (req, res) => {
    const range = rangeQuerySchema.parse(req.query);
    const clients = await getTopClients(req.user!.userId, range);
    res.json({ clients });
  }),
);
