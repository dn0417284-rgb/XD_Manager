# XD Manager trên Aiven, Render và Vercel

Triển khai từ nhánh `feat/integration`. Dùng Node.js 24 và chạy `npm ci --include=dev` từ thư mục gốc khi chuẩn bị cục bộ.

## Aiven MySQL

Lưu URI dạng `mysql://avnadmin:password@host:port/defaultdb?ssl-mode=REQUIRED` vào biến bí mật `AIVEN_MYSQL_URI`. Mã hóa ký tự đặc biệt trong mật khẩu theo URL. Tài khoản cần quyền tạo database, bảng, khóa ngoại và view. Cho phép kết nối từ môi trường chạy migration và Render trong cấu hình mạng Aiven.

- Chạy `npm run cloud:migrate` để build backend, tạo 10 schema, chạy migration tuần tự và thêm dữ liệu mẫu. Seed tạo một tài khoản vô hiệu hóa và một đơn hàng đã thanh toán, có ảnh hưởng tới báo cáo. Chạy lại giữ nguyên các bản ghi đã có cùng khóa.
- Chạy `node --env-file=.env scripts/cloud-setup-db.cjs --materials` sau khi build với `CLOUD_SEED=false` để nạp 13 vật liệu mà không tạo đơn mẫu. Script giữ giá và số lượng đã có, bổ sung thông tin cho XM01 nếu vẫn là sản phẩm mẫu ban đầu. Bỏ `--materials` để chỉ chạy migration như cấu hình Render mặc định.
- Khi cần đặt lại mật khẩu cho `admin@example.test`, truyền `CLOUD_ADMIN_RESET_PASSWORD` riêng cho một lần chạy script. Không lưu biến này trên Render. Script dùng scrypt của identity-service, thu hồi phiên cũ và đánh dấu cần đổi mật khẩu. Nếu chưa có tài khoản, script tạo quản trị viên. Nếu email thuộc tài khoản khác quyền, script dừng.
- Kết nối cloud bắt buộc TLS. Theo cấu hình yêu cầu, `rejectUnauthorized: false` bỏ kiểm tra chứng chỉ máy chủ. Nên dùng CA của Aiven và bật xác minh trước khi lưu dữ liệu nhạy cảm.
- Reporting có migration cho bảng và view của `database/reporting-service.sql`. API báo cáo vẫn tổng hợp dữ liệu qua HTTP từ các service.

## Render

Đặt `GEMINI_API_KEY` trong Environment của web service trên Render hoặc trong `backend/services/chatbot-service/.env` khi chạy riêng từng service. Mặc định `GEMINI_MODEL=gemini-2.5-flash`. Khi bật Gemini, chatbot gửi lịch sử hội thoại và dữ liệu theo quyền người hỏi tới Google. Không đưa khóa vào frontend hay Git.

Tạo Blueprint từ `render.yaml` ở gốc repo, chọn nhánh trên và điền `AIVEN_MYSQL_URI`. Cấu hình dùng gói Standard trả phí, chạy migration trước deploy và sinh ba secret dùng chung. Khi chạy thủ công cần đặt `ACCESS_TOKEN_SECRET`, `INTERNAL_SHARED_SECRET`, `GATEWAY_ASSERTION_SECRET` riêng biệt, mỗi giá trị ngẫu nhiên ít nhất 32 byte.

Sau build và migration, `npm run start:prod` mở gateway tại `0.0.0.0:$PORT` (mặc định 10000). Mười service dùng loopback 3001–3010, chatbot dùng 3011. Kiểm tra `/health` và `/api/products` trên URL Render. Gateway và các service chạy chung một tiến trình Node. Nếu thiếu `GATEWAY_ASSERTION_SECRET` hợp lệ, launcher tạo khóa ngẫu nhiên riêng cho tiến trình này và ghi cảnh báo. Khi chạy các service riêng, cần cấu hình cùng khóa cho chúng. `DB_POOL_SIZE` mặc định bằng 2 cho mỗi service dùng DB khi chạy production.

- Đặt đồng thời `BOOTSTRAP_ADMIN_EMAIL` và `BOOTSTRAP_ADMIN_PASSWORD` nếu cần tạo quản trị viên.
- Để gửi OTP qua Google Apps Script, đặt `GOOGLE_SCRIPT_MAIL_URL=https://script.google.com/macros/s/<deployment-id>/exec` cho identity-service. Web App nhận POST JSON gồm `to`, `subject`, `html`, `text` và cần trả HTTP 2xx kèm `{"success":true}` hoặc văn bản `OK` sau khi gửi thành công. Khi đã đặt URL, dịch vụ chỉ dùng Web App và không cần cấu hình SMTP.
- Nếu bỏ trống `GOOGLE_SCRIPT_MAIL_URL`, dùng Resend hoặc cấu hình `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` cho OTP. Nếu dùng đăng nhập Google, đặt `GOOGLE_CLIENT_ID` khớp frontend và đăng ký các origin Vercel.
- Khi cổng SMTP bị chặn, đặt `RESEND_API_KEY` và `SMTP_FROM` thuộc tên miền đã xác minh trên Resend để gửi qua HTTPS. Khi có khóa, dịch vụ ưu tiên HTTPS. Nếu dùng SMTP cổng 465, dịch vụ thử lại bằng STARTTLS trên cổng 587 khi lỗi. Gửi thất bại trả 503 và người dùng cần yêu cầu mã mới.
- Chatbot cần khóa của nhà cung cấp để dùng AI. Lưu ảnh chat riêng tư hiện bị vô hiệu hóa trong production theo mã nguồn customer-service.

### Thanh toán MoMo Sandbox trên Render

Đặt `PAYMENT_PROVIDER=momo-sandbox` và nhập `MOMO_PARTNER_CODE`, `MOMO_ACCESS_KEY`, `MOMO_SECRET_KEY` của cùng tài khoản thử nghiệm trong Environment của Render. Đặt `MOMO_IPN_URL=https://xd-manager.onrender.com/api/webhooks/momo` và `MOMO_REDIRECT_URL=https://<tên-miền-storefront>/payment-result`. Dùng đúng tên miền cửa hàng nơi khách đã đăng nhập. Launcher không đọc file `.env` của từng service.

Trên Render, `MOMO_PROXY_URL` có thể trỏ tới bất kỳ relay HTTP hoặc HTTPS nào bạn kiểm soát, kể cả Cloudflare Tunnel, ngrok và Google Apps Script. Ưu tiên HTTPS khi truyền qua Internet. Relay nhận POST JSON `{ "url": "...", "payload": {...} }` và trả nguyên JSON phản hồi MoMo. Chỉ cho phép hai đích `https://test-payment.momo.vn/v2/gateway/api/create` và `https://test-payment.momo.vn/v2/gateway/api/query`. Không gửi khóa bí mật tới relay. Nếu bỏ trống hoặc URL sai định dạng, Payment gọi trực tiếp. Trường `via` trong log lỗi có giá trị `proxy` hoặc `direct`. Hoàn tiền vẫn gọi trực tiếp và IPN vẫn đi về Gateway.

### Bật đường hầm từ Admin Portal

Render chạy migration tạo bảng `xd_payment.payment_relay` trong bước pre-deploy. Khi chạy local, kiểm tra `DATABASE_URL` trỏ đúng cơ sở dữ liệu thử nghiệm rồi chạy `npm run migrate:payment`. Giữ `PAYMENT_PROVIDER=momo-sandbox`.

1. Trên Windows dùng Node.js 24 và npm. Đặt `INTERNAL_SHARED_SECRET` trùng với Render trong môi trường Windows hoặc `backend/services/payment-service/.env`. Chỉ cài trên máy tin cậy. Script đọc riêng khóa này để ký đăng ký, không gửi khóa gốc. Đồng bộ đồng hồ Windows.
2. Chạy `bat-momo-relay.bat` hoặc `node momo-vn-relay.cjs`. Script mở relay tại 127.0.0.1:8787 và Cloudflare Quick Tunnel, sau đó đăng ký URL qua `POST https://xd-manager.onrender.com/api/v1/admin/payment-relay/register`. Khi máy chủ chưa sẵn sàng, script thử lại sau 15 giây. Không chạy hai bản cùng lúc.
3. Vào **ADMIN → Cài đặt**. Khi cầu nối đã sẵn sàng, bấm **Kích hoạt cổng MoMo thật**. Muốn tắt, chọn **Chuyển sang cổng mô phỏng dự phòng**. Đường dẫn được giữ lại cho lần bật tiếp theo. Mỗi lần đổi tunnel, đăng ký mới giữ nguyên lựa chọn bật/tắt.

Để tự chạy thu nhỏ khi đăng nhập Windows, mở PowerShell ở thư mục dự án và chạy `.\momo-relay-startup.ps1 -Action Install`. Gỡ bằng `.\momo-relay-startup.ps1 -Action Remove`. Gỡ lối tắt không đóng tiến trình đang chạy. Đóng cửa sổ relay hoặc nhấn Ctrl+C để dừng tunnel.

GET của ADMIN kiểm tra chữ ký phản hồi từ `/health` trên tunnel mỗi lần tải trạng thái. Đây là kiểm tra kết nối đến máy Windows. MoMo vẫn có thể bảo trì. Cấu hình lưu trong MySQL được ưu tiên hơn biến môi trường. Tắt relay chuyển các phiên mới sang mô phỏng và giữ truy vấn trực tiếp cùng IPN cho các giao dịch cũ. Chỉ sử dụng với MoMo Sandbox.

Worker dừng truy vấn sau 15 phút, đánh dấu lần thử còn treo là `FAILED` và thanh toán quá hạn là `EXPIRED`. Lỗi truy vấn không tạo phiên mô phỏng mới.

Nếu thiếu `PAYMENT_PROVIDER`, Single Process chọn sandbox khi có đủ năm biến MoMo, mặc định còn lại là `mock`. Kiểm tra dòng `Payment provider:` khi khởi động. Sales gọi Payment bằng `INTERNAL_SHARED_SECRET`. Không cần đặt `PAYMENT_CUSTOMER_TOKENS` hoặc `PAYMENT_INTERNAL_TOKEN`.

Khi tạo phiên thất bại, tìm `MoMo sandbox request failed` hoặc `MoMo create rejected` trong log theo mã lần thử. Kiểm tra mã lỗi mạng, HTTP và `resultCode`. Khi khách quay lại với `resultCode=0`, storefront yêu cầu Payment truy vấn MoMo nếu giao dịch còn chờ. Phiên do MoMo cấp chỉ được ghi nhận `PAID` qua truy vấn hoặc IPN có chữ ký hợp lệ.

Trong `momo-sandbox`, nếu yêu cầu tạo phiên `payWithCC` bị chặn IP, gặp lỗi mạng, quá 10 giây hoặc cổng bảo trì, Payment ghi log `MoMo sandbox fallback` và trả đường dẫn cùng origin `/momo-sandbox-gateway`. Khách sở hữu đơn có thể xác nhận thanh toán mô phỏng (mã thu `MOMO:SANDBOX:…`) hoặc hủy phiên để thanh toán lại. Phiên này không truy vấn MoMo và không thu tiền thật. Chỉ dùng cấu hình này cho môi trường thử nghiệm vì trạng thái `PAID` vẫn kích hoạt nghiệp vụ đơn hàng.

## Vercel

Tạo hai project cùng repo, đặt Production Branch là `feat/integration`. Chọn Root Directory lần lượt là `frontend/storefront` và `frontend/admin-portal`. Bật **Include source files outside of the Root Directory in the Build Step** để truy cập Angular workspace và mã dùng chung. Chọn Node.js 24 và Framework Preset Other.

Hai file `vercel.json` chuyển tiếp `/api/:path*` đến `https://xd-manager.onrender.com/api/:path*` trước quy tắc trả về `/index.html` cho Angular. Build tự lấy origin này cho Socket.IO. Kiểm tra tải lại một đường dẫn Angular, gọi `/api/products`, đăng nhập và làm mới phiên trên từng domain.

Trên Vercel, để trống `window.__XD_API_BASE_URL__` để HTTP đi qua rewrite cùng origin và giữ cookie refresh `SameSite=Lax`. Trong production, gateway cho phép CORS từ các subdomain HTTPS của `vercel.app`. Nên thu hẹp danh sách origin khi đã chốt domain.
