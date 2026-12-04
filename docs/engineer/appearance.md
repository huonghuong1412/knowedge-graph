# Giao diện sáng và tối · Thiết kế kỹ thuật

Next.js đặt `data-theme` trên phần tử HTML trước khi React khởi tạo. Giá trị lấy từ `localStorage` với khóa `synapse-theme`, mặc định theo `prefers-color-scheme`. Nút chuyển chế độ được dùng ở trang đồ thị và trang usage. Client lắng nghe thay đổi tùy chọn hệ điều hành và thay đổi từ tab khác.

CSS dùng biến màu dùng chung cho nền, văn bản, nút, hộp thoại, báo lỗi và bảng usage. Cytoscape có bảng màu riêng cho nhãn, cạnh và vùng chọn. `MutationObserver` cập nhật stylesheet của canvas khi theme đổi, giữ vị trí nút và mức thu phóng vì dữ liệu đồ thị không được dựng lại.

Kiểm tra bằng cách chuyển chế độ từ đồ thị, mở báo cáo, tải lại, rồi quay về một nút. Quan sát độ tương phản của nhãn nút, nhãn cạnh, phần review và bảng usage ở cả hai chế độ. Với trình duyệt chưa có lựa chọn lưu, đổi tùy chọn hệ điều hành và xác nhận UI chuyển theo.
