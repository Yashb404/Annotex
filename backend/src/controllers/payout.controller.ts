import { Request, Response } from 'express';
import { asyncHandler } from '../middlewares/errorHandler';
import { PayoutService } from '../services/payout.service';
import { ApiResponse } from '../types';

export class PayoutController {
  private payoutService: PayoutService;

  constructor() {
    this.payoutService = new PayoutService();
  }

  calculatePayouts = asyncHandler(async (req: Request, res: Response) => {
    const datasetId = req.body.datasetId as string | undefined;
    const result = await this.payoutService.calculatePayouts(datasetId);

    const response: ApiResponse = {
      success: true,
      message: 'Payouts calculated successfully',
      data: result,
      timestamp: new Date().toISOString(),
    };

    res.status(200).json(response);
  });
}
