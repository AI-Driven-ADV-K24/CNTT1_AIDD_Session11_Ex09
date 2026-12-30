# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào và quyết gì |
|---|---|---|---|
| 1 (Rà soát lỗ hổng) | `Bạn đang làm việc ở thư mục D:\AIDriven\SS11\ex09\app (chỉ đọc trong thư mục này, chưa sửa tệp nào). Hãy đọc server/index.js và tests/booking-basics.test.js, sau đó liệt kê đầy đủ các hành vi của các đường API trong server/index.js (đặc biệt là các đường API xử lý lịch đặt /api/bookings, /api/bookings/:id/cancel và các đường liên quan /api/rooms) mà bộ test hiện tại (tests/booking-basics.test.js) CHƯA canh. Trả về danh sách có phân nhóm theo endpoint, nêu rõ hành vi cụ thể và vì sao dễ hỏng khi tách phần xử lý lịch đặt sang server/bookings.js. QUAN TRỌNG: Chưa sửa tệp, chưa viết test, chưa tách code.` | Trả về bảng phân tích 5 nhóm endpoint (`GET /api/rooms`, `GET /api/bookings`, `POST /api/bookings`, `PATCH/POST /api/bookings/:id/cancel`, fallback `/api/*`) chỉ ra chi tiết từng nhánh chưa có test và rủi ro khi tách tệp; không sửa tệp nào. | Kiểm `git status` sạch; tự kiểm chứng 1 lỗ hổng bằng cách sửa `const owner = null;` trong `server/index.js` và chạy `npm test` thấy vẫn xanh 9/9, rồi `git restore server/index.js`. |
| 2 (Viết test giữ hành vi) | `Cảm ơn danh sách rà soát. Tôi vừa thử làm hỏng lọc ?owner= của GET /api/bookings và xác nhận 9/9 test cũ vẫn xanh, rồi đã khôi phục lại. Bây giờ, TRƯỚC KHI tách code, hãy viết thêm một tệp test mới tests/bookings-characterization.test.js (dùng node:test, node:assert/strict và startTestServer) để canh 5 nhóm hành vi quan trọng sau: 1. GET /api/bookings?owner=...: lọc đúng theo owner (không lẫn lịch người khác), kiểm đủ các trường (id, roomId, roomName, owner, title, date, startTime, endTime, status, seriesId) và đúng thứ tự date ASC, startTime ASC, id ASC. 2. POST /api/bookings lặp hằng tuần với skipConflicts: true (trùng một phần thì chỉ lưu các tuần trống với cùng seriesId, trả 201 kèm ok, createdCount, seriesId, dates) và trường hợp trùng toàn bộ tuần (trả 409 {error: 'Tất cả các tuần được chọn đều đã có lịch đặt'} kể cả khi skipConflicts: true). 3. POST /api/bookings kiểm tra số tuần lặp sai (weeks: 1, weeks: 13, weeks: 2.5 trả 400 kèm {error: 'Số tuần lặp phải là số nguyên từ 2 đến 12'}) và cho phép đặt mới trùng khung giờ với một lịch đã cancelled. 4. PATCH /api/bookings/:id/cancel với scope: 'following': Chuỗi 3 buổi tương lai hủy following từ buổi thứ 2; chuỗi hỗn hợp (buổi đã qua today - 7, buổi chưa bắt đầu today + 7) hủy following từ buổi đầu; gọi POST /api/bookings/:id/cancel không có body vẫn mặc định scope: 'single'. 5. GET /api/rooms?date=...: trả danh sách phòng kèm bookedSlots sắp xếp tăng dần theo startTime, chỉ tính lịch booked. QUAN TRỌNG: Chỉ tạo duy nhất tests/bookings-characterization.test.js, KHÔNG sửa server/, src/, tests/booking-basics.test.js, KHÔNG chạy git add hay git commit. Viết xong hãy dừng và báo tóm tắt.` | Tạo duy nhất `tests/bookings-characterization.test.js` gồm 8 test case; chạy `npm test` xanh ngay 17/17; không sửa tệp nào khác, không commit. | Đọc từng test case, chạy `npm test` (17/17), sau đó tự chạy 4 lần làm hỏng độc lập trên `server/index.js` (owner filter, `skipConflicts`, `date >= ?` khi hủy chuỗi, `status = 'booked'` của `/api/rooms`) thấy cả 4 lần đều làm test mới đỏ ngay, rồi khôi phục và commit riêng tệp test (`a9a1aa9`). |
| 3 (Tách `server/bookings.js`) | `Đã kiểm chứng bằng cách làm hỏng 4 hành vi khác nhau (cả 4 lần đều làm test mới đỏ ngay), khôi phục lại và commit riêng tests/bookings-characterization.test.js (a9a1aa9). Bây giờ hãy tách phần xử lý lịch đặt từ server/index.js ra tệp mới server/bookings.js: - Di chuyển toàn bộ logic xử lý các đường API lịch đặt (GET /api/bookings, POST /api/bookings, PATCH|POST /api/bookings/:id/cancel) và các hàm hỗ trợ liên quan (getCurrentLocalDateTime, isBookingNotStarted, kiểm tra trùng, tạo lịch đơn/lặp, hủy đơn/chuỗi) sang server/bookings.js. - Giữ server/index.js gọn gàng (chỉ khởi tạo HTTP server, phục vụ frontend tĩnh, /api/health, /api/rooms, gọi handler từ server/bookings.js, và fallback 404). - QUY TẮC BẮT BUỘC: KHÔNG đổi bất kỳ mã trạng thái HTTP, nội dung JSON trả về hay dữ liệu lưu trong SQLite nào. TUYỆT ĐỐI KHÔNG sửa bất kỳ tệp nào trong tests/ và không sửa src/. KHÔNG chạy git add hoặc git commit. - Tách xong thì dừng lại và báo tóm tắt các tệp đã tạo/sửa.` | Tạo `server/bookings.js` (205 dòng) và rút gọn `server/index.js` từ 256 dòng xuống 101 dòng (`+3/-158`); không sửa `tests/` hay `src/`, không commit. | Đọc toàn bộ `server/bookings.js` và `server/index.js`; chạy `npm test` đạt 17/17 pass; kiểm `git status` chỉ có `server/index.js` và `server/bookings.js`, `git diff --stat -- tests` trống hoàn toàn; commit (`d6e44ed`), rồi mở web đi qua cả 3 màn hình chụp ảnh. |

## 2. Kết quả test

| Mốc | Lệnh | Dòng tổng kết (tests, pass, fail) | Dòng lỗi chính | Commit |
|---|---|---|---|---|
| Trước khi làm | `npm test` | `# tests 9`, `# pass 9`, `# fail 0` | Không có lỗi | `3b271f0` |
| Sau khi thêm test giữ hành vi (trước tách) | `npm test` | `# tests 17`, `# pass 17`, `# fail 0` | Xanh ngay (đã thử làm hỏng 4 chỗ để thấy đỏ rồi khôi phục) | `a9a1aa9` |
| Sau khi tách `server/bookings.js` | `npm test` | `# tests 17`, `# pass 17`, `# fail 0` | Không có lỗi (`git diff --stat -- tests` trống) | `d6e44ed` |

## 3. Thử làm hỏng

| Làm hỏng chỗ nào | Test đỏ hay xanh | Mình làm gì tiếp |
|---|---|---|
| (Trước khi viết test mới) Sửa `GET /api/bookings` bỏ lọc `?owner=` (`const owner = null;`) | **Vẫn xanh** (`9 pass, 0 fail`) | Khôi phục bằng `git restore server/index.js`, xác nhận bộ test gốc có lỗ hổng cần bổ sung test giữ hành vi. |
| (Sau khi có test mới) Sửa `GET /api/bookings` bỏ lọc `?owner=` (`const owner = null;`) | **Đỏ** (`16 pass, 1 fail` — `not ok 10`) | Khôi phục `server/index.js`, xác nhận test 10 canh chặt lọc `owner`. |
| (Sau khi có test mới) Bỏ `&& !skipConflicts` ở nhánh trùng một phần tuần của `POST /api/bookings` | **Đỏ** (`15 pass, 2 fail` — `not ok 11, not ok 15`) | Khôi phục `server/index.js`, xác nhận test 11 & 15 canh đúng nhánh `skipConflicts: true`. |
| (Sau khi có test mới) Bỏ `AND date >= ?` trong câu SQL hủy `scope: 'following'` | **Đỏ** (`16 pass, 1 fail` — `not ok 14`) | Khôi phục `server/index.js`, xác nhận test 14 chặn được lỗi hủy ngược buổi trước đó. |
| (Sau khi có test mới) Bỏ `AND status = 'booked'` trong truy vấn `bookedSlots` của `GET /api/rooms` | **Đỏ** (`16 pass, 1 fail` — `not ok 17`) | Khôi phục `server/index.js`, xác nhận test 17 bắt được lỗi lịch đã hủy vẫn hiện kín phòng. |

## 4. Một chỗ agent làm lệch hoặc làm thiếu

- **Không thấy chỗ lệch về mã hay hành vi** trong 3 lượt giao việc. Đã kiểm tra trực tiếp:
  1. Đọc toàn bộ 242 dòng của `tests/bookings-characterization.test.js` và chứng minh bằng 4 phép làm hỏng thực tế rằng bộ test mới thật sự đỏ khi hành vi bị phá vỡ.
  2. Đọc toàn bộ 205 dòng của `server/bookings.js` và 101 dòng của `server/index.js`, đối chiếu từng mã HTTP (`200`, `201`, `400`, `404`, `409`), thông điệp lỗi tiếng Việt, transaction `BEGIN/COMMIT/ROLLBACK` và `git diff --stat -- tests` (trống hoàn toàn).
  3. Mở web chạy thật qua cả 3 màn hình (`Đặt phòng`, `Phòng họp`, `Lịch của tôi`) xác nhận hành vi hiển thị và đặt phòng không đổi.

## 5. Giải thích bằng lời của mình

- **Test nào canh quy tắc, nó gửi gì và mong gì?**
  - `tests/booking-basics.test.js` (9 test có sẵn): canh các luồng đặt lịch đơn, trùng giờ, liền kề, lặp 3 tuần, hủy lịch tương lai, hủy ID không tồn tại và chặn hủy lịch quá khứ.
  - `tests/bookings-characterization.test.js` (8 test mới thêm trước khi tách):
    - Gửi `GET /api/bookings?owner=Linh` và kiểm tra chỉ nhận 4 lịch của `Linh`, đủ 10 trường JSON (`roomName` từ `JOIN rooms`, `seriesId`, camelCase) và đúng thứ tự `date`, `startTime`, `id`.
    - Gửi `POST /api/bookings` lặp với `skipConflicts: true` (trùng một phần → `201` chỉ lưu ngày trống cùng `seriesId`; trùng toàn bộ → `409`), gửi `weeks` sai (`1`, `13`, `2.5` → `400`), và đặt lại khung giờ vừa hủy (`201`).
    - Gửi `PATCH /api/bookings/:id/cancel` với `scope: 'following'` (từ buổi giữa chuỗi giữ buổi đầu `booked`; trên chuỗi hỗn hợp quá khứ–tương lai giữ buổi quá khứ `booked` và chỉ hủy buổi tương lai) và gửi `POST .../cancel` không có body (mặc định `single`).
    - Gửi `GET /api/rooms?date=...` kiểm tra `bookedSlots` tăng dần theo `startTime` và loại bỏ lịch đã hủy.
- **Bộ test còn chưa canh điều gì?**
  - Chưa test trường hợp gọi `POST /api/bookings` với JSON hỏng (cú pháp JSON không hợp lệ) hoặc thiếu từng trường riêng lẻ (`roomId`, `owner`, `title`, `date` sai dạng).
  - Chưa test mốc biên cùng ngày hôm nay đúng phút bắt đầu (`booking.date === current.date && startTime === current.time`) bằng đồng hồ giả lập, và chưa test hủy lại một lịch vốn đã ở trạng thái `cancelled` (kỳ vọng `200` với `cancelledIds: []`).
  - Chưa test route `/api/*` không tồn tại trả JSON `404` (thay vì rơi xuống `serveFrontend`).
