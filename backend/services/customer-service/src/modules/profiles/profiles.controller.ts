import { Body, Controller, Get, Patch, Req, UseGuards } from '@nestjs/common';
import { CustomerAuthGuard } from '../../auth/customer-auth.guard';
import { CustomerRoleGuard } from '../../auth/customer-roles.guard';
import type { CustomerAuthenticatedRequest } from '../../auth/customer-auth.types';
import type { UpdateCustomerProfileDto } from './profile.dto';
import { ProfilesService } from './profiles.service';

@Controller('v1/customers/me')
@UseGuards(CustomerAuthGuard, CustomerRoleGuard)
export class ProfilesController {
  constructor(private readonly profiles: ProfilesService) {}

  @Get()
  async getMine(@Req() request: CustomerAuthenticatedRequest) {
    return { data: this.profiles.toDto(await this.profiles.getOrCreate(request.auth!)) };
  }

  @Patch()
  async updateMine(@Req() request: CustomerAuthenticatedRequest, @Body() body: UpdateCustomerProfileDto) {
    return { data: await this.profiles.update(request.auth!, body) };
  }
}
