import { Request, Response } from 'express';
import { asyncHandler } from '../middlewares/errorHandler.js';
import { AppError } from '../middlewares/errorHandler.js';
import { BlockchainService } from '../services/blockchain.service.js';
import { ApiResponse } from '../types/index.js';

export class BlockchainController {
  private blockchainService: BlockchainService;

  constructor() {
    this.blockchainService = new BlockchainService();
  }

  /**
   * Connect wallet address to user account
   */
  connectWallet = asyncHandler(async (req: Request, res: Response) => {
    const { walletAddress } = req.body;
    const userId = req.userId!;

    const result = await this.blockchainService.connectWallet(userId, walletAddress);

    const response: ApiResponse = {
      success: true,
      message: 'Wallet connected successfully',
      data: result,
      timestamp: new Date().toISOString(),
    };

    res.status(200).json(response);
  });

  /**
   * Process payout to user
   */
  processPayout = asyncHandler(async (req: Request, res: Response) => {
    const { userId, amount } = req.body;
    const transaction = await this.blockchainService.processPayout(userId, amount);

    const response: ApiResponse = {
      success: true,
      message: 'Payout processed successfully',
      data: transaction,
      timestamp: new Date().toISOString(),
    };

    res.status(200).json(response);
  });

  createProjectFundingRequest = asyncHandler(async (req: Request, res: Response) => {
    const { datasetId, amountSOL, label, message, memo } = req.body as {
      datasetId: string;
      amountSOL: number;
      label?: string;
      message?: string;
      memo?: string;
    };

    const result = await this.blockchainService.createProjectFundingRequest({
      adminUserId: req.userId!,
      datasetId,
      amountSOL,
      label,
      message,
      memo,
    });

    const response: ApiResponse = {
      success: true,
      message: 'Project funding request created successfully',
      data: result,
      timestamp: new Date().toISOString(),
    };

    res.status(200).json(response);
  });

  confirmTransferRequest = asyncHandler(async (req: Request, res: Response) => {
    const { transactionId } = req.body as { transactionId: string };

    if (req.user?.role === 'contributor') {
      const transaction = await this.blockchainService.getTransactionById(transactionId);
      if (transaction.userId !== req.userId) {
        throw new AppError('Unauthorized to verify this transaction', 403);
      }
    }

    const result = await this.blockchainService.confirmTransferRequest(transactionId);
    const messageByStatus: Record<string, string> = {
      confirmed: 'Payment confirmed',
      failed: 'Payment failed validation',
      expired: 'Payment request expired',
      pending: 'Payment not confirmed yet',
    };

    const response: ApiResponse = {
      success: true,
      message: messageByStatus[result.status] ?? 'Transfer status retrieved',
      data: result,
      timestamp: new Date().toISOString(),
    };

    res.status(200).json(response);
  });

  /**
   * Get transaction history
   */
  getTransactions = asyncHandler(async (req: Request, res: Response) => {
    const userId = req.userId!;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const includeAll =
      req.user?.role === 'admin' &&
      (req.query.all === 'true' || req.query.all === '1');

    const result = await this.blockchainService.getTransactions(userId, page, limit, includeAll);

    const response: ApiResponse = {
      success: true,
      message: 'Transactions retrieved successfully',
      data: result,
      timestamp: new Date().toISOString(),
    };

    res.status(200).json(response);
  });

  /**
   * Get transaction by ID
   */
  getTransactionById = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const transaction = await this.blockchainService.getTransactionById(id);

    const response: ApiResponse = {
      success: true,
      message: 'Transaction retrieved successfully',
      data: transaction,
      timestamp: new Date().toISOString(),
    };

    res.status(200).json(response);
  });
}
