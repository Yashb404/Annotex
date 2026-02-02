import { Router } from 'express';
import { body, param } from 'express-validator';
import { DatasetController } from '../controllers/dataset.controller';
import { authenticate, authorize } from '../middlewares/auth';
import { upload } from '../middlewares/upload';
import { validate } from '../middlewares/validation';
import { UserRole } from '../types';

const router = Router();
const datasetController = new DatasetController();

/**
 * @swagger
 * /datasets:
 *   get:
 *     summary: Get all datasets
 *     tags: [Datasets]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of datasets
 */
router.get('/', authenticate, datasetController.getAllDatasets);

/**
 * @swagger
 * /datasets:
 *   post:
 *     summary: Upload a new dataset (Admin only)
 *     tags: [Datasets]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - file
 *             properties:
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *               file:
 *                 type: string
 *                 format: binary
 *     responses:
 *       201:
 *         description: Dataset uploaded successfully
 */
router.post(
  '/',
  authenticate,
  authorize(UserRole.ADMIN),
  upload.single('file'),
  validate([
    body('name').trim().notEmpty().isLength({ max: 255 }),
    body('description').optional().trim(),
  ]),
  datasetController.uploadDataset
);

/**
 * @swagger
 * /datasets/{id}:
 *   get:
 *     summary: Get dataset by ID
 *     tags: [Datasets]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Dataset details
 */
router.get(
  '/:id',
  authenticate,
  validate([param('id').isUUID()]),
  datasetController.getDatasetById
);

/**
 * @swagger
 * /datasets/{id}:
 *   delete:
 *     summary: Delete dataset (Admin only)
 *     tags: [Datasets]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Dataset deleted successfully
 */
router.delete(
  '/:id',
  authenticate,
  authorize(UserRole.ADMIN),
  validate([param('id').isUUID()]),
  datasetController.deleteDataset
);

export default router;
