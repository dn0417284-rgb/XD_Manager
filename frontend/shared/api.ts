export interface Product {
  id: string;
  name: string;
  unit: string;
  price: number;
  category?: string;
  kind?: 'cement' | 'steel' | 'brick' | 'sand' | 'stone';
  brand?: string;
  specification?: string;
  stock?: number;
}

export interface Order {
  id: string;
  status: 'PREPARING' | 'SHIPPING' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
  total: number;
  items: { productId: string; name: string; quantity: number; unitPrice: number }[];
  paymentId?: string;
  paymentMethod?: 'MOMO' | 'COD';
  checkoutUrl?: string | null;
  shipment?: { trackingCode: string; status: ShipmentStatus };
}

export type ShipmentStatus = 'READY_TO_PICK' | 'PICKED' | 'DELIVERING' | 'DELIVERED';

export interface Shipment {
  id: string;
  salesOrderId: string;
  trackingCode: string;
  status: ShipmentStatus;
  createdAt: string;
  updatedAt: string;
  history?: { status: ShipmentStatus; note: string | null; createdAt: string }[];
}
