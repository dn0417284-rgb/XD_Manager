import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomerAuthGuard } from '../../auth/customer-auth.guard';
import { CustomerRoleGuard } from '../../auth/customer-roles.guard';
import { CustomerEntity } from './customer.entity';
import { AdminCustomerProfilesController, ProfilesController } from './profiles.controller';
import { ProfilesService } from './profiles.service';

@Module({
  imports: [TypeOrmModule.forFeature([CustomerEntity])],
  controllers: [ProfilesController, AdminCustomerProfilesController],
  providers: [ProfilesService, CustomerAuthGuard, CustomerRoleGuard],
  exports: [ProfilesService],
})
export class ProfilesModule {}
