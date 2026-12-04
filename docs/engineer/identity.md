# Định danh · Thiết kế kỹ thuật

## Phân ranh client và API

Auth.js chạy trong Next.js với JWT mã hóa trong cookie HTTP-only. Credentials provider gọi NestJS để đăng ký hoặc đăng nhập. NestJS xác thực, tạo phiên ở PostgreSQL và trả cookie phiên cho máy chủ Next.js. Auth.js giữ cookie NestJS bên trong JWT mã hóa. Client gọi `/api/*` qua route xử lý của Next.js, nơi chỉ chuyển tiếp các đường dẫn và phương thức được liệt kê.

NestJS tự xác định `owner_id` ở mỗi request qua cookie phiên. Next.js và NestJS đều kiểm tra Origin khi ghi. Production dùng HTTPS và cookie Secure. Khi đăng xuất, NestJS hủy phiên rồi Auth.js xóa cookie phía Next.js. Mật khẩu dùng scrypt với tham số cũ để đọc các tài khoản đã có.

## Google OIDC

Auth.js xử lý redirect, state, PKCE và nonce. Tạo OAuth client loại Web, đăng ký callback `<AUTH_URL>/api/auth/callback/google`. Local dùng `http://localhost:8080/api/auth/callback/google`. Compose nhận `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET`, sau đó ánh xạ sang biến `AUTH_GOOGLE_ID` và `AUTH_GOOGLE_SECRET` của Auth.js. NestJS dùng cùng client ID để kiểm chứng audience của ID token.

Next.js gửi ID token đến `/internal/identity/google` với `IDENTITY_BRIDGE_SECRET`. NestJS xác minh chữ ký, hạn dùng, issuer, audience và email đã xác minh. Bảng `google_identities` ánh xạ `sub` đến tài khoản. Nếu email đã thuộc tài khoản mật khẩu, người dùng đăng nhập trước rồi chủ động liên kết. API kiểm tra phiên hiện tại và email Google khớp với tài khoản đích.

Migration `003_google.sql` cho phép tài khoản Google có `password_hash` là NULL. Khóa phiên, khóa bridge và Google client secret phải được lưu ở cấu hình bí mật.

## Kiểm tra

| Kịch bản | Kết quả mong đợi |
|---|---|
| Credentials qua Auth.js | `/api/me` trả đúng tài khoản và `/api/graph` chỉ trả kho của tài khoản đó. |
| Đăng xuất | Phiên NestJS cũ bị hủy và cookie Auth.js bị xóa. |
| OAuth hợp lệ lần đầu | Tạo tài khoản và một ánh xạ Google. |
| Trùng email, chưa đăng nhập | Hiện hướng dẫn đăng nhập để liên kết. |
| Google đã gắn với tài khoản khác | Báo xung đột và giữ nguyên dữ liệu. |

CI kiểm tra Credentials bằng tài khoản seed. OAuth thật cần chạy trên môi trường đã đăng ký callback.
