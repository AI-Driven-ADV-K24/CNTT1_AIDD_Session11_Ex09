# Bài làm Ex09: Bổ sung test giữ hành vi rồi tách `server/bookings.js`

## 1. Các hành vi API trong `server/index.js` mà bộ test ban đầu chưa canh

Bộ test gốc `tests/booking-basics.test.js` có 9 test (`evidence/01-baseline-test.txt`), nhưng bỏ trống nhiều hành vi quan trọng dễ hỏng khi tách phần xử lý lịch đặt sang `server/bookings.js`:

| STT | Endpoint | Hành vi chưa được canh | Rủi ro khi tách sang `server/bookings.js` |
|---|---|---|---|
| 1 | `GET /api/bookings?owner=...` | Lọc theo `owner`, giữ đủ 10 trường JSON (`id`, `roomId`, `roomName`, `owner`, `title`, `date`, `startTime`, `endTime`, `status`, `seriesId`) từ `JOIN rooms`, và sắp xếp `date ASC, start_time ASC, id ASC`. | Quên `WHERE b.owner = ?`, thiếu `JOIN rooms` làm mất `roomName`, lệch alias camelCase, hoặc mất thứ tự sắp xếp. |
| 2 | `POST /api/bookings` (`repeatWeekly: true`) | Trùng một phần tuần với `skipConflicts: true` (chỉ lưu các tuần trống với cùng `seriesId`, trả `201` đủ `ok`, `createdCount`, `seriesId`, `dates`) và trùng toàn bộ tuần (trả `409` kể cả khi `skipConflicts: true`). | Đảo thứ tự kiểm `availableDates.length === 0` với `skipConflicts`, mất `seriesId` hoặc lưu nhầm ngày trùng. |
| 3 | `POST /api/bookings` (validation & slot đã hủy) | Validate `weeks` phải là số nguyên `2..12` (trả `400`), và cho phép đặt đè lên khung giờ của lịch đã `cancelled`. | Rơi điều kiện kiểm `weeks` hoặc quên lọc `status = 'booked'` trong truy vấn kiểm trùng. |
| 4 | `PATCH` / `POST /api/bookings/:id/cancel` | Hủy `scope: 'following'` từ buổi giữa chuỗi (giữ nguyên buổi trước `existing.date`), chuỗi hỗn hợp (chỉ hủy buổi chưa bắt đầu), trả đúng `cancelledIds`, và nhận cả `POST` không có body (mặc định `single`). | Mất `date >= ?` (hủy ngược quá khứ), lỗi `JSON.parse` khi body rỗng, mất hỗ trợ method `POST`, hoặc trả sai `cancelledIds`. |
| 5 | `GET /api/rooms?date=...` | Trả `bookedSlots` sắp xếp tăng dần theo `startTime`, chỉ tính lịch `status = 'booked'` (bỏ lịch đã hủy). | Quên lọc `status = 'booked'` khiến phòng vẫn hiện kín sau khi hủy lịch. |
| 6 | Fallback `/api/*` & `GET /api/health` | Route `/api/...` không tồn tại hoặc sai method trả JSON `404` `{ error: 'Không tìm thấy' }`. | Nếu handler tách trả sai trạng thái matched, request `/api/*` có thể rơi xuống `serveFrontend`. |

### Kiểm chứng lỗ hổng trước khi viết test mới
- **Thử làm hỏng:** Sửa dòng `const owner = url.searchParams.get('owner');` trong `server/index.js` thành `const owner = null;` (vô hiệu hóa hoàn toàn bộ lọc `?owner=`).
- **Kết quả chạy `npm test`:** Toàn bộ **9/9 test cũ vẫn XANH** (`# tests 9, # pass 9, # fail 0`, mã thoát `0`) — chứng minh bộ test ban đầu không bắt được lỗi này.
- **Khôi phục:** Chạy `git restore server/index.js`.

---

## 2. Bổ sung test giữ hành vi và thử làm hỏng từng chỗ trước khi tách

Đã thêm tệp `tests/bookings-characterization.test.js` gồm **8 test** phủ đủ 5 nhóm hành vi trọng yếu (commit riêng `a9a1aa9`, chạy `npm test` xanh ngay **17/17**, lưu tại `evidence/02-characterization-tests.txt`).

Để chắc chắn các test xanh ngay này thật sự canh được quy tắc, đã lần lượt làm hỏng 4 chỗ độc lập trong `server/index.js` rồi khôi phục sau mỗi lần:

| STT | Chỗ làm hỏng trong `server/index.js` | Kết quả `npm test` | Test bị đỏ |
|---|---|---|---|
| 1 | Đổi `const owner = url.searchParams.get('owner');` thành `const owner = null;` | **Đỏ** (`16 pass, 1 fail`) | `not ok 10 - GET /api/bookings?owner=... lọc đúng chủ sở hữu, đủ trường và đúng thứ tự` |
| 2 | Bỏ `&& !skipConflicts` ở nhánh kiểm trùng một phần tuần | **Đỏ** (`15 pass, 2 fail`) | `not ok 11 - POST /api/bookings lặp với skipConflicts: true...`, `not ok 15 - PATCH .../cancel scope following trên chuỗi hỗn hợp...` |
| 3 | Bỏ điều kiện `AND date >= ?` trong câu SQL hủy `scope: 'following'` | **Đỏ** (`16 pass, 1 fail`) | `not ok 14 - PATCH /api/bookings/:id/cancel scope following từ buổi 2 chỉ hủy buổi 2 và 3` |
| 4 | Bỏ `AND status = 'booked'` trong truy vấn `bookedSlots` của `GET /api/rooms` | **Đỏ** (`16 pass, 1 fail`) | `not ok 17 - GET /api/rooms?date=... trả bookedSlots tăng dần theo startTime và bỏ qua lịch đã hủy` |

---

## 3. Tách `server/bookings.js` và đối chiếu không sửa test

- **Commit tách tệp:** `d6e44ed` (`Refactor: extract booking handlers into server/bookings.js`).
- **`git status` trước khi commit:** Chỉ có `M server/index.js` và `?? server/bookings.js`.
- **`git diff --stat`:**
  - `server/bookings.js`: `+205` dòng (chứa `getCurrentLocalDateTime`, `isBookingNotStarted`, `listBookings`, `createBooking`, `createRecurringBookings`, `cancelBooking`, `handleBookingRequest`).
  - `server/index.js`: `+3 / -158` dòng (rút gọn từ 256 dòng xuống 101 dòng, chỉ giữ khởi tạo server, phục vụ frontend, `/api/health`, `/api/rooms`, gọi `handleBookingRequest` và fallback `404`).
- **`git diff --stat -- tests`:** **Trống hoàn toàn** (không chỉnh sửa bất kỳ dòng nào trong `tests/`).
- **Kết quả `npm test` sau khi tách:** `# tests 17`, `# pass 17`, `# fail 0` (`evidence/03-after-extract-test.txt`).

---

## 4. Kiểm chứng qua ba màn hình trên web (`http://localhost:5190`)

| STT | Màn hình | Thao tác và kết quả quan sát | Ảnh bằng chứng |
|---|---|---|---|
| 1 | `Đặt phòng` | Form tải đủ 3 phòng (`Phòng Sen`, `Phòng Trúc`, `Phòng Mai`); đặt thành công lịch `"Kiểm tra sau tách server"` vào `31/12/2026` (`10:00–11:00`), hiện thông báo `"Đã đặt phòng"`. | `evidence/01-screen-dat-phong.png` |
| 2 | `Phòng họp` | Lọc ngày `31/12/2026`: `Phòng Sen` hiển thị `10:00–11:00 đã đặt`, `Phòng Trúc` và `Phòng Mai` hiển thị `Còn trống cả ngày`; giữ đúng bố cục thẻ và màu `#b3121b`. | `evidence/02-screen-phong-hop.png` |
| 3 | `Lịch của tôi` | Hiển thị đúng 3 thẻ lịch của `Nam` (không lẫn lịch của `Hà`), có thẻ `"Kiểm tra sau tách server"` (`31/12/2026 · 10:00–11:00`, trạng thái `Đã đặt`), định dạng ngày `DD/MM/YYYY`. | `evidence/03-screen-lich-cua-toi.png` |
