import {
  Body,
  Controller,
  ForbiddenException,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from "@nestjs/common";
import { PaymentAuthGuard, type PaymentRequest } from "../../payment.auth";
import { AttemptsService } from "./attempts.service";
import { CreateAttemptDto } from "./dto/create-attempt.dto";
import { SandboxResultDto } from "./dto/sandbox-result.dto";
import { SimulatePaymentDto } from "./dto/simulate-payment.dto";
@Controller()
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class AttemptsController {
  constructor(private readonly service: AttemptsService) {}
  @Post("payments/v1/by-order/:orderId/attempts")
  @UseGuards(PaymentAuthGuard)
  createForCustomer(
    @Param("orderId") orderId: string,
    @Body() dto: CreateAttemptDto,
    @Req() req: PaymentRequest,
  ) {
    if (req.actor.role !== "CUSTOMER") throw new ForbiddenException();
    return this.service.createForOrder(orderId, dto, req.actor);
  }
  @Post("payments/:id/attempts")
  @UseGuards(PaymentAuthGuard)
  create(
    @Param("id") id: string,
    @Body() dto: CreateAttemptDto,
    @Req() req: PaymentRequest,
  ) {
    return this.service.create(id, dto, req.actor);
  }
  @Post("payment-attempts/:id/query")
  @UseGuards(PaymentAuthGuard)
  query(@Param("id") id: string, @Req() req: PaymentRequest) {
    return this.service.query(id, req.actor);
  }
  @Post("payment-attempts/:id/sandbox-result")
  @UseGuards(PaymentAuthGuard)
  sandboxResult(
    @Param("id") id: string,
    @Body() dto: SandboxResultDto,
    @Req() req: PaymentRequest,
  ) {
    return this.service.sandboxResult(id, dto, req.actor);
  }
  @Post("payment-attempts/:id/simulate")
  @UseGuards(PaymentAuthGuard)
  simulate(
    @Param("id") id: string,
    @Body() dto: SimulatePaymentDto,
    @Req() req: PaymentRequest,
  ) {
    return this.service.simulate(id, dto, req.actor);
  }
  @Post("webhooks/momo")
  @HttpCode(204)
  ipn(@Body() input: unknown) {
    return this.service.ipn(input);
  }
}
