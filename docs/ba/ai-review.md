# AI review · Đặc tả nghiệp vụ

## Mục tiêu

AI giúp người dùng phát hiện đoạn diễn đạt chưa rõ, chỗ dễ gây mâu thuẫn và nhận định cần nguồn. Người dùng giữ quyền quyết định nội dung cuối cùng.

## Luồng sử dụng

1. Người dùng nhập hoặc sửa ghi chú. Hộp soạn thông báo tiêu đề và nội dung sẽ được gửi đến OpenAI khi bấm **AI review**.
2. Trong khi chờ, người dùng nhìn thấy trạng thái xử lý. Khi hoàn tất, giao diện hiển thị đánh giá tóm tắt và các gợi ý.
3. Người dùng có thể chọn **Lưu ghi chú** với đúng phiên bản vừa review, hoặc sửa rồi yêu cầu review lại. Một góp ý cảnh báo vẫn cho phép lưu sau khi người dùng đã xem.
4. Nếu AI lỗi hoặc mất quá nhiều thời gian, bản nhập vẫn còn để người dùng chỉnh sửa hoặc thử lại. Nút lưu chỉ mở khi phiên bản hiện tại có review hoàn tất.

## Nghiệm thu

| Tình huống | Kết quả |
|---|---|
| Tạo hoặc sửa ghi chú chưa review | Chưa thể lưu. |
| Review hoàn tất, nội dung giữ nguyên | Có thể lưu. |
| Đổi tiêu đề, nội dung hoặc URL nguồn sau review | Cần review lại trước khi lưu. |
| Review lỗi hoặc dịch vụ bận | Hiện thông báo, giữ phần đang nhập trong hộp thoại. |
| Đang sửa ghi chú đã cập nhật từ thiết bị khác | Yêu cầu mở lại ghi chú trước khi lưu tiếp. |
| Tài khoản khác biết mã review | Không xem được góp ý hoặc sử dụng kết quả đó. |

AI review có thể nêu chỗ cần kiểm chứng. Người dùng chịu trách nhiệm xác minh và trích dẫn nguồn khi cần.
