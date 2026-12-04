# Kiểm chứng mô-đun 4a cho web (sinh tự động bởi `evaluate_system.py`, 2026-12-04T16:48+07:00)

Mô hình được đánh giá: mô hình tập test (học train + dev, cùng đầu vào / siêu tham số với bản đang phục vụ). Tập test: 889 trận từ 2024/25. Bảng số liệu: `models/evaluation/`.

## 1. Cặp đấu bất kỳ có khớp với trận trong lịch?

51 trận có trong lịch được dự đoán lại qua `pairs.py`: chênh xác suất lớn nhất 0.00e+00; cùng mô hình 100%; cùng kết luận 100%; cùng tỉ số 100%. **Khớp hoàn toàn**: bảng cặp đấu dùng đúng đầu vào và quy tắc của dự đoán theo lịch.

## 2. Dự đoán bằng trạng thái hôm nay cho trận diễn ra sau k ngày

Web dự đoán cặp bất kỳ bằng phong độ / Elo / thứ hạng **hiện tại**. Bảng dưới đo trên các mùa test: chốt dữ liệu ở một mốc, dự đoán mọi trận còn lại của mùa, so với dự đoán bằng dữ liệu đầy đủ đến ngay trước trận. `chênh` > 0 = kém hơn; khoảng tin cậy 95% bootstrap theo mốc (1 mốc / tuần).

| Trận cách mốc | Số dòng | Log loss (dữ liệu đầy đủ) | Log loss (trạng thái ở mốc) | Chênh | CI thấp | CI cao | Tỉ lệ đúng (mốc) |
|---|---|---|---|---|---|---|---|
| 0-6 ngày | 889 | 1,0082 | 1,0088 | 0,0006 | -0,0005 | 0,0018 | 0,4961 |
| 7-13 ngày | 859 | 1,0117 | 1,0140 | 0,0023 | -0,0013 | 0,0062 | 0,4924 |
| 2-4 tuần | 1628 | 1,0128 | 1,0182 | 0,0055 | 0,0016 | 0,0092 | 0,4853 |
| 4-8 tuần | 3006 | 1,0108 | 1,0201 | 0,0094 | 0,0058 | 0,0130 | 0,4837 |
| trên 8 tuần | 10801 | 1,0136 | 1,0402 | 0,0266 | 0,0239 | 0,0289 | 0,4647 |

Đọc: với trận trong 1 tuần, trạng thái hiện tại gần như không làm mất gì (chênh 0,0006); với trận cách trên 8 tuần, log loss tăng 0,0266 (mức này tương đương hoặc lớn hơn khoảng cách tới nhà cái 0,0107). Web phải ghi "dữ liệu đến ngày …" cạnh mọi dự đoán cặp đấu.

## 3. Xác suất trên web có đáng tin không?

### 3.1 Độ hiệu chỉnh (dự báo p% thì xảy ra bao nhiêu %)

| Lớp | Khoảng xác suất | Số trận | Xác suất TB | Thực tế |
|---|---|---|---|---|
| H | 0,0–0,1 | 3 | 0,098 | 0,000 |
| H | 0,1–0,2 | 53 | 0,158 | 0,170 |
| H | 0,2–0,3 | 111 | 0,252 | 0,162 |
| H | 0,3–0,4 | 187 | 0,353 | 0,364 |
| H | 0,4–0,5 | 199 | 0,449 | 0,412 |
| H | 0,5–0,6 | 167 | 0,546 | 0,497 |
| H | 0,6–0,7 | 97 | 0,652 | 0,619 |
| H | 0,7–0,8 | 56 | 0,740 | 0,679 |
| H | 0,8–1,0 | 16 | 0,836 | 0,938 |
| D | 0,0–0,1 | 1 | 0,099 | 0,000 |
| D | 0,1–0,2 | 123 | 0,171 | 0,163 |
| D | 0,2–0,3 | 765 | 0,254 | 0,278 |
| A | 0,0–0,1 | 51 | 0,073 | 0,039 |
| A | 0,1–0,2 | 185 | 0,154 | 0,173 |
| A | 0,2–0,3 | 242 | 0,254 | 0,273 |
| A | 0,3–0,4 | 195 | 0,348 | 0,385 |
| A | 0,4–0,5 | 110 | 0,444 | 0,391 |
| A | 0,5–0,6 | 70 | 0,541 | 0,529 |
| A | 0,6–0,7 | 27 | 0,649 | 0,741 |
| A | 0,7–0,8 | 9 | 0,723 | 0,889 |

ECE (sai số hiệu chỉnh kỳ vọng, càng nhỏ càng tốt): H 0,041, D 0,022, A 0,031

### 3.2 Theo mùa: xác suất trung bình so với tần suất thật

| Mùa | Số trận | P(H) TB | H thật | P(D) TB | D thật | P(A) TB | A thật |
|---|---|---|---|---|---|---|---|
| 2024/25 | 380 | 0,451 | 0,408 | 0,236 | 0,245 | 0,314 | 0,347 |
| 2025/26 | 380 | 0,451 | 0,426 | 0,246 | 0,274 | 0,303 | 0,300 |
| 2026/27 | 129 | 0,454 | 0,434 | 0,252 | 0,279 | 0,294 | 0,287 |

### 3.3 Trận hòa và tỉ số

- Hòa hiếm khi là kết quả có xác suất cao nhất (P(hòa) cao nhất chỉ 0,29; hòa thật chiếm 26,2%). Nhãn `pred_result` vì thế dùng quy tắc chọn trên rolling dev: ghi "Hòa" khi xác suất thắng của đội mạnh hơn chỉ hơn P(hòa) dưới một khoảng nhỏ (trận cân bằng). Trên test nhãn "Hòa" chiếm 3,7% số trận và đúng 30,3% (nền: 26,2%): hòa chỉ nhận ra được ở mức "dễ hòa hơn bình thường", nên web luôn hiển thị cả ba xác suất bên cạnh nhãn.
- Tỉ số có xác suất cao nhất (`likeliest_score`, từ ma trận Poisson) là một tỉ số hòa ở 71,8% số trận và khác chiều với `pred_result` ở 68,1% số trận. Vì vậy hệ thống có hai cột: `pred_home_goals`-`pred_away_goals` (tỉ số có xác suất cao nhất **trong** kết quả được dự đoán, luôn cùng chiều với xác suất H/D/A) và `likeliest_score` (tỉ số đơn lẻ có xác suất cao nhất). Đoán trúng tỉ số chính xác: 12,4%.
- Xác suất H/D/A từ lớp logistic và từ ma trận Poisson lệch nhau trung bình H 0,014, D 0,012, A 0,021 (log loss: logistic 1,0112, ma trận Poisson 1,0082). Nguồn xác suất web đang dùng (chọn bằng rolling-origin): **poisson**: xác suất H/D/A và tỉ số đến từ cùng một ma trận, nên luôn nhất quán.

### 3.4 So với mốc ngoài (chênh log loss mô hình − mốc, bootstrap theo tuần dương lịch)

| So với | Số trận | Log loss mô hình | Log loss mốc | Chênh | CI thấp | CI cao |
|---|---|---|---|---|---|---|
| nhà cái (tỉ lệ cược trung bình) | 889 | 1,0082 | 0,9975 | 0,0107 | 0,0012 | 0,0202 |
| tần suất H/D/A (M0) | 889 | 1,0082 | 1,0831 | -0,0749 | -0,0960 | -0,0545 |

## 4. Hướng cải thiện đã thử (chọn trên dev, test chỉ để báo cáo)

Dev = rolling-origin 2016/17 → mùa dev cuối (mỗi mùa dự đoán bằng mô hình học trên các mùa trước nó; với OVR: học trên một mùa FPL, đo trên mùa còn lại). Test = học lại trước mỗi mùa test (walk-forward), giống cách hệ thống được vận hành.

| Thử nghiệm | Cấu hình | Log loss dev | Log loss test | P(H) TB test | Dev chọn |
|---|---|---|---|---|---|
| nguồn xác suất × trọng số mẫu | logistic, trọng số bằng nhau | 0,9624 | 1,0110 | 0,4573 | không |
| nguồn xác suất × trọng số mẫu | poisson, trọng số bằng nhau (đang dùng) | 0,9605 | 1,0082 | 0,4498 | có |
| nguồn xác suất × trọng số mẫu | avg, trọng số bằng nhau | 0,9609 | 1,0090 | 0,4535 | không |
| nguồn xác suất × trọng số mẫu | logistic, chu kỳ bán rã 8 mùa | 0,9617 | 1,0094 | 0,4477 | không |
| nguồn xác suất × trọng số mẫu | poisson, chu kỳ bán rã 8 mùa | 0,9605 | 1,0081 | 0,4450 | không |
| nguồn xác suất × trọng số mẫu | avg, chu kỳ bán rã 8 mùa | 0,9607 | 1,0084 | 0,4463 | không |
| sức mạnh đội hình dự kiến (OVR 11 người) điều chỉnh xác suất | không (đang dùng) | 0,9548 | 1,0082 | 0,4498 | có |
| sức mạnh đội hình dự kiến (OVR 11 người) điều chỉnh xác suất | có (hệ số +0.062 / 1 độ lệch chuẩn) | 0,9611 | 1,0074 | 0,4497 | không |

Quy tắc: chỉ áp dụng cấu hình mà **dev** chọn; test chỉ để báo cáo.

## 5. Mô hình sai ở đâu

### 5.1 Theo mức chênh lệch của trận (nhóm theo độ tự tin của đội được đánh giá cao)

| Nhóm trận | Số trận | Log loss | Nhãn đúng | Đội mạnh thắng | Hòa | Đội yếu thắng |
|---|---|---|---|---|---|---|
| cân bằng (< 0,45) | 305 | 1,092 | 0,377 | 0,380 | 0,262 | 0,357 |
| nhỉnh hơn (0,45–0,55) | 279 | 1,031 | 0,502 | 0,502 | 0,294 | 0,204 |
| rõ hơn (0,55–0,65) | 161 | 1,003 | 0,540 | 0,540 | 0,261 | 0,199 |
| áp đảo (≥ 0,65) | 144 | 0,791 | 0,694 | 0,694 | 0,201 | 0,104 |

Đọc: phần lớn sai số đến từ các trận cân bằng, nơi chính kết quả thật gần như ngẫu nhiên; ở nhóm áp đảo, đội yếu chỉ thắng khoảng 1 trận trong 10.

### 5.2 Mười trận bất ngờ nhất (xác suất mô hình gán cho kết quả thật thấp nhất)

| Ngày | Đội nhà | Đội khách | Tỉ số | P(nhà) | P(hòa) | P(khách) | P(kết quả thật) |
|---|---|---|---|---|---|---|---|
| 2025-02-22 | Arsenal | West Ham | 0-1 | 0,807 | 0,133 | 0,061 | 0,061 |
| 2024-09-14 | Liverpool | Nottingham Forest | 0-1 | 0,763 | 0,156 | 0,081 | 0,081 |
| 2025-10-19 | Liverpool | Manchester United | 1-2 | 0,724 | 0,175 | 0,101 | 0,101 |
| 2026-04-11 | Arsenal | Bournemouth | 1-2 | 0,715 | 0,182 | 0,103 | 0,103 |
| 2025-04-02 | Bournemouth | Ipswich | 1-2 | 0,705 | 0,187 | 0,109 | 0,109 |
| 2025-11-22 | Liverpool | Nottingham Forest | 0-3 | 0,706 | 0,184 | 0,110 | 0,110 |
| 2025-08-23 | Manchester City | Tottenham | 0-2 | 0,700 | 0,187 | 0,112 | 0,112 |
| 2025-05-03 | Arsenal | Bournemouth | 1-2 | 0,696 | 0,188 | 0,116 | 0,116 |
| 2026-01-25 | Arsenal | Manchester United | 2-3 | 0,698 | 0,186 | 0,117 | 0,117 |
| 2025-02-22 | Bournemouth | Wolves | 0-1 | 0,678 | 0,197 | 0,125 | 0,125 |

Các trận này là "bất ngờ" theo đúng nghĩa: đội được đánh giá cao rõ rệt thua. Với xác suất được hiệu chỉnh, khoảng 1 trong 10 trận "áp đảo" vẫn kết thúc như vậy; đó không phải lỗi dữ liệu.

## 6. Biểu đồ (vẽ hoàn toàn từ file web đọc và bảng kiểm chứng)

- `models/figures/4a_hieu_chinh.png`
- `models/figures/4a_do_tin_cay.png`
- `models/figures/cap_dau_do_cu.png`
- `models/figures/mua_giai_xac_suat.png`
- `models/figures/mua_giai_thu_hang.png`
- `models/figures/mua_giai_kiem_chung.png`
