# Topic và đồ thị con · Đặc tả nghiệp vụ

**Tổng quan** hiển thị các category. Mở category **Phát triển web** để thấy các topic như **Next.js** và **React**. Mỗi topic hoạt động như một trang chứa ghi chú con. Trong **Next.js**, bạn có thể chọn **Danh sách** để đọc CSR, SSR và Auth.js hoặc chọn **Đồ thị** để xem chúng liên kết với nhau như thế nào.

## Luồng chính

1. Chọn **Mở topic** từ danh sách, hoặc mở một ghi chú trên đồ thị rồi chọn **Mở đồ thị con**.
2. Chọn **Ghi chú con** để tạo trong topic đang xem. Khi tạo từ tổng quan, Synapse có thể đề xuất topic phù hợp sau AI review để người dùng xác nhận.
3. Khi lưu, Synapse ưu tiên tạo cạnh tới ghi chú liên quan trong cùng topic. Nếu kết quả liên quan rõ ràng ở nhánh khác, cạnh đó xuất hiện trong chi tiết của ghi chú.
4. Tìm theo tiêu đề ở bất kỳ cấp nào. Khi chọn kết quả, Synapse mở đúng nhánh và hiển thị ghi chú. Dùng **Quay lại** hoặc breadcrumb để trở về cấp trước.
5. Chọn **Chuyển topic** để đổi cha hoặc đưa ghi chú về cấp category. Các ghi chú con đi theo ghi chú đã chuyển.

## Tiêu chí nghiệm thu

| Tình huống | Kết quả |
|---|---|
| Mở topic Next.js | Đồ thị con mở ngay và tự căn các nút con trực tiếp vào khung. Có thể chuyển sang danh sách. |
| Tạo ghi chú liên quan | Có cạnh tự động khi tìm được ghi chú phù hợp. |
| Tạo ghi chú chưa có mối liên hệ rõ ràng | Ghi chú đứng độc lập trong nhánh. |
| Mở cạnh sang React từ một ghi chú Next.js | Giao diện chuyển sang đúng nhánh và mở ghi chú đích. |
| Xóa ghi chú cha | Các con trực tiếp xuất hiện lại ở cấp category. |
