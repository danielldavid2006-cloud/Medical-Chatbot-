import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { DiagnosticTest } from './DiagnosticTest';

@Entity('symptom_keywords')
@Index('idx_normalized_keyword_test', ['normalizedKeyword', 'testId'], { unique: true })
@Index('idx_symptom_category', ['symptomCategory'])
export class SymptomKeyword {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  keyword!: string;

  @Column()
  normalizedKeyword!: string;

  @Column()
  symptomCategory!: string;

  @Column({ type: 'enum', enum: ['mild', 'moderate', 'severe'], default: 'mild' })
  severityLevel!: 'mild' | 'moderate' | 'severe';

  @Column('uuid')
  testId!: string;

  @ManyToOne(() => DiagnosticTest, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'testId' })
  test!: DiagnosticTest;

  @Column({ type: 'float', default: 0.5 })
  relevanceWeight!: number;

  @Column({ type: 'integer', default: 0 })
  mentionFrequency!: number;

  @Column('text', { array: true, default: () => 'ARRAY[]::text[]' })
  coOccurrenceKeywords!: string[];
}
