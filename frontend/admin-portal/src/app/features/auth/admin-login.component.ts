import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AuthFormComponent } from '../../../../../shared/auth-form.component';

@Component({
  standalone: true,
  imports: [AuthFormComponent],
  template: `
    <section class="admin-auth-page">
      <div class="admin-auth-frame">
        <div class="admin-auth-brand"><span class="auth-brand-mark">XD.</span><span>XD MANAGER<small>STORE OPERATIONS</small></span></div>
        <div class="admin-auth-grid">
          <aside class="admin-auth-context">
            <p class="admin-auth-kicker">KHÔNG GIAN LÀM VIỆC</p>
            <h2>Vận hành cửa hàng<br>trên một nền tảng.</h2>
            <p>Quản lý hoạt động hằng ngày và phối hợp cùng đội ngũ XD Manager.</p>
            <div class="admin-auth-context-line"><span></span><span></span><span></span></div>
            <small>TRUY CẬP DÀNH CHO NHÂN SỰ ĐƯỢC CẤP TÀI KHOẢN</small>
          </aside>
          <section class="admin-auth-card" aria-label="Đăng nhập quản trị">
            @if (accessDenied) { <p class="notice notice-error" role="alert">Tài khoản khách hàng chỉ có thể đăng nhập tại khu vực dành cho khách hàng.</p> }
            <app-auth-form mode="login" portal="admin" />
          </section>
        </div>
        <footer class="admin-auth-footer"><span>XD MANAGER</span><span>Hệ thống quản trị nội bộ</span></footer>
      </div>
    </section>
  `,
})
export class AdminLoginComponent {
  readonly accessDenied = inject(ActivatedRoute).snapshot.queryParamMap.has('accessDenied');
}
