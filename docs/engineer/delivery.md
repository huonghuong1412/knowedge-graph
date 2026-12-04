# CI/CD và vận hành · Thiết kế kỹ thuật

## GitHub Actions

`.github/workflows/ci-cd.yml` có ba job. `check` chạy trên pull request, push vào main và khi chạy thủ công. Job dựng ba image và chạy Compose với PostgreSQL, Kafka, Redis, seed và AI stub. `publish` chỉ chạy từ main sau khi `check` đạt. Job dùng `GITHUB_TOKEN` có quyền packages write để đẩy image lên GHCR theo SHA và xuất digest. `deploy` dùng chính các digest này để cập nhật API, worker rồi client.

Job deploy chỉ chạy khi biến repo `SYNAPSE_DEPLOY_ENABLED=true`. Đặt `SYNAPSE_ORIGIN` thành URL HTTPS, cùng secret `SYNAPSE_KUBECONFIG_B64` ở GitHub environment production. Tài khoản triển khai chỉ cần quyền đọc/cập nhật Deployment trong namespace `synapse` và đọc rollout. Nếu API K3s chỉ ở mạng riêng, chạy riêng job deploy trên runner có đường kết nối tới mạng đó. Không chạy workflow pull request từ bên ngoài trên runner production.

## Adminer cho môi trường local

Service `adminer` nằm trong profile `tools`. Chạy `docker compose up -d adminer` tại thư mục gốc để bật riêng Adminer và PostgreSQL nếu cần. Sau khi PostgreSQL sẵn sàng, mở `http://localhost:8082` và đăng nhập.

| Trường | Giá trị |
|---|---|
| System | PostgreSQL |
| Server | `postgres` |
| Username | `POSTGRES_USER`, mặc định `synapse` |
| Password | `POSTGRES_PASSWORD` |
| Database | `POSTGRES_DB`, mặc định `synapse` |

Compose ánh xạ cổng container 8080 vào `127.0.0.1:8082`. PostgreSQL vẫn dùng mạng nội bộ Compose. Các bảng của Synapse xuất hiện sau khi NestJS chạy migration. Dùng `docker compose stop adminer` để tắt giao diện.

## Bootstrap K3s

1. Tạo namespace với `kubectl apply -f infra/k8s/namespace.yaml`. Cụm cần Traefik, provisioning volume mặc định và chứng chỉ TLS cho tên miền.
2. Tạo Secret `synapse-secrets` với `POSTGRES_PASSWORD`, `SESSION_SECRET`, `AUTH_SECRET`, `IDENTITY_BRIDGE_SECRET`, `WORKER_SECRET`, `REVIEW_API_KEY` và hai khóa Google nếu bật. Tạo `synapse-tls` từ chứng chỉ và khóa tương ứng. Nếu image GHCR riêng tư, cấu hình pull secret cho các Deployment app.
3. Cập nhật origin, `REVIEW_PROVIDER`, `REVIEW_MODEL` và tên/tag image trong `infra/k8s/kustomization.yaml`. Cập nhật tên miền trong Ingress. Áp dụng `kubectl apply -k infra/k8s` bằng thông tin vận hành. Pipeline cập nhật image sau khi bootstrap. Khi áp dụng Kustomize lại, dùng các image tag hoặc digest phù hợp để tránh ghi đè phiên bản CD đang chạy.
4. Kiểm tra rollout và `GET /api/openapi.json` qua HTTPS. Sau khi kiểm tra cấu hình, bật deploy trong repo. Image trong workflow mặc định dùng kiến trúc của runner Linux GitHub. Nếu VPS dùng kiến trúc khác, chọn runner hoặc cấu hình build phù hợp trước khi bật deploy.

## Giám sát và phục hồi

Cài Grafana và dashboard bằng các lệnh dưới đây trên máy có quyền quản trị cụm. Dùng tài khoản Grafana được cấu hình khi cài Helm.

```sh
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update
helm upgrade --install monitoring prometheus-community/kube-prometheus-stack \
  --namespace monitoring --create-namespace -f infra/monitoring/values.yaml
kubectl -n monitoring create configmap synapse-dashboard \
  --from-file=infra/monitoring/dashboard.json --dry-run=client -o yaml |
  kubectl label --local -f - grafana_dashboard=1 -o yaml |
  kubectl apply -f -
kubectl -n monitoring port-forward svc/monitoring-grafana 3000:80
```

PostgreSQL và Kafka dùng volume bền vững. Sao lưu PostgreSQL định kỳ bằng `pg_dump -Fc` và chuyển bản sao ra ngoài VPS. Thử `pg_restore` vào database thử nghiệm. Kafka chạy một broker trên VPS nên còn điểm lỗi tại một máy. Theo dõi backlog review, lỗi AI và tình trạng Pod. Để rollback, triển khai lại các digest trước nếu tương thích với migration đã áp dụng. Bản Express cũ giả định luôn có hash mật khẩu, nên sau khi sinh tài khoản chỉ dùng Google, cần dùng bản NestJS tương thích hoặc khôi phục cơ sở dữ liệu đã sao lưu.

Docker, Kafka, Redis và K3s không có xung đột về vai trò với Actions. Runner dựng và kiểm tra image. K3s chạy image. Các lỗi thường cần chẩn đoán là không kết nối được cụm từ runner, GHCR chưa cấp quyền pull hoặc production dùng secret/origin khác Compose.
