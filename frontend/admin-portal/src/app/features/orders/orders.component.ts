import { CurrencyPipe, DatePipe } from "@angular/common";
import { Component, inject, signal } from "@angular/core";
import { AuthState, apiErrorMessage } from "../../../../../shared/auth-state";
import { Order } from "../../../../../shared/api";
import { OrdersApiService } from "./orders-api.service";

type AdminOrderStatus = "PREPARING" | "SHIPPING" | "COMPLETED" | "CANCELLED";

const ADMIN_ORDER_STATUSES: readonly AdminOrderStatus[] = [
  "PREPARING",
  "SHIPPING",
  "COMPLETED",
  "CANCELLED",
];

const NEXT: Record<AdminOrderStatus, AdminOrderStatus[]> = {
  PREPARING: ["SHIPPING"],
  SHIPPING: [],
  COMPLETED: [],
  CANCELLED: [],
};

const LABEL: Record<AdminOrderStatus, string> = {
  PREPARING: "Đang chuẩn bị",
  SHIPPING: "Đang giao",
  COMPLETED: "Hoàn thành",
  CANCELLED: "Đã hủy",
};

@Component({
  standalone: true,
  imports: [CurrencyPipe, DatePipe],
  templateUrl: "./orders.component.html",
  styleUrl: "./orders.component.css",
})
export class OrdersComponent {
  private readonly api = inject(OrdersApiService);
  private readonly auth = inject(AuthState);
  readonly orders = signal<Order[] | null>(null);
  readonly loading = signal(true);
  readonly savingId = signal<string | null>(null);
  readonly error = signal("");
  readonly paymentSavingId = signal("");
  readonly cancellationSavingId = signal("");
  readonly cancellationReferences = signal<Record<string, string>>({});
  readonly refundFormOrderId = signal("");
  private readonly drafts = signal<Record<string, Order["status"]>>({});

  constructor() {
    this.load();
  }

  isOwner() {
    return this.auth.hasRole("OWNER");
  }
  pendingCodPayments() {
    return (this.orders() ?? []).filter(
      (order) =>
        order.status === "COMPLETED" &&
        order.paymentMethod === "COD" &&
        order.paymentStatus === "PENDING",
    );
  }
  label(status: Order["status"]) {
    if (this.isAdminOrderStatus(status)) return LABEL[status];
    const extraLabels: Partial<Record<Order["status"], string>> = {
      CANCELLATION_REQUESTED: "Chờ xử lý hủy",
      REFUNDED: "Đã hoàn tiền",
      RETURNED: "Đã hoàn hàng",
    };
    return extraLabels[status] ?? status;
  }
  // Chú thích đơn bị treo/hủy do quá hạn thanh toán online (MoMo).
  paymentNote(order: Order): string {
    if (order.paymentMethod !== "MOMO" || order.paymentStatus !== "EXPIRED")
      return "";
    if (order.status === "CANCELLED")
      return "Tự động hủy do quá hạn thanh toán MoMo";
    if (order.status === "PREPARING")
      return "Quá hạn thanh toán MoMo · sẽ tự hủy";
    return "";
  }
  transitions(status: Order["status"]): Order["status"][] {
    return this.isAdminOrderStatus(status) ? NEXT[status] : [];
  }
  private isAdminOrderStatus(
    status: Order["status"],
  ): status is AdminOrderStatus {
    return ADMIN_ORDER_STATUSES.includes(status as AdminOrderStatus);
  }
  shortId(id: string) {
    return id.slice(0, 8).toUpperCase();
  }
  draft(order: Order) {
    return this.drafts()[order.id] ?? order.status;
  }

  setDraft(id: string, event: Event) {
    const status = (event.target as HTMLSelectElement).value as Order["status"];
    this.drafts.update((drafts) => ({ ...drafts, [id]: status }));
  }

  load() {
    this.loading.set(true);
    this.error.set("");
    this.api.list().subscribe({
      next: (orders) => {
        this.orders.set(orders);
        this.drafts.set({});
        this.loading.set(false);
      },
      error: (error) => {
        this.error.set(
          apiErrorMessage(error, "Không tải được danh sách đơn hàng."),
        );
        this.loading.set(false);
      },
    });
  }
  save(order: Order) {
    const status = this.draft(order);
    if (this.savingId() || !this.transitions(order.status).includes(status))
      return;
    this.savingId.set(order.id);
    this.error.set("");
    this.api.updateStatus(order.id, status).subscribe({
      next: (updated) => {
        this.orders.update((orders) =>
          (orders ?? []).map((row) => (row.id === updated.id ? updated : row)),
        );
        this.drafts.update((drafts) => {
          const next = { ...drafts };
          delete next[order.id];
          return next;
        });
        this.savingId.set(null);
      },
      error: (error) => {
        this.error.set(
          apiErrorMessage(error, "Không cập nhật được trạng thái đơn hàng."),
        );
        this.savingId.set(null);
      },
    });
  }

  confirmCodPayment(order: Order) {
    if (this.paymentSavingId()) return;
    this.paymentSavingId.set(order.id);
    this.error.set("");
    this.api.confirmCodPayment(order.id).subscribe({
      next: (updated) => {
        this.orders.update((orders) =>
          (orders ?? []).map((row) => row.id === updated.id ? { ...row, ...updated } : row),
        );
        this.paymentSavingId.set("");
      },
      error: (error) => {
        this.error.set(apiErrorMessage(error, "Không xác nhận được khoản COD đã thu."));
        this.paymentSavingId.set("");
      },
    });
  }

  setCancellationReference(id: string, event: Event) {
    this.cancellationReferences.update((current) => ({
      ...current,
      [id]: (event.target as HTMLInputElement).value,
    }));
  }

  toggleRefundForm(orderId: string) {
    this.refundFormOrderId.update((current) => current === orderId ? "" : orderId);
    this.error.set("");
  }

  approveMomoCancellation(order: Order) {
    if (this.cancellationSavingId() || order.status !== "CANCELLATION_REQUESTED" || order.paymentMethod !== "MOMO") return;
    const reference = this.cancellationReferences()[order.id]?.trim();
    if (!reference) {
      this.error.set("Nhập mã tham chiếu chuyển khoản hoàn tiền trước khi xác nhận.");
      return;
    }
    this.cancellationSavingId.set(order.id);
    this.error.set("");
    this.api.refundManually(order.id, reference).subscribe({
      next: (updated) => {
        this.orders.update((orders) => (orders ?? []).map((row) => row.id === updated.id ? { ...row, ...updated, paymentStatus: "REFUNDED" } : row));
        this.cancellationSavingId.set("");
        this.refundFormOrderId.set("");
      },
      error: (error) => {
        this.error.set(apiErrorMessage(error, "Không ghi nhận được khoản hoàn tiền thủ công."));
        this.cancellationSavingId.set("");
      },
    });
  }
}
