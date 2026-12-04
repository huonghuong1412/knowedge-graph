# Phân loại và tự nối ghi chú · Đặc tả nghiệp vụ

Khi tạo ghi chú, người dùng nhập nội dung, yêu cầu AI review rồi bấm lưu như trước. Chủ đề AI đề xuất xuất hiện trong phần review và trong ngăn chi tiết sau khi lưu. Người dùng không cần chọn vị trí của ghi chú trên đồ thị.

| Tình huống | Kết quả |
|---|---|
| Kho chưa có ghi chú | Ghi chú đầu tiên xuất hiện thành một nút độc lập. |
| Có ghi chú liên quan | Nút mới nối tới ghi chú phù hợp nhất đã có trong kho. |
| Các ghi chú liên quan ngang nhau hoặc không có dấu hiệu liên quan | Nút mới nối tới ghi chú mới nhất trong số các lựa chọn tương ứng. |
| Có tài khoản khác lưu cùng chủ đề | Ghi chú chỉ nối với các nút trong kho của tài khoản hiện tại. |
| Người dùng thấy cạnh chưa phù hợp | Có thể xóa cạnh và tạo liên kết khác bằng các thao tác hiện có. |

Ví dụ, kho đã có **Chỉ mục** và **PostgreSQL**. Khi thêm **Chỉ mục B-tree**, ghi chú mới có thể nối vào **Chỉ mục** vì tiêu đề liên quan trực tiếp hơn, kể cả khi **PostgreSQL** được tạo sau.
