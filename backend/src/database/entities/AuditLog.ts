import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from 'typeorm';

@Entity('audit_log')
@Index('idx_table_record', ['tableName', 'recordId'])
@Index('idx_action', ['action'])
@Index('idx_changed_at', ['changedAt'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  tableName!: string;

  @Column('uuid')
  recordId!: string;

  @Column({
    type: 'enum',
    enum: ['INSERT', 'UPDATE', 'DELETE'],
  })
  action!: 'INSERT' | 'UPDATE' | 'DELETE';

  @Column({ type: 'jsonb', nullable: true })
  oldValues: Record<string, any> | null = null;

  @Column({ type: 'jsonb', nullable: true })
  newValues: Record<string, any> | null = null;

  @Column('uuid')
  changedBy!: string;

  @CreateDateColumn()
  changedAt!: Date;

  @Column({ type: 'inet', nullable: true })
  ipAddress: string | null = null;
}
