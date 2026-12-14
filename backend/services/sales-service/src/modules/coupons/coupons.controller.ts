import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { parseCreateCoupon, parseUpdateCoupon } from './coupons.dto';
import { CouponsService } from './coupons.service';
import { OwnerGuard } from './owner.guard';

@Controller('coupons')
@UseGuards(OwnerGuard)
export class CouponsController {
  constructor(private readonly coupons: CouponsService) {}

  @Get()
  list() {
    return this.coupons.list();
  }

  @Post()
  create(@Body() body: unknown, @Req() request: { user: { id: string } }) {
    return this.coupons.create(parseCreateCoupon(body), request.user.id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: unknown) {
    return this.coupons.update(id, parseUpdateCoupon(body));
  }
}
