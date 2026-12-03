# Synapse

Synapse là kho kiến thức cá nhân cho nhiều tài khoản. Màn hình chính là đồ thị tương tác với các nút ghi chú, đường nối có hướng và nhãn quan hệ.

## Sử dụng

- Mở **Đồ thị mẫu** trên màn hình đăng nhập để xem cách Docker, Kubernetes, Grafana và các ghi chú khác liên kết với nhau.
- Đăng ký bằng email và mật khẩu dài ít nhất 12 ký tự. Mỗi tài khoản bắt đầu với kho riêng.
- Tạo ghi chú, chọn một nút rồi dùng **Liên kết** để nối tới ghi chú khác. Nhập từ khóa để định vị nút hoặc chọn **Nút lân cận** để xem các liên kết trực tiếp.
- Đăng ký bản đầu dùng email làm tên đăng nhập. Xác minh quyền sở hữu email và đặt lại mật khẩu là các hạng mục tiếp theo.

## Phát triển cục bộ

Cần Docker với Compose. Sao chép `.env.example` thành `.env`. Điền mật khẩu PostgreSQL và tạo giá trị riêng cho `SESSION_SECRET` với ít nhất 32 byte. Có thể tạo từng giá trị bằng `openssl rand -hex 32`. Sau đó chạy:

```sh
docker compose up --build
```

Mở `http://localhost:8080`. Nếu đổi địa chỉ truy cập, cập nhật `APP_ORIGIN` cho khớp chính xác. PostgreSQL dùng volume Docker để lưu dữ liệu giữa các lần khởi động lại.

## Triển khai lên K3s

Các lệnh dưới đây dùng Bash trên Linux. Cần một cụm K3s với Traefik, StorageClass mặc định, tên miền trỏ về VPS, chứng chỉ TLS hợp lệ và registry mà cụm truy cập được.

1. Tạo image ứng dụng và đẩy vào registry.

   ```sh
   docker build -t registry.example.com/synapse/app:0.1.0 .
   docker push registry.example.com/synapse/app:0.1.0
   ```

2. Đổi tên image trong `deploy/k8s/kustomization.yaml`. Đổi `APP_ORIGIN` trong `deploy/k8s/app.yaml` và cả hai chỗ có tên miền trong `deploy/k8s/ingress.yaml`. Nếu registry yêu cầu xác thực, cung cấp `imagePullSecrets` cho Pod.
3. Tạo namespace, Secret ứng dụng và Secret TLS. Đặt hai giá trị bí mật trong tệp `synapse.env` nằm ngoài repository với các khóa `POSTGRES_PASSWORD` và `SESSION_SECRET`. Dùng chứng chỉ và khóa TLS do đơn vị cấp chứng chỉ cung cấp. Ingress dùng cổng HTTPS `websecure` của Traefik, nên hãy truy cập qua `https://`.

   ```sh
   kubectl apply -f deploy/k8s/namespace.yaml
   kubectl -n synapse create secret generic synapse-secrets --from-env-file=/secure/synapse.env
   kubectl -n synapse create secret tls synapse-tls --cert=/secure/fullchain.pem --key=/secure/privkey.pem
   kubectl apply -k deploy/k8s
   kubectl -n synapse rollout status deployment/synapse-app
   ```

4. Mở tên miền, thử tạo hai tài khoản và xác nhận mỗi tài khoản chỉ xem được đồ thị của mình. Cấu hình gia hạn chứng chỉ trước khi hết hạn. Bản đầu dùng một replica ứng dụng và giới hạn tần suất đăng nhập, đăng ký theo IP tại tiến trình đó.

### Sao lưu và cập nhật

Tạo bản sao lưu định kỳ và chuyển sang nơi lưu trữ có kiểm soát ngoài VPS. Tệp dump chứa dữ liệu riêng tư và thông tin tài khoản.

```sh
umask 077
kubectl -n synapse exec synapse-db-0 -- pg_dump -U synapse -d synapse -Fc > synapse.dump
```

Dùng `pg_restore --no-owner --exit-on-error -d <database-kiem-thu> synapse.dump` để thử khôi phục vào một cơ sở dữ liệu mới. Kiểm tra lại tài khoản, ghi chú và liên kết trên môi trường đó. Khi phát hành phiên bản mới, cập nhật tag image trong Kustomize và áp dụng lại cấu hình. Có thể quay về tag trước nếu phiên bản ứng dụng tương thích với schema hiện tại.

## Prometheus và Grafana

Dùng Helm với chart `kube-prometheus-stack`. Grafana chỉ mở qua port-forward, còn Prometheus thu thập metrics từ cổng riêng của Pod ứng dụng.

```sh
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update
helm upgrade --install monitoring prometheus-community/kube-prometheus-stack \
  --namespace monitoring --create-namespace -f deploy/monitoring/values.yaml
kubectl -n monitoring create configmap synapse-dashboard \
  --from-file=deploy/monitoring/dashboard.json --dry-run=client -o yaml |
  kubectl label --local -f - grafana_dashboard=1 -o yaml |
  kubectl apply -f -
kubectl -n monitoring port-forward svc/monitoring-grafana 3000:80
```

Mở `http://localhost:3000` và chọn dashboard **Synapse · Vận hành**. Dùng tài khoản Grafana từ Secret của bản cài đặt. Dashboard hiển thị request, lỗi HTTP 5xx, độ trễ p95, CPU, RAM và số lần container ứng dụng khởi động lại.

## Kiểm tra tích hợp

Đặt `TEST_ORIGIN` là địa chỉ của môi trường thử nghiệm đang chạy, rồi dùng `npm test` với Node.js 22 trở lên. Kịch bản tạo hai tài khoản và dữ liệu mẫu để kiểm tra quyền sở hữu, thao tác trên liên kết, đăng xuất và đăng nhập lại. Dùng một cơ sở dữ liệu thử nghiệm riêng.
