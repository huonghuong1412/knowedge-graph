# Topic và đồ thị con · Thiết kế kỹ thuật

## Lưu trữ và truy cập

Migration 008 thêm `parent_note_id` vào `notes`. Mỗi ghi chú có thể làm cha của các ghi chú khác và có tối đa một cha. Khóa ngoại ghép `(owner_id, parent_note_id)` buộc cả hai thuộc cùng tài khoản. Khi xóa cha, PostgreSQL bỏ liên kết cha của các con trực tiếp. Các ghi chú con giữ ID, nội dung, liên kết giữa chúng và báo cáo usage. Kiểm tra vòng lặp dùng CTE đệ quy trên đường đi của cha đích. Hai thao tác tạo và chuyển ghi chú được tuần tự hóa trong phạm vi tài khoản.

Category là nhóm ảo cho các ghi chú cấp gốc, gom theo tên không phân biệt hoa thường. Ghi chú có trước migration xuất hiện trong category hiện tại hoặc **Chưa phân loại**. Mỗi ghi chú có thể chứa một đồ thị riêng.

## Hợp đồng API

| Endpoint | Vai trò |
|---|---|
| `GET /api/graph/overview` | Danh sách category và số nút gốc trong từng nhóm. |
| `GET /api/graph/branch` | Dùng `parent` hoặc `category` để lấy nút con trực tiếp, breadcrumb và các cạnh giữa các nút vừa tải. |
| `GET /api/graph/note/:id` | Nội dung ghi chú, vị trí trong cây và các liên kết đến, đi, kể cả sang nhánh khác. |
| `GET /api/graph/search?q=...` | Tìm tiêu đề toàn kho, hỗ trợ bỏ dấu tiếng Việt và giới hạn 20 kết quả. |
| `POST /api/graph/suggest-parent` | Dùng tiêu đề bản nháp và ghi chú gốc trong tài khoản để đề xuất topic sau review. |
| `PUT /api/notes/:id/parent` | Chuyển topic. `parentId: null` đưa ghi chú về cấp category. |

API trả các nút con dưới dạng dữ liệu rút gọn. Client dùng cùng dữ liệu cho danh sách và Cytoscape. Khi mở ghi chú, client tải nội dung và các cạnh liên quan riêng. Hợp đồng `GET /api/graph` đầy đủ vẫn phục vụ client hiện có.

Canvas mở mặc định khi vào topic. Cytoscape cập nhật kích thước trước layout, đặt các nút vào lưới có khoảng cách và chạy CoSE cho nhánh có liên kết. Nếu nhãn hoặc nút vẫn chồng nhau sau CoSE, canvas dùng lại lưới. Khi vùng vẽ đổi kích thước, client tự căn các phần tử đang hiển thị vào khung.

## Tự nối kiến thức

Khi lưu ghi chú mới, API xếp hạng các ứng viên trong cùng topic hoặc cùng category gốc trước. Hệ thống so khớp từ khóa trong tiêu đề và nội dung, rồi tạo tối đa hai cạnh cùng nhánh và một cạnh khác nhánh khi vượt ngưỡng cao hơn. Ghi chú và các cạnh được lưu trong cùng giao dịch. Người dùng có thể xóa cạnh tự động hoặc tạo cạnh thủ công.

## Nghiệm thu

- Tạo hai ghi chú dưới cùng một cha và xác nhận đồ thị con trả về đúng hai nút và cạnh phù hợp.
- Theo liên kết sang nhánh khác và kiểm tra breadcrumb dẫn đúng tới ghi chú đích.
- Tìm ghi chú bằng tiếng Việt không dấu và mở đúng tầng.
- Thử chuyển cha vào con của nó hoặc chỉ định cha thuộc tài khoản khác. API phải từ chối.
- Xóa cha và kiểm tra ghi chú con xuất hiện lại ở cấp category.
