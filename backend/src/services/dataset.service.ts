import { parse } from 'csv-parse/sync';
import fs from 'fs';
import path from 'path';
import { logger } from '../config/logger';
import { prisma } from '../config/prisma';
import { AppError } from '../middlewares/errorHandler';
import { DatasetFormat } from '../types';

export class DatasetService {
  /**
   * Get all datasets with pagination
   */
  async getAllDatasets(page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;

    const [datasets, total] = await Promise.all([
      prisma.dataset.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          createdBy: true,
        },
      }),
      prisma.dataset.count(),
    ]);

    return {
      datasets,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Upload a new dataset
   */
  async uploadDataset(
    name: string,
    description: string,
    file: Express.Multer.File,
    createdById: string
  ) {
    // Determine format from file extension
    const ext = path.extname(file.originalname).toLowerCase();
    let format: DatasetFormat;

    if (ext === '.csv') {
      format = DatasetFormat.CSV;
    } else if (ext === '.json') {
      format = DatasetFormat.JSON;
    } else if (['.jpg', '.jpeg', '.png', '.gif'].includes(ext)) {
      format = DatasetFormat.IMAGE;
    } else {
      throw new AppError('Unsupported file format', 400);
    }

    // Parse file to get record count
    let totalRecords = 0;
    let schema = null;

    try {
      if (format === DatasetFormat.CSV) {
        const fileContent = fs.readFileSync(file.path, 'utf-8');
        const records = parse(fileContent, { columns: true });
        totalRecords = records.length;
        if (records.length > 0) {
          schema = Object.keys(records[0]);
        }
      } else if (format === DatasetFormat.JSON) {
        const fileContent = fs.readFileSync(file.path, 'utf-8');
        const data = JSON.parse(fileContent);
        if (Array.isArray(data)) {
          totalRecords = data.length;
          if (data.length > 0) {
            schema = Object.keys(data[0]);
          }
        }
      } else if (format === DatasetFormat.IMAGE) {
        totalRecords = 1;
      }
    } catch (error) {
      logger.error('Error parsing dataset file:', error);
      throw new AppError('Invalid file format or corrupted file', 400);
    }

    // Create dataset record
    const dataset = await prisma.dataset.create({
      data: {
        name,
        description,
        format,
        filePath: file.path,
        totalRecords,
        schema: schema ?? undefined,
        createdById,
      },
      include: {
        createdBy: true,
      },
    });

    logger.info(`Dataset uploaded: ${dataset.id} by user ${createdById}`);

    return dataset;
  }

  /**
   * Get dataset by ID
   */
  async getDatasetById(datasetId: string) {
    const dataset = await prisma.dataset.findUnique({
      where: { id: datasetId },
      include: {
        createdBy: true,
        tasks: true,
      },
    });

    if (!dataset) {
      throw new AppError('Dataset not found', 404);
    }

    return dataset;
  }

  /**
   * Delete dataset
   */
  async deleteDataset(datasetId: string) {
    const dataset = await prisma.dataset.findUnique({
      where: { id: datasetId },
    });

    if (!dataset) {
      throw new AppError('Dataset not found', 404);
    }

    // Delete physical file
    try {
      if (fs.existsSync(dataset.filePath)) {
        fs.unlinkSync(dataset.filePath);
      }
    } catch (error) {
      logger.error('Error deleting dataset file:', error);
    }

    // Delete database record
    await prisma.dataset.delete({
      where: { id: datasetId },
    });

    logger.info(`Dataset deleted: ${datasetId}`);
  }
}
