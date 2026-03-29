import { Column, CreateDateColumn, Entity, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { UserRole } from '../types/index.js';
import { Label } from './Label.js';
import { Task } from './Task.js';
import { Transaction } from './Transaction.js';

/**
 * User Entity
 * @swagger
 * components:
 *   schemas:
 *     User:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *         email:
 *           type: string
 *         role:
 *           type: string
 *           enum: [admin, contributor, validator]
 *         walletAddress:
 *           type: string
 *         isActive:
 *           type: boolean
 */
@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 255, select: false })
  password: string;

  @Column({ type: 'varchar', length: 100 })
  firstName: string;

  @Column({ type: 'varchar', length: 100 })
  lastName: string;

  @Column({
    type: 'enum',
    enum: UserRole,
    default: UserRole.CONTRIBUTOR,
  })
  role: UserRole;

  @Column({ type: 'varchar', length: 255, nullable: true, unique: true })
  walletAddress: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  totalEarnings: number;

  @Column({ type: 'int', default: 0 })
  tasksCompleted: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  accuracyRate: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // Relations
  @OneToMany(() => Task, task => task.assignedTo)
  tasks: Task[];

  @OneToMany(() => Label, label => label.contributor)
  labels: Label[];

  @OneToMany(() => Transaction, transaction => transaction.user)
  transactions: Transaction[];
}
