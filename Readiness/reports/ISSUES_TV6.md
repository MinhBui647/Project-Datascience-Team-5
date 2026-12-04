# Readiness: việc của TV6 (Web / dashboard)

Kết luận chung: **PASS_WITH_WARNINGS** · features.csv `0ef62c1c4770…` · 9970 trận · tạo lúc 2026-12-04T18:14:59+07:00

## Tóm tắt cho bạn

- 0 việc **chặn** (phải làm ngay) · 0 việc **cần làm** · 1 thông tin · 1 điều **cần biết** (người khác sửa)

## Bảng trạng thái hệ thống

| Mô-đun | Câu hỏi trả lời | Trạng thái | Điều kiện / lý do | Việc còn mở thuộc về |
|---|---|---|---|---|
| 1. Sức mạnh thật | Đội mạnh cỡ nào, thành tích có xứng với cách chơi không? | ⚠️ Dùng được, có điều kiện | một số đầu vào chỉ dùng từ mùa có dữ liệu (train_from) | — |
| 2. Hồ sơ phong cách | Đội chơi kiểu gì, so với các đội cùng sức mạnh? | ⚠️ Dùng được, có điều kiện | chỉ trục 1 ổn định giữa hai nửa dữ liệu (trục 1: 0.886, trục 2: 0.505; ngưỡng 0.7): web chỉ hiển thị trục đó và từng chỉ số | — |
| 3. Độ khó lịch thi đấu | Các trận sắp tới khó hay dễ? | ✅ Sẵn sàng | — | — |
| 4a. Nhận định trận | Trận tới ra sao? | ✅ Sẵn sàng | — | TV4, TV7 |
| 4b. Đội hình dự kiến | Ai sẽ ra sân? | ✅ Sẵn sàng | — | — |
| 5. Bảng kiểm chứng | Hệ thống đã đúng bao nhiêu? | ⚠️ Dùng được, có điều kiện | mới có 15 dự đoán đã có kết quả (cần 30): chưa công bố tỉ lệ đúng | — |

## Bạn chịu trách nhiệm

### 1. 🔵 THÔNG TIN · W2 — Mô-đun hiển thị được nhưng kèm điều kiện

- **Chi tiết:** 3 mục: 1. Sức mạnh thật: một số đầu vào chỉ dùng từ mùa có dữ liệu (train_from) · 2. Hồ sơ phong cách: chỉ trục 1 ổn định giữa hai nửa dữ liệu (trục 1: 0.886, trục 2: 0.505; ngưỡng 0.7): web chỉ hiển thị trục đó và từng chỉ số · 5. Bảng kiểm chứng: mới có 15 dự đoán đã có kết quả (cần 30): chưa công bố tỉ lệ đúng
- **Ảnh hưởng tới:** 1. Sức mạnh thật, 2. Hồ sơ phong cách, 5. Bảng kiểm chứng
- **Việc cần làm:** Hiển thị mô-đun kèm ghi chú điều kiện (cột 'Điều kiện' trong bảng mô-đun)
- **Xong khi:** Mô-đun chuyển sang READY

## Để biết (người khác sửa, ảnh hưởng tới bạn)

| Mức | Mã | Vấn đề | Ảnh hưởng tới | Người sửa |
|---|---|---|---|---|
| INFO | K1 | Chưa đủ dự đoán đã có kết quả để công bố tỉ lệ đúng: 15/30 dự đoán đã có kết quả | 5. Bảng kiểm chứng | TV7 |

## Hiển thị trên web

| Mô-đun | Hiển thị? | Ghi chú cho người xem |
|---|---|---|
| 1. Sức mạnh thật | Có, kèm ghi chú | một số đầu vào chỉ dùng từ mùa có dữ liệu (train_from) |
| 2. Hồ sơ phong cách | Có, kèm ghi chú | chỉ trục 1 ổn định giữa hai nửa dữ liệu (trục 1: 0.886, trục 2: 0.505; ngưỡng 0.7): web chỉ hiển thị trục đó và từng chỉ số |
| 3. Độ khó lịch thi đấu | Có | — |
| 4a. Nhận định trận | Có | — |
| 4b. Đội hình dự kiến | Có | — |
| 5. Bảng kiểm chứng | Có, kèm ghi chú | mới có 15 dự đoán đã có kết quả (cần 30): chưa công bố tỉ lệ đúng |

Quy tắc ngôn từ: xác suất công bố trước trận lấy từ bên ngoài (các cột `odds_*`) chỉ được gọi là **mốc tham chiếu bên ngoài**, chỉ xuất hiện trong phần so sánh độ chính xác, không hiển thị cho từng trận.

