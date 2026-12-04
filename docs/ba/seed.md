# Dữ liệu khởi tạo · Đặc tả nghiệp vụ

Người vận hành có thể tạo một tài khoản mẫu trong môi trường phát triển hoặc kiểm thử để quan sát cách các nút liên kết. Kho mẫu gồm Docker, Kubernetes, Prometheus và Grafana, với ba liên kết giữa các chủ đề.

## Quy tắc

- Người vận hành bật chế độ seed và chọn email, mật khẩu cho tài khoản mẫu.
- Khi máy chủ khởi động, tài khoản mẫu có thể đăng nhập và xem đồ thị đã có dữ liệu.
- Khi khởi động lại, kho mẫu không nhân đôi. Nếu email đã thuộc một tài khoản, ứng dụng giữ nguyên kho và thông tin đăng nhập hiện tại.
- Khi seed tắt, tài khoản người dùng mới bắt đầu với kho trống. Khách có thể xem đồ thị giới thiệu từ màn hình đăng nhập.

Nghiệm thu bằng cách đăng nhập tài khoản mẫu, mở một nút và xem các liên kết. Sau khi khởi động lại, đăng nhập lần nữa và xác nhận số nút, cạnh giữ nguyên.
