# Kế hoạch xây dựng Đồ thị kiến thức

- [x] Viết kịch bản tích hợp qua HTTP để kiểm tra cách ly hai tài khoản.
- [x] Thêm phiên đăng nhập và API đọc, ghi theo chủ sở hữu. Dùng ràng buộc khóa ngoại PostgreSQL để giữ hai đầu liên kết trong cùng tài khoản.
- [x] Dựng đồ thị Cytoscape làm màn hình chính. Thêm tìm kiếm để định vị nút, ngăn chi tiết và chế độ xem các nút kề.
- [x] Viết Dockerfile và cấu hình Docker Compose. Chuẩn bị cấu hình K3s, Prometheus, dashboard Grafana và tài liệu sao lưu.
- [ ] Rà soát mã nguồn và đường dẫn cấu hình. Chỉ chạy ứng dụng, test hoặc build khi có yêu cầu rõ ràng.

Đăng ký mở và mỗi tài khoản có kho riêng. Dữ liệu mẫu trên màn hình đăng nhập là một đồ thị riêng dùng để giới thiệu giao diện. Bản đầu dùng một replica ứng dụng trên K3s và giới hạn tần suất xác thực theo IP ở tiến trình ứng dụng.
