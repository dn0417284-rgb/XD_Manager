import { DatePipe } from "@angular/common";
import { Component, inject, OnDestroy, signal } from "@angular/core";
import { ActorService } from "../../../core/services/actor.service";
import {
  apiErrorMessage,
  type PageMeta,
} from "../../../core/services/api.service";
import {
  InventoryApiService,
  COUNT_STATUSES,
  type CountLineInput,
  type CountStatus,
  type StockCount,
} from "../inventory-api.service";

interface CountLineForm {
  productId: string;
  countedQty: string;
  reason: string;
}

interface DetailLine {
  productId: string;
  systemQty: string;
  countedQty: string;
  reason: string;
}

const EMPTY_LINE: CountLineForm = { productId: "", countedQty: "", reason: "" };

@Component({
  selector: "app-count-list",
  imports: [DatePipe],
  templateUrl: "./count-list.component.html",
  styleUrl: "./count-list.component.css",
})
export class CountListComponent implements OnDestroy {
  private readonly api = inject(InventoryApiService);
  private readonly actor = inject(ActorService);

  readonly statuses = COUNT_STATUSES;
  readonly isAdmin = this.actor.isAdmin;
  readonly canOperate = this.actor.canOperate;
  readonly notice = this.actor.adminBlockedMessage;
  readonly canApprove = this.actor.canApproveCounts;

  readonly rows = signal<StockCount[]>([]);
  readonly meta = signal<PageMeta | null>(null);
  readonly loading = signal(true);
  readonly error = signal("");
  readonly busy = signal(false);
  readonly q = signal("");
  readonly statusFilter = signal<"" | CountStatus>("");
  private readonly page = signal(1);
  private readonly pageSize = 20;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  readonly createOpen = signal(false);
  readonly createNote = signal("");
  readonly createLines = signal<CountLineForm[]>([{ ...EMPTY_LINE }]);
  readonly createError = signal("");

  readonly detailOpen = signal(false);
  readonly detail = signal<StockCount | null>(null);
  readonly detailLoading = signal(false);
  readonly detailNote = signal("");
  readonly detailLines = signal<DetailLine[]>([]);
  readonly detailError = signal("");
  readonly applyResult = signal<{
    operationId: string;
    lines: { productId: string; delta: string }[];
  } | null>(null);

  constructor() {
    this.load();
  }

  statusLabel(status: CountStatus): string {
    switch (status) {
      case "DRAFT":
        return "Nháp";
      case "COUNTED":
        return "Chờ duyệt";
      case "APPROVED":
        return "Đã duyệt";
      case "APPLYING":
        return "Đang áp dụng";
      case "APPLIED":
        return "Đã áp dụng";
      case "CANCELLED":
        return "Đã hủy";
    }
  }

  onSearchInput(event: Event): void {
    this.q.set(this.readValue(event));
    this.scheduleSearch();
  }

  onSearchNow(): void {
    this.scheduleSearch(true);
  }

  onStatusChange(event: Event): void {
    this.statusFilter.set(this.readValue(event) as "" | CountStatus);
    this.applyFilter();
  }

  applyFilter(): void {
    this.page.set(1);
    this.load();
  }

  private scheduleSearch(immediate = false): void {
    if (this.searchTimer !== undefined) {
      clearTimeout(this.searchTimer);
    }
    if (immediate) {
      this.searchTimer = undefined;
      this.applyFilter();
      return;
    }
    this.searchTimer = setTimeout(() => {
      this.searchTimer = undefined;
      this.applyFilter();
    }, 300);
  }

  ngOnDestroy(): void {
    if (this.searchTimer !== undefined) {
      clearTimeout(this.searchTimer);
    }
  }

  goToPage(page: number): void {
    if (page < 1) {
      return;
    }
    this.page.set(page);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set("");
    this.api
      .listCounts({
        page: this.page(),
        pageSize: this.pageSize,
        q: this.q().trim() || undefined,
        status: this.statusFilter() || undefined,
      })
      .subscribe({
        next: (result) => {
          this.rows.set(result.data);
          this.meta.set(result.meta);
          this.loading.set(false);
        },
        error: (error) => {
          this.error.set(
            apiErrorMessage(error, "Không tải được danh sách phiếu kiểm kê."),
          );
          this.rows.set([]);
          this.meta.set(null);
          this.loading.set(false);
        },
      });
  }

  openCreate(): void {
    this.createNote.set("");
    this.createLines.set([{ ...EMPTY_LINE }]);
    this.createError.set("");
    this.createOpen.set(true);
  }

  closeCreate(): void {
    if (this.busy()) {
      return;
    }
    this.createOpen.set(false);
  }

  onCreateNote(event: Event): void {
    this.createNote.set(this.readValue(event));
  }

  addCreateLine(): void {
    this.createLines.update((lines) => [...lines, { ...EMPTY_LINE }]);
  }

  removeCreateLine(index: number): void {
    this.createLines.update((lines) => lines.filter((_, i) => i !== index));
  }

  patchCreateLine(index: number, key: keyof CountLineForm, event: Event): void {
    const value = this.readValue(event);
    this.createLines.update((lines) =>
      lines.map((line, i) => (i === index ? { ...line, [key]: value } : line)),
    );
  }

  saveCreate(): void {
    if (this.busy()) {
      return;
    }
    const lines = this.toPayload(this.createLines());
    if (lines.length === 0) {
      this.createError.set("Vui lòng nhập ít nhất một dòng có mã sản phẩm.");
      return;
    }
    this.busy.set(true);
    this.createError.set("");
    this.api
      .createCount({ note: this.createNote().trim() || undefined, lines })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.createOpen.set(false);
          this.load();
        },
        error: (error) => {
          this.createError.set(
            apiErrorMessage(error, "Không tạo được phiếu kiểm kê."),
          );
          this.busy.set(false);
        },
      });
  }

  openDetail(count: StockCount): void {
    this.detailOpen.set(true);
    this.detailLoading.set(true);
    this.detailError.set("");
    this.applyResult.set(null);
    this.detail.set(count);
    this.api.getCount(count.id).subscribe({
      next: (full) => {
        this.detail.set(full);
        this.detailNote.set(full.note ?? "");
        this.detailLines.set(
          (full.items ?? []).map((item) => ({
            productId: item.productId,
            systemQty: item.systemQty,
            countedQty: item.countedQty ?? "",
            reason: item.reason ?? "",
          })),
        );
        this.detailLoading.set(false);
      },
      error: (error) => {
        this.detailError.set(
          apiErrorMessage(error, "Không tải được chi tiết phiếu kiểm kê."),
        );
        this.detailLoading.set(false);
      },
    });
  }

  closeDetail(): void {
    if (this.busy()) {
      return;
    }
    this.detailOpen.set(false);
    this.detail.set(null);
    this.detailLines.set([]);
    this.applyResult.set(null);
  }

  onDetailNote(event: Event): void {
    this.detailNote.set(this.readValue(event));
  }

  patchDetailLine(
    index: number,
    key: "countedQty" | "reason",
    event: Event,
  ): void {
    const value = this.readValue(event);
    this.detailLines.update((lines) =>
      lines.map((line, i) => (i === index ? { ...line, [key]: value } : line)),
    );
  }

  difference(line: DetailLine): string {
    if (line.countedQty.trim().length === 0) {
      return "";
    }
    return (Number(line.countedQty) - Number(line.systemQty)).toFixed(3);
  }

  isPositive(line: DetailLine): boolean {
    return Number(this.difference(line)) > 0;
  }

  isNegative(line: DetailLine): boolean {
    return Number(this.difference(line)) < 0;
  }

  saveDetail(): void {
    const current = this.detail();
    if (!current || this.busy()) {
      return;
    }
    const lines = this.toPayload(this.detailLines());
    if (lines.length === 0) {
      this.detailError.set("Phiếu kiểm kê phải có ít nhất một dòng.");
      return;
    }
    this.busy.set(true);
    this.detailError.set("");
    this.api
      .updateCount(current.id, {
        note: this.detailNote().trim(),
        lines,
        expectedVersion: current.version,
      })
      .subscribe({
        next: (updated) => {
          this.detail.set(updated);
          this.detailNote.set(updated.note ?? "");
          this.detailLines.set(
            (updated.items ?? []).map((item) => ({
              productId: item.productId,
              systemQty: item.systemQty,
              countedQty: item.countedQty ?? "",
              reason: item.reason ?? "",
            })),
          );
          this.busy.set(false);
          this.load();
        },
        error: (error) => {
          this.detailError.set(
            apiErrorMessage(error, "Không lưu được số đếm."),
          );
          this.busy.set(false);
        },
      });
  }

  submitDetail(): void {
    const current = this.detail();
    if (!current || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.detailError.set("");
    this.api
      .submitCount(current.id, { expectedVersion: current.version })
      .subscribe({
        next: (updated) => {
          this.detail.set(updated);
          this.busy.set(false);
          this.load();
        },
        error: (error) => {
          this.detailError.set(
            apiErrorMessage(error, "Không gửi duyệt được phiếu kiểm kê."),
          );
          this.busy.set(false);
        },
      });
  }

  approveDetail(): void {
    const current = this.detail();
    if (current) {
      this.approve(current);
    }
  }

  applyDetail(): void {
    const current = this.detail();
    if (current) {
      this.apply(current);
    }
  }

  approve(count: StockCount): void {
    if (this.busy() || !this.canApprove()) {
      return;
    }
    const confirmed = window.confirm(
      `Duyệt phiếu kiểm kê "${count.code}"? Sau khi duyệt sẽ có thể áp dụng điều chỉnh tồn kho.`,
    );
    if (!confirmed) {
      return;
    }
    this.busy.set(true);
    this.error.set("");
    this.detailError.set("");
    this.api
      .approveCount(count.id, { expectedVersion: count.version })
      .subscribe({
        next: (updated) => {
          if (this.detailOpen() && this.detail()?.id === count.id) {
            this.detail.set(updated);
          }
          this.busy.set(false);
          this.load();
        },
        error: (error) => {
          const message = apiErrorMessage(
            error,
            "Không duyệt được phiếu kiểm kê.",
          );
          if (this.detailOpen()) {
            this.detailError.set(message);
          } else {
            this.error.set(message);
          }
          this.busy.set(false);
        },
      });
  }

  apply(count: StockCount): void {
    if (this.busy() || !this.canApprove()) {
      return;
    }
    const confirmed = window.confirm(
      `Áp dụng điều chỉnh cho phiếu "${count.code}"? Tồn kho sẽ được điều chỉnh theo chênh lệch đã kiểm đếm.`,
    );
    if (!confirmed) {
      return;
    }
    this.busy.set(true);
    this.error.set("");
    this.detailError.set("");
    this.api
      .applyCount(count.id, { expectedVersion: count.version })
      .subscribe({
        next: (result) => {
          this.applyResult.set({
            operationId: result.operationId,
            lines: result.lines,
          });
          if (this.detailOpen() && this.detail()?.id === count.id) {
            this.api.getCount(count.id).subscribe({
              next: (full) => this.detail.set(full),
              error: () => this.detail.set(null),
            });
          }
          this.busy.set(false);
          this.load();
        },
        error: (error) => {
          const message = apiErrorMessage(
            error,
            "Không áp dụng được điều chỉnh kiểm kê.",
          );
          if (this.detailOpen()) {
            this.detailError.set(message);
          } else {
            this.error.set(message);
          }
          this.busy.set(false);
        },
      });
  }

  cancel(count: StockCount): void {
    if (this.busy()) {
      return;
    }
    const confirmed = window.confirm(
      `Hủy phiếu kiểm kê "${count.code}"? Các sản phẩm đang khóa mềm sẽ được mở lại.`,
    );
    if (!confirmed) {
      return;
    }
    const inDetail = this.detailOpen() && this.detail()?.id === count.id;
    this.busy.set(true);
    this.error.set("");
    this.detailError.set("");
    this.api
      .cancelCount(count.id, { expectedVersion: count.version })
      .subscribe({
        next: () => {
          this.busy.set(false);
          if (inDetail) {
            this.closeDetail();
          }
          this.load();
        },
        error: (error) => {
          const message = apiErrorMessage(
            error,
            "Không hủy được phiếu kiểm kê.",
          );
          if (inDetail) {
            this.detailError.set(message);
          } else {
            this.error.set(message);
          }
          this.busy.set(false);
        },
      });
  }

  private toPayload(
    lines: { productId: string; countedQty: string; reason: string }[],
  ): CountLineInput[] {
    return lines
      .filter((line) => line.productId.trim().length > 0)
      .map((line) => ({
        productId: line.productId.trim(),
        ...(line.countedQty.trim()
          ? { countedQty: line.countedQty.trim() }
          : {}),
        ...(line.reason.trim() ? { reason: line.reason.trim() } : {}),
      }));
  }

  private readValue(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }
}
