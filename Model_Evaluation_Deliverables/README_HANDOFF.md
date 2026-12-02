# BÀN GIAO KẾT QUẢ ĐÁNH GIÁ MÔ HÌNH (MODEL EVALUATION HANDOFF)
**Dự án:** Khoa học Dữ liệu - Dự đoán kết quả (H/D/A) & Tỷ số giải Ngoại hạng Anh (EPL)  
**Người thực hiện:** Người 8 — Phụ trách Đánh giá mô hình độc lập (Model Evaluation)  
**Ngày bàn giao:** 15/11/2026  
**Thư mục làm việc:** `Model_Evaluation_Deliverables/`

---

## 1. Cấu trúc Thư mục Bàn giao (Directory Map)

Toàn bộ gói bàn giao được đóng gói theo kiến trúc tự chứa hoàn chỉnh (**100% Self-contained**), cho phép tái hiện kết quả ở bất kỳ môi trường nào bằng đường dẫn tương đối chuẩn hóa:

```
Model_Evaluation_Deliverables/
├── data/                                  # Thư mục dữ liệu tự chứa (Self-contained)
│   ├── predictions_test.csv               # Kết quả dự đoán 840 trận tập Test (2024/25 - 2026/27)
│   ├── test_metrics.csv                   # Bảng tổng hợp metrics M0-M7 và Kèo nhà cái
│   ├── hypothesis_tests.csv               # Kết quả kiểm định giả thuyết H1-H9
│   ├── odds_experiment_test.csv           # Kết hợp đặc trưng kèo nhà cái
│   ├── run_info.json                      # Siêu dữ liệu thực thi thí nghiệm
│   ├── accuracy_by_train_start.csv        # Bằng chứng thực nghiệm độ nhạy thời gian (H3)
│   └── accuracy_by_train_start_per_season.csv # Phân tích độ nhạy thời gian theo mùa
├── evaluate_models.py                     # Script Python hợp nhất chạy toàn bộ quy trình đánh giá
├── Model_Evaluation.ipynb                 # Jupyter Notebook trực quan (Google Colab / Jupyter Lab)
├── charts/                                # Thư mục biểu đồ xuất bản độ phân giải cao (300 DPI)
│   ├── confusion_matrix.png               # Ma trận nhầm lẫn 3x3 kèm số trận và tỷ lệ phần trăm
│   ├── score_distribution.png             # Phân phối Top 10 tỷ số thực tế vs dự đoán (Lỗi Degenerate 1-1)
│   ├── calibration_curves.png             # Đường cong chuẩn hóa xác suất (Reliability Diagram 3 lớp)
│   ├── sliced_performance.png             # Đánh giá theo phân khúc (Giai đoạn mùa giải & Nhóm đội)
│   ├── entropy_coverage_accuracy.png     # Đường cong Coverage vs Accuracy theo Entropy (Out-of-Sample)
│   └── temporal_drift.png                 # Xu hướng suy giảm hiệu năng trượt 50 trận (Concept Drift)
├── reports/                               # Thư mục số liệu bảng biểu (.csv) và báo cáo học thuật
│   ├── classification_metrics_detailed.csv # Báo cáo phân loại Precision/Recall/F1 3 lớp (Mô hình M3)
│   ├── score_goals_metrics.csv            # Phương sai thực tế, MAE, RMSE bàn thắng & Exact Score vs Baseline
│   ├── top_upsets_error_analysis.csv      # Phân tích định lượng Top 5 trận sai số nghiêm trọng nhất
│   ├── post_processing_improvements.csv   # Đánh giá Hậu xử lý Out-of-Sample & Phân tích Thăm dò
│   ├── draw_threshold_tuning.csv          # Bảng quét chi tiết tham số w_draw
│   ├── sliced_evaluation.csv              # Bảng số liệu chi tiết phân khúc bối cảnh
│   ├── uncertainty_analysis.csv           # Bảng số liệu chi tiết Selective Prediction Out-of-Sample & Bootstrap CI
│   ├── statistical_significance_tests.csv # Kiểm định ý nghĩa thống kê (Paired Bootstrap & Seasonal Drift)
│   └── Chapter5_Model_Evaluation.md       # Toàn văn học thuật Chương 5 của báo cáo
└── README_HANDOFF.md                      # Tài liệu tổng kết bàn giao này
```

---

## 2. Tóm tắt nhanh các Phát hiện then chốt (Executive Summary)

1. **Hiệu năng tổng thể trên tập Test (840 trận mùa 2024/25 – 2026/27):**
   * Mô hình đề xuất **M3 (LR 6 + $\lambda_{diff}$)** đạt **Log Loss = 1.0118**, **RPS = 0.2069**, **Accuracy = 49.64%**, vượt trội có ý nghĩa thống kê so với Baseline tần suất M0 (Log Loss = 1.0854, Acc = 41.43%).
   * *Kiểm định Paired Bootstrap ($B=2.000$):* Chênh lệch Log Loss $\Delta = -0.0737$ (95% CI: $[-0.0993, -0.0471]$, $p < 0.001$) khẳng định tính ưu việt của M3 so với M0 với độ tin cậy $> 99.9\%$.
   * Khoảng cách với mốc Kèo nhà cái (Log Loss = 0.9955) chỉ còn $\Delta \approx 0.0163$, tiệm cận giới hạn thông tin trước trận.
2. **Khắc phục Hiện tượng Bỏ quên cửa Hòa & Đánh giá Hậu xử lý Phân tầng theo Thời gian (Temporal Secondary Holdout):**
   * *Hiện tượng thoái hóa:* Quy tắc Argmax mặc định hoàn toàn không dự đoán cửa Hòa ($N_D = 0$), khiến **Recall(D) = 0.0%** và Macro-F1 bị kéo xuống mức **0.3681**.
   * *Đánh giá độc lập nghiêm ngặt (Out-of-Sample):* Học tham số trên mùa 2024/25 ($w_{draw}^* = 1.70, T^* = 1.1718$), sau đó đóng băng và đánh giá kiểm định duy nhất 1 lần trên tập Secondary Holdout Test 2025/26–2026/27 ($N = 460$ trận):
     - **Threshold Tuning ($w_{draw}^* = 1.70$):** Macro-F1 tăng vọt từ **0.3585 lên 0.4192 (+16.9%)**, Recall Hòa tăng từ 0.0% lên **36.22%** (bắt đúng 46/127 trận hòa ngoài mẫu), chấp nhận đánh đổi Accuracy giảm nhẹ từ 48.48% xuống 44.57%.
     - **Temperature Scaling ($T^* = 1.1718$):** Làm mềm xác suất cực đoan, giúp Log Loss trên tập Holdout giảm từ **1.0276 xuống 1.0245 ($\Delta = -0.0031$)**.
   * *Phân tích Thăm dò trần tiềm năng (In-Sample Ceiling):* Nếu tối ưu hóa trên toàn bộ 840 trận, $w_{draw}=1.70$ đạt Macro-F1 = 0.4398; $T=1.1946$ đạt Log Loss = 1.0088. Báo cáo phân định rạch ròi đây chỉ là trần lý thuyết, kết quả báo cáo chính thức bắt buộc tuân thủ giao thức Out-of-Sample.
3. **Đánh giá Bàn thắng, Phương sai và Lỗi Degenerate Prediction `1-1`:**
   * Tỷ lệ đoán đúng tỷ số chính xác (*Exact Score Accuracy*) của mô hình đạt **11.90% (100/840 trận)**, thực chất **chưa vượt qua được Baseline mù luôn đoán tỷ số phổ biến nhất `1-1` (Mode Baseline = 12.02%, 101/840 trận)** do hiện tượng suy biến dự đoán (*Degenerate Prediction* — mô hình chọn mode `1-1` ở 67.02% số trận).
   * Phân tích định lượng phương sai thực tế giải thích tại sao MAE bàn khách (0.8495) thấp hơn bàn nhà (0.9692): Phương sai bàn thắng thực tế của đội khách ($Var = 1.2894$) thấp hơn đội nhà ($Var = 1.5419$) tới **16.38%**, khiến khoảng biến thiên bàn khách hẹp hơn.
4. **Phân tích Phân khúc Bối cảnh (Sliced Evaluation):**
   * Các trận gặp Tân binh thăng hạng dễ dự đoán nhất (**Accuracy = 57.32%**, Log Loss = 0.9187, RPS = 0.1785); các trận có mặt Big 6 đạt **Accuracy = 53.08%** (Log Loss = 0.9713, RPS = 0.1984).
   * "Vùng mù" khó dự đoán nhất là các trận đối đầu giữa các đội tầm trung (**Mid-table vs Mid-table**): Log Loss vọt lên **1.1044**, RPS = **0.2293** và Accuracy rơi xuống đáy **41.32%** do thực lực hai bên quá cân bằng và tính ngẫu nhiên trận đấu chi phối.
5. **Độ bất định & Dự đoán có chọn lọc theo Giao thức Out-of-Sample:**
   * Khi khóa các ngưỡng Entropy $\tau$ từ tập Validation 2024/25 và đánh giá trên 460 trận Holdout Test:
     - Tại ngưỡng $\tau_{70} = 1.0646$ (giữ lại 63.70% số trận): Accuracy tăng lên **54.27%** [95% CI: $48.81\% - 60.07\%$] và Log Loss giảm còn **0.9819** [95% CI: $0.9199 - 1.0450$], RPS = **0.1940**.
     - Tại ngưỡng $\tau_{50} = 1.0165$ (giữ lại 41.96% số trận tự tin nhất): Accuracy tăng vọt lên **59.59%** [95% CI: $52.85\% - 66.32\%$] và Log Loss giảm sâu về **0.9301** [95% CI: $0.8432 - 1.0202$], RPS = **0.1784**.
   * *Đối chiếu In-sample (840 trận):* Tại Coverage 80%, Accuracy đạt 52.53% (Log Loss = 0.9918, RPS = 0.2004). Nhóm nhấn mạnh đây là hiệu năng trên phân tập con có độ tự tin cao nhất, không so sánh trực tiếp trên 100% không gian trận đấu với nhà cái.
6. **Kiểm định Trôi dạt Khái niệm (Concept Drift) & Sai số Upset:**
   * *Kiểm định Two-Sample Bootstrap:* Chênh lệch Log Loss giữa các mùa (2025/26 vs 2024/25: $\Delta = +0.0323$, $p = 0.3540$; 2026/27 vs 2024/25: $\Delta = +0.0476$, $p = 0.4395$) đều có CI 95% bao trùm 0 và $p \ge 0.05$. Do đó, hiện tượng trôi dạt mới dừng lại ở mức **xu hướng quan sát mô tả**.
   * Nhóm đề xuất kiểm chứng thực nghiệm bằng **mô phỏng Rolling Retraining** (tái huấn luyện cuốn chiếu mỗi 5–10 vòng đấu hoặc sau mỗi kỳ chuyển nhượng) trong giai đoạn tiếp theo.
   * *Phân tích Upsets:* Về mặt chuyên môn bóng đá, các kết quả bất ngờ này có thể liên quan đến các yếu tố ngoại sinh chưa được mã hóa trong tập dữ liệu; nguyên nhân kỹ thuật cốt lõi đã được đo lường lượng hóa là do mô hình gán $\lambda_{diff} \ge +1.42$ quá chênh lệch khiến Softmax triệt tiêu xác suất cửa dưới ($P(A) < 9\%$).

---

## 3. Hướng dẫn Tái hiện Kết quả (How to Reproduce)

### Cách 1: Chạy bằng dòng lệnh Python (CLI)
```bash
# 1. Di chuyển vào thư mục Model_Evaluation_Deliverables
cd "D:\Training ML\Model_Evaluation_Deliverables"

# 2. Chạy script đánh giá độc lập (đường dẫn tương đối tự động)
python evaluate_models.py

# Tùy chọn: chỉ định thư mục dữ liệu hoặc output khác nếu cần:
# python evaluate_models.py --data-dir ./data --output-dir .
```
*Script tự động đọc dữ liệu từ thư mục `./data/` và xuất lại 100% các biểu đồ 300 DPI vào `charts/` và bảng số liệu vào `reports/`.*

### Cách 2: Chạy trên Google Colab hoặc Jupyter Notebook
1. Mở file `Model_Evaluation.ipynb` trong Google Colab hoặc Jupyter Lab.
2. Thư mục `data/` đi kèm đã chứa sẵn tất cả file CSV cần thiết.
3. Nhấn `Run All` để hiển thị tương tác toàn bộ 20 cells biểu đồ và bảng kết quả.

---

## 4. Bốn Gạch Đầu Dòng Đưa vào Slide Thuyết Trình (2–3 phút)

Trưởng nhóm có thể sao chép trực tiếp 4 bullet points chuẩn học thuật dưới đây vào Slide tổng kết:

* **Thiết lập Đánh giá Chuẩn mực & Kiểm định Thống kê:** Phân chia theo tiến trình thời gian (*Temporal Split*: Train 2000–22, Dev 2022–24, Test 2024–27 trên 840 trận) ngăn chặn tuyệt đối rò rỉ dữ liệu tương lai; mô hình đề xuất M3 vượt trội mốc cơ sở M0 với ý nghĩa thống kê cao qua Paired Bootstrap ($\Delta \text{Log Loss} = -0.0737$, 95% CI: $[-0.0993, -0.0471]$, $p < 0.001$), áp sát giới hạn thông tin trước trận của Kèo nhà cái ($\Delta \approx 0.016$).
* **Khắc phục Bỏ quên Hòa & Đánh giá Hậu xử lý Out-of-Sample:** Phân tách rạch ròi quy trình chống rò rỉ (học trên 2024/25, đóng băng và kiểm định duy nhất trên 460 trận mùa 2025/27); hệ số nhân $w_{draw}^* = 1.70$ tăng vọt Macro-F1 từ **0.358 lên 0.419 (+16.9%)** và khôi phục Recall Hòa lên **36.22%**, trong khi Temperature Scaling ($T^* = 1.172$) giảm Log Loss ngoài mẫu xuống **1.0245**.
* **Dự đoán Chọn lọc Out-of-Sample (Selective Prediction):** Khóa ngưỡng Entropy từ tập Validation và kiểm định ngoài mẫu trên 460 trận Holdout: giữ lại 63.70% số trận đạt Accuracy **54.27%** [48.81%, 60.07%] và Log Loss **0.9819**; giữ lại 41.96% số trận tự tin nhất đạt Accuracy **59.59%** và Log Loss **0.9301**; phân khúc bối cảnh chỉ ra các trận gặp Tân binh dễ dự đoán nhất (Acc = 57.32%), trong khi các trận giữa các đội tầm trung là "vùng mù" khó dự đoán nhất (Acc = 41.32%).
* **Thống kê Bàn thắng, Hiện tượng Suy biến & Đề xuất Mô phỏng Rolling Retraining:** Dự đoán tỷ số chính xác đạt 11.90%, chưa vượt qua được Baseline đoán mù mode `1-1` (12.02%) do hiện tượng suy biến chọn mode 67.0% số trận; phương sai bàn khách thấp hơn bàn nhà 16.38% lý giải định lượng sai số MAE; kiểm định Two-Sample Bootstrap chỉ ra suy giảm hiệu năng theo mùa chưa đạt ý nghĩa thống kê ($p \ge 0.05$); nhóm đề xuất 5 cải tiến căn cơ: (1) Ngưỡng $w_{draw}$, (2) Hiệu chuẩn nhiệt độ $T$, (3) Time-decay, (4) Bivariate Poisson, và (5) Tích hợp giá trị đội hình xuất phát kết hợp kiểm chứng thực nghiệm bằng mô phỏng Rolling Retraining mỗi 5–10 vòng đấu.
