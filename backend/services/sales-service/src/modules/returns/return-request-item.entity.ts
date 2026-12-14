import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'return_request_items' })
export class ReturnRequestItemEntity {
  @PrimaryColumn({ type: 'char', length: 36 })
  id!: string;

  @Column({ name: 'return_request_id', type: 'char', length: 36 })
  returnRequestId!: string;

  @Column({ name: 'order_item_id', type: 'char', length: 36 })
  orderItemId!: string;

  @Column({ name: 'requested_qty', type: 'decimal', precision: 18, scale: 3 })
  requestedQty!: string;

  @Column({ name: 'approved_qty', type: 'decimal', precision: 18, scale: 3, nullable: true })
  approvedQty!: string | null;

  @Column({ name: 'accepted_qty', type: 'decimal', precision: 18, scale: 3, nullable: true })
  acceptedQty!: string | null;

  @Column({ name: 'allocated_paid_amount', type: 'decimal', precision: 20, scale: 0 })
  allocatedPaidAmount!: string;
}
