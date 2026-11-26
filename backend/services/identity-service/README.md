# identity service

Cổng mặc định: 3001.

Hướng dẫn cài MySQL, cấu hình `.env`, chạy migration, bootstrap ADMIN và gọi API: [RUNBOOK.md](RUNBOOK.md).

Trước lần chạy đầu, provision MySQL, tạo `.env`, thay placeholder secrets và chạy migration theo [RUNBOOK.md](RUNBOOK.md). Sau đó, từ thư mục gốc chạy:

```powershell
npm run dev:identity
```

Build riêng: `npm run build:identity`. Chạy bản đã build: `npm run start:identity`. Health: GET http://127.0.0.1:3001/health (liveness, chưa kiểm tra DB).

Database/schema: `xd_identity`. Identity dùng TypeORM + mysql2, `synchronize=false`; database/schema và DB user phải được provision sẵn, migration không tự chạy khi service khởi động.

Sau khi cấu hình `DATABASE_URL` trong `.env`, build và chạy migration:

```powershell
npm run build:identity
npm run migration:run:identity
```

`ACCESS_TOKEN_SECRET` phải là chuỗi ngẫu nhiên tối thiểu 32 byte. Access token sống 15 phút; refresh session sống 7 ngày. Gateway dùng secret riêng `GATEWAY_ASSERTION_SECRET` để ký assertion danh tính đã được Identity kiểm tra. `BOOTSTRAP_ADMIN_EMAIL` và `BOOTSTRAP_ADMIN_PASSWORD` là tùy chọn, nhưng phải đặt cùng nhau; nếu cấu hình, tài khoản đầu tiên được tạo với quyền ADMIN và phải đổi mật khẩu khi đăng nhập. Nếu email đó đã thuộc tài khoản không phải ADMIN, bootstrap sẽ dừng thay vì nâng quyền.

Đăng ký công khai chỉ tạo CUSTOMER. ADMIN tạo OWNER, OWNER tạo WAREHOUSE; tài khoản được kích hoạt ngay với mật khẩu tạm và bắt đổi mật khẩu ở lần đăng nhập đầu. Khi khóa tài khoản, session bị thu hồi để request tiếp theo không còn được chấp nhận.

Chỉ các module có controller đã đăng ký mới có API hoạt động. Không coi các README module là tính năng đã hoàn tất. Hướng dẫn chung: docs/11-huong-dan-phat-trien-nhom.md.
