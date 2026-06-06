import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ChatSession } from './ChatSession';
import { DiagnosticTest } from './DiagnosticTest';

@Entity('diagnostic_bookings')
export class DiagnosticBooking {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('uuid')
  sessionId!: string;

  @ManyToOne(() => ChatSession, (session) => session.bookings, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sessionId' })
  session!: ChatSession;

  @Column('uuid')
  userId!: string;

  @Column('uuid')
  testId!: string;

  @ManyToOne(() => DiagnosticTest)
  @JoinColumn({ name: 'testId' })
  test!: DiagnosticTest;

  @Column({ type: 'integer', default: 1 })
  quantity!: number;

  @Column('decimal', { precision: 10, scale: 2 })
  priceInr!: number;

  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  discountInr!: number;

  @Column('decimal', { precision: 10, scale: 2 })
  finalPrice!: number;

  @Column({ type: 'timestamp', nullable: true })
  appointmentDate: Date | null = null;

  @Column({
    type: 'enum',
    enum: ['pending', 'confirmed', 'completed', 'cancelled'],
    default: 'pending',
  })
  status!: 'pending' | 'confirmed' | 'completed' | 'cancelled';

  @Column({ type: 'varchar', nullable: true })
  resultReportUrl: string | null = null;

  @Column({ type: 'varchar', default: 'credit_card' })
  paymentMethod!: string;

  @Column({
    type: 'enum',
    enum: ['pending', 'completed', 'failed'],
    default: 'pending',
  })
  paymentStatus!: 'pending' | 'completed' | 'failed';

  @Column({ type: 'integer', nullable: true })
  userFeedbackRating: number | null = null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
