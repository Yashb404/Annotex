import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';
import { Pool } from 'pg';
import { logger } from './logger';

// Create a connection pool using the official pg driver
const connectionString = `${process.env.DATABASE_URL}`;

if (!connectionString) {
  throw new Error('DATABASE_URL environment variable is not set');
}

/**
 * Instantiate Prisma with the pg adapter for connection pooling
 * and optimized query performance with prepared statement caching
 */
const pool = new Pool({
  connectionString,
  // Connection pool settings (Prisma 7 defaults differ from v6)
  max: 20, // Maximum connections in pool
  idleTimeoutMillis: 10000, // Close idle connections after 10 seconds
  connectionTimeoutMillis: 5000, // Timeout for acquiring connection
});

const adapter = new PrismaPg(pool, {
  // Optional: Specify the PostgreSQL schema to use
  schema: 'public',
});

export const prisma = new PrismaClient({
  adapter,
  // Set log levels for debugging (comment out in production)
  log: [
    {
      emit: 'event',
      level: 'query',
    },
    {
      emit: 'stdout',
      level: 'error',
    },
    {
      emit: 'stdout',
      level: 'warn',
    },
  ],
});

// Optional: Log Prisma queries in development
if (process.env.NODE_ENV === 'development') {
  prisma.$on('query', (e: { query: string; duration: number }) => {
    logger.debug(`[Prisma Query] ${e.query} | ${e.duration}ms`);
  });
}

/**
 * Graceful shutdown handler for Prisma connection
 */
export async function disconnectPrisma(): Promise<void> {
  try {
    await prisma.$disconnect();
    await pool.end();
    logger.info('Prisma disconnected successfully');
  } catch (error) {
    logger.error('Error disconnecting Prisma:', error);
    throw error;
  }
}
