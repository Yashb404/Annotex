import { AppDataSource } from '../config/database';
import { Dataset } from '../models/Dataset';
import { Label } from '../models/Label';
import { Task } from '../models/Task';
import { User } from '../models/User';
import { TaskStatus } from '../types';

export class AnalyticsService {
  private userRepository = AppDataSource.getRepository(User);
  private taskRepository = AppDataSource.getRepository(Task);
  private labelRepository = AppDataSource.getRepository(Label);
  private datasetRepository = AppDataSource.getRepository(Dataset);

  /**
   * Get dashboard statistics
   */
  async getDashboardStats() {
    const totalUsers = await this.userRepository.count();
    const activeUsers = await this.userRepository.count({ where: { isActive: true } });
    const totalTasks = await this.taskRepository.count();
    const completedTasks = await this.taskRepository.count({
      where: { status: TaskStatus.COMPLETED },
    });
    const totalDatasets = await this.datasetRepository.count();
    const totalLabels = await this.labelRepository.count();
    const acceptedLabels = await this.labelRepository.count({ where: { isAccepted: true } });

    // Task status distribution
    const taskStatusCounts = await this.taskRepository
      .createQueryBuilder('task')
      .select('task.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('task.status')
      .getRawMany();

    // Recent activity (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const recentLabels = await this.labelRepository.count({
      where: {
        createdAt: require('typeorm').MoreThan(sevenDaysAgo),
      },
    });

    const overallAccuracy = totalLabels > 0 ? (acceptedLabels / totalLabels) * 100 : 0;

    return {
      overview: {
        totalUsers,
        activeUsers,
        totalTasks,
        completedTasks,
        totalDatasets,
        totalLabels,
        overallAccuracy: overallAccuracy.toFixed(2),
      },
      taskDistribution: taskStatusCounts,
      recentActivity: {
        labelsLastWeek: recentLabels,
      },
    };
  }

  /**
   * Get user performance metrics
   */
  async getUserPerformance(userId: string) {
    const user = await this.userRepository.findOne({ where: { id: userId } });

    if (!user) {
      return null;
    }

    const totalLabels = await this.labelRepository.count({
      where: { contributorId: userId },
    });

    const acceptedLabels = await this.labelRepository.count({
      where: { contributorId: userId, isAccepted: true },
    });

    const rejectedLabels = await this.labelRepository.count({
      where: { contributorId: userId, isRejected: true },
    });

    // Average time spent per label
    const avgTimeResult = await this.labelRepository
      .createQueryBuilder('label')
      .select('AVG(label.timeSpentSeconds)', 'avgTime')
      .where('label.contributorId = :userId', { userId })
      .getRawOne();

    // Labels over time (last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const labelsOverTime = await this.labelRepository
      .createQueryBuilder('label')
      .select("DATE_TRUNC('day', label.createdAt)", 'date')
      .addSelect('COUNT(*)', 'count')
      .where('label.contributorId = :userId', { userId })
      .andWhere('label.createdAt >= :startDate', { startDate: thirtyDaysAgo })
      .groupBy("DATE_TRUNC('day', label.createdAt)")
      .orderBy("DATE_TRUNC('day', label.createdAt)", 'ASC')
      .getRawMany();

    return {
      userId: user.id,
      userName: `${user.firstName} ${user.lastName}`,
      statistics: {
        totalLabels,
        acceptedLabels,
        rejectedLabels,
        accuracyRate: totalLabels > 0 ? ((acceptedLabels / totalLabels) * 100).toFixed(2) : '0',
        averageTimePerLabel: avgTimeResult.avgTime || 0,
        totalEarnings: user.totalEarnings,
      },
      labelsOverTime,
    };
  }

  /**
   * Get quality metrics
   */
  async getQualityMetrics() {
    // Average consensus scores
    const tasks = await this.taskRepository.find({
      where: { status: TaskStatus.VALIDATED },
      relations: ['labels'],
    });

    let totalConsensusScore = 0;
    let validatedTasksCount = 0;

    for (const task of tasks) {
      if (task.labels.length >= task.requiredLabels) {
        const labelCounts = new Map<string, number>();
        task.labels.forEach((label) => {
          const count = labelCounts.get(label.value) || 0;
          labelCounts.set(label.value, count + 1);
        });

        let maxCount = 0;
        labelCounts.forEach((count) => {
          if (count > maxCount) {
            maxCount = count;
          }
        });

        const consensusScore = maxCount / task.labels.length;
        totalConsensusScore += consensusScore;
        validatedTasksCount++;
      }
    }

    const averageConsensusScore =
      validatedTasksCount > 0 ? totalConsensusScore / validatedTasksCount : 0;

    // Top performers
    const topPerformers = await this.userRepository.find({
      where: { isActive: true },
      order: { accuracyRate: 'DESC' },
      take: 10,
      select: ['id', 'firstName', 'lastName', 'email', 'accuracyRate', 'tasksCompleted'],
    });

    return {
      averageConsensusScore: averageConsensusScore.toFixed(2),
      validatedTasks: validatedTasksCount,
      topPerformers,
    };
  }
}
