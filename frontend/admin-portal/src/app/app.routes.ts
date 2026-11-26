import { Routes } from '@angular/router';

export interface Page {
  path: string;
  title: string;
  endpoint: string;
  columns: { field: string; label: string; currency?: boolean }[];
}

/** Màn hình dùng bảng CRUD chung (ResourceComponent). */
export const pages: Page[] = [
  { path: 'catalog', title: 'Danh mục', endpoint: 'products', columns: [
    { field: 'id', label: 'Mã' }, { field: 'name', label: 'Tên sản phẩm' },
    { field: 'unit', label: 'Đơn vị' }, { field: 'price', label: 'Giá', currency: true },
  ] },
  { path: 'orders', title: 'Đơn hàng', endpoint: 'orders', columns: [
    { field: 'id', label: 'Mã đơn' }, { field: 'total', label: 'Tổng tiền', currency: true },
  ] },
  { path: 'shipping', title: 'Vận chuyển', endpoint: 'carriers', columns: [
    { field: 'id', label: 'Mã' }, { field: 'name', label: 'Đơn vị vận chuyển' },
  ] },
  { path: 'roles', title: 'Vai trò', endpoint: 'roles', columns: [
    { field: 'id', label: 'Mã' }, { field: 'name', label: 'Vai trò mẫu' },
  ] },
  { path: 'reports', title: 'Báo cáo', endpoint: 'sales-reports', columns: [
    { field: 'orderCount', label: 'Số đơn' }, { field: 'orderTotal', label: 'Tổng giá trị đơn', currency: true },
  ] },
];

export interface NavItem {
  path: string;
  title: string;
}

/** Menu điều hướng: bảng chung + màn hình chuyên biệt Supply/Inventory. */
export const navItems: NavItem[] = [
  { path: 'catalog', title: 'Danh mục' },
  { path: 'inventory/balances', title: 'Tồn kho' },
  { path: 'inventory/movements', title: 'Biến động kho' },
  { path: 'inventory/counts', title: 'Kiểm kê kho' },
  { path: 'orders', title: 'Đơn hàng' },
  { path: 'shipping', title: 'Vận chuyển' },
  { path: 'suppliers', title: 'Nhà cung cấp' },
  { path: 'receipts', title: 'Phiếu nhập hàng' },
  { path: 'roles', title: 'Vai trò' },
  { path: 'reports', title: 'Báo cáo' },
];

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'catalog' },
  ...pages.map(page => ({
    path: page.path,
    title: page.title + ' · XD Manager',
    data: { page },
    loadComponent: () => import('./shared/resource.component').then(m => m.ResourceComponent),
  })),
  {
    path: 'suppliers',
    title: 'Nhà cung cấp · XD Manager',
    loadComponent: () =>
      import('./features/supply/suppliers/supplier-list.component').then(m => m.SupplierListComponent),
  },
  {
    path: 'receipts',
    title: 'Phiếu nhập hàng · XD Manager',
    loadComponent: () =>
      import('./features/supply/receipts/receipt-list.component').then(m => m.ReceiptListComponent),
  },
  {
    path: 'inventory/balances',
    title: 'Tồn kho · XD Manager',
    loadComponent: () =>
      import('./features/inventory/balances/balance-list.component').then(m => m.BalanceListComponent),
  },
  {
    path: 'inventory/movements',
    title: 'Biến động kho · XD Manager',
    loadComponent: () =>
      import('./features/inventory/movements/movement-list.component').then(m => m.MovementListComponent),
  },
  {
    path: 'inventory/counts',
    title: 'Kiểm kê kho · XD Manager',
    loadComponent: () =>
      import('./features/inventory/counts/count-list.component').then(m => m.CountListComponent),
  },
  { path: '**', redirectTo: 'catalog' },
];
