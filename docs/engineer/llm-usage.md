# Báo cáo sử dụng LLM · Thiết kế kỹ thuật

## Thu thập và lưu trữ

Worker đọc model và trường `usage` từ Responses API của OpenAI hoặc DeepSeek. Bản ghi gồm token đầu vào, đầu ra, tổng, phần cache và phần suy luận nếu nhà cung cấp trả về. Worker ghi thêm thời lượng xử lý và kết quả của từng lượt gọi, bao gồm các lần thử lại. Trường token thiếu được lưu là NULL. Stub được ghi rõ là **Mô phỏng** và để trống token.

[OpenAI Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create) · [DeepSeek Responses API](https://api-docs.deepseek.com/guides/responses_api/)

Worker gọi `PUT /internal/reviews/:id/usage/:attemptId` với bearer token nội bộ và lease token của review. Mỗi lượt gọi có UUID riêng. API kiểm tra lease, lưu vào PostgreSQL và xử lý gửi lặp theo UUID. Việc ghi usage diễn ra trước khi kết thúc review. Nếu worker dừng sau khi provider đã xử lý nhưng trước khi lưu bản ghi, báo cáo có thể thiếu lượt đó. Đây là số liệu thu thập từ ứng dụng, còn đối soát hóa đơn dùng dữ liệu của nhà cung cấp.

## Liên kết ghi chú và phân quyền

Migration 007 tạo bảng `llm_usage` tham chiếu `review_requests` và thêm `saved_note_id`. Với review khi sửa, truy vấn nối qua `review_requests.note_id`. Với review khi tạo, ghi chú chưa có ID vào lúc gọi AI. Khi người dùng lưu, API gắn `saved_note_id` trong cùng giao dịch với thao tác tạo ghi chú. Review khác của bản nháp giữ trạng thái chưa gắn. Nếu ghi chú bị xóa, lịch sử usage vẫn hiển thị nhưng không còn đường dẫn đến nút.

`GET /api/usage` dùng phiên đăng nhập, xử lý khoảng 7, 30 hoặc 90 ngày và nhận tùy chọn `note`, `page`. API tổng hợp theo provider và model, rồi trả tối đa 50 lượt cho mỗi trang. Khi lọc theo ID thuộc tài khoản khác, truy vấn không trả tiêu đề hay usage của tài khoản đó.

## Kiểm tra

- Dùng AI stub và tạo một review. Báo cáo hiện lượt mô phỏng nhưng các ô token là dấu gạch.
- Lưu ghi chú và mở báo cáo từ chi tiết nút. Kiểm tra cùng lượt review xuất hiện ở báo cáo theo nút.
- Review một ghi chú đã tồn tại và kiểm tra lượt gọi xuất hiện ngay dưới nút đó.
- Đăng nhập tài khoản khác và thử lọc theo ID ghi chú cũ. Kết quả phải rỗng.
- Trên môi trường được phép gọi provider thật, đối chiếu dữ liệu token với trường `usage` của phản hồi. Các lượt trước khi bật ghi usage không được hồi tố.
