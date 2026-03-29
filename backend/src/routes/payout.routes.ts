import { Router } from 'express';
import { body } from 'express-validator';
import { PayoutController } from '../controllers/payout.controller';
import { authenticate, authorize } from '../middlewares/auth';
import { validate } from '../middlewares/validation';
import { UserRole } from '../types';

const router = Router();
const payoutController = new PayoutController();

router.post(
  '/calculate',
  authenticate,
  authorize(UserRole.ADMIN),
  validate([body('datasetId').optional().isUUID()]),
  payoutController.calculatePayouts
);

router.post(
  '/trigger',
  authenticate,
  authorize(UserRole.ADMIN),
  validate([
    body('userId').isUUID(),
    body('datasetId').optional().isUUID(),
  ]),
  payoutController.triggerPayout
);

router.get(
  '/pending',
  authenticate,
  authorize(UserRole.CONTRIBUTOR),
  payoutController.getPendingPayouts
);

export default router;
