export interface Product {
  id: string;
  name: string;
  unit: string;
  price: number;
  categoryId?: string;
  category?: string;
  kind?: 'cement' | 'steel' | 'brick' | 'sand' | 'stone';
  brand?: string;
  specification?: string;
  stock?: number;
}

export interface Order {
  id: string;
  status: 'PREPARING' | 'SHIPPING' | 'COMPLETED' | 'CANCELLED' | 'CANCELLATION_REQUESTED' | 'REFUNDED' | 'RETURNED';
  createdAt: string;
  total: number;
  items: { productId: string; name: string; quantity: number; unitPrice: number }[];
  paymentId?: string;
  paymentMethod?: 'MOMO' | 'COD';
  paymentStatus?: 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED' | 'REFUNDED';
  checkoutUrl?: string | null;
  shipment?: { trackingCode: string; status: ShipmentStatus };
  deliveredAt?: string | null;
  returnStatus?: 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'RECEIVED' | 'REFUNDED' | null;
  returnReason?: string | null;
  returnRefundAccount?: string | null;
  returnRequestedAt?: string | null;
  returnRefundReference?: string | null;
}

export type ShipmentStatus = 'READY_TO_PICK' | 'PICKED' | 'DELIVERING' | 'DELIVERY_FAILED' | 'RETURNING' | 'RETURNED' | 'DELIVERED';

export interface Shipment {
  id: string;
  salesOrderId: string;
  trackingCode: string;
  status: ShipmentStatus;
  createdAt: string;
  updatedAt: string;
  history?: { status: ShipmentStatus; note: string | null; failureReason?: string | null; changedBy?: string | null; createdAt: string }[];
}
