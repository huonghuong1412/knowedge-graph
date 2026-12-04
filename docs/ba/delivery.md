# Phát hành và vận hành · Đặc tả nghiệp vụ

## Mục tiêu

Mỗi thay đổi phải qua kiểm tra tự động trước khi được đưa lên website. Người vận hành có thể xác định phiên bản đang chạy, theo dõi lỗi và trở về một phiên bản tương thích khi có sự cố.

## Luồng phát hành

1. Khi mở hoặc cập nhật pull request, GitHub dựng phiên bản cho client, API và worker. Kiểm thử tự động kiểm tra luồng đăng nhập, phân quyền kho và AI review mô phỏng.
2. Khi thay đổi vào nhánh chính, GitHub chạy lại kiểm thử và gửi mã nguồn đến SonarQube để phân tích theo bộ quy tắc của dự án. Người vận hành có thể mở báo cáo để xem vấn đề và vị trí trong mã nguồn.
3. GitHub chỉ phát hành ba phiên bản đã qua kiểm thử khi kiểm thử tích hợp và ngưỡng chất lượng SonarQube đều đạt.
4. Khi môi trường online đã cấu hình và bật triển khai, hệ thống đưa các phiên bản đó lên K3s rồi kiểm tra địa chỉ HTTPS.
5. Người vận hành xem từng bước trong GitHub Actions, lưu lượng và lỗi trong Grafana. Việc mở ứng dụng qua URL công khai vẫn yêu cầu đăng nhập để xem kho cá nhân.

## Nghiệm thu

| Tình huống | Kết quả |
|---|---|
| Kiểm tra tự động thất bại | Không phát hành image cho bản thay đổi đó. |
| SonarQube chưa được cấu hình hoặc ngưỡng chất lượng không đạt | GitHub Actions hiển thị bước chất lượng thất bại trên nhánh chính. Phiên bản đó dừng trước bước phát hành. |
| Kiểm thử và ngưỡng chất lượng đều đạt | GitHub phát hành đúng các image đã dùng trong kiểm thử. |
| Đã phát hành nhưng chưa bật triển khai tự động | Image có trên GHCR. Phiên bản đang chạy trên K3s tiếp tục phục vụ người dùng. |
| Bản triển khai đi vào hoạt động | Website mở qua HTTPS và người dùng vẫn xem được ghi chú của mình. |
| Cập nhật một Pod | Kho kiến thức vẫn còn trong PostgreSQL. |
| Một số review bị chậm | Dashboard cho thấy các tác vụ đang chờ để người vận hành điều tra. |
| Bản triển khai lỗi | GitHub hiển thị job thất bại. Người vận hành có thể triển khai lại phiên bản tương thích trước. |

## Xem dữ liệu trong môi trường local

Người vận hành có thể bật Adminer để kiểm tra dữ liệu PostgreSQL bằng trình duyệt. Sau khi API khởi tạo dữ liệu, có thể đối chiếu các bảng tài khoản, ghi chú, liên kết và yêu cầu AI review. Giao diện yêu cầu thông tin đăng nhập cơ sở dữ liệu và chỉ truy cập được trên máy chạy Compose.
