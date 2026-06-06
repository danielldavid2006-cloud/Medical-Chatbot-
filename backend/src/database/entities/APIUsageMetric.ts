import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from 'typeorm';

@Entity('api_usage_metrics')
@Index('idx_user_id', ['userId'])
@Index('idx_endpoint', ['endpoint'])
@Index('idx_created_at', ['createdAt'])
export class APIUsageMetric {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('uuid')
  userId!: string;

  @Column({ type: 'varchar', nullable: true })
  apiKeyId: string | null = null;

  @Column()
  endpoint!: string;

  @Column()
  method!: string;

  @Column()
  statusCode!: number;

  @Column('integer')
  responseTimeMs!: number;

  @Column({ default: 0 })
  tokensUsed!: number;

  @Column('decimal', { precision: 10, scale: 6, default: 0 })
  llmApiCostUsd!: number;

  @Column({ default: true })
  wasValidRequest!: boolean;

  @Column({ default: false })
  wasRateLimited!: boolean;

  @Column({ type: 'text', nullable: true })
  errorMessage: string | null = null;

  @CreateDateColumn()
  createdAt!: Date;
}
