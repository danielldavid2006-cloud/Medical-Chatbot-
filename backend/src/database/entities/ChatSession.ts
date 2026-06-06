import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { User } from './User';
import { ChatMessage } from './ChatMessage';
import { DiagnosticBooking } from './DiagnosticBooking';

@Entity('chat_sessions')
export class ChatSession {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('uuid')
  userId!: string;

  @ManyToOne(() => User, (user) => user.chatSessions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @CreateDateColumn()
  sessionStart!: Date;

  @Column({ type: 'timestamp', nullable: true })
  sessionEnd: Date | null = null;

  @Column({ default: 0 })
  totalMessages!: number;

  @Column({ default: 0 })
  totalTestsRecommended!: number;

  @Column({ default: 0 })
  testsBooked!: number;

  @Column({ type: 'text', nullable: true })
  chiefComplaint: string | null = null;

  @OneToMany(() => ChatMessage, (message) => message.session, { cascade: true })
  messages!: ChatMessage[];

  @OneToMany(() => DiagnosticBooking, (booking) => booking.session)
  bookings!: DiagnosticBooking[];

  @UpdateDateColumn()
  updatedAt!: Date;
}
