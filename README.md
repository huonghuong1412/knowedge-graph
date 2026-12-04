# Synapse

Synapse là ứng dụng lưu kiến thức theo tài khoản. Màn hình chính là đồ thị nơ-ron tương tác. Người dùng đọc góp ý AI trước khi quyết định lưu ghi chú.

| Project | Nhiệm vụ |
|---|---|
| `apps/client` | Next.js, Auth.js, React và Cytoscape. Nhận yêu cầu trình duyệt và gọi NestJS qua mạng nội bộ. |
| `apps/api` | NestJS REST, PostgreSQL 17, Redis và Kafka. Sở hữu tài khoản, kho kiến thức, yêu cầu review và SQL migrations. |
| `apps/review-worker` | NestJS, KafkaJS và OpenAI Responses API. Xử lý review bất đồng bộ. |
| `packages/contracts` | Hợp đồng sự kiện giữa API và worker. |
| `infra` | Docker Compose, K3s, Prometheus và Grafana. |

## Chạy local

1. Sao chép `.env.example` sang `.env`. Tạo mật khẩu PostgreSQL và từng khóa phiên hoặc bridge riêng, mỗi khóa ít nhất 32 byte.
2. Cấu hình `OPENAI_API_KEY` và `OPENAI_MODEL`, hoặc đặt `REVIEW_PROVIDER=stub` để thử luồng trên máy local. Để bật Google, đặt `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET`. Callback local là `http://localhost:8080/api/auth/callback/google`.
3. Để có kho mẫu, đặt `SEED_DEMO=true` và điền `SEED_EMAIL` cùng `SEED_PASSWORD`. API chỉ seed nếu chưa có tài khoản đó.
4. Dùng Docker Compose hỗ trợ `include`, chạy `docker compose up --build` rồi mở `http://localhost:8080`.

## Tài liệu theo tính năng

| Tính năng | Engineer | BA |
|---|---|---|
| Tài khoản, Auth.js và Google | [Định danh](docs/engineer/identity.md) | [Định danh](docs/ba/identity.md) |
| Kho kiến thức và hoạt ảnh | [Đồ thị](docs/engineer/knowledge-graph.md) | [Đồ thị](docs/ba/knowledge-graph.md) |
| AI review qua Kafka và Redis | [AI review](docs/engineer/ai-review.md) | [AI review](docs/ba/ai-review.md) |
| Dữ liệu khởi tạo | [Seed](docs/engineer/seed.md) | [Seed](docs/ba/seed.md) |
| Phân loại và tự nối ghi chú | [Phân loại và liên kết](docs/engineer/automatic-linking.md) | [Phân loại và liên kết](docs/ba/automatic-linking.md) |
| Docker, K3s, Grafana và GitHub Actions | [Triển khai](docs/engineer/delivery.md) | [Triển khai](docs/ba/delivery.md) |

## Kiểm tra tích hợp

GitHub Actions chạy luồng với AI mô phỏng. Để chạy lại trên môi trường thử nghiệm, khởi động Compose, đặt `TEST_ORIGIN=http://localhost:8080` và `TEST_API_URL=http://localhost:8081`, rồi chạy `npm test` bằng Node.js 24. Bài kiểm tra Auth.js dùng thêm `TEST_SEED_EMAIL` và `TEST_SEED_PASSWORD`. Kịch bản tạo tài khoản và ghi dữ liệu vào PostgreSQL thử nghiệm.
