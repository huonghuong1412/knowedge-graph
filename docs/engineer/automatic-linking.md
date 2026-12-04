# Phân loại và tự nối ghi chú · Thiết kế kỹ thuật

Worker bổ sung một trường chủ đề vào kết quả AI review. Kết quả được kiểm tra kiểu và độ dài trước khi lưu. OpenAI vẫn chỉ nhận tiêu đề và nội dung của ghi chú đang review. API xếp hạng các nút đã lưu bằng dữ liệu PostgreSQL trong phạm vi tài khoản.

## Quy tắc chọn nút

1. Lấy tối đa 100 nút mới nhất và 100 nút mới nhất có cùng chủ đề, gộp theo ID. Các nút được sắp theo thời điểm tạo rồi ID.
2. Chấm điểm bằng từ khóa trong tiêu đề, mức trùng với phần đầu nội dung và chủ đề trùng. So khớp từ khóa bỏ dấu tiếng Việt. Trùng tiêu đề có trọng số cao hơn trùng chủ đề hoặc nội dung.
3. Nếu điểm bằng nhau, giữ nút mới nhất. Nếu kho trống, ghi chú đầu tiên không có cạnh tự động.

## Lưu và tương thích

API tiêu thụ kết quả review, khóa thao tác tạo theo tài khoản, giữ khóa tham chiếu của các ứng viên, rồi lưu ghi chú và cạnh có hướng trong cùng giao dịch PostgreSQL. Nếu ghi cạnh lỗi, giao dịch rollback cả ghi chú và việc tiêu thụ review. Phản hồi tạo ghi chú trả cạnh mới để client cập nhật ngay đồ thị.

Migration 004 thêm thời điểm tạo và chủ đề. Với ghi chú đã tồn tại, thời điểm cập nhật là mốc gần đúng vì schema cũ chưa lưu thời điểm tạo. Ghi chú cũ giữ chủ đề rỗng. API vẫn chấp nhận kết quả review cũ chưa có trường chủ đề, nên có thể triển khai API và worker theo từng bước. Luồng sửa ghi chú giữ chủ đề và các cạnh hiện có.

## Nghiệm thu kỹ thuật

- Tạo ghi chú đầu tiên của hai tài khoản khác nhau. Cả hai không có cạnh tự động.
- Tạo ghi chú tiếp theo. Kiểm tra chủ đề được lưu và cạnh xuất hiện trong dữ liệu đồ thị.
- Tạo nút mới khi một nút cũ khớp tiêu đề hơn nút mới nhất. Kiểm tra cạnh chọn nút có nội dung phù hợp hơn.
- Tạo đồng thời hai ghi chú trong kho trống. Kiểm tra chỉ có một nút gốc và một cạnh. Thực hiện kiểm tra này trên môi trường tích hợp.
