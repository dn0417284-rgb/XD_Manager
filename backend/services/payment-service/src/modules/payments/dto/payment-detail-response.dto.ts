import type { Payment } from "../entities/payment.entity";
import type { Collection } from "../entities/collection.entity";
import type { PaymentAttempt } from "../../attempts/entities/payment-attempt.entity";
import type { Refund } from "../../refunds/entities/refund.entity";
import { PaymentResponseDto } from "./payment-response.dto";

type PaymentDetail = Payment & {
  provider: string;
  attempts: PaymentAttempt[];
  collections: Collection[];
  refunds: Refund[];
};

export class PaymentDetailResponseDto extends PaymentResponseDto {
  provider!: string;
  attempts!: PaymentAttempt[];
  collections!: Collection[];
  refunds!: Refund[];

  static fromDetail(detail: PaymentDetail): PaymentDetailResponseDto {
    return Object.assign(
      new PaymentDetailResponseDto(),
      PaymentResponseDto.from(detail),
      {
        provider: detail.provider,
        attempts: detail.attempts,
        collections: detail.collections,
        refunds: detail.refunds,
      },
    );
  }
}
