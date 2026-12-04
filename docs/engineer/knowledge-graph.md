# Đồ thị kiến thức · Thiết kế kỹ thuật

## Lưu trữ và quyền truy cập

Module Knowledge sở hữu `notes` và `links`. Ghi chú được định danh theo `(owner_id, id)`. Hai khóa ngoại của liên kết dùng cùng `owner_id`, và xóa ghi chú sẽ xóa các cạnh liên quan. PostgreSQL kiểm tra tự liên kết và trùng bộ nguồn, đích, nhãn. Mỗi truy vấn xác định chủ sở hữu từ phiên NestJS.

`GET /api/graph` đọc nút và cạnh trong một câu SQL. PostgreSQL phục vụ đồ thị trực tiếp. Redis phục vụ giới hạn tần suất. Khi sửa ghi chú, API kiểm tra `revision` để phát hiện hai tab lưu đè nhau.

## Giao diện

Next.js cung cấp route và khung React. Module chạy trong trình duyệt điều khiển Cytoscape. CoSE bố trí đồ thị có liên kết, grid phục vụ đồ thị lớn hoặc thiếu liên kết. Tìm kiếm theo tiêu đề hỗ trợ bỏ dấu tiếng Việt và định vị nút. Chế độ lân cận giữ các nút và cạnh trực tiếp quanh nút đang chọn.

Viewport dùng animation phóng to và di chuyển đến nút. CSS áp dụng chuyển động nhẹ cho vùng đồ thị, ngăn chi tiết và hộp thoại. Cả JavaScript lẫn CSS đều tôn trọng `prefers-reduced-motion`.

Khi người dùng chọn nút hoặc mở từ tìm kiếm, Cytoscape cập nhật kích thước vùng vẽ rồi đưa nút vào giữa phần đồ thị còn lại. Màn hình rộng đặt ngăn đọc bên cạnh đồ thị. Màn hình hẹp đặt ngăn đọc phía dưới và tự cuộn tới ngăn đó. Nút **Quay lại** dùng lịch sử các nút đã xem trong phiên làm việc. Khi lịch sử trống, nút đưa người dùng về toàn bộ đồ thị. Trang usage có đường quay lại đồ thị theo ghi chú đang lọc.

Trình soạn thảo dùng hộp thoại rộng tối đa 56 rem, vùng nội dung cao theo viewport và hàng nút ở cuối hộp thoại. UI tắt kiểm tra chính tả của trình duyệt ở cấp trang và tắt tự sửa trên tiêu đề, nội dung.

## Kiểm tra

- Tạo hai ghi chú trùng tiêu đề ở hai tài khoản và xác nhận đồ thị tách biệt.
- Nối, đổi tên và xóa nút. Đổi tên giữ liên kết, xóa nút bỏ cạnh liên quan.
- Kiểm tra tìm kiếm bằng bàn phím, thao tác trên điện thoại và tùy chọn giảm chuyển động.
- Mở hai tab, sửa cùng ghi chú và kiểm tra tab cũ nhận thông báo xung đột.
