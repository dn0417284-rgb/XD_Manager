import { mysqlOptions } from '../../../../shared/mysql';
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { CustomerAddressEntity } from '../modules/addresses/customer-address.entity';
import { CustomerEntity } from '../modules/profiles/customer.entity';
import { ConversationEntity, ConversationReadEntity, MessageAttachmentEntity, MessageEntity } from '../modules/conversations/conversation.entity';
import { CustomerBaseline1764000000100 } from './migrations/1764000000100-CustomerBaseline';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required for customer migrations.');

export default new DataSource({
  type: 'mysql',
  ...mysqlOptions(url),
  entities: [CustomerEntity, CustomerAddressEntity, ConversationEntity, ConversationReadEntity, MessageEntity, MessageAttachmentEntity],
  migrations: [CustomerBaseline1764000000100],
  synchronize: false,
  migrationsRun: false,
  migrationsTableName: 'typeorm_migrations',
});
