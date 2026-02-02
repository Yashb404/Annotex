import { AppDataSource } from '../config/database';
import { logger } from '../config/logger';
import { AppError } from '../middlewares/errorHandler';
import { Dataset } from '../models/Dataset';
import { Task } from '../models/Task';
import { TaskStatus } from '../types';

export class TaskService {
  private taskRepository = AppDataSource.getRepository(Task);
  private datasetRepository = AppDataSource.getRepository(Dataset);

  /**
   * Get all tasks with filters and pagination
   */
  async getAllTasks(page: number = 1, limit: number = 10, status?: TaskStatus) {
    const skip = (page - 1) * limit;

    const queryBuilder = this.taskRepository
      .createQueryBuilder('task')
      .leftJoinAndSelect('task.dataset', 'dataset')
      .leftJoinAndSelect('task.assignedTo', 'assignedTo')
      .skip(skip)
      .take(limit)
      .orderBy('task.createdAt', 'DESC');

    if (status) {
      queryBuilder.where('task.status = :status', { status });
    }

    const [tasks, total] = await queryBuilder.getManyAndCount();

    return {
      tasks,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Create a new task
   */
  async createTask(taskData: Partial<Task>, createdById: string) {
    // Verify dataset exists
    const dataset = await this.datasetRepository.findOne({
      where: { id: taskData.datasetId },
    });

    if (!dataset) {
      throw new AppError('Dataset not found', 404);
    }

    const task = this.taskRepository.create({
      ...taskData,
      status: TaskStatus.PENDING,
    });

    await this.taskRepository.save(task);

    logger.info(`Task created: ${task.id} by user ${createdById}`);

    return task;
  }

  /**
   * Get task by ID
   */
  async getTaskById(taskId: string) {
    const task = await this.taskRepository.findOne({
      where: { id: taskId },
      relations: ['dataset', 'assignedTo', 'labels'],
    });

    if (!task) {
      throw new AppError('Task not found', 404);
    }

    return task;
  }

  /**
   * Assign task to user
   */
  async assignTask(taskId: string, userId: string) {
    const task = await this.taskRepository.findOne({
      where: { id: taskId },
    });

    if (!task) {
      throw new AppError('Task not found', 404);
    }

    if (task.status !== TaskStatus.PENDING) {
      throw new AppError('Task is not available for assignment', 400);
    }

    if (task.assignedToId && task.assignedToId !== userId) {
      throw new AppError('Task is already assigned to another user', 400);
    }

    task.assignedToId = userId;
    task.status = TaskStatus.IN_PROGRESS;

    await this.taskRepository.save(task);

    logger.info(`Task ${taskId} assigned to user ${userId}`);

    return task;
  }

  /**
   * Update task status
   */
  async updateTaskStatus(taskId: string, status: TaskStatus) {
    const task = await this.taskRepository.findOne({
      where: { id: taskId },
    });

    if (!task) {
      throw new AppError('Task not found', 404);
    }

    task.status = status;

    if (status === TaskStatus.COMPLETED || status === TaskStatus.VALIDATED) {
      task.completedAt = new Date();
    }

    await this.taskRepository.save(task);

    logger.info(`Task ${taskId} status updated to ${status}`);

    return task;
  }
}
