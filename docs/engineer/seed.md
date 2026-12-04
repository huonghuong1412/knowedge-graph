# Dữ liệu khởi tạo · Thiết kế kỹ thuật

API chạy migration trước khi seed. `SEED_DEMO=true` yêu cầu `SEED_EMAIL` hợp lệ và `SEED_PASSWORD` từ 12 đến 128 ký tự. Production từ chối khởi tạo khi cờ này bật. Compose chuyển biến môi trường vào riêng API, và GitHub Actions dùng thông tin thử nghiệm.

Trong một giao dịch, seed tạo tài khoản bằng email duy nhất, băm mật khẩu scrypt, thêm bốn ghi chú và ba liên kết. Nếu email đã tồn tại, thao tác dừng trước khi thêm dữ liệu. PostgreSQL hỗ trợ hai tiến trình cùng khởi động bằng ràng buộc duy nhất và `ON CONFLICT DO NOTHING`. Lỗi ở bất kỳ câu SQL nào làm rollback toàn bộ giao dịch.

Dữ liệu seed thuộc tài khoản riêng. Đường khởi tạo quản trị ghi dữ liệu mẫu đã soạn sẵn. Người dùng chỉnh sửa các ghi chú này qua luồng review thông thường. Đồ thị giới thiệu là một bộ dữ liệu tĩnh khác trong client.

## Kiểm tra

1. Bật cờ và chạy với cơ sở dữ liệu trống. Kiểm tra tài khoản mẫu, bốn ghi chú và ba liên kết.
2. Khởi động lại với cùng cấu hình. Kiểm tra dữ liệu không tăng và mật khẩu không bị thay đổi.
3. Tạo tài khoản có email đó trước, sau đó bật seed. Xác nhận kho hiện tại được giữ nguyên.
4. Bật cờ ở production hoặc bỏ cấu hình mật khẩu. Xác nhận startup báo cấu hình sai.
