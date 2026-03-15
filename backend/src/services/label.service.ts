import { logger } from '../config/logger';
import { prisma } from '../config/prisma';
import { AppError } from '../middlewares/errorHandler';
import { TaskStatus } from '../types';
import { ValidationService } from './validation.service';

export class LabelService {
  private validationService = new ValidationService();

  /**
   * Submit a label for a task
   */
  async submitLabel(labelData: {
    taskId: string;
    contributorId: string;
    value: string;
    confidence?: number;
    timeSpentSeconds?: number;
    metadata?: Record<string, any>;
  }) {
    // Verify task exists and is in progress
    const task = await prisma.task.findUnique({
      where: { id: labelData.taskId },
      include: { labels: true },
    });

    if (!task) {
      throw new AppError('Task not found', 404);
    }

    if (task.status !== TaskStatus.IN_PROGRESS && task.status !== TaskStatus.PENDING) {
      throw new AppError('Task is not available for labeling', 400);
    }

    // Check if user already submitted a label for this task
    const existingLabel = await prisma.label.findFirst({
      where: {
        taskId: labelData.taskId,
        contributorId: labelData.contributorId,
      },
    });

    if (existingLabel) {
      throw new AppError('You have already submitted a label for this task', 400);
    }

    // Create label
    const label = await prisma.label.create({
      data: {
        taskId: labelData.taskId,
        contributorId: labelData.contributorId,
        value: labelData.value,
        confidence: labelData.confidence,
        timeSpentSeconds: labelData.timeSpentSeconds,
        metadata: labelData.metadata,
      },
    });

    // Update task submitted labels count
    const updatedTask = await prisma.task.update({
      where: { id: task.id },
      data: {
        submittedLabels: { increment: 1 },
      },
      select: {
        id: true,
        submittedLabels: true,
        requiredLabels: true,
      },
    });

    logger.info(`Label submitted for task ${labelData.taskId} by user ${labelData.contributorId}`);

    // Check if we have enough labels for validation
    if (updatedTask.submittedLabels >= updatedTask.requiredLabels) {
      await this.validationService.validateTask(updatedTask.id);
    }

    return label;
  }

  /**
   * Get label by ID
   */
  async getLabelById(labelId: string) {
    const label = await prisma.label.findUnique({
      where: { id: labelId },
      include: {
        task: true,
        contributor: true,
      },
    });

    if (!label) {
      throw new AppError('Label not found', 404);
    }

    return label;
  }

  /**
   * Get all labels for a task
   */
  async getTaskLabels(taskId: string) {
    const labels = await prisma.label.findMany({
      where: { taskId },
      include: { contributor: true },
      orderBy: { createdAt: 'desc' },
    });

    return labels;
  }

  /**
   * Update label acceptance status
   */
  async updateLabelStatus(labelId: string, isAccepted: boolean, rejectionReason?: string) {
    const label = await prisma.label.findUnique({
      where: { id: labelId },
      include: {
        contributor: true,
      },
    });

    if (!label) {
      throw new AppError('Label not found', 404);
    }

    const updatedLabel = await prisma.label.update({
      where: { id: labelId },
      data: {
        isAccepted,
        isRejected: !isAccepted,
        rejectionReason: rejectionReason ?? null,
      },
      include: {
        contributor: true,
      },
    });

    // Update contributor statistics
    if (isAccepted) {
      const contributor = updatedLabel.contributor;
      await prisma.user.update({
        where: { id: contributor.id },
        data: {
          tasksCompleted: { increment: 1 },
        },
      });

      // Recalculate accuracy rate
      const totalLabels = await prisma.label.count({
        where: { contributorId: contributor.id },
      });

      const acceptedLabels = await prisma.label.count({
        where: { contributorId: contributor.id, isAccepted: true },
      });

      await prisma.user.update({
        where: { id: contributor.id },
        data: {
          accuracyRate: totalLabels > 0 ? (acceptedLabels / totalLabels) * 100 : 0,
        },
      });
    }

    logger.info(`Label ${labelId} ${isAccepted ? 'accepted' : 'rejected'}`);

    return updatedLabel;
  }
}
