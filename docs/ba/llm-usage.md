# Báo cáo sử dụng LLM · Đặc tả nghiệp vụ

Trong thanh trên của Synapse, chọn **LLM usage** để xem lượt gọi AI của tài khoản. Có thể đổi khoảng thời gian giữa 7, 30 và 90 ngày, xem token theo nhà cung cấp và model hoặc mở từng lượt trong lịch sử.

Để xem riêng một ghi chú, mở nút trong đồ thị rồi chọn **LLM usage** trong ngăn chi tiết. Từ lịch sử, bấm tên ghi chú để quay lại nút tương ứng. Review của ghi chú mới hiện là **Chưa gắn ghi chú** cho đến khi lưu ghi chú bằng review đó. Khi review một ghi chú đã có, lượt gọi được gắn vào ghi chú đang sửa ngay.

| Tình huống | Kết quả mong đợi |
|---|---|
| AI trả đầy đủ thông tin token | Báo cáo hiển thị token đầu vào, đầu ra và tổng token. |
| AI không trả số token | Lượt gọi vẫn được đếm. Ô token hiện dấu gạch. |
| Review cần thử lại | Mỗi lần gọi được ghi thành một lượt. |
| Chạy với chế độ mô phỏng | Báo cáo ghi rõ **Mô phỏng** và để trống token. |
| Ghi chú đã bị xóa | Vẫn xem được lượt gọi đã ghi, với trạng thái **Ghi chú đã xóa**. |

Mỗi người chỉ xem được usage của tài khoản mình. Báo cáo hiện tập trung vào mức sử dụng token và lượt gọi.
