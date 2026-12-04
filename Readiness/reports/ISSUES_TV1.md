# Readiness: việc của TV1 (Thu thập dữ liệu (crawler))

Kết luận chung: **PASS_WITH_WARNINGS** · features.csv `0ef62c1c4770…` · 9970 trận · tạo lúc 2026-12-04T18:14:59+07:00

## Tóm tắt cho bạn

- 0 việc **chặn** (phải làm ngay) · 0 việc **cần làm** · 1 thông tin · 0 điều **cần biết** (người khác sửa)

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

### 1. 🔵 THÔNG TIN · Q8 — Nguồn dữ liệu đã ngừng (tắt có chủ đích)

- **Chi tiết:** nguồn understat đã ngừng (dữ liệu cuối 2026-10-10): Understat ngừng trả dữ liệu từ 11/2026 (API không còn trả JSON, snapshot của crawler lùi về 12/10). Không tải nữa; xG các mùa cũ (2014/15 – 31/10/2026) vẫn giữ để huấn luyện; xG mùa hiện tại dùng FotMob (fm_xg). Đặc trưng chỉ dùng cho dữ liệu lịch sử: ['home_xg_n5', 'away_xg_n5', 'diff_xg5', 'diff_xga5', 'xgd_pg']
- **Ảnh hưởng tới:** 4a. Nhận định trận, 1. Sức mạnh thật
- **Bằng chứng:** config/data_contract.json::disabled_sources
- **Việc cần làm:** Không cần sửa crawler. Đặc trưng của nguồn này chỉ dùng cho dữ liệu lịch sử; TV7 dùng đầu vào thay thế cổng đề xuất (xG FotMob). Muốn bật lại: xóa nguồn khỏi disabled_sources trong config/data_contract.json
- **Xong khi:** Nguồn được bật lại, hoặc mọi mô-đun đã chuyển sang nguồn thay thế
- **Người cần biết:** TV2, TV7

## Để biết (người khác sửa, ảnh hưởng tới bạn)

Không có.

## Độ mới của từng nguồn

So với trận đã đá mới nhất (2026-12-02); cũ khi trễ quá 7 ngày.

| Nguồn | Dữ liệu cuối | Trễ (ngày) | Độ phủ mùa hiện tại | Trạng thái |
|---|---|---|---|---|
| football_data | 2026-12-02 | 0 | 100% | ✅ mới |
| understat | 2026-10-10 | 53 | 40% | ⏹ đã tắt |
| fotmob | 2026-12-02 | 0 | 100% | ✅ mới |
| mốc tham chiếu bên ngoài | 2026-12-02 | 0 | 100% | ✅ mới |

