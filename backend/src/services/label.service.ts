import { AppDataSource } from '../config/database';
import { logger } from '../config/logger';
import { AppError } from '../middlewares/errorHandler';
import { Label } from '../models/Label';
import { Task } from '../models/Task';
import { User } from '../models/User';
import { TaskStatus } from '../types';
import { ValidationService } from './validation.service';

export class LabelService {
  private labelRepository = AppDataSource.getRepository(Label);
  private taskRepository = AppDataSource.getRepository(Task);
  private userRepository = AppDataSource.getRepository(User);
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
    const task = await this.taskRepository.findOne({
      where: { id: labelData.taskId },
      relations: ['labels'],
    });

    if (!task) {
      throw new AppError('Task not found', 404);
    }

    if (task.status !== TaskStatus.IN_PROGRESS && task.status !== TaskStatus.PENDING) {
      throw new AppError('Task is not available for labeling', 400);
    }

    // Check if user already submitted a label for this task
    const existingLabel = await this.labelRepository.findOne({
      where: {
        taskId: labelData.taskId,
        contributorId: labelData.contributorId,
      },
    });

    if (existingLabel) {
      throw new AppError('You have already submitted a label for this task', 400);
    }

    // Create label
    const label = this.labelRepository.create(labelData);
    await this.labelRepository.save(label);

    // Update task submitted labels count
    task.submittedLabels += 1;
    await this.taskRepository.save(task);

    logger.info(`Label submitted for task ${labelData.taskId} by user ${labelData.contributorId}`);

    // Check if we have enough labels for validation
    if (task.submittedLabels >= task.requiredLabels) {
      await this.validationService.validateTask(task.id);
    }

    return label;
  }

  /**
   * Get label by ID
   */
  async getLabelById(labelId: string) {
    const label = await this.labelRepository.findOne({
      where: { id: labelId },
      relations: ['task', 'contributor'],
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
    const labels = await this.labelRepository.find({
      where: { taskId },
      relations: ['contributor'],
      order: { createdAt: 'DESC' },
    });

    return labels;
  }

  /**
   * Update label acceptance status
   */
  async updateLabelStatus(labelId: string, isAccepted: boolean, rejectionReason?: string) {
    const label = await this.labelRepository.findOne({
      where: { id: labelId },
      relations: ['contributor'],
    });

    if (!label) {
      throw new AppError('Label not found', 404);
    }

    label.isAccepted = isAccepted;
    label.isRejected = !isAccepted;
    if (rejectionReason) {
      label.rejectionReason = rejectionReason;
    }

    await this.labelRepository.save(label);

    // Update contributor statistics
    if (isAccepted) {
      const contributor = label.contributor;
      contributor.tasksCompleted += 1;

      // Recalculate accuracy rate
      const totalLabels = await this.labelRepository.count({
        where: { contributorId: contributor.id },
      });

      const acceptedLabels = await this.labelRepository.count({
        where: { contributorId: contributor.id, isAccepted: true },
      });

      contributor.accuracyRate = totalLabels > 0 ? (acceptedLabels / totalLabels) * 100 : 0;

      await this.userRepository.save(contributor);
    }

    logger.info(`Label ${labelId} ${isAccepted ? 'accepted' : 'rejected'}`);

    return label;
  }
}
