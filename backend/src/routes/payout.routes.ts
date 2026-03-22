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

export default router;
