# Readiness: việc của TV4 (EDA & cổng readiness)

Kết luận chung: **PASS_WITH_WARNINGS** · features.csv `0ef62c1c4770…` · 9970 trận · tạo lúc 2026-12-04T18:14:59+07:00

## Tóm tắt cho bạn

- 0 việc **chặn** (phải làm ngay) · 1 việc **cần làm** · 1 thông tin · 0 điều **cần biết** (người khác sửa)
- Mô-đun đang chờ bạn: **4a. Nhận định trận**

## Bảng trạng thái hệ thống

| Mô-đun | Câu hỏi trả lời | Trạng thái | Điều kiện / lý do | Việc còn mở thuộc về |
|---|---|---|---|---|
| 1. Sức mạnh thật | Đội mạnh cỡ nào, thành tích có xứng với cách chơi không? | ⚠️ Dùng được, có điều kiện | một số đầu vào chỉ dùng từ mùa có dữ liệu (train_from) | — |
| 2. Hồ sơ phong cách | Đội chơi kiểu gì, so với các đội cùng sức mạnh? | ⚠️ Dùng được, có điều kiện | chỉ trục 1 ổn định giữa hai nửa dữ liệu (trục 1: 0.886, trục 2: 0.505; ngưỡng 0.7): web chỉ hiển thị trục đó và từng chỉ số | — |
| 3. Độ khó lịch thi đấu | Các trận sắp tới khó hay dễ? | ✅ Sẵn sàng | — | — |
| 4a. Nhận định trận | Trận tới ra sao? | ✅ Sẵn sàng | — | **TV4, TV7** |
| 4b. Đội hình dự kiến | Ai sẽ ra sân? | ✅ Sẵn sàng | — | — |
| 5. Bảng kiểm chứng | Hệ thống đã đúng bao nhiêu? | ⚠️ Dùng được, có điều kiện | mới có 15 dự đoán đã có kết quả (cần 30): chưa công bố tỉ lệ đúng | — |

## Bạn chịu trách nhiệm

### 1. 🟠 CẦN LÀM · S1 — Phân phối đặc trưng trôi giữa các giai đoạn

- **Chi tiết:** 16 mục: elo_diff: psi_train_current = 0.1194 · home_home_points5: psi_train_current = 0.2051 · home_home_goals_for5: psi_train_current = 0.187 · home_home_goals_against5: psi_train_current = 0.1239 · home_goals_for_pg: psi_train_dev = 0.1793 · home_goals_for_pg: psi_train_current = 0.1307 · away_shots_on_target5: psi_train_dev = 0.116 · away_away_goals_for5: psi_train_dev = 0.1007 · away_away_goals_for5: psi_train_current = 0.118 · away_away_goals_against5: psi_train_current = 0.1591 · away_goals_for_pg: psi_train_dev = 0.1715 · h2h_matches: psi_train_current = 0.1548 · h2h_home_points: psi_train_current = 0.1043 · diff_xg5: psi_train_current = 0.1723 · diff_possession5: psi_train_current = 0.1504 · diff_big_chances5: psi_train_current = 0.1207
- **Ảnh hưởng tới:** 4a. Nhận định trận
- **Việc cần làm:** TV4 giải thích độ trôi (đặc trưng PSI > 0,25 đã tự thành conditional trong registry)
- **Xong khi:** Có giải thích trong báo cáo EDA

### 2. 🔵 THÔNG TIN · IA — Sàng lọc tự động tìm thấy đầu vào có ích chưa đăng ký

- **Chi tiết:** 8 đầu vào chưa đăng ký có ích rõ (Holm): home_elo (goals), away_elo (goals), home_position (goals), away_position (goals), home_shots_on_target5 (goals), home_goals_for_pg (goals), away_shots_on_target5 (goals), away_goals_for_pg (goals)
- **Ảnh hưởng tới:** 4a. Nhận định trận
- **Bằng chứng:** readiness/screening_tests.csv
- **Việc cần làm:** TV7 thử các cột này trên dev (Training_ML_Hethong làm tự động); nếu giữ lại, TV4 đăng ký thành phép thử I trong influence_tests để cổng có thể duyệt hẳn
- **Xong khi:** Các cột được đăng ký thành phép thử I, hoặc ghi lý do không đăng ký
- **Người cần biết:** TV7

## Để biết (người khác sửa, ảnh hưởng tới bạn)

Không có.

## Mở rộng cổng

**Sàng lọc tự động (IA)** đã thử 41 đầu vào chưa đăng ký. Có ích rõ sau hiệu chỉnh Holm (đang *conditional*, chờ TV7 xác nhận trên dev): `home_elo`, `away_elo`, `home_position`, `away_position`, `home_shots_on_target5`, `home_goals_for_pg`, `away_shots_on_target5`, `away_goals_for_pg`. Muốn cổng duyệt hẳn (approved), đăng ký chúng thành phép thử I trong `influence_tests` của `Readiness/config/readiness.json` (xem `screening_tests.csv`).

**0 đặc trưng chưa có kiểm định nào (I0)** (không đủ điều kiện sàng lọc tự động): không có.

**Chỉ số phong cách bị loại** (xem lại nếu có lý do bóng đá để giữ):

- `touches_opp_box`: chỉ 40 mùa giải của các đội đủ dữ liệu
- `corners`: không ổn định giữa các mùa (tương quan phần dư mùa này - mùa sau = 0.28): giống nhiễu hơn là phong cách
- `saves`: không ổn định giữa các mùa (tương quan phần dư mùa này - mùa sau = 0.28): giống nhiễu hơn là phong cách

