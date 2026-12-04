# Đầu ra của hệ thống cho web / dashboard (TV6)

> File này **sinh tự động** từ `output_schema.py` mỗi lần chạy `predict.py`. Muốn sửa nội dung: sửa `output_schema.py`. Kiểm thử `test_output_schema_matches_files` bảo đảm mọi cột trong file thật đều có ở đây.

## Quy tắc chung

- Mọi file là CSV UTF-8, dấu phẩy, có dòng tiêu đề. Số thập phân dùng dấu chấm. Ngày dạng `YYYY-MM-DD`.
- Các file trong `outputs/` được ghi lại toàn bộ mỗi lần chạy `predict.py`, trừ hai file `*_history.csv` được **ghi nối thêm**.
- Ba cột cuối của mọi file trong `outputs/` (`features_sha256`, `readiness_verdict`, `generated_at`) cho biết lần chạy. Web nên kiểm tra các file đang đọc có cùng `features_sha256`.
- Nối giữa các file: `match_id` (predictions, lineup, tactics, data/clean/matches.csv); `team` / `club_id` cho bảng theo đội.
- Xác suất là số 0–1; hiển thị dạng phần trăm làm tròn đến số nguyên (ví dụ 48%): độ chính xác của mô hình không đủ để phân biệt 48,3% với 48,7%.
- Ngoài các file này, biểu đồ phong độ theo thời gian, tỉ lệ thắng sân nhà / khách, lịch sử đối đầu lấy từ `data/clean/matches.csv` và `features.csv`; đồ thị mạng lưới lấy từ `Link Analysis/`.

## Màn hình → file

| Màn hình | File |
|---|---|
| Danh sách trận sắp đá; trang chi tiết một trận. | `outputs/predictions.csv` |
| So sánh dự đoán với kết quả thật sau trận (TV6: "so sánh kết quả dự đoán với kết quả thực tế"). | `outputs/predictions_history.csv` |
| Màn hình "chọn hai đội": hai ô chọn (đội nhà, đội khách) -> tra đúng một dòng. | `outputs/pair_predictions.csv` |
| Bảng "dự đoán bảng xếp hạng cuối mùa": xác suất vô địch / top 4 / xuống hạng, khoảng điểm cuối mùa. | `outputs/season_simulation.csv` |
| Bản đồ nhiệt đội × thứ hạng cuối mùa (mỗi hàng cộng lại = 1). | `outputs/season_rank_probs.csv` |
| Bảng xếp hạng "thứ hạng hiện tại vs tầm thật"; biểu đồ điểm dự kiến cuối mùa. | `outputs/strength_current.csv` |
| Biểu đồ radar / thanh điểm z của từng đội; "giống đội nào trong lịch sử". | `outputs/style_profiles.csv` |
| Bảng / biểu đồ độ khó 5 trận tới, xếp hạng 1–20. | `outputs/schedule_difficulty.csv` |
| Sơ đồ / danh sách đội hình dự kiến của mỗi đội cho trận tới. | `outputs/lineup_predictions.csv` |
| So sánh đội hình dự kiến với đội hình thật. | `outputs/lineup_history.csv` |
| Thẻ "khuyến nghị chiến thuật" của mỗi đội: sơ đồ, đội hình mạnh nhất, người vắng / người thay. | `outputs/tactics_recommendations.csv` |
| Ô "hệ thống đã đúng bao nhiêu" trên trang chủ. | `outputs/track_record.csv` |
| "Dự đoán so với thực tế": biểu đồ hiệu chỉnh, tỉ lệ đúng theo mùa, các trận đoán sai nhiều nhất. | `models/predictions_test.csv` |

## `outputs/predictions.csv`: 4a. Nhận định trận

- **Một dòng là:** một trận sắp đá có trong lịch (cửa sổ 5 vòng tới).
- **Khóa:** `match_id`.
- Có thể chứa trận đã qua ngày đá nhưng chưa có tỉ số (ví dụ hoãn, hoặc nguồn chưa cập nhật): hiển thị "chờ kết quả" khi date < hôm nay.
- Hiển thị ba xác suất dạng thanh; tỉ số dự đoán = pred_home_goals-pred_away_goals.

| Cột | Kiểu / đơn vị | Ý nghĩa và cách hiển thị |
|---|---|---|
| `match_id` | chuỗi | Mã trận EPL_<mùa>_<đội nhà>_<đội khách>; khóa nối với lineup / tactics. |
| `season` | chuỗi "YYYY/YY" | Mùa giải. |
| `date` | ngày YYYY-MM-DD | Ngày đá (giờ Anh). |
| `kickoff_time` | HH:MM, có thể rỗng | Giờ bắt đầu (giờ Anh). |
| `home_team` | chuỗi | Đội nhà. |
| `away_team` | chuỗi | Đội khách. |
| `conclusion` | chuỗi | Câu kết luận hiển thị to nhất: "<đội> sẽ không thua" khi độ tự tin ≥ ngưỡng chọn trên dev (trên test đúng khoảng 84%), ngược lại "Trận cân bằng, khó đoán". |
| `conclusion_level` | cao / vừa / rỗng | Mức chắc chắn của kết luận "không thua" (ngưỡng chọn trên rolling dev): cao = độ tự tin ≥ 0,65, test đúng 89,6% (144 trận); vừa = 0,50–0,65, test đúng 81,5% (298 trận); rỗng = "Trận cân bằng, khó đoán". Hiển thị bằng huy hiệu "rất chắc" / "khá chắc". |
| `confidence` | xác suất 0–1 | max(p_home, p_away): xác suất thắng của đội được đánh giá cao hơn. |
| `p_home` | xác suất 0–1 | Xác suất đội nhà thắng, lấy từ ma trận tỉ số của mô hình Poisson (nguồn chọn bằng rolling-origin 8 mùa), nên luôn nhất quán với tỉ số. p_home + p_draw + p_away = 1 (sai số làm tròn ≤ 0,0002). |
| `p_draw` | xác suất 0–1 | Xác suất hòa. Hiếm khi vượt 0,33: hòa gần như không bao giờ là kết quả có xác suất cao nhất (xem EVALUATION.md mục 3.3). |
| `p_away` | xác suất 0–1 | Xác suất đội khách thắng. |
| `pred_result` | H / D / A | Nhãn kết quả: đội được đánh giá cao, hoặc D ("Hòa") khi xác suất thắng của đội đó chỉ hơn P(hòa) dưới 0,10 (trận cân bằng; ngưỡng chọn trên rolling dev để macro-F1 cao nhất mà accuracy giảm ≤ 1 điểm). Trên test nhãn "Hòa" đúng khoảng 30% (nền 26%): hiển thị "dễ hòa" chứ không phải "sẽ hòa", và luôn kèm ba xác suất. |
| `pred_home_goals` | số nguyên | Tỉ số dự đoán, đội nhà: tỉ số có xác suất cao nhất TRONG kết quả pred_result (luôn cùng chiều với xác suất). Đây là "tỉ số dự đoán" nên hiển thị. |
| `pred_away_goals` | số nguyên | Tỉ số dự đoán, đội khách (cùng cách tính với pred_home_goals). |
| `likeliest_score` | chuỗi "h-a" | Tỉ số đơn lẻ có xác suất cao nhất trên toàn ma trận tỉ số (thường là 1-1 hoặc 1-0). Có thể khác chiều pred_result: hiển thị như "tỉ số dễ xảy ra nhất", không thay cho tỉ số dự đoán. |
| `top_scores` | chuỗi | Ba tỉ số có xác suất cao nhất kèm xác suất, ví dụ "1-1 (11%); 2-0 (11%); 1-0 (10%)". Cho người xem thấy tỉ số chỉ là ước lượng (đoán trúng tỉ số chính xác khoảng 1/8 số trận). |
| `hist_fav_win_rate` | tỉ lệ 0–1 | ĐỘ TIN CẬY LỊCH SỬ: trong các trận mà hệ thống tự tin ở cùng mức (cùng khoảng confidence), đội được đánh giá cao đã THẮNG bao nhiêu phần trăm. Đo ngoài mẫu trên khoảng 3.900 trận (8 mùa rolling + tập test). Hiển thị: "Trong lịch sử, đội được đánh giá cao như vậy thắng x%". |
| `hist_fav_not_lose_rate` | tỉ lệ 0–1 | Như trên, tỉ lệ đội được đánh giá cao KHÔNG THUA. |
| `hist_n` | số trận | Số trận lịch sử của khoảng confidence đó (độ lớn mẫu của hai tỉ lệ trên). |
| `key_factors` | chuỗi | VÌ SAO: tối đa 3 NHÓM yếu tố đẩy dự đoán mạnh nhất (sức mạnh Elo, thứ hạng hiện tại, phong độ 5 trận gần nhất, hiệu suất cả mùa, thành tích đối đầu, lợi thế sân nhà của giai đoạn), ví dụ "sức mạnh Elo (chênh Elo +147): +78% bàn kỳ vọng cho Aston Villa". Tính CHÍNH XÁC từ hệ số hai mô hình Poisson: tổng đóng góp của nhóm vào log(λ nhà / λ khách), so với một trận trung bình. Gộp theo nhóm vì các cột phong độ chồng lấn nhau: dấu của một cột lẻ có thể ngược trực giác, tổng của nhóm thì không. Nhóm < 2% không hiển thị. |
| `exp_home_goals` | số thực ≥ 0 | Số bàn kỳ vọng của đội nhà (λ của mô hình Poisson). |
| `exp_away_goals` | số thực ≥ 0 | Số bàn kỳ vọng của đội khách. |
| `model_variant` | main / fallback | main = mô hình chính; fallback = mô hình dự phòng (Elo + phong độ 5 trận) khi thiếu một đầu vào của mô hình chính hoặc nguồn dữ liệu bị cũ. |
| `data_quality_flag` | chuỗi, nối bằng ";" | ok | fallback_model (đang dùng mô hình dự phòng) | model_outdated (mô hình dùng cột cổng không còn cho phép: TV7 cần huấn luyện lại) | low_confidence (một đội có < 5 trận trong cửa sổ phong độ). Khác ok thì hiện biểu tượng cảnh báo kèm flag_detail. |
| `flag_detail` | chuỗi, có thể rỗng | Giải thích cờ, ví dụ "thiếu ['h2h_home_points']" (hai đội chưa gặp nhau trong dữ liệu). |
| `features_sha256` | chuỗi | Mã băm của data/clean/features.csv mà lần dự đoán này dùng. Mọi file của cùng một lần chạy có cùng giá trị; khác nhau = các file đến từ hai lần chạy khác nhau. |
| `readiness_verdict` | chuỗi | Kết luận của cổng readiness lúc chạy: PASS / PASS_WITH_WARNINGS. Web có thể hiện một dấu nhỏ "dữ liệu có cảnh báo" khi là PASS_WITH_WARNINGS. |
| `generated_at` | thời điểm ISO, giờ Việt Nam | Lúc predict.py ghi file. Hiển thị "cập nhật lúc …". |

## `outputs/predictions_history.csv`: 4a (lịch sử)

- **Một dòng là:** một trận × một lần chạy predict.py (ghi nối thêm).
- **Khóa:** `match_id`, `generated_at`.
- Một trận xuất hiện nhiều lần: lấy dòng có generated_at mới nhất nhưng TRƯỚC giờ bóng lăn (date + kickoff_time, giờ Anh). Dòng tạo sau giờ bóng lăn (nguồn chậm cập nhật tỉ số nên predict.py dự đoán lại) không phải dự đoán, không được chấm. Mô-đun 5 dùng đúng quy tắc này (m5_track.before_kickoff).
- Kết quả thật lấy từ data/clean/matches.csv theo match_id.
- **Cột:** giống hệt `predictions.csv`.


## `outputs/pair_predictions.csv`: 4a. Cặp đấu bất kỳ

- **Một dòng là:** một cặp (đội nhà, đội khách) có thứ tự trong 20 đội mùa đang đá: 380 dòng.
- **Khóa:** `home_club_id`, `away_club_id`.
- Dự đoán bằng trạng thái HIỆN TẠI của hai đội (sau trận đã đá gần nhất, data_as_of). Bắt buộc ghi "dựa trên dữ liệu đến ngày <data_as_of>".
- Trận diễn ra trong 2 tuần tới: độ chính xác không khác có ý nghĩa so với dự đoán theo lịch; 2–4 tuần: kém nhẹ (log loss +0,006); 4–8 tuần: +0,009; trên 8 tuần: kém rõ (+0,027) (EVALUATION.md mục 2). Trận cách hơn 2 tuần: hiện chú thích "dự đoán dựa trên phong độ hiện tại, sẽ thay đổi trước ngày thi đấu".
- Không có sân trung lập: đổi chỗ hai đội = cặp khác (từ 2022/23 đội nhà ghi nhiều hơn đội khách trung bình 0,3 bàn mỗi trận).
- Nếu scheduled_match_id khác rỗng: cặp này có trong lịch, kết quả trùng predictions.csv (đã kiểm chứng).

| Cột | Kiểu / đơn vị | Ý nghĩa và cách hiển thị |
|---|---|---|
| `home_club_id` | mã 3 chữ | Mã đội nhà (khóa). |
| `home_team` | chuỗi | Tên đội nhà. |
| `away_club_id` | mã 3 chữ | Mã đội khách (khóa). |
| `away_team` | chuỗi | Tên đội khách. |
| `conclusion` | chuỗi | Câu kết luận hiển thị to nhất: "<đội> sẽ không thua" khi độ tự tin ≥ ngưỡng chọn trên dev (trên test đúng khoảng 84%), ngược lại "Trận cân bằng, khó đoán". |
| `conclusion_level` | cao / vừa / rỗng | Mức chắc chắn của kết luận "không thua" (ngưỡng chọn trên rolling dev): cao = độ tự tin ≥ 0,65, test đúng 89,6% (144 trận); vừa = 0,50–0,65, test đúng 81,5% (298 trận); rỗng = "Trận cân bằng, khó đoán". Hiển thị bằng huy hiệu "rất chắc" / "khá chắc". |
| `confidence` | xác suất 0–1 | max(p_home, p_away): xác suất thắng của đội được đánh giá cao hơn. |
| `p_home` | xác suất 0–1 | Xác suất đội nhà thắng, lấy từ ma trận tỉ số của mô hình Poisson (nguồn chọn bằng rolling-origin 8 mùa), nên luôn nhất quán với tỉ số. p_home + p_draw + p_away = 1 (sai số làm tròn ≤ 0,0002). |
| `p_draw` | xác suất 0–1 | Xác suất hòa. Hiếm khi vượt 0,33: hòa gần như không bao giờ là kết quả có xác suất cao nhất (xem EVALUATION.md mục 3.3). |
| `p_away` | xác suất 0–1 | Xác suất đội khách thắng. |
| `pred_result` | H / D / A | Nhãn kết quả: đội được đánh giá cao, hoặc D ("Hòa") khi xác suất thắng của đội đó chỉ hơn P(hòa) dưới 0,10 (trận cân bằng; ngưỡng chọn trên rolling dev để macro-F1 cao nhất mà accuracy giảm ≤ 1 điểm). Trên test nhãn "Hòa" đúng khoảng 30% (nền 26%): hiển thị "dễ hòa" chứ không phải "sẽ hòa", và luôn kèm ba xác suất. |
| `pred_home_goals` | số nguyên | Tỉ số dự đoán, đội nhà: tỉ số có xác suất cao nhất TRONG kết quả pred_result (luôn cùng chiều với xác suất). Đây là "tỉ số dự đoán" nên hiển thị. |
| `pred_away_goals` | số nguyên | Tỉ số dự đoán, đội khách (cùng cách tính với pred_home_goals). |
| `likeliest_score` | chuỗi "h-a" | Tỉ số đơn lẻ có xác suất cao nhất trên toàn ma trận tỉ số (thường là 1-1 hoặc 1-0). Có thể khác chiều pred_result: hiển thị như "tỉ số dễ xảy ra nhất", không thay cho tỉ số dự đoán. |
| `top_scores` | chuỗi | Ba tỉ số có xác suất cao nhất kèm xác suất, ví dụ "1-1 (11%); 2-0 (11%); 1-0 (10%)". Cho người xem thấy tỉ số chỉ là ước lượng (đoán trúng tỉ số chính xác khoảng 1/8 số trận). |
| `hist_fav_win_rate` | tỉ lệ 0–1 | ĐỘ TIN CẬY LỊCH SỬ: trong các trận mà hệ thống tự tin ở cùng mức (cùng khoảng confidence), đội được đánh giá cao đã THẮNG bao nhiêu phần trăm. Đo ngoài mẫu trên khoảng 3.900 trận (8 mùa rolling + tập test). Hiển thị: "Trong lịch sử, đội được đánh giá cao như vậy thắng x%". |
| `hist_fav_not_lose_rate` | tỉ lệ 0–1 | Như trên, tỉ lệ đội được đánh giá cao KHÔNG THUA. |
| `hist_n` | số trận | Số trận lịch sử của khoảng confidence đó (độ lớn mẫu của hai tỉ lệ trên). |
| `key_factors` | chuỗi | VÌ SAO: tối đa 3 NHÓM yếu tố đẩy dự đoán mạnh nhất (sức mạnh Elo, thứ hạng hiện tại, phong độ 5 trận gần nhất, hiệu suất cả mùa, thành tích đối đầu, lợi thế sân nhà của giai đoạn), ví dụ "sức mạnh Elo (chênh Elo +147): +78% bàn kỳ vọng cho Aston Villa". Tính CHÍNH XÁC từ hệ số hai mô hình Poisson: tổng đóng góp của nhóm vào log(λ nhà / λ khách), so với một trận trung bình. Gộp theo nhóm vì các cột phong độ chồng lấn nhau: dấu của một cột lẻ có thể ngược trực giác, tổng của nhóm thì không. Nhóm < 2% không hiển thị. |
| `exp_home_goals` | số thực ≥ 0 | Số bàn kỳ vọng của đội nhà (λ của mô hình Poisson). |
| `exp_away_goals` | số thực ≥ 0 | Số bàn kỳ vọng của đội khách. |
| `model_variant` | main / fallback | main = mô hình chính; fallback = mô hình dự phòng (Elo + phong độ 5 trận) khi thiếu một đầu vào của mô hình chính hoặc nguồn dữ liệu bị cũ. |
| `data_quality_flag` | chuỗi, nối bằng ";" | ok | fallback_model (đang dùng mô hình dự phòng) | model_outdated (mô hình dùng cột cổng không còn cho phép: TV7 cần huấn luyện lại) | low_confidence (một đội có < 5 trận trong cửa sổ phong độ). Khác ok thì hiện biểu tượng cảnh báo kèm flag_detail. |
| `flag_detail` | chuỗi, có thể rỗng | Giải thích cờ, ví dụ "thiếu ['h2h_home_points']" (hai đội chưa gặp nhau trong dữ liệu). |
| `home_elo` | điểm Elo | Elo hiện tại của đội nhà (trung bình giải ≈ 1500). |
| `away_elo` | điểm Elo | Elo hiện tại của đội khách. |
| `home_position` | 1–20 | Thứ hạng hiện tại của đội nhà. |
| `away_position` | 1–20 | Thứ hạng hiện tại của đội khách. |
| `home_form` | chuỗi W/D/L | 5 trận gần nhất của đội nhà, cũ -> mới. |
| `away_form` | chuỗi W/D/L | 5 trận gần nhất của đội khách, cũ -> mới. |
| `h2h_matches` | 0–5 | Số lần gặp nhau gần nhất được tính (tối đa 5). |
| `h2h_home_points` | 0–3, có thể rỗng | Điểm trung bình đội nhà (của cặp này) giành được trong các lần gặp đó; rỗng = chưa gặp. |
| `data_as_of` | ngày YYYY-MM-DD | Ngày của trận đã đá gần nhất trong dữ liệu. |
| `reference_date` | ngày YYYY-MM-DD | Ngày giả định của cặp đấu (ngày thi đấu kế tiếp). Không ảnh hưởng xác suất. |
| `scheduled_match_id` | chuỗi, có thể rỗng | match_id nếu cặp này có trong lịch sắp đá. |
| `features_sha256` | chuỗi | Mã băm của data/clean/features.csv mà lần dự đoán này dùng. Mọi file của cùng một lần chạy có cùng giá trị; khác nhau = các file đến từ hai lần chạy khác nhau. |
| `readiness_verdict` | chuỗi | Kết luận của cổng readiness lúc chạy: PASS / PASS_WITH_WARNINGS. Web có thể hiện một dấu nhỏ "dữ liệu có cảnh báo" khi là PASS_WITH_WARNINGS. |
| `generated_at` | thời điểm ISO, giờ Việt Nam | Lúc predict.py ghi file. Hiển thị "cập nhật lúc …". |

## `outputs/season_simulation.csv`: 6. Mô phỏng mùa giải

- **Một dòng là:** một đội của mùa đang đá: 20 dòng, sắp theo điểm kỳ vọng cuối mùa.
- **Khóa:** `club_id`.
- Mô phỏng 20.000 lần phần còn lại của mùa bằng mô hình số bàn 4a, có độ bất định sức mạnh đội (sigma, chọn bằng backtest 8 mùa). Kiểm chứng ngược trên 2024/25–2025/26: README mục 7.
- Hiển thị xác suất dạng phần trăm; dưới 1% ghi "< 1%", trên 99% ghi "> 99%" (không ghi 0% / 100% khi mùa chưa ngã ngũ).
- Khoảng điểm points_p10–points_p90: 8/10 lần mô phỏng rơi vào khoảng này.

| Cột | Kiểu / đơn vị | Ý nghĩa và cách hiển thị |
|---|---|---|
| `team` | chuỗi | Tên đội. |
| `club_id` | mã 3 chữ | Mã đội (khóa). |
| `played` | số trận | Số trận đã đá. |
| `points` | điểm | Điểm hiện tại. |
| `goal_diff` | bàn | Hiệu số hiện tại. |
| `remaining_matches` | số trận | Số trận còn lại. |
| `exp_points` | điểm | Điểm cuối mùa trung bình qua các lần mô phỏng. |
| `points_p10` | điểm | Phân vị 10 của điểm cuối mùa. |
| `points_p90` | điểm | Phân vị 90 của điểm cuối mùa. |
| `exp_rank` | 1–20 | Thứ hạng cuối mùa trung bình. |
| `most_likely_rank` | 1–20 | Thứ hạng cuối mùa có xác suất cao nhất. |
| `p_most_likely_rank` | xác suất 0–1 | Xác suất của thứ hạng đó. |
| `p_title` | xác suất 0–1 | Xác suất vô địch. |
| `p_top4` | xác suất 0–1 | Xác suất kết thúc trong top 4. |
| `p_relegation` | xác suất 0–1 | Xác suất xuống hạng (3 đội cuối). |
| `n_sims` | số nguyên | Số lần mô phỏng. |
| `sigma` | số thực | Độ bất định sức mạnh đội dùng trong mô phỏng. |
| `fixtures_fallback_model` | số trận | Số trận còn lại phải dùng mô hình dự phòng (hai đội chưa gặp nhau trong dữ liệu). |
| `data_as_of` | ngày | Ngày của trận đã đá gần nhất. |
| `features_sha256` | chuỗi | Mã băm của data/clean/features.csv mà lần dự đoán này dùng. Mọi file của cùng một lần chạy có cùng giá trị; khác nhau = các file đến từ hai lần chạy khác nhau. |
| `readiness_verdict` | chuỗi | Kết luận của cổng readiness lúc chạy: PASS / PASS_WITH_WARNINGS. Web có thể hiện một dấu nhỏ "dữ liệu có cảnh báo" khi là PASS_WITH_WARNINGS. |
| `generated_at` | thời điểm ISO, giờ Việt Nam | Lúc predict.py ghi file. Hiển thị "cập nhật lúc …". |

## `outputs/season_rank_probs.csv`: 6. Mô phỏng mùa giải (phân phối thứ hạng)

- **Một dòng là:** một đội × một thứ hạng cuối mùa: 20 × 20 = 400 dòng.
- **Khóa:** `club_id`, `rank`.
- Dùng chung lần mô phỏng với season_simulation.csv.

| Cột | Kiểu / đơn vị | Ý nghĩa và cách hiển thị |
|---|---|---|
| `team` | chuỗi | Tên đội. |
| `club_id` | mã 3 chữ | Mã đội. |
| `rank` | 1–20 | Thứ hạng cuối mùa. |
| `probability` | xác suất 0–1 | Xác suất kết thúc ở hạng đó. |
| `features_sha256` | chuỗi | Mã băm của data/clean/features.csv mà lần dự đoán này dùng. Mọi file của cùng một lần chạy có cùng giá trị; khác nhau = các file đến từ hai lần chạy khác nhau. |
| `readiness_verdict` | chuỗi | Kết luận của cổng readiness lúc chạy: PASS / PASS_WITH_WARNINGS. Web có thể hiện một dấu nhỏ "dữ liệu có cảnh báo" khi là PASS_WITH_WARNINGS. |
| `generated_at` | thời điểm ISO, giờ Việt Nam | Lúc predict.py ghi file. Hiển thị "cập nhật lúc …". |

## `outputs/strength_current.csv`: 1. Sức mạnh thật

- **Một dòng là:** một đội của mùa đang đá.
- **Khóa:** `team`.
- Hiển thị verdict; tô màu theo table_rank − true_strength_rank (≥ 3: chơi tốt hơn kết quả, ≤ −3: thành tích cao hơn cách chơi).

| Cột | Kiểu / đơn vị | Ý nghĩa và cách hiển thị |
|---|---|---|
| `season` | chuỗi | Mùa. |
| `team` | chuỗi | Đội (khóa). |
| `played` | số trận | Số trận đã đá. |
| `points` | điểm | Điểm hiện tại. |
| `goal_diff` | bàn | Hiệu số bàn thắng. |
| `table_rank` | 1–20 | Hạng trên bảng xếp hạng. |
| `pred_rest_ppg` | điểm/trận | Điểm/trận mô hình dự báo cho phần còn lại của mùa. |
| `true_strength_rank` | 1–20 | "Tầm thật": hạng theo pred_rest_ppg. |
| `projected_points` | điểm | Điểm dự kiến cuối mùa = points + pred_rest_ppg × số trận còn lại. |
| `projected_rank` | 1–20 | Hạng theo projected_points. |
| `verdict` | chuỗi | Kết luận bằng lời. |
| `model_variant` | main / fallback | fallback khi đội thiếu một đầu vào (ví dụ chưa có xG FotMob). |
| `missing_inputs` | chuỗi, có thể rỗng | Đầu vào bị thiếu. |
| `inputs` | chuỗi | Danh sách đầu vào của mô hình. |
| `elo` | điểm Elo | Elo hiện tại. |
| `fm_xgd_pg` | bàn/trận | Hiệu số xG (FotMob) mỗi trận. |
| `sot_diff_pg` | cú/trận | Hiệu số sút trúng đích mỗi trận. |
| `bc_diff_pg` | cơ hội/trận | Hiệu số cơ hội lớn mỗi trận. |
| `gd_pg` | bàn/trận | Hiệu số bàn thắng mỗi trận. |
| `ppg` | điểm/trận | Điểm mỗi trận từ đầu mùa. |
| `features_sha256` | chuỗi | Mã băm của data/clean/features.csv mà lần dự đoán này dùng. Mọi file của cùng một lần chạy có cùng giá trị; khác nhau = các file đến từ hai lần chạy khác nhau. |
| `readiness_verdict` | chuỗi | Kết luận của cổng readiness lúc chạy: PASS / PASS_WITH_WARNINGS. Web có thể hiện một dấu nhỏ "dữ liệu có cảnh báo" khi là PASS_WITH_WARNINGS. |
| `generated_at` | thời điểm ISO, giờ Việt Nam | Lúc predict.py ghi file. Hiển thị "cập nhật lúc …". |

## `outputs/style_profiles.csv`: 2. Hồ sơ phong cách

- **Một dòng là:** một đội (≥ 5 trận trong mùa).
- **Khóa:** `team`.
- Điểm z so với ĐỘI CÙNG SỨC MẠNH (đã loại phần do Elo giải thích), không so với cả giải.
- Chỉ vẽ các trục trong usable_axes (hiện chỉ trục 1 đủ ổn định); axis2 / axis3 không hiển thị.

| Cột | Kiểu / đơn vị | Ý nghĩa và cách hiển thị |
|---|---|---|
| `season` | chuỗi | Mùa. |
| `team` | chuỗi | Đội (khóa). |
| `n_matches` | số trận | Số trận dùng để tính hồ sơ. |
| `axis1` | điểm trục | Trục phong cách thứ nhất (PCA trên các điểm z). |
| `axis2` | điểm trục | Trục thứ hai: chưa đủ ổn định, không hiển thị. |
| `axis3` | điểm trục | Trục thứ ba: chưa đủ ổn định, không hiển thị. |
| `usable_axes` | chuỗi số | Các trục đủ ổn định để hiển thị, ví dụ "1". |
| `similar_1` | chuỗi "đội mùa" | Đội-mùa trong lịch sử có hồ sơ giống nhất. |
| `similar_2` | chuỗi "đội mùa" | Giống thứ hai. |
| `similar_distance` | khoảng cách ≥ 0 | Khoảng cách tới similar_1 (càng nhỏ càng giống). |
| `profile` | chuỗi | Mô tả bằng lời những chỉ số nổi bật (|z| ≥ 0,8). |
| `features_sha256` | chuỗi | Mã băm của data/clean/features.csv mà lần dự đoán này dùng. Mọi file của cùng một lần chạy có cùng giá trị; khác nhau = các file đến từ hai lần chạy khác nhau. |
| `readiness_verdict` | chuỗi | Kết luận của cổng readiness lúc chạy: PASS / PASS_WITH_WARNINGS. Web có thể hiện một dấu nhỏ "dữ liệu có cảnh báo" khi là PASS_WITH_WARNINGS. |
| `generated_at` | thời điểm ISO, giờ Việt Nam | Lúc predict.py ghi file. Hiển thị "cập nhật lúc …". |
| `z_<chỉ số>` | điểm z | Chỉ số so với đội cùng sức mạnh: 0 = như kỳ vọng, +1 = cao hơn 1 độ lệch chuẩn. |
| `rank_<chỉ số>` | 1–20 | Hạng của đội theo z_<chỉ số> (1 = cao nhất). |

## `outputs/schedule_difficulty.csv`: 3. Độ khó lịch thi đấu

- **Một dòng là:** một đội.
- **Khóa:** `team`.
- complete_window = False: lịch chưa đủ 5 trận, độ khó tính trên ít trận hơn (hiện verdict).

| Cột | Kiểu / đơn vị | Ý nghĩa và cách hiển thị |
|---|---|---|
| `team` | chuỗi | Đội (khóa). |
| `n_matches` | số trận | Số trận trong cửa sổ (tối đa 5). |
| `n_home` | số trận | Số trận sân nhà trong cửa sổ. |
| `difficulty` | điểm Elo | Elo trung bình của đối thủ, đã cộng / trừ lợi thế sân. Càng cao càng khó. |
| `own_elo` | điểm Elo | Elo hiện tại của đội. |
| `first_date` | ngày | Trận đầu của cửa sổ. |
| `last_date` | ngày | Trận cuối của cửa sổ. |
| `opponents` | chuỗi | Các đối thủ kèm (nhà) / (khách). |
| `hardest_opponent` | chuỗi | Đối thủ khó nhất trong cửa sổ. |
| `difficulty_rank` | 1–20 | 1 = lịch khó nhất. |
| `expected_points` | điểm | Điểm kỳ vọng trong cửa sổ (hồi quy theo Elo bản thân + độ khó). |
| `complete_window` | True / False | Đủ 5 trận hay chưa. |
| `verdict` | chuỗi | Kết luận bằng lời. |
| `features_sha256` | chuỗi | Mã băm của data/clean/features.csv mà lần dự đoán này dùng. Mọi file của cùng một lần chạy có cùng giá trị; khác nhau = các file đến từ hai lần chạy khác nhau. |
| `readiness_verdict` | chuỗi | Kết luận của cổng readiness lúc chạy: PASS / PASS_WITH_WARNINGS. Web có thể hiện một dấu nhỏ "dữ liệu có cảnh báo" khi là PASS_WITH_WARNINGS. |
| `generated_at` | thời điểm ISO, giờ Việt Nam | Lúc predict.py ghi file. Hiển thị "cập nhật lúc …". |

## `outputs/lineup_predictions.csv`: 4b. Đội hình dự kiến

- **Một dòng là:** một cầu thủ trong đội hình trận gần nhất của đội × trận kế tiếp của đội.
- **Khóa:** `match_id`, `club_id`, `element`.
- 11 người có rank_in_club ≤ 11 (không vắng mặt) = đội hình dự kiến. Đúng trung bình 8,8/11 trên test (9,0/11 khi có danh sách chấn thương).
- status = "vắng mặt (...)" luôn hiển thị riêng, kể cả khi rank_in_club nhỏ.

| Cột | Kiểu / đơn vị | Ý nghĩa và cách hiển thị |
|---|---|---|
| `match_id` | chuỗi | Trận kế tiếp của đội (nối với predictions.csv). |
| `date` | ngày | Ngày trận. |
| `club_id` | mã 3 chữ | Đội. |
| `team` | chuỗi | Tên đội. |
| `opp` | chuỗi | Đối thủ. |
| `element` | số nguyên | Mã cầu thủ FPL của mùa (đổi mỗi mùa). |
| `name` | chuỗi | Tên cầu thủ. |
| `position` | GK / DEF / MID / FWD | Vị trí. |
| `p_start` | xác suất 0–1 | Xác suất đá chính, đã tính chấn thương: Out = 0, Doubtful × hệ số (≈ 0,8). |
| `rank_in_club` | 1–n | Thứ tự trong đội theo p_start. |
| `status` | chuỗi | chắc chắn đá chính (p_start ≥ ngưỡng, đúng ~90%) | dự kiến đá chính (bỏ ngỏ) | dự bị / ít khả năng | vắng mặt (chấn thương / treo giò). |
| `availability` | chuỗi | ok | bỏ ngỏ (Doubtful) | chấn thương | treo giò. |
| `start_rate5` | 0–1 | Tỉ lệ đá chính 5 trận gần nhất. |
| `days_since_played` | ngày, tối đa 60 | Số ngày từ lần ra sân gần nhất. |
| `features_sha256` | chuỗi | Mã băm của data/clean/features.csv mà lần dự đoán này dùng. Mọi file của cùng một lần chạy có cùng giá trị; khác nhau = các file đến từ hai lần chạy khác nhau. |
| `readiness_verdict` | chuỗi | Kết luận của cổng readiness lúc chạy: PASS / PASS_WITH_WARNINGS. Web có thể hiện một dấu nhỏ "dữ liệu có cảnh báo" khi là PASS_WITH_WARNINGS. |
| `generated_at` | thời điểm ISO, giờ Việt Nam | Lúc predict.py ghi file. Hiển thị "cập nhật lúc …". |

## `outputs/lineup_history.csv`: 4b (lịch sử)

- **Một dòng là:** như lineup_predictions.csv × một lần chạy (ghi nối thêm).
- **Khóa:** `match_id`, `club_id`, `element`, `generated_at`.
- Lấy dòng generated_at mới nhất trước 00:00 (giờ Anh) của ngày trận (file này không có giờ bóng lăn); đội hình thật trong data/clean/player_matches.csv (starts).
- **Cột:** giống hệt `lineup_predictions.csv`.


## `outputs/tactics_recommendations.csv`: 4c. Chiến thuật

- **Một dòng là:** một đội × trận kế tiếp.
- **Khóa:** `club_id`.
- Là khuyến nghị (quy tắc chuyên môn có dữ liệu cùng chiều nhưng chưa đủ chắc, xem stance_basis), không phải dự đoán. Hiển thị explanation đầy đủ.

| Cột | Kiểu / đơn vị | Ý nghĩa và cách hiển thị |
|---|---|---|
| `club_id` | mã 3 chữ | Đội (khóa). |
| `team` | chuỗi | Tên đội. |
| `opponent` | chuỗi | Đối thủ trận tới. |
| `home` | True / False | Đá sân nhà? |
| `elo_gap` | điểm Elo | Elo đội − Elo đối thủ, đã tính lợi thế sân. > 0 = đội mạnh hơn. |
| `opponent_class` | chuỗi | mạnh hơn (elo_gap ≤ −75) | ngang tầm | yếu hơn (elo_gap ≥ 75). |
| `recommended_stance` | chuỗi | nên đá phòng ngự / cân bằng / tấn công. |
| `stance_basis` | chuỗi | Căn cứ của khuyến nghị (số liệu 13 mùa). |
| `usual_formation` | chuỗi | Sơ đồ quen dùng. |
| `recommended_formation` | chuỗi | Sơ đồ khuyến nghị. |
| `formation_changed` | True / False | Có khuyên đổi sơ đồ không. |
| `change_reason` | chuỗi | keep | absences (vắng người) | stance (theo đối thủ) | absences+stance. |
| `team_ovr_full_squad` | OVR 0–100 | OVR đội hình mạnh nhất khi đủ người. |
| `team_ovr_usual_now` | OVR 0–100 | OVR sơ đồ quen dùng với cầu thủ hiện có. |
| `team_ovr_recommended` | OVR 0–100 | OVR sơ đồ khuyến nghị. |
| `absent` | chuỗi | Cầu thủ vắng (lý do). |
| `replaced` | chuỗi | Người vắng có trong đội hình mạnh nhất. |
| `replacements` | chuỗi | Người thay. |
| `recommended_xi` | chuỗi | 11 người khuyến nghị (vị trí, OVR). |
| `ovr_by_formation` | chuỗi | OVR của từng sơ đồ, giảm dần. |
| `explanation` | chuỗi | Giải thích đầy đủ, các ý nối bằng " | ". |
| `match_id` | chuỗi | Trận tới. |
| `date` | ngày | Ngày trận. |
| `features_sha256` | chuỗi | Mã băm của data/clean/features.csv mà lần dự đoán này dùng. Mọi file của cùng một lần chạy có cùng giá trị; khác nhau = các file đến từ hai lần chạy khác nhau. |
| `readiness_verdict` | chuỗi | Kết luận của cổng readiness lúc chạy: PASS / PASS_WITH_WARNINGS. Web có thể hiện một dấu nhỏ "dữ liệu có cảnh báo" khi là PASS_WITH_WARNINGS. |
| `generated_at` | thời điểm ISO, giờ Việt Nam | Lúc predict.py ghi file. Hiển thị "cập nhật lúc …". |

## `outputs/track_record.csv`: 5. Bảng kiểm chứng

- **Một dòng là:** một chỉ số kiểm chứng.
- **Khóa:** `what`.
- CHỈ hiển thị value khi publish = True (đủ ≥ 30 trận đã có kết quả). Khi False: hiển thị note và dùng models/predictions_test.csv cho phần "độ chính xác trên dữ liệu kiểm thử".

| Cột | Kiểu / đơn vị | Ý nghĩa và cách hiển thị |
|---|---|---|
| `what` | chuỗi | Tên chỉ số. |
| `n` | số nguyên | Số trận / lượt tính được. |
| `value` | số | Giá trị (tỉ lệ 0–1, hoặc số cầu thủ / 11). |
| `publish` | True / False | Được công bố chưa. |
| `note` | chuỗi | Lý do chưa công bố. |
| `features_sha256` | chuỗi | Mã băm của data/clean/features.csv mà lần dự đoán này dùng. Mọi file của cùng một lần chạy có cùng giá trị; khác nhau = các file đến từ hai lần chạy khác nhau. |
| `readiness_verdict` | chuỗi | Kết luận của cổng readiness lúc chạy: PASS / PASS_WITH_WARNINGS. Web có thể hiện một dấu nhỏ "dữ liệu có cảnh báo" khi là PASS_WITH_WARNINGS. |
| `generated_at` | thời điểm ISO, giờ Việt Nam | Lúc predict.py ghi file. Hiển thị "cập nhật lúc …". |

## `models/predictions_test.csv`: 4a (tập test)

- **Một dòng là:** một trận đã đá của tập test (từ 2024/25), dự đoán bằng mô hình chưa thấy các trận này.
- **Khóa:** `match_id`.
- Là số liệu kiểm thử thật (không phải dự đoán sau khi đã biết kết quả).
- Bảng hiệu chỉnh tính sẵn: models/evaluation/calibration_4a.csv.

| Cột | Kiểu / đơn vị | Ý nghĩa và cách hiển thị |
|---|---|---|
| `match_id` | chuỗi | Mã trận. |
| `season` | chuỗi | Mùa. |
| `date` | ngày | Ngày. |
| `home_team` | chuỗi | Đội nhà. |
| `away_team` | chuỗi | Đội khách. |
| `p_home` | xác suất 0–1 | Xác suất đội nhà thắng, lấy từ ma trận tỉ số của mô hình Poisson (nguồn chọn bằng rolling-origin 8 mùa), nên luôn nhất quán với tỉ số. p_home + p_draw + p_away = 1 (sai số làm tròn ≤ 0,0002). |
| `p_draw` | xác suất 0–1 | Xác suất hòa. Hiếm khi vượt 0,33: hòa gần như không bao giờ là kết quả có xác suất cao nhất (xem EVALUATION.md mục 3.3). |
| `p_away` | xác suất 0–1 | Xác suất đội khách thắng. |
| `pred_result` | H / D / A | Nhãn kết quả: đội được đánh giá cao, hoặc D ("Hòa") khi xác suất thắng của đội đó chỉ hơn P(hòa) dưới 0,10 (trận cân bằng; ngưỡng chọn trên rolling dev để macro-F1 cao nhất mà accuracy giảm ≤ 1 điểm). Trên test nhãn "Hòa" đúng khoảng 30% (nền 26%): hiển thị "dễ hòa" chứ không phải "sẽ hòa", và luôn kèm ba xác suất. |
| `pred_home_goals` | số nguyên | Tỉ số dự đoán, đội nhà: tỉ số có xác suất cao nhất TRONG kết quả pred_result (luôn cùng chiều với xác suất). Đây là "tỉ số dự đoán" nên hiển thị. |
| `pred_away_goals` | số nguyên | Tỉ số dự đoán, đội khách (cùng cách tính với pred_home_goals). |
| `likeliest_score` | chuỗi "h-a" | Tỉ số đơn lẻ có xác suất cao nhất trên toàn ma trận tỉ số (thường là 1-1 hoặc 1-0). Có thể khác chiều pred_result: hiển thị như "tỉ số dễ xảy ra nhất", không thay cho tỉ số dự đoán. |
| `exp_home_goals` | số thực ≥ 0 | Số bàn kỳ vọng của đội nhà (λ của mô hình Poisson). |
| `exp_away_goals` | số thực ≥ 0 | Số bàn kỳ vọng của đội khách. |
| `conclusion` | chuỗi | Câu kết luận hiển thị to nhất: "<đội> sẽ không thua" khi độ tự tin ≥ ngưỡng chọn trên dev (trên test đúng khoảng 84%), ngược lại "Trận cân bằng, khó đoán". |
| `conclusion_level` | cao / vừa / rỗng | Mức chắc chắn của kết luận "không thua" (ngưỡng chọn trên rolling dev): cao = độ tự tin ≥ 0,65, test đúng 89,6% (144 trận); vừa = 0,50–0,65, test đúng 81,5% (298 trận); rỗng = "Trận cân bằng, khó đoán". Hiển thị bằng huy hiệu "rất chắc" / "khá chắc". |
| `confidence` | xác suất 0–1 | max(p_home, p_away): xác suất thắng của đội được đánh giá cao hơn. |
| `true_result` | H / D / A | Kết quả thật. |
| `true_score` | chuỗi "h-a" | Tỉ số thật. |
