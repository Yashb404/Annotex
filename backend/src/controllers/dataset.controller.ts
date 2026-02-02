import { NextFunction, Request, Response } from 'express';
import { AppError, asyncHandler } from '../middlewares/errorHandler';
import { DatasetService } from '../services/dataset.service';
import { ApiResponse } from '../types';

export class DatasetController {
  private datasetService: DatasetService;

  constructor() {
    this.datasetService = new DatasetService();
  }

  /**
   * Get all datasets
   */
  getAllDatasets = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;

    const result = await this.datasetService.getAllDatasets(page, limit);

    const response: ApiResponse = {
      success: true,
      message: 'Datasets retrieved successfully',
      data: result,
      timestamp: new Date().toISOString(),
    };

    res.status(200).json(response);
  });

  /**
   * Upload a new dataset
   */
  uploadDataset = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    if (!req.file) {
      throw new AppError('No file uploaded', 400);
    }

    const { name, description } = req.body;
    const dataset = await this.datasetService.uploadDataset(
      name,
      description,
      req.file,
      req.userId!
    );

    const response: ApiResponse = {
      success: true,
      message: 'Dataset uploaded successfully',
      data: dataset,
      timestamp: new Date().toISOString(),
    };

    res.status(201).json(response);
  });

  /**
   * Get dataset by ID
   */
  getDatasetById = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { id } = req.params;
    const dataset = await this.datasetService.getDatasetById(id);

    const response: ApiResponse = {
      success: true,
      message: 'Dataset retrieved successfully',
      data: dataset,
      timestamp: new Date().toISOString(),
    };

    res.status(200).json(response);
  });

  /**
   * Delete dataset
   */
  deleteDataset = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { id } = req.params;
    await this.datasetService.deleteDataset(id);

    const response: ApiResponse = {
      success: true,
      message: 'Dataset deleted successfully',
      timestamp: new Date().toISOString(),
    };

    res.status(200).json(response);
  });
}
