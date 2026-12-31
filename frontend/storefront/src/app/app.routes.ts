import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthState, authGuard, roleGuard } from '../../../shared/auth-state';

const tracking = () => import('./features/order-tracking/tracking.component').then(m => m.TrackingComponent);

export const routes: Routes = [
  { path: '', title: 'Trang chủ · XD Manager', loadComponent: () => import('./features/catalog/catalog.component').then(m => m.CatalogComponent) },
  { path: 'product/:id', title: 'Chi tiết sản phẩm · XD Manager', loadComponent: () => import('./features/product-detail/product-detail.component').then(m => m.ProductDetailComponent) },
  { path: 'cart', title: 'Giỏ hàng · XD Manager', loadComponent: () => import('./features/cart/cart.component').then(m => m.CartComponent) },
  { path: 'checkout', title: 'Xác nhận đơn · XD Manager', canActivate: [authGuard, roleGuard], data: { roles: ['CUSTOMER'] }, loadComponent: () => import('./features/checkout/checkout.component').then(m => m.CheckoutComponent) },
  { path: 'momo-sandbox-gateway', title: 'Ví MoMo Sandbox · XD Manager', canActivate: [authGuard, roleGuard], data: { roles: ['CUSTOMER'] }, loadComponent: () => import('./features/momo-sandbox-gateway/gateway.component').then(m => m.GatewayComponent) },
  { path: 'payment-result', title: 'Kết quả thanh toán · XD Manager', canActivate: [authGuard, roleGuard], data: { roles: ['CUSTOMER'] }, loadComponent: () => import('./features/payment-result/payment-result.component').then(m => m.PaymentResultComponent) },
  { path: 'my-orders', title: 'Đơn hàng của tôi · XD Manager', canActivate: [authGuard, roleGuard], data: { roles: ['CUSTOMER'] }, loadComponent: () => import('./features/my-orders/my-orders.component').then(m => m.MyOrdersComponent) },
  { path: 'tracking/:id', title: 'Tra cứu đơn · XD Manager', canActivate: [authGuard, roleGuard], data: { roles: ['CUSTOMER'] }, loadComponent: tracking },
  { path: 'tracking', title: 'Tra cứu đơn · XD Manager', canActivate: [authGuard, roleGuard], data: { roles: ['CUSTOMER'] }, loadComponent: tracking },
  { path: 'login', title: 'Đăng nhập · XD Manager', data: { mode: 'login' }, loadComponent: () => import('../../../shared/auth-page.component').then(m => m.AuthPageComponent) },
  { path: 'register', title: 'Tạo tài khoản · XD Manager', data: { mode: 'register' }, loadComponent: () => import('../../../shared/auth-page.component').then(m => m.AuthPageComponent) },
  { path: 'change-password', title: () => inject(AuthState).user()?.hasPassword === false ? 'Cài đặt mật khẩu · XD Manager' : 'Đổi mật khẩu · XD Manager', canActivate: [authGuard], loadComponent: () => import('../../../shared/change-password.component').then(m => m.ChangePasswordComponent) },
  { path: 'account', pathMatch: 'full', redirectTo: 'profile' },
  { path: 'profile', title: 'Hồ sơ của tôi · XD Manager', canActivate: [authGuard, roleGuard], data: { roles: ['CUSTOMER'] }, loadComponent: () => import('./features/profile/profile.component').then(m => m.ProfileComponent) },
  { path: 'addresses', title: 'Địa chỉ nhận hàng · XD Manager', canActivate: [authGuard, roleGuard], data: { roles: ['CUSTOMER'] }, loadComponent: () => import('./features/addresses/addresses.component').then(m => m.AddressesComponent) },
  { path: 'chat', title: 'Liên hệ cửa hàng · XD Manager', loadComponent: () => import('../../../shared/chat.component').then(m => m.ChatComponent) },
  { path: '**', redirectTo: '' },
];
