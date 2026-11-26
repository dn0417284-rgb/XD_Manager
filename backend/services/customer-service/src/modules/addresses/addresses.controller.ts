import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { CustomerAuthGuard } from '../../auth/customer-auth.guard';
import { CustomerRoleGuard } from '../../auth/customer-roles.guard';
import type { CustomerAuthenticatedRequest } from '../../auth/customer-auth.types';
import type { CreateCustomerAddressDto, UpdateCustomerAddressDto } from './addresses.dto';
import { AddressesService } from './addresses.service';

@Controller('v1/customers/me/addresses')
@UseGuards(CustomerAuthGuard, CustomerRoleGuard)
export class AddressesController {
  constructor(private readonly addresses: AddressesService) {}

  @Get()
  listMine(@Req() request: CustomerAuthenticatedRequest, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    return this.addresses.list(request.auth!, page, pageSize);
  }

  @Post()
  create(@Req() request: CustomerAuthenticatedRequest, @Body() body: CreateCustomerAddressDto) {
    return this.addresses.create(request.auth!, body);
  }

  @Patch(':id')
  update(@Req() request: CustomerAuthenticatedRequest, @Param('id') id: string, @Body() body: UpdateCustomerAddressDto) {
    return this.addresses.update(request.auth!, id, body);
  }

  @Delete(':id')
  remove(@Req() request: CustomerAuthenticatedRequest, @Param('id') id: string) {
    return this.addresses.remove(request.auth!, id);
  }
}
