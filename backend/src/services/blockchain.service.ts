import { ethers } from 'ethers';
import { config } from '../config';
import { logger } from '../config/logger';
import { prisma } from '../config/prisma';
import { AppError } from '../middlewares/errorHandler';
import { TransactionStatus } from '../types';

export class BlockchainService {
  private provider!: ethers.JsonRpcProvider;
  private wallet!: ethers.Wallet;

  constructor() {
    // Initialize ethers provider and wallet
    try {
      this.provider = new ethers.JsonRpcProvider(
        `https://${config.blockchain.network}.infura.io/v3/${config.blockchain.infuraProjectId}`
      );
      this.wallet = new ethers.Wallet(config.blockchain.walletPrivateKey, this.provider);
    } catch (error) {
      logger.error('Failed to initialize blockchain service:', error);
    }
  }

  /**
   * Connect wallet address to user account
   */
  async connectWallet(userId: string, walletAddress: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      throw new AppError('User not found', 404);
    }

    // Check if wallet is already connected to another account
    const existingUser = await prisma.user.findUnique({
      where: { walletAddress },
    });

    if (existingUser && existingUser.id !== userId) {
      throw new AppError('Wallet is already connected to another account', 409);
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: { walletAddress },
    });

    logger.info(`Wallet ${walletAddress} connected to user ${userId}`);

    return { walletAddress: updatedUser.walletAddress };
  }

  /**
   * Process payout to user
   */
  async processPayout(userId: string, amount: number) {
    const user = await prisma.user.findUnique({ where: { id: userId } });

    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (!user.walletAddress) {
      throw new AppError('User has not connected a wallet', 400);
    }

    // Create transaction record
    let transaction = await prisma.transaction.create({
      data: {
        userId,
        amount,
        toAddress: user.walletAddress,
        fromAddress: this.wallet.address,
        description: 'Task completion payout',
        status: TransactionStatus.PENDING,
      },
    });

    try {
      // Send transaction on blockchain
      const tx = await this.wallet.sendTransaction({
        to: user.walletAddress,
        value: ethers.parseEther(amount.toString()),
      });

      // Wait for confirmation
      const receipt = await tx.wait();

      // Update transaction status
      transaction = await prisma.transaction.update({
        where: { id: transaction.id },
        data: {
          status: TransactionStatus.COMPLETED,
          transactionHash: receipt!.hash,
          completedAt: new Date(),
        },
      });

      // Update user earnings
      await prisma.user.update({
        where: { id: userId },
        data: {
          totalEarnings: {
            increment: amount,
          },
        },
      });

      logger.info(
        `Payout processed: ${amount} ETH to ${user.walletAddress}, TX: ${receipt!.hash}`
      );
    } catch (error: any) {
      // Update transaction as failed
      transaction = await prisma.transaction.update({
        where: { id: transaction.id },
        data: {
          status: TransactionStatus.FAILED,
          errorMessage: error.message,
        },
      });

      logger.error('Payout failed:', error);
    }

    return transaction;
  }

  /**
   * Get transaction history for user
   */
  async getTransactions(userId: string, page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;

    const [transactions, total] = await Promise.all([
      prisma.transaction.findMany({
        where: { userId },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.transaction.count({ where: { userId } }),
    ]);

    return {
      transactions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get transaction by ID
   */
  async getTransactionById(transactionId: string) {
    const transaction = await prisma.transaction.findUnique({
      where: { id: transactionId },
      include: {
        user: true,
      },
    });

    if (!transaction) {
      throw new AppError('Transaction not found', 404);
    }

    return transaction;
  }

  /**
   * Verify transaction on blockchain
   */
  async verifyTransaction(transactionHash: string) {
    try {
      const receipt = await this.provider.getTransactionReceipt(transactionHash);
      return {
        verified: receipt !== null,
        status: receipt?.status === 1 ? 'success' : 'failed',
        blockNumber: receipt?.blockNumber,
        confirmations: receipt ? await receipt.confirmations() : 0,
      };
    } catch (error) {
      logger.error('Transaction verification failed:', error);
      throw new AppError('Failed to verify transaction', 500);
    }
  }
}
