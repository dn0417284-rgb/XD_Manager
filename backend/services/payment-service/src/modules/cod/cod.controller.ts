import {
  Body,
  Controller,
  Param,
  Post,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from "@nestjs/common";
import { PaymentAuthGuard, type PaymentRequest } from "../../payment.auth";
import { CodService } from "./cod.service";
import { CollectCodDto } from "./dto/collect-cod.dto";
@Controller("payments")
@UseGuards(PaymentAuthGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class CodController {
  constructor(private readonly service: CodService) {}
  @Post(":id/cod-collection")
  collect(
    @Param("id") id: string,
    @Body() dto: CollectCodDto,
    @Req() req: PaymentRequest,
  ) {
    return this.service.collect(id, dto, req.actor);
  }
}
