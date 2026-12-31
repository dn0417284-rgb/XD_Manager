import { Routes } from '@angular/router';
import { adminPortalGuard, authGuard, roleGuard, type AppRole } from '../../../shared/auth-state';

export interface Page {
  path: string;
  title: string;
  endpoint: string;
  icon: 'catalog' | 'inventory' | 'orders' | 'shipping' | 'supply' | 'reports';
  roles: AppRole[];
  component?: 'catalog' | 'balances' | 'movements' | 'counts' | 'suppliers' | 'receipts' | 'sales-report' | 'orders' | 'shipping' | 'returns' | 'damaged-returns';
  columns: { field: string; label: string; currency?: boolean }[];
}

export const pages: Page[] = [
  { path: 'catalog', title: 'Danh mục', endpoint: 'products', component: 'catalog', icon: 'catalog', columns: [
    { field: 'id', label: 'Mã' }, { field: 'name', label: 'Tên sản phẩm' },
    { field: 'unit', label: 'Đơn vị' }, { field: 'price', label: 'Giá', currency: true },
  ], roles: ['ADMIN', 'OWNER', 'WAREHOUSE'] },
  { path: 'inventory', title: 'Tồn kho', endpoint: 'v1/inventory/balances', component: 'balances', icon: 'inventory', columns: [
    { field: 'productId', label: 'Mã sản phẩm' }, { field: 'available', label: 'Có sẵn' },
  ], roles: ['OWNER', 'WAREHOUSE'] },
  { path: 'movements', title: 'Biến động kho', endpoint: 'v1/inventory/movements', component: 'movements', icon: 'inventory', columns: [
    { field: 'productId', label: 'Mã sản phẩm' }, { field: 'type', label: 'Loại' }, { field: 'quantity', label: 'Số lượng' },
  ], roles: ['OWNER', 'WAREHOUSE'] },
  { path: 'counts', title: 'Kiểm kê kho', endpoint: 'v1/inventory/counts', component: 'counts', icon: 'inventory', columns: [
    { field: 'id', label: 'Mã phiếu' }, { field: 'status', label: 'Trạng thái' },
  ], roles: ['OWNER', 'WAREHOUSE'] },
  { path: 'orders', title: 'Đơn hàng', endpoint: 'orders', component: 'orders', icon: 'orders', columns: [
    { field: 'id', label: 'Mã đơn' }, { field: 'total', label: 'Tổng tiền', currency: true },
  ], roles: ['OWNER', 'WAREHOUSE'] },
  { path: 'returns', title: 'Yêu cầu trả hàng', endpoint: 'orders/returns', component: 'returns', icon: 'orders', columns: [
    { field: 'id', label: 'Mã đơn' }, { field: 'returnStatus', label: 'Trạng thái' },
  ], roles: ['OWNER', 'WAREHOUSE'] },
  { path: 'damaged-returns', title: 'Hàng hoàn hỏng/lỗi thời', endpoint: 'v1/inventory/damaged-returns', component: 'damaged-returns', icon: 'inventory', columns: [
    { field: 'orderId', label: 'Mã đơn' }, { field: 'productId', label: 'Mã sản phẩm' },
    { field: 'quantity', label: 'Số lượng' }, { field: 'condition', label: 'Tình trạng' },
  ], roles: ['OWNER', 'WAREHOUSE'] },
  { path: 'shipping', title: 'Vận chuyển', endpoint: 'shipments', component: 'shipping', icon: 'shipping', columns: [
    { field: 'id', label: 'Mã' }, { field: 'name', label: 'Đơn vị vận chuyển' },
  ], roles: ['OWNER', 'WAREHOUSE'] },
  { path: 'purchasing', title: 'Nhà cung cấp', endpoint: 'v1/suppliers', component: 'suppliers', icon: 'supply', columns: [
    { field: 'id', label: 'Mã' }, { field: 'name', label: 'Nhà cung cấp' },
  ], roles: ['OWNER', 'WAREHOUSE'] },
  { path: 'receipts', title: 'Phiếu nhập hàng', endpoint: 'v1/receipts', component: 'receipts', icon: 'supply', columns: [
    { field: 'id', label: 'Mã phiếu' }, { field: 'status', label: 'Trạng thái' },
  ], roles: ['OWNER', 'WAREHOUSE'] },
  { path: 'reports', title: 'Báo cáo', endpoint: 'sales-reports', component: 'sales-report', icon: 'reports', columns: [
    { field: 'orderCount', label: 'Số đơn' }, { field: 'orderTotal', label: 'Tổng giá trị đơn', currency: true },
  ], roles: ['ADMIN', 'OWNER'] },
];

export const routes: Routes = [
  { path: 'login', title: 'Đăng nhập quản trị · XD Manager', loadComponent: () => import('./features/auth/admin-login.component').then(m => m.AdminLoginComponent) },
  { path: 'profile', title: 'Thông tin cá nhân · XD Manager', canActivate: [authGuard, adminPortalGuard], loadComponent: () => import('./features/profile/profile.component').then(m => m.ProfileComponent) },
  { path: 'settings', title: 'Cài đặt · XD Manager', canActivate: [authGuard, adminPortalGuard, roleGuard], data: { roles: ['ADMIN'] }, loadComponent: () => import('./features/settings/settings.component').then(m => m.SettingsComponent) },
  { path: 'change-password', title: 'Đổi mật khẩu · XD Manager', canActivate: [authGuard, adminPortalGuard], data: { appMode: 'admin' }, loadComponent: () => import('../../../shared/change-password.component').then(m => m.ChangePasswordComponent) },
  { path: 'dashboard', title: 'Tổng quan · XD Manager', canActivate: [authGuard, adminPortalGuard, roleGuard], data: { roles: ['ADMIN', 'OWNER', 'WAREHOUSE'] }, loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent) },
  { path: 'accounts', title: 'Quản lý tài khoản · XD Manager', canActivate: [authGuard, adminPortalGuard, roleGuard], data: { roles: ['ADMIN', 'OWNER'] }, loadComponent: () => import('./features/accounts/accounts.component').then(m => m.AccountsComponent) },
  { path: 'chat', title: 'Hộp thư khách hàng · XD Manager', canActivate: [authGuard, adminPortalGuard, roleGuard], data: { roles: ['OWNER'], ownerMode: true }, loadComponent: () => import('../../../shared/chat.component').then(m => m.ChatComponent) },
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  ...pages.map(page => ({
    path: page.path,
    title: page.title + ' · XD Manager',
    data: { page, roles: page.roles },
    canActivate: [authGuard, adminPortalGuard, roleGuard],
    loadComponent: () => page.component === 'catalog'
      ? import('./features/catalog/catalog-management.component').then(m => m.CatalogManagementComponent)
      : page.component === 'shipping'
        ? import('./features/shipping/shipping-management.component').then(m => m.ShippingManagementComponent)
      : page.component === 'balances'
      ? import('./features/inventory/balances/balance-list.component').then(m => m.BalanceListComponent)
      : page.component === 'movements'
        ? import('./features/inventory/movements/movement-list.component').then(m => m.MovementListComponent)
        : page.component === 'counts'
          ? import('./features/inventory/counts/count-list.component').then(m => m.CountListComponent)
          : page.component === 'suppliers'
            ? import('./features/supply/suppliers/supplier-list.component').then(m => m.SupplierListComponent)
      : page.component === 'receipts'
              ? import('./features/supply/receipts/receipt-list.component').then(m => m.ReceiptListComponent)
      : page.component === 'orders'
          ? import('./features/orders/orders.component').then(m => m.OrdersComponent)
        : page.component === 'returns'
          ? import('./features/returns/return-requests.component').then(m => m.ReturnRequestsComponent)
        : page.component === 'damaged-returns'
          ? import('./features/inventory/damaged-returns/damaged-returns-list.component').then(m => m.DamagedReturnsListComponent)
        : page.component === 'sales-report'
          ? import('./features/reports/sales-report.component').then(m => m.SalesReportComponent)
              : import('./shared/resource.component').then(m => m.ResourceComponent),
  })),
  { path: '**', redirectTo: 'catalog' },
];
