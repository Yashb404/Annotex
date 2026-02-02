import { AppDataSource } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { Label } from '../models/Label';
import { Transaction } from '../models/Transaction';
import { User } from '../models/User';
import { UserRole } from '../types';

export class UserService {
  private userRepository = AppDataSource.getRepository(User);
  private labelRepository = AppDataSource.getRepository(Label);
  private transactionRepository = AppDataSource.getRepository(Transaction);

  /**
   * Get all users with pagination
   */
  async getAllUsers(page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;

    const [users, total] = await this.userRepository.findAndCount({
      select: ['id', 'email', 'firstName', 'lastName', 'role', 'walletAddress', 'isActive', 'totalEarnings', 'tasksCompleted', 'accuracyRate', 'createdAt'],
      skip,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return {
      users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get user by ID
   */
  async getUserById(userId: string) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: ['id', 'email', 'firstName', 'lastName', 'role', 'walletAddress', 'isActive', 'totalEarnings', 'tasksCompleted', 'accuracyRate', 'createdAt', 'updatedAt'],
    });

    if (!user) {
      throw new AppError('User not found', 404);
    }

    return user;
  }

  /**
   * Update user profile
   */
  async updateUser(userId: string, updateData: Partial<User>, requestingUserId: string) {
    const user = await this.userRepository.findOne({ where: { id: userId } });

    if (!user) {
      throw new AppError('User not found', 404);
    }

    // Users can only update their own profile unless they are admin
    if (userId !== requestingUserId) {
      const requestingUser = await this.userRepository.findOne({ where: { id: requestingUserId } });
      if (requestingUser?.role !== UserRole.ADMIN) {
        throw new AppError('Unauthorized to update this user', 403);
      }
    }

    // Prevent updating sensitive fields
    const { password, role, isActive, totalEarnings, tasksCompleted, accuracyRate, ...safeUpdateData } = updateData;

    Object.assign(user, safeUpdateData);
    await this.userRepository.save(user);

    const { password: _, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }

  /**
   * Get user statistics
   */
  async getUserStats(userId: string) {
    const user = await this.getUserById(userId);

    // Get label statistics
    const totalLabels = await this.labelRepository.count({
      where: { contributorId: userId },
    });

    const acceptedLabels = await this.labelRepository.count({
      where: { contributorId: userId, isAccepted: true },
    });

    const rejectedLabels = await this.labelRepository.count({
      where: { contributorId: userId, isRejected: true },
    });

    // Get transaction statistics
    const totalEarnings = await this.transactionRepository
      .createQueryBuilder('transaction')
      .select('SUM(transaction.amount)', 'total')
      .where('transaction.userId = :userId', { userId })
      .andWhere('transaction.status = :status', { status: 'completed' })
      .getRawOne();

    // Calculate accuracy rate
    const accuracyRate = totalLabels > 0 ? (acceptedLabels / totalLabels) * 100 : 0;

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
      },
      statistics: {
        totalLabels,
        acceptedLabels,
        rejectedLabels,
        accuracyRate: accuracyRate.toFixed(2),
        totalEarnings: totalEarnings.total || 0,
        tasksCompleted: user.tasksCompleted,
      },
    };
  }
}
