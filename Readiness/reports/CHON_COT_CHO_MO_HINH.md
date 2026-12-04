# Chọn cột cho mô hình (TV7)

Sinh tự động bởi `readiness.py` lúc 2026-12-04T18:14:59+07:00 · kết luận cổng: **PASS_WITH_WARNINGS**. Bảng đầy đủ từng cột: `column_catalog.csv` (lọc theo `file`, `use`, `modules`).

## 1. Toàn bộ cột của data/clean theo cách dùng

| Cách dùng | `features.csv` | `matches.csv` | `player_availability.csv` | `player_matches.csv` | Tổng | Nghĩa là |
|---|---|---|---|---|---|---|
| **dùng ngay** | 12 | 0 | 0 | 0 | 12 | đưa thẳng vào mô hình của mục tiêu ghi ở cột target |
| **thử trên dev** | 15 | 0 | 6 | 4 | 25 | thêm vào mô hình, chỉ giữ nếu sai số trên dev giảm (greedy từng cột) |
| **mô hình riêng** | 8 | 0 | 0 | 0 | 8 | chỉ dùng trong mô hình học từ mùa có dữ liệu (xem condition); không trộn vào mô hình toàn bộ lịch sử |
| **dùng gián tiếp** | 0 | 34 | 0 | 0 | 34 | cột thô sau trận; mô hình dùng đặc trưng tính từ nó |
| **chỉ gắn cờ** | 6 | 0 | 0 | 0 | 6 | không đưa vào mô hình; dùng để gắn nhãn 'độ tin cậy thấp' khi dự đoán |
| **chỉ so sánh** | 3 | 18 | 0 | 0 | 21 | không đưa vào mô hình; chỉ dùng làm mốc so sánh độ chính xác |
| **chưa khai thác** | 0 | 28 | 0 | 0 | 28 | chưa mô-đun nào dùng |
| **không dùng** | 58 | 8 | 0 | 0 | 66 | cổng loại (xem mã lý do) |
| **định danh / mục tiêu** | 12 | 20 | 10 | 13 | 55 | khóa ghép, nhãn hoặc cờ trạng thái; không phải đầu vào |

Tổng 255 cột. Chỉ các dòng **dùng ngay / thử trên dev / mô hình riêng** là đầu vào mô hình; còn lại là cột thô sau trận, cột so sánh, khóa ghép hoặc bị loại.

## 2. Mô-đun 4a: nhận định trận (`features.csv`)

Δ < 0 là tốt hơn (log loss cho thắng/hòa/thua, NLL Poisson cho số bàn), CI 95 % bootstrap theo vòng đấu. Nguồn bằng chứng: I1–I13 = phép thử đăng ký trước; IA = sàng lọc tự động (đã hiệu chỉnh Holm, tối đa *thử trên dev*).

### Mục tiêu: thắng/hòa/thua

**Dùng ngay** (1): 
- `elo_diff` Δ -0.0947 (I1)

**Thử trên dev** (8): 
- `diff_points5` Δ -0.0011 (I2) · CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev
- `diff_goals_for5` Δ -0.0011 (I2) · CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev
- `diff_goals_against5` Δ -0.0011 (I2) · CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev
- `league_home_adv380` Δ -0.0007 (I9) · CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev; psi_train_dev=1.743 > 0.25: giải thích độ trôi; psi_train_current=6.8066 > 0.25: giải thích độ trôi
- `diff_ppg` Δ -0.0004 (I3) · CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev
- `away_opp_elo5` Δ -0.0001 (I7) · CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev; psi_train_current=0.4803 > 0.25: giải thích độ trôi
- `home_opp_elo5` Δ -0.0001 (I7) · CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev; psi_train_current=1.0803 > 0.25: giải thích độ trôi
- `diff_perf_vs_elo5` Δ -0.0001 (I7) · CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev

**Mô hình riêng** (2): 
- `diff_xg5` Δ -0.0032 (I5) · train_from>=2014/15; xg_n5>=3; source_fresh(understat)
- `diff_xga5` Δ -0.0032 (I5) · train_from>=2014/15; xg_n5>=3; source_fresh(understat)

### Mục tiêu: số bàn

**Dùng ngay** (10): 
- `elo_diff` Δ -0.1402 (I1)
- `home_home_points5` Δ -0.0031 (I10)
- `home_home_goals_against5` Δ -0.0031 (I10)
- `home_home_goals_for5` Δ -0.0031 (I10)
- `away_away_goals_against5` Δ -0.0031 (I10)
- `away_away_goals_for5` Δ -0.0031 (I10)
- `home_goals_against5` Δ -0.0021 (I4)
- `home_goals_for5` Δ -0.0021 (I4)
- `away_goals_against5` Δ -0.0021 (I4)
- `away_goals_for5` Δ -0.0021 (I4)

**Thử trên dev** (13): 
- `away_goals_for_pg` Δ -0.0036 (IA20) · sàng lọc tự động (chưa đăng ký trước): chỉ dùng nếu cải thiện trên dev
- `home_goals_for_pg` Δ -0.0036 (IA20) · sàng lọc tự động (chưa đăng ký trước): chỉ dùng nếu cải thiện trên dev
- `away_away_points5` Δ -0.0031 (I10) · psi_train_current=0.2649 > 0.25: giải thích độ trôi
- `home_elo` Δ -0.0023 (IA1) · sàng lọc tự động (chưa đăng ký trước): chỉ dùng nếu cải thiện trên dev; psi_train_current=0.4337 > 0.25: giải thích độ trôi
- `away_elo` Δ -0.0023 (IA1) · sàng lọc tự động (chưa đăng ký trước): chỉ dùng nếu cải thiện trên dev; psi_train_current=0.5189 > 0.25: giải thích độ trôi
- `diff_goals_against5` Δ -0.0012 (I2) · CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev
- `diff_points5` Δ -0.0012 (I2) · CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev
- `diff_goals_for5` Δ -0.0012 (I2) · CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev
- `home_position` Δ -0.0009 (IA3) · sàng lọc tự động (chưa đăng ký trước): chỉ dùng nếu cải thiện trên dev
- `away_position` Δ -0.0009 (IA3) · sàng lọc tự động (chưa đăng ký trước): chỉ dùng nếu cải thiện trên dev
- `league_home_adv380` Δ -0.0007 (I9) · CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev; psi_train_dev=1.743 > 0.25: giải thích độ trôi; psi_train_current=6.8066 > 0.25: giải thích độ trôi
- `h2h_matches` Δ -0.0006 (I8) · CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev
- `h2h_home_points` Δ -0.0006 (I8) · CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev; điền trung vị + cờ thiếu

**Mô hình riêng** (6): 
- `home_shots_on_target5` Δ -0.0075 (IA8) · sàng lọc tự động (chưa đăng ký trước): chỉ dùng nếu cải thiện trên dev; train_from>=2013/14; psi_train_current=0.5181 > 0.25: giải thích độ trôi
- `away_shots_on_target5` Δ -0.0075 (IA8) · sàng lọc tự động (chưa đăng ký trước): chỉ dùng nếu cải thiện trên dev; train_from>=2013/14; psi_train_current=0.4344 > 0.25: giải thích độ trôi
- `diff_shots_on_target5` Δ -0.0041 (I6) · train_from>=2013/14; psi_train_current=0.2711 > 0.25: giải thích độ trôi
- `diff_possession5` Δ -0.0014 (I12) · CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev; train_from>=2011/12; fm_n5>=3
- `diff_big_chances5` Δ -0.0014 (I12) · CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev; train_from>=2016/17; fm_n5>=3
- `diff_big_chances_against5` Δ -0.0014 (I12) · CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev; train_from>=2016/17; fm_n5>=3

**Không dùng** (55), theo lý do:

- **I11** (không cải thiện trong phép thử I11, 6): `home_rest_days`, `home_form_age_days`, `home_promoted`, `away_rest_days`, `away_form_age_days`, `away_promoted`
- **I13** (không cải thiện trong phép thử I13, 1): `no_crowd`
- **IA** (sàng lọc tự động: không cải thiện rõ, 33): `elo_home_win_prob`, `home_wins5`, `home_draws5`, `home_losses5`, `home_points5`, `home_xg5`, `home_xga5`, `home_perf_vs_elo5`, `home_possession5`, `home_pass_accuracy5`, `home_big_chances5`, `home_big_chances_against5`, `home_box_shots5`, `home_box_shots_against5`, `home_played`, `home_ppg`, `home_goals_against_pg`, `away_wins5`, `away_draws5`, `away_losses5`, `away_points5`, `away_xg5`, `away_xga5`, `away_perf_vs_elo5`, `away_possession5`, `away_pass_accuracy5`, `away_big_chances5`, `away_big_chances_against5`, `away_box_shots5`, `away_box_shots_against5`, `away_played`, `away_ppg`, `away_goals_against_pg`
- **Q0** (cột chữ, 2): `home_form`, `away_form`
- **Q5** (quá ít dữ liệu, 11): `home_box_touches5`, `home_box_touches_against5`, `home_xgot5`, `home_xgot_against5`, `away_box_touches5`, `away_box_touches_against5`, `away_xgot5`, `away_xgot_against5`, `diff_box_touches5`, `diff_xgot5`, `diff_xgot_against5`
- **R1** (gần trùng cột khác, 2): `h2h_home_goal_diff`, `position_diff`

## 3. Mô-đun 1: sức mạnh thật

Mục tiêu: điểm/trận phần còn lại của mùa (Ridge). Mọi đầu vào được phép đều thử theo tổ hợp trên dev.

- **Dùng ngay**: `ppg`, `elo`
- **Thử trên dev**: `gd_pg` (khoảng tin cậy chứa 0: chỉ dùng nếu giảm sai số trên dev), `xgd_pg` (train_from>=2014/15; source_fresh(understat)), `fm_xgd_pg` (train_from>=2020/21), `sot_diff_pg` (train_from>=2013/14), `bc_diff_pg` (train_from>=2016/17)
- **Không dùng**: —
- Cổng đề xuất bắt đầu từ: `['ppg', 'elo', 'fm_xgd_pg']`

## 4. Mô-đun 2: phong cách

- **Dùng** (13): `possession`, `passes`, `pass_accuracy`, `shots`, `shots_inside_box`, `shots_outside_box`, `big_chances`, `tackles`, `interceptions`, `clearances`, `duels_won`, `fouls`, `yellow_cards`
- Trong đó dùng **phần dư sau khi trừ Elo**: `possession`, `passes`, `pass_accuracy`, `shots`, `shots_inside_box`
- **Không dùng**: `touches_opp_box` (chỉ 40 mùa giải của các đội đủ dữ liệu), `corners` (không ổn định giữa các mùa (tương quan phần dư mùa này - mùa sau = 0.28): giống nhiễu hơn là phong cách), `saves` (không ổn định giữa các mùa (tương quan phần dư mùa này - mùa sau = 0.28): giống nhiễu hơn là phong cách)

## 5. Mô-đun 3: độ khó lịch

- Trạng thái READY; cột: `home_elo`, `away_elo` (Elo đối thủ của các trận sắp đá).

## 6. Mô-đun 4b/4c: đội hình, chiến thuật (dữ liệu cầu thủ)

Cổng mới kiểm **sự tồn tại** của dữ liệu cầu thủ, chưa có kiểm định đóng góp: mọi cột dưới đây là *thử trên dev*, và chỉ được dùng **dạng trễ** (tính từ các trận trước trận cần dự đoán).

- `player_availability.csv` · `is_doubtful`: 4b: danh sách vắng mặt biết trước trận (bucket = upcoming khi dự đoán)
- `player_availability.csv` · `is_injury`: 4b: danh sách vắng mặt biết trước trận (bucket = upcoming khi dự đoán)
- `player_availability.csv` · `is_suspended`: 4b: danh sách vắng mặt biết trước trận (bucket = upcoming khi dự đoán)
- `player_availability.csv` · `reason_category`: 4b: danh sách vắng mặt biết trước trận (bucket = upcoming khi dự đoán)
- `player_availability.csv` · `status`: 4b: danh sách vắng mặt biết trước trận (bucket = upcoming khi dự đoán)
- `player_availability.csv` · `ws_rating`: 4b: danh sách vắng mặt biết trước trận (bucket = upcoming khi dự đoán)
- `player_matches.csv` · `bps`: 4b/4c: chỉ dạng trễ (trung bình các trận trước, ví dụ điểm/90 phút)
- `player_matches.csv` · `minutes`: 4b: mục tiêu (starts/minutes); dạng trễ (tỉ lệ đá chính, phút các trận trước) làm đầu vào
- `player_matches.csv` · `starts`: 4b: mục tiêu (starts/minutes); dạng trễ (tỉ lệ đá chính, phút các trận trước) làm đầu vào
- `player_matches.csv` · `total_points`: 4b/4c: chỉ dạng trễ (trung bình các trận trước, ví dụ điểm/90 phút)

## 7. Dữ liệu chưa khai thác

Có trong data/clean nhưng chưa mô-đun nào dùng. Muốn thử: TV2 tạo đặc trưng trước trận (ví dụ trung bình 5 trận) trong `features.py`; lần chạy cổng sau sàng lọc tự động (IA) sẽ tự kiểm.

- `matches.csv` · `attendance`: chưa có đặc trưng trước trận nào tính từ cột này
- `matches.csv` · `away_accurate_passes`: chưa có đặc trưng trước trận nào tính từ cột này
- `matches.csv` · `away_big_chances_missed`: chưa có đặc trưng trước trận nào tính từ cột này
- `matches.csv` · `away_fm_npxg`: chưa có đặc trưng trước trận nào tính từ cột này
- `matches.csv` · `away_fm_xg_open_play`: chưa có đặc trưng trước trận nào tính từ cột này
- `matches.csv` · `away_fm_xg_set_play`: chưa có đặc trưng trước trận nào tính từ cột này
- `matches.csv` · `away_formation`: thông tin trước trận chưa được mã hóa thành đặc trưng số (sơ đồ thật: ứng viên cho 4c)
- `matches.csv` · `away_formation_shape`: thông tin trước trận chưa được mã hóa thành đặc trưng số (sơ đồ thật: ứng viên cho 4c)
- `matches.csv` · `away_manager`: thông tin trước trận chưa được mã hóa thành đặc trưng số
- `matches.csv` · `away_red_cards`: chưa có đặc trưng trước trận nào tính từ cột này
- `matches.csv` · `date`: thông tin trước trận chưa được mã hóa thành đặc trưng số
- `matches.csv` · `gameweek`: thông tin trước trận chưa được mã hóa thành đặc trưng số
- `matches.csv` · `home_accurate_passes`: chưa có đặc trưng trước trận nào tính từ cột này
- `matches.csv` · `home_big_chances_missed`: chưa có đặc trưng trước trận nào tính từ cột này
- `matches.csv` · `home_fm_npxg`: chưa có đặc trưng trước trận nào tính từ cột này
- `matches.csv` · `home_fm_xg_open_play`: chưa có đặc trưng trước trận nào tính từ cột này
- `matches.csv` · `home_fm_xg_set_play`: chưa có đặc trưng trước trận nào tính từ cột này
- `matches.csv` · `home_formation`: thông tin trước trận chưa được mã hóa thành đặc trưng số (sơ đồ thật: ứng viên cho 4c)
- `matches.csv` · `home_formation_shape`: thông tin trước trận chưa được mã hóa thành đặc trưng số (sơ đồ thật: ứng viên cho 4c)
- `matches.csv` · `home_manager`: thông tin trước trận chưa được mã hóa thành đặc trưng số
- `matches.csv` · `home_red_cards`: chưa có đặc trưng trước trận nào tính từ cột này
- `matches.csv` · `ht_away_goals`: chưa có đặc trưng trước trận nào tính từ cột này
- `matches.csv` · `ht_home_goals`: chưa có đặc trưng trước trận nào tính từ cột này
- `matches.csv` · `ht_result`: chưa có đặc trưng trước trận nào tính từ cột này
- `matches.csv` · `ht_score`: chưa có đặc trưng trước trận nào tính từ cột này
- `matches.csv` · `kickoff_time`: thông tin trước trận chưa được mã hóa thành đặc trưng số
- `matches.csv` · `referee`: thông tin trước trận chưa được mã hóa thành đặc trưng số
- `matches.csv` · `stadium`: thông tin trước trận chưa được mã hóa thành đặc trưng số

