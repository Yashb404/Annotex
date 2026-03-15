import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import bcrypt from 'bcrypt';
import type { Application } from 'express';
import jwt, { type SignOptions } from 'jsonwebtoken';
import request from 'supertest';

import { config } from '../config';
import { AppDataSource } from '../config/database';
import { buildMockUser, mockRepository, resetMockRepository } from './helpers/mockRepository';

jest.mock('../config/logger', () => ({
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

jest.mock('../middlewares/rateLimiter', () => ({
  rateLimiter: (_req: unknown, _res: unknown, next: () => void) => next(),
  authRateLimiter: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

describe('Auth routes', () => {
  let getRepositorySpy: ReturnType<typeof jest.spyOn>;
  let app: Application;

  beforeAll(async () => {
    getRepositorySpy = jest.spyOn(AppDataSource, 'getRepository').mockImplementation(() => mockRepository as never);
    const { createTestApp } = await import('./helpers/createTestApp');
    app = await createTestApp();
  });

  beforeEach(() => {
    resetMockRepository();
  });

  afterAll(() => {
    getRepositorySpy.mockRestore();
  });

  it('registers a user successfully', async () => {
    mockRepository.findOne.mockResolvedValueOnce(null);

    const response = await request(app).post('/api/v1/auth/register').send({
      email: 'new-user@annotex.dev',
      password: 'Password123',
      firstName: 'Ava',
      lastName: 'Patel',
      role: 'contributor',
    });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe('User registered successfully');
    expect(response.body.data.user.email).toBe('new-user@annotex.dev');
    expect(response.body.data.user.password).toBeUndefined();
    expect(response.body.data.accessToken).toEqual(expect.any(String));
    expect(response.body.data.refreshToken).toEqual(expect.any(String));
    expect(mockRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'new-user@annotex.dev',
        firstName: 'Ava',
        lastName: 'Patel',
        role: 'contributor',
      })
    );
  });

  it('rejects invalid register payloads through validation middleware', async () => {
    const response = await request(app).post('/api/v1/auth/register').send({
      email: 'bad-email',
      password: 'short',
      firstName: '',
      lastName: '',
    });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toBe('Validation failed');
    expect(mockRepository.findOne).not.toHaveBeenCalled();
  });

  it('logs a user in with valid credentials', async () => {
    const hashedPassword = await bcrypt.hash('Password123', 12);
    const user = buildMockUser({ password: hashedPassword });

    mockRepository.findOne.mockResolvedValueOnce(user);

    const response = await request(app).post('/api/v1/auth/login').send({
      email: user.email,
      password: 'Password123',
    });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe('Login successful');
    expect(response.body.data.user.email).toBe(user.email);
    expect(response.body.data.accessToken).toEqual(expect.any(String));
  });

  it('refreshes a token pair when the refresh token is valid', async () => {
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

    const response = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken,
    });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.accessToken).toEqual(expect.any(String));
    expect(response.body.data.refreshToken).toEqual(expect.any(String));
  });

  it('returns the current user profile for an authenticated request', async () => {
    const user = buildMockUser();
    const accessToken = jwt.sign(
      {
        userId: user.id,
        email: user.email,
        role: user.role,
      },
      config.jwt.secret,
      { expiresIn: config.jwt.expiresIn as SignOptions['expiresIn'] }
    );

    mockRepository.findOne
      .mockResolvedValueOnce({
        id: user.id,
        email: user.email,
        role: user.role,
        walletAddress: user.walletAddress,
        isActive: true,
      })
      .mockResolvedValueOnce({
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        walletAddress: user.walletAddress,
        isActive: true,
        totalEarnings: user.totalEarnings,
        tasksCompleted: user.tasksCompleted,
        accuracyRate: user.accuracyRate,
        createdAt: user.createdAt,
      });

    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.email).toBe(user.email);
    expect(response.body.data.firstName).toBe(user.firstName);
  });

  it('rejects unauthenticated profile requests', async () => {
    const response = await request(app).get('/api/v1/auth/me');

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toBe('No token provided');
  });
});
