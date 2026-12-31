import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Shipment, ShipmentStatus } from '../../../../../shared/api';

export interface OwnerShipment extends Shipment {
  customerId: string;
  recipient: string;
  phone: string;
  addressText: string;
  paymentMethod: 'COD' | 'MOMO';
  orderTotal: number;
}

@Injectable({ providedIn: 'root' })
export class ShippingApiService {
  private readonly http = inject(HttpClient);

  list() { return this.http.get<OwnerShipment[]>('/api/shipments'); }
  updateStatus(id: string, status: ShipmentStatus, note: string, failureReason: string | null = null) {
    return this.http.patch<Shipment>(`/api/shipments/${encodeURIComponent(id)}/status`, {
      status,
      note,
      ...(status === 'DELIVERY_FAILED' ? { failureReason } : {}),
    });
  }
}
