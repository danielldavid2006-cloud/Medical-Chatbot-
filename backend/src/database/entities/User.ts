import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { ChatSession } from './ChatSession';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  email!: string;

  @Column()
  passwordHash!: string;

  @Column()
  firstName!: string;

  @Column()
  lastName!: string;

  @Column({ type: 'date', nullable: true })
  dateOfBirth: Date | null = null;

  @Column({ type: 'text', nullable: true })
  phone: string | null = null;

  @Column({ type: 'text', nullable: true })
  address: string | null = null;

  @Column({ type: 'text', nullable: true })
  city: string | null = null;

  @Column({ type: 'text', nullable: true })
  state: string | null = null;

  @Column({ type: 'text', nullable: true })
  zipCode: string | null = null;

  @Column({ type: 'bytea', nullable: true })
  existingConditionsEncrypted: Buffer | null = null;

  @Column({ type: 'bytea', nullable: true })
  medicationsEncrypted: Buffer | null = null;

  @Column({ type: 'bytea', nullable: true })
  allergiesEncrypted: Buffer | null = null;

  @Column({ default: true })
  isActive!: boolean;

  @Column({ default: false })
  emailVerified!: boolean;

  @Column({ type: 'timestamp', nullable: true })
  deletedAt: Date | null = null;

  @Column({ default: false })
  consentMedicalAnalysis!: boolean;

  @Column({ default: 'en' })
  languagePreference!: string;

  @OneToMany(() => ChatSession, (session) => session.user)
  chatSessions!: ChatSession[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
