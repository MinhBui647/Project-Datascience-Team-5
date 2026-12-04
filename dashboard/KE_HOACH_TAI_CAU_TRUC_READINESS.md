# Kế hoạch giao diện Readiness cho người đọc lướt

**Mục tiêu 5 giây:** Giảng viên, bạn cùng lớp hoặc người hâm mộ mở tab và chỉ ra được tính năng nào dùng được, tính năng nào còn hạn chế. Màn đầu có một hình tổng quan. Bấm vào một tính năng mới hiện chi tiết.

## Màn đầu sẽ trông thế nào?

**Kiểm tra dữ liệu** · *Thời điểm lập báo cáo*

| ✓ Dùng được · 3 | △ Có điều kiện · 3 |
|---|---|
| Độ khó lịch đấu | Sức mạnh đội bóng |
| Nhận định trận | Lối chơi |
| Đội hình dự kiến | Theo dõi dự đoán |

Đây là phác thảo một hình tương tác theo [báo cáo hiện có](../Readiness/reports/readiness_report.json). Mỗi tên là một ô có thể chọn. Các ô có cùng kích thước vì mỗi ô đại diện cho một tính năng. Tiêu đề nhóm mang màu, ký hiệu và số lượng. Hàng ngang chỉ dùng để sắp chỗ.

- **Máy tính:** đặt các nhóm cạnh nhau để nhìn thấy cả sáu tính năng. **Điện thoại:** xếp nhóm theo chiều dọc, giữ các ô tên đủ rộng để chạm.
- Nếu báo cáo có tính năng bị chặn, đưa nhóm **Chưa dùng được** lên đầu. Trạng thái lạ vào nhóm **Chưa xác định**. Khi thiếu báo cáo, hiện **Chưa có báo cáo**. Tính các nhóm từ dữ liệu mỗi lần tải.
- Đầu trang giữ nút tải lại. Cảnh báo ảnh hưởng toàn bộ dữ liệu xuất hiện ngay trên hình. Phần giải thích từng tính năng, bộ lọc và bảng kiểm định chỉ xuất hiện khi người xem mở chi tiết.

## Một lần bấm cho biết điều gì?

Chọn **Theo dõi dự đoán** sẽ mở chi tiết ngay dưới hình. Đặt **15/30** cạnh một thanh có mốc 30, ghi **“15 dự đoán đã có kết quả. Cần 30 để công bố tỉ lệ đúng.”** Tử số và ngưỡng lấy từ báo cáo. Con số này đo số dự đoán đã đối chiếu, vì vậy nhãn đơn vị là *dự đoán*, tránh gây nhầm với tỉ lệ đoán đúng.

Chọn **Lối chơi** sẽ hiện các thanh đo độ ổn định với một vạch ngưỡng, dùng lại biểu đồ Readiness hiện có. Nếu một điều kiện chỉ có mô tả, như giới hạn mùa có dữ liệu, hiển thị một câu ngắn. Mỗi lần chỉ mở một tính năng. Hồ sơ đầy đủ, người phụ trách và bằng chứng nằm sau **Xem chi tiết kiểm tra**.

## Thứ tự thực hiện sau khi duyệt

1. **Dựng hình tổng quan** từ trạng thái từng tính năng. Thay danh sách dài hiện tại bằng các ô chọn. Mỗi ô có tên và trạng thái cho trình đọc màn hình, chọn được bằng bàn phím.
2. **Nối ô với bằng chứng** của đúng tính năng. Tái sử dụng biểu đồ và báo cáo hiện có. EDA, Link Analysis và luồng dự đoán tiếp tục ở các tab hiện tại.
3. **Thử đọc lướt** với một người xem demo và một người hâm mộ. Cho xem màn đầu 5 giây rồi hỏi “Những tính năng nào đang có điều kiện?”. Sau đó nhờ họ tìm vì sao chưa công bố tỉ lệ đoán đúng. Tiêu chí duyệt là chỉ đúng nhóm trên màn đầu và tìm được lý do sau một lần chọn.

Kiểm tra bản thử ở 390, 768 và 1440 px, giao diện sáng/tối và khi chỉ dùng bàn phím. Dùng màu trạng thái, kiểu chữ và ECharts theo [hướng dẫn UI của dự án](../docs/UI_AND_VISUALIZATION_GUIDE.md).
