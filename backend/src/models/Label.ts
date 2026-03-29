import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Task } from './Task.js';
import { User } from './User.js';

/**
 * Label Entity
 * @swagger
 * components:
 *   schemas:
 *     Label:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *         value:
 *           type: string
 *         confidence:
 *           type: number
 *         isAccepted:
 *           type: boolean
 */
@Entity('labels')
export class Label {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  value: string;

  @Column({ type: 'decimal', precision: 3, scale: 2, default: 1.0 })
  confidence: number;

  @Column({ type: 'boolean', default: false })
  isAccepted: boolean;

  @Column({ type: 'boolean', default: false })
  isRejected: boolean;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string | null;

  @Column({ type: 'int', default: 0 })
  timeSpentSeconds: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  // Relations
  @ManyToOne(() => Task, task => task.labels, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'taskId' })
  task: Task;

  @Column({ type: 'uuid' })
  taskId: string;

  @ManyToOne(() => User, user => user.labels)
  @JoinColumn({ name: 'contributorId' })
  contributor: User;

  @Column({ type: 'uuid' })
  contributorId: string;
}
