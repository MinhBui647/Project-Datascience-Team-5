# Readiness: việc của TV7 (Huấn luyện mô hình)

Kết luận chung: **PASS_WITH_WARNINGS** · features.csv `0ef62c1c4770…` · 9970 trận · tạo lúc 2026-12-04T18:14:59+07:00

## Tóm tắt cho bạn

- 0 việc **chặn** (phải làm ngay) · 1 việc **cần làm** · 2 thông tin · 2 điều **cần biết** (người khác sửa)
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

### 1. 🟠 CẦN LÀM · Y7 — Có mùa giải bất thường về lợi thế sân nhà

- **Chi tiết:** 2020/21: đội nhà thắng 37.9% so với 46.4% các mùa khác (z = -3.31)
- **Ảnh hưởng tới:** 4a. Nhận định trận
- **Việc cần làm:** Cân nhắc biến thời kỳ hoặc trọng số mẫu; TV2 có DR-006 (cột no_crowd)
- **Xong khi:** Quyết định được ghi trong MODEL_CARD.md
- **Người cần biết:** TV2

### 2. 🔵 THÔNG TIN · K1 — Chưa đủ dự đoán đã có kết quả để công bố tỉ lệ đúng

- **Chi tiết:** 15/30 dự đoán đã có kết quả
- **Ảnh hưởng tới:** 5. Bảng kiểm chứng
- **Bằng chứng:** {'predictions': 66, 'resolved': 15, 'min_resolved': 30}
- **Việc cần làm:** Tiếp tục ghi predictions_history.csv mỗi vòng; TV6 chưa công bố tỉ lệ đúng cho tới khi đủ số trận
- **Xong khi:** Có ít nhất track.min_resolved dự đoán đã có kết quả
- **Người cần biết:** TV6

### 3. 🔵 THÔNG TIN · M2 — Mô hình học trên dữ liệu cũ hơn hiện tại

- **Chi tiết:** mô hình huấn luyện trên features.csv 50559f479952…, dữ liệu hiện tại 0ef62c1c4770… (có trận mới)
- **Ảnh hưởng tới:** 4a. Nhận định trận
- **Việc cần làm:** Có trận mới so với lúc huấn luyện: chạy lại train.py khi muốn cập nhật mô hình (python run_all.py --train)
- **Xong khi:** model_features.json có features_sha256 trùng dữ liệu hiện tại

## Để biết (người khác sửa, ảnh hưởng tới bạn)

| Mức | Mã | Vấn đề | Ảnh hưởng tới | Người sửa |
|---|---|---|---|---|
| INFO | IA | Sàng lọc tự động tìm thấy đầu vào có ích chưa đăng ký: 8 đầu vào chưa đăng ký có ích rõ (Holm): home_elo (goals), away_elo (goals), home_position (goals), away_position (goals), home_shots_on_target5 (goals), home_goals_for_pg (goals), away_shots_on_target5 (goals), away_goals_for_pg (goals) | 4a. Nhận định trận | TV4 |
| INFO | Q8 | Nguồn dữ liệu đã ngừng (tắt có chủ đích): nguồn understat đã ngừng (dữ liệu cuối 2026-10-10): Understat ngừng trả dữ liệu từ 11/2026 (API không còn trả JSON, snapshot của crawler lùi về 12/10). Không tải nữa; xG các mùa cũ (2014/15 – 31/10/2026) vẫn giữ để huấn luyện; xG mùa hiện tại dùng FotMob (fm_xg). Đặc trưng chỉ dùng cho dữ liệu lịch sử: ['home_xg_n5', 'away_xg_n5', 'diff_xg5', 'diff_xga5', 'xgd_pg'] | 4a. Nhận định trận, 1. Sức mạnh thật | TV1 |

## Thuộc tính được chọn cho từng mô-đun

Đây là danh sách train.py và các mô-đun mới **được phép** dùng. Thuộc tính *conditional* chỉ dùng khi thỏa điều kiện ghi kèm.

> **Bắt đầu từ đâu:** `CHON_COT_CHO_MO_HINH.md` xếp **mọi cột của data/clean** vào một cách dùng (dùng ngay / thử trên dev / mô hình riêng / dùng gián tiếp / không dùng) theo từng mô-đun và mục tiêu; chi tiết từng cột trong `column_catalog.csv`.

### 4a. Nhận định trận (`feature_registry.csv`)

Bằng chứng ghi theo đúng mục tiêu được duyệt: H/D/A = Δ log loss thắng/hòa/thua, số bàn = Δ NLL Poisson; CI 95 % bootstrap. Δ < 0 là tốt hơn.

| Đặc trưng | Trạng thái | Mục tiêu | Điều kiện | Bằng chứng |
|---|---|---|---|---|
| `home_elo` | conditional | goals | sàng lọc tự động (chưa đăng ký trước): chỉ dùng nếu cải thiện trên dev; psi_train_current=0.4337 > 0.25: giải thích độ trôi | số bàn -0.0023 [-0.0037; -0.0009] |
| `away_elo` | conditional | goals | sàng lọc tự động (chưa đăng ký trước): chỉ dùng nếu cải thiện trên dev; psi_train_current=0.5189 > 0.25: giải thích độ trôi | số bàn -0.0023 [-0.0037; -0.0009] |
| `elo_diff` | approved | both |  | H/D/A -0.0947 [-0.1066; -0.0815] · số bàn -0.1402 [-0.1589; -0.1206] |
| `home_position` | conditional | goals | sàng lọc tự động (chưa đăng ký trước): chỉ dùng nếu cải thiện trên dev | số bàn -0.0009 [-0.0015; -0.0003] |
| `away_position` | conditional | goals | sàng lọc tự động (chưa đăng ký trước): chỉ dùng nếu cải thiện trên dev | số bàn -0.0009 [-0.0015; -0.0003] |
| `home_goals_for5` | approved | goals |  | số bàn -0.0021 [-0.0039; -0.0004] |
| `home_goals_against5` | approved | goals |  | số bàn -0.0021 [-0.0039; -0.0004] |
| `home_shots_on_target5` | conditional | goals | sàng lọc tự động (chưa đăng ký trước): chỉ dùng nếu cải thiện trên dev; train_from>=2013/14; psi_train_current=0.5181 > 0.25: giải thích độ trôi | số bàn -0.0075 [-0.0124; -0.0030] |
| `home_opp_elo5` | conditional | hda | CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev; psi_train_current=1.0803 > 0.25: giải thích độ trôi | H/D/A -0.0001 [-0.0013; +0.0011] |
| `home_home_points5` | approved | goals |  | số bàn -0.0031 [-0.0054; -0.0007] |
| `home_home_goals_for5` | approved | goals |  | số bàn -0.0031 [-0.0054; -0.0007] |
| `home_home_goals_against5` | approved | goals |  | số bàn -0.0031 [-0.0054; -0.0007] |
| `home_goals_for_pg` | conditional | goals | sàng lọc tự động (chưa đăng ký trước): chỉ dùng nếu cải thiện trên dev | số bàn -0.0036 [-0.0058; -0.0015] |
| `away_goals_for5` | approved | goals |  | số bàn -0.0021 [-0.0039; -0.0004] |
| `away_goals_against5` | approved | goals |  | số bàn -0.0021 [-0.0039; -0.0004] |
| `away_shots_on_target5` | conditional | goals | sàng lọc tự động (chưa đăng ký trước): chỉ dùng nếu cải thiện trên dev; train_from>=2013/14; psi_train_current=0.4344 > 0.25: giải thích độ trôi | số bàn -0.0075 [-0.0124; -0.0030] |
| `away_opp_elo5` | conditional | hda | CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev; psi_train_current=0.4803 > 0.25: giải thích độ trôi | H/D/A -0.0001 [-0.0013; +0.0011] |
| `away_away_points5` | conditional | goals | psi_train_current=0.2649 > 0.25: giải thích độ trôi | số bàn -0.0031 [-0.0054; -0.0007] |
| `away_away_goals_for5` | approved | goals |  | số bàn -0.0031 [-0.0054; -0.0007] |
| `away_away_goals_against5` | approved | goals |  | số bàn -0.0031 [-0.0054; -0.0007] |
| `away_goals_for_pg` | conditional | goals | sàng lọc tự động (chưa đăng ký trước): chỉ dùng nếu cải thiện trên dev | số bàn -0.0036 [-0.0058; -0.0015] |
| `h2h_matches` | conditional | goals | CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev | số bàn -0.0006 [-0.0020; +0.0009] |
| `h2h_home_points` | conditional | goals | CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev; điền trung vị + cờ thiếu | số bàn -0.0006 [-0.0020; +0.0009] |
| `league_home_adv380` | conditional | both | CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev; psi_train_dev=1.743 > 0.25: giải thích độ trôi; psi_train_current=6.8066 > 0.25: giải thích độ trôi | H/D/A -0.0007 [-0.0023; +0.0008] · số bàn -0.0007 [-0.0019; +0.0004] |
| `diff_points5` | conditional | both | CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev | H/D/A -0.0011 [-0.0022; +0.0001] · số bàn -0.0012 [-0.0029; +0.0007] |
| `diff_goals_for5` | conditional | both | CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev | H/D/A -0.0011 [-0.0022; +0.0001] · số bàn -0.0012 [-0.0029; +0.0007] |
| `diff_goals_against5` | conditional | both | CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev | H/D/A -0.0011 [-0.0022; +0.0001] · số bàn -0.0012 [-0.0029; +0.0007] |
| `diff_shots_on_target5` | conditional | goals | train_from>=2013/14; psi_train_current=0.2711 > 0.25: giải thích độ trôi | số bàn -0.0041 [-0.0076; -0.0006] |
| `diff_xg5` | conditional | hda | train_from>=2014/15; xg_n5>=3; source_fresh(understat) | H/D/A -0.0032 [-0.0061; -0.0003] |
| `diff_xga5` | conditional | hda | train_from>=2014/15; xg_n5>=3; source_fresh(understat) | H/D/A -0.0032 [-0.0061; -0.0003] |
| `diff_ppg` | conditional | hda | CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev | H/D/A -0.0004 [-0.0010; +0.0002] |
| `diff_perf_vs_elo5` | conditional | hda | CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev | H/D/A -0.0001 [-0.0013; +0.0011] |
| `diff_possession5` | conditional | goals | CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev; train_from>=2011/12; fm_n5>=3 | số bàn -0.0014 [-0.0050; +0.0019] |
| `diff_big_chances5` | conditional | goals | CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev; train_from>=2016/17; fm_n5>=3 | số bàn -0.0014 [-0.0050; +0.0019] |
| `diff_big_chances_against5` | conditional | goals | CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev; train_from>=2016/17; fm_n5>=3 | số bàn -0.0014 [-0.0050; +0.0019] |

Bị loại: 55 đặc trưng · theo lý do: Q5 11, I11 6, Q0 2, IA4 2, IA5 2, IA6 2, IA7 2, IA9 2, IA10 2, IA11 2, IA12 2, IA13 2, IA14 2, IA15 2, IA16 2, IA17 2, IA18 2, IA19 2, IA21 2, R1 2, IA2 1, I13 1

### 1. Sức mạnh thật (`target_registry.csv`, module = strength)

Mục tiêu: điểm/trận ở phần còn lại của mùa. Δ MSE < 0 nghĩa là thêm đầu vào làm dự báo tốt hơn.

| Đầu vào | Trạng thái | Điều kiện | R² nền → R² mới | Δ MSE [CI 95 %] |
|---|---|---|---|---|
| `ppg` (Điểm/trận đến thời điểm cắt) | approved | đầu vào nền (mốc so sánh) |  |  |
| `elo` (Elo tại thời điểm cắt) | approved |  | 0.485 → 0.597 | -0.0278 [-0.0434; -0.0133] |
| `gd_pg` (Hiệu số bàn/trận) | conditional | khoảng tin cậy chứa 0: chỉ dùng nếu giảm sai số trên dev | 0.485 → 0.510 | -0.0061 [-0.0148; +0.0019] |
| `xgd_pg` (Hiệu số xG/trận (Understat)) | conditional | train_from>=2014/15; source_fresh(understat) | 0.494 → 0.593 | -0.0253 [-0.0376; -0.0132] |
| `fm_xgd_pg` (Hiệu số xG/trận (FotMob)) | conditional | train_from>=2020/21 | 0.479 → 0.583 | -0.0279 [-0.0551; -0.0029] |
| `sot_diff_pg` (Hiệu số sút trúng đích/trận) | conditional | train_from>=2013/14 | 0.505 → 0.571 | -0.0164 [-0.0297; -0.0039] |
| `bc_diff_pg` (Hiệu số cơ hội lớn/trận) | conditional | train_from>=2016/17 | 0.466 → 0.514 | -0.0122 [-0.0244; -0.0007] |

Đề xuất cho mô hình Ridge của mô-đun 1: `['ppg', 'elo', 'fm_xgd_pg']` (hai đầu vào tốt nhất trên nguồn còn mới). Mỗi đầu vào mới được kiểm định riêng lẻ so với 'điểm/trận'; khi ghép chung, chọn tổ hợp cuối cùng trên dev.

### 2. Hồ sơ phong cách (`target_registry.csv`, module = style)

Dùng số liệu **sau trận** (bài mô tả). Mỗi chỉ số dùng **phần dư sau khi trừ Elo**.

| Chỉ số | Trạng thái | Elo giải thích | Ổn định mùa→mùa | Điều kiện / lý do |
|---|---|---|---|---|
| `possession` | approved | 66% | 0.62 | chủ yếu đo sức mạnh (Elo giải thích 66%): chỉ dùng phần dư sau khi trừ Elo |
| `passes` | approved | 67% | 0.60 | chủ yếu đo sức mạnh (Elo giải thích 67%): chỉ dùng phần dư sau khi trừ Elo |
| `pass_accuracy` | approved | 53% | 0.70 | chủ yếu đo sức mạnh (Elo giải thích 53%): chỉ dùng phần dư sau khi trừ Elo |
| `shots` | approved | 61% | 0.45 | chủ yếu đo sức mạnh (Elo giải thích 61%): chỉ dùng phần dư sau khi trừ Elo |
| `shots_inside_box` | approved | 66% | 0.42 | chủ yếu đo sức mạnh (Elo giải thích 67%): chỉ dùng phần dư sau khi trừ Elo |
| `shots_outside_box` | approved | 32% | 0.41 |  |
| `touches_opp_box` | rejected |  |  | chỉ 40 mùa giải của các đội đủ dữ liệu |
| `big_chances` | approved | 49% | 0.41 |  |
| `corners` | rejected | 46% | 0.28 | không ổn định giữa các mùa (tương quan phần dư mùa này - mùa sau = 0.28): giống nhiễu hơn là phong cách |
| `tackles` | approved | 14% | 0.59 |  |
| `interceptions` | approved | 12% | 0.76 |  |
| `clearances` | approved | 30% | 0.61 |  |
| `duels_won` | approved | 12% | 0.62 |  |
| `fouls` | approved | 10% | 0.67 |  |
| `yellow_cards` | approved | 4% | 0.45 |  |
| `saves` | rejected | 40% | 0.28 | không ổn định giữa các mùa (tương quan phần dư mùa này - mùa sau = 0.28): giống nhiễu hơn là phong cách |

Trục phong cách (độ ổn định giữa hai nửa dữ liệu, từng trục: trục 1 0.886, trục 2 0.505; trục dưới ngưỡng không hiển thị):
- Trục 1 (30% phương sai): pass_accuracy -0.40, possession -0.39, passes -0.38, shots_inside_box -0.37, shots -0.37
- Trục 2 (18% phương sai): interceptions +0.48, shots_outside_box +0.48, duels_won +0.45, big_chances -0.27, shots +0.25
- Trục 3 (16% phương sai): yellow_cards -0.50, fouls -0.48, tackles -0.43, passes +0.30, big_chances -0.26

### 3. Độ khó lịch thi đấu

Đầu vào: `home_elo`, `away_elo`, lợi thế sân nhà 65 Elo (hai cột này bị loại khỏi mô-đun 4a vì chưa có bài thi thử, nhưng được dùng cho mô-đun 1 và 3, nơi chúng đã được kiểm định riêng). Tương quan riêng phần độ khó – điểm (đã trừ sức mạnh bản thân): -0.236 [-0.27; -0.202] trên 2841 chuỗi 5 trận. Cùng sức mạnh: lịch dễ nhất 20% được 7.84 điểm, khó nhất 20% được 5.96 điểm.

### 4b. Đội hình dự kiến (`player_matches.csv`)

Cột bắt buộc có đủ: `element`, `team`, `kickoff_time`, `fixture`, `starts`, `minutes`. Các mùa có `starts`: 2022/23, 2023/24, 2024/25, 2025/26, 2026/27. Mục tiêu: `starts` (đá chính hay không) và `minutes`. Đầu vào chỉ được tính từ các trận **trước** trận cần dự đoán (ví dụ số trận đá chính / số phút trong 5 trận gần nhất của chính câu lạc bộ). `starts` trống (FPL chưa ghi, 2022/23 vòng 1–15) thì bỏ khỏi tập học, không coi là 0. `element` không giữ nguyên giữa các mùa: ghép cầu thủ qua mùa bằng tên + câu lạc bộ. Kiểm tra dữ liệu: `data/clean/player_matches_report.json`.

