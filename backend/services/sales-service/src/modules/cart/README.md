# Module cart

Dịch vụ sở hữu: sales. Phụ trách: Người 4.

Triển khai controller, service, module; DTO, entities và repositories theo nhu cầu. Đăng ký module vào AppModule khi có implementation. Thư mục mẫu không đồng nghĩa API đã được triển khai. Xem docs/02, docs/05, docs/06 và docs/08 cho nghiệp vụ, quyền, dữ liệu và hợp đồng.


## 1. Các chức năng cần thực hiện theo từng Module

| Module | Mã yêu cầu | Endpoints (`/api/v1`) | Nghiệp vụ cốt lõi cần hoàn thiện |
| --- | --- | --- | --- |
| **`cart`** | `CART01` | `GET /cart`, `PUT /cart/items/:productId`, `DELETE /cart/items/:productId` | Lưu giỏ theo `customer_id`, không giữ kho; kiểm tra số lượng thập phân (`scale 3`) và bội số `quantity_step` từ Catalog; làm giàu giá/trạng thái bán mới nhất khi đọc giỏ. |
| **`coupons`** | `PROMO01` | `GET /coupons`, `POST /coupons`, `PATCH /coupons/:id` | Chỉ `OWNER` quản lý; chuẩn hóa mã uppercase; kiểm tra hiệu lực, mức đơn tối thiểu (chỉ tính trên hàng nguyên giá), tổng lượt và lượt/khách; hỗ trợ `RESERVED` → `COMMITTED` (khi duyệt đơn) hoặc `RELEASED` (khi hủy/hết hạn trước duyệt) trong transaction. |
| **`checkout`** | `ORD01`, `PROMO01` | `POST /checkout/quotes` | Gọi Catalog xác thực giá/khuyến mãi và Shipping lấy phí giao (`SHIPPING_QUOTE_UNAVAILABLE` nếu lỗi, không dùng phí 0 giả); tính giảm coupon và phân bổ **largest-remainder** theo từng dòng nguyên giá; lưu snapshot + `cart_hash` với TTL (15 phút). |
| **`orders`** | `ORD01`, `ORD02`, `ORD03`, `RET01` | `POST /orders`, `GET /orders`, `GET /orders/:id`, `POST /orders/:id/acceptance`, `GET /management/orders`, `POST /management/orders/:id/confirm`, `/prepare`, `/ready`, `/handover` | Tạo đơn từ `quoteId` (khóa `consumed_order_id` chống tạo 2 đơn) bắt buộc `Idempotency-Key`; `CUSTOMER` chỉ xem/thao tác đơn của mình; `OWNER` xác nhận/từ chối đơn (không sửa giá/hàng); `WAREHOUSE` chuyển `PREPARING` → `READY_TO_SHIP` → `HANDOVER_PENDING`; ghi `order_status_history` append-only và kiểm tra `expectedVersion`. |
| **`cancellations`** | `ORD04` | `POST /orders/:id/cancellation-requests`, `POST /management/cancellation-requests/:id/approve`, `/reject` | Chỉ cho phép 1 yêu cầu hủy active/đơn (`active_flag`); chặn sau bàn giao (`ORDER_ALREADY_HANDED_OVER`); kích hoạt giải phóng giữ hàng (`Inventory`), nhả coupon (`RELEASED`) và hoàn tiền (`Payment`) nếu đã thanh toán online. |
| **`returns`** | `RET01` | `POST /orders/:id/return-requests`, `POST /management/return-requests/:id/approve`, `/reject`, `/inspection`, `/finalize-refund` | Mở case trong cửa sổ 120 giờ (`acceptance_deadline`) gắn `conversation_id`, tạm dừng auto-complete; `OWNER` duyệt số lượng & lưu `return_decisions`; `WAREHOUSE` ghi biên bản kiểm hàng (`received_good`, `received_damaged`, `missing`); tính trần hoàn tiền dựa trên `line_payable` đã phân bổ coupon; gọi Payment tạo refund và Shipping tạo reverse shipment. |
| **`workflows`** | `ORD01`, `RET01`, `OPS01` | Worker nội bộ & `POST /internal/v1/events` | `OutboxRelayWorker` đẩy sự kiện/command bền vững (có retry + `lease_until`); `Inbox` chống xử lý trùng sự kiện từ Payment/Shipping/Inventory; `DeadlineMonitorWorker` tự hết hạn thanh toán online, hết hạn xác nhận COD, và tự chuyển `COMPLETED` sau 5 ngày nếu không có case tranh chấp active. |

---

## 2. Các bộ Unit Test cần chuẩn bị (Jest)

Tập trung viết Unit Test cô lập (mock `Repository`, `DataSource`, và các HTTP Client nội bộ) cho những điểm dễ sai sót về tiền tệ, đồng thời và phân quyền:

### A. Tiện ích tính tiền & phân bổ (`money-math.util.spec.ts`)

* **Nhân số lượng thập phân:** Kiểm tra `multiplyQtyAndPrice('1.500', '240000')` = `360000n`; kiểm tra làm tròn `ROUND_HALF_UP` với số lẻ `.5` (vd `0.005` đơn vị hoặc phần trăm lẻ 0.5 đồng).
* **Tính giảm phần trăm có trần:** Kiểm tra `calcPercentDiscount` khi tiền giảm vượt `maxDiscount` (bị chặn ở trần) và khi `FIXED` vượt `eligibleSubtotal` (bị chặn bằng `eligibleSubtotal`).
* **Phân bổ Largest-Remainder:**
* Tổng `allocated_coupon_discount` của mọi dòng luôn **bằng chính xác** `totalDiscount` (không thất thoát 1 đồng).
* Trường hợp phần dư bằng nhau (vd chia 10.000 cho 3 dòng bằng giá nhau): kiểm tra tie-break ổn định theo `lineId` tăng dần.
* Dòng có `isPromotedItem = true` luôn nhận phân bổ bằng `0n`.



### B. Mã giảm giá (`coupons.service.spec.ts`)

* **Đủ điều kiện (`evaluateForQuote`):** Áp dụng thành công mã `PERCENT` và `FIXED` khi đơn có cả hàng khuyến mãi lẫn hàng nguyên giá (chỉ tính trên phần nguyên giá).
* **Từ chối không đủ điều kiện (`422 COUPON_INELIGIBLE`):**
* Giỏ chỉ toàn hàng đã khuyến mãi (`eligibleSubtotal = 0`).
* Tổng hàng nguyên giá nhỏ hơn `minEligibleSubtotal`.
* Mã đang `INACTIVE`, chưa tới `startsAt`, hoặc đã quá `endsAt`.


* **Giới hạn lượt dùng (`422 COUPON_LIMIT_REACHED`):**
* `reservedCount + committedCount >= totalLimit` (bảo vệ lượt cuối khi đang có đơn `RESERVED`).
* Khách đã đạt `perCustomerLimit` trong `coupon_customer_counters`.


* **Optimistic Locking (`409 VERSION_CONFLICT`):** Cập nhật trạng thái coupon với `expectedVersion` cũ bị từ chối.

### C. Giỏ hàng (`cart.service.spec.ts`)

* **Tạo/cập nhật item:** Tự tạo `CartEntity` nếu khách chưa có giỏ; cập nhật `quantity` định dạng đúng 3 chữ số thập phân (`1.500`).
* **Dữ liệu đầu vào sai (`400`):** Số lượng `<= 0`, số âm, chuỗi không hợp lệ (`"abc"`), hoặc quá 3 chữ số thập phân (`"1.2345"`).
* **Xóa item không tồn tại (`404`):** Trả `NotFoundException` khi xóa `productId` không có trong giỏ.

### D. Báo giá & Tạo đơn (`checkout.service.spec.ts`, `orders.service.spec.ts`)

* **Quote hết hạn / đổi giá:** Tạo đơn từ quote quá `expiresAt` trả `422 QUOTE_EXPIRED`; giá Catalog đổi so với snapshot trả `409 QUOTE_CHANGED`.
* **Chống tạo trùng đơn:**
* Gửi 2 request cùng `Idempotency-Key` + cùng payload → trả cùng kết quả, không insert lần 2.
* Cùng `Idempotency-Key` + khác payload → trả `409 IDEMPOTENCY_CONFLICT`.
* Khác `Idempotency-Key` nhưng dùng lại cùng `quoteId` đã có `consumed_order_id` → từ chối tạo đơn thứ 2.


* **Kiểm tra Ownership (`ORD03`):** `CUSTOMER` A gọi `GET /orders/:id` hoặc `POST /orders/:id/acceptance` với đơn của `CUSTOMER` B → trả `404` (không lộ sự tồn tại của đơn).
* **State Machine chuyển trạng thái:** Chặn chuyển sai luồng (vd từ `AWAITING_PAYMENT` nhảy thẳng sang `PREPARING`, hoặc `CONFIRM` đơn đã `CANCELLED` → `409 ORDER_STATE_CONFLICT`).

### E. Hủy đơn & Trả hàng 5 ngày (`cancellations.service.spec.ts`, `returns.service.spec.ts`)

* **Chặn hủy sau bàn giao:** Đơn ở trạng thái `SHIPPING` hoặc `HANDOVER_PENDING` gọi hủy → trả `409 ORDER_ALREADY_HANDED_OVER`.
* **Chặn mở trùng yêu cầu:** Đơn đã có 1 yêu cầu hủy hoặc 1 case trả hàng active → từ chối tạo thêm.
* **Cửa sổ 120 giờ (`RET01`):**
* Mở case trả hàng sau `acceptance_deadline` → trả `422 RETURN_NOT_ELIGIBLE`.
* Khách xác nhận nhận hàng (`POST /orders/:id/acceptance`) khi đang có case trả active → bị chặn (`409`).


* **Trần hoàn tiền một phần:** Mua hàng B giá 100.000đ, được phân bổ coupon 10.000đ (`line_payable = 90.000đ`) → `finalize-refund` kiểm tra số tiền hoàn tối đa là `90.000đ`, vượt trần trả `422 REFUND_LIMIT_EXCEEDED`.

### F. Phân quyền (`roles.guard.spec.ts`)

* Kiểm tra ma trận quyền: `CUSTOMER` gọi `POST /coupons` hoặc `POST /management/orders/:id/confirm` → `403 Forbidden`; `ADMIN` gọi endpoint nghiệp vụ của `OWNER` → `403 Forbidden`; `WAREHOUSE` không được duyệt hủy hoặc duyệt hoàn tiền.