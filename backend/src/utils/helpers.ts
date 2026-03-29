import { AppError } from '../middlewares/errorHandler.js';

/**
 * Pagination utility
 */
export class PaginationUtil {
  static paginate<T>(data: T[], page: number, limit: number) {
    const skip = (page - 1) * limit;
    const paginatedData = data.slice(skip, skip + limit);
    
    return {
      data: paginatedData,
      pagination: {
        page,
        limit,
        total: data.length,
        totalPages: Math.ceil(data.length / limit),
      },
    };
  }

  static validatePaginationParams(page: number, limit: number) {
    if (page < 1) {
      throw new AppError('Page must be greater than 0', 400);
    }

    if (limit < 1 || limit > 100) {
      throw new AppError('Limit must be between 1 and 100', 400);
    }
  }
}

/**
 * String utility functions
 */
export class StringUtil {
  static sanitize(str: string): string {
    return str.trim().replace(/[<>]/g, '');
  }

  static truncate(str: string, maxLength: number): string {
    if (str.length <= maxLength) return str;
    return str.substring(0, maxLength) + '...';
  }

  static slugify(str: string): string {
    return str
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }
}

/**
 * Date utility functions
 */
export class DateUtil {
  static formatDate(date: Date): string {
    return date.toISOString().split('T')[0];
  }

  static addDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  }

  static getDaysDifference(date1: Date, date2: Date): number {
    const diffTime = Math.abs(date2.getTime() - date1.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }
}

/**
 * Number utility functions
 */
export class NumberUtil {
  static round(num: number, decimals: number = 2): number {
    return Math.round(num * Math.pow(10, decimals)) / Math.pow(10, decimals);
  }

  static clamp(num: number, min: number, max: number): number {
    return Math.min(Math.max(num, min), max);
  }

  static percentage(value: number, total: number): number {
    if (total === 0) return 0;
    return (value / total) * 100;
  }
}

/**
 * Array utility functions
 */
export class ArrayUtil {
  static unique<T>(arr: T[]): T[] {
    return [...new Set(arr)];
  }

  static groupBy<T>(arr: T[], key: keyof T): Record<string, T[]> {
    return arr.reduce((acc, item) => {
      const groupKey = String(item[key]);
      if (!acc[groupKey]) {
        acc[groupKey] = [];
      }
      acc[groupKey].push(item);
      return acc;
    }, {} as Record<string, T[]>);
  }

  static chunk<T>(arr: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < arr.length; i += size) {
      chunks.push(arr.slice(i, i + size));
    }
    return chunks;
  }
}
