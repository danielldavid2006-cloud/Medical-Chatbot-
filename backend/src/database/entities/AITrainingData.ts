import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ChatSession } from './ChatSession';

@Entity('ai_training_data')
export class AITrainingData {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('uuid')
  sessionId!: string;

  @ManyToOne(() => ChatSession, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sessionId' })
  session!: ChatSession;

  @Column('text')
  userMessage!: string;

  @Column('text')
  assistantResponse!: string;

  @Column({
    type: 'enum',
    enum: ['accurate', 'partially_accurate', 'inaccurate'],
    default: 'accurate',
  })
  labelAccuracy!: 'accurate' | 'partially_accurate' | 'inaccurate';

  @Column({ type: 'float', default: 0.5 })
  labelRelevance!: number;

  @Column({ default: false })
  userConsentForTraining!: boolean;

  @Column({
    type: 'boolean',
    generatedType: 'STORED',
    asExpression: 'user_consent_for_training AND (label_accuracy = \'accurate\' OR label_accuracy = \'partially_accurate\')',
  })
  compliantForFineTuning!: boolean;

  @CreateDateColumn()
  createdAt!: Date;
}
