import 'reflect-metadata';
import { beforeEach, jest } from '@jest/globals';

process.env.DOTENV_CONFIG_QUIET = 'true';
process.env.NODE_ENV = 'test';
process.env.API_VERSION = 'v1';
process.env.JWT_SECRET = 'test-access-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.LOG_LEVEL = 'error';
process.env.BLOCKCHAIN_NETWORK = 'sepolia';
process.env.INFURA_PROJECT_ID = 'test-project-id';
process.env.WALLET_PRIVATE_KEY = '0x59c6995e998f97a5a0044966f0945382d7f5f7bde5945b5f40b2f16cf726f95d';
process.env.CONTRACT_ADDRESS = '0x1111111111111111111111111111111111111111';

beforeEach(() => {
  jest.clearAllMocks();
});
