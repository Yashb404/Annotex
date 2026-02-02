import { NextFunction, Request, Response } from 'express';
import { asyncHandler } from '../middlewares/errorHandler';
import { LabelService } from '../services/label.service';
import { ApiResponse } from '../types';

export class LabelController {
  private labelService: LabelService;

  constructor() {
    this.labelService = new LabelService();
  }

  /**
   * Submit a label for a task
   */
  submitLabel = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const labelData = {
      ...req.body,
      contributorId: req.userId!,
    };

    const result = await this.labelService.submitLabel(labelData);

    const response: ApiResponse = {
      success: true,
      message: 'Label submitted successfully',
      data: result,
      timestamp: new Date().toISOString(),
    };

    res.status(201).json(response);
  });

  /**
   * Get label by ID
   */
  getLabelById = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { id } = req.params;
    const label = await this.labelService.getLabelById(id);

    const response: ApiResponse = {
      success: true,
      message: 'Label retrieved successfully',
      data: label,
      timestamp: new Date().toISOString(),
    };

    res.status(200).json(response);
  });

  /**
   * Get all labels for a specific task
   */
  getTaskLabels = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { taskId } = req.params;
    const labels = await this.labelService.getTaskLabels(taskId);

    const response: ApiResponse = {
      success: true,
      message: 'Task labels retrieved successfully',
      data: labels,
      timestamp: new Date().toISOString(),
    };

    res.status(200).json(response);
  });
}
