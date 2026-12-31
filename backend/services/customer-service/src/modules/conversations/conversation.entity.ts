import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity({ name: 'conversations' })
@Index('uq_conversations_customer', ['customerId'], { unique: true })
export class ConversationEntity {
  @PrimaryColumn({ type: 'char', length: 36 }) id!: string;
  @Column({ name: 'customer_id', type: 'char', length: 36 }) customerId!: string;
  @Column({ type: 'varchar', length: 20, default: 'OPEN' }) status!: string;
  @Column({ name: 'last_sequence', type: 'bigint', unsigned: true, default: 0 }) lastSequence!: number;
  @Column({ name: 'last_message_at', type: 'datetime', precision: 3, nullable: true }) lastMessageAt!: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 }) updatedAt!: Date;
}

@Entity({ name: 'conversation_reads' })
@Index('uq_conversation_reads_actor', ['conversationId', 'userId'], { unique: true })
export class ConversationReadEntity {
  @PrimaryColumn({ type: 'char', length: 36 }) id!: string;
  @Column({ name: 'conversation_id', type: 'char', length: 36 }) conversationId!: string;
  @Column({ name: 'user_id', type: 'char', length: 36 }) userId!: string;
  @Column({ name: 'last_read_sequence', type: 'bigint', unsigned: true, default: 0 }) lastReadSequence!: number;
  @UpdateDateColumn({ name: 'updated_at', type: 'datetime', precision: 3 }) updatedAt!: Date;
}

@Entity({ name: 'messages' })
@Index('uq_messages_idempotency', ['conversationId', 'senderId', 'clientMessageId'], { unique: true })
@Index('uq_messages_sequence', ['conversationId', 'sequence'], { unique: true })
export class MessageEntity {
  @PrimaryColumn({ type: 'char', length: 36 }) id!: string;
  @Column({ name: 'conversation_id', type: 'char', length: 36 }) conversationId!: string;
  @Column({ type: 'bigint', unsigned: true }) sequence!: number;
  @Column({ name: 'sender_id', type: 'char', length: 36 }) senderId!: string;
  @Column({ name: 'client_message_id', type: 'char', length: 36 }) clientMessageId!: string;
  @Column({ type: 'varchar', length: 20 }) type!: 'TEXT' | 'IMAGE';
  @Column({ type: 'varchar', length: 4000 }) body!: string;
  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 }) createdAt!: Date;
}

@Entity({ name: 'message_attachments' })
@Index('idx_message_attachments_message', ['messageId'])
export class MessageAttachmentEntity {
  @PrimaryColumn({ type: 'char', length: 36 }) id!: string;
  @Column({ name: 'message_id', type: 'char', length: 36 }) messageId!: string;
  @Column({ name: 'sort_order', type: 'tinyint', unsigned: true }) sortOrder!: number;
  @Column({ name: 'object_key', type: 'varchar', length: 255, unique: true }) objectKey!: string;
  @Column({ type: 'varchar', length: 100 }) mime!: 'image/jpeg' | 'image/png';
  @Column({ type: 'int', unsigned: true }) size!: number;
  @Column({ type: 'char', length: 64 }) sha256!: string;
  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 3 }) createdAt!: Date;
}
