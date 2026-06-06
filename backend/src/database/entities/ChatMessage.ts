import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ChatSession } from './ChatSession';

@Entity('chat_messages')
export class ChatMessage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('uuid')
  sessionId!: string;

  @ManyToOne(() => ChatSession, (session) => session.messages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sessionId' })
  session!: ChatSession;

  @Column({
    type: 'enum',
    enum: ['user', 'assistant'],
  })
  role!: 'user' | 'assistant';

  @Column('text')
  content!: string;

  @Column({ type: 'varchar', nullable: true })
  modelUsed: string | null = null;

  @Column({ type: 'integer', default: 0 })
  tokensUsed!: number;

  @Column({ type: 'float', default: 0.7 })
  temperature!: number;

  @Column({ type: 'integer', nullable: true })
  userSatisfaction: number | null = null;

  @Column({ type: 'boolean', default: false })
  wasHelpful!: boolean;

  @Column({ type: 'jsonb', nullable: true })
  errorDetails: Record<string, any> | null = null;

  @CreateDateColumn()
  createdAt!: Date;
}
