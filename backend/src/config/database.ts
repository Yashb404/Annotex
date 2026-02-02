import { DataSource } from 'typeorm';
import { Dataset } from '../models/Dataset';
import { Label } from '../models/Label';
import { Task } from '../models/Task';
import { Transaction } from '../models/Transaction';
import { User } from '../models/User';
import { config } from './index';

/**
 * TypeORM Data Source Configuration
 */
export const AppDataSource = new DataSource({
  type: 'postgres',
  host: config.database.host,
  port: config.database.port,
  username: config.database.username,
  password: config.database.password,
  database: config.database.name,
  synchronize: config.database.synchronize,
  logging: config.database.logging,
  entities: [User, Task, Dataset, Label, Transaction],
  migrations: ['src/database/migrations/**/*.ts'],
  subscribers: ['src/database/subscribers/**/*.ts'],
  maxQueryExecutionTime: 1000, // Log queries taking longer than 1 second
  poolSize: 10,
  extra: {
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
  },
});
