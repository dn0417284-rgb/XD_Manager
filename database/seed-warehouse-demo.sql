-- Dọn dữ liệu test tự động và nạp dữ liệu mẫu vật liệu xây dựng (tiếng Việt có dấu).
-- Chạy sau khi đã migrate schema của supply-service và inventory-service. Dùng cho môi trường dev/demo.
-- Thực thi: mysql --default-character-set=utf8mb4 -u <user> -p < database/seed-warehouse-demo.sql

-- ── Nhà cung cấp & phiếu nhập (xd_supply) ───────────────────────────────────
USE xd_supply;

DELETE FROM receipts;          -- receipt_items xoá theo CASCADE
DELETE FROM supplier_products; -- dọn gán sản phẩm cũ
DELETE FROM suppliers;
DELETE FROM outbox_messages;
DELETE FROM inbox_messages;

INSERT INTO suppliers (id, code, name, phone, email, address, contact_name, status, version, created_at, updated_at) VALUES
  ('a1111111-1111-1111-1111-111111111111', 'NCC-XM-HATIEN', 'Công ty Xi măng Hà Tiên', '028 3829 6289', 'kinhdoanh@hatien.vn', 'Km 8 Quốc lộ 1A, Bình Tân, TP. Hồ Chí Minh', 'Trần Văn Hải', 'ACTIVE', 1, '2026-11-18 08:30:00.000', '2026-11-18 08:30:00.000'),
  ('a2222222-2222-2222-2222-222222222222', 'NCC-THEP-HOAPHAT', 'Nhà phân phối Thép Hòa Phát', '024 6284 8888', 'cskh@hoaphat.com.vn', 'Khu công nghiệp Phố Nối A, Văn Lâm, Hưng Yên', 'Nguyễn Thị Lan', 'ACTIVE', 1, '2026-11-18 08:35:00.000', '2026-11-18 08:35:00.000');

INSERT INTO receipts (id, code, supplier_id, supplier_code, supplier_name, status, note, confirmed_at, inventory_operation_id, version, created_by, confirmed_by, created_at, updated_at) VALUES
  ('b1111111-1111-1111-1111-111111111111', 'PN-2026-0001', 'a1111111-1111-1111-1111-111111111111', 'NCC-XM-HATIEN', 'Công ty Xi măng Hà Tiên', 'CONFIRMED', 'Nhập 500 bao xi măng PCB40 Hà Tiên', '2026-11-19 09:15:00.000', 'd1111111-1111-1111-1111-111111111111', 1, '22222222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222', '2026-11-19 08:50:00.000', '2026-11-19 09:15:00.000'),
  ('b2222222-2222-2222-2222-222222222222', 'PN-2026-0002', 'a2222222-2222-2222-2222-222222222222', 'NCC-THEP-HOAPHAT', 'Nhà phân phối Thép Hòa Phát', 'CONFIRMED', 'Nhập thép cây D10 và cát vàng xây dựng', '2026-11-20 10:40:00.000', 'd2222222-2222-2222-2222-222222222222', 1, '22222222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222', '2026-11-20 10:05:00.000', '2026-11-20 10:40:00.000');

INSERT INTO receipt_items (id, receipt_id, product_id, product_name, unit_name, planned_qty, accepted_qty, unit_cost, line_total, note, created_at, updated_at) VALUES
  ('c1111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', 'XM-HT40', 'Xi măng Hà Tiên PCB40', 'bao', 500.000, 500.000, 90000, 45000000, NULL, '2026-11-19 08:50:00.000', '2026-11-19 09:15:00.000'),
  ('c2222222-2222-2222-2222-222222222222', 'b2222222-2222-2222-2222-222222222222', 'THEP-D10', 'Thép Hòa Phát cây D10', 'cây', 300.000, 300.000, 120000, 36000000, NULL, '2026-11-20 10:05:00.000', '2026-11-20 10:40:00.000'),
  ('c3333333-3333-3333-3333-333333333333', 'b2222222-2222-2222-2222-222222222222', 'CAT-XD', 'Cát vàng xây dựng', 'm3', 200.000, 200.000, 350000, 70000000, NULL, '2026-11-20 10:05:00.000', '2026-11-20 10:40:00.000');

-- ── Tồn kho, sổ cái biến động & thao tác (xd_inventory) ─────────────────────
USE xd_inventory;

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

-- CAT-XD: tồn 200 <= ngưỡng 250 → cảnh báo tồn kho thấp. THEP-D10 giữ 20 → đang chờ xuất.
INSERT INTO stock_balances (product_id, on_hand, reserved, min_stock, version, created_at, updated_at) VALUES
  ('XM-HT40',  500.000,  0.000, 100.000, 1, '2026-11-19 09:15:00.000', '2026-11-19 09:15:00.000'),
  ('THEP-D10', 300.000, 20.000,  50.000, 1, '2026-11-20 10:40:00.000', '2026-11-20 10:40:00.000'),
  ('CAT-XD',   200.000,  0.000, 250.000, 1, '2026-11-20 10:40:00.000', '2026-11-20 10:40:00.000');

INSERT INTO stock_operations (id, source_service, source_id, operation_type, reservation_id, result, created_at) VALUES
  ('d1111111-1111-1111-1111-111111111111', 'supply', 'b1111111-1111-1111-1111-111111111111', 'RECEIPT', NULL, JSON_OBJECT('receiptCode', 'PN-2026-0001', 'lines', JSON_ARRAY(JSON_OBJECT('productId', 'XM-HT40', 'onHandDelta', '500.000'))), '2026-11-19 09:15:00.000'),
  ('d2222222-2222-2222-2222-222222222222', 'supply', 'b2222222-2222-2222-2222-222222222222', 'RECEIPT', NULL, JSON_OBJECT('receiptCode', 'PN-2026-0002', 'lines', JSON_ARRAY(JSON_OBJECT('productId', 'THEP-D10', 'onHandDelta', '300.000'), JSON_OBJECT('productId', 'CAT-XD', 'onHandDelta', '200.000'))), '2026-11-20 10:40:00.000');

INSERT INTO stock_movements (id, operation_id, product_id, movement_type, on_hand_delta, reserved_delta, note, occurred_at) VALUES
  ('e1111111-1111-1111-1111-111111111111', 'd1111111-1111-1111-1111-111111111111', 'XM-HT40', 'RECEIPT', 500.000, 0.000, 'Nhập kho theo phiếu PN-2026-0001', '2026-11-19 09:15:00.000'),
  ('e2222222-2222-2222-2222-222222222222', 'd2222222-2222-2222-2222-222222222222', 'THEP-D10', 'RECEIPT', 300.000, 0.000, 'Nhập kho theo phiếu PN-2026-0002', '2026-11-20 10:40:00.000'),
  ('e3333333-3333-3333-3333-333333333333', 'd2222222-2222-2222-2222-222222222222', 'CAT-XD', 'RECEIPT', 200.000, 0.000, 'Nhập kho theo phiếu PN-2026-0002', '2026-11-20 10:40:00.000');
