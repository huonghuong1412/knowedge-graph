# Kế hoạch triển khai kiến trúc Synapse

- [x] Chuyển tài khoản, ghi chú và liên kết sang NestJS API. Giữ schema cũ và bổ sung migration theo phiên bản.
- [x] Tích hợp Redis cho rate limiting. Dùng PostgreSQL làm nguồn dữ liệu của ghi chú, phiên đăng nhập và review.
- [x] Viết outbox, Kafka consumer, lease cho worker và bước xác nhận review trước khi lưu.
- [x] Chuyển đồ thị Cytoscape sang Next.js, thêm chuyển động, Auth.js và Google OIDC.
- [x] Viết seed và bài kiểm tra cách ly tài khoản, Auth.js và phiên bản review.
- [x] Viết cấu hình đóng gói ba image, Compose, K3s, monitoring và GitHub Actions.
- [x] Viết tài liệu Engineer và BA riêng cho từng tính năng.
- [ ] Chạy ứng dụng, test, build, kiểm tra OAuth thật và khôi phục worker trong môi trường được phép.
- [ ] Push nhánh lên GitHub từ môi trường có quyền ghi Git và có kết nối mạng.
