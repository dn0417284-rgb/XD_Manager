# XD Manager trên Aiven, Render và Vercel

Triển khai từ nhánh `feat/integration`. Dùng Node.js 24 và chạy `npm ci --include=dev` từ thư mục gốc khi chuẩn bị cục bộ.

## Aiven MySQL

Lưu URI dạng `mysql://avnadmin:password@host:port/defaultdb?ssl-mode=REQUIRED` vào biến bí mật `AIVEN_MYSQL_URI`. Mã hóa ký tự đặc biệt trong mật khẩu theo URL. Tài khoản cần quyền tạo database, bảng, khóa ngoại và view. Cho phép kết nối từ môi trường chạy migration và Render trong cấu hình mạng Aiven.

- Chạy `npm run cloud:migrate` để build backend, tạo 10 schema, chạy migration tuần tự và thêm dữ liệu mẫu. Seed tạo một tài khoản vô hiệu hóa và một đơn hàng đã thanh toán, có ảnh hưởng tới báo cáo. Chạy lại giữ nguyên các bản ghi đã có cùng khóa.
- Đặt `CLOUD_SEED=false` để chỉ chạy migration. Render đặt giá trị này mặc định. Để tạo dữ liệu demo trên Render, đặt `CLOUD_SEED=true` cho lần triển khai đầu rồi chuyển lại. Tắt seed không xóa dữ liệu cũ.
- Kết nối cloud bắt buộc TLS. Theo cấu hình yêu cầu, `rejectUnauthorized: false` bỏ kiểm tra chứng chỉ máy chủ. Nên dùng CA của Aiven và bật xác minh trước khi lưu dữ liệu nhạy cảm.
- Reporting có migration cho bảng và view của `database/reporting-service.sql`. API báo cáo vẫn tổng hợp dữ liệu qua HTTP từ các service.

## Render

Tạo Blueprint từ `render.yaml` ở gốc repo, chọn nhánh trên và điền `AIVEN_MYSQL_URI`. Cấu hình dùng gói Standard trả phí, chạy migration trước deploy và sinh ba secret dùng chung. Khi chạy thủ công cần đặt `ACCESS_TOKEN_SECRET`, `INTERNAL_SHARED_SECRET`, `GATEWAY_ASSERTION_SECRET` riêng biệt, mỗi giá trị ngẫu nhiên ít nhất 32 byte.

Sau build và migration, `npm run start:prod` mở gateway tại `0.0.0.0:$PORT` (mặc định 3000). Mười service dùng loopback 3001–3010, chatbot dùng 3011. Kiểm tra `/health` và `/api/products` trên URL Render. Theo dõi RAM của 12 tiến trình Node con và hạn mức kết nối MySQL. `DB_POOL_SIZE` mặc định bằng 2 cho mỗi service dùng DB khi chạy production.

- Đặt đồng thời `BOOTSTRAP_ADMIN_EMAIL` và `BOOTSTRAP_ADMIN_PASSWORD` nếu cần tạo quản trị viên.
- Cấu hình `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` cho OTP. Nếu dùng Google, đặt `GOOGLE_CLIENT_ID` khớp frontend và đăng ký các origin Vercel.
- Payment mặc định dùng mock. Chatbot cần khóa của nhà cung cấp để dùng AI. Lưu ảnh chat riêng tư hiện bị vô hiệu hóa trong production theo mã nguồn customer-service.

## Vercel

Tạo hai project cùng repo, đặt Production Branch là `feat/integration`. Chọn Root Directory lần lượt là `frontend/storefront` và `frontend/admin-portal`. Bật **Include source files outside of the Root Directory in the Build Step** để truy cập Angular workspace và mã dùng chung. Chọn Node.js 24 và Framework Preset Other.

Thay `https://xd-manager-api.onrender.com` bằng origin Render thực tế trong từng `vercel.json`, giữ đuôi `/api/:path*`. Build tự lấy origin này cho Socket.IO. Kiểm tra tải lại một đường dẫn Angular, gọi `/api/products`, đăng nhập và làm mới phiên trên từng domain.

Mặc định HTTP đi qua rewrite cùng origin để giữ cookie refresh `SameSite=Lax`. Có thể đặt `window.__XD_API_BASE_URL__ = 'https://xd-manager-api.onrender.com'` trước khi Angular khởi động trong `src/index.html` để gọi trực tiếp cả HTTP và chat. Chỉ truyền origin tin cậy, không thêm `/api`. Khi gọi trực tiếp khác site, trình duyệt có thể chặn cookie refresh. Gateway cho phép HTTPS trên các subdomain Vercel và localhost, nên thu hẹp danh sách origin khi đã chốt domain.
