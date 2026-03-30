import { parse } from 'csv-parse/sync';
import fs from 'fs';
import path from 'path';
import { logger } from '../config/logger.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../middlewares/errorHandler.js';
import { DatasetFormat } from '../types/index.js';

export class DatasetService {
  private parseInputFile(filePath: string, format: DatasetFormat): Array<Record<string, unknown>> {
    if (format === DatasetFormat.CSV) {
      const fileContent = fs.readFileSync(filePath, 'utf-8');
      return parse(fileContent, { columns: true, skip_empty_lines: true }) as Array<Record<string, unknown>>;
    }

    if (format === DatasetFormat.JSON) {
      const fileContent = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(fileContent) as unknown;
      if (!Array.isArray(parsed)) {
        throw new AppError('JSON dataset must be an array of records', 400);
      }
      return parsed as Array<Record<string, unknown>>;
    }

    return [{ filePath }];
  }

  /**
   * Get all datasets with pagination
   */
  async getAllDatasets(page: number = 1, limit: number = 10, user?: { id: string; role: string }) {
    const skip = (page - 1) * limit;
    const where = user && user.role !== 'admin' ? { createdById: user.id } : undefined;

    const [datasets, total] = await Promise.all([
      prisma.dataset.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          createdBy: true,
        },
      }),
      prisma.dataset.count({ where }),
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
    createdById: string,
    options?: {
      labelType?: string;
      labelOptions?: unknown;
      labelSchema?: unknown;
      totalRewardSOL?: number;
      maxLabelsPerRecord?: number;
      consensusThreshold?: number;
    }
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

    // Parse file to get records and schema.
    let records: Array<Record<string, unknown>> = [];
    let schema = null;

    try {
      records = this.parseInputFile(file.path, format);
      if (records.length > 0) {
        schema = Object.keys(records[0]);
      }
    } catch (error) {
      logger.error('Error parsing dataset file:', error);
      throw new AppError('Invalid file format or corrupted file', 400);
    }

    const totalRecords = records.length;
    if (totalRecords === 0) {
      throw new AppError('Dataset is empty', 400);
    }

    const totalRewardSOL = options?.totalRewardSOL ?? 0;
    const rewardPerRecord = totalRecords > 0 ? totalRewardSOL / totalRecords : 0;

    const dataset = await prisma.$transaction(async (tx) => {
      const createdDataset = await tx.dataset.create({
        data: {
          name,
          description,
          format,
          filePath: file.path,
          totalRecords,
          schema: schema ?? undefined,
          labelType: options?.labelType ?? 'text',
          labelOptions: options?.labelOptions as any,
          labelSchema: options?.labelSchema as any,
          totalRewardSOL,
          rewardPerRecord,
          maxLabelsPerRecord: options?.maxLabelsPerRecord ?? 3,
          consensusThreshold: options?.consensusThreshold ?? 0.67,
          createdById,
        },
      });

      await tx.dataRecord.createMany({
        data: records.map((record, index) => ({
          datasetId: createdDataset.id,
          recordNumber: index + 1,
          rawData: record as any,
        })),
      });

      return tx.dataset.findUniqueOrThrow({
        where: { id: createdDataset.id },
        include: {
          createdBy: true,
          records: {
            select: { id: true, recordNumber: true },
            orderBy: { recordNumber: 'asc' },
            take: 5,
          },
        },
      });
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
        records: {
          orderBy: { recordNumber: 'asc' },
          take: 20,
        },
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

  /**
   * Update payout configuration before task publication.
   */
  async updateDatasetPayoutConfig(
    datasetId: string,
    actor: { id: string; role: string },
    updates: {
      totalRewardSOL?: number;
      maxLabelsPerRecord?: number;
      consensusThreshold?: number;
    }
  ) {
    const dataset = await prisma.dataset.findUnique({ where: { id: datasetId } });

    if (!dataset) {
      throw new AppError('Dataset not found', 404);
    }

    const canManage = actor.role === 'admin' || dataset.createdById === actor.id;
    if (!canManage) {
      throw new AppError('You are not allowed to update this dataset', 403);
    }

    const existingTasks = await prisma.task.count({ where: { datasetId } });
    if (existingTasks > 0) {
      throw new AppError('Cannot change payout settings after dataset is published', 400);
    }

    const totalRewardSOL = updates.totalRewardSOL ?? dataset.totalRewardSOL;
    const rewardPerRecord = dataset.totalRecords > 0 ? totalRewardSOL / dataset.totalRecords : 0;

    const updatedDataset = await prisma.dataset.update({
      where: { id: datasetId },
      data: {
        totalRewardSOL,
        rewardPerRecord,
        maxLabelsPerRecord: updates.maxLabelsPerRecord ?? dataset.maxLabelsPerRecord,
        consensusThreshold: updates.consensusThreshold ?? dataset.consensusThreshold,
      },
      include: {
        createdBy: true,
      },
    });

    logger.info(`Dataset payout config updated: ${datasetId} by user ${actor.id}`);

    return updatedDataset;
  }

  /**
   * Publish dataset and create tasks from records.
   */
  async publishDataset(datasetId: string, actorId: string, batchSize: number = 100) {
    const dataset = await prisma.dataset.findUnique({
      where: { id: datasetId },
      include: {
        records: { orderBy: { recordNumber: 'asc' } },
      },
    });

    if (!dataset) {
      throw new AppError('Dataset not found', 404);
    }

    if (dataset.records.length === 0) {
      throw new AppError('Dataset has no records to publish', 400);
    }

    const existingTasks = await prisma.task.count({ where: { datasetId } });
    if (existingTasks > 0) {
      throw new AppError('Dataset is already published', 400);
    }

    const recordsToPublish = dataset.records.slice(0, batchSize);

    const tasks = await prisma.$transaction(
      recordsToPublish.map((record) =>
        prisma.task.create({
          data: {
            title: `${dataset.name} - Record ${record.recordNumber}`,
            description: `Label record ${record.recordNumber} from dataset ${dataset.name}`,
            reward: dataset.rewardPerRecord,
            requiredLabels: dataset.maxLabelsPerRecord,
            consensusThreshold: dataset.consensusThreshold,
            status: 'pending',
            datasetId: dataset.id,
            recordId: record.id,
          },
        })
      )
    );

    logger.info(`Dataset published: ${dataset.id} by user ${actorId}; tasks created=${tasks.length}`);

    return {
      datasetId: dataset.id,
      tasksCreated: tasks.length,
      rewardPerRecord: dataset.rewardPerRecord,
      totalRewardSOL: dataset.totalRewardSOL,
    };
  }
}
