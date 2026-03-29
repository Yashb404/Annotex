import { UserRole } from '../../types/index.js';

const queryBuilder = {
  leftJoinAndSelect: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  take: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
  getRawMany: jest.fn().mockResolvedValue([]),
};

export const mockRepository = {
  findOne: jest.fn(),
  find: jest.fn().mockResolvedValue([]),
  create: jest.fn((input) => ({ ...input })),
  save: jest.fn(async (input) => input),
  count: jest.fn().mockResolvedValue(0),
  createQueryBuilder: jest.fn(() => queryBuilder),
  remove: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};

export function resetMockRepository() {
  mockRepository.findOne.mockReset();
  mockRepository.find.mockReset().mockResolvedValue([]);
  mockRepository.create.mockReset().mockImplementation((input) => ({ ...input }));
  mockRepository.save.mockReset().mockImplementation(async (input) => input);
  mockRepository.count.mockReset().mockResolvedValue(0);
  mockRepository.createQueryBuilder.mockReset().mockImplementation(() => queryBuilder);
  mockRepository.remove.mockReset();
  mockRepository.update.mockReset();
  mockRepository.delete.mockReset();

  queryBuilder.leftJoinAndSelect.mockClear();
  queryBuilder.skip.mockClear();
  queryBuilder.take.mockClear();
  queryBuilder.orderBy.mockClear();
  queryBuilder.where.mockClear();
  queryBuilder.andWhere.mockClear();
  queryBuilder.getManyAndCount.mockReset().mockResolvedValue([[], 0]);
  queryBuilder.getRawMany.mockReset().mockResolvedValue([]);
}

export function buildMockUser(overrides: Partial<Record<string, unknown>> = {}) {
  const baseDate = new Date('2026-03-15T00:00:00.000Z');

  return {
    id: 'user-123',
    email: 'ava@annotex.dev',
    password: 'Password123',
    firstName: 'Ava',
    lastName: 'Patel',
    role: UserRole.CONTRIBUTOR,
    walletAddress: '0x1234567890abcdef1234567890abcdef12345678',
    isActive: true,
    totalEarnings: 0,
    tasksCompleted: 0,
    accuracyRate: 0,
    createdAt: baseDate,
    updatedAt: baseDate,
    ...overrides,
  };
}
