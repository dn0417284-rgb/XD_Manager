import { HealthModule } from '../../../shared/health/health.module';
import { Module } from '@nestjs/common';
import { CustomerDatabaseModule } from './database/customer-database.module';
import { AddressesModule } from './modules/addresses/addresses.module';
import { ProfilesModule } from './modules/profiles/profiles.module';
import { ConversationsModule } from './modules/conversations/conversations.module';

@Module({ imports: [CustomerDatabaseModule, HealthModule, ProfilesModule, AddressesModule, ConversationsModule] })
export class AppModule {}
