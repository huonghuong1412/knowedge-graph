# Phân loại và tự nối ghi chú · Thiết kế kỹ thuật

Worker bổ sung một trường chủ đề vào kết quả AI review. Kết quả được kiểm tra kiểu và độ dài trước khi lưu. Nhà cung cấp AI được cấu hình chỉ nhận tiêu đề và nội dung của ghi chú đang review. API xếp hạng các nút đã lưu bằng dữ liệu PostgreSQL trong phạm vi tài khoản.

## Quy tắc chọn nút

1. Lấy tối đa 100 nút mới nhất trong kho và 100 nút mới nhất thuộc cùng topic hoặc category gốc, gộp theo ID.
2. Chấm điểm bằng từ khóa trong tiêu đề và phần đầu nội dung. Một tiêu đề được nhắc trực tiếp trong ghi chú mới có trọng số cao hơn. So khớp bỏ dấu tiếng Việt.
3. Chọn tối đa hai nút cùng nhánh và một nút khác nhánh với ngưỡng cao hơn. Khi các ứng viên dưới ngưỡng, ghi chú được lưu độc lập. [Topic và đồ thị con](topic-graphs.md)

## Lưu và tương thích

API tiêu thụ kết quả review, khóa thao tác tạo theo tài khoản, giữ khóa tham chiếu của các ứng viên, rồi lưu ghi chú và cạnh có hướng trong cùng giao dịch PostgreSQL. Nếu ghi cạnh lỗi, giao dịch rollback cả ghi chú và việc tiêu thụ review. Phản hồi tạo ghi chú trả cạnh mới để client cập nhật ngay đồ thị.

Migration 004 thêm thời điểm tạo và chủ đề. Với ghi chú đã tồn tại, thời điểm cập nhật là mốc gần đúng vì schema cũ chưa lưu thời điểm tạo. Ghi chú cũ giữ chủ đề rỗng. API vẫn chấp nhận kết quả review cũ chưa có trường chủ đề, nên có thể triển khai API và worker theo từng bước. Luồng sửa ghi chú giữ chủ đề và các cạnh hiện có.

## Nghiệm thu kỹ thuật

- Tạo ghi chú đầu tiên của hai tài khoản khác nhau. Cả hai không có cạnh tự động.
- Tạo ghi chú liên quan. Kiểm tra chủ đề được lưu và cạnh xuất hiện trong dữ liệu đồ thị.
- Tạo nút mới khi một nút cũ khớp tiêu đề hơn nút mới nhất. Kiểm tra cạnh chọn nút có nội dung phù hợp hơn.
- Tạo đồng thời hai ghi chú có tiêu đề liên quan trong kho trống. Kiểm tra cả hai ghi chú được lưu và một cạnh tự động nối chúng.
