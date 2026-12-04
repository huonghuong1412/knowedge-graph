# AI review · Thiết kế kỹ thuật

## Giao tiếp giữa dịch vụ

1. `POST /api/reviews` nhận tiêu đề, nội dung, URL nguồn và `noteId`/`revision` nếu là bản sửa. API kiểm tra chủ sở hữu, tính SHA-256 trên ba trường đã chuẩn hóa và ghi `review_requests` cùng `review_outbox` trong một giao dịch. API trả HTTP 202 cùng mã review.
2. Outbox dùng `FOR UPDATE SKIP LOCKED` để nhiều API replica có thể xử lý các lô riêng. Chỉ xóa sự kiện sau khi Kafka xác nhận. Lỗi giữa lúc publish và commit có thể tạo bản sao. Sự kiện `review.requested.v1` chỉ có `reviewId`, dùng cùng ID làm partition key.
3. Worker claim tác vụ qua `/internal/reviews/:id/claim` bằng khóa bridge riêng. PostgreSQL ghi lease có hạn 90 giây. Worker kiểm tra provider của tác vụ trước khi gửi tiêu đề và nội dung, rồi trả kết quả kèm lease token qua `PUT /internal/reviews/:id/result`. Worker giữ message chưa xác nhận trong lúc hoàn tất; sau khi container lỗi, Kafka có thể giao lại tác vụ. Lease hết hạn cho phép tác vụ được nhận lại. Một lần gọi AI có thể lặp nếu worker dừng sau khi gọi AI nhưng trước khi lưu kết quả.
4. API chấp nhận trạng thái cuối một lần và xóa bản chụp tiêu đề/nội dung khỏi hàng review. Phản hồi `GET /api/reviews/:id` chỉ trả mã, trạng thái và nhận xét cho chủ sở hữu. Client polling khi hộp soạn thảo mở và hủy hiển thị kết quả cũ nếu nội dung đã đổi.
5. Lưu không cần review ID. Nếu client gửi review ID, API xác minh chủ sở hữu, ghi chú, revision và trạng thái review. Việc tiêu thụ review và ghi note diễn ra trong cùng giao dịch. Mọi lần sửa ghi chú đều kiểm tra revision để tránh ghi đè từ tab khác.

## Kiến thức liên quan

Worker yêu cầu cả OpenAI và DeepSeek trả thêm `relatedTopics` trong cùng phản hồi review. Mảng chứa tối đa bốn mục. Mỗi mục có `title` tối đa 120 ký tự và `explanation` tối đa 500 ký tự. Worker có thể nhận mảng rỗng khi ghi chú thiếu ngữ cảnh. Trình kiểm tra ở API vẫn chấp nhận phản hồi đời cũ thiếu trường này.

Danh sách được lưu trong JSON kết quả review hiện có. Client hiển thị dưới mục **Kiến thức liên quan** trong trình soạn thảo, riêng với các góp ý sửa nội dung. Nguồn dữ liệu là nội dung ghi chú đang review. Các mục này là gợi ý học tiếp. Quy tắc tự liên kết vẫn chỉ dùng các nút đã lưu trong kho của tài khoản.

## Lưu trực tiếp hoặc dùng phản hồi AI

Khi review hoàn tất, API dựng `responseBody` từ tóm tắt, góp ý và kiến thức liên quan. Client hiển thị các phần này và cho phép thay nội dung ghi chú bằng `responseBody`. Tiêu đề, URL nguồn và vị trí topic vẫn lấy từ trình soạn thảo.

Khi lưu đúng phản hồi AI, client gửi `acceptAiResponse: true` cùng review ID. API tự dựng lại nội dung để đối chiếu và kiểm tra hàm băm của URL nguồn. Với bản gốc đã review, API đối chiếu fingerprint. Nếu người dùng sửa thêm, client lưu như bản tự soạn. Ghi chú mới dùng review sẽ gắn usage với nút trong cùng giao dịch. Nếu lưu trực tiếp từ tổng quan, ghi chú chưa có category đi vào **Chưa phân loại**.

## Cấu hình và xử lý lỗi

- `KAFKA_BROKERS` cấu hình broker. Consumer group `synapse-review-v1` lưu vị trí xử lý. PostgreSQL có index cho outbox và tập review đang chờ.
- `REVIEW_PROVIDER` nhận `openai` hoặc `deepseek` và phải dùng cùng giá trị trên API và worker. Chỉ worker nhận `REVIEW_API_KEY` và `REVIEW_MODEL`. Với OpenAI, các biến `OPENAI_API_KEY` và `OPENAI_MODEL` cũ còn dùng được khi biến tương ứng mới chưa có giá trị. Ví dụ `REVIEW_MODEL=deepseek-flash` cho DeepSeek. Hai provider dùng Responses API với cùng JSON Schema.
- Mỗi lần gọi có thời gian chờ 16 giây, tối đa 3 lần thử cho lỗi mạng, HTTP 429 hoặc 5xx. Kết quả phải hợp lệ theo schema và giới hạn độ dài. Prompt xem văn bản ghi chú như dữ liệu và không yêu cầu công cụ ngoài.
- Review qua DeepSeek tắt Thinking Mode bằng `reasoning.effort=none`. Khi Thinking Mode được bật, token suy luận có thể dùng hết ngân sách đầu ra trước khi model kịp trả JSON review.
- `REVIEW_PROVIDER=stub` chỉ hoạt động ngoài production. Redis giới hạn review theo tài khoản và trả lỗi tạm thời khi Redis chưa sẵn sàng.
- Đồ thị báo lỗi review và giữ bản nháp trong hộp soạn thảo. App chưa có bản nháp bền vững qua tải lại trang. Structured Outputs kiểm soát định dạng; nhận định của AI vẫn cần người dùng đánh giá.

### Đổi nhà cung cấp

Client lấy tên qua `GET /api/reviews/provider` và gửi ID provider cùng yêu cầu review. API trả HTTP 409 nếu ID đó đã cũ. Migration 005 lưu provider trên từng tác vụ. Tác vụ cũ mặc định thuộc OpenAI. Worker đánh dấu lỗi khi provider của tác vụ khác với provider đang cấu hình, tránh gửi nội dung sang dịch vụ khác.

Khi nâng cấp từ bản chưa hỗ trợ nhiều provider, triển khai API, client và worker với OpenAI trước. Đợi các review đang chờ hoàn tất rồi đổi cấu hình. Với Docker Compose, sau khi cập nhật `.env`, áp dụng cho API và worker bằng `docker compose up -d --no-deps api review-worker`. Nếu chỉ đổi model trong cùng provider, chỉ cần áp dụng lại cho worker. Với K3s, provider và model nằm trong ConfigMap, còn khóa nằm trong Secret. Đổi khóa sẽ cần tạo lại Pod worker để nạp giá trị.

## Kiểm tra

CI dùng Kafka và Redis thật trong Compose, dùng stub thay cho dịch vụ AI bên ngoài. Bài tích hợp kiểm tra tạo và sửa ghi chú trực tiếp, lưu phản hồi AI, từ chối yêu cầu gắn review khi nội dung hoặc nguồn không khớp, cùng quyền truy cập và xử lý phiên bản. Kiểm tra trực tiếp OpenAI hoặc DeepSeek cần môi trường thử nghiệm và khóa tương ứng.
