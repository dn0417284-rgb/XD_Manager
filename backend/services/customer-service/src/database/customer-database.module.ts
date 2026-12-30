import { mysqlOptions } from '../../../../shared/mysql';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomerAddressEntity } from '../modules/addresses/customer-address.entity';
import { CustomerEntity } from '../modules/profiles/customer.entity';
import { ConversationEntity, ConversationReadEntity, MessageAttachmentEntity, MessageEntity } from '../modules/conversations/conversation.entity';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'mysql',
        ...mysqlOptions(process.env.DATABASE_URL),
        entities: [CustomerEntity, CustomerAddressEntity, ConversationEntity, ConversationReadEntity, MessageEntity, MessageAttachmentEntity],
        synchronize: false,
        migrationsRun: false,
        migrationsTableName: 'typeorm_migrations',
        retryAttempts: 1,
      }),
    }),
  ],
})
export class CustomerDatabaseModule {}
