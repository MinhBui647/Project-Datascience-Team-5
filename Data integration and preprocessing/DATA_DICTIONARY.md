# Data Dictionary – Premier League 2000/01 → 2026/27

Bộ dữ liệu sạch và bảng đặc trưng cho bài toán dự đoán tỉ số và xác suất Thắng/Hòa/Thua.
Tạo bởi `Data integration and preprocessing/` chỉ từ `data/raw_data/`; file này được sinh tự động
bằng `data_dictionary.py` – các cột *Kiểu*, *Có từ mùa*, *% thiếu*, *Ví dụ* được đo trên dữ liệu hiện tại.

## Tổng quan

| File (`data/clean/`) | Một dòng là | Số dòng | Số cột | Dùng cho |
|---|---|---|---|---|
| `matches.csv` | một trận | 9,970 (9,919 đã đá, 51 sắp đá) | 108 | phân tích, bộ dữ liệu sạch |
| `features.csv` | một trận | 9,970 | 114 | huấn luyện / dự đoán |

- Khóa chung: `match_id` (một trận chỉ có một dòng trong mỗi file).
- Mùa: 2000/01 → 2026/27; 2003/04 và 2004/05 chỉ có 335/380 trận (thiếu trong nguồn gốc);
  mùa 2026/27 đang diễn ra.
- Cột **Thời điểm** cho biết khi nào giá trị được biết:

| Thời điểm | Ý nghĩa | Dùng làm đầu vào mô hình? |
|---|---|---|
| Định danh | khóa, tên | không (chỉ để ghép / tra cứu) |
| Trước trận | biết trước ngày thi đấu | **có** |
| Sát giờ | chỉ biết ngay trước giờ bóng lăn (tỉ lệ tham chiếu sát giờ, đội hình) | có, nếu dự đoán sát giờ |
| Sau trận | thống kê của chính trận đấu | **không** – chỉ dùng qua trung bình các trận trước (`features.csv`) |
| Mục tiêu | điều cần dự đoán | là nhãn |
| Kỹ thuật | cờ chất lượng / trạng thái | lọc dữ liệu |

\* % thiếu tính trên các trận **đã đá**. Trận sắp đá không có kết quả, thống kê và tỉ lệ tham chiếu.

## 1. `matches.csv` – bộ dữ liệu sạch

| Cột | Kiểu | Mô tả | Đơn vị / miền | Nguồn | Thời điểm | Có từ mùa | % thiếu* | Ví dụ |
|---|---|---|---|---|---|---|---|---|
| `match_id` | text | Mã trận duy nhất `EPL_<năm bắt đầu>_<năm kết thúc>_<NHÀ>_<KHÁCH>` | chuỗi | tạo ra | Định danh | 2000/01 | 0.0% | `EPL_2013_2014_SOU_AVL` |
| `league` | text | Tên giải đấu | `Premier League` | tạo ra | Định danh | 2000/01 | 0.0% | `Premier League` |
| `league_code` | text | Mã giải của football-data | `E0` | football-data | Định danh | 2000/01 | 0.0% | `E0` |
| `season` | text | Mùa giải | `2000/01` … `2026/27` | tạo ra | Định danh | 2000/01 | 0.0% | `2013/14` |
| `season_start_year` | int | Năm bắt đầu mùa giải | 2000 … 2026 | tạo ra | Định danh | 2000/01 | 0.0% | `2013` |
| `date` | text | Ngày thi đấu | `YYYY-MM-DD` | football-data / FPL | Trước trận | 2000/01 | 0.0% | `2013-12-04` |
| `kickoff_time` | text | Giờ bóng lăn, giờ Anh | `HH:MM` | football-data / FPL | Trước trận | 2019/20 | 71.9% | `19:45` |
| `home_club_id` | text | Mã 3 chữ cái của đội nhà | `ARS`, `MCI`, … | club_mapping | Định danh | 2000/01 | 0.0% | `SOU` |
| `home_team` | text | Tên chuẩn của đội nhà | chuỗi | club_mapping | Định danh | 2000/01 | 0.0% | `Southampton` |
| `away_club_id` | text | Mã 3 chữ cái của đội khách | `ARS`, `MCI`, … | club_mapping | Định danh | 2000/01 | 0.0% | `AVL` |
| `away_team` | text | Tên chuẩn của đội khách | chuỗi | club_mapping | Định danh | 2000/01 | 0.0% | `Aston Villa` |
| `score` | text | Tỉ số cả trận `nhà-khách` | `2-1` | football-data | Mục tiêu | 2000/01 | 0.0% | `0-1` |
| `home_goals` | int | Số bàn thắng cả trận của đội nhà | bàn | football-data | Mục tiêu | 2000/01 | 0.0% | `0` |
| `away_goals` | int | Số bàn thắng cả trận của đội khách | bàn | football-data | Mục tiêu | 2000/01 | 0.0% | `1` |
| `result` | text | Kết quả cả trận: H = đội nhà thắng, D = hòa, A = đội khách thắng | H / D / A | football-data | Mục tiêu | 2000/01 | 0.0% | `A` |
| `ht_score` | text | Tỉ số hiệp 1 | `1-0` | football-data | Sau trận | 2000/01 | 0.0% | `0-1` |
| `ht_home_goals` | int | Số bàn hiệp 1 của đội nhà | bàn | football-data | Sau trận | 2000/01 | 0.0% | `0` |
| `ht_away_goals` | int | Số bàn hiệp 1 của đội khách | bàn | football-data | Sau trận | 2000/01 | 0.0% | `1` |
| `ht_result` | text | Kết quả hiệp 1 | H / D / A | football-data | Sau trận | 2000/01 | 0.0% | `A` |
| `home_shots` | int | Tổng số cú sút của đội nhà | cú sút | football-data | Sau trận | 2000/01 | 0.0% | `9` |
| `away_shots` | int | Tổng số cú sút của đội khách | cú sút | football-data | Sau trận | 2000/01 | 0.0% | `10` |
| `home_shots_on_target` | int | Số cú sút trúng đích của đội nhà; chỉ có từ 2013/14 (football-data đổi định nghĩa, giá trị cũ ở cột `_legacy`, quy tắc R13) | cú sút | football-data | Sau trận | 2013/14 | 48.9% | `2` |
| `away_shots_on_target` | int | Số cú sút trúng đích của đội khách; chỉ có từ 2013/14 (football-data đổi định nghĩa, giá trị cũ ở cột `_legacy`, quy tắc R13) | cú sút | football-data | Sau trận | 2013/14 | 48.9% | `6` |
| `home_corners` | int | Số quả phạt góc của đội nhà | lần | football-data | Sau trận | 2000/01 | 0.0% | `11` |
| `away_corners` | int | Số quả phạt góc của đội khách | lần | football-data | Sau trận | 2000/01 | 0.0% | `4` |
| `home_fouls` | int | Số lỗi đội nhà phạm phải | lần | football-data | Sau trận | 2000/01 | 0.0% | `5` |
| `away_fouls` | int | Số lỗi đội khách phạm phải | lần | football-data | Sau trận | 2000/01 | 0.0% | `15` |
| `home_yellow_cards` | int | Số thẻ vàng của đội nhà | thẻ | football-data | Sau trận | 2000/01 | 0.0% | `1` |
| `away_yellow_cards` | int | Số thẻ vàng của đội khách | thẻ | football-data | Sau trận | 2000/01 | 0.0% | `2` |
| `home_red_cards` | int | Số thẻ đỏ của đội nhà | thẻ | football-data | Sau trận | 2000/01 | 0.0% | `0` |
| `away_red_cards` | int | Số thẻ đỏ của đội khách | thẻ | football-data | Sau trận | 2000/01 | 0.0% | `0` |
| `home_xg` | float | Bàn thắng kỳ vọng (xG) của đội nhà | xG ≥ 0 | Understat | Sau trận | 2014/15 | 53.5% | `3.057` |
| `away_xg` | float | Bàn thắng kỳ vọng (xG) của đội khách | xG ≥ 0 | Understat | Sau trận | 2014/15 | 53.5% | `0.385` |
| `attendance` | int | Số khán giả; 0 = đá sân không khán giả (COVID) | người | Transfermarkt / football-data | Sau trận | 2000/01 | 38.9% | `50752` |
| `stadium` | text | Sân thi đấu | chuỗi | Transfermarkt | Trước trận | 2012/13 | 46.4% | `Anfield` |
| `referee` | text | Trọng tài chính, chuẩn hóa `<chữ cái đầu> <họ>` | `M Oliver` | football-data | Trước trận | 2000/01 | 0.0% | `C Foy` |
| `home_manager` | text | Huấn luyện viên của đội nhà | chuỗi | Transfermarkt | Trước trận | 2012/13 | 46.4% | `Jürgen Klopp` |
| `away_manager` | text | Huấn luyện viên của đội khách | chuỗi | Transfermarkt | Trước trận | 2012/13 | 46.4% | `Daniel Farke` |
| `home_formation` | text | Sơ đồ chiến thuật xuất phát của đội nhà (nhãn gốc) | `4-3-3 Attacking` | Transfermarkt | Sát giờ | 2013/14 | 50.2% | `3-5-2 flat` |
| `home_formation_shape` | text | Sơ đồ của đội nhà, chỉ giữ phần số | `4-3-3` | tạo ra | Sát giờ | 2013/14 | 50.2% | `3-5-2` |
| `away_formation` | text | Sơ đồ chiến thuật xuất phát của đội khách (nhãn gốc) | `4-3-3 Attacking` | Transfermarkt | Sát giờ | 2013/14 | 50.2% | `4-4-2 double 6` |
| `away_formation_shape` | text | Sơ đồ của đội khách, chỉ giữ phần số | `4-3-3` | tạo ra | Sát giờ | 2013/14 | 50.2% | `4-4-2` |
| `home_possession` | int | Tỉ lệ kiểm soát bóng của đội nhà | % | FotMob | Sau trận | 2010/11 | 38.8% | `73` |
| `away_possession` | int | Tỉ lệ kiểm soát bóng của đội khách | % | FotMob | Sau trận | 2010/11 | 38.8% | `27` |
| `home_big_chances` | int | Số tình huống ngon ăn (big chance) đội nhà tạo ra | lần | FotMob | Sau trận | 2016/17 | 60.4% | `2` |
| `away_big_chances` | int | Số tình huống ngon ăn (big chance) đội khách tạo ra | lần | FotMob | Sau trận | 2016/17 | 60.4% | `1` |
| `home_big_chances_missed` | int | Số tình huống ngon ăn đội nhà bỏ lỡ | lần | FotMob | Sau trận | 2016/17 | 60.4% | `1` |
| `away_big_chances_missed` | int | Số tình huống ngon ăn đội khách bỏ lỡ | lần | FotMob | Sau trận | 2016/17 | 60.4% | `1` |
| `home_shots_inside_box` | int | Số cú sút trong vòng cấm của đội nhà (định nghĩa FotMob: trong + ngoài vòng cấm có thể lệch ±1–2 so với `shots` của football-data) | cú sút | FotMob | Sau trận | 2016/17 | 60.4% | `4` |
| `away_shots_inside_box` | int | Số cú sút trong vòng cấm của đội khách (định nghĩa FotMob: trong + ngoài vòng cấm có thể lệch ±1–2 so với `shots` của football-data) | cú sút | FotMob | Sau trận | 2016/17 | 60.4% | `5` |
| `home_shots_outside_box` | int | Số cú sút ngoài vòng cấm của đội nhà | cú sút | FotMob | Sau trận | 2016/17 | 60.4% | `3` |
| `away_shots_outside_box` | int | Số cú sút ngoài vòng cấm của đội khách | cú sút | FotMob | Sau trận | 2016/17 | 60.4% | `3` |
| `home_passes` | int | Tổng số đường chuyền của đội nhà | đường chuyền | FotMob | Sau trận | 2016/17 | 60.4% | `460` |
| `away_passes` | int | Tổng số đường chuyền của đội khách | đường chuyền | FotMob | Sau trận | 2016/17 | 60.4% | `406` |
| `home_accurate_passes` | int | Số đường chuyền chính xác của đội nhà | đường chuyền | FotMob | Sau trận | 2016/17 | 60.4% | `388` |
| `away_accurate_passes` | int | Số đường chuyền chính xác của đội khách | đường chuyền | FotMob | Sau trận | 2016/17 | 60.4% | `323` |
| `home_touches_opp_box` | int | Số lần chạm bóng trong vòng cấm đối phương của đội nhà | lần | FotMob | Sau trận | 2020/21 | 79.0% | `31` |
| `away_touches_opp_box` | int | Số lần chạm bóng trong vòng cấm đối phương của đội khách | lần | FotMob | Sau trận | 2020/21 | 79.0% | `14` |
| `home_tackles` | int | Số pha tắc bóng của đội nhà | lần | FotMob | Sau trận | 2016/17 | 60.4% | `25` |
| `away_tackles` | int | Số pha tắc bóng của đội khách | lần | FotMob | Sau trận | 2016/17 | 60.4% | `14` |
| `home_interceptions` | int | Số pha cắt bóng của đội nhà | lần | FotMob | Sau trận | 2016/17 | 60.4% | `13` |
| `away_interceptions` | int | Số pha cắt bóng của đội khách | lần | FotMob | Sau trận | 2016/17 | 60.4% | `11` |
| `home_clearances` | int | Số pha phá bóng của đội nhà | lần | FotMob | Sau trận | 2016/17 | 60.4% | `29` |
| `away_clearances` | int | Số pha phá bóng của đội khách | lần | FotMob | Sau trận | 2016/17 | 60.4% | `4` |
| `home_duels_won` | int | Số pha tranh chấp thắng của đội nhà | lần | FotMob | Sau trận | 2016/17 | 60.4% | `54` |
| `away_duels_won` | int | Số pha tranh chấp thắng của đội khách | lần | FotMob | Sau trận | 2016/17 | 60.4% | `60` |
| `home_saves` | int | Số pha cứu thua của thủ môn đội nhà | lần | FotMob | Sau trận | 2016/17 | 60.4% | `1` |
| `away_saves` | int | Số pha cứu thua của thủ môn đội khách | lần | FotMob | Sau trận | 2016/17 | 60.4% | `1` |
| `home_fm_xg` | float | xG của đội nhà theo FotMob (khác mô hình xG của Understat) | xG ≥ 0 | FotMob | Sau trận | 2020/21 | 75.7% | `2.14` |
| `away_fm_xg` | float | xG của đội khách theo FotMob (khác mô hình xG của Understat) | xG ≥ 0 | FotMob | Sau trận | 2020/21 | 75.7% | `1.07` |
| `home_fm_npxg` | float | xG không tính phạt đền của đội nhà | xG ≥ 0 | FotMob | Sau trận | 2020/21 | 75.7% | `2.14` |
| `away_fm_npxg` | float | xG không tính phạt đền của đội khách | xG ≥ 0 | FotMob | Sau trận | 2020/21 | 75.7% | `1.07` |
| `home_fm_xg_open_play` | float | xG từ bóng sống của đội nhà | xG ≥ 0 | FotMob | Sau trận | 2020/21 | 75.7% | `1.44` |
| `away_fm_xg_open_play` | float | xG từ bóng sống của đội khách | xG ≥ 0 | FotMob | Sau trận | 2020/21 | 75.7% | `0.64` |
| `home_fm_xg_set_play` | float | xG từ bóng chết của đội nhà | xG ≥ 0 | FotMob | Sau trận | 2020/21 | 75.7% | `0.12` |
| `away_fm_xg_set_play` | float | xG từ bóng chết của đội khách | xG ≥ 0 | FotMob | Sau trận | 2020/21 | 75.7% | `0.11` |
| `home_fm_xgot` | float | xG của các cú sút trúng đích (xGOT) của đội nhà: chất lượng dứt điểm | xG ≥ 0 | FotMob | Sau trận | 2020/21 | 75.8% | `0.99` |
| `away_fm_xgot` | float | xG của các cú sút trúng đích (xGOT) của đội khách: chất lượng dứt điểm | xG ≥ 0 | FotMob | Sau trận | 2020/21 | 75.8% | `0.82` |
| `home_pass_accuracy` | float | `accurate_passes / passes × 100` của đội nhà | % | tạo ra (FotMob) | Sau trận | 2016/17 | 60.4% | `84.3` |
| `away_pass_accuracy` | float | `accurate_passes / passes × 100` của đội khách | % | tạo ra (FotMob) | Sau trận | 2016/17 | 60.4% | `79.6` |
| `b365_home_odds` | float | Tỉ lệ tham chiếu bên ngoài (nguồn b365, lúc mở) cho đội nhà thắng | tỉ lệ thập phân > 1 | football-data | Trước trận | 2002/03 | 7.7% | `2.3` |
| `b365_draw_odds` | float | Tỉ lệ tham chiếu bên ngoài (nguồn b365, lúc mở) cho hòa | tỉ lệ thập phân > 1 | football-data | Trước trận | 2002/03 | 7.7% | `3.5` |
| `b365_away_odds` | float | Tỉ lệ tham chiếu bên ngoài (nguồn b365, lúc mở) cho đội khách thắng | tỉ lệ thập phân > 1 | football-data | Trước trận | 2002/03 | 7.7% | `3.3` |
| `pinnacle_home_odds` | float | Tỉ lệ tham chiếu bên ngoài (nguồn pinnacle, lúc mở) cho đội nhà thắng | tỉ lệ thập phân > 1 | football-data | Trước trận | 2012/13 | 48.1% | `4.34` |
| `pinnacle_draw_odds` | float | Tỉ lệ tham chiếu bên ngoài (nguồn pinnacle, lúc mở) cho hòa | tỉ lệ thập phân > 1 | football-data | Trước trận | 2012/13 | 48.1% | `3.78` |
| `pinnacle_away_odds` | float | Tỉ lệ tham chiếu bên ngoài (nguồn pinnacle, lúc mở) cho đội khách thắng | tỉ lệ thập phân > 1 | football-data | Trước trận | 2012/13 | 48.1% | `1.89` |
| `avg_home_odds` | float | Tỉ lệ tham chiếu bên ngoài (trung bình các nguồn, lúc mở) cho đội nhà thắng | tỉ lệ thập phân > 1 | football-data | Trước trận | 2005/06 | 18.2% | `2.41` |
| `avg_draw_odds` | float | Tỉ lệ tham chiếu bên ngoài (trung bình các nguồn, lúc mở) cho hòa | tỉ lệ thập phân > 1 | football-data | Trước trận | 2005/06 | 18.2% | `3.33` |
| `avg_away_odds` | float | Tỉ lệ tham chiếu bên ngoài (trung bình các nguồn, lúc mở) cho đội khách thắng | tỉ lệ thập phân > 1 | football-data | Trước trận | 2005/06 | 18.2% | `3.02` |
| `b365_close_home_odds` | float | Tỉ lệ tham chiếu bên ngoài (nguồn b365, sát giờ) cho đội nhà thắng | tỉ lệ thập phân > 1 | football-data | Sát giờ | 2019/20 | 71.9% | `3.8` |
| `b365_close_draw_odds` | float | Tỉ lệ tham chiếu bên ngoài (nguồn b365, sát giờ) cho hòa | tỉ lệ thập phân > 1 | football-data | Sát giờ | 2019/20 | 71.9% | `3.6` |
| `b365_close_away_odds` | float | Tỉ lệ tham chiếu bên ngoài (nguồn b365, sát giờ) cho đội khách thắng | tỉ lệ thập phân > 1 | football-data | Sát giờ | 2019/20 | 71.9% | `1.91` |
| `pinnacle_close_home_odds` | float | Tỉ lệ tham chiếu bên ngoài (nguồn pinnacle, sát giờ) cho đội nhà thắng | tỉ lệ thập phân > 1 | football-data | Sát giờ | 2012/13 | 48.1% | `4.5` |
| `pinnacle_close_draw_odds` | float | Tỉ lệ tham chiếu bên ngoài (nguồn pinnacle, sát giờ) cho hòa | tỉ lệ thập phân > 1 | football-data | Sát giờ | 2012/13 | 48.1% | `3.87` |
| `pinnacle_close_away_odds` | float | Tỉ lệ tham chiếu bên ngoài (nguồn pinnacle, sát giờ) cho đội khách thắng | tỉ lệ thập phân > 1 | football-data | Sát giờ | 2012/13 | 48.1% | `1.84` |
| `avg_close_home_odds` | float | Tỉ lệ tham chiếu bên ngoài (trung bình các nguồn, sát giờ) cho đội nhà thắng | tỉ lệ thập phân > 1 | football-data | Sát giờ | 2019/20 | 71.9% | `4.02` |
| `avg_close_draw_odds` | float | Tỉ lệ tham chiếu bên ngoài (trung bình các nguồn, sát giờ) cho hòa | tỉ lệ thập phân > 1 | football-data | Sát giờ | 2019/20 | 71.9% | `3.63` |
| `avg_close_away_odds` | float | Tỉ lệ tham chiếu bên ngoài (trung bình các nguồn, sát giờ) cho đội khách thắng | tỉ lệ thập phân > 1 | football-data | Sát giờ | 2019/20 | 71.9% | `1.93` |
| `fm_match_id` | int | Mã trận của FotMob (truy ngược file `raw_data/sofascore`) | số nguyên | FotMob | Định danh | 2010/11 | 38.5% | `2782075` |
| `source_flags` | text | Nguồn đã ghép: FD = football-data, US = Understat, TM = Transfermarkt, FM = FotMob, FPL = lịch FPL | `FD+US+TM+FM` | tạo ra | Kỹ thuật | 2000/01 | 0.0% | `FD+TM+FM` |
| `home_shots_on_target_legacy` | int | Sút trúng đích của đội nhà theo định nghĩa CŨ của football-data (trước 2013/14, tỉ lệ trúng đích / cú sút ≈ 0,55 so với ≈ 0,34 sau đó): chỉ để tra cứu, không so sánh trực tiếp với cột mới | cú sút | football-data | Sau trận | 2000/01 | 51.1% | `11` |
| `away_shots_on_target_legacy` | int | Sút trúng đích của đội khách theo định nghĩa CŨ của football-data (trước 2013/14, tỉ lệ trúng đích / cú sút ≈ 0,55 so với ≈ 0,34 sau đó): chỉ để tra cứu, không so sánh trực tiếp với cột mới | cú sút | football-data | Sau trận | 2000/01 | 51.1% | `6` |
| `attendance_imputed` | bool | True nếu `attendance` = 0 được suy ra do đá sân không khán giả | bool | tạo ra | Kỹ thuật | 2000/01 | 0.0% | `False` |
| `season_complete` | bool | True nếu mùa có đủ 380 trận | bool | tạo ra | Kỹ thuật | 2000/01 | 0.0% | `True` |
| `status` | text | `played` = đã đá, `upcoming` = sắp đá / bị hoãn | played / upcoming | tạo ra | Kỹ thuật | 2000/01 | 0.0% | `played` |
| `provisional` | bool | True nếu kết quả tạm lấy từ Understat, chờ football-data | bool | tạo ra | Kỹ thuật | 2000/01 | 0.0% | `False` |
| `postponed` | bool | True nếu trận sắp đá đang bị hoãn | bool | tạo ra | Kỹ thuật | 2000/01 | 0.0% | `False` |
| `gameweek` | int | Vòng đấu chính thức (chỉ mùa đang diễn ra) | 1 … 38 | FPL | Trước trận | 2026/27 | 98.7% | `10` |

## 2. `features.csv` – bảng đặc trưng

Mọi đặc trưng chỉ dùng các trận đá **trước** trận đang xét (đã tự kiểm tra, xem `features_report.json`).
Trận sắp đá dùng mọi kết quả đã biết tới lúc chạy. Tiền tố `home_` / `away_` = đội nhà / đội khách.

| Cột | Kiểu | Mô tả | Đơn vị / miền | Thời điểm | Có từ mùa | % thiếu* | Ví dụ |
|---|---|---|---|---|---|---|---|
| `match_id` | text | Mã trận duy nhất `EPL_<năm bắt đầu>_<năm kết thúc>_<NHÀ>_<KHÁCH>` | chuỗi | Định danh | 2000/01 | 0.0% | `EPL_2013_2014_SOU_AVL` |
| `season` | text | Mùa giải | `2000/01` … `2026/27` | Định danh | 2000/01 | 0.0% | `2013/14` |
| `date` | text | Ngày thi đấu | `YYYY-MM-DD` | Trước trận | 2000/01 | 0.0% | `2013-12-04` |
| `kickoff_time` | text | Giờ bóng lăn, giờ Anh | `HH:MM` | Trước trận | 2019/20 | 71.9% | `19:45` |
| `gameweek` | int | Vòng đấu chính thức (chỉ mùa đang diễn ra) | 1 … 38 | Trước trận | 2026/27 | 98.7% | `10` |
| `home_club_id` | text | Mã 3 chữ cái của đội nhà | `ARS`, `MCI`, … | Định danh | 2000/01 | 0.0% | `SOU` |
| `home_team` | text | Tên chuẩn của đội nhà | chuỗi | Định danh | 2000/01 | 0.0% | `Southampton` |
| `away_club_id` | text | Mã 3 chữ cái của đội khách | `ARS`, `MCI`, … | Định danh | 2000/01 | 0.0% | `AVL` |
| `away_team` | text | Tên chuẩn của đội khách | chuỗi | Định danh | 2000/01 | 0.0% | `Aston Villa` |
| `status` | text | `played` = đã đá, `upcoming` = sắp đá / bị hoãn | played / upcoming | Kỹ thuật | 2000/01 | 0.0% | `played` |
| `provisional` | bool | True nếu kết quả tạm lấy từ Understat, chờ football-data | bool | Kỹ thuật | 2000/01 | 0.0% | `False` |
| `postponed` | bool | True nếu trận sắp đá đang bị hoãn | bool | Kỹ thuật | 2000/01 | 0.0% | `False` |
| `home_elo` | float | Elo của đội nhà trước trận | điểm | Trước trận | 2000/01 | 0.0% | `1532.911` |
| `away_elo` | float | Elo của đội khách trước trận | điểm | Trước trận | 2000/01 | 0.0% | `1484.464` |
| `elo_diff` | float | `home_elo − away_elo` | điểm | Trước trận | 2000/01 | 0.0% | `48.448` |
| `elo_home_win_prob` | float | Điểm kỳ vọng của đội nhà theo Elo (đã cộng 65 điểm sân nhà): thắng + ½ hòa | 0 … 1 | Trước trận | 2000/01 | 0.0% | `0.658` |
| `home_position` | int | Vị trí của đội nhà trên bảng xếp hạng trước trận (điểm → hiệu số → bàn thắng); trống trước trận đầu tiên của mùa | 1 … 20 | Trước trận | 2000/01 | 2.7% | `19` |
| `away_position` | int | Vị trí của đội khách trên bảng xếp hạng trước trận (điểm → hiệu số → bàn thắng); trống trước trận đầu tiên của mùa | 1 … 20 | Trước trận | 2000/01 | 2.7% | `15` |
| `home_form` | text | Kết quả 5 trận gần nhất của đội nhà, cũ → mới | `WWDLW` | Trước trận | 2000/01 | 0.2% | `WWDDL` |
| `home_wins5` | int | Số trận thắng trong 5 trận gần nhất của đội nhà | 0 … 5 | Trước trận | 2000/01 | 0.2% | `2` |
| `home_draws5` | int | Số trận hòa trong 5 trận gần nhất của đội nhà | 0 … 5 | Trước trận | 2000/01 | 0.2% | `2` |
| `home_losses5` | int | Số trận thua trong 5 trận gần nhất của đội nhà | 0 … 5 | Trước trận | 2000/01 | 0.2% | `1` |
| `home_points5` | float | Điểm trung bình/trận, 5 trận gần nhất của đội nhà | 0 … 3 | Trước trận | 2000/01 | 0.2% | `1.6` |
| `home_goals_for5` | float | Bàn thắng trung bình/trận, 5 trận gần nhất của đội nhà | bàn | Trước trận | 2000/01 | 0.2% | `1.6` |
| `home_goals_against5` | float | Bàn thua trung bình/trận, 5 trận gần nhất của đội nhà | bàn | Trước trận | 2000/01 | 0.2% | `1.2` |
| `home_shots_on_target5` | float | Sút trúng đích trung bình/trận, 5 trận gần nhất của đội nhà | cú sút | Trước trận | 2013/14 | 49.1% | `4.4` |
| `home_xg5` | float | xG trung bình/trận, 5 trận gần nhất của đội nhà | xG | Trước trận | 2014/15 | 53.2% | `0.968` |
| `home_xga5` | float | xG để thủng (xGA) trung bình/trận, 5 trận gần nhất của đội nhà | xG | Trước trận | 2014/15 | 53.2% | `1.15` |
| `home_opp_elo5` | float | Elo trung bình (trước trận) của 5 đối thủ gần nhất của đội nhà: lịch đấu khó hay dễ | điểm | Trước trận | 2000/01 | 0.2% | `1561.655` |
| `home_perf_vs_elo5` | float | Phong độ đã tính sức mạnh đối thủ: trung bình (kết quả − điểm kỳ vọng Elo) 5 trận gần nhất của đội nhà; > 0 = đá tốt hơn Elo dự đoán | −1 … 1 | Trước trận | 2000/01 | 0.2% | `-0.045` |
| `home_possession5` | float | Kiểm soát bóng trung bình, 5 trận gần nhất của đội nhà | % | Trước trận | 2010/11 | 38.1% | `36.8` |
| `home_pass_accuracy5` | float | Tỉ lệ chuyền chính xác trung bình, 5 trận gần nhất của đội nhà | % | Trước trận | 2016/17 | 60.6% | `77.22` |
| `home_big_chances5` | float | Tình huống ngon ăn tạo ra trung bình/trận, 5 trận gần nhất của đội nhà | lần | Trước trận | 2016/17 | 60.6% | `1.0` |
| `home_big_chances_against5` | float | Tình huống ngon ăn để đối thủ tạo ra trung bình/trận, 5 trận gần nhất của đội nhà | lần | Trước trận | 2016/17 | 60.6% | `3.2` |
| `home_box_shots5` | float | Sút trong vòng cấm trung bình/trận, 5 trận gần nhất của đội nhà | cú sút | Trước trận | 2016/17 | 60.6% | `4.4` |
| `home_box_shots_against5` | float | Cú sút trong vòng cấm phải nhận trung bình/trận, 5 trận gần nhất của đội nhà | cú sút | Trước trận | 2016/17 | 60.6% | `9.4` |
| `home_box_touches5` | float | Chạm bóng trong vòng cấm đối phương trung bình/trận, 5 trận gần nhất của đội nhà | lần | Trước trận | 2020/21 | 77.3% | `25.8` |
| `home_box_touches_against5` | float | Số lần đối thủ chạm bóng trong vòng cấm của đội nhà, trung bình 5 trận gần nhất | lần | Trước trận | 2020/21 | 77.3% | `25.6` |
| `home_xgot5` | float | xGOT (FotMob) trung bình/trận, 5 trận gần nhất của đội nhà | xG | Trước trận | 2020/21 | 75.9% | `1.53` |
| `home_xgot_against5` | float | xGOT phải nhận trung bình/trận, 5 trận gần nhất của đội nhà | xG | Trước trận | 2020/21 | 75.9% | `2.604` |
| `home_home_points5` | float | Điểm trung bình 5 trận **sân nhà** gần nhất của đội nhà | 0 … 3 | Trước trận | 2000/01 | 0.5% | `2.2` |
| `home_home_goals_for5` | float | Bàn thắng trung bình 5 trận sân nhà gần nhất của đội nhà | bàn | Trước trận | 2000/01 | 0.5% | `2.4` |
| `home_home_goals_against5` | float | Bàn thua trung bình 5 trận sân nhà gần nhất của đội nhà | bàn | Trước trận | 2000/01 | 0.5% | `1.2` |
| `home_played` | int | Số trận đội nhà đã đá trong mùa trước trận này | 0 … 37 | Trước trận | 2000/01 | 0.0% | `13` |
| `home_ppg` | float | Điểm/trận của đội nhà từ đầu mùa | 0 … 3 | Trước trận | 2000/01 | 2.7% | `0.714` |
| `home_goals_for_pg` | float | Bàn thắng/trận của đội nhà từ đầu mùa | bàn | Trước trận | 2000/01 | 2.7% | `0.571` |
| `home_goals_against_pg` | float | Bàn thua/trận của đội nhà từ đầu mùa | bàn | Trước trận | 2000/01 | 2.7% | `1.571` |
| `home_rest_days` | int | Số ngày nghỉ của đội nhà kể từ trận trước **trong cùng mùa**; trống ở trận đầu mùa (khoảng cách khi đó là kỳ nghỉ hè hoặc thời gian đá ngoài Premier League) | ngày | Trước trận | 2000/01 | 2.7% | `4` |
| `home_window_n5` | int | Số trận thực có trong cửa sổ phong độ của đội nhà (< 5 ở đầu dữ liệu hoặc với đội mới); các trung bình `*5` dựa trên đúng số trận này | 0 … 5 | Trước trận | 2000/01 | 0.0% | `5` |
| `home_xg_n5` | int | Số trận trong cửa sổ phong độ của đội nhà có xG (Understat); `xg5`, `xga5` là trung bình của đúng số trận này, trống khi bằng 0 | 0 … 5 | Trước trận | 2000/01 | 0.0% | `0` |
| `home_fm_n5` | int | Số trận trong cửa sổ phong độ của đội nhà có số liệu FotMob (kiểm soát bóng); các chỉ số FotMob chi tiết (big chances, xGOT…) có thể dựa trên ít trận hơn | 0 … 5 | Trước trận | 2000/01 | 0.0% | `5` |
| `home_form_age_days` | int | Số ngày từ trận cũ nhất trong cửa sổ phong độ của đội nhà đến trận này; lớn (hàng trăm, hàng nghìn ngày) khi đội trở lại Premier League sau một hay nhiều mùa vắng mặt, tức phong độ `*5` đã cũ | ngày | Trước trận | 2000/01 | 0.2% | `35` |
| `home_promoted` | bool | 1 nếu đội nhà không đá Premier League mùa trước (đội mới lên hạng), 0 nếu có; trống ở mùa 2000/01 | 0 / 1 | Trước trận | 2001/02 | 3.8% | `0.0` |
| `away_form` | text | Kết quả 5 trận gần nhất của đội khách, cũ → mới | `WWDLW` | Trước trận | 2000/01 | 0.3% | `DLLDW` |
| `away_wins5` | int | Số trận thắng trong 5 trận gần nhất của đội khách | 0 … 5 | Trước trận | 2000/01 | 0.3% | `1` |
| `away_draws5` | int | Số trận hòa trong 5 trận gần nhất của đội khách | 0 … 5 | Trước trận | 2000/01 | 0.3% | `2` |
| `away_losses5` | int | Số trận thua trong 5 trận gần nhất của đội khách | 0 … 5 | Trước trận | 2000/01 | 0.3% | `2` |
| `away_points5` | float | Điểm trung bình/trận, 5 trận gần nhất của đội khách | 0 … 3 | Trước trận | 2000/01 | 0.3% | `1.0` |
| `away_goals_for5` | float | Bàn thắng trung bình/trận, 5 trận gần nhất của đội khách | bàn | Trước trận | 2000/01 | 0.3% | `0.8` |
| `away_goals_against5` | float | Bàn thua trung bình/trận, 5 trận gần nhất của đội khách | bàn | Trước trận | 2000/01 | 0.3% | `2.0` |
| `away_shots_on_target5` | float | Sút trúng đích trung bình/trận, 5 trận gần nhất của đội khách | cú sút | Trước trận | 2013/14 | 49.1% | `4.8` |
| `away_xg5` | float | xG trung bình/trận, 5 trận gần nhất của đội khách | xG | Trước trận | 2014/15 | 53.2% | `2.274` |
| `away_xga5` | float | xG để thủng (xGA) trung bình/trận, 5 trận gần nhất của đội khách | xG | Trước trận | 2014/15 | 53.2% | `1.372` |
| `away_opp_elo5` | float | Elo trung bình (trước trận) của 5 đối thủ gần nhất của đội khách: lịch đấu khó hay dễ | điểm | Trước trận | 2000/01 | 0.3% | `1572.687` |
| `away_perf_vs_elo5` | float | Phong độ đã tính sức mạnh đối thủ: trung bình (kết quả − điểm kỳ vọng Elo) 5 trận gần nhất của đội khách; > 0 = đá tốt hơn Elo dự đoán | −1 … 1 | Trước trận | 2000/01 | 0.3% | `-0.138` |
| `away_possession5` | float | Kiểm soát bóng trung bình, 5 trận gần nhất của đội khách | % | Trước trận | 2010/11 | 38.1% | `53.8` |
| `away_pass_accuracy5` | float | Tỉ lệ chuyền chính xác trung bình, 5 trận gần nhất của đội khách | % | Trước trận | 2016/17 | 60.6% | `84.22` |
| `away_big_chances5` | float | Tình huống ngon ăn tạo ra trung bình/trận, 5 trận gần nhất của đội khách | lần | Trước trận | 2016/17 | 60.6% | `2.2` |
| `away_big_chances_against5` | float | Tình huống ngon ăn để đối thủ tạo ra trung bình/trận, 5 trận gần nhất của đội khách | lần | Trước trận | 2016/17 | 60.6% | `3.0` |
| `away_box_shots5` | float | Sút trong vòng cấm trung bình/trận, 5 trận gần nhất của đội khách | cú sút | Trước trận | 2016/17 | 60.6% | `10.8` |
| `away_box_shots_against5` | float | Cú sút trong vòng cấm phải nhận trung bình/trận, 5 trận gần nhất của đội khách | cú sút | Trước trận | 2016/17 | 60.6% | `9.0` |
| `away_box_touches5` | float | Chạm bóng trong vòng cấm đối phương trung bình/trận, 5 trận gần nhất của đội khách | lần | Trước trận | 2020/21 | 77.3% | `35.8` |
| `away_box_touches_against5` | float | Số lần đối thủ chạm bóng trong vòng cấm của đội khách, trung bình 5 trận gần nhất | lần | Trước trận | 2020/21 | 77.3% | `30.4` |
| `away_xgot5` | float | xGOT (FotMob) trung bình/trận, 5 trận gần nhất của đội khách | xG | Trước trận | 2020/21 | 75.8% | `1.146` |
| `away_xgot_against5` | float | xGOT phải nhận trung bình/trận, 5 trận gần nhất của đội khách | xG | Trước trận | 2020/21 | 75.8% | `1.058` |
| `away_away_points5` | float | Điểm trung bình 5 trận **sân khách** gần nhất của đội khách | 0 … 3 | Trước trận | 2000/01 | 0.5% | `0.6` |
| `away_away_goals_for5` | float | Bàn thắng trung bình 5 trận sân khách gần nhất của đội khách | bàn | Trước trận | 2000/01 | 0.5% | `0.8` |
| `away_away_goals_against5` | float | Bàn thua trung bình 5 trận sân khách gần nhất của đội khách | bàn | Trước trận | 2000/01 | 0.5% | `2.4` |
| `away_played` | int | Số trận đội khách đã đá trong mùa trước trận này | 0 … 37 | Trước trận | 2000/01 | 0.0% | `13` |
| `away_ppg` | float | Điểm/trận của đội khách từ đầu mùa | 0 … 3 | Trước trận | 2000/01 | 2.7% | `1.0` |
| `away_goals_for_pg` | float | Bàn thắng/trận của đội khách từ đầu mùa | bàn | Trước trận | 2000/01 | 2.7% | `0.786` |
| `away_goals_against_pg` | float | Bàn thua/trận của đội khách từ đầu mùa | bàn | Trước trận | 2000/01 | 2.7% | `1.429` |
| `away_rest_days` | int | Số ngày nghỉ của đội khách kể từ trận trước **trong cùng mùa**; trống ở trận đầu mùa (khoảng cách khi đó là kỳ nghỉ hè hoặc thời gian đá ngoài Premier League) | ngày | Trước trận | 2000/01 | 2.7% | `3` |
| `away_window_n5` | int | Số trận thực có trong cửa sổ phong độ của đội khách (< 5 ở đầu dữ liệu hoặc với đội mới); các trung bình `*5` dựa trên đúng số trận này | 0 … 5 | Trước trận | 2000/01 | 0.0% | `5` |
| `away_xg_n5` | int | Số trận trong cửa sổ phong độ của đội khách có xG (Understat); `xg5`, `xga5` là trung bình của đúng số trận này, trống khi bằng 0 | 0 … 5 | Trước trận | 2000/01 | 0.0% | `0` |
| `away_fm_n5` | int | Số trận trong cửa sổ phong độ của đội khách có số liệu FotMob (kiểm soát bóng); các chỉ số FotMob chi tiết (big chances, xGOT…) có thể dựa trên ít trận hơn | 0 … 5 | Trước trận | 2000/01 | 0.0% | `5` |
| `away_form_age_days` | int | Số ngày từ trận cũ nhất trong cửa sổ phong độ của đội khách đến trận này; lớn (hàng trăm, hàng nghìn ngày) khi đội trở lại Premier League sau một hay nhiều mùa vắng mặt, tức phong độ `*5` đã cũ | ngày | Trước trận | 2000/01 | 0.3% | `34` |
| `away_promoted` | bool | 1 nếu đội khách không đá Premier League mùa trước (đội mới lên hạng), 0 nếu có; trống ở mùa 2000/01 | 0 / 1 | Trước trận | 2001/02 | 3.8% | `0.0` |
| `h2h_matches` | int | Số lần hai đội gặp nhau được tính (tối đa 5 lần gần nhất) | 0 … 5 | Trước trận | 2000/01 | 0.0% | `5` |
| `h2h_home_points` | float | Điểm trung bình của đội nhà trong các lần gặp đó | 0 … 3 | Trước trận | 2000/01 | 8.1% | `2.333` |
| `h2h_home_goal_diff` | float | Hiệu số trung bình của đội nhà trong các lần gặp đó | bàn | Trước trận | 2000/01 | 8.1% | `2.0` |
| `league_home_adv380` | float | Lợi thế sân nhà của cả giải ở thời điểm đó: tỉ lệ chủ nhà thắng − tỉ lệ khách thắng trong 380 trận gần nhất trước trận này (≈ một mùa); thấp ở giai đoạn không khán giả 2020/21; trống khi chưa đủ 380 trận (mùa 2000/01) | −1 … 1 | Trước trận | 2001/02 | 3.8% | `0.139` |
| `odds_home_prob` | float | Mốc tham chiếu bên ngoài: xác suất đội nhà thắng quy đổi từ tỉ lệ trung bình công bố trước trận của football-data (cột `Avg`/`BbAv`, thiếu thì nguồn b365), đã chuẩn hóa để ba xác suất cộng bằng 1. Đây không phải số sát giờ; theo `notes.txt` của football-data, số liệu được thu chiều thứ Sáu (trận cuối tuần) hoặc chiều thứ Ba (trận giữa tuần). Trống ở 2000/01–2001/02 và ở mọi trận sắp đá | 0 … 1 | Trước trận | 2002/03 | 7.7% | `0.422` |
| `odds_draw_prob` | float | Mốc tham chiếu bên ngoài: xác suất hòa quy đổi từ tỉ lệ trung bình công bố trước trận của football-data (cột `Avg`/`BbAv`, thiếu thì nguồn b365), đã chuẩn hóa để ba xác suất cộng bằng 1. Đây không phải số sát giờ; theo `notes.txt` của football-data, số liệu được thu chiều thứ Sáu (trận cuối tuần) hoặc chiều thứ Ba (trận giữa tuần). Trống ở 2000/01–2001/02 và ở mọi trận sắp đá | 0 … 1 | Trước trận | 2002/03 | 7.7% | `0.286` |
| `odds_away_prob` | float | Mốc tham chiếu bên ngoài: xác suất đội khách thắng quy đổi từ tỉ lệ trung bình công bố trước trận của football-data (cột `Avg`/`BbAv`, thiếu thì nguồn b365), đã chuẩn hóa để ba xác suất cộng bằng 1. Đây không phải số sát giờ; theo `notes.txt` của football-data, số liệu được thu chiều thứ Sáu (trận cuối tuần) hoặc chiều thứ Ba (trận giữa tuần). Trống ở 2000/01–2001/02 và ở mọi trận sắp đá | 0 … 1 | Trước trận | 2002/03 | 7.7% | `0.293` |
| `position_diff` | int | `home_position − away_position` (âm = đội nhà xếp trên) | −19 … 19 | Trước trận | 2000/01 | 2.8% | `8` |
| `no_crowd` | bool | 1 nếu trận đá không có khán giả (COVID, 17/06/2020 – 23/05/2021), 0 nếu có (DR-006) | 0 / 1 | Trước trận | 2000/01 | 0.0% | `0` |
| `diff_points5` | float | `home_points5 − away_points5` |  | Trước trận | 2000/01 | 0.4% | `-0.2` |
| `diff_goals_for5` | float | `home_goals_for5 − away_goals_for5` |  | Trước trận | 2000/01 | 0.4% | `0.6` |
| `diff_goals_against5` | float | `home_goals_against5 − away_goals_against5` |  | Trước trận | 2000/01 | 0.4% | `-1.2` |
| `diff_shots_on_target5` | float | `home_shots_on_target5 − away_shots_on_target5` |  | Trước trận | 2013/14 | 49.2% | `0.8` |
| `diff_xg5` | float | `home_xg5 − away_xg5` |  | Trước trận | 2014/15 | 53.3% | `-0.53` |
| `diff_xga5` | float | `home_xga5 − away_xga5` |  | Trước trận | 2014/15 | 53.3% | `-0.118` |
| `diff_ppg` | float | `home_ppg − away_ppg` |  | Trước trận | 2000/01 | 2.8% | `-0.769` |
| `diff_perf_vs_elo5` | float | `home_perf_vs_elo5 − away_perf_vs_elo5` |  | Trước trận | 2000/01 | 0.4% | `-0.058` |
| `diff_possession5` | float | `home_possession5 − away_possession5` |  | Trước trận | 2010/11 | 38.5% | `7.4` |
| `diff_big_chances5` | float | `home_big_chances5 − away_big_chances5` |  | Trước trận | 2016/17 | 60.6% | `-0.2` |
| `diff_big_chances_against5` | float | `home_big_chances_against5 − away_big_chances_against5` |  | Trước trận | 2016/17 | 60.6% | `1.4` |
| `diff_box_touches5` | float | `home_box_touches5 − away_box_touches5` |  | Trước trận | 2020/21 | 77.9% | `-10.8` |
| `diff_xgot5` | float | `home_xgot5 − away_xgot5` |  | Trước trận | 2020/21 | 75.9% | `0.576` |
| `diff_xgot_against5` | float | `home_xgot_against5 − away_xgot_against5` |  | Trước trận | 2020/21 | 75.9% | `0.718` |
| `home_goals` | int | Số bàn thắng cả trận của đội nhà | bàn | Mục tiêu | 2000/01 | 0.0% | `0` |
| `away_goals` | int | Số bàn thắng cả trận của đội khách | bàn | Mục tiêu | 2000/01 | 0.0% | `1` |
| `result` | text | Kết quả cả trận: H = đội nhà thắng, D = hòa, A = đội khách thắng | H / D / A | Mục tiêu | 2000/01 | 0.0% | `A` |

### Elo
Bắt đầu 1500 (mùa 2000/01), đội mới lên hạng 1450; sau mỗi trận đội nhà nhận
Δ = 20 × hệ số cách biệt × (kết quả − E), đội khách nhận −Δ, với kết quả = 1 / 0,5 / 0 và
E = 1 / (1 + 10^((Elo_khách − Elo_nhà − 65) / 400)); hệ số cách biệt = 1 (≤1 bàn), 1,5 (2 bàn),
(11 + cách biệt) / 8 (≥3 bàn). Đầu mỗi mùa Elo được kéo 20 % về 1500.

## 3. Lưu ý khi sử dụng
- Chia train/test **theo thời gian**, không chia ngẫu nhiên.
- Nên bỏ mùa 2000/01 khi huấn luyện (Elo, phong độ chưa có lịch sử).
- xG chỉ có từ 2014/15; tỉ lệ tham chiếu sát giờ và giờ đá từ 2019/20; sân, HLV, sơ đồ từ 2012/13 đến 2025/26.
- FotMob (thư mục `raw_data/sofascore`) có từ 2010/11 (mùa này thiếu 111 trận): đến 2015/16 chỉ có kiểm soát bóng;
  tình huống ngon ăn, sút trong vòng cấm, chuyền, tắc bóng… từ 2016/17; xG, xGOT FotMob từ 2020/21;
  chạm bóng trong vòng cấm đủ từ 2024/25 (khoảng 70–90 % các mùa 2020/21–2023/24). Các đặc trưng `*5` từ FotMob
  trống khi 5 trận trước không có số liệu – nên huấn luyện mô hình dùng chúng trên dữ liệu từ 2016/17.
  Một chỉ số FotMob chỉ được giữ ở mùa mà FotMob công bố nó cho ≥ 50 % số trận (quy tắc R12).
- **Sút trúng đích** chỉ có từ 2013/14: football-data đổi định nghĩa (tỉ lệ trúng đích / cú sút 0,55 → 0,34, FotMob
  xác nhận cùng bước nhảy). Giá trị cũ nằm ở `*_shots_on_target_legacy` (quy tắc R13, `config/data_contract.json`
  → `measurement_changes`); không trộn hai cột khi tính phong độ.
- Nguồn: mùa đang diễn ra lấy từ đầu ra của crawler trên Hugging Face (`2026_2027_new/`) ở một revision cố định;
  `data/clean/source_manifest.json` ghi revision, đường dẫn và SHA256 từng file – cùng khóa với Raw Storage.
- `provisional = True`: kết quả tạm (chỉ có tỉ số + xG), sẽ được thay khi football-data cập nhật.
- **Mốc tham chiếu bên ngoài và trận sắp đá:** dòng `upcoming` dựng từ lịch FPL nên `odds_*_prob` luôn trống. Mô hình
  dự đoán vòng tới không được dựa vào các cột này; chúng chỉ dùng làm mốc so sánh độ chính xác trên các trận đã đá.
- **Độ tin cậy của phong độ** (theo báo cáo EDA): `window_n5`, `xg_n5`, `fm_n5` cho biết mỗi trung bình `*5` dựa trên
  bao nhiêu trận; `form_age_days` và `promoted` đánh dấu đội trở lại giải với phong độ cũ. Dùng chúng để lọc
  (ví dụ chỉ huấn luyện trên `xg_n5 ≥ 3` khi thử xG) hoặc làm đặc trưng, và để phân tích độ nhạy.
- Hai mùa 2003/04, 2004/05 thiếu 45 trận mỗi mùa trong nguồn gốc nên vị trí BXH, `ppg` của các mùa này chỉ gần đúng;
  `matches.csv` có cột `season_complete` để loại khi cần.
- Quy tắc làm sạch và mọi ô đã sửa: `data/clean/cleaning_log.csv` (cột `action`: `nulled` / `imputed` /
  `corrected` / `dropped_row`), `clean_report.json`. Miền giá trị và ngưỡng làm sạch: `config/data_contract.json`.
- **Hợp đồng dữ liệu cho EDA / huấn luyện** (giai đoạn 7, `contract.py`): `data/clean/feature_spec.csv` là bảng này
  ở dạng máy đọc (thêm `group`, `source`, `model_input_allowed`, `schema_version`); `source_freshness.json` cho biết
  nguồn nào đang cũ (`stale`); khối `outputs` trong `source_manifest.json` ghi SHA256 của mọi file công bố.
  Lịch sử thay đổi cột: `docs/CHANGELOG_SCHEMA.md`.

## 4. `player_matches.csv` – cầu thủ theo trận (mô-đun 4b. Đội hình dự kiến)

Một dòng = một cầu thủ có trong danh sách đội ở một trận đã đá (121,759 dòng, 866 mã cầu thủ,
các mùa 2022/23, 2023/24, 2024/25, 2025/26, 2026/27). Nguồn: `raw_data/fpl_api/fpl_merged_gw_<mùa>.csv`; mùa đang diễn ra
lấy từ API FPL (`event/<vòng>/live`). Chỉ các mùa có cột `starts` (từ 2022/23). Kiểm tra (giai đoạn 5b, `players.py`):
mỗi câu lạc bộ đúng 11 người đá chính mỗi trận, mọi dòng ghép được với `matches.csv`, không trùng (trận, cầu thủ);
kết quả trong `player_matches_report.json`.

| Cột | Kiểu | Mô tả | Đơn vị / miền | Nguồn | Thời điểm | Có từ mùa | % thiếu* | Ví dụ |
|---|---|---|---|---|---|---|---|---|
| `match_id` | text | Mã trận, khóa ghép với `matches.csv` | `EPL_2025_2026_ARS_AVL` | FPL + matches.csv | Định danh | 2022/23 | 0.0% | `EPL_2024_2025_FUL_AVL` |
| `season` | text | Mùa giải | `2025/26` | FPL | Định danh | 2022/23 | 0.0% | `2024/25` |
| `round` | int | Vòng đấu (gameweek) của FPL | 1 … 38 | FPL | Định danh | 2022/23 | 0.0% | `8` |
| `date` | text | Ngày thi đấu (giờ Anh), lấy từ `matches.csv` | YYYY-MM-DD | matches.csv | Định danh | 2022/23 | 0.0% | `2024-10-19` |
| `kickoff_time` | text | Giờ bóng lăn (UTC) | `2025-08-16T14:00Z` | FPL | Định danh | 2022/23 | 0.0% | `2024-10-19T14:00Z` |
| `fixture` | int | Mã trận của FPL trong mùa | số nguyên | FPL | Định danh | 2022/23 | 0.0% | `72` |
| `club_id` | text | Câu lạc bộ của cầu thủ | mã 3 chữ | FPL + club_mapping | Định danh | 2022/23 | 0.0% | `FUL` |
| `opp_club_id` | text | Câu lạc bộ đối thủ | mã 3 chữ | FPL + club_mapping | Định danh | 2022/23 | 0.0% | `AVL` |
| `was_home` | bool | Câu lạc bộ của cầu thủ đá sân nhà | True / False | FPL | Định danh | 2022/23 | 0.0% | `True` |
| `element` | int | Mã cầu thủ của FPL (ổn định trong một mùa, KHÔNG giữ nguyên giữa các mùa) | số nguyên | FPL | Định danh | 2022/23 | 0.0% | `239` |
| `name` | text | Tên cầu thủ | chữ | FPL | Định danh | 2022/23 | 0.0% | `Adama Traoré` |
| `position` | text | Vị trí: GK / DEF / MID / FWD | GK / DEF / MID / FWD | FPL | Định danh | 2022/23 | 0.0% | `MID` |
| `team` | text | Tên câu lạc bộ theo FPL | chữ | FPL | Định danh | 2022/23 | 0.0% | `Fulham` |
| `minutes` | int | Số phút thi đấu (0 = có trong đội hình đăng ký nhưng không vào sân) | 0 … 130 | FPL | Mục tiêu | 2022/23 | 0.0% | `67` |
| `starts` | bool | 1 = đá chính, 0 = không đá chính; trống khi FPL chưa ghi (2022/23 vòng 1–15) hoặc vòng đá 2 trận không tách được | 0 / 1 | FPL | Mục tiêu | 2022/23 | 7.0% | `0.0` |
| `total_points` | int | Điểm FPL của cầu thủ trong trận (trống ở vòng đá 2 trận) | điểm | FPL | Sau trận | 2022/23 | 0.0% | `2` |
| `bps` | int | Điểm hiệu suất chi tiết (Bonus Points System) của FPL trong trận: cộng/trừ theo từng hành động (chuyền, tắc bóng, sút, cứu thua, lỗi...); trống ở vòng đá 2 trận | điểm | FPL | Sau trận | 2022/23 | 0.0% | `12` |

## 5. `player_availability.csv` – cầu thủ vắng mặt theo trận (mô-đun 4b)

Một dòng = một cầu thủ vắng mặt (chấn thương / treo giò / bỏ ngỏ) ở một trận (1,116 dòng). Nguồn: trang preview
WhoScored do crawler thu thập (`2026_2027_new/matches/missing_player/all.json` → `raw_data/whoscored/`). Trận đã đá dùng
để học và kiểm chứng, trận sắp đá (`bucket = upcoming`) dùng khi dự đoán đội hình. Kiểm tra trong
`player_matches_report.json` → `availability`.

| Cột | Kiểu | Mô tả | Đơn vị / miền | Nguồn | Thời điểm | Có từ mùa | % thiếu* | Ví dụ |
|---|---|---|---|---|---|---|---|---|
| `match_id` | text | Mã trận, khóa ghép với `matches.csv` | `EPL_2026_2027_TOT_FUL` | WhoScored + matches.csv | Định danh | 2026/27 | 0.0% | `EPL_2026_2027_TOT_COV` |
| `season` | text | Mùa giải | `2026/27` | WhoScored | Định danh | 2026/27 | 0.0% | `2026/27` |
| `date` | text | Ngày thi đấu | YYYY-MM-DD | WhoScored | Định danh | 2026/27 | 0.0% | `2026-10-19` |
| `bucket` | text | `played` = trận đã đá, `upcoming` = trận sắp đá (preview trước trận) | played / upcoming | WhoScored | Kỹ thuật | 2026/27 | 0.0% | `played` |
| `club_id` | text | Câu lạc bộ của cầu thủ vắng mặt | mã 3 chữ | WhoScored + club_mapping | Định danh | 2026/27 | 0.0% | `COV` |
| `opp_club_id` | text | Câu lạc bộ đối thủ | mã 3 chữ | WhoScored + club_mapping | Định danh | 2026/27 | 0.0% | `TOT` |
| `player` | text | Tên cầu thủ theo WhoScored | chữ | WhoScored | Định danh | 2026/27 | 0.0% | `Aurèle Amenda` |
| `element` | int | Mã cầu thủ FPL của mùa (ghép tên trong đội hình FPL của câu lạc bộ); trống khi không ghép được | số nguyên | WhoScored + FPL | Định danh | 2026/27 | 0.6% | `480` |
| `fpl_name` | text | Tên đầy đủ theo FPL của cầu thủ đã ghép | chữ | FPL | Định danh | 2026/27 | 0.6% | `Morgan Gibbs-White` |
| `name_match` | text | Cách ghép tên: exact / tokens / last_name / none | chữ | players.py | Kỹ thuật | 2026/27 | 0.0% | `exact` |
| `reason_category` | text | Lý do vắng: injury / suspended / other | chữ | WhoScored | Sát giờ | 2026/27 | 0.0% | `injury` |
| `status` | text | `Out` = chắc chắn vắng, `Doubtful` = bỏ ngỏ | Out / Doubtful | WhoScored | Sát giờ | 2026/27 | 0.0% | `Out` |
| `is_injury` | bool | Vắng vì chấn thương | True / False | WhoScored | Sát giờ | 2026/27 | 0.0% | `True` |
| `is_suspended` | bool | Vắng vì treo giò | True / False | WhoScored | Sát giờ | 2026/27 | 0.0% | `False` |
| `is_doubtful` | bool | Khả năng ra sân bỏ ngỏ | True / False | WhoScored | Sát giờ | 2026/27 | 0.0% | `False` |
| `ws_rating` | float | Điểm trung bình WhoScored của cầu thủ trong mùa (thang 1–10) | điểm | WhoScored | Sát giờ | 2026/27 | 31.3% | `6.67` |
