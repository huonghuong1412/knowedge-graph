# Phân loại và tự nối ghi chú · Đặc tả nghiệp vụ

Khi tạo ghi chú, người dùng có thể lưu ngay hoặc yêu cầu AI review. Nếu dùng kết quả review, chủ đề AI đề xuất xuất hiện trong phần review và ngăn chi tiết sau khi lưu. Ghi chú lưu trực tiếp từ tổng quan xuất hiện trong **Chưa phân loại**. Ghi chú tạo trong một topic được lưu vào topic đó.

| Tình huống | Kết quả |
|---|---|
| Kho chưa có ghi chú | Ghi chú đầu tiên xuất hiện thành một nút độc lập. |
| Có ghi chú liên quan | Synapse ưu tiên nối nút mới với các ghi chú phù hợp trong cùng topic. |
| Không có dấu hiệu liên quan | Nút mới xuất hiện độc lập. |
| Có tài khoản khác lưu cùng chủ đề | Ghi chú chỉ nối với các nút trong kho của tài khoản hiện tại. |
| Người dùng thấy cạnh chưa phù hợp | Có thể xóa cạnh và tạo liên kết khác bằng các thao tác hiện có. |

Ví dụ, kho đã có **Chỉ mục** và **PostgreSQL**. Khi thêm **Chỉ mục B-tree**, ghi chú mới có thể nối vào **Chỉ mục** vì tiêu đề liên quan trực tiếp hơn, kể cả khi **PostgreSQL** được tạo sau.
