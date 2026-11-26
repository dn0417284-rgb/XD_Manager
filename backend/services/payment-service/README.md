# Payment Service — bản đồ án

Cổng 3009, NestJS, giữ các thư mục `payments`, `attempts`, `refunds`, `cod`, `settlements` hiện có. Backend đã có API; frontend và tự động gọi từ Sales/Shipping hiện tại chưa được nối.

## Phạm vi và lựa chọn triển khai

- `mock`: thanh toán mô phỏng do OWNER kích hoạt, không tạo URL/QR thanh toán giả. Chạy được không cần khóa MoMo.
- `momo-sandbox`: tạo URL MoMo, xác minh chữ ký HMAC-SHA256 của IPN, truy vấn trạng thái. Không cho dùng endpoint simulate.
- COD: nhận thông tin đã thu từ Shipping qua API nội bộ; OWNER ghi nhận khoản đối tác chuyển về, kiểm tra phí + thực nhận = tiền thu.
- Hoàn ngân hàng: INTERNAL gửi yêu cầu sau khi Sales xác nhận đủ điều kiện, OWNER duyệt rồi thực hiện chuyển khoản **giả lập**. Có nhánh thất bại/thử lại. Không gọi API chi hộ thật hoặc API hoàn MoMo.
- Tài khoản nhận hoàn: lưu ngân hàng/số tài khoản/tên chủ tài khoản, chưa xác minh liên kết ngân hàng. Yêu cầu hoàn lưu snapshot riêng.
- Mỗi đơn chỉ một hồ sơ thanh toán; có nhiều attempt tuần tự khi attempt trước đã xác định thất bại. Không cho tạo attempt mới khi kết quả cũ còn chưa rõ.
- Tiền đến sau khi đơn hết hạn/hủy và khoản thu dư được đưa vào đối soát, không tự phục hồi đơn.

**Persistence:** TypeORM + mysql2, schema `xd_payment`, `synchronize:false`, migration riêng. Mỗi loại dữ liệu có bảng/entity riêng: `payments`, `payment_attempts`, `collections`, `refund_accounts`, `refunds`, `cod_settlements`, `payment_events`, `payment_audit`. `payment_write_lock` tuần tự hóa thao tác ghi tài chính bằng khóa hàng trong transaction MySQL. Dữ liệu tiền, audit và outbox commit cùng transaction. Unique constraint bảo vệ orderId, requestId, mã giao dịch, caseId và đối soát. Foreign key chỉ nằm trong schema Payment.

Test tự động dùng SQL.js với cùng entity/repository/migration, chỉ được bật khi `NODE_ENV=test`. Chưa kiểm tra kết nối MySQL thực tế vì chưa có thông tin đăng nhập. File SQLite từ bản code cũ không được đọc hoặc tự chuyển đổi; dữ liệu demo cũ được giữ nguyên trên đĩa.

## Phân lớp mã nguồn

```text
payment-service/
├── scripts/
│   └── migrate-payment.cjs
├── .env.example
├── README.md
├── tsconfig.json
├── tsconfig.spec.json
└── src/
    ├── main.ts
    ├── app.module.ts
    ├── database/
    │   ├── data-source.ts
    │   ├── database.module.ts
    │   ├── payment-journal.ts
    │   └── migrations/1795600000000-payment-baseline.ts
    ├── integrations/
    │   └── momo/
    │       ├── momo.adapter.ts
    │       └── momo.module.ts
    ├── modules/
    │   ├── payments/
    │   │   ├── payments.module.ts
    │   │   ├── payments.controller.ts
    │   │   ├── payments.service.ts
    │   │   ├── payments.repository.ts
    │   │   ├── dto/
    │   │   │   ├── create-payment.dto.ts
    │   │   │   ├── cancel-payment.dto.ts
    │   │   │   ├── payment-response.dto.ts
    │   │   │   └── payment-detail-response.dto.ts
    │   │   ├── entities/
    │   │   │   ├── payment.entity.ts
    │   │   │   └── collection.entity.ts
    │   │   └── payments.service.spec.ts
    │   ├── attempts/
    │   │   ├── attempts.{module,controller,service,repository}.ts
    │   │   ├── dto/{create-attempt,simulate-payment}.dto.ts
    │   │   └── entities/payment-attempt.entity.ts
    │   ├── refunds/
    │   │   ├── refunds.{module,controller,service,repository}.ts
    │   │   ├── dto/{create-refund-account,create-refund,decide-refund,execute-refund}.dto.ts
    │   │   └── entities/{refund,refund-account}.entity.ts
    │   ├── cod/
    │   │   ├── cod.{module,controller,service,repository}.ts
    │   │   ├── dto/collect-cod.dto.ts
    │   │   └── entities/cod-collection.entity.ts
    │   └── settlements/
    │       ├── settlements.{module,controller,service,repository}.ts
    │       ├── dto/create-settlement.dto.ts
    │       └── entities/{settlement,payment-event,audit}.entity.ts
    ├── payment.auth.ts
    ├── payment.types.ts
    ├── payment.validation.ts
    └── payment.worker.ts
```

Ký hiệu `{a,b}` trong cây là các file riêng, dùng để viết gọn. Các file `payment.*` ở gốc src giữ phần hỗ trợ xác thực demo, kiểu actor, kiểm tra payload đối tác và worker đã có. Tích hợp đối tác được đăng ký qua MomoModule; AttemptsModule chỉ dùng adapter, không sở hữu mã gọi MoMo.

Controller nhận DTO qua ValidationPipe, gọi service tương ứng; service kiểm tra nghiệp vụ/quyền, repository thực hiện truy vấn bằng EntityManager của transaction; entity ánh xạ bảng. Repository được đăng ký chung trong DatabaseModule để các module phối hợp trên cùng transaction. PaymentsService chỉ quản lý hồ sơ thanh toán, kiểm tra quyền truy cập và hết hạn; không còn chứa nghiệp vụ của các module khác. COD dùng lại entity `Collection` của sổ thu tiền, không tạo bảng tiền trùng lặp. DTO cấm trường ngoài hợp đồng và không tự ép chuỗi thành số tiền. Controller payments ánh xạ kết quả qua response DTO để chỉ trả các trường API được công bố.

**Auth demo:** token tĩnh do môi trường cấu hình, không nhận role/customerId từ header tùy ý. Chưa tích hợp JWT/session Identity. Service từ chối khởi động trong `NODE_ENV=production`.

## Chạy

Từ thư mục gốc:

```powershell
Copy-Item backend/services/payment-service/.env.example backend/services/payment-service/.env
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

Sinh các token khác nhau và điền vào `.env` (mỗi token ít nhất 16 ký tự):

```dotenv
PAYMENT_OWNER_TOKEN=<token-owner>
PAYMENT_INTERNAL_TOKEN=<token-noi-bo>
PAYMENT_CUSTOMER_TOKENS={"customer-demo":"<token-khach>"}
PAYMENT_PROVIDER=mock
DATABASE_URL=mysql://xd_payment:<mat-khau-da-url-encode>@127.0.0.1:3306/xd_payment
```

Token CUSTOMER gắn cố định với ID khách, phải khớp `customerId` Sales gửi. Token INTERNAL chỉ dành backend/HTTP client kiểm thử, không đưa vào Angular. Không commit `.env`, DB hoặc thông tin tài khoản thật.

Tạo schema và DB user riêng bằng tài khoản quản trị MySQL (thay mật khẩu mẫu):

```sql
CREATE DATABASE xd_payment CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;
CREATE USER 'xd_payment'@'127.0.0.1' IDENTIFIED BY 'YOUR_LOCAL_PASSWORD';
GRANT ALL PRIVILEGES ON xd_payment.* TO 'xd_payment'@'127.0.0.1';
```

Quyền DDL ở trên phục vụ chạy migration cục bộ trong đồ án. Không cần cấp quyền vào schema service khác. Mật khẩu có ký tự đặc biệt phải URL-encode trong DATABASE_URL. Migration chỉ chạy theo lệnh, không tự synchronize hoặc sửa bảng khi service khởi động.

```powershell
npm ci
npm run migrate:payment
npm run db:check:payment
npm run dev:payment
# Terminal khác, nếu kiểm tra qua Gateway:
npm run dev:gateway
# Kiểm thử độc lập, tự tạo DB tạm và tự mở cổng:
npm run test:payment
```

Lệnh test chạy cả `modules/payments/payments.service.spec.ts` và bộ kiểm thử HTTP trong `scripts/test-payment.cjs`. `tsconfig.spec.json` biên dịch test vào `dist/payment-tests`; build ứng dụng thông thường loại trừ file `*.spec.ts`/`*.test.ts`.

Lệnh dev build rồi chạy một lần, chưa tự reload. Health `/health` là liveness. Chưa migrate thì service báo lỗi và dừng; cần MySQL truy cập được và đầy đủ token mới khởi động được.

Các lệnh `migrate:payment`, `db:check:payment` và `start:payment` đọc file `backend/services/payment-service/.env` bằng Node.js (yêu cầu Node hỗ trợ `process.loadEnvFile` và `--env-file`). Biến môi trường đã có của terminal được ưu tiên. `db:check:payment` kiểm tra kết nối, migration còn thiếu và hàng khóa ghi; không tạo dữ liệu nghiệp vụ. Lệnh migration tạo bảng trong schema đã tồn tại, không tạo database/user MySQL. Khi đổi mật khẩu trong URL, phải URL-encode riêng phần mật khẩu.

Sau khi gọi `POST /payments` bằng token INTERNAL, kiểm tra dữ liệu bằng MySQL Workbench:

```sql
USE xd_payment;
SELECT id, orderId, customerId, amount, method, status FROM payments ORDER BY createdAt DESC;
SELECT id, type, aggregateId, occurredAt FROM payment_events ORDER BY occurredAt DESC;
SELECT actorId, action, entityId, at FROM payment_audit ORDER BY at DESC;
```

Một lần tạo payment thành công lưu hồ sơ, sự kiện `payment.created` và audit trong cùng transaction. Các bảng khoản thu/attempt/refund chỉ có dữ liệu khi chạy nghiệp vụ tương ứng. Không cần gọi thêm thao tác lưu ở frontend.

## Hợp đồng API

Đường dẫn dưới đây là trực tiếp cổng 3009. API công khai qua Gateway thêm `/api`. Tất cả trừ health/IPN cần `Authorization: Bearer <token>`.

| Method | Route | Quyền | Body/nội dung |
| --- | --- | --- | --- |
| POST | `/payments` | INTERNAL, không qua Gateway | `{orderId,customerId,amount,method:"MOMO" hoặc "COD"}`; cùng orderId khác dữ liệu trả 409 |
| GET | `/payments` | CUSTOMER/OWNER/INTERNAL | CUSTOMER chỉ thấy đơn mình |
| GET | `/payments/:id` | CUSTOMER/OWNER/INTERNAL | Hồ sơ + attempts + collections + refunds |
| POST | `/payments/:id/attempts` | CUSTOMER/INTERNAL | `{requestId}` là khóa retry; giữ nguyên khi gửi lại |
| POST | `/payment-attempts/:id/query` | CUSTOMER/OWNER/INTERNAL | Truy vấn MoMo; mock không hỗ trợ |
| POST | `/payment-attempts/:id/simulate` | OWNER, chỉ mock | `{transactionId,resultCode:0}`; mã khác mô phỏng lỗi |
| POST | `/payments/:id/cancel` | INTERNAL, không qua Gateway | `{reason}`; khoản đã thu phải qua hoàn tiền |
| POST | `/webhooks/momo` | Chữ ký MoMo | IPN hợp lệ commit xong trả 204; không cần Bearer |
| GET/POST | `/refund-accounts` | CUSTOMER | POST `{bank,accountNumber,accountName}` |
| GET | `/refunds` | CUSTOMER/OWNER/INTERNAL | CUSTOMER chỉ thấy yêu cầu của mình |
| POST | `/refunds` | INTERNAL, không qua Gateway | `{caseId,collectionId,accountId,amount,reason}`; caseId là khóa retry |
| POST | `/refunds/:id/decision` | OWNER | `{approve:true hoặc false,reason}` |
| POST | `/refunds/:id/execute` | OWNER | `{}` thành công giả lập, `{fail:true}` thất bại giả lập; có thể retry FAILED |
| POST | `/payments/:id/cod-collection` | INTERNAL, không qua Gateway | `{reference,amount}`; reference là mã thu hộ duy nhất |
| POST | `/cod-settlements` | OWNER | `{collectionId,reference,fee,netAmount}` |
| GET | `/payment-reconciliation` | OWNER | Khoản muộn/dư, COD chưa chuyển, đối soát, audit |
| GET | `/internal/payment-events` | INTERNAL, không qua Gateway | Tối đa 100 sự kiện chưa ACK |
| POST | `/internal/payment-events/:id/ack` | INTERNAL, không qua Gateway | `{}`; ACK idempotent |

Đơn vị tiền: số nguyên VND dương; `fee/netAmount` cho phép 0. Không dùng số tiền do khách gửi để tạo nghĩa vụ thanh toán.

## Kịch bản demo bằng HTTP client

1. INTERNAL: `POST /payments` với `{"orderId":"order-demo-1","customerId":"customer-demo","amount":500000,"method":"MOMO"}` → lấy `id`.
2. CUSTOMER: `POST /payments/<id>/attempts` với `{"requestId":"checkout-demo-1"}` → lấy attempt `id`.
3. OWNER: `POST /payment-attempts/<attempt-id>/simulate` với `{"transactionId":"demo-tx-1","resultCode":0}` → lấy collection `id`. Gửi lại cùng body vẫn một khoản thu.
4. CUSTOMER: `POST /refund-accounts` với `{"bank":"Demo Bank","accountNumber":"123456789","accountName":"NGUYEN VAN A"}` → lấy account `id`.
5. INTERNAL: `POST /refunds` với `{"caseId":"return-demo-1","collectionId":"<collection-id>","accountId":"<account-id>","amount":200000,"reason":"Sales đã xác nhận kiểm hàng trả"}` → lấy refund `id`.
6. OWNER: `POST /refunds/<refund-id>/decision` với `{"approve":true,"reason":"Đồng ý hoàn sau kiểm tra"}`.
7. OWNER: `POST /refunds/<refund-id>/execute` với `{}` → `SUCCEEDED`, `simulated:true`, mã `SIMULATED-BANK-...`. Không chuyển tiền thật.
8. CUSTOMER xem lại `/payments/<id>` và `/refunds`; OWNER xem `/payment-reconciliation`.

Thử COD bằng đơn khác `method:"COD"`, INTERNAL ghi thu hộ, OWNER ghi đối soát. Phí đối soát là phí cửa hàng chịu, không tự đổi tổng tiền đơn.

## Chạy MoMo sandbox

Đặt `PAYMENT_PROVIDER=momo-sandbox` và điền `MOMO_PARTNER_CODE`, `MOMO_ACCESS_KEY`, `MOMO_SECRET_KEY`, `MOMO_IPN_URL`, `MOMO_REDIRECT_URL`. URL phải HTTPS. IPN trỏ tới Gateway công khai `/api/webhooks/momo`, redirect trỏ giao diện kết quả; trang này cần tự lấy trạng thái backend, chưa được tạo trong phần backend này.

MoMo `orderId` là attempt UUID, khác `orderId` của Sales. Tạo request có `autoCapture:true`, `captureWallet`, timeout 35 giây; Gateway chờ tối đa 40 giây. Timeout tạo thanh toán giữ attempt `UNKNOWN`, không kết luận đã thất bại. Worker mỗi phút kiểm tra hết hạn và truy vấn tối đa 10 attempt chưa rõ, lần lượt theo thời điểm truy vấn cũ nhất. Mốc 15 phút là hạn nghiệp vụ nội bộ, không đảm bảo MoMo ngừng nhận tiền tại cùng thời điểm; khoản thu khi hồ sơ đã hết hạn/hủy cần OWNER xử lý.

Chỉ kết quả thành công đã đối chiếu mới ghi khoản thu. Mã ủy quyền/chờ xử lý và mã chưa biết không được xem là đã thu. Không thử nghiệm tiền thật. Chưa xác minh sandbox thực tế khi chưa có khóa; test hiện xác minh request/IPN giả lập có chữ ký và hợp đồng HTTP nội bộ.

Kiểm thử bao gồm DTO, phân quyền/ownership, attempt đồng thời, callback lặp, khoản thu trùng/muộn, refund đồng thời không vượt khoản thu, OWNER duyệt, retry hoàn giả lập, đối soát COD, migration lặp lại, rollback dữ liệu tiền cùng outbox khi repository lỗi, và chữ ký MoMo. Đây là kiểm thử TypeORM trên SQL.js, chưa thay thế kiểm thử driver MySQL với tài khoản thực.

Nguồn kỹ thuật: [tạo thanh toán](https://developers.momo.vn/v3/docs/payment/api/wallet/onetime/), [IPN](https://developers.momo.vn/v3/docs/payment/api/result-handling/notification/), [truy vấn](https://developers.momo.vn/v3/docs/payment/api/payment-api/query/).

## Nối với service khác

Sales hiện vẫn tạo đơn demo trong RAM và chưa tự gọi Payment. Cần bổ sung client Sales gọi tạo payment bằng token INTERNAL, trả paymentId cho frontend; khi hủy thì gọi cancel. Sales phải kiểm tra điều kiện hoàn/kiểm kho và tính số tiền trước khi gửi `/refunds`.

Shipping gọi `/payments/:id/cod-collection` sau khi xác nhận thu hộ; không dùng thao tác OWNER trên giao diện để giả là đối tác đã thu tiền.

Outbox hiện là **pull/ACK**, chưa có push tự động: một consumer tích hợp lấy `/internal/payment-events`, xử lý idempotent theo event `id`, commit bền vững rồi ACK. Nếu cần cả Sales và Reporting, consumer này phải phân phối bền vững cho cả hai trước ACK; chưa hỗ trợ cursor riêng nhiều subscriber. Event gồm `id,type,aggregateId,occurredAt,payload`. Các loại chính: `payment.paid`, `payment.expired`, `payment.cancelled`, `payment.review_required`, `refund.requested/approved/rejected/succeeded/failed`, `cod.settled`.

`payment.expired` là yêu cầu Sales xử lý theo workflow, không trực tiếp nhả kho. Refund không đổi trạng thái PAID thành chưa thanh toán: lịch sử thu và lịch sử hoàn là hai dữ liệu riêng.
