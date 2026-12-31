import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity({ name: 'sessions' })
@Index('idx_sessions_user_expires', ['userId', 'expiresAt'])
export class SessionEntity {
  @PrimaryColumn({ type: 'char', length: 36 })
  id!: string;

  @Column({ name: 'user_id', type: 'char', length: 36 })
  userId!: string;

  @Column({ name: 'refresh_hash', type: 'char', length: 64, unique: true, select: false })
  refreshHash!: string;

  @Column({ name: 'expires_at', type: 'datetime', precision: 3 })
  expiresAt!: Date;

  @Column({ name: 'revoked_at', type: 'datetime', precision: 3, nullable: true })
  revokedAt!: Date | null;

  @Column({ name: 'rotated_from', type: 'char', length: 36, nullable: true })
  rotatedFrom!: string | null;

  @Column({ name: 'auth_version', type: 'int', unsigned: true })
  authVersion!: number;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt!: Date;
}
