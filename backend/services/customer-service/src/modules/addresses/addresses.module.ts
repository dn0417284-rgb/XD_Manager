import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomerAuthGuard } from '../../auth/customer-auth.guard';
import { CustomerRoleGuard } from '../../auth/customer-roles.guard';
import { CustomerEntity } from '../profiles/customer.entity';
import { ProfilesModule } from '../profiles/profiles.module';
import { AddressesController } from './addresses.controller';
import { InternalAddressesController } from './internal-addresses.controller';
import { CustomerAddressEntity } from './customer-address.entity';
import { AddressesService } from './addresses.service';

@Module({
  imports: [TypeOrmModule.forFeature([CustomerEntity, CustomerAddressEntity]), ProfilesModule],
  controllers: [AddressesController, InternalAddressesController],
  providers: [AddressesService, CustomerAuthGuard, CustomerRoleGuard],
})
export class AddressesModule {}
