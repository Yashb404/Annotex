// Prisma 7 Configuration - Using environment variables
import { defineConfig, env } from 'prisma/config';
import 'dotenv/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // Database URL from environment variable
    // Format: postgresql://USER:PASSWORD@HOST:PORT/DATABASE?schema=public
    url: env('DATABASE_URL'),
  },
});

