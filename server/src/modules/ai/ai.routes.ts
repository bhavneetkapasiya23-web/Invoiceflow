import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth';
import { asyncHandler } from '../../utils/errors';
import {
  aiInvoiceDraftRequestSchema,
  aiReminderDraftRequestSchema,
} from './ai.schema';
import {
  generateInvoiceDraftFromPrompt,
  generateReminderDraft,
} from './ai.service';

export const aiRouter = Router();

aiRouter.use(requireAuth);

aiRouter.post(
  '/invoice-draft',
  asyncHandler(async (req, res) => {
    const parsed = aiInvoiceDraftRequestSchema.parse(req.body);
    const result = await generateInvoiceDraftFromPrompt(req.user!.userId, parsed.prompt);
    res.json(result);
  }),
);

aiRouter.post(
  '/reminder-draft',
  asyncHandler(async (req, res) => {
    const parsed = aiReminderDraftRequestSchema.parse(req.body);
    const result = await generateReminderDraft(
      req.user!.userId,
      parsed.invoiceId,
      parsed.tone,
    );
    res.json(result);
  }),
);
