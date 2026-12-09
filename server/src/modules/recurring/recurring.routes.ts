import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth';
import { asyncHandler } from '../../utils/errors';
import { createRecurringSchema, updateRecurringSchema } from './recurring.schema';
import {
  createRecurringInvoice,
  listRecurringInvoices,
  setRecurringActiveState,
  updateRecurringInvoice,
} from './recurring.service';

export const recurringRouter = Router();

recurringRouter.use(requireAuth);

recurringRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const items = await listRecurringInvoices(req.user!.userId);
    res.json({ items });
  }),
);

recurringRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = createRecurringSchema.parse(req.body);
    const recurring = await createRecurringInvoice(req.user!.userId, parsed);
    res.status(201).json({ recurring });
  }),
);

recurringRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const parsed = updateRecurringSchema.parse(req.body);
    const recurring = await updateRecurringInvoice(
      req.user!.userId,
      String(req.params.id),
      parsed,
    );
    res.json({ recurring });
  }),
);

recurringRouter.post(
  '/:id/pause',
  asyncHandler(async (req, res) => {
    const recurring = await setRecurringActiveState(req.user!.userId, String(req.params.id), false);
    res.json({ recurring });
  }),
);

recurringRouter.post(
  '/:id/resume',
  asyncHandler(async (req, res) => {
    const recurring = await setRecurringActiveState(req.user!.userId, String(req.params.id), true);
    res.json({ recurring });
  }),
);
