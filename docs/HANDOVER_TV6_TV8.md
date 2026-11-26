# Hướng Dẫn Bàn Giao Đầu Vào Cho Thành Viên 6 (Dashboard) & Thành Viên 8 (Evaluation)

**Người chuẩn bị:** Thành viên 9 — Đỗ Lê Hoàng (202416208)  
**Cập nhật:** Sau khi tích hợp hoàn chỉnh nhánh `origin/predict_model` của Thành viên 7 (Mỵ Duy Hải Anh).

> Để **không bao giờ bị Git conflict**, TV6 và TV8 cứ đẩy code lên nhánh riêng của mình và đặt toàn bộ mã nguồn vào đúng thư mục quy định (`dashboard/` cho TV6, `evaluation/` cho TV8), không chỉnh sửa file ở thư mục gốc.

---

## 1. Dành cho Thành viên 8 — Model Evaluation (Lưu Hoàng Phương)

* **Thư mục đặt code:** `evaluation/` (trên nhánh riêng của bạn).
* **Đầu vào chuẩn đã được `run_pipeline.py` xuất sẵn trong `clean/modeling_outputs/` (và `outputs/run_*/`):**
  * `predictions_test.csv` (840 trận Test mùa `2024/25 – 2026/27`): gồm `match_id, season, date, home_team, away_team, p_home, p_draw, p_away, pred_result, pred_home_goals, pred_away_goals, likeliest_score, exp_home_goals, exp_away_goals, true_result, true_score`.
  * `test_metrics.csv`: Log Loss, RPS, Brier Score, Accuracy của các mô hình `M0–M7` + mốc tham chiếu nhà cái trên tập Test.
  * `hypothesis_tests.csv` & `hypothesis_tests.png`: Kết quả kiểm định Rolling-Origin (`2015/16 – 2023/24`) cho 9 giả thuyết `H1–H9`.
  * `link_analysis/results/evaluation_summary.csv` & `evaluation.txt`: Kết quả kiểm định `H4` & `H10` (đặc trưng đồ thị `gr_*`) của TV5.
* **4 Hạng mục trọng tâm TV8 cần bổ sung để phủ đủ 100% đề bài (tránh làm trùng những gì TV7 đã tính):**
  1. **Precision, Recall, Macro-F1 từng lớp (`H`, `D`, `A`) & Confusion Matrix** trên `predictions_test.csv` (phân tích kỹ lý do lớp Hòa `D` có Recall thấp khi dùng `argmax`, và đề xuất cách dùng xác suất thay vì nhãn cứng).
  2. **RMSE** cho số bàn thắng đội nhà & đội khách (`exp_home_goals` vs `home_goals`, `exp_away_goals` vs `away_goals`) bổ sung bên cạnh MAE (0,969 / 0,850) và phân phối độ lệch bàn thắng.
  3. **Expected Calibration Error (ECE)** định lượng độ tin cậy xác suất cho từng lớp `H/D/A` đi kèm Reliability Diagram.
  4. **Error Analysis (Phân tích lỗi):** Liệt kê Top 10–15 trận dự đoán sai nặng nhất (Log Loss cao nhất — ví dụ các trận Big Upset hoặc đội mới lên hạng), phân tích theo mùa giải (`2024/25`, `2025/26`, `2026/27`) và tổng hợp kết luận chung cho toàn bộ `H1–H10`.

---

## 2. Dành cho Thành viên 6 — Data Visualization & Dashboard (Hồ Viết Mạnh)

* **Thư mục đặt code:** `dashboard/` (trên nhánh riêng của bạn — gợi ý dùng `streamlit` hoặc `plotly`/`dash`).
* **Đầu vào chuẩn đã sẵn sàng sau khi chạy `python run_pipeline.py`:**
  * `clean/matches.csv`: Lịch sử 9.870 trận đấu (vẽ phong độ theo thời gian, sân nhà/sân khách, lịch sử đối đầu).
  * `clean/master_features.csv`: 107 đặc trưng trước trận (Elo, xG, phong độ 5 trận, đặc trưng đồ thị `gr_*`).
  * `link_analysis/results/node_metrics_alltime.csv` & `edges_alltime.csv`: Dựng đồ thị mạng lưới đối đầu tương tác 46 CLB.
  * `clean/modeling_outputs/predictions_test.csv`: Hiển thị bảng **So sánh dự đoán vs Kết quả thực tế** trên 840 trận mùa `2024/25 – 2026/27`.
  * `clean/modeling_outputs/final_models.joblib`: File mô hình đã lưu sẵn để dựng tính năng **"Chọn 2 đội bất kỳ $\rightarrow$ Xem xác suất H/D/A & Tỷ số dự đoán"**.

### Đoạn mã mẫu nạp `final_models.joblib` cho Dashboard (TV6):
```python
import joblib
import pandas as pd
from modeling.poisson_dc import predict_lams, score_matrix
from modeling.models import proba_HDA

bundle = joblib.load("clean/modeling_outputs/final_models.joblib")
mh, ma = bundle["poisson_models"]
lr_model = bundle["final_model"]
rho = bundle["rho"]
poi_feats = bundle["poi_feats"]
lr_feats = bundle["final_spec"]["feats"]

# row_df: DataFrame 1 dòng chứa các cột đặc trưng trước trận của cặp đấu (home, away)
lam_h, lam_a = predict_lams((mh, ma), row_df, poi_feats)
row_df = row_df.copy()
row_df["lam_diff"] = lam_h - lam_a
probs_hda = proba_HDA(lr_model, row_df[lr_feats])[0]     # [P(H), P(D), P(A)]
mat = score_matrix(lam_h, lam_a, rho)[0]                 # Ma trận xác suất tỷ số 11x11
```
