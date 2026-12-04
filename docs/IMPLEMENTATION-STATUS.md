# Tiến độ triển khai và bàn giao

Mã nguồn monorepo, Auth.js và Google, seed, đồ thị có hoạt ảnh, phân loại và nối ghi chú tự động, API, worker review, hạ tầng và workflow nằm trong workspace. README dẫn tới sáu cặp tài liệu Engineer và BA.

## Tình trạng xác minh

- Đã phân tích cú pháp JS, TypeScript, TSX và JSON, đồng thời chạy kiểm tra kiểu TypeScript với `--noEmit` cho client, API và worker. Đã đối chiếu tham chiếu trong giao diện và 12 liên kết tài liệu của README. Kiểm tra YAML mới ở mức cấu trúc văn bản, chưa kiểm tra schema Kubernetes hay GitHub Actions.
- Chỉ kiểm tra tĩnh theo chỉ dẫn của workspace. Các bài tích hợp đã viết và được khai báo chạy trong GitHub Actions. Luồng Google thật cần OAuth client cấu hình.
- Ba project có lockfile. Dockerfile dùng npm ci để cài các phiên bản đã khóa.

## Tiếp tục từ đây

1. Xem git diff và các tệp mới. Chạy CI hoặc kiểm tra bằng Compose ở môi trường được phép.
2. Cấu hình thông tin deploy sau khi có cụm K3s và tên miền đích.
