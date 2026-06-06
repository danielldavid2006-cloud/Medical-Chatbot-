import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('diagnostic_tests')
@Index('idx_test_code', ['testCode'], { unique: true })
@Index('idx_category', ['category'])
@Index('idx_active_tests', ['isActive'])
export class DiagnosticTest {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  testCode!: string;

  @Column()
  testName!: string;

  @Column()
  category!: string;

  @Column('text')
  description!: string;

  @Column()
  sampleType!: string;

  @Column('decimal', { precision: 10, scale: 2 })
  priceInr!: number;

  @Column({ default: false })
  fastingRequired!: boolean;

  @Column()
  timeToResultHours!: number;

  @Column('text', { array: true, default: () => 'ARRAY[]::text[]' })
  relatedConditions!: string[];

  @Column('text', { array: true, default: () => 'ARRAY[]::text[]' })
  tags!: string[];

  @Column({ type: 'integer', default: 0 })
  bookingCount!: number;

  @Column({ type: 'float', default: 0 })
  averageRating!: number;

  @Column({ default: true })
  isActive!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
