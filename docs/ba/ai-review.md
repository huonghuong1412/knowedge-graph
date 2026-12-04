# AI review · Đặc tả nghiệp vụ

## Mục tiêu

AI giúp người dùng phát hiện đoạn diễn đạt chưa rõ, chỗ dễ gây mâu thuẫn và nhận định cần nguồn. Người dùng giữ quyền quyết định nội dung cuối cùng.

## Luồng sử dụng

1. Người dùng nhập hoặc sửa ghi chú và có thể bấm **Lưu ghi chú** ngay. Hộp soạn nêu tên nhà cung cấp hiện tại, **OpenAI** hoặc **DeepSeek**, và thông báo tiêu đề, nội dung sẽ được gửi đi khi bấm **AI review**.
2. Trong khi chờ, người dùng nhìn thấy trạng thái xử lý. Khi hoàn tất, giao diện hiển thị tóm tắt, góp ý chỉnh sửa và mục **Kiến thức liên quan** nếu có. Mỗi chủ đề có một mô tả ngắn về mối liên hệ với ghi chú.
3. Chọn **Dùng phản hồi AI làm nội dung** để đưa tóm tắt, góp ý và kiến thức liên quan vào ô nội dung. Tiêu đề và URL nguồn được giữ nguyên.
4. Chọn **Lưu ghi chú** để lưu nội dung đang soạn. Người dùng có thể sửa thêm, lưu bản gốc hoặc lưu phản hồi AI.
5. Nếu AI lỗi hoặc mất nhiều thời gian, bản nhập vẫn còn để người dùng lưu, chỉnh sửa hoặc thử review lại.

## Nghiệm thu

| Tình huống | Kết quả |
|---|---|
| Tạo hoặc sửa ghi chú chưa review | Có thể lưu trực tiếp. |
| Review hoàn tất, nội dung giữ nguyên | Có thể lưu. |
| Người dùng dùng phản hồi của AI | Ô nội dung chứa tóm tắt, góp ý và kiến thức liên quan. Bấm lưu để ghi vào kho. |
| AI tìm thấy chủ đề liên quan | Hiện tối đa bốn chủ đề để học tiếp, mỗi chủ đề có lời giải thích ngắn. Người dùng có thể tự tạo ghi chú cho chủ đề quan tâm. |
| Ghi chú có quá ít ngữ cảnh | Mục kiến thức liên quan có thể không xuất hiện. Người dùng vẫn có thể lưu sau khi review hoàn tất. |
| Đổi tiêu đề, nội dung hoặc URL nguồn sau review | Có thể lưu bản đã chỉnh mà không cần review lại. |
| Review lỗi hoặc dịch vụ bận | Hiện thông báo, giữ phần đang nhập trong hộp thoại. |
| Nhà cung cấp đổi trong khi soạn | Yêu cầu chưa được gửi. Hộp soạn cập nhật tên và người dùng bấm review lại khi sẵn sàng. |
| Đang sửa ghi chú đã cập nhật từ thiết bị khác | Yêu cầu mở lại ghi chú trước khi lưu tiếp. |
| Tài khoản khác biết mã review | Không xem được góp ý hoặc sử dụng kết quả đó. |

AI review có thể nêu chỗ cần kiểm chứng. Người dùng chịu trách nhiệm xác minh và trích dẫn nguồn khi cần.
