import { Injectable, computed, signal } from '@angular/core';

export type ActorRole = 'ADMIN' | 'OWNER' | 'WAREHOUSE';

export interface Actor {
  readonly id: string;
  readonly role: ActorRole;
}

/** Danh tính giả lập theo vai trò cho giao diện quản trị (chưa có đăng nhập thật). */
const ACTORS: Record<ActorRole, Actor> = {
  ADMIN: { id: '11111111-1111-1111-1111-111111111111', role: 'ADMIN' },
  OWNER: { id: '22222222-2222-2222-2222-222222222222', role: 'OWNER' },
  WAREHOUSE: { id: '33333333-3333-3333-3333-333333333333', role: 'WAREHOUSE' },
};

/**
 * Quản lý vai trò đang chọn để gửi kèm header x-actor-id/x-actor-role và
 * điều khiển phân quyền trên giao diện (ẩn nút theo vai trò).
 *
 * Ma trận quyền (docs/02-chuc-nang-va-phan-quyen.md):
 * - ADMIN: chỉ quản trị kỹ thuật, KHÔNG có quyền nghiệp vụ Kho/Nhà cung cấp.
 * - OWNER: đầy đủ quyền (quản lý nhà cung cấp, duyệt/áp dụng kiểm kê).
 * - WAREHOUSE: xem & thao tác nhập hàng/tồn kho/lập kiểm kê, nhưng không quản lý
 *   nhà cung cấp và không duyệt điều chỉnh kiểm kê.
 */
@Injectable({ providedIn: 'root' })
export class ActorService {
  readonly roles: readonly ActorRole[] = ['ADMIN', 'OWNER', 'WAREHOUSE'];
  /** Mặc định khi mở trang là OWNER. */
  private readonly roleSignal = signal<ActorRole>('OWNER');

  readonly role = this.roleSignal.asReadonly();
  readonly current = computed<Actor>(() => ACTORS[this.roleSignal()]);

  /** Thông báo hiển thị khi ADMIN mở màn hình nghiệp vụ Kho/Nhà cung cấp. */
  readonly adminBlockedMessage =
    'Vai trò ADMIN chỉ quản trị kỹ thuật, không có quyền truy cập nghiệp vụ Kho và Nhà cung cấp';

  /** ADMIN bị chặn toàn bộ nghiệp vụ Kho/Nhà cung cấp. */
  readonly isAdmin = computed(() => this.roleSignal() === 'ADMIN');
  /** Cho phép thao tác nghiệp vụ kho/nhập hàng/kiểm kê: OWNER và WAREHOUSE. */
  readonly canOperate = computed(() => this.roleSignal() !== 'ADMIN');
  /** Quản lý nhà cung cấp chỉ OWNER (WAREHOUSE chỉ xem để nhập hàng). */
  readonly canManageSuppliers = computed(() => this.roleSignal() === 'OWNER');
  /** Duyệt/áp dụng điều chỉnh kiểm kê chỉ OWNER. */
  readonly canApproveCounts = computed(() => this.roleSignal() === 'OWNER');

  setRole(role: ActorRole): void {
    this.roleSignal.set(role);
  }
}
