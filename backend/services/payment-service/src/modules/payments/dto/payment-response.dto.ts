import type { Payment } from '../entities/payment.entity';

// Explicit API fields keep persistence-only properties out of the response.
export class PaymentResponseDto {
  id!: string;
  orderId!: string;
  customerId!: string;
  amount!: number;
  method!: Payment['method'];
  status!: Payment['status'];
  expiresAt!: string;
  createdAt!: string;

  static from(payment: Payment): PaymentResponseDto {
    return Object.assign(new PaymentResponseDto(), {
      id: payment.id, orderId: payment.orderId, customerId: payment.customerId,
      amount: payment.amount, method: payment.method, status: payment.status,
      expiresAt: payment.expiresAt, createdAt: payment.createdAt,
    });
  }
}
