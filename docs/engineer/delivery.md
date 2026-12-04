# CI/CD và vận hành · Thiết kế kỹ thuật

## GitHub Actions

### Trước khi merge

Khi mở lại, tạo mới hoặc cập nhật commit của pull request, GitHub Actions chạy hai workflow độc lập.

| Workflow | Tên check | Điều kiện đạt |
|---|---|---|
| `validate-pr.yml` | `Validate branch name` | Tên nhánh nguồn theo dạng `<type>/<lowercase-kebab-case>`, ví dụ `feat/knowledge-graph`, `fix/note-layout` hoặc `ci/dependency-audit`. |
| `security-scan.yml` | `Audit npm dependencies` | Cả ba cây dependency trong lockfile của client, API và review worker đều được audit thành công và không có lỗ hổng mức High hoặc Critical. |

Các prefix được chấp nhận gồm `feat`, `fix`, `hotfix`, `docs`, `refactor`, `test`, `chore`, `ci`, `build`, `perf` và `revert`. Validator lấy nhánh nguồn từ metadata của pull request. Workflow audit dùng mã đã ghép thử với nhánh đích và chạy `npm audit --package-lock-only --audit-level=high` cho cả ba lockfile. Lỗi registry hoặc lỗi audit làm check thất bại. Những phát hiện dưới mức High vẫn được ghi trong báo cáo. Phạm vi quét gồm dependency npm trực tiếp, bắc cầu và dependency phát triển có trong lockfile, còn image và gói hệ điều hành nằm ngoài phạm vi.

Để bắt buộc hai check trước khi merge, cấu hình ruleset cho `main` trong **Settings → Rules → Rulesets**. Bật yêu cầu pull request và chọn hai status check sau khi GitHub đã ghi nhận lượt chạy đầu tiên. Giới hạn quyền bypass để các cập nhật vào `main` đi qua pull request. [GitHub Docs về ruleset](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)

### Sau khi merge

`.github/workflows/ci-cd.yml` chỉ nhận sự kiện push vào `main`, gồm cập nhật do merge. Nếu ruleset vẫn cho phép push trực tiếp, thao tác đó cũng kích hoạt CI/CD. Có thể chạy lại lượt đã có bằng **Re-run jobs** trên GitHub Actions.

| Workflow | Điều kiện chạy | Nhiệm vụ |
|---|---|---|
| `build.yml` | Mỗi lượt chạy | Build client, API và review worker. Đóng gói ba image thành artifact giữ 7 ngày. |
| `integration.yml` | Sau khi build đạt | Nạp artifact, tải image PostgreSQL, Kafka và Redis, rồi khởi động Compose với `--no-build --pull never`. Chạy kiểm thử với dữ liệu seed và AI stub, xuất log khi lỗi và dọn môi trường sau khi chạy. |
| `sonarqube.yml` | Trên `main`, song song với build | Quét mã nguồn và chờ Quality Gate khi đã cấu hình đủ host và token. Nếu thiếu một trong hai, ghi thông báo và bỏ qua bước quét. |
| `publish.yml` | Trên `main`, sau khi tích hợp đạt và SonarQube đạt hoặc được bỏ qua do thiếu cấu hình | Nạp cùng artifact đã kiểm thử và đẩy ba image lên GHCR với tag là commit SHA. Xuất ba tham chiếu image theo digest. |
| `deploy.yml` | Sau khi phát hành đạt và đã bật triển khai | Cập nhật K3s theo các digest từ GHCR, chờ từng rollout và kiểm tra endpoint công khai. |

Chỉ workflow phát hành được cấp quyền `packages: write`. Artifact thuộc lượt chạy hiện tại. Khi chạy lại toàn bộ, build xuất artifact theo số lần chạy để tránh xung đột tên. Khi chạy lại job thất bại sau khi artifact đã hết hạn, chọn **Re-run all jobs** để tạo lại artifact.

Các action checkout, setup-node, upload và download artifact được ghim theo commit SHA của bản dùng Node.js 24. Nếu chuyển sang runner tự quản, dùng GitHub Actions Runner từ phiên bản `2.327.1`.

Job deploy chỉ chạy khi biến repo `SYNAPSE_DEPLOY_ENABLED=true`. Đặt `SYNAPSE_ORIGIN` thành URL HTTPS, cùng secret `SYNAPSE_KUBECONFIG_B64` ở GitHub environment production. Tài khoản triển khai chỉ cần quyền đọc/cập nhật Deployment trong namespace `synapse` và đọc rollout. Nếu API K3s chỉ ở mạng riêng, chạy riêng job deploy trên runner có đường kết nối tới mạng đó. Không chạy workflow pull request từ bên ngoài trên runner production.

## Cấu hình SonarQube

1. Tạo project có key `synapse` trên SonarQube. Đặt nhánh chính trên SonarQube trùng với GitHub là `main`.
2. Chọn Quality Profile cho JavaScript và TypeScript. Có thể bắt đầu với **Sonar way**, rồi tạo profile riêng và bật các rule về cách đặt tên hoặc quy ước viết code mà dự án cần. Profile xác định các rule được phân tích. Quality Gate xác định điều kiện để pipeline được tiếp tục.
3. Tạo project analysis token cho project `synapse`. Trong GitHub, vào **Settings → Secrets and variables → Actions**, tạo secret `SONAR_TOKEN` và variable `SONAR_HOST_URL`. URL phải truy cập được từ runner. Với runner GitHub-hosted, dùng URL HTTPS của server có kết nối từ runner.
4. Sau khi merge vào `main`, mở **Synapse CI/CD** và xem job SonarQube để lấy kết quả và đường dẫn báo cáo. Nếu thiếu `SONAR_HOST_URL` hoặc `SONAR_TOKEN`, job ghi thông báo và bỏ qua bước quét. Khi cả hai đã được cấu hình, lỗi quét hoặc Quality Gate không đạt sẽ chặn phát hành và triển khai.

`sonar-project.properties` khai báo phạm vi quét gồm client Next.js, API, review worker và TypeScript contracts. Thư mục `tests` được khai báo riêng. Pipeline hiện chưa xuất báo cáo LCOV. Cần bổ sung báo cáo coverage trước khi áp dụng điều kiện Quality Gate yêu cầu số liệu coverage. Phân tích trong pull request yêu cầu SonarQube Developer Edition trở lên và cấu hình workflow tương ứng. Pipeline hiện tại dùng phân tích nhánh chính để hỗ trợ Community Build.

### Chạy SonarQube Community Build trong Docker

1. Kiểm tra điều kiện Linux trên máy chạy Docker, gồm `vm.max_map_count >= 524288` và `fs.file-max >= 131072`. Với WSL, kiểm tra trong môi trường Linux chạy Docker. [Điều kiện Linux của SonarQube](https://docs.sonarsource.com/sonarqube-community-build/server-installation/pre-installation/linux)
2. Thêm `SONAR_DB_PASSWORD` với mật khẩu riêng vào file `.env` ở thư mục gốc, sau đó chạy lệnh dưới đây tại thư mục gốc.

   ```sh
   docker compose --env-file .env -f infra/compose/sonarqube.yaml up -d
   ```

3. Mở `http://localhost:9000`, đăng nhập lần đầu bằng `admin` / `admin` và đổi mật khẩu quản trị. Tạo project và token theo các bước phía trên.

Stack này có PostgreSQL 17 và volume riêng. Cổng 9000 chỉ được mở trên loopback. Để dùng server từ GitHub Actions, cần URL có thể truy cập từ runner hoặc runner có đường mạng riêng đến SonarQube. Để dừng stack và giữ dữ liệu, dùng `docker compose --env-file .env -f infra/compose/sonarqube.yaml stop`.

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
