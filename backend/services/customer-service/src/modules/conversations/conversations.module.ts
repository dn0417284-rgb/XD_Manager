import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomerEntity } from '../profiles/customer.entity';
import { ProfilesModule } from '../profiles/profiles.module';
import { CustomerAuthGuard } from '../../auth/customer-auth.guard';
import { ConversationEntity, ConversationReadEntity, MessageAttachmentEntity, MessageEntity } from './conversation.entity';
import { ConversationsController } from './conversations.controller';
import { ConversationsService } from './conversations.service';

@Module({
  imports: [TypeOrmModule.forFeature([CustomerEntity, ConversationEntity, ConversationReadEntity, MessageEntity, MessageAttachmentEntity]), ProfilesModule],
  controllers: [ConversationsController],
  providers: [ConversationsService, CustomerAuthGuard],
})
export class ConversationsModule {}
