# Customer Service

Port mặc định: `3008`.

## Khởi chạy

Từ thư mục gốc:

```powershell
Copy-Item backend/services/customer-service/.env.example backend/services/customer-service/.env
# Điền DATABASE_URL và GATEWAY_ASSERTION_SECRET
npm run build:customer
npm run migration:run:customer
npm run start:customer
```

Development: `npm run dev:customer`. Health endpoint `GET http://127.0.0.1:3008/health` chỉ kiểm tra liveness.

Database/schema `xd_customer`; TypeORM dùng `synchronize=false`, migration không tự chạy khi service start. Gateway và Customer phải dùng cùng `GATEWAY_ASSERTION_SECRET`. Không mở cổng service ra trình duyệt; frontend gọi Gateway.

## API

Hồ sơ/địa chỉ: `GET/PATCH /v1/customers/me`, `GET/POST /v1/customers/me/addresses`, `PATCH/DELETE /v1/customers/me/addresses/:id`.

Chat REST: `GET /v1/chat/conversations/me`, OWNER inbox `GET /v1/chat/conversations`, history/send `GET/POST /v1/chat/conversations/:id/messages`, read cursor `POST /v1/chat/conversations/:id/read`, status `PATCH /v1/chat/conversations/:id/status`, private attachment `GET /v1/chat/attachments/:id`.

Chat hỗ trợ text tối đa 4.000 ký tự, tối đa 5 ảnh JPG/JPEG hoặc PNG mỗi tin (5 MB/ảnh, 25 MB tổng), cursor lịch sử, unread theo user và trạng thái OPEN/CLOSED. Development lưu ảnh private trên disk; production storage adapter chưa được chọn. Socket.IO được triển khai qua Gateway, xem [Gateway README](../../api-gateway/README.md#chat-realtime). Xem [conversations README](src/modules/conversations/README.md) và [Customer API contract](../../../docs/06-hop-dong-api.md).
