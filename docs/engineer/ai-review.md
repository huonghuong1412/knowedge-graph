# AI review · Thiết kế kỹ thuật

## Giao tiếp giữa dịch vụ

1. `POST /api/reviews` nhận tiêu đề, nội dung, URL nguồn và `noteId`/`revision` nếu là bản sửa. API kiểm tra chủ sở hữu, tính SHA-256 trên ba trường đã chuẩn hóa và ghi `review_requests` cùng `review_outbox` trong một giao dịch. API trả HTTP 202 cùng mã review.
2. Outbox dùng `FOR UPDATE SKIP LOCKED` để nhiều API replica có thể xử lý các lô riêng. Chỉ xóa sự kiện sau khi Kafka xác nhận. Lỗi giữa lúc publish và commit có thể tạo bản sao. Sự kiện `review.requested.v1` chỉ có `reviewId`, dùng cùng ID làm partition key.
3. Worker claim tác vụ qua `/internal/reviews/:id/claim` bằng khóa bridge riêng. PostgreSQL ghi lease có hạn 90 giây. Worker nhận tiêu đề/nội dung, gọi OpenAI và gửi kết quả kèm lease token qua `PUT /internal/reviews/:id/result`. Worker giữ message chưa xác nhận trong lúc hoàn tất; sau khi container lỗi, Kafka có thể giao lại tác vụ. Lease hết hạn cho phép tác vụ được nhận lại. Một lần gọi AI có thể lặp nếu worker dừng sau khi gọi AI nhưng trước khi lưu kết quả.
4. API chấp nhận trạng thái cuối một lần và xóa bản chụp tiêu đề/nội dung khỏi hàng review. Phản hồi `GET /api/reviews/:id` chỉ trả mã, trạng thái và nhận xét cho chủ sở hữu. Client polling khi hộp soạn thảo mở và hủy hiển thị kết quả cũ nếu nội dung đã đổi.
5. Khi lưu, API xác minh chủ sở hữu, mã ghi chú, revision, fingerprint và review đã hoàn tất. Việc đánh dấu review đã dùng và ghi note diễn ra trong một giao dịch. Hai tab ghi đè sẽ nhận HTTP 409.

## Cấu hình và xử lý lỗi

- `KAFKA_BROKERS` cấu hình broker. Consumer group `synapse-review-v1` lưu vị trí xử lý. PostgreSQL có index cho outbox và tập review đang chờ.
- `OPENAI_API_KEY` và `OPENAI_MODEL` chỉ cấp cho worker. Mỗi lần gọi có thời gian chờ 16 giây, tối đa 3 lần thử cho lỗi mạng, HTTP 429 hoặc 5xx. Kết quả phải hợp lệ theo schema và giới hạn độ dài. Prompt xem văn bản ghi chú như dữ liệu và không yêu cầu công cụ ngoài.
- `REVIEW_PROVIDER=stub` chỉ hoạt động ngoài production. Redis giới hạn review theo tài khoản và trả lỗi tạm thời khi Redis chưa sẵn sàng.
- Đồ thị báo lỗi review và giữ bản nháp trong hộp soạn thảo. App chưa có bản nháp bền vững qua tải lại trang. Structured Outputs kiểm soát định dạng; nhận định của AI vẫn cần người dùng đánh giá.

## Kiểm tra

CI dùng Kafka và Redis thật trong Compose, dùng stub thay cho OpenAI. Bài tích hợp kiểm tra người dùng khác không đọc/tiêu thụ review, bản đã chỉnh sửa không được lưu bằng review cũ, review không được dùng hai lần và bản cập nhật lỗi thời nhận xung đột. Sự cố worker giữa giai đoạn claim và ghi kết quả cần kiểm tra thêm khi có cụm chạy được.
