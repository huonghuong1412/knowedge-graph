# Phát hành và vận hành · Đặc tả nghiệp vụ

## Mục tiêu

Mỗi thay đổi phải qua kiểm tra tự động trước khi được đưa lên website. Người vận hành có thể xác định phiên bản đang chạy, theo dõi lỗi và trở về một phiên bản tương thích khi có sự cố.

## Luồng phát hành

1. Khi mở, mở lại hoặc cập nhật commit của pull request, GitHub kiểm tra tên nhánh nguồn và quét các thư viện npm của client, API và worker. Hai kết quả hiển thị riêng trong tab **Checks**.
2. Sau khi merge vào `main`, GitHub dựng image và chạy kiểm thử tích hợp. Nếu SonarQube đã được cấu hình đầy đủ, GitHub cũng gửi mã nguồn để phân tích. Kiểm thử tự động kiểm tra luồng đăng nhập, phân quyền kho và AI review mô phỏng.
3. GitHub phát hành ba phiên bản khi kiểm thử tích hợp đạt. Nếu SonarQube được bật, ngưỡng chất lượng cũng phải đạt.
4. Khi môi trường online đã cấu hình và bật triển khai, hệ thống đưa các phiên bản đó lên K3s rồi kiểm tra địa chỉ HTTPS.
5. Người vận hành xem từng bước trong GitHub Actions, lưu lượng và lỗi trong Grafana. Việc mở ứng dụng qua URL công khai vẫn yêu cầu đăng nhập để xem kho cá nhân.

## Nghiệm thu

| Tình huống | Kết quả |
|---|---|
| Nhánh nguồn là `feat/knowledge-graph` | Check tên nhánh đạt. |
| Nhánh nguồn là `Feature/Knowledge_Graph` | Check tên nhánh thất bại và hiển thị ví dụ tên hợp lệ. |
| Dependency có lỗ hổng High hoặc Critical | Check bảo mật thất bại và hiển thị ứng dụng bị ảnh hưởng. Khi ruleset yêu cầu check này, pull request chưa thể merge. |
| Pull request đang được review | Hai check trước merge chạy. Build, kiểm thử tích hợp, SonarQube, phát hành và triển khai chờ thay đổi vào `main`. |
| Kiểm thử tích hợp thất bại trên `main` | Không phát hành image cho bản thay đổi đó. |
| SonarQube thiếu URL máy chủ hoặc token | GitHub Actions ghi lý do bỏ qua bước quét. Nếu kiểm thử tích hợp đạt, phiên bản tiếp tục tới bước phát hành. |
| SonarQube đã cấu hình nhưng quét lỗi hoặc ngưỡng chất lượng không đạt | Phiên bản dừng trước bước phát hành. |
| Kiểm thử và ngưỡng chất lượng đều đạt | GitHub phát hành đúng các image đã dùng trong kiểm thử. |
| Đã phát hành nhưng chưa bật triển khai tự động | Image có trên GHCR. Phiên bản đang chạy trên K3s tiếp tục phục vụ người dùng. |
| Bản triển khai đi vào hoạt động | Website mở qua HTTPS và người dùng vẫn xem được ghi chú của mình. |
| Cập nhật một Pod | Kho kiến thức vẫn còn trong PostgreSQL. |
| Một số review bị chậm | Dashboard cho thấy các tác vụ đang chờ để người vận hành điều tra. |
| Bản triển khai lỗi | GitHub hiển thị job thất bại. Người vận hành có thể triển khai lại phiên bản tương thích trước. |

## Xem dữ liệu trong môi trường local

Người vận hành có thể bật Adminer để kiểm tra dữ liệu PostgreSQL bằng trình duyệt. Sau khi API khởi tạo dữ liệu, có thể đối chiếu các bảng tài khoản, ghi chú, liên kết và yêu cầu AI review. Giao diện yêu cầu thông tin đăng nhập cơ sở dữ liệu và chỉ truy cập được trên máy chạy Compose.
