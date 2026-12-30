import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from "@nestjs/common";
import { PaymentAuthGuard, type PaymentRequest } from "../../payment.auth";
import { PaymentsService } from "./payments.service";
import { CreatePaymentDto } from "./dto/create-payment.dto";
import { PaymentResponseDto } from "./dto/payment-response.dto";
import { PaymentDetailResponseDto } from "./dto/payment-detail-response.dto";
import { CreateAttemptDto } from "../attempts/dto/create-attempt.dto";
import { AttemptsService } from "../attempts/attempts.service";
import { CancelPaymentDto } from "./dto/cancel-payment.dto";
import { RefundCodDto } from "./dto/refund-cod.dto";
@Controller("payments")
@UseGuards(PaymentAuthGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  }),
)
export class PaymentsController {
  constructor(
    private readonly service: PaymentsService,
    private readonly attempts: AttemptsService,
  ) {}
  @Get()
  async list(@Req() req: PaymentRequest): Promise<PaymentResponseDto[]> {
    return (await this.service.list(req.actor)).map(PaymentResponseDto.from);
  }
  @Post()
  async create(
    @Body() dto: CreatePaymentDto,
    @Req() req: PaymentRequest,
  ): Promise<PaymentResponseDto> {
    return PaymentResponseDto.from(await this.service.create(dto, req.actor));
  }
  @Get("internal/v1/by-order/:orderId")
  async getByOrder(
    @Param("orderId") orderId: string,
    @Req() req: PaymentRequest,
  ) {
    if (req.actor.role !== "INTERNAL") throw new ForbiddenException();
    return PaymentResponseDto.from(await this.service.getByOrder(orderId));
  }
  @Post("internal/v1/by-order/:orderId/complete")
  async completeForOrder(
    @Param("orderId") orderId: string,
    @Body() body: { confirmedBy?: unknown },
    @Req() req: PaymentRequest,
  ) {
    if (req.actor.role !== "INTERNAL") throw new ForbiddenException();
    return PaymentResponseDto.from(
      await this.service.completeForOrder(orderId, req.actor, typeof body?.confirmedBy === 'string' ? body.confirmedBy : undefined),
    );
  }
  @Post("internal/v1/by-order/:orderId/refund-cod")
  async refundCodForOrder(@Param("orderId") orderId: string, @Body() dto: RefundCodDto, @Req() req: PaymentRequest) {
    if (req.actor.role !== "INTERNAL") throw new ForbiddenException();
    return PaymentResponseDto.from(await this.service.refundCodForOrder(orderId, dto.reference, req.actor));
  }
  @Post("internal/v1/by-order/:orderId/refund-manual")
  async refundManuallyForOrder(@Param("orderId") orderId: string, @Body() dto: RefundCodDto, @Req() req: PaymentRequest) {
    if (req.actor.role !== "INTERNAL") throw new ForbiddenException();
    return PaymentResponseDto.from(await this.service.refundCodForOrder(orderId, dto.reference, req.actor));
  }
  @Post("internal/v1/by-order/:orderId/attempts")
  async createAttempt(
    @Param("orderId") orderId: string,
    @Body() dto: CreateAttemptDto,
    @Req() req: PaymentRequest,
  ) {
    if (req.actor.role !== "INTERNAL") throw new ForbiddenException();
    await this.service.getByOrder(orderId);
    return this.attempts.createForInternalOrder(orderId, dto);
  }
  @Post("internal/v1/by-order/:orderId/retry")
  async retryAttempt(
    @Param("orderId") orderId: string,
    @Body() dto: CreateAttemptDto,
    @Req() req: PaymentRequest,
  ) {
    if (req.actor.role !== "INTERNAL") throw new ForbiddenException();
    return this.attempts.retryForInternalOrder(orderId, dto);
  }
  @Post("internal/v1/by-order/:orderId/cancel")
  async cancelByOrder(
    @Param("orderId") orderId: string,
    @Body() dto: CancelPaymentDto,
    @Req() req: PaymentRequest,
  ) {
    if (req.actor.role !== "INTERNAL") throw new ForbiddenException();
    return PaymentResponseDto.from(
      await this.service.cancelByOrder(orderId, dto, req.actor),
    );
  }
  @Get("v1/by-order/:orderId")
  async customerPayment(
    @Param("orderId") orderId: string,
    @Req() req: PaymentRequest,
  ) {
    return this.service.customerPayment(orderId, req.actor);
  }
  @Get(":id")
  async detail(
    @Param("id") id: string,
    @Req() req: PaymentRequest,
  ): Promise<PaymentDetailResponseDto> {
    return PaymentDetailResponseDto.fromDetail(
      await this.service.detail(id, req.actor),
    );
  }
  @Post(":id/cancel")
  async cancel(
    @Param("id") id: string,
    @Body() dto: CancelPaymentDto,
    @Req() req: PaymentRequest,
  ): Promise<PaymentResponseDto> {
    return PaymentResponseDto.from(
      await this.service.close(id, dto, req.actor),
    );
  }
}
