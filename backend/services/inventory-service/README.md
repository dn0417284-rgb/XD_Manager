# inventory service

Cổng mặc định: 3003. Schema riêng: `xd_inventory` (không JOIN/khóa ngoại chéo sang schema khác).

Từ thư mục gốc:

```powershell
Copy-Item backend/services/inventory-service/.env.example backend/services/inventory-service/.env
npm run dev:inventory
```

Build riêng: `npm run build:inventory`. Chạy bản đã build: `npm run start:inventory`.

Persistence: TypeORM với `synchronize: false`; chạy migration (`data-source.ts` → `runMigrations()`) để tạo 13 bảng nghiệp vụ trên `xd_inventory`. Số lượng `DECIMAL(18,3)`, tiền `DECIMAL(20,0)`, thời gian ISO 8601 UTC.

Điểm truy cập:
- Health (liveness): GET http://127.0.0.1:3003/health
- OpenAPI/Swagger: GET http://127.0.0.1:3003/docs

API người dùng `/api/v1/inventory`:
- `balances`, `balances/:productId`, `balances/:productId/min-stock`, `movements`, `openings` (tồn đầu kỳ ghi OPENING movement)
- `reservations`, `reservations/by-operation/:operationId`
- `counts` (kiểm kê có khóa `inventory_locks`; chỉ OWNER duyệt/áp dụng)

API nội bộ `/internal/v1` (guard `x-internal-secret` khi đã cấu hình `INTERNAL_SHARED_SECRET`):
- `reservations`, `reservations/:id/release`, `reservations/:id/consume`
- `receipts/apply` (Supply), `returns/apply` (Shipping/Returns)
- `operations/:operationId`

Bất đồng bộ (Transactional Outbox – Inbox): phát `inventory.stock.updated` → Reporting và `inventory.receipt.applied` → Supply tại `/internal/v1/events`; worker outbox có lease/claim và retry exponential backoff.
