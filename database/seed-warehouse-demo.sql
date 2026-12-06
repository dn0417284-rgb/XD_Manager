-- ============================================================================
-- Bộ dữ liệu mẫu VẬT LIỆU XÂY DỰNG cho XD Manager (môi trường dev/demo).
-- Nạp vào 2 schema MySQL: xd_supply (supply-service) và xd_inventory (inventory-service).
--
-- Điều kiện: đã chạy migrate schema (bảng typeorm_migrations đã có).
-- Script CHỈ xoá DỮ LIỆU các bảng nghiệp vụ + hạ tầng outbox/inbox/idempotency/audit;
-- KHÔNG xoá bảng và KHÔNG đụng tới bảng typeorm_migrations.
--
-- Thực thi (tài khoản có quyền trên cả 2 schema, ví dụ root):
--   mysql --default-character-set=utf8mb4 -u root -p < database/seed-warehouse-demo.sql
--
-- Ghi chú logic khớp dữ liệu giữa 2 service:
--   * Mỗi phiếu nhập CONFIRMED tạo 1 stock_operations (source_service='supply',
--     source_id = receipts.id, operation_type='RECEIPT_APPLY') + stock_movements (RECEIPT).
--   * stock_balances.on_hand = tổng on_hand_delta của mọi biến động; reserved = tổng reserved_delta.
--   * Phiếu giữ hàng ACTIVE khớp cột stock_balances.reserved của THEP-D10 = 20.
-- ============================================================================

SET NAMES utf8mb4;

-- ── 1. XD_SUPPLY: nhà cung cấp, danh mục hàng cung ứng, phiếu nhập ──────────
USE xd_supply;

-- 1.0 Dọn dữ liệu cũ (receipt_items xoá theo CASCADE của receipts;
--     supplier_products xoá theo CASCADE của suppliers - ở đây xoá tường minh cho rõ).
DELETE FROM receipt_items;
DELETE FROM receipts;
DELETE FROM supplier_products;
DELETE FROM suppliers;
DELETE FROM outbox_messages;
DELETE FROM inbox_messages;
DELETE FROM idempotency_keys;
DELETE FROM audit_logs;

-- 1.1 Nhà cung cấp (4): 3 đang hợp tác (ACTIVE), 1 ngừng hợp tác (INACTIVE).
INSERT INTO suppliers
  (id, code, name, phone, email, address, contact_name, status, version, created_by, updated_by, created_at, updated_at)
VALUES
  ('a0000001-0000-4000-8000-000000000001', 'NCC-HT01', 'Công ty Cổ phần Xi măng Hà Tiên 1',
   '028 3829 6289', 'kinhdoanh@hatien.vn', 'Km 8 Quốc lộ 1A, P. An Lạc, Q. Bình Tân, TP. Hồ Chí Minh',
   'Trần Văn Hải', 'ACTIVE', 1, NULL, NULL, '2026-11-15 08:00:00.000', '2026-11-15 08:00:00.000'),
  ('a0000002-0000-4000-8000-000000000002', 'NCC-HP02', 'Nhà phân phối Thép Hòa Phát Miền Trung',
   '0236 3848 333', 'kinhdoanh@hoaphatmientrung.vn', 'Lô C3 KCN Hòa Khánh, Q. Liên Chiểu, TP. Đà Nẵng',
   'Nguyễn Thị Lan', 'ACTIVE', 1, NULL, NULL, '2026-11-15 08:05:00.000', '2026-11-15 08:05:00.000'),
  ('a0000003-0000-4000-8000-000000000003', 'NCC-DT03', 'Công ty Gạch men Đồng Tâm',
   '0272 3839 456', 'cskh@gachdongtam.vn', 'KCN Long An, xã Đức Hòa Hạ, tỉnh Tây Ninh',
   'Lê Minh Tuấn', 'ACTIVE', 1, NULL, NULL, '2026-11-15 08:10:00.000', '2026-11-15 08:10:00.000'),
  ('a0000004-0000-4000-8000-000000000004', 'NCC-VL04', 'Kho Vật liệu xây dựng Thành Đạt',
   '0905 123 456', 'thanhdat.vlx@gmail.com', '125 Nguyễn Văn Linh, P. Bình Thuận, TP. Đà Nẵng',
   'Phạm Văn Đạt', 'INACTIVE', 1, NULL, NULL, '2026-11-15 08:15:00.000', '2026-11-16 09:00:00.000');

-- 1.2 Danh mục hàng cung ứng (7 mã sản phẩm) kèm SKU phía nhà cung cấp.
INSERT INTO supplier_products (supplier_id, product_id, supplier_sku, created_at) VALUES
  ('a0000001-0000-4000-8000-000000000001', 'XM-HT40',     'HT1-PCB40-50KG', '2026-11-15 08:20:00.000'),
  ('a0000001-0000-4000-8000-000000000001', 'XM-PCB30',    'HT1-PCB30-50KG', '2026-11-15 08:20:00.000'),
  ('a0000002-0000-4000-8000-000000000002', 'THEP-D10',    'HPMT-D10-CB300', '2026-11-15 08:25:00.000'),
  ('a0000002-0000-4000-8000-000000000002', 'THEP-D16',    'HPMT-D16-CB300', '2026-11-15 08:25:00.000'),
  ('a0000003-0000-4000-8000-000000000003', 'GACH-60x60',  'DT-GM-60X60',    '2026-11-15 08:30:00.000'),
  ('a0000003-0000-4000-8000-000000000003', 'CAT-XD',      'DT-CAT-VANG',    '2026-11-15 08:30:00.000'),
  ('a0000003-0000-4000-8000-000000000003', 'DA-1X2',      'DT-DA-1X2',      '2026-11-15 08:30:00.000'),
  ('a0000004-0000-4000-8000-000000000004', 'CAT-XD',      'TD-CAT-VANG',    '2026-11-15 08:35:00.000'),
  ('a0000004-0000-4000-8000-000000000004', 'DA-1X2',      'TD-DA-1X2',      '2026-11-15 08:35:00.000');

-- 1.3 Phiếu nhập: 3 phiếu CONFIRMED (đã cộng kho) + 1 phiếu DRAFT (để test Sửa/Xác nhận).
INSERT INTO receipts
  (id, code, supplier_id, supplier_code, supplier_name, status, note, confirmed_at, inventory_operation_id, version, created_by, confirmed_by, created_at, updated_at)
VALUES
  ('b0000001-0000-4000-8000-000000000001', 'PN-2026-0001', 'a0000001-0000-4000-8000-000000000001', 'NCC-HT01',
   'Công ty Cổ phần Xi măng Hà Tiên 1', 'CONFIRMED', 'Nhập xi măng PCB40 và PCB30 đợt 1',
   '2026-11-25 09:10:00.000', 'b0000001-0000-4000-8000-000000000001', 1,
   '90000001-0000-4000-8000-000000000001', '90000002-0000-4000-8000-000000000002',
   '2026-11-25 08:30:00.000', '2026-11-25 09:10:00.000'),
  ('b0000002-0000-4000-8000-000000000002', 'PN-2026-0002', 'a0000002-0000-4000-8000-000000000002', 'NCC-HP02',
   'Nhà phân phối Thép Hòa Phát Miền Trung', 'CONFIRMED', 'Nhập thép cây D10 và D16',
   '2026-11-27 09:45:00.000', 'b0000002-0000-4000-8000-000000000002', 1,
   '90000001-0000-4000-8000-000000000001', '90000002-0000-4000-8000-000000000002',
   '2026-11-27 09:00:00.000', '2026-11-27 09:45:00.000'),
  ('b0000003-0000-4000-8000-000000000003', 'PN-2026-0003', 'a0000003-0000-4000-8000-000000000003', 'NCC-DT03',
   'Công ty Gạch men Đồng Tâm', 'CONFIRMED', 'Nhập gạch men, cát vàng và đá dăm 1x2',
   '2026-11-29 14:05:00.000', 'b0000003-0000-4000-8000-000000000003', 1,
   '90000001-0000-4000-8000-000000000001', '90000002-0000-4000-8000-000000000002',
   '2026-11-29 13:20:00.000', '2026-11-29 14:05:00.000'),
  ('b0000004-0000-4000-8000-000000000004', 'PN-2026-0004', 'a0000001-0000-4000-8000-000000000001', 'NCC-HT01',
   'Công ty Cổ phần Xi măng Hà Tiên 1', 'DRAFT', 'Phiếu nháp nhập bổ sung xi măng',
   NULL, NULL, 1, '90000001-0000-4000-8000-000000000001', NULL,
   '2026-12-05 10:15:00.000', '2026-12-05 10:15:00.000');

-- 1.4 Dòng phiếu nhập (line_total = accepted_qty × unit_cost).
INSERT INTO receipt_items
  (id, receipt_id, product_id, product_name, unit_name, planned_qty, accepted_qty, unit_cost, line_total, note, created_at, updated_at)
VALUES
  ('c0000001-0000-4000-8000-000000000001', 'b0000001-0000-4000-8000-000000000001', 'XM-HT40',
   'Xi măng Hà Tiên PCB40 (bao 50kg)', 'bao', 200.000, 200.000, 85000, 17000000, NULL,
   '2026-11-25 08:30:00.000', '2026-11-25 09:10:00.000'),
  ('c0000002-0000-4000-8000-000000000002', 'b0000001-0000-4000-8000-000000000001', 'XM-PCB30',
   'Xi măng Hà Tiên PCB30 (bao 50kg)', 'bao', 150.000, 150.000, 78000, 11700000, NULL,
   '2026-11-25 08:30:00.000', '2026-11-25 09:10:00.000'),
  ('c0000003-0000-4000-8000-000000000003', 'b0000002-0000-4000-8000-000000000002', 'THEP-D10',
   'Thép Hòa Phát D10 (cây 11.7m)', 'cây', 300.000, 300.000, 115000, 34500000, NULL,
   '2026-11-27 09:00:00.000', '2026-11-27 09:45:00.000'),
  ('c0000004-0000-4000-8000-000000000004', 'b0000002-0000-4000-8000-000000000002', 'THEP-D16',
   'Thép Hòa Phát D16 (cây 11.7m)', 'cây', 120.000, 120.000, 265000, 31800000, NULL,
   '2026-11-27 09:00:00.000', '2026-11-27 09:45:00.000'),
  ('c0000005-0000-4000-8000-000000000005', 'b0000003-0000-4000-8000-000000000003', 'GACH-60x60',
   'Gạch men Đồng Tâm 60x60 (hộp 4 viên)', 'hộp', 80.000, 80.000, 195000, 15600000, NULL,
   '2026-11-29 13:20:00.000', '2026-11-29 14:05:00.000'),
  ('c0000006-0000-4000-8000-000000000006', 'b0000003-0000-4000-8000-000000000003', 'CAT-XD',
   'Cát vàng xây dựng', 'm³', 18500.000, 18500.000, 280000, 5180000000, NULL,
   '2026-11-29 13:20:00.000', '2026-11-29 14:05:00.000'),
  ('c0000007-0000-4000-8000-000000000007', 'b0000003-0000-4000-8000-000000000003', 'DA-1X2',
   'Đá dăm 1x2', 'm³', 45000.000, 45000.000, 340000, 15300000000, NULL,
   '2026-11-29 13:20:00.000', '2026-11-29 14:05:00.000'),
  ('c0000008-0000-4000-8000-000000000008', 'b0000004-0000-4000-8000-000000000004', 'XM-HT40',
   'Xi măng Hà Tiên PCB40 (bao 50kg)', 'bao', 100.000, 100.000, 85000, 8500000, NULL,
   '2026-12-05 10:15:00.000', '2026-12-05 10:15:00.000'),
  ('c0000009-0000-4000-8000-000000000009', 'b0000004-0000-4000-8000-000000000004', 'XM-PCB30',
   'Xi măng Hà Tiên PCB30 (bao 50kg)', 'bao', 80.000, 80.000, 78000, 6240000, NULL,
   '2026-12-05 10:15:00.000', '2026-12-05 10:15:00.000');

-- ── 2. XD_INVENTORY: tồn kho, sổ cái biến động, giữ hàng, kiểm kê ───────────
USE xd_inventory;

-- 2.0 Dọn dữ liệu cũ
DELETE FROM reservation_items;
DELETE FROM reservations;
DELETE FROM inventory_locks;
DELETE FROM stock_adjustments;
DELETE FROM stock_count_items;
DELETE FROM stock_counts;
DELETE FROM stock_movements;
DELETE FROM stock_operations;
DELETE FROM stock_balances;
DELETE FROM outbox_messages;
DELETE FROM inbox_messages;
DELETE FROM idempotency_keys;
DELETE FROM audit_logs;

-- 2.1 Tồn kho: on_hand khớp từng phiếu nhập CONFIRMED; reserved khớp phiếu giữ hàng.
--     CAT-XD: available 18.500 <= min 25.000 → hiển thị cảnh báo Tồn thấp.
INSERT INTO stock_balances (product_id, on_hand, reserved, min_stock, version, created_at, updated_at) VALUES
  ('XM-HT40',     200.000,   0.000,  50.000, 3, '2026-11-25 09:10:00.000', '2026-12-02 16:00:00.000'),
  ('XM-PCB30',    150.000,   0.000,  40.000, 1, '2026-11-25 09:10:00.000', '2026-11-25 09:10:00.000'),
  ('THEP-D10',    300.000,  20.000,  50.000, 2, '2026-11-27 09:45:00.000', '2026-12-01 08:30:00.000'),
  ('THEP-D16',    120.000,   0.000,  30.000, 1, '2026-11-27 09:45:00.000', '2026-11-27 09:45:00.000'),
  ('GACH-60x60',   80.000,   0.000,  20.000, 1, '2026-11-29 14:05:00.000', '2026-11-29 14:05:00.000'),
  ('CAT-XD',    18500.000,   0.000, 25000.000, 1, '2026-11-29 14:05:00.000', '2026-11-29 14:05:00.000'),
  ('DA-1X2',    45000.000,   0.000, 20000.000, 1, '2026-11-29 14:05:00.000', '2026-11-29 14:05:00.000');

-- 2.2 Phiếu giữ hàng đang ACTIVE cho 20 cây THEP-D10 (khớp reserved = 20.000).
INSERT INTO reservations
  (id, order_id, operation_id, source_service, status, expires_at, version, created_at, updated_at)
VALUES
  ('f0000001-0000-4000-8000-000000000001', 'ORD-2026-0012', 'f0000002-0000-4000-8000-000000000002',
   'sales', 'ACTIVE', NULL, 1, '2026-12-01 08:30:00.000', '2026-12-01 08:30:00.000');

INSERT INTO reservation_items (reservation_id, product_id, quantity) VALUES
  ('f0000001-0000-4000-8000-000000000001', 'THEP-D10', 20.000);

-- 2.3 Nhật ký thao tác kho: 3 lệnh áp dụng phiếu nhập + 1 lệnh giữ hàng + 1 lệnh điều chỉnh kiểm kê.
INSERT INTO stock_operations
  (id, source_service, source_id, operation_type, reservation_id, result, created_at)
VALUES
  ('d0000001-0000-4000-8000-000000000001', 'supply', 'b0000001-0000-4000-8000-000000000001', 'RECEIPT_APPLY', NULL,
   JSON_OBJECT('documentCode', 'PN-2026-0001', 'lines', JSON_ARRAY(
     JSON_OBJECT('productId', 'XM-HT40',  'quantity', '200.000'),
     JSON_OBJECT('productId', 'XM-PCB30', 'quantity', '150.000'))), '2026-11-25 09:10:00.000'),
  ('d0000002-0000-4000-8000-000000000002', 'supply', 'b0000002-0000-4000-8000-000000000002', 'RECEIPT_APPLY', NULL,
   JSON_OBJECT('documentCode', 'PN-2026-0002', 'lines', JSON_ARRAY(
     JSON_OBJECT('productId', 'THEP-D10', 'quantity', '300.000'),
     JSON_OBJECT('productId', 'THEP-D16', 'quantity', '120.000'))), '2026-11-27 09:45:00.000'),
  ('d0000003-0000-4000-8000-000000000003', 'supply', 'b0000003-0000-4000-8000-000000000003', 'RECEIPT_APPLY', NULL,
   JSON_OBJECT('documentCode', 'PN-2026-0003', 'lines', JSON_ARRAY(
     JSON_OBJECT('productId', 'GACH-60x60', 'quantity', '80.000'),
     JSON_OBJECT('productId', 'CAT-XD',     'quantity', '18500.000'),
     JSON_OBJECT('productId', 'DA-1X2',     'quantity', '45000.000'))), '2026-11-29 14:05:00.000'),
  ('d0000004-0000-4000-8000-000000000004', 'sales', 'f0000002-0000-4000-8000-000000000002', 'RESERVE',
   'f0000001-0000-4000-8000-000000000001',
   JSON_OBJECT('reservationId', 'f0000001-0000-4000-8000-000000000001', 'orderId', 'ORD-2026-0012', 'lines', JSON_ARRAY(
     JSON_OBJECT('productId', 'THEP-D10', 'quantity', '20.000'))), '2026-12-01 08:30:00.000'),
  ('d0000005-0000-4000-8000-000000000005', 'inventory', 'a1000001-0000-4000-8000-000000000001', 'ADJUSTMENT', NULL,
   JSON_OBJECT('countId', 'a1000001-0000-4000-8000-000000000001', 'code', 'KK-2026-0001', 'lines', JSON_ARRAY(
     JSON_OBJECT('productId', 'XM-HT40', 'delta', '0.000'))), '2026-12-02 16:00:00.000');

-- 2.4 Sổ cái biến động: tổng on_hand_delta / reserved_delta khớp 100% số dư 2.1.
INSERT INTO stock_movements
  (id, operation_id, product_id, movement_type, on_hand_delta, reserved_delta, note, occurred_at)
VALUES
  ('e0000001-0000-4000-8000-000000000001', 'd0000001-0000-4000-8000-000000000001', 'XM-HT40',     'RECEIPT', 200.000,   0.000, 'Nhập kho từ phiếu nhập', '2026-11-25 09:10:00.000'),
  ('e0000002-0000-4000-8000-000000000002', 'd0000001-0000-4000-8000-000000000001', 'XM-PCB30',    'RECEIPT', 150.000,   0.000, 'Nhập kho từ phiếu nhập', '2026-11-25 09:10:00.000'),
  ('e0000003-0000-4000-8000-000000000003', 'd0000002-0000-4000-8000-000000000002', 'THEP-D10',    'RECEIPT', 300.000,   0.000, 'Nhập kho từ phiếu nhập', '2026-11-27 09:45:00.000'),
  ('e0000004-0000-4000-8000-000000000004', 'd0000002-0000-4000-8000-000000000002', 'THEP-D16',    'RECEIPT', 120.000,   0.000, 'Nhập kho từ phiếu nhập', '2026-11-27 09:45:00.000'),
  ('e0000005-0000-4000-8000-000000000005', 'd0000003-0000-4000-8000-000000000003', 'GACH-60x60',  'RECEIPT',  80.000,   0.000, 'Nhập kho từ phiếu nhập', '2026-11-29 14:05:00.000'),
  ('e0000006-0000-4000-8000-000000000006', 'd0000003-0000-4000-8000-000000000003', 'CAT-XD',      'RECEIPT', 18500.000,  0.000, 'Nhập kho từ phiếu nhập', '2026-11-29 14:05:00.000'),
  ('e0000007-0000-4000-8000-000000000007', 'd0000003-0000-4000-8000-000000000003', 'DA-1X2',      'RECEIPT', 45000.000,  0.000, 'Nhập kho từ phiếu nhập', '2026-11-29 14:05:00.000'),
  ('e0000008-0000-4000-8000-000000000008', 'd0000004-0000-4000-8000-000000000004', 'THEP-D10',    'RESERVE',   0.000,  20.000, 'Giữ hàng',               '2026-12-01 08:30:00.000'),
  ('e0000009-0000-4000-8000-000000000009', 'd0000005-0000-4000-8000-000000000005', 'XM-HT40',     'ADJUSTMENT', 0.000,   0.000, 'Điều chỉnh theo kiểm kê KK-2026-0001', '2026-12-02 16:00:00.000');

-- 2.5 Kiểm kê:
--     KK-2026-0001 (APPLIED) cho XM-HT40: số đếm = tồn hệ thống (delta 0) → đã áp dụng xong.
--     KK-2026-0002 (COUNTED) cho DA-1X2: chờ OWNER duyệt (hệ thống 45.000, thực đếm 44.500).
INSERT INTO stock_counts
  (id, code, status, note, counted_at, approved_by, approved_at, applied_at, operation_id, version, created_by, created_at, updated_at)
VALUES
  ('a1000001-0000-4000-8000-000000000001', 'KK-2026-0001', 'APPLIED', 'Kiểm kê định kỳ xi măng Hà Tiên',
   '2026-12-02 15:30:00.000', '90000002-0000-4000-8000-000000000002', '2026-12-02 15:45:00.000', '2026-12-02 16:00:00.000',
   'd0000005-0000-4000-8000-000000000005', 3, '90000001-0000-4000-8000-000000000001',
   '2026-12-02 15:00:00.000', '2026-12-02 16:00:00.000'),
  ('a1000002-0000-4000-8000-000000000002', 'KK-2026-0002', 'COUNTED', 'Kiểm kê tồn đá dăm 1x2, chờ chủ kho duyệt',
   '2026-12-05 09:30:00.000', NULL, NULL, NULL, NULL, 2, '90000001-0000-4000-8000-000000000001',
   '2026-12-05 09:00:00.000', '2026-12-05 09:30:00.000');

INSERT INTO stock_count_items (count_id, product_id, system_qty, counted_qty, reason, created_at, updated_at) VALUES
  ('a1000001-0000-4000-8000-000000000001', 'XM-HT40', 200.000, 200.000, 'Khớp sổ sách',
   '2026-12-02 15:00:00.000', '2026-12-02 15:30:00.000'),
  ('a1000002-0000-4000-8000-000000000002', 'DA-1X2', 45000.000, 44500.000, 'Thất thoát khi bốc xếp, rơi vãi',
   '2026-12-05 09:00:00.000', '2026-12-05 09:30:00.000');

INSERT INTO stock_adjustments (id, count_id, operation_id, reason, approved_by, created_at) VALUES
  ('a2000001-0000-4000-8000-000000000001', 'a1000001-0000-4000-8000-000000000001',
   'd0000005-0000-4000-8000-000000000005', 'Kiểm kê định kỳ xi măng Hà Tiên',
   '90000002-0000-4000-8000-000000000002', '2026-12-02 16:00:00.000');

-- 2.6 Khóa mềm kiểm kê cho DA-1X2 (phiếu COUNTED đang chờ duyệt, còn hiệu lực).
INSERT INTO inventory_locks (product_id, count_id, lease_until, created_at, updated_at) VALUES
  ('DA-1X2', 'a1000002-0000-4000-8000-000000000002', '2026-12-31 23:59:59.000',
   '2026-12-05 09:00:00.000', '2026-12-05 09:30:00.000');

-- ── 3. Xác nhận số bản ghi đã nạp ───────────────────────────────────────────
SELECT 'xd_supply.suppliers'          AS bang, COUNT(*) AS so_dong FROM xd_supply.suppliers
UNION ALL SELECT 'xd_supply.supplier_products',      COUNT(*) FROM xd_supply.supplier_products
UNION ALL SELECT 'xd_supply.receipts',               COUNT(*) FROM xd_supply.receipts
UNION ALL SELECT 'xd_supply.receipt_items',          COUNT(*) FROM xd_supply.receipt_items
UNION ALL SELECT 'xd_inventory.stock_balances',      COUNT(*) FROM xd_inventory.stock_balances
UNION ALL SELECT 'xd_inventory.stock_operations',    COUNT(*) FROM xd_inventory.stock_operations
UNION ALL SELECT 'xd_inventory.stock_movements',     COUNT(*) FROM xd_inventory.stock_movements
UNION ALL SELECT 'xd_inventory.reservations',        COUNT(*) FROM xd_inventory.reservations
UNION ALL SELECT 'xd_inventory.reservation_items',   COUNT(*) FROM xd_inventory.reservation_items
UNION ALL SELECT 'xd_inventory.stock_counts',        COUNT(*) FROM xd_inventory.stock_counts
UNION ALL SELECT 'xd_inventory.stock_count_items',   COUNT(*) FROM xd_inventory.stock_count_items
UNION ALL SELECT 'xd_inventory.stock_adjustments',   COUNT(*) FROM xd_inventory.stock_adjustments
UNION ALL SELECT 'xd_inventory.inventory_locks',     COUNT(*) FROM xd_inventory.inventory_locks;
