import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthState, apiErrorMessage } from '../../../../../shared/auth-state';
import type { ShipmentStatus } from '../../../../../shared/api';
import { ShippingApiService, type OwnerShipment } from './shipping-api.service';

const labels: Record<ShipmentStatus, string> = {
  READY_TO_PICK: 'Chờ lấy hàng', PICKED: 'Đã lấy hàng', DELIVERING: 'Đang giao', DELIVERY_FAILED: 'Giao thất bại', RETURNING: 'Đang hoàn về kho', RETURNED: 'Đã về kho', DELIVERED: 'Hoàn tất đơn',
};
const transitions: Record<ShipmentStatus, ShipmentStatus[]> = {
  READY_TO_PICK: ['PICKED'],
  PICKED: ['DELIVERING'],
  DELIVERING: ['DELIVERED', 'DELIVERY_FAILED'],
  DELIVERY_FAILED: ['RETURNING'],
  RETURNING: ['RETURNED'],
  RETURNED: [],
  DELIVERED: [],
};

@Component({
  standalone: true,
  imports: [CurrencyPipe, DatePipe, FormsModule],
  templateUrl: './shipping-management.component.html',
  styleUrl: './shipping-management.component.css',
})
export class ShippingManagementComponent {
  private readonly api = inject(ShippingApiService);
  private readonly auth = inject(AuthState);
  readonly shipments = signal<OwnerShipment[] | null>(null);
  readonly loading = signal(true);
  readonly savingId = signal('');
  readonly error = signal('');
  readonly success = signal('');
  readonly drafts = signal<Record<string, ShipmentStatus>>({});
  readonly notes = signal<Record<string, string>>({});
  readonly failureReasons = signal<Record<string, string>>({});

  constructor() { this.load(); }

  canManage() { return this.auth.hasRole('OWNER') || this.auth.hasRole('WAREHOUSE'); }
  label(status: ShipmentStatus) { return labels[status]; }
  statusClass(status: ShipmentStatus) {
    return ['DELIVERED', 'RETURNED'].includes(status) ? 'status complete' : 'status active';
  }
  options(shipment: OwnerShipment) { return transitions[shipment.status]; }
  draft(shipment: OwnerShipment) { return this.drafts()[shipment.id] ?? shipment.status; }
  note(shipment: OwnerShipment) { return this.notes()[shipment.id] ?? ''; }
  failureReason(shipment: OwnerShipment) { return this.failureReasons()[shipment.id] ?? ''; }

  setDraft(id: string, event: Event) {
    const value = (event.target as HTMLSelectElement).value as ShipmentStatus;
    this.drafts.update(current => ({ ...current, [id]: value }));
  }

  setNote(id: string, event: Event) {
    const value = (event.target as HTMLInputElement).value;
    this.notes.update(current => ({ ...current, [id]: value }));
  }

  setFailureReason(id: string, event: Event) {
    const value = (event.target as HTMLInputElement).value;
    this.failureReasons.update(current => ({ ...current, [id]: value }));
  }

  load(showLoading = true) {
    if (showLoading) this.loading.set(true);
    this.error.set('');
    this.api.list().subscribe({
      next: rows => { this.shipments.set(rows); this.drafts.set({}); this.notes.set({}); this.failureReasons.set({}); this.loading.set(false); },
      error: error => { this.error.set(apiErrorMessage(error, 'Không tải được danh sách vận chuyển.')); this.loading.set(false); },
    });
  }

  save(shipment: OwnerShipment) {
    const status = this.draft(shipment);
    if (this.savingId() || !transitions[shipment.status].includes(status)) return;
    const failureReason = this.failureReason(shipment).trim();
    if (status === 'DELIVERY_FAILED' && !failureReason) {
      this.error.set('Vui lòng nhập lý do giao thất bại.');
      return;
    }
    this.savingId.set(shipment.id);
    this.error.set(''); this.success.set('');
    this.api.updateStatus(shipment.id, status, this.note(shipment), failureReason || null).subscribe({
      next: () => { this.savingId.set(''); this.success.set(`Đã cập nhật vận đơn ${shipment.trackingCode}.`); this.load(false); },
      error: error => { this.savingId.set(''); this.error.set(apiErrorMessage(error, 'Không cập nhật được trạng thái vận chuyển.')); },
    });
  }
}
