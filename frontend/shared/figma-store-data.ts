import { Product } from './api';

export type MaterialKind = 'cement' | 'steel' | 'brick';

export interface StorefrontProduct extends Product {
  brand?: string;
  origin?: string;
  category?: string;
  kind?: MaterialKind;
  specification?: string;
  stock?: number;
  minimum?: number;
  application?: string;
  storage?: string;
  note?: string;
}

/** Product examples copied from the Figma Make source; stock and commercial details are unverified. */
export const FIGMA_STORE_PRODUCTS: StorefrontProduct[] = [
  {
    id: 'XM01', name: 'Xi măng PCB40', brand: 'Nền Vững', origin: 'Việt Nam',
    price: 95000, unit: 'bao', category: 'Xi măng', kind: 'cement',
    specification: 'PCB40 · 50 kg/bao', stock: 240, minimum: 1,
    application: 'Bê tông, xây tô và các hạng mục dân dụng.',
    storage: 'Để nơi khô ráo, kê cao và tránh tiếp xúc nước.',
    note: 'Bền chắc từ nền móng',
  },
  {
    id: 'TH01', name: 'Thép cây D10', brand: 'Thép Kiến Thiết', origin: 'Việt Nam',
    price: 125000, unit: 'cây', category: 'Sắt thép', kind: 'steel',
    specification: 'D10 · dài 11,7 m · CB300-V', stock: 120, minimum: 1,
    application: 'Cốt thép cho các hạng mục bê tông theo thiết kế kỹ thuật.',
    storage: 'Kê cao, che mưa và tránh tiếp xúc trực tiếp với đất.',
    note: 'Vững kết cấu công trình',
  },
  {
    id: 'GA01', name: 'Gạch xây 4 lỗ', brand: 'Gạch An Thành', origin: 'Việt Nam',
    price: 1800, unit: 'viên', category: 'Gạch xây', kind: 'brick',
    specification: 'Đất nung · 80 × 80 × 180 mm', stock: 6000, minimum: 1,
    application: 'Xây tường và vách ngăn theo yêu cầu của công trình.',
    storage: 'Xếp chồng trên nền phẳng, hạn chế va đập khi vận chuyển.',
    note: 'Chắc từng viên, bền từng mạch',
  },
];

export const FIGMA_SAMPLE_NOTICE = 'Danh mục mẫu · Thương hiệu giả định, giá và tồn kho chưa được xác minh. Đơn hàng chỉ lưu cục bộ.';
