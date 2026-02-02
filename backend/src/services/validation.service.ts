import { AppDataSource } from '../config/database';
import { logger } from '../config/logger';
import { AppError } from '../middlewares/errorHandler';
import { Label } from '../models/Label';
import { Task } from '../models/Task';
import { TaskStatus, ValidationResult } from '../types';

export class ValidationService {
  private taskRepository = AppDataSource.getRepository(Task);
  private labelRepository = AppDataSource.getRepository(Label);

  /**
   * Validate a task using majority voting
   */
  async validateTask(taskId: string): Promise<ValidationResult> {
    const task = await this.taskRepository.findOne({
      where: { id: taskId },
      relations: ['labels'],
    });

    if (!task) {
      throw new AppError('Task not found', 404);
    }

    const labels = task.labels;

    if (labels.length < task.requiredLabels) {
      return {
        isValid: false,
        score: 0,
        consensusReached: false,
      };
    }

    // Count label values
    const labelCounts = new Map<string, number>();
    labels.forEach((label) => {
      const count = labelCounts.get(label.value) || 0;
      labelCounts.set(label.value, count + 1);
    });

    // Find majority label
    let majorityLabel = '';
    let maxCount = 0;
    labelCounts.forEach((count, value) => {
      if (count > maxCount) {
        maxCount = count;
        majorityLabel = value;
      }
    });

    // Calculate consensus score
    const consensusScore = maxCount / labels.length;
    const consensusReached = consensusScore >= task.consensusThreshold;

    // Update label acceptance status
    for (const label of labels) {
      if (label.value === majorityLabel && consensusReached) {
        label.isAccepted = true;
      } else {
        label.isRejected = true;
        label.rejectionReason = 'Does not match consensus';
      }
      await this.labelRepository.save(label);
    }

    // Update task status
    if (consensusReached) {
      task.status = TaskStatus.VALIDATED;
      task.completedAt = new Date();
    } else {
      task.status = TaskStatus.REJECTED;
    }

    await this.taskRepository.save(task);

    logger.info(
      `Task ${taskId} validated. Consensus: ${consensusReached}, Score: ${consensusScore.toFixed(2)}`
    );

    return {
      isValid: consensusReached,
      score: consensusScore,
      consensusReached,
      majorityLabel: consensusReached ? majorityLabel : undefined,
    };
  }

  /**
   * Calculate inter-annotator agreement (Cohen's Kappa)
   */
  async calculateInterAnnotatorAgreement(taskId: string): Promise<number> {
    const labels = await this.labelRepository.find({
      where: { taskId },
    });

    if (labels.length < 2) {
      return 0;
    }

    // Simple agreement calculation (percentage of agreeing labels)
    const labelCounts = new Map<string, number>();
    labels.forEach((label) => {
      const count = labelCounts.get(label.value) || 0;
      labelCounts.set(label.value, count + 1);
    });

    let maxAgreement = 0;
    labelCounts.forEach((count) => {
      const agreement = count / labels.length;
      if (agreement > maxAgreement) {
        maxAgreement = agreement;
      }
    });

    return maxAgreement;
  }
}
