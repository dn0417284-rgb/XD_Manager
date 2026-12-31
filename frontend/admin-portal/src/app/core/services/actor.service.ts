import { Injectable, computed, inject } from '@angular/core';
import { AuthState } from '../../../../../shared/auth-state';

export type ActorRole = 'ADMIN' | 'OWNER' | 'WAREHOUSE';

export interface Actor {
  readonly id: string;
  readonly role: ActorRole;
}










@Injectable({ providedIn: 'root' })
export class ActorService {
  private readonly auth = inject(AuthState);
  readonly role = computed<ActorRole>(() => this.auth.user()?.roles.find((role): role is ActorRole => ['ADMIN', 'OWNER', 'WAREHOUSE'].includes(role)) ?? 'WAREHOUSE');
  readonly current = computed<Actor>(() => ({ id: this.auth.user()?.id ?? '', role: this.role() }));


  readonly adminBlockedMessage =
    'Vai trò ADMIN chỉ quản trị kỹ thuật, không có quyền truy cập nghiệp vụ Kho và Nhà cung cấp';


  readonly isAdmin = computed(() => this.auth.hasRole('ADMIN') && !this.auth.hasRole('OWNER', 'WAREHOUSE'));

  readonly canOperate = computed(() => this.auth.hasRole('OWNER', 'WAREHOUSE'));

  readonly canManageSuppliers = computed(() => this.auth.hasRole('OWNER'));

  readonly canApproveCounts = computed(() => this.auth.hasRole('OWNER'));
}
