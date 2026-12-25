import { CurrencyPipe, DatePipe } from "@angular/common";
import { Component, inject, signal } from "@angular/core";
import { AuthState, apiErrorMessage } from "../../../../../shared/auth-state";
import { Order } from "../../../../../shared/api";
import { OrdersApiService } from "../orders/orders-api.service";

@Component({
  standalone: true,
  imports: [CurrencyPipe, DatePipe],
  templateUrl: "./return-requests.component.html",
  styleUrl: "./return-requests.component.css",
})
export class ReturnRequestsComponent {
  private readonly api = inject(OrdersApiService);
  private readonly auth = inject(AuthState);
  readonly rows = signal<Order[]>([]);
  readonly loading = signal(true);
  readonly error = signal("");
  readonly savingId = signal("");
  readonly refundReferences = signal<Record<string, string>>({});

  constructor() {
    if (this.auth.hasRole("OWNER")) this.load();
    else this.loading.set(false);
  }

  load() {
    this.loading.set(true);
    this.error.set("");
    this.api.listReturns().subscribe({
      next: (rows) => {
        this.rows.set(rows);
        this.loading.set(false);
      },
      error: (error) => {
        this.error.set(apiErrorMessage(error, "Không tải được yêu cầu trả hàng."));
        this.loading.set(false);
      },
    });
  }

  shortId(id: string) {
    return id.slice(0, 8).toUpperCase();
  }

  statusLabel(status: Order["returnStatus"]) {
    if (!status) return "";
    const labels: Record<NonNullable<Order["returnStatus"]>, string> = {
      REQUESTED: "Chờ duyệt",
      APPROVED: "Đã duyệt · chờ hàng hoàn",
      REJECTED: "Đã từ chối",
      RECEIVED: "Đã nhận hàng · chờ hoàn tiền",
      REFUNDED: "Đã hoàn tiền",
    };
    return labels[status];
  }

  setRefundReference(id: string, event: Event) {
    this.refundReferences.update((current) => ({
      ...current,
      [id]: (event.target as HTMLInputElement).value,
    }));
  }

  resolve(order: Order, action: "APPROVE" | "REJECT" | "RECEIVED" | "REFUNDED") {
    if (this.savingId()) return;
    const reference = this.refundReferences()[order.id]?.trim();
    if (action === "REFUNDED" && order.returnRefundAccount && !reference) {
      this.error.set("Nhập mã tham chiếu chuyển khoản COD trước khi xác nhận hoàn tiền.");
      return;
    }
    this.savingId.set(order.id);
    this.error.set("");
    this.api.resolveReturn(order.id, action, reference).subscribe({
      next: () => {
        this.savingId.set("");
        this.load();
      },
      error: (error) => {
        this.savingId.set("");
        this.error.set(apiErrorMessage(error, "Không xử lý được yêu cầu trả hàng."));
      },
    });
  }
}
