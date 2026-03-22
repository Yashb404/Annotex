import { Router } from 'express';
import analyticsRoutes from './analytics.routes';
import authRoutes from './auth.routes';
import blockchainRoutes from './blockchain.routes';
import datasetRoutes from './dataset.routes';
import labelRoutes from './label.routes';
import payoutRoutes from './payout.routes';
import taskRoutes from './task.routes';
import userRoutes from './user.routes';

const router = Router();

/**
 * Mount all routes
 */
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/tasks', taskRoutes);
router.use('/datasets', datasetRoutes);
router.use('/labels', labelRoutes);
router.use('/payouts', payoutRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/blockchain', blockchainRoutes);

export default router;
