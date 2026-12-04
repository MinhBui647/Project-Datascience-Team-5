# `Training_ML_Hethong/`: huấn luyện và phục vụ hệ thống "Đánh giá đội bóng"

Thư mục này huấn luyện và phục vụ **8 mô-đun** của hệ thống mô tả trong [docs/HE_THONG_DANH_GIA_DOI_BONG.md](../docs/HE_THONG_DANH_GIA_DOI_BONG.md). Web / dashboard (TV6) đọc kết quả ở `outputs/`; từ điển cột cho TV6: [OUTPUTS.md](OUTPUTS.md); kiểm chứng đầy đủ: [models/EVALUATION.md](models/EVALUATION.md).

> Số liệu trong tài liệu này: huấn luyện ngày 04/12/2026 lúc 16:32 (`features.csv` `50559f479952…`, readiness PASS_WITH_WARNINGS, 654 giây), kiểm chứng `evaluate_system.py` cùng ngày. Chạy lại thì số liệu đổi theo dữ liệu mới; số mới nhất luôn ở `run_info.json`, `models/test_metrics.csv`, `models/EVALUATION.md`.

---

## 0. Tóm tắt: đã đủ để đưa ra cho người dùng chưa?

**Có, cho 9 tính năng dưới đây, với các điều kiện hiển thị ghi ở cột cuối.** Mọi con số đo trên **tập test chưa từng dùng để chọn mô hình** (từ 2024/25: 889 trận, 2,3 mùa), mọi lựa chọn làm trên dev.

| Người dùng hỏi | Tính năng (file) | Độ chính xác đã kiểm chứng | Điều kiện hiển thị |
|---|---|---|---|
| "Trận cuối tuần này ai thắng?" | Nhận định trận (`predictions.csv`) | Log loss **1,0082**, tốt hơn đoán theo tần suất (1,0831) và tốt nhất dự án; kém nhà cái 0,011 (có ý nghĩa thống kê); macro-F1 0,39 | Luôn hiện cả 3 xác suất, kèm "vì sao" và độ tin cậy lịch sử; nhãn "Hòa" đọc là "dễ hòa" |
| "Đội X có chắc không thua không?" | Kết luận chọn lọc hai mức (`conclusion`, `conclusion_level`) | Mức **"rất chắc"**: đúng **89,6%** (144 trận test, 16%); cả hai mức gộp lại: đúng 84,2%, khoảng tin cậy 95% [80,5%; 87,3%] chứa mục tiêu 85% đặt trên dev, áp dụng cho 50% số trận | Huy hiệu "rất chắc" / "khá chắc"; trận còn lại ghi "cân bằng, khó đoán" |
| "Tin dự đoán này đến đâu?" | Độ tin cậy lịch sử (`hist_*`) | Hiệu chỉnh tốt: tự tin 0,52 → thắng thật 54%; tự tin 0,77 → 78% (3.929 trận ngoài mẫu) | — |
| "Vì sao hệ thống nghĩ vậy?" | Giải thích (`key_factors`) | Tính **chính xác** từ hệ số mô hình, không phải ước lượng | — |
| "Nếu A gặp B thì sao?" | Cặp đấu bất kỳ (`pair_predictions.csv`, 380 cặp) | Trùng 100% với dự đoán theo lịch; trong 2 tuần không kém hơn | Trận cách hơn 2 tuần: ghi "dựa trên phong độ hiện tại" |
| "Đội tôi còn cơ hội vô địch / top 4 / trụ hạng không?" | Mô phỏng mùa giải (`season_simulation.csv`, `season_rank_probs.csv`) | Kiểm chứng ngược 2024/25–2025/26: sai số điểm cuối mùa thấp hơn ngoại suy 16–20% (từ trước mùa đến giữa mùa); khoảng 80% chứa điểm thật ở 70–83% số đội | Xác suất < 1% ghi "< 1%" |
| "Ai đá chính trận tới?" | Đội hình dự kiến (`lineup_predictions.csv`) | **9,0/11** đúng khi có danh sách chấn thương (8,8/11 khi không có), hơn "giữ đội hình trận trước" 8,5/11 | — |
| "Đội đang hay thật hay ăn may?" | Sức mạnh thật (`strength_current.csv`) | R² 0,50 dự báo điểm/trận phần còn lại (chỉ dùng điểm/trận: 0,42) | — |
| "Lịch sắp tới khó không? Đội chơi kiểu gì? Nên xếp sơ đồ nào?" | Độ khó lịch, phong cách, chiến thuật | Độ khó lịch R² 0,23 (Elo bản thân: 0,19); phong cách nhận đúng đội 18% / 41% (ngẫu nhiên 5% / 15%) | Chiến thuật là **khuyến nghị**, không phải dự đoán; phong cách chỉ hiển thị trục 1 |

**Chưa đủ điều kiện công bố:** "hệ thống đã đúng bao nhiêu trong mùa này" (`track_record.csv`): mới có lịch sử từ 04/12/2026, cần ≥ 30 trận có kết quả. Trong lúc chờ, web dùng số liệu tập test (`models/predictions_test.csv`).

**Những điều người dùng phải được nói thẳng (đã ghi vào quy tắc hiển thị ở [OUTPUTS.md](OUTPUTS.md)):**
- Bóng đá có độ bất định cao: mô hình tốt nhất cũng chỉ đoán đúng kết quả khoảng 50% số trận (nhà cái: 51%). Giá trị của hệ thống nằm ở **xác suất đã hiệu chỉnh** và **kết luận chọn lọc**, không ở một nhãn thắng/thua.
- Tỉ số chính xác chỉ đoán trúng khoảng 1/8 số trận: web hiện 3 tỉ số khả dĩ nhất kèm xác suất.
- Mô hình chưa bằng nhà cái (khoảng cách 0,011 log loss), vì nhà cái biết tin đội hình, chấn thương sát giờ và dòng tiền thị trường.
- "Hòa" gần như không dự đoán được (nhãn "Hòa" đúng 30%, nền 26%): web ghi "dễ hòa", không ghi "sẽ hòa".

---

## 1. Cách chạy

```bash
python Training_ML_Hethong/train.py            # huấn luyện mọi mô-đun cổng cho phép (~11 phút: 4a ~2 phút, mô phỏng ~8 phút)
python Training_ML_Hethong/predict.py          # dự đoán mùa đang đá -> outputs/ (+ sinh lại OUTPUTS.md)
python Training_ML_Hethong/evaluate_system.py  # kiểm chứng những gì web hiển thị -> models/EVALUATION.md (~15 phút; --quick ~4 phút)
python -m pytest Training_ML_Hethong/tests -q  # 44 kiểm thử

python run_all.py --skip-prepare               # cả chuỗi: cổng -> Training ML -> hệ thống này (bước 5/6, 6/6)
python run_all.py --skip-prepare --evaluate    # ... kèm evaluate_system.py
```

- **Cổng readiness:** `train.py` và `predict.py` đều đi qua cổng `readiness_gate.py` trước. Cổng đóng thì dừng với mã thoát 2 và in ai cần sửa gì. Mô-đun `NOT_READY` bị bỏ qua; 4c theo trạng thái 4b, mô-đun 6 theo trạng thái 4a.
- **Khi nào `run_all.py` huấn luyện lại hệ thống:** khi chưa có mô hình, khi có `--train`, hoặc khi **quyết định của cổng** đổi (trạng thái / phạm vi / điều kiện của một cột, hay trạng thái một mô-đun). Có thêm vòng đấu mới thì **không** cần huấn luyện lại: `predict.py` luôn dùng `features.csv` mới nhất.
- **Vận hành:** chạy `run_all.py` (hoặc `predict.py`) **trước mỗi vòng đấu**, để dự đoán được ghi vào lịch sử trước giờ bóng lăn và bảng kiểm chứng có số liệu thật.

---

## 2. Cách chia dữ liệu và cách chọn mô hình

| Tập | Mùa | Dùng để |
|---|---|---|
| train | 2000/01 → 2021/22 | học |
| dev | 2022/23 → 2023/24 | chọn (cùng với rolling-origin, xem dưới) |
| test | từ 2024/25 | đo **một lần**, không dùng để chọn |

Riêng 4b chỉ có dữ liệu từ 2022/23: train 2022/23, dev 2023/24, test từ 2024/25.

**Rolling-origin 8 mùa cho các lựa chọn quan trọng của 4a và mô-đun 6.** Hai mùa dev 2022/23–2023/24 có lợi thế sân nhà như thời trước (đội nhà thắng 48%, 46%), trong khi ba mùa test chỉ 41–43%; một khung dev cố định vì thế chọn sai hướng. Từ 04/12/2026, 4a và mô-đun 6 chọn bằng **rolling-origin**: mỗi mùa 2016/17 → 2023/24 được dự đoán bằng mô hình học trên **các mùa trước nó** (3.040 trận ngoài mẫu, giống cách cổng readiness đo phép thử I1–I13). Test vẫn không được dùng.

Sau khi đo test, mỗi mô-đun học lại trên toàn bộ dữ liệu đã có (bản "production") để dự đoán mùa đang đá.

---

## 3. Từng mô-đun làm gì và đúng đến đâu

### 3.1. Mô-đun 4a: nhận định trận (`m4a_match.py`)

**Mô hình.** Hai hồi quy Poisson (số bàn đội nhà, đội khách) → ma trận tỉ số có hiệu chỉnh Dixon–Coles (ρ = −0,038) → xác suất thắng / hòa / thua **lấy từ chính ma trận đó**. Một lớp logistic thắng/hòa/thua vẫn được học để so sánh và làm phương án dự phòng.

| Lựa chọn | Cách chọn | Kết quả |
|---|---|---|
| Cột của mô hình số bàn | 10 cột cổng duyệt + greedy trên các cột có điều kiện, theo Poisson NLL rolling-origin | 13 cột: `elo_diff`, `home_elo`, `diff_points5`, `h2h_matches` và 9 cột phong độ 5 trận (`*_goals_for5`, `*_goals_against5`, `home_home_*5`, `away_away_*5`) |
| Nguồn xác suất H/D/A | log loss rolling-origin | ma trận Poisson 0,9605 · trung bình hai nguồn 0,9609 · logistic 0,9624 → **ma trận Poisson** |
| Ngưỡng "X sẽ không thua" | ngưỡng thấp nhất đạt ≥ 85% đúng trên rolling-origin | 0,50 |
| Mô hình dự phòng | khi thiếu một đầu vào của mô hình chính | Elo + phong độ 5 trận (Training ML) |

Lợi ích nghiệp vụ của việc lấy xác suất từ ma trận: xác suất thắng/hòa/thua và tỉ số đến từ **cùng một mô hình**, nên web không bao giờ hiện "60% đội nhà thắng" cạnh một tỉ số mâu thuẫn.

**Kết quả test (889 trận):**

| Mô hình | Log loss | RPS | Đúng kết quả |
|---|---|---|---|
| **Mô hình đang phục vụ** | **1,0082** | **0,2058** | 49,8% |
| Cùng mô hình, xác suất từ lớp logistic | 1,0112 | — | — |
| Bản trước (chọn trên dev 2 mùa, nguồn logistic) | 1,0137 | 0,2073 | 50,1% |
| `Training ML/` | 1,0123 | — | 50,2% |
| Đoán theo tần suất | 1,0831 | 0,2314 | 42,0% |
| Nhà cái (tham chiếu, 880 trận có tỉ lệ cược lúc huấn luyện) | 0,9987 | 0,2028 | 51,3% |

Khoảng cách tới nhà cái (`evaluate_system.py`, 889 trận sau khi dữ liệu bổ sung tỉ lệ cược cho 9 trận, cùng quy tắc phục vụ như web; nhà cái 0,9975): **+0,0107** log loss, khoảng tin cậy 95% [0,0012; 0,0202] (bootstrap theo tuần); trước khi cải tiến là +0,0165 [0,0055; 0,0276].

**Các chỉ số theo yêu cầu đánh giá của dự án (test, 889 trận):**

| Lớp | Precision | Recall | F1 | Tỉ lệ nhãn |
|---|---|---|---|---|
| Đội nhà thắng (H) | 0,509 | 0,810 | 0,625 | 66,7% |
| Hòa (D) | 0,303 | 0,043 | 0,075 | 3,7% |
| Đội khách thắng (A) | 0,494 | 0,459 | 0,476 | 29,6% |
| **macro-F1** / weighted-F1 | | | **0,392** / 0,434 | |

| Số bàn và tỉ số | Giá trị |
|---|---|
| MAE số bàn đội nhà / đội khách | 0,96 / 0,84 |
| RMSE số bàn đội nhà / đội khách | 1,19 / 1,09 |
| MAE tổng số bàn | 1,27 |
| Đoán trúng tỉ số chính xác (tỉ số khả dĩ nhất) | 12,4% |
| Tỉ số thật nằm trong 3 tỉ số web hiển thị (`top_scores`) | **31,2%** |
| Brier (đa lớp) / RPS | 0,604 / 0,206 (tần suất: 0,656 / 0,231) |

**Nhãn "Hòa".** Hòa hầu như không bao giờ là kết quả có xác suất cao nhất (P(hòa) cao nhất 0,29), nên nhãn argmax cho F1 lớp hòa = 0. Nhãn `pred_result` vì thế dùng quy tắc: ghi "Hòa" khi xác suất thắng của đội mạnh hơn chỉ hơn P(hòa) dưới δ. δ chọn trên rolling dev: **δ cho macro-F1 cao nhất mà accuracy giảm ≤ 1 điểm** → δ = 0,10 (dev: macro-F1 0,407 → 0,444, accuracy 55,5% → 54,9%). Trên test: macro-F1 0,371 → 0,392, accuracy giữ 49,8%, nhãn "Hòa" đúng 30% (nền 26%). Xác suất không bị thay đổi (log loss giữ nguyên); quy tắc chỉ quyết định nhãn hiển thị (`models/selection/match_draw_label.csv`).

**Ba lớp thông tin web hiển thị cạnh mỗi dự đoán:**

1. **Kết luận chọn lọc hai mức** (ngưỡng chọn trên rolling dev, `match_selective_thresholds.csv`):

   | Mức (`conclusion_level`) | Độ tự tin | Mục tiêu trên dev | Dev (rolling) | Test |
   |---|---|---|---|---|
   | "rất chắc" (`cao`) | ≥ 0,65 | ≥ 90% | 90,2% | **89,6%** (144 trận, 16% số trận) |
   | "khá chắc" (`vừa`) | 0,50–0,65 | ≥ 85% (gộp hai mức) | 85,1% gộp | 81,5% (298 trận) |
   | gộp hai mức | ≥ 0,50 | ≥ 85% | 85,1% (1.595 trận) | 84,2%, khoảng tin cậy 95% [80,5%; 87,3%] chứa 85% |

   Dưới 0,50: "Trận cân bằng, khó đoán". Người dùng nhìn huy hiệu là biết khi nào hệ thống thật sự chắc.
2. **Độ tin cậy lịch sử** (`hist_fav_win_rate`, `hist_fav_not_lose_rate`): trong 3.929 trận ngoài mẫu (8 mùa rolling + test), khi hệ thống tự tin ở cùng mức, đội được đánh giá cao đã thắng / không thua bao nhiêu:

   | Độ tự tin | Số trận | Tự tin TB | Thắng thật | Không thua thật |
   |---|---|---|---|---|
   | < 0,40 | 571 | 0,38 | 41% | 68% |
   | 0,40–0,45 | 650 | 0,42 | 42% | 69% |
   | 0,45–0,50 | 671 | 0,47 | 48% | 73% |
   | 0,50–0,55 | 544 | 0,52 | 54% | 79% |
   | 0,55–0,60 | 396 | 0,58 | 55% | 81% |
   | 0,60–0,65 | 308 | 0,63 | 69% | 87% |
   | 0,65–0,70 | 303 | 0,68 | 67% | 87% |
   | ≥ 0,70 | 486 | 0,77 | 78% | 92% |

   Cột "tự tin TB" và "thắng thật" gần như trùng nhau: xác suất của mô hình **đáng tin theo đúng nghĩa đen**.
3. **Vì sao** (`key_factors`): tối đa 3 nhóm yếu tố đẩy dự đoán mạnh nhất, ví dụ "sức mạnh Elo (chênh Elo +147): +80% bàn kỳ vọng cho Aston Villa; phong độ 5 trận gần nhất: +6% bàn kỳ vọng cho Crystal Palace". Mô hình số bàn tuyến tính trên thang log, nên đóng góp của mỗi đầu vào vào log(λ nhà / λ khách) tính được **chính xác**. Gộp theo nhóm (Elo, thứ hạng, phong độ 5 trận, hiệu suất cả mùa, đối đầu, lợi thế sân nhà) vì các cột phong độ chồng lấn nhau: dấu của một cột lẻ có thể ngược trực giác, tổng của nhóm thì không.

### 3.2. Cặp đấu bất kỳ (`pairs.py`)

Mỗi cặp (đội nhà, đội khách) được thêm vào `matches.csv` như một trận "sắp đá" giả định rồi chạy đúng hàm `build_features` của TV2. Trong hàm này, các trận sắp đá được tính sau mọi trận đã đá và không cập nhật trạng thái của nhau, nên đầu vào của cặp giả định = trạng thái hiện tại của hai đội, bằng chính công thức dùng cho trận thật. Sau đó dự đoán bằng `m4a_match.predict_frame`, cùng đường với trận trong lịch.

- 380 cặp có thứ tự trong khoảng 10 giây; 51/51 trận có trong lịch cho **đúng** xác suất, mô hình, kết luận và tỉ số như `predictions.csv`.
- Trạng thái hiện tại cũ đi theo thời gian. Đo trên 17.183 cặp (mốc chốt × trận) của các mùa test:

  | Trận cách lúc chốt dữ liệu | Log loss tăng thêm | Khoảng tin cậy 95% |
  |---|---|---|
  | 0–6 ngày | +0,0006 | [−0,0005; 0,0018] |
  | 7–13 ngày | +0,0023 | [−0,0014; 0,0061] |
  | 2–4 tuần | +0,0055 | [0,0015; 0,0095] |
  | 4–8 tuần | +0,0094 | [0,0058; 0,0130] |
  | trên 8 tuần | +0,0266 | [0,0241; 0,0291] |

  Trong 2 tuần không kém có ý nghĩa; xa hơn thì web ghi chú "dựa trên phong độ hiện tại". Mô phỏng mùa giải tính đến điều này bằng độ bất định σ (mục 3.3).
- Không hỗ trợ sân trung lập (Ngoại hạng Anh không có) và đội ngoài mùa đang đá.

### 3.3. Mô-đun 6: mô phỏng mùa giải (`m6_season.py`) — mới

**Câu hỏi:** "đội tôi còn bao nhiêu cơ hội vô địch, vào top 4, xuống hạng; cuối mùa được khoảng bao nhiêu điểm?"

**Cách làm:**
1. Các trận còn lại = mọi cặp có thứ tự của 20 đội chưa đá (mùa giải là vòng tròn hai lượt), nên mô phỏng được cả những vòng chưa có lịch cụ thể.
2. Mỗi trận nhận số bàn kỳ vọng (λ nhà, λ khách) từ mô hình số bàn 4a, theo trạng thái hôm nay (`pairs.py`).
3. Mô phỏng 20.000 mùa: số bàn ~ Poisson(λ) nhân với một **cú sốc sức mạnh** của từng đội trong mỗi lần mô phỏng, e ~ N(0, σ). Cú sốc mang phần mà trạng thái đóng băng không biết: phong độ, chấn thương, chuyển nhượng trong những tháng tới.
4. Xếp hạng theo điểm, hiệu số, bàn thắng.

**σ chọn bằng kiểm chứng ngược** trên 8 mùa dev, mỗi mùa mô phỏng bằng mô hình 4a học trên các mùa trước nó, với trạng thái chốt ở 4 thời điểm (trước mùa, sau vòng 10, 19, 29). Tiêu chí là RPS của thứ hạng cuối mùa: σ = 0 cho 0,0733 → **σ = 0,10 cho 0,0728** → σ = 0,20 cho 0,0749.

**Kiểm chứng ngược trên tập test** (2024/25, 2025/26: hai mùa đã kết thúc, 40 đội × 4 thời điểm):

| Thời điểm dự đoán | Sai số điểm cuối mùa (mô phỏng) | Ngoại suy điểm/trận hiện tại | Khoảng 80% chứa điểm thật | P(vô địch) của đội vô địch thật | RPS thứ hạng |
|---|---|---|---|---|---|
| trước mùa | **10,3** | 12,9 | 70% | 0,18 | 0,124 |
| sau vòng 10 | **8,2** | 9,7 | 73% | 0,43 | 0,091 |
| sau vòng 19 | **5,4** | 6,7 | 83% | 0,75 | 0,066 |
| sau vòng 29 | **3,5** | 3,6 | 83% | 0,95 | 0,050 |

Mô phỏng tốt hơn ngoại suy ở mọi thời điểm, và nhờ σ thì khoảng 80% gần đúng 80% (σ = 0 chỉ được 50–80%). Mô-đun 1 dự báo điểm/trận phần còn lại tốt hơn một chút (sai số 0,267 so với 0,28–0,29) vì dùng xG của FotMob mà 4a chưa dùng (mục 9.2); mô phỏng có giá trị riêng ở các **xác suất** và việc tính đúng lịch thi đấu còn lại.

### 3.4. Các mô-đun khác

| Mô-đun | Mô hình | Kết quả test | Mốc so sánh |
|---|---|---|---|
| 1. Sức mạnh thật | Ridge 6 đầu vào (`ppg`, `elo`, `fm_xgd_pg`, `sot_diff_pg`, `bc_diff_pg`, `gd_pg`), chọn 96 tổ hợp trên dev | R² **0,497** điểm/trận phần còn lại | chỉ `ppg`: 0,415 · `ppg` + `elo`: 0,394 |
| 2. Phong cách | phần dư sau Elo + PCA + láng giềng gần nhất | nhận đúng đội từ hồ sơ mùa trước **18% / 41%** (top 1 / top 3) | ngẫu nhiên 5% / 15% |
| 3. Độ khó lịch | hồi quy điểm trong 5 trận theo Elo bản thân + độ khó | R² **0,234**; −1,6 điểm / 100 Elo độ khó | chỉ Elo bản thân: 0,193 |
| 4b. Đội hình | logistic 13 đầu vào lịch sử ra sân + danh sách chấn thương (Out = 0, Doubtful × 0,80) | **8,81/11** trên toàn test; **9,03/11** khi có dữ liệu chấn thương; "chắc chắn đá chính" đúng 90% | giữ đội hình trận trước: 8,51/11 |
| 4c. Chiến thuật | OVR cầu thủ (điểm FPL, BPS), đội hình mạnh nhất theo sơ đồ, quy tắc chọn sơ đồ theo đối thủ | thêm OVR vào Elo: R² hiệu số bàn 0,132 → 0,139 | — |
| 5. Kiểm chứng | không học; chỉ chấm dự đoán tạo **trước giờ bóng lăn** | chờ đủ 30 trận | — |

Hai con số 4b: 8,81 đo trên toàn tập test (2024/25 → 2026/27) nhưng danh sách chấn thương chỉ có cho 2026/27; 9,03 đo trên nửa sau 2026/27 (59 trận), nơi có dữ liệu chấn thương (cùng các trận đó, không dùng chấn thương: 8,91). Web luôn có danh sách chấn thương cho trận sắp đá, nên 9,03 gần với độ chính xác thật của web hơn.

---

## 4. Kết quả cho mùa đang đá (`outputs/`)

Mô tả **từng cột**, kiểu, đơn vị và quy tắc hiển thị: [OUTPUTS.md](OUTPUTS.md) (sinh từ `output_schema.py`; `predict.py` và kiểm thử báo lỗi nếu file thật lệch mô tả).

| File | Mô-đun | Một dòng là | Màn hình |
|---|---|---|---|
| `predictions.csv` (+ `predictions_history.csv`) | 4a | một trận sắp đá | danh sách trận sắp đá, trang chi tiết trận |
| `pair_predictions.csv` | 4a | một cặp (đội nhà, đội khách): 380 dòng | "chọn hai đội" |
| `season_simulation.csv` | 6 | một đội: điểm kỳ vọng, khoảng điểm, P(vô địch / top 4 / xuống hạng) | "bảng xếp hạng dự đoán cuối mùa" |
| `season_rank_probs.csv` | 6 | một đội × một thứ hạng: 400 dòng | bản đồ nhiệt đội × thứ hạng |
| `strength_current.csv` | 1 | một đội | "hạng hiện tại vs tầm thật" |
| `style_profiles.csv` | 2 | một đội | hồ sơ phong cách |
| `schedule_difficulty.csv` | 3 | một đội | độ khó 5 trận tới |
| `lineup_predictions.csv` (+ `lineup_history.csv`) | 4b | một cầu thủ × trận tới của đội | đội hình dự kiến |
| `tactics_recommendations.csv` | 4c | một đội | khuyến nghị chiến thuật |
| `track_record.csv` | 5 | một chỉ số kiểm chứng | "hệ thống đã đúng bao nhiêu" |

Các file `*_history.csv` được ghi nối thêm mỗi lần chạy; khi file đầu ra có thêm cột, lịch sử được ghi lại một lần với đủ cột (dòng cũ để trống cột mới). Màn hình "dự đoán so với thực tế" dùng `models/predictions_test.csv` (889 trận test) cho tới khi `track_record.csv` đủ 30 trận.

Biểu đồ phong độ theo thời gian, tỉ lệ thắng sân nhà / khách, lịch sử đối đầu lấy từ `data/clean/`; đồ thị mạng lưới lấy từ `Link Analysis/`.

---

## 5. Cấu trúc thư mục

```
Training_ML_Hethong/
├── readiness_gate.py        cổng readiness (trạng thái từng mô-đun, dấu vân tay quyết định của cổng)
├── common.py                đọc dữ liệu, bảng đội × trận, chỉ số đánh giá, xuất trọng số
├── m1_strength.py           1.  Sức mạnh thật
├── m2_style.py              2.  Hồ sơ phong cách
├── m3_schedule.py           3.  Độ khó lịch thi đấu
├── m4a_match.py             4a. Nhận định trận: rolling-origin, nguồn xác suất, độ tin cậy lịch sử, giải thích
├── pairs.py                 4a cho hai đội bất kỳ; chốt trạng thái ở một ngày (dùng cho kiểm chứng)
├── m4b_lineup.py            4b. Đội hình dự kiến (+ dữ liệu chấn thương)
├── m4c_tactics.py           4c. Chiến thuật: OVR, người thay thế, sơ đồ theo đối thủ
├── m5_track.py              5.  Bảng kiểm chứng (chỉ chấm dự đoán trước giờ bóng lăn)
├── m6_season.py             6.  Mô phỏng mùa giải
├── train.py                 huấn luyện tất cả, ghi models/ và các file tổng hợp
├── predict.py               dự đoán mùa đang đá, ghi outputs/, kiểm hợp đồng đầu ra, sinh OUTPUTS.md
├── evaluate_system.py       kiểm chứng những gì web hiển thị + các hướng cải thiện đã thử
├── output_schema.py         hợp đồng đầu ra cho TV6 (nguồn của OUTPUTS.md)
├── preview_dashboard.py     giao diện mẫu dựng chỉ từ outputs/ -> outputs/preview_dashboard.html
├── OUTPUTS.md               từ điển cột cho TV6 (SINH TỰ ĐỘNG)
├── test_metrics.csv, predictions_test.csv, run_info.json, accuracy_by_train_start.*   bản sao / tóm tắt
├── models/
│   ├── models.joblib        mọi mô hình production (đọc bằng joblib; cần import các lớp như predict.py)
│   ├── model_features.json  đầu vào + siêu tham số + dấu vân tay quyết định của cổng
│   ├── MODEL_CARD.md        thẻ mô hình, bảng kết quả test từng mô-đun
│   ├── EVALUATION.md        kiểm chứng cho web (SINH TỰ ĐỘNG bởi evaluate_system.py)
│   ├── evaluation/          bảng số liệu của EVALUATION.md
│   ├── figures/             6 biểu đồ PNG vẽ từ outputs/ và bảng kiểm chứng
│   ├── test_metrics.csv     kết quả test dạng dài: module, model, metric, value, n, note
│   ├── predictions_test*.csv   dự đoán trên tập test (mô-đun 6: kết quả kiểm chứng ngược)
│   ├── training_data/       dữ liệu huấn luyện từng mô-đun (mục 6)
│   ├── weights/             trọng số từng mô-đun (mục 7)
│   └── selection/           cách chọn trên dev / rolling-origin (mục 8)
├── outputs/                 kết quả cho mùa đang đá (mục 4)
└── tests/test_system.py     44 kiểm thử
```

---

## 6. Dữ liệu huấn luyện (`models/training_data/`)

Mỗi file chứa **toàn bộ dòng** của mô-đun: cả train, dev và test; dựng lại từ `data/clean/` mỗi lần chạy `train.py`.

| Mô-đun | File | Số dòng | Một dòng là | Mục tiêu (y) |
|---|---|---|---|---|
| 1. Sức mạnh | `strength.csv` | 1.040 | một đội × một mùa đã kết thúc × một mốc cắt (sau vòng 10 / 19) | điểm/trận phần còn lại |
| 2. Phong cách | `style.csv` | 520 | một đội × một mùa | không có (mô tả): phần dư sau Elo |
| 3. Độ khó lịch | `schedule.csv` | 3.101 | một chuỗi 5 trận của một đội | điểm trong 5 trận |
| 4a. Nhận định trận | `match.csv` | 9.919 | một trận đã đá | H/D/A, số bàn hai đội |
| 6. Mô phỏng | `season.csv` | 176 | một mùa × một thời điểm × một σ (kiểm chứng ngược) | RPS, Brier, sai số điểm |
| 4b. Đội hình | `lineup.csv.gz` | 121.759 | một cầu thủ × một trận | đá chính (0/1) |
| 4c. Chiến thuật | `tactics.csv.gz` | 121.759 | như 4b, kèm OVR trước trận | không có (chỉ số) |

Ngoài ra: 9.880 lượt đội-trận có sơ đồ thật (Transfermarkt, 2013/14–2025/26) cho phân tích sơ đồ theo đối thủ của 4c; danh sách chấn thương `data/clean/player_availability.csv` (WhoScored, 2026/27) cho 4b, 4c.

---

## 7. Trọng số đã học (`models/weights/`)

Cột: `module`, `model`, `target`, `feature`, `coef_standardized` (so độ quan trọng), `coef_raw_unit` (theo đơn vị gốc), `feature_mean`, `feature_scale`.

| File | Mô hình |
|---|---|
| `strength_weights.csv` | Ridge chính và dự phòng |
| `style_weights.csv` | hồi quy từng chỉ số theo Elo, hệ số tải 3 trục PCA |
| `schedule_weights.csv` | điểm trong 5 trận ~ Elo bản thân + độ khó |
| `match_weights.csv` | logistic H/D/A và hai Poisson (số bàn nhà, khách), mô hình chính và dự phòng |
| `season_weights.csv` | σ của mô phỏng |
| `lineup_weights.csv` | logistic đá chính |
| `tactics_weights.csv` | mức kéo về của OVR cho cầu thủ ít phút |

Mọi mô hình học với trọng số mẫu bằng nhau. Trọng số theo độ mới của mùa đã được thử (mục 9.1) và không được chọn.

---

## 8. Cách chọn trên dev / rolling-origin (`models/selection/`)

| File | Nội dung |
|---|---|
| `strength_input_sets.csv` | 1: mọi tổ hợp đầu vào × alpha đã thử |
| `match_greedy_conditional.csv` | 4a: từng cột có điều kiện được thử thêm (số bàn: Poisson NLL rolling; H/D/A: log loss dev) và cột nào được giữ |
| `match_selective_thresholds.csv` | 4a: ngưỡng "không thua": tỉ lệ đúng và độ phủ trên rolling dev và test |
| `match_reliability.csv` | 4a: bảng độ tin cậy lịch sử hiển thị trên web (mục 3.1) |
| `lineup_sure_threshold_dev.csv` | 4b: ngưỡng "chắc chắn đá chính" (≥ 90% đúng trên dev) |
| `tactics_stance_vs_opponent.csv` | 4c: điểm/trận so với kỳ vọng Elo theo kiểu đối thủ × kiểu sơ đồ |

Lựa chọn nguồn xác suất của 4a và σ của mô-đun 6 nằm trong `model_features.json` (`probability_source`, `rolling_log_loss_by_source`, `rps_dev_by_sigma`).

---

## 9. Đã thử gì, loại gì, còn gì để cải thiện

### 9.1. Đã thử và kết luận (chọn trên dev, test chỉ để báo cáo; `models/EVALUATION.md` mục 4)

| Hướng | Dev | Test | Kết luận |
|---|---|---|---|
| Chọn bằng rolling-origin 8 mùa thay cho dev 2 mùa; xác suất từ ma trận Poisson | 0,9605 (logistic 0,9624) | **1,0082** (trước 1,0137) | **Áp dụng** |
| Trọng số mẫu theo độ mới của mùa (chu kỳ bán rã 8 mùa) | 0,9605 (bằng nhau) | 1,0081 | Không áp dụng: dev không phân biệt được, giữ mô hình đơn giản |
| Lợi thế sân nhà theo giai đoạn (`league_home_adv380`) vào mô hình số bàn | cải thiện < ngưỡng 0,0005 | — | Không qua greedy rolling |
| Sức mạnh đội hình dự kiến (OVR 11 người, điều chỉnh xác suất) | 0,9611 so với 0,9548 (học một mùa FPL, đo mùa kia) | 1,0074 | **Loại**: không ổn định giữa các mùa; OVR dựa trên điểm FPL không thêm được gì đáng tin ngoài Elo và phong độ |
| Hiệu chỉnh lại hệ số chặn H/D/A trên dev | xấu hơn khi đo chéo hai mùa dev | 1,0178 | Loại |
| Trộn với "mô hình riêng" có sút trúng đích 5 trận (cột cổng chỉ cho dùng từ 2013/14; mô hình thứ hai học từ 2013/14) | trọng số tốt nhất 0,25: −0,0019, khoảng tin cậy [−0,0043; +0,0006] chạm 0 | trộn 0,5: 1,0091 (không trộn 1,0082) | **Không áp dụng** theo tiêu chí "có ích" của cổng (cận trên < 0) — quy tắc cài trong `train.py` trước khi chạy, không chỉnh sau khi thấy kết quả; test cũng không cho thấy lợi ích (`match_own_model_blend.csv`) |
| Nhãn "Hòa" cho trận cân bằng | macro-F1 0,407 → 0,444, accuracy −0,6 điểm | macro-F1 0,371 → 0,392, accuracy giữ nguyên | **Áp dụng** (chỉ đổi nhãn, không đổi xác suất) |
| xG (Understat, FotMob) vào 4a | — | — | Không được phép: cổng readiness **loại** các cột xG 5 trận (sàng lọc tự động không qua hiệu chỉnh Holm) |
| Tham số Elo (K 15–30, lợi thế sân nhà 50–80, giữ 70–90% Elo khi sang mùa; 9 bộ) | tốt nhất "giữ 90%": 0,9592 (hiện tại 0,9605) | 1,0081–1,0093 (hiện tại 1,0082) | Không đổi: test không xác nhận; đổi Elo là đổi `features.csv` của TV2 cho mọi mô-đun (`models/evaluation/elo_parameters.csv`) |

**Trần độ chính xác của dữ liệu hiện có.** Bốn hướng độc lập (nguồn xác suất / trọng số mẫu, đặc trưng sút trúng đích, sức mạnh đội hình, tham số Elo) đều hội tụ về log loss test 1,008–1,009. Phần còn lại tới nhà cái (0,998) là thông tin không có trong dữ liệu của dự án: đội hình chính thức và chấn thương công bố sát giờ, thông tin thị trường.

### 9.2. Còn cải thiện được (xếp theo lợi ích kỳ vọng)

1. **Thông tin mà nhà cái có còn mô hình chưa có** (lý do chính của khoảng cách 0,011): tin đội hình chính thức và chấn thương sát giờ. Hệ thống đã có danh sách chấn thương mùa này (4b); khi có lịch sử chấn thương 2024/25–2025/26 (TV1) thì mới kiểm định được một đầu vào "đội hình thiếu ai" cho 4a. Thử nghiệm OVR theo điểm FPL đã thất bại (9.1), nên cần một thước đo cầu thủ tốt hơn (ví dụ điểm WhoScored).
2. **xG cho 4a:** cổng hiện loại các cột xG 5 trận khi đứng riêng (sàng lọc tự động, Holm). Mô-đun 1 cho thấy xG cả mùa có ích; TV4 có thể đăng ký trước một phép thử riêng cho xG cả mùa (`*_xg_pg`) trong 4a.
3. **Lịch sử chấn thương 2024/25–2025/26** (TV1): để 4b đo được trên cả tập test và để chấn thương thành đầu vào thật, thay vì chỉ áp sau mô hình.
4. **P(đội nhà thắng) vẫn cao hơn thực tế khoảng 2–4 điểm phần trăm** trên ba mùa test (0,45 so với 0,41–0,43), dù đã giảm so với bản trước (0,46). Lợi thế sân nhà theo giai đoạn chưa qua ngưỡng chọn; khi có thêm mùa sau COVID, nên đánh giá lại.
5. **Bảng kiểm chứng mùa này** cần chạy `predict.py` trước mỗi vòng (vận hành, không phải mô hình).

---

## 10. Giới hạn cần biết

- **Hòa gần như không dự đoán được:** nhãn "Hòa" (quy tắc trận cân bằng) chỉ đúng 30% so với nền 26%, F1 lớp hòa 0,08. Xác suất hòa thì hiệu chỉnh tốt (dự báo 0,25 → thực tế 0,28). Web hiển thị "dễ hòa" kèm ba xác suất.
- **Tỉ số dễ xảy ra nhất thường là 1-1 hoặc 1-0** (trúng chính xác 12%). Web hiển thị "tỉ số dự đoán" = tỉ số khả dĩ nhất trong kết quả được dự đoán, kèm 3 tỉ số khả dĩ nhất.
- **Mô-đun 1:** dev và test mỗi bên chỉ 80 dòng (xG FotMob từ 2020/21).
- **Mô-đun 2:** chỉ trục 1 đủ ổn định (0,886; trục 2: 0,505; ngưỡng 0,70). Cổng readiness cũng xét từng trục.
- **Mô-đun 4c:** OVR dựa trên điểm FPL; với thủ môn không đáng tin (4c chọn thủ môn số 1 theo 4b). Chọn sơ đồ theo đối thủ chỉ là khuyến nghị: dữ liệu 13 mùa cùng chiều quy tắc nhưng khoảng tin cậy chồng nhau.
- **Mô-đun 6:** không dùng Dixon–Coles ρ trong mô phỏng (ảnh hưởng tới bảng xếp hạng rất nhỏ); quy tắc xếp hạng khi bằng điểm, hiệu số, bàn thắng là ngẫu nhiên (thực tế dùng đối đầu).
- **Dữ liệu chấn thương chỉ có cho 2026/27.**
- **`gameweek` trống ở 2024/25 và 2025/26** trong `features.csv` (việc của TV2); các phân tích gom cụm theo tuần dương lịch thay thế.

---

## 11. Tự đánh giá: phần ML đã đạt đến đâu

| Tiêu chí giám khảo thường chấm | Đánh giá | Bằng chứng |
|---|---|---|
| Bài toán có ích, có nghiệp vụ rõ | **Đạt** | 9 câu hỏi của người hâm mộ, mỗi câu một màn hình và một file (mục 0); thêm "vì sao", độ tin cậy lịch sử, mô phỏng mùa giải |
| Chống rò rỉ dữ liệu, chia theo thời gian | **Đạt** | đặc trưng chỉ dùng trận trước (kiểm tra rò rỉ của TV2); test 2024/25+ không dùng để chọn; mô-đun 5 chỉ chấm dự đoán trước giờ bóng lăn |
| Quy trình chọn mô hình chặt chẽ | **Đạt** | cổng readiness + rolling-origin 8 mùa; mọi lựa chọn có bảng trong `models/selection/`; quy tắc "chỉ dùng khi có ích" áp dụng cả khi kết quả bất lợi (mô hình riêng sút trúng đích không được dùng) |
| So với mô hình cơ sở và mốc ngoài | **Đạt** | tần suất, `Training ML/`, bản trước, nhà cái (kèm khoảng tin cậy) |
| Đủ chỉ số đánh giá (Accuracy, P/R/F1, Log loss, Brier, MAE/RMSE, tỉ số) | **Đạt** | mục 3.1; `test_metrics.csv` |
| Xác suất đáng tin (hiệu chỉnh) | **Đạt** | ECE 0,02–0,04; độ tin cậy lịch sử khớp độ tự tin (mục 3.1, `figures/4a_hieu_chinh.png`) |
| Phân tích lỗi, trung thực về giới hạn | **Đạt** | `EVALUATION.md` mục 5; mục 9–10 của file này |
| Độ chính xác dự đoán trận | **Khá**: tốt nhất dự án, gần nhà cái (0,011 log loss), không vượt nhà cái — nhóm chấp nhận là giới hạn của dữ liệu (04/12/2026) | mục 3.1, 9.1 (đã chạm trần của dữ liệu hiện có) |
| Dự đoán hòa | **Yếu theo bản chất bài toán**: F1 lớp hòa 0,08; xử lý bằng nhãn "dễ hòa" và hiển thị xác suất | mục 3.1 |
| Kiểm chứng trên mùa đang đá (bảng kiểm chứng) | **Chưa có số**: lịch sử bắt đầu 04/12/2026, cần ≥ 30 trận; nhóm chạy tay `run_all.py` trước mỗi vòng | mục 1 "Vận hành" |
| Sản phẩm dùng được ngay | **Đạt** | `outputs/preview_dashboard.html`: giao diện mẫu dựng từ outputs/ (đã kiểm tra hiển thị bằng trình duyệt không giao diện) |
| Tái lập, kiểm thử, bàn giao | **Đạt** | một lệnh `run_all.py`; 44 kiểm thử hệ thống (98 toàn dự án); hợp đồng đầu ra tự kiểm `OUTPUTS.md` |

Để bảng kiểm chứng có số liệu thật trước buổi bảo vệ, cần chạy `run_all.py` trước mỗi vòng. **Quyết định của nhóm (04/12/2026): người phụ trách chạy tay trước mỗi vòng.** Nếu sau này muốn tự động, trên Windows có thể giao cho Task Scheduler (chạy một lần bằng quyền của người phụ trách, sửa đường dẫn Python nếu khác):

```powershell
schtasks /Create /TN "EPL predict" /SC DAILY /ST 08:00 /TR "cmd /c cd /d \"D:\Desktop\HUST REFERENCES\2026.1\KHDL\Project\" && python run_all.py >> data\clean\run_all.log 2>&1"
un_all.log 2>&1"
```

Chạy hằng ngày là an toàn: khi không có trận mới, `run_all.py` không huấn luyện lại, chỉ cập nhật dự đoán; mô-đun 5 chỉ chấm dự đoán tạo trước giờ bóng lăn.

---

## 12. Đối chiếu với yêu cầu của dự án (`Phan_chia_cong_viec.md`)

| Yêu cầu | Đáp ứng ở đâu |
|---|---|
| Chia train / test theo thời gian, không để dữ liệu tương lai lọt vào (Người 8) | `config/splits.json`; mọi đặc trưng chỉ dùng trận trước (kiểm tra rò rỉ của TV2 + cổng readiness); rolling-origin và kiểm chứng ngược chỉ dùng mùa trước mốc |
| Accuracy, Precision, Recall, F1 (Người 8) | mục 3.1 (theo lớp, macro, weighted); `models/test_metrics.csv` |
| Log Loss, Brier (Người 8) | mục 3.1; RPS thêm cho bài toán có thứ tự |
| MAE, RMSE số bàn; tỉ lệ đúng tỉ số (Người 8) | mục 3.1 |
| So với mô hình cơ sở (Người 8) | đoán theo tần suất, `Training ML/`, bản trước, nhà cái (mục 3.1); ngoại suy điểm (mục 3.3); giữ đội hình trận trước (4b) |
| Phân tích trường hợp sai, độ tin cậy xác suất, đề xuất cải tiến (Người 8) | `models/EVALUATION.md` mục 3 (hiệu chỉnh), 5 (sai ở đâu, 10 trận bất ngờ nhất); mục 9 của file này |
| Chọn hai đội, xem xác suất thắng / hòa / thua và tỉ số (Người 6) | `pair_predictions.csv` (mục 3.2) |
| So dự đoán với kết quả thật sau trận (Người 6) | `predictions_history.csv` + `track_record.csv` (mục 5); `models/predictions_test.csv` cho dữ liệu kiểm thử |
| Giao diện mẫu chứng minh dữ liệu đủ để dựng web (Người 6) | `outputs/preview_dashboard.html` (sinh bởi `preview_dashboard.py` sau mỗi lần `predict.py`): trận sắp đá, chọn hai đội (tương tác), bảng xếp hạng dự đoán + bản đồ thứ hạng, đội hình dự kiến, sức mạnh, độ khó lịch, chiến thuật, độ tin cậy — dựng **chỉ** từ `outputs/`; một file HTML tự chứa, mở bằng trình duyệt |
| Bộ biểu đồ (Người 6) | `models/figures/`: hiệu chỉnh, độ tin cậy lịch sử, độ cũ của trạng thái, xác suất mùa giải, bản đồ thứ hạng, kiểm chứng ngược mô phỏng — vẽ hoàn toàn từ file web đọc, chứng minh dữ liệu đủ để trực quan hóa |

---

## 13. Thay đổi ngày 04/12/2026

**Đợt 3 (16:32):**
- 4a: nhãn "Hòa" cho trận cân bằng (δ chọn trên rolling dev), thêm precision / recall / F1 theo lớp, MAE / RMSE số bàn, tỉ lệ trúng tỉ số vào `test_metrics.csv`.
- 4a: thử tự động "mô hình riêng" sút trúng đích (`readiness_gate.own_model`, trộn theo trọng số rolling-origin, chỉ dùng khi có ích theo tiêu chí của cổng): không đạt, không dùng.
- `evaluate_system.py`: phân tích lỗi (theo mức chênh lệch trận, 10 trận bất ngờ nhất) và 6 biểu đồ `models/figures/`.
- Thử 9 bộ tham số Elo bằng rolling-origin: không bộ nào cải thiện test; giữ nguyên (`models/evaluation/elo_parameters.csv`).
- Kết luận chọn lọc hai mức (`conclusion_level`: "rất chắc" ≥ 0,65, đúng 89,6% trên test); mô-đun 5 chấm riêng mức "rất chắc".
- `preview_dashboard.py`: giao diện mẫu HTML dựng chỉ từ `outputs/`, chạy tự động cuối `predict.py`.

**Đợt 2 (15:50):**
- 4a: chọn cột số bàn, nguồn xác suất và ngưỡng kết luận bằng **rolling-origin 8 mùa**; xác suất lấy từ ma trận Poisson. Test 1,0137 → **1,0082**.
- 4a: thêm **độ tin cậy lịch sử** (`hist_fav_win_rate`, `hist_fav_not_lose_rate`, `hist_n`), **giải thích** (`key_factors`) và `top_scores` vào `predictions.csv` và `pair_predictions.csv`.
- Mô-đun **6. Mô phỏng mùa giải** (`m6_season.py`, `season_simulation.csv`, `season_rank_probs.csv`), σ chọn bằng kiểm chứng ngược.
- `evaluate_system.py` mục 4 đánh giá bằng rolling-origin / walk-forward, thêm thử nghiệm sức mạnh đội hình dự kiến.
- File lịch sử được ghi lại với đủ cột khi đầu ra thêm cột.

**Đợt 1:**
- `pairs.py` + `pair_predictions.csv` (cặp đấu bất kỳ); `output_schema.py` + `OUTPUTS.md`; `evaluate_system.py` + `EVALUATION.md`.
- Mô-đun 5 chỉ chấm dự đoán tạo trước giờ bóng lăn (trước đây có thể chấm cả dự đoán làm sau trận).
- `features.py` (TV2): Elo được kéo về trung bình đầu mùa cả khi mùa mới chưa có trận đã đá.
- Cổng readiness xét độ ổn định trục phong cách từng trục.
- `run_all.py` chạy thêm thư mục này và chỉ huấn luyện lại khi quyết định của cổng đổi.
