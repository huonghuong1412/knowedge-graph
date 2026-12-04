# Synapse

Synapse là ứng dụng lưu kiến thức theo tài khoản. Màn hình chính là đồ thị nơ-ron tương tác. Người dùng có thể lưu ghi chú trực tiếp hoặc yêu cầu AI review.

| Project | Nhiệm vụ |
|---|---|
| `apps/client` | Next.js, Auth.js, React và Cytoscape. Nhận yêu cầu trình duyệt và gọi NestJS qua mạng nội bộ. |
| `apps/api` | NestJS REST, PostgreSQL 17, Redis và Kafka. Sở hữu tài khoản, kho kiến thức, yêu cầu review và SQL migrations. |
| `apps/review-worker` | NestJS, KafkaJS và Responses API của OpenAI hoặc DeepSeek. Xử lý review bất đồng bộ. |
| `packages/contracts` | Hợp đồng sự kiện giữa API và worker. |
| `infra` | Docker Compose, K3s, Prometheus và Grafana. |

## Chạy local

### 1. Chuẩn bị Docker và tệp môi trường

Bật Docker Desktop hoặc Docker Engine. Dùng Docker Compose hỗ trợ `include` và chạy các lệnh từ thư mục gốc của repo, nơi có `compose.yaml`. Trên PowerShell, tạo `.env` nếu chưa có.

```powershell
docker compose version
if (-not (Test-Path -LiteralPath .env)) {
    Copy-Item -LiteralPath .env.example -Destination .env
}
```

Mở `.env` và điền các giá trị sau.

| Biến | Giá trị để chạy local |
|---|---|
| `POSTGRES_PASSWORD` | Mật khẩu PostgreSQL do bạn đặt. Database và user mặc định đều là `synapse`. |
| `SESSION_SECRET`, `AUTH_SECRET`, `WORKER_SECRET`, `IDENTITY_BRIDGE_SECRET` | Tạo một giá trị ngẫu nhiên riêng, tối thiểu 32 byte, cho mỗi biến. |
| `APP_ORIGIN` | Giữ `http://localhost:8080` và dùng đúng địa chỉ này trong trình duyệt. |

### 2. Chọn chế độ AI review

Để kiểm tra luồng ghi chú lần đầu, đặt `REVIEW_PROVIDER=stub`. Chế độ này dùng phản hồi mô phỏng và chạy được khi `REVIEW_API_KEY` cùng `REVIEW_MODEL` để trống.

Để dùng AI thật, đặt `REVIEW_PROVIDER=openai` hoặc `deepseek` và điền `REVIEW_API_KEY`, `REVIEW_MODEL` tương ứng. Ví dụ với DeepSeek, dùng `REVIEW_MODEL=deepseek-flash`. [Cấu hình và chuyển nhà cung cấp AI](docs/engineer/ai-review.md)

Hai cấu hình tùy chọn:

- **Google OAuth.** Điền `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET`. Thêm callback `http://localhost:8080/api/auth/callback/google` vào OAuth client. Nếu để trống, có thể đăng ký bằng email và mật khẩu.
- **Kho mẫu.** Đặt `SEED_DEMO=true` và điền `SEED_EMAIL`, `SEED_PASSWORD` với mật khẩu dài ít nhất 12 ký tự. API tạo dữ liệu mẫu khi email đó chưa tồn tại.

### 3. Khởi động và mở ứng dụng

```powershell
docker compose up -d --build --wait
docker compose ps
```

Compose khởi động client, API, worker, PostgreSQL, Redis và Kafka. API chạy migration khi khởi động. Mở [Synapse tại localhost:8080](http://localhost:8080), đăng ký hoặc đăng nhập tài khoản mẫu rồi tạo và lưu ghi chú. Chọn **AI review** nếu muốn nhận góp ý hoặc dùng phản hồi AI làm nội dung. Mở một topic và tạo hai ghi chú có nội dung liên quan để xem cạnh tự động trong đồ thị con.

### Xem PostgreSQL qua Adminer

Sau khi chuẩn bị `.env`, chạy `docker compose up -d adminer` rồi mở [http://localhost:8082](http://localhost:8082). Chọn hệ quản trị **PostgreSQL**, máy chủ **postgres** và nhập thông tin từ `.env`. User và database mặc định đều là `synapse`.

### Xem log và dừng dự án

Nếu web chưa mở được hoặc review vẫn đang chờ, kiểm tra trạng thái và log các dịch vụ liên quan.

```powershell
docker compose ps -a
docker compose logs --tail=100 client api review-worker kafka
```

Để dừng, dùng `docker compose down`. Nếu đã bật Adminer, dùng `docker compose --profile tools down` để dừng cả giao diện quản trị. Hai lệnh này giữ volume dữ liệu PostgreSQL và Kafka cho lần chạy sau.

## Tài liệu theo tính năng

| Tính năng | Engineer | BA |
|---|---|---|
| Tài khoản, Auth.js và Google | [Định danh](docs/engineer/identity.md) | [Định danh](docs/ba/identity.md) |
| Kho kiến thức và hoạt ảnh | [Đồ thị](docs/engineer/knowledge-graph.md) | [Đồ thị](docs/ba/knowledge-graph.md) |
| AI review qua Kafka và Redis | [AI review](docs/engineer/ai-review.md) | [AI review](docs/ba/ai-review.md) |
| Dữ liệu khởi tạo | [Seed](docs/engineer/seed.md) | [Seed](docs/ba/seed.md) |
| Phân loại và tự nối ghi chú | [Phân loại và liên kết](docs/engineer/automatic-linking.md) | [Phân loại và liên kết](docs/ba/automatic-linking.md) |
| Topic và đồ thị con | [Topic và đồ thị con](docs/engineer/topic-graphs.md) | [Topic và đồ thị con](docs/ba/topic-graphs.md) |
| Báo cáo sử dụng LLM | [Usage theo nút](docs/engineer/llm-usage.md) | [Usage theo nút](docs/ba/llm-usage.md) |
| Giao diện sáng và tối | [Chế độ giao diện](docs/engineer/appearance.md) | [Chế độ giao diện](docs/ba/appearance.md) |
| Docker, K3s, Grafana, GitHub Actions và SonarQube | [Triển khai](docs/engineer/delivery.md) | [Triển khai](docs/ba/delivery.md) |

## Kiểm tra tích hợp

Pull request chỉ chạy hai workflow kiểm tra tên nhánh và quét lỗ hổng dependency npm. Khi `main` nhận thay đổi, GitHub Actions chạy build, kiểm thử tích hợp, SonarQube, phát hành GHCR và triển khai K3s theo cấu hình. Phát hành yêu cầu kiểm thử tích hợp đạt. Quality Gate cũng phải đạt khi đã cấu hình đủ SonarQube host và token. Xem [cách cấu hình CI/CD và các check bắt buộc](docs/engineer/delivery.md#github-actions).

Kiểm thử tích hợp sử dụng AI mô phỏng. Để chạy lại trên môi trường thử nghiệm, khởi động Compose, đặt `TEST_ORIGIN=http://localhost:8080` và `TEST_API_URL=http://localhost:8081`, rồi chạy `npm test` bằng Node.js 24. Bài kiểm tra Auth.js dùng thêm `TEST_SEED_EMAIL` và `TEST_SEED_PASSWORD`. Kịch bản tạo tài khoản và ghi dữ liệu vào PostgreSQL thử nghiệm.
