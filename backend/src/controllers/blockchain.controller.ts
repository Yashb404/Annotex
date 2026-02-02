import { NextFunction, Request, Response } from 'express';
import { asyncHandler } from '../middlewares/errorHandler';
import { BlockchainService } from '../services/blockchain.service';
import { ApiResponse } from '../types';

export class BlockchainController {
  private blockchainService: BlockchainService;

  constructor() {
    this.blockchainService = new BlockchainService();
  }

  /**
   * Connect wallet address to user account
   */
  connectWallet = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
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
  processPayout = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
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

  /**
   * Get transaction history
   */
  getTransactions = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.userId!;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;

    const result = await this.blockchainService.getTransactions(userId, page, limit);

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
  getTransactionById = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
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
