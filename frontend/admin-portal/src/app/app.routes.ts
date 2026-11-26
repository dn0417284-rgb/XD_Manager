import { Routes } from '@angular/router';
import { adminPortalGuard, authGuard, roleGuard } from '../../../shared/auth-state';

export interface Page {
  path: string;
  title: string;
  endpoint: string;
  icon: 'catalog' | 'inventory' | 'orders' | 'shipping' | 'supply' | 'roles' | 'reports';
  columns: { field: string; label: string; currency?: boolean }[];
}

export const pages: Page[] = [
  { path: 'catalog', title: 'Danh mục', endpoint: 'products', icon: 'catalog', columns: [
    { field: 'id', label: 'Mã' }, { field: 'name', label: 'Tên sản phẩm' },
    { field: 'unit', label: 'Đơn vị' }, { field: 'price', label: 'Giá', currency: true },
  ] },
  { path: 'inventory', title: 'Tồn kho', endpoint: 'stock', icon: 'inventory', columns: [
    { field: 'productId', label: 'Mã sản phẩm' }, { field: 'available', label: 'Có sẵn' },
  ] },
  { path: 'orders', title: 'Đơn hàng', endpoint: 'orders', icon: 'orders', columns: [
    { field: 'id', label: 'Mã đơn' }, { field: 'total', label: 'Tổng tiền', currency: true },
  ] },
  { path: 'shipping', title: 'Vận chuyển', endpoint: 'carriers', icon: 'shipping', columns: [
    { field: 'id', label: 'Mã' }, { field: 'name', label: 'Đơn vị vận chuyển' },
  ] },
  { path: 'purchasing', title: 'Nhà cung cấp', endpoint: 'suppliers', icon: 'supply', columns: [
    { field: 'id', label: 'Mã' }, { field: 'name', label: 'Nhà cung cấp' },
  ] },
  { path: 'roles', title: 'Vai trò', endpoint: 'roles', icon: 'roles', columns: [
    { field: 'id', label: 'Mã' }, { field: 'name', label: 'Vai trò mẫu' },
  ] },
  { path: 'reports', title: 'Báo cáo', endpoint: 'sales-reports', icon: 'reports', columns: [
    { field: 'orderCount', label: 'Số đơn' }, { field: 'orderTotal', label: 'Tổng giá trị đơn', currency: true },
  ] },
];

export const routes: Routes = [
  { path: 'login', title: 'Đăng nhập quản trị · XD Manager', loadComponent: () => import('./features/auth/admin-login.component').then(m => m.AdminLoginComponent) },
  { path: 'change-password', title: 'Đổi mật khẩu · XD Manager', canActivate: [authGuard, adminPortalGuard], data: { appMode: 'admin' }, loadComponent: () => import('../../../shared/change-password.component').then(m => m.ChangePasswordComponent) },
  { path: 'dashboard', title: 'Tổng quan · XD Manager', canActivate: [authGuard, adminPortalGuard, roleGuard], data: { roles: ['ADMIN', 'OWNER', 'WAREHOUSE'] }, loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent) },
  { path: 'accounts', title: 'Quản lý tài khoản · XD Manager', canActivate: [authGuard, adminPortalGuard, roleGuard], data: { roles: ['ADMIN', 'OWNER'] }, loadComponent: () => import('./features/accounts/accounts.component').then(m => m.AccountsComponent) },
  { path: 'chat', title: 'Hộp thư khách hàng · XD Manager', canActivate: [authGuard, adminPortalGuard, roleGuard], data: { roles: ['OWNER'], ownerMode: true }, loadComponent: () => import('../../../shared/chat.component').then(m => m.ChatComponent) },
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  ...pages.map(page => ({
    path: page.path,
    title: page.title + ' · XD Manager',
    data: { page },
    canActivate: [authGuard, adminPortalGuard],
    loadComponent: () => import('./shared/resource.component').then(m => m.ResourceComponent),
  })),
  { path: '**', redirectTo: 'catalog' },
];
