import { DatePipe } from '@angular/common';
import { Component, inject, OnDestroy, signal } from '@angular/core';
import { ActorService } from '../../../core/services/actor.service';
import { apiErrorMessage, type PageMeta } from '../../../core/services/api.service';
import {
  InventoryApiService,
  COUNT_STATUSES,
  type CountLineInput,
  type CountStatus,
  type StockCount,
} from '../inventory-api.service';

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

const EMPTY_LINE: CountLineForm = { productId: '', countedQty: '', reason: '' };

/**
 * Quản lý Kiểm kê kho: mở phiếu, nhập số đếm thực tế, gửi duyệt và OWNER duyệt/áp dụng điều chỉnh.
 * Nút Duyệt & Áp dụng chỉ hiển thị với vai trò OWNER; phiếu luôn hiển thị chênh lệch rõ ràng.
 */
@Component({
  selector: 'app-count-list',
  imports: [DatePipe],
  template: `
    <div class="page-head">
      <div>
        <h1>Kiểm kê kho</h1>
        <p class="subtitle">Mở phiếu kiểm kê, nhập số đếm thực tế, gửi duyệt và áp dụng điều chỉnh tồn kho.</p>
      </div>
    </div>

    @if (isAdmin()) {
      <p class="notice" role="alert">{{ notice }}</p>
    }

    <div class="filters">
      <input
        type="text"
        placeholder="Tìm theo mã phiếu, ghi chú..."
        [value]="q()"
        (input)="onSearchInput($event)"
        (keydown.enter)="onSearchNow()"
        aria-label="Tìm theo mã phiếu hoặc ghi chú"
      />
      <select [value]="statusFilter()" (change)="onStatusChange($event)" aria-label="Lọc theo trạng thái">
        <option value="">Tất cả trạng thái</option>
        @for (status of statuses; track status) {
          <option [value]="status">{{ statusLabel(status) }}</option>
        }
      </select>
      @if (canOperate()) {
        <button type="button" class="push-right" (click)="openCreate()" [disabled]="loading()">
          <span aria-hidden="true">＋</span> Tạo phiếu kiểm kê
        </button>
      }
    </div>

    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }

    @if (loading()) {
      <p class="muted">Đang tải phiếu kiểm kê…</p>
    } @else {
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Mã phiếu</th>
              <th scope="col">Trạng thái</th>
              <th scope="col" class="num">Số dòng</th>
              <th scope="col">Ngày tạo</th>
              <th scope="col">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            @for (count of rows(); track count.id) {
              <tr>
                <td><span class="code">{{ count.code }}</span></td>
                <td>
                  <span
                    class="badge"
                    [class.badge-warn]="count.status === 'DRAFT' || count.status === 'APPLYING'"
                    [class.badge-info]="count.status === 'COUNTED'"
                    [class.badge-ok]="count.status === 'APPROVED' || count.status === 'APPLIED'"
                    [class.badge-danger]="count.status === 'CANCELLED'"
                  >
                    {{ statusLabel(count.status) }}
                  </span>
                </td>
                <td class="num">{{ count.items.length }}</td>
                <td>{{ count.createdAt | date: 'dd/MM/yyyy HH:mm' }}</td>
                <td>
                  <div class="btn-group">
                    <button type="button" class="secondary btn-sm" (click)="openDetail(count)" [disabled]="busy()">Chi tiết</button>
                    @if (count.status === 'COUNTED' && canApprove()) {
                      <button type="button" class="btn-sm" (click)="approve(count)" [disabled]="busy()">Duyệt</button>
                    }
                    @if (count.status === 'APPROVED' && canApprove()) {
                      <button type="button" class="btn-sm" (click)="apply(count)" [disabled]="busy()">Duyệt & Áp dụng</button>
                    }
                    @if (count.status === 'DRAFT' || count.status === 'COUNTED') {
                      <button type="button" class="danger btn-sm" (click)="cancel(count)" [disabled]="busy()">Hủy phiếu</button>
                    }
                  </div>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="5" class="empty">Chưa có phiếu kiểm kê phù hợp.</td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      @if (meta(); as pageMeta) {
        <div class="pagination">
          <button
            type="button"
            class="secondary btn-sm"
            (click)="goToPage(pageMeta.page - 1)"
            [disabled]="pageMeta.page <= 1 || loading()"
          >
            ‹ Trang trước
          </button>
          <span>Trang {{ pageMeta.page }} · {{ pageMeta.total }} bản ghi</span>
          <button
            type="button"
            class="secondary btn-sm"
            (click)="goToPage(pageMeta.page + 1)"
            [disabled]="pageMeta.page * pageMeta.pageSize >= pageMeta.total || loading()"
          >
            Trang sau ›
          </button>
        </div>
      }
    }

    @if (createOpen()) {
      <div class="modal-backdrop">
        <div class="modal wide" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h2>Tạo phiếu kiểm kê</h2>
            <button type="button" class="modal-close" (click)="closeCreate()" [disabled]="busy()" aria-label="Đóng">✕</button>
          </div>
          <p class="muted">Nhập mã sản phẩm và số đếm thực tế; tồn hệ thống sẽ được chốt tại thời điểm mở phiếu.</p>
          @if (createError()) {
            <p class="error" role="alert">{{ createError() }}</p>
          }
          <label class="field">
            Ghi chú
            <input [value]="createNote()" (input)="onCreateNote($event)" />
          </label>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Mã sản phẩm (UUID)</th>
                  <th scope="col" class="num">Số đếm thực tế</th>
                  <th scope="col">Lý do (tùy chọn)</th>
                  <th scope="col"></th>
                </tr>
              </thead>
              <tbody>
                @for (line of createLines(); track $index) {
                  <tr>
                    <td><input [value]="line.productId" (input)="patchCreateLine($index, 'productId', $event)" /></td>
                    <td class="num"><input type="number" min="0" step="0.001" [value]="line.countedQty" (input)="patchCreateLine($index, 'countedQty', $event)" /></td>
                    <td><input [value]="line.reason" (input)="patchCreateLine($index, 'reason', $event)" /></td>
                    <td><div class="btn-group"><button type="button" class="danger btn-sm" (click)="removeCreateLine($index)">✕</button></div></td>
                  </tr>
                } @empty {
                  <tr><td colspan="4" class="empty">Chưa có dòng kiểm kê.</td></tr>
                }
              </tbody>
            </table>
          </div>
          <button type="button" class="secondary btn-sm" (click)="addCreateLine()" [disabled]="busy()">
            ＋ Thêm dòng
          </button>
          <div class="actions">
            <button type="button" (click)="saveCreate()" [disabled]="busy()">
              {{ busy() ? 'Đang lưu…' : 'Lưu phiếu kiểm kê' }}
            </button>
            <button type="button" class="secondary" (click)="closeCreate()" [disabled]="busy()">Hủy</button>
          </div>
        </div>
      </div>
    }

    @if (detailOpen()) {
      <div class="modal-backdrop">
        <div class="modal wide" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h2>Phiếu kiểm kê {{ detail()?.code }}</h2>
            <button type="button" class="modal-close" (click)="closeDetail()" [disabled]="busy()" aria-label="Đóng">✕</button>
          </div>
          @if (detailError()) {
            <p class="error" role="alert">{{ detailError() }}</p>
          }
          @if (applyResult(); as result) {
            <p class="success" role="status">
              Đã áp dụng điều chỉnh (operation {{ result.operationId }}), {{ result.lines.length }} dòng.
            </p>
          }
          @if (detailLoading()) {
            <p>Đang tải chi tiết phiếu…</p>
          } @else if (detail(); as current) {
            <p class="muted">
              Trạng thái: <strong>{{ statusLabel(current.status) }}</strong> · Chênh lệch = Số đếm − Tồn hệ thống.
            </p>
            <label class="field">
              Ghi chú
              <input [value]="detailNote()" [disabled]="current.status !== 'DRAFT'" (input)="onDetailNote($event)" />
            </label>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Mã sản phẩm</th>
                    <th scope="col" class="num">Tồn hệ thống</th>
                    <th scope="col" class="num">Số đếm thực tế</th>
                    <th scope="col" class="num">Chênh lệch</th>
                    <th scope="col">Lý do</th>
                  </tr>
                </thead>
                <tbody>
                  @for (line of detailLines(); track line.productId) {
                    <tr>
                      <td><span class="code">{{ line.productId }}</span></td>
                      <td class="num">{{ line.systemQty }}</td>
                      <td class="num">
                        @if (current.status === 'DRAFT') {
                          <input type="number" min="0" step="0.001" [value]="line.countedQty" (input)="patchDetailLine($index, 'countedQty', $event)" />
                        } @else {
                          {{ line.countedQty || '—' }}
                        }
                      </td>
                      <td class="num" [class.diff-pos]="isPositive(line)" [class.diff-neg]="isNegative(line)">
                        {{ difference(line) || '—' }}
                      </td>
                      <td>
                        @if (current.status === 'DRAFT') {
                          <input [value]="line.reason" (input)="patchDetailLine($index, 'reason', $event)" />
                        } @else {
                          {{ line.reason || '—' }}
                        }
                      </td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="empty">Phiếu không có dòng nào.</td></tr>
                  }
                </tbody>
              </table>
            </div>

            <div class="actions">
              @if (current.status === 'DRAFT') {
                <button type="button" (click)="saveDetail()" [disabled]="busy()">
                  {{ busy() ? 'Đang lưu…' : 'Lưu số đếm' }}
                </button>
                <button type="button" (click)="submitDetail()" [disabled]="busy()">Gửi duyệt</button>
              }
              @if (current.status === 'COUNTED' && canApprove()) {
                <button type="button" (click)="approveDetail()" [disabled]="busy()">Duyệt</button>
              }
              @if (current.status === 'APPROVED' && canApprove()) {
                <button type="button" (click)="applyDetail()" [disabled]="busy()">Duyệt & Áp dụng</button>
              }
              <button type="button" class="secondary" (click)="closeDetail()" [disabled]="busy()">Đóng</button>
            </div>
          }
        </div>
      </div>
    }
  `,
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
  readonly error = signal('');
  readonly busy = signal(false);
  readonly q = signal('');
  readonly statusFilter = signal<'' | CountStatus>('');
  private readonly page = signal(1);
  private readonly pageSize = 20;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  readonly createOpen = signal(false);
  readonly createNote = signal('');
  readonly createLines = signal<CountLineForm[]>([{ ...EMPTY_LINE }]);
  readonly createError = signal('');

  readonly detailOpen = signal(false);
  readonly detail = signal<StockCount | null>(null);
  readonly detailLoading = signal(false);
  readonly detailNote = signal('');
  readonly detailLines = signal<DetailLine[]>([]);
  readonly detailError = signal('');
  readonly applyResult = signal<{ operationId: string; lines: { productId: string; delta: string }[] } | null>(null);

  constructor() {
    this.load();
  }

  statusLabel(status: CountStatus): string {
    switch (status) {
      case 'DRAFT':
        return 'Nháp';
      case 'COUNTED':
        return 'Chờ duyệt';
      case 'APPROVED':
        return 'Đã duyệt';
      case 'APPLYING':
        return 'Đang áp dụng';
      case 'APPLIED':
        return 'Đã áp dụng';
      case 'CANCELLED':
        return 'Đã hủy';
    }
  }

  onSearchInput(event: Event): void {
    this.q.set(this.readValue(event));
    this.scheduleSearch();
  }

  /** Nhấn Enter trong ô tìm kiếm: tìm ngay, không chờ debounce. */
  onSearchNow(): void {
    this.scheduleSearch(true);
  }

  onStatusChange(event: Event): void {
    this.statusFilter.set(this.readValue(event) as '' | CountStatus);
    this.applyFilter();
  }

  /** Đặt lại về trang 1 rồi tải lại danh sách theo bộ lọc hiện tại. */
  applyFilter(): void {
    this.page.set(1);
    this.load();
  }

  /** Tìm kiếm tự động: debounce 300ms để không gọi API liên tục khi đang gõ. */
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
    this.error.set('');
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
          this.error.set(apiErrorMessage(error, 'Không tải được danh sách phiếu kiểm kê.'));
          this.rows.set([]);
          this.meta.set(null);
          this.loading.set(false);
        },
      });
  }

  // --- Tạo phiếu kiểm kê -----------------------------------------------------

  openCreate(): void {
    this.createNote.set('');
    this.createLines.set([{ ...EMPTY_LINE }]);
    this.createError.set('');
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
    this.createLines.update((lines) => lines.map((line, i) => (i === index ? { ...line, [key]: value } : line)));
  }

  saveCreate(): void {
    if (this.busy()) {
      return;
    }
    const lines = this.toPayload(this.createLines());
    if (lines.length === 0) {
      this.createError.set('Vui lòng nhập ít nhất một dòng có mã sản phẩm.');
      return;
    }
    this.busy.set(true);
    this.createError.set('');
    this.api
      .createCount({ note: this.createNote().trim() || undefined, lines })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.createOpen.set(false);
          this.load();
        },
        error: (error) => {
          this.createError.set(apiErrorMessage(error, 'Không tạo được phiếu kiểm kê.'));
          this.busy.set(false);
        },
      });
  }

  // --- Chi tiết phiếu --------------------------------------------------------

  openDetail(count: StockCount): void {
    this.detailOpen.set(true);
    this.detailLoading.set(true);
    this.detailError.set('');
    this.applyResult.set(null);
    this.detail.set(count);
    this.api.getCount(count.id).subscribe({
      next: (full) => {
        this.detail.set(full);
        this.detailNote.set(full.note ?? '');
        this.detailLines.set(
          (full.items ?? []).map((item) => ({
            productId: item.productId,
            systemQty: item.systemQty,
            countedQty: item.countedQty ?? '',
            reason: item.reason ?? '',
          })),
        );
        this.detailLoading.set(false);
      },
      error: (error) => {
        this.detailError.set(apiErrorMessage(error, 'Không tải được chi tiết phiếu kiểm kê.'));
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

  patchDetailLine(index: number, key: 'countedQty' | 'reason', event: Event): void {
    const value = this.readValue(event);
    this.detailLines.update((lines) => lines.map((line, i) => (i === index ? { ...line, [key]: value } : line)));
  }

  /** Chênh lệch hiển thị = số đếm − tồn hệ thống (chuỗi 3 chữ số thập phân). */
  difference(line: DetailLine): string {
    if (line.countedQty.trim().length === 0) {
      return '';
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
      this.detailError.set('Phiếu kiểm kê phải có ít nhất một dòng.');
      return;
    }
    this.busy.set(true);
    this.detailError.set('');
    this.api
      .updateCount(current.id, { note: this.detailNote().trim(), lines, expectedVersion: current.version })
      .subscribe({
        next: (updated) => {
          this.detail.set(updated);
          this.detailNote.set(updated.note ?? '');
          this.detailLines.set(
            (updated.items ?? []).map((item) => ({
              productId: item.productId,
              systemQty: item.systemQty,
              countedQty: item.countedQty ?? '',
              reason: item.reason ?? '',
            })),
          );
          this.busy.set(false);
          this.load();
        },
        error: (error) => {
          this.detailError.set(apiErrorMessage(error, 'Không lưu được số đếm.'));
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
    this.detailError.set('');
    this.api.submitCount(current.id, { expectedVersion: current.version }).subscribe({
      next: (updated) => {
        this.detail.set(updated);
        this.busy.set(false);
        this.load();
      },
      error: (error) => {
        this.detailError.set(apiErrorMessage(error, 'Không gửi duyệt được phiếu kiểm kê.'));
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

  // --- Hành động Duyệt / Áp dụng / Hủy ---------------------------------------

  approve(count: StockCount): void {
    if (this.busy() || !this.canApprove()) {
      return;
    }
    const confirmed = window.confirm(`Duyệt phiếu kiểm kê "${count.code}"? Sau khi duyệt sẽ có thể áp dụng điều chỉnh tồn kho.`);
    if (!confirmed) {
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.detailError.set('');
    this.api.approveCount(count.id, { expectedVersion: count.version }).subscribe({
      next: (updated) => {
        if (this.detailOpen() && this.detail()?.id === count.id) {
          this.detail.set(updated);
        }
        this.busy.set(false);
        this.load();
      },
      error: (error) => {
        const message = apiErrorMessage(error, 'Không duyệt được phiếu kiểm kê.');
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
    this.error.set('');
    this.detailError.set('');
    this.api.applyCount(count.id, { expectedVersion: count.version }).subscribe({
      next: (result) => {
        this.applyResult.set({ operationId: result.operationId, lines: result.lines });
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
        const message = apiErrorMessage(error, 'Không áp dụng được điều chỉnh kiểm kê.');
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
    const confirmed = window.confirm(`Hủy phiếu kiểm kê "${count.code}"? Các sản phẩm đang khóa mềm sẽ được mở lại.`);
    if (!confirmed) {
      return;
    }
    const inDetail = this.detailOpen() && this.detail()?.id === count.id;
    this.busy.set(true);
    this.error.set('');
    this.detailError.set('');
    this.api.cancelCount(count.id, { expectedVersion: count.version }).subscribe({
      next: () => {
        this.busy.set(false);
        if (inDetail) {
          this.closeDetail();
        }
        this.load();
      },
      error: (error) => {
        const message = apiErrorMessage(error, 'Không hủy được phiếu kiểm kê.');
        if (inDetail) {
          this.detailError.set(message);
        } else {
          this.error.set(message);
        }
        this.busy.set(false);
      },
    });
  }

  private toPayload(lines: { productId: string; countedQty: string; reason: string }[]): CountLineInput[] {
    return lines
      .filter((line) => line.productId.trim().length > 0)
      .map((line) => ({
        productId: line.productId.trim(),
        ...(line.countedQty.trim() ? { countedQty: line.countedQty.trim() } : {}),
        ...(line.reason.trim() ? { reason: line.reason.trim() } : {}),
      }));
  }

  private readValue(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }
}
