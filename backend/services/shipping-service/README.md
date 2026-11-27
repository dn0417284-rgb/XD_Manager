# Shipping — tra cứu vận đơn GHN

Phạm vi hiện tại: tra cứu trực tiếp bằng mã vận đơn GHN đã có. Không tạo vận đơn, tính phí, nhận webhook hoặc tự cập nhật Payment/Sales. Kết quả không lưu MySQL; mỗi lần tra cứu đọc dữ liệu hiện tại từ GHN. `GET /shipments` cũ vẫn là danh sách rỗng của scaffold.

## Cấu hình và sử dụng

Trong `.env` của service, điền:

```dotenv
GHN_ENVIRONMENT=staging
GHN_TOKEN=<token GHN của bạn>
GHN_SHOP_ID=<shop id dạng số>
SHIPPING_API_TOKEN=<token quản trị riêng, ít nhất 16 ký tự>
```

Token staging và production phải đúng môi trường. `SHIPPING_API_TOKEN` là token quản trị/backend cho ứng dụng này, khác `GHN_TOKEN`; không nhúng token vào storefront công khai. Chưa tích hợp Identity hoặc quyền sở hữu vận đơn theo khách. Mã vận đơn phải thuộc shop tài khoản GHN có quyền truy cập.

```http
GET http://127.0.0.1:3005/shipments/tracking/ABC123
Authorization: Bearer <SHIPPING_API_TOKEN>
```

Qua Gateway dùng `GET /api/shipments/tracking/ABC123` và cùng header. Response gồm `provider`, `trackingCode`, `status` (mã trạng thái gốc GHN), `expectedDeliveryAt`, `providerUpdatedAt`, `fetchedAt`. Hai mốc thời gian từ đối tác có thể null. Không trả tên, số điện thoại, địa chỉ hoặc payload thô của GHN.

Lỗi: 400 mã không hợp lệ, 401 token truy cập không hợp lệ, 404 GHN báo không tồn tại đơn, 503 thiếu cấu hình, 502 phản hồi/lỗi quyền phía GHN, 504 timeout. GHN có timeout 10 giây; Gateway chờ Shipping tối đa 15 giây.

Mã tích hợp nằm trong `src/integrations/ghn/ghn.adapter.ts`; controller/service trong `src/modules/shipments`. Chạy `npm run test:shipping` để kiểm thử HTTP với phản hồi GHN giả lập; chưa thay thế xác minh trên tài khoản GHN thật.

Hợp đồng đối tác: [GHN Order Info](https://developer.ghn.vn/en/docs/order/info), GET `/shiip/public-api/v2/shipping-order/detail?order_code=...`, header `Token` và `ShopId`.

Cổng mặc định: 3005.

Từ thư mục gốc:

```powershell
Copy-Item backend/services/shipping-service/.env.example backend/services/shipping-service/.env
npm run dev:shipping
```

Build riêng: `npm run build:shipping`. Chạy bản đã build: `npm run start:shipping`. Health: GET http://127.0.0.1:3005/health (liveness, chưa kiểm tra DB).

Database/schema: xd_shipping. Chưa có persistence thật trong scaffold.

Chỉ các module có controller đã đăng ký mới có API hoạt động. Không coi các README module là tính năng đã hoàn tất. Hướng dẫn chung: docs/11-huong-dan-phat-trien-nhom.md.
