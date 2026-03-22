'use client';

import { Task } from '@/hooks/use-tasks';
import { DASHBOARD_TASK_CONFIG } from '@/lib/constants';
import { TaskCard } from '@/components/task-card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { LayoutGrid, List } from 'lucide-react';
import { useState, ReactNode } from 'react';

interface TaskListProps {
  tasks: Task[];
  isLoading?: boolean;
  error?: Error | null;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  viewMode?: 'grid' | 'list';
  onViewModeChange?: (mode: 'grid' | 'list') => void;
  onStatusFilter?: (status: string | null) => void;
  onSortChange?: (sortBy: string) => void;
  onPageChange?: (page: number) => void;
  onAssignTask?: (taskId: string) => Promise<void>;
  onSubmitTask?: (taskId: string) => Promise<void>;
  onRetry?: () => void;
  emptyStateContent?: ReactNode;
}

/**
 * TaskList - Container component for displaying tasks with filtering and sorting
 */
export function TaskList({
  tasks,
  isLoading,
  error,
  pagination,
  viewMode = 'grid',
  onViewModeChange,
  onStatusFilter,
  onSortChange,
  onPageChange,
  onAssignTask,
  onSubmitTask,
  onRetry,
  emptyStateContent,
}: TaskListProps) {
  const [selectedStatus, setSelectedStatus] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState('createdAt');

  const handleStatusChange = (status: string) => {
    const newStatus = status === 'all' ? null : status;
    setSelectedStatus(newStatus);
    onStatusFilter?.(newStatus);
  };

  const handleSortChange = (newSort: string) => {
    setSortBy(newSort);
    onSortChange?.(newSort);
  };

  const handleViewModeChange = (newMode: 'grid' | 'list') => {
    onViewModeChange?.(newMode);
  };

  return (
    <div className="space-y-6">
      {/* Header with controls */}
      <div className="space-y-4">
        {/* Title */}
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Available Tasks</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Browse and manage tasks available for labeling
          </p>
        </div>

        {/* Controls Bar */}
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          {/* Filters and Sort */}
          <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
            {/* Status Filter */}
            <Select value={selectedStatus || 'all'} onValueChange={handleStatusChange}>
              <SelectTrigger className="w-full sm:w-[200px]">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                {Object.entries(DASHBOARD_TASK_CONFIG.STATUS_LABELS).map(([key, label]) => (
                  <SelectItem key={key} value={key}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Sort By */}
            <Select value={sortBy} onValueChange={handleSortChange}>
              <SelectTrigger className="w-full sm:w-[200px]">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="createdAt">Newest</SelectItem>
                <SelectItem value="updatedAt">Recently Updated</SelectItem>
                <SelectItem value="reward">Highest Reward</SelectItem>
                <SelectItem value="requiredLabels">Most Labels Needed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* View Mode Toggle */}
          <div className="flex gap-2 ml-auto">
            <Button
              variant={viewMode === 'grid' ? 'default' : 'outline'}
              size="icon"
              onClick={() => handleViewModeChange('grid')}
              title="Grid view"
            >
              <LayoutGrid className="w-4 h-4" />
            </Button>
            <Button
              variant={viewMode === 'list' ? 'default' : 'outline'}
              size="icon"
              onClick={() => handleViewModeChange('list')}
              title="List view"
            >
              <List className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-800 font-medium">
            Failed to load tasks
          </p>
          <p className="text-sm text-red-700 mt-1">{error.message}</p>
          {onRetry && (
            <Button
              variant="outline"
              size="sm"
              onClick={onRetry}
              className="mt-3"
            >
              Try Again
            </Button>
          )}
        </div>
      )}

      {/* Tasks Grid/List */}
      {!error && (
        <>
          {isLoading ? (
            // Loading Skeleton
            <div className={viewMode === 'grid'
              ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'
              : 'space-y-4'
            }>
              {[...Array(6)].map((_, i) => (
                <div
                  key={i}
                  className="rounded-lg border bg-muted animate-pulse h-[400px]"
                />
              ))}
            </div>
          ) : tasks.length > 0 ? (
            // Tasks Display
            <>
              <div className={viewMode === 'grid'
                ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'
                : 'space-y-4'
              }>
                {tasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    onAssign={onAssignTask}
                    onSubmit={onSubmitTask}
                  />
                ))}
              </div>

              {/* Pagination Info */}
              {pagination && (
                <div className="flex items-center justify-between pt-4 border-t">
                  <p className="text-sm text-muted-foreground">
                    Showing {(pagination.page - 1) * pagination.limit + 1} to{' '}
                    {Math.min(pagination.page * pagination.limit, pagination.total)} of{' '}
                    {pagination.total} tasks
                  </p>

                  {/* Pagination Controls */}
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onPageChange?.(pagination.page - 1)}
                      disabled={pagination.page === 1}
                    >
                      Previous
                    </Button>
                    <span className="flex items-center px-3 text-sm">
                      Page {pagination.page} of {pagination.totalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onPageChange?.(pagination.page + 1)}
                      disabled={pagination.page >= pagination.totalPages}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : (
            // Empty State
            <div className="rounded-lg border border-dashed py-12 text-center">
              {emptyStateContent ? (
                emptyStateContent
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    No tasks available
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {selectedStatus ? 'Try adjusting your filters' : 'Tasks will appear here when they are created'}
                  </p>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
