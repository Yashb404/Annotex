import { ethers } from 'ethers';
import { config } from '../config';
import { AppDataSource } from '../config/database';
import { logger } from '../config/logger';
import { AppError } from '../middlewares/errorHandler';
import { Transaction } from '../models/Transaction';
import { User } from '../models/User';
import { TransactionStatus } from '../types';

export class BlockchainService {
  private userRepository = AppDataSource.getRepository(User);
  private transactionRepository = AppDataSource.getRepository(Transaction);
  private provider: ethers.JsonRpcProvider;
  private wallet: ethers.Wallet;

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
    const user = await this.userRepository.findOne({ where: { id: userId } });

    if (!user) {
      throw new AppError('User not found', 404);
    }

    // Check if wallet is already connected to another account
    const existingUser = await this.userRepository.findOne({
      where: { walletAddress },
    });

    if (existingUser && existingUser.id !== userId) {
      throw new AppError('Wallet is already connected to another account', 409);
    }

    user.walletAddress = walletAddress;
    await this.userRepository.save(user);

    logger.info(`Wallet ${walletAddress} connected to user ${userId}`);

    return { walletAddress: user.walletAddress };
  }

  /**
   * Process payout to user
   */
  async processPayout(userId: string, amount: number) {
    const user = await this.userRepository.findOne({ where: { id: userId } });

    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (!user.walletAddress) {
      throw new AppError('User has not connected a wallet', 400);
    }

    // Create transaction record
    const transaction = this.transactionRepository.create({
      userId,
      amount,
      toAddress: user.walletAddress,
      fromAddress: this.wallet.address,
      description: 'Task completion payout',
      status: TransactionStatus.PENDING,
    });

    await this.transactionRepository.save(transaction);

    try {
      // Send transaction on blockchain
      const tx = await this.wallet.sendTransaction({
        to: user.walletAddress,
        value: ethers.parseEther(amount.toString()),
      });

      // Wait for confirmation
      const receipt = await tx.wait();

      // Update transaction status
      transaction.status = TransactionStatus.COMPLETED;
      transaction.transactionHash = receipt!.hash;
      transaction.completedAt = new Date();

      // Update user earnings
      user.totalEarnings = Number(user.totalEarnings) + amount;
      await this.userRepository.save(user);

      logger.info(
        `Payout processed: ${amount} ETH to ${user.walletAddress}, TX: ${receipt!.hash}`
      );
    } catch (error: any) {
      // Update transaction as failed
      transaction.status = TransactionStatus.FAILED;
      transaction.errorMessage = error.message;

      logger.error('Payout failed:', error);
    }

    await this.transactionRepository.save(transaction);

    return transaction;
  }

  /**
   * Get transaction history for user
   */
  async getTransactions(userId: string, page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;

    const [transactions, total] = await this.transactionRepository.findAndCount({
      where: { userId },
      skip,
      take: limit,
      order: { createdAt: 'DESC' },
    });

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
    const transaction = await this.transactionRepository.findOne({
      where: { id: transactionId },
      relations: ['user'],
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
