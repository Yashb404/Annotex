import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import bcrypt from 'bcrypt';
import jwt, { type SignOptions } from 'jsonwebtoken';

import { config } from '../../config';
import { AppDataSource } from '../../config/database';
import { AppError } from '../../middlewares/errorHandler';
import { AuthService } from '../auth.service';
import { buildMockUser, mockRepository, resetMockRepository } from '../../__tests__/helpers/mockRepository';

jest.mock('../../config/logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
  morganStream: {
    write: jest.fn(),
  },
}));

describe('AuthService', () => {
  let getRepositorySpy: ReturnType<typeof jest.spyOn>;

  beforeAll(() => {
    getRepositorySpy = jest.spyOn(AppDataSource, 'getRepository').mockImplementation(() => mockRepository as never);
  });

  beforeEach(() => {
    resetMockRepository();
  });

  afterAll(() => {
    getRepositorySpy.mockRestore();
  });

  it('register hashes the password and returns tokens without exposing the password', async () => {
    const service = new AuthService();
    mockRepository.findOne.mockResolvedValueOnce(null);

    const result = await service.register({
      email: 'new-user@annotex.dev',
      password: 'Password123',
      firstName: 'Ava',
      lastName: 'Patel',
    });

    expect(mockRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'new-user@annotex.dev',
        firstName: 'Ava',
        lastName: 'Patel',
        role: 'contributor',
      })
    );

    const createdUser = mockRepository.create.mock.calls[0][0] as { password: string };
    expect(createdUser.password).not.toBe('Password123');
    expect(await bcrypt.compare('Password123', createdUser.password)).toBe(true);
    expect(result.user).toEqual(expect.not.objectContaining({ password: expect.anything() }));
    expect(result.accessToken).toEqual(expect.any(String));
    expect(result.refreshToken).toEqual(expect.any(String));
  });

  it('register rejects duplicate emails', async () => {
    const service = new AuthService();
    mockRepository.findOne.mockResolvedValueOnce(buildMockUser());

    await expect(
      service.register({
        email: 'ava@annotex.dev',
        password: 'Password123',
        firstName: 'Ava',
        lastName: 'Patel',
      })
    ).rejects.toMatchObject({
      message: 'User with this email already exists',
      statusCode: 409,
    });
  });

  it('login rejects invalid passwords', async () => {
    const service = new AuthService();
    const hashedPassword = await bcrypt.hash('Password123', 12);
    mockRepository.findOne.mockResolvedValueOnce(buildMockUser({ password: hashedPassword }));

    await expect(service.login('ava@annotex.dev', 'WrongPassword123')).rejects.toMatchObject({
      message: 'Invalid credentials',
      statusCode: 401,
    });
  });

  it('refreshToken rejects malformed tokens', async () => {
    const service = new AuthService();

    await expect(service.refreshToken('not-a-real-token')).rejects.toMatchObject({
      message: 'Invalid refresh token',
      statusCode: 401,
    });
  });

  it('refreshToken returns a new token pair for an active user', async () => {
    const service = new AuthService();
    const user = buildMockUser();
    const refreshToken = jwt.sign(
      {
        userId: user.id,
        email: user.email,
        role: user.role,
      },
      config.jwt.refreshSecret,
      { expiresIn: config.jwt.refreshExpiresIn as SignOptions['expiresIn'] }
    );

    mockRepository.findOne.mockResolvedValueOnce({
      id: user.id,
      email: user.email,
      role: user.role,
      isActive: true,
    });

    const result = await service.refreshToken(refreshToken);

    expect(result.accessToken).toEqual(expect.any(String));
    expect(result.refreshToken).toEqual(expect.any(String));
  });

  it('getUserProfile throws when the user is missing', async () => {
    const service = new AuthService();
    mockRepository.findOne.mockResolvedValueOnce(null);

    await expect(service.getUserProfile('missing-user')).rejects.toMatchObject({
      message: 'User not found',
      statusCode: 404,
    });
  });
});
