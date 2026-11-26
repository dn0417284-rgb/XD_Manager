import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthFormComponent } from './auth-form.component';

@Component({
  standalone: true,
  imports: [RouterLink, AuthFormComponent],
  template: `
    <section class="store-auth-page" [class.store-auth-register]="mode === 'register'">
      <div class="store-auth-inner">
        <aside class="store-auth-story">
          <a class="auth-story-brand" routerLink="/" aria-label="XD Manager, trang chủ"><span class="auth-brand-mark">XD.</span><span>XD MANAGER<small>VẬT LIỆU XÂY DỰNG</small></span></a>
          <div class="auth-story-content">
            <p class="auth-story-kicker">VẬT LIỆU CHO MỌI CÔNG TRÌNH</p>
            <h2>{{ mode === 'register' ? 'Bắt đầu công trình\ncùng XD Manager.' : 'Chọn đúng vật liệu.\nVững tâm thi công.' }}</h2>
            <p>{{ mode === 'register' ? 'Tạo tài khoản để lưu thông tin nhận hàng và tiếp tục trao đổi với cửa hàng bất cứ lúc nào.' : 'Đăng nhập để xem hồ sơ, địa chỉ nhận hàng và những cuộc trao đổi đang tiếp diễn.' }}</p>
          </div>
          <div class="auth-story-visual" aria-hidden="true">
            <div class="material-stack material-stack-back"></div><div class="material-stack material-stack-mid"></div><div class="material-stack material-stack-front"><span>XD</span></div>
            <div class="auth-visual-caption"><span></span> Đồng hành từ nền móng đến hoàn thiện</div>
          </div>
          <p class="auth-story-footer">Vật liệu tốt cho những công trình bền vững.</p>
        </aside>

        <section class="store-auth-form-panel" aria-label="Tài khoản khách hàng">
          <a class="auth-mobile-brand" routerLink="/" aria-label="XD Manager, trang chủ"><span class="auth-brand-mark">XD.</span><span>XD MANAGER<small>VẬT LIỆU XÂY DỰNG</small></span></a>
          <app-auth-form [mode]="mode" portal="storefront" />
          <a class="auth-return-store" routerLink="/">← Quay lại cửa hàng</a>
        </section>
      </div>
    </section>
  `,
})
export class AuthPageComponent {
  private readonly route = inject(ActivatedRoute);
  readonly mode = this.route.snapshot.data['mode'] as 'login' | 'register';
}
