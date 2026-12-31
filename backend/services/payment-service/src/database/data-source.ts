import { mysqlOptions } from '../../../../shared/mysql';
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { Payment } from '../modules/payments/entities/payment.entity';
import { PaymentAttempt } from '../modules/attempts/entities/payment-attempt.entity';
import { Collection } from '../modules/payments/entities/collection.entity';
import { RefundAccount } from '../modules/refunds/entities/refund-account.entity';
import { Refund } from '../modules/refunds/entities/refund.entity';
import { PaymentEvent } from '../modules/settlements/entities/payment-event.entity';
import { Audit } from '../modules/settlements/entities/audit.entity';
import { PaymentBaseline1795600000000 } from './migrations/1795600000000-payment-baseline';
import { MomoRefund } from '../modules/refunds/entities/momo-refund.entity';
import { PaymentRelay1795800000000 } from './migrations/1795800000000-payment-relay';
import { MomoRefunds1795700000000 } from './migrations/1795700000000-momo-refunds';

export function createPaymentDataSource(): DataSource {
  const common = { entities: [Payment, PaymentAttempt, Collection, RefundAccount, Refund, MomoRefund, PaymentEvent, Audit], migrations: [PaymentBaseline1795600000000, MomoRefunds1795700000000, PaymentRelay1795800000000], synchronize: false, logging: false };
  if (process.env.PAYMENT_DB_DRIVER === 'sqljs') {
    if (process.env.NODE_ENV !== 'test') throw new Error('sqljs is only permitted in NODE_ENV=test. Runtime uses MySQL.');
    return new DataSource({ ...common, type: 'sqljs', location: process.env.PAYMENT_TEST_DB_PATH, autoSave: !!process.env.PAYMENT_TEST_DB_PATH });
  }
  const url = process.env.DATABASE_URL;
  if (!url || !url.startsWith('mysql://')) throw new Error('DATABASE_URL must point to the xd_payment MySQL schema.');
  return new DataSource({ ...common, type: 'mysql', ...mysqlOptions(url), charset: 'utf8mb4', supportBigNumbers: true, bigNumberStrings: false });
}

