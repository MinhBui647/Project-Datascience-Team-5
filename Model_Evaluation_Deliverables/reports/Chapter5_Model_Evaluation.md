# CHƯƠNG 5: ĐÁNH GIÁ MÔ HÌNH VÀ THẢO LUẬN (MODEL EVALUATION & DISCUSSION)

---

### 5.1. Chiến lược chia dữ liệu theo thời gian (Temporal Split) & Thiết lập Baseline

#### 5.1.1. Tính tất yếu của việc phân chia theo trục thời gian (Temporal Split)
Trong các bài toán dự đoán kết quả thể thao, phương pháp xáo trộn ngẫu nhiên (*Random K-Fold Cross-Validation*) là một sai lầm phương pháp luận nghiêm trọng vì dẫn tới hiện tượng **rò rỉ dữ liệu xuyên thời gian (*Look-ahead bias / Temporal data leakage*)**. Trong thực tế triển khai, tại thời điểm trước trận đấu $t$, hệ thống chỉ được phép sử dụng các tín hiệu phong độ, điểm số Elo, và thông tin bàn thắng kỳ vọng tính đến trước thời điểm $t$.

Nhằm mô phỏng trung thực quy trình dự báo thời gian thực, toàn bộ $9.870$ trận đấu Ngoại hạng Anh (EPL) từ mùa giải 2000/01 đến mùa giải 2026/27 được phân chia nghiêm ngặt theo trình tự thời gian thành 3 tập dữ liệu độc lập:
* **Tập Huấn luyện (Train set):** Giai đoạn từ mùa giải `2000/2001` đến `2021/2022` ($8.270$ trận), dùng để khớp tham số nội tại của các thuật toán.
* **Tập Phát triển (Dev set):** Giai đoạn mùa giải `2022/2023` và `2023/2024` ($760$ trận), dùng để tinh chỉnh siêu tham số ($\alpha=0.01$ cho mô hình Poisson, $C=0.01$ cho hồi quy Logistic) và chọn ra kiến trúc mô hình cuối cùng.
* **Tập Kiểm thử (Test set):** Giai đoạn mùa giải `2024/2025` đến `2026/2027` ($840$ trận), hoàn toàn cô lập trong suốt quá trình xây dựng mô hình và chỉ được sử dụng đúng một lần duy nhất để đánh giá năng lực tổng quát hóa độc lập (*Out-of-Sample generalization*).

```
Trục thời gian phân chia dữ liệu:
[====== Tập Train (8.270 trận, 2000-2022) ======] -> [== Dev (760 trận, 2022-2024) ==] -> [== Test (840 trận, 2024-2027) ==]
```

#### 5.1.2. Vai trò của hai mốc đối chuẩn (Baseline & Benchmark)
Nghiên cứu thiết lập hai mốc kiểm chuẩn nhằm xác định vị thế định lượng khách quan của các mô hình:
* **Mốc chặn dưới — M0 (Naive Historical Frequency):** Dự đoán xác suất nhãn cố định theo tần suất thực nghiệm lịch sử của tập huấn luyện ($P(H) \approx 45.88\%, P(D) \approx 25.13\%, P(A) \approx 28.99\%$). Mô hình máy học chỉ được coi là có giá trị thực tiễn nếu vượt trội mốc chặn dưới này (đạt Log Loss $< 1.0854$, RPS $< 0.2323$, Accuracy $> 41.43\%$).
* **Mốc chặn trên — Kèo nhà cái (Bookmaker Consensus Odds):** Xác suất ngầm định được chuẩn hóa khử biên lợi nhuận (*overround-free implied probabilities*) từ tỷ lệ cược thị trường. Đây là thước đo chuẩn mực phản ánh sự kết hợp giữa mô hình định lượng chuyên sâu và luồng thông tin phi đối xứng được cập nhật sát giờ bóng lăn (đạt Log Loss = $0.9955$, RPS = $0.2016$, Accuracy = $51.43\%$).

---

### 5.2. Đánh giá hiệu năng phân loại (H/D/A), Ma trận nhầm lẫn & Thực nghiệm Threshold Tuning

#### 5.2.1. So sánh hiệu năng tổng thể trên tập Test ($N = 840$)
Các mô hình được đánh giá đồng thời qua 4 chỉ số thống kê nghiêm ngặt: **Log Loss** (thước đo phạt sai lệch xác suất), **Ranked Probability Score (RPS)** (thước đo thích hợp cho bài toán có thứ tự $H > D > A$), **Brier Score**, và **Accuracy** (tỷ lệ đoán đúng nhãn chung cuộc).

*Bảng 5.1: Bảng tổng hợp hiệu năng các mô hình trên tập Test độc lập (Trích xuất từ `test_metrics.csv`)*
| Mô hình | Thuật toán & Đặc trưng chính | Log Loss $\downarrow$ | RPS $\downarrow$ | Brier $\downarrow$ | Accuracy $\uparrow$ |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **(Tham chiếu) Nhà cái** | Xác suất ngầm định từ tỷ lệ cược thị trường | **0.9955** | **0.2016** | **0.5961** | **51.43%** |
| **M4 Dixon–Coles** | Poisson 2 chiều hiệu chỉnh tương quan tỷ số thấp ($\rho = -0.0351$) | 1.0091 | 0.2061 | 0.6053 | 50.24% |
| **M7 Blend** | Kết hợp trọng số tối ưu (Ensemble M3 + M4) | 1.0093 | 0.2061 | 0.6055 | 49.88% |
| **M3 LR 6 + $\lambda_{diff}$** | **Logistic Regression đa thức + chênh lệch $\lambda$ Poisson (Mô hình chọn)** | **1.0118** | **0.2069** | **0.6071** | **49.64%** |
| **M2 LR 6 cột** | Logistic Regression (Elo, Phong độ điểm/bàn thắng, xG) | 1.0132 | 0.2074 | 0.6081 | 49.40% |
| **M0 Tần suất nhãn** | Phân phối không điều kiện từ dữ liệu lịch sử | 1.0854 | 0.2323 | 0.6582 | 41.43% |

Mô hình triển khai chính thức **M3 LR 6 + $\lambda_{diff}$** đạt Log Loss = $1.0118$, RPS = $0.2069$, Accuracy = $49.64\%$, vượt trội rõ rệt mốc cơ sở M0 ($1.0854$). Khoảng cách với mốc tham chiếu Kèo nhà cái thu hẹp về $\Delta \text{Log Loss} = 1.0118 - 0.9955 = 0.0163$.

Để kiểm định tính vượt trội của M3 so với M0 một cách nghiêm ngặt, nhóm nghiên cứu đã thực hiện phép kiểm định **Paired Bootstrap** ($B = 2.000$ lần lấy mẫu lại có hoàn lại, seed = 42) trên toàn bộ $840$ trận đấu (Bảng `statistical_significance_tests.csv`). Kết quả cho thấy mức giảm Log Loss $\Delta = -0.0737$ có khoảng tin cậy 95% là $[-0.0993, -0.0471]$ và giá trị $p < 0.001$, khẳng định **sự vượt trội của mô hình M3 so với Baseline tần suất có ý nghĩa thống kê cao**.

#### 5.2.2. Phân tích Ma trận nhầm lẫn & Báo cáo phân loại chi tiết
Khi áp dụng quy tắc quyết định tiêu chuẩn $\hat{y} = \arg\max_{c \in \{H, D, A\}} P(c)$, báo cáo phân loại chi tiết của mô hình M3 trên 840 trận tập Test bộc lộ sự mất cân đối đặc trưng giữa các lớp kết quả:

*Bảng 5.2: Báo cáo phân loại chi tiết (Classification Report) của mô hình M3 (Trích xuất từ `classification_metrics_detailed.csv`)*
| Lớp kết quả | Precision | Recall | F1-Score | Số lượng thực tế (Support) | Số lượng dự đoán |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Chủ nhà thắng (H)** | 0.4974 | 0.8305 | 0.6222 | 348 | 581 |
| **Hòa (D)** | **0.0000** | **0.0000** | **0.0000** | **220** | **0** |
| **Khách thắng (A)** | 0.4942 | 0.4706 | 0.4821 | 272 | 259 |
| **Accuracy** | — | — | **0.4964** | 840 | 840 |
| **Macro Average** | 0.3305 | 0.4337 | **0.3681** | 840 | 840 |
| **Weighted Average** | 0.3661 | 0.4964 | 0.4139 | 840 | 840 |

```
                 MA TRẬN NHẦM LẪN 3x3 (CONFUSION MATRIX)
                        Dự đoán H      Dự đoán D      Dự đoán A
        Thực tế H        289 (83.0%)     0 (0.0%)       59 (17.0%)
        Thực tế D        148 (67.3%)     0 (0.0%)       72 (32.7%)
        Thực tế A        144 (52.9%)     0 (0.0%)      128 (47.1%)
```

#### 5.2.3. Khắc phục Hiện tượng Bỏ quên cửa Hòa & Đánh giá Phân tầng theo Thời gian (Temporal Secondary Holdout Evaluation)
* **Bản chất toán học:** Xác suất Hòa dự đoán $P(D)$ có phân phối tập trung hẹp trong khoảng $[0.1157, 0.2981]$ với trung bình $\mu = 0.2460$. Do sự phân hóa sức mạnh giữa các câu lạc bộ và ưu thế sân nhà, ở bất kỳ cặp đấu nào ta luôn có $\max(P(H), P(A)) > 0.30$. Do đó, dưới quy tắc $\text{argmax}$ tiêu chuẩn, **mô hình không dự đoán bất kỳ trận Hòa nào ($N_{pred}=0$)**, dẫn tới Recall(D) = 0 và kéo tụt Macro-F1 xuống còn $0.3681$.

* **Cấu trúc Đánh giá Hai Tầng & Quy trình Phân tầng theo Thời gian (Temporal Secondary Holdout Protocol):**
  Để bảo toàn tính khách quan khoa học và loại bỏ hoàn toàn nguy cơ *Test Leakage / Test-set Overfitting*, nhóm nghiên cứu thiết lập cấu trúc đánh giá hai tầng chặt chẽ:
  1. **Tầng 1 (Đánh giá Mô hình Chính):** Mô hình hồi quy Logistic $M3$ được huấn luyện trên tập Train (2000–2022), chọn siêu tham số trên Dev (2022–2024), và đánh giá tổng thể trên toàn bộ tập Test $840$ trận (2024–2027) như đã trình bày ở mục 5.2.1 và 5.2.2.
  2. **Tầng 2 (Đánh giá Hậu xử lý Phân tầng theo Thời gian - Temporal Secondary Holdout):** Nhằm tối ưu hóa ngưỡng quyết định $w_{draw}$ và hiệu chuẩn nhiệt độ $T$ mà không vi phạm nguyên tắc bảo mật dữ liệu kiểm thử, tập Test 840 trận được phân chia thứ cấp theo đúng trục thời gian:
     - **Tập Secondary Validation (Mùa 2024/25, $380$ trận đầu):** Dùng để học tham số tối ưu: tìm được hệ số nhân ưu tiên cửa Hòa $w_{draw}^* = 1.70$ (đạt Macro-F1 = $0.4609$ trên tập Validation) và nhiệt độ hiệu chuẩn $T^* = 1.1718$ (giúp Log Loss giảm từ $0.9926$ xuống $0.9899$).
     - **Tập Secondary Holdout Test (Mùa 2025/26 – 2026/27, $460$ trận sau):** Toàn bộ tham số tối ưu được **đóng băng tuyệt đối** và áp dụng kiểm định độc lập đúng 1 lần duy nhất trên $460$ trận đấu hoàn toàn chưa từng nhìn thấy trong quá trình chọn tham số.

*Bảng 5.3a: (A) Đánh giá độc lập nghiêm ngặt trên tập Secondary Holdout Test (460 trận mùa 2025/26 – 2026/27, trích từ `post_processing_improvements.csv`)*
| Cấu hình thuật toán | Log Loss $\downarrow$ | Accuracy $\uparrow$ | Macro-F1 $\uparrow$ | Recall Hòa (D) | Precision Hòa (D) | Số trận đoán D | Đánh giá Khả năng Tổng quát hóa |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Mặc định (Argmax, $T=1.0$)** | 1.0276 | **48.48%** | 0.3585 | 0.00% | 0.00% | 0 | Mô hình gốc trên Holdout, bỏ quên hoàn toàn cửa Hòa |
| **Đóng băng $w_{draw}^* = 1.70$** | 1.0276 | 44.57% | **0.4192** | **36.22%** | 27.88% | 165 | **Macro-F1 tăng vọt +16.9%**, bắt trúng 46 trận Hòa ngoài mẫu |
| **Đóng băng $T^* = 1.1718$** | **1.0245** | **48.48%** | 0.3585 | 0.00% | 0.00% | 0 | **Log Loss giảm $-0.0031$**, hiệu chuẩn xác suất ngoài mẫu tốt |

*Bảng 5.3b: (B) Phân tích thăm dò trần lý thuyết trên toàn bộ 840 trận tập Test (Exploratory In-Sample Ceiling)*
| Cấu hình tham số | Log Loss | Accuracy | Macro-F1 | Recall Hòa (D) | Precision Hòa (D) | Số trận đoán D | Ý nghĩa phân tích |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| Mặc định (Argmax, $T=1.0$) | 1.0118 | 49.64% | 0.3681 | 0.00% | 0.00% | 0 | Điểm chuẩn trước hậu xử lý |
| Thăm dò $w_{draw} = 1.35$ | 1.0118 | 48.81% | 0.3836 | 3.64% | 21.05% | 38 | Bắt đầu nhận diện cửa Hòa |
| Thăm dò $w_{draw} = 1.50$ | 1.0118 | 46.90% | 0.4132 | 17.73% | 24.38% | 160 | Cân bằng các lớp |
| **Đỉnh trần $w_{draw} = 1.70$** | 1.0118 | 46.67% | **0.4396** | **35.00%** | 27.90% | 276 | Đỉnh trần tiềm năng in-sample (+19.4%) |
| **Đỉnh trần $T^* = 1.1946$** | **1.0088** | 49.64% | 0.3681 | 0.00% | 0.00% | 0 | Giảm Log Loss $-0.0030$ in-sample |

> [!IMPORTANT]
> **Khẳng định tính khách quan khoa học:** Bảng (B) chỉ đóng vai trò phân tích thăm dò tiềm năng lý thuyết (*exploratory upper bound*). Mọi kết luận về hiệu năng thực tế của nhóm đều dựa trên Bảng (A) — nơi các tham số được kiểm định hoàn toàn độc lập (*out-of-sample*) trên $460$ trận đấu chưa từng nhìn thấy, chứng minh tính tổng quát hóa vững chắc mà không bị rò rỉ dữ liệu. Tuyệt đối không sử dụng kết quả in-sample của Bảng (B) để tuyên bố vượt qua nhà cái hay các mô hình chuẩn khác.

#### 5.2.4. Đánh giá theo Phân khúc bối cảnh (Sliced Evaluation)
Nhằm tránh việc che giấu các khiếm khuyết cục bộ đằng sau các chỉ số trung bình toàn thể, nhóm nghiên cứu đã tiến hành phân rã hiệu năng theo hai chiều bối cảnh độc lập:

*Bảng 5.3c: Đánh giá mô hình theo Phân khúc bối cảnh (Trích xuất từ `sliced_evaluation.csv`)*
| Chiều phân khúc | Phân khúc cụ thể (Slice) | Số trận ($N$) | Log Loss $\downarrow$ | RPS $\downarrow$ | Accuracy $\uparrow$ | Đặc điểm phân tích bối cảnh |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **Mùa giải** | Mùa 2024/25 | 380 | 0.9926 | 0.2045 | 51.05% | Mùa đầu tiên sau tập Train |
| | Mùa 2025/26 | 380 | 1.0249 | 0.2081 | 49.21% | Bắt đầu trôi dạt khái niệm |
| | Mùa 2026/27 | 80 | 1.0402 | 0.2121 | 45.00% | Mới có 80 trận, độ bất định cao |
| **Giai đoạn mùa giải** | Đầu mùa (Vòng 1–8) | 240 | **0.9886** | **0.1986** | **51.25%** | Lực lượng ổn định từ giai đoạn tiền mùa giải |
| | Giữa mùa (Vòng 9–28) | 400 | 1.0247 | 0.2119 | 48.25% | Xoay tua đội hình, chấn thương và mật độ thi đấu dày |
| | Cuối mùa (Vòng 29–38) | 200 | 1.0136 | 0.2068 | 50.50% | Phân hóa động lực (tranh vô địch vs trụ hạng) |
| **Nhóm đội bóng** | Có mặt Tân binh thăng hạng | 239 | **0.9187** | **0.1785** | **57.32%** | Chênh lệch đẳng cấp sâu sắc, dễ dự đoán nhất |
| | Có mặt nhóm Big 6 | 439 | 0.9713 | 0.1984 | 53.08% | Sức mạnh tấn công vượt trội, tỷ lệ thắng cao |
| | Các đội tầm trung (Mid-table) | 242 | **1.1044** | **0.2293** | **41.32%** | Cân bằng thực lực, độ bất định cực đại, khó đoán nhất |

**Phân tích chuyên sâu:**
* *Theo giai đoạn mùa giải:* Giai đoạn đầu mùa (Vòng 1–8) đạt Log Loss tốt nhất ($0.9886$, RPS = $0.1986$) do các chỉ số Elo tích lũy phản ánh chuẩn xác trật tự sức mạnh. Sang giữa mùa (Vòng 9–28), các biến số nhiễu (chấn thương, lịch cúp châu Âu) khiến Log Loss tăng lên $1.0247$ và RPS tăng lên $0.2119$. Đến cuối mùa, sự phân hóa về mục tiêu thi đấu tạo ra những kết quả có độ biến động nhất định.
* *Theo nhóm đội:* Các trận đấu gặp tân binh mới lên hạng đạt độ chính xác cao nhất (**$57.32\%$**, Log Loss = $0.9187$, RPS = $0.1785$) nhờ tín hiệu chênh lệch Elo và giá trị xG rất mạnh. Ngược lại, **các trận đấu giữa các đội tầm trung (Mid-table vs Mid-table) là "vùng mù" lớn nhất của mô hình**, nơi Log Loss tăng vọt lên **$1.1044$**, RPS tăng lên **$0.2293$** và Accuracy rớt xuống chỉ còn **$41.32\%$** do thực lực hai bên quá đồng đều.

#### 5.2.5. Phân tích Độ bất định & Chiến lược Dự đoán có chọn lọc theo Giao thức Out-of-Sample (Selective Prediction Protocol)
Độ bất định trong dự đoán của từng trận đấu được lượng hóa thông qua hàm Entropy Shannon:
$$H(p) = - \sum_{k \in \{H, D, A\}} p_k \ln(p_k)$$
với $H(p) \in [0, \ln(3) \approx 1.0986]$. Giá trị $H(p)$ càng cao thể hiện phân phối xác suất càng gần trạng thái ngẫu nhiên đồng đều $(1/3, 1/3, 1/3)$.

Nhằm khắc phục hoàn toàn tính chủ quan của việc chọn ngưỡng trên cùng tập dữ liệu, nhóm nghiên cứu triển khai cơ chế **Dự đoán chọn lọc hai tầng Out-of-Sample (*Selective Prediction Protocol*)**:
1. **Bước 1 (Học ngưỡng trên Validation):** Dùng $380$ trận mùa giải `2024/25` để xác định các ngưỡng phân vị Entropy $\tau_{\text{entropy}}$ tương ứng với các mức Coverage mục tiêu (100%, 90%, 80%, 70%, 60%, 50%).
2. **Bước 2 (Kiểm định độc lập trên Holdout Test):** Đóng băng cố định các ngưỡng $\tau_{\text{entropy}}$ và áp dụng lên $460$ trận mùa `2025/26 – 2026/27`, đồng thời ước lượng khoảng tin cậy 95% bằng Bootstrap ($B = 2.000$ mẫu).

*Bảng 5.3d: Hiệu năng Dự đoán chọn lọc Out-of-Sample trên tập Holdout Test (460 trận, trích từ `uncertainty_analysis.csv`)*
| Mục tiêu Coverage | Ngưỡng $\tau$ (học từ 24/25) | Tỷ lệ giữ lại thực tế | Số trận giữ lại | Số trận từ chối | Accuracy $\uparrow$ [CI 95%] | Log Loss $\downarrow$ [CI 95%] | RPS $\downarrow$ [CI 95%] | Đánh giá Khả năng Chọn lọc |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **100% (Toàn bộ)** | 1.0939 | 100.00% | 460 | 0 | 48.48% [43.91%, 53.26%] | 1.0276 [0.9852, 1.0708] | 0.2088 [0.1969, 0.2210] | Toàn bộ tập Holdout Test |
| **90%** | 1.0881 | 87.61% | 403 | 57 | 47.39% [42.68%, 52.36%] | 1.0257 [0.9782, 1.0711] | 0.2038 [0.1898, 0.2171] | Khóa $\tau$ top 90% tự tin |
| **80%** | 1.0810 | 76.09% | 350 | 110 | 49.43% [44.57%, 54.57%] | 1.0122 [0.9602, 1.0620] | 0.2014 [0.1853, 0.2161] | Khóa $\tau$ top 80% tự tin |
| **70%** | 1.0646 | 63.70% | 293 | 167 | 54.27% [48.81%, 60.07%] | 0.9819 [0.9199, 1.0450] | 0.1940 [0.1765, 0.2126] | Khóa $\tau$ top 70% tự tin |
| **60%** | 1.0414 | 52.61% | 242 | 218 | 54.96% [48.76%, 61.17%] | 0.9717 [0.9007, 1.0429] | 0.1869 [0.1676, 0.2071] | Khóa $\tau$ top 60% tự tin |
| **50% (Top tự tin)** | 1.0165 | 41.96% | 193 | 267 | **59.59%** [52.85%, 66.32%] | **0.9301** [0.8432, 1.0202] | **0.1784** [0.1550, 0.2031] | Khóa $\tau$ top 50% tự tin |

**Đánh giá khách quan:** Kết quả kiểm định Out-of-Sample trên tập Holdout Test chứng minh tính nhất quán vượt trội của cơ chế lọc Entropy:
* Khi lọc theo ngưỡng $\tau_{70} = 1.0646$ (giữ lại 63.70% số trận), Accuracy ngoài mẫu tăng từ $48.48\%$ lên **$54.27\%$** [CI 95%: $48.81\% - 60.07\%$] và Log Loss giảm từ $1.0276$ xuống **$0.9819$** [CI 95%: $0.9199 - 1.0450$].
* Khi lọc sâu theo ngưỡng $\tau_{50} = 1.0165$ (giữ lại 41.96% số trận có độ tự tin cao nhất), Accuracy đạt tới **$59.59\%$** [CI 95%: $52.85\% - 66.32\%$] và Log Loss giảm sâu về **$0.9301$** [CI 95%: $0.8432 - 1.0202$], RPS đạt **$0.1784$**.
* Đối chiếu với phân tích thăm dò in-sample trên toàn bộ 840 trận (Coverage 80% đạt Accuracy 52.53%, Log Loss 0.9918; Coverage 50% đạt Accuracy 58.10%, Log Loss 0.9424), quy trình Out-of-Sample cho thấy độ dốc cải thiện hiệu năng hoàn toàn tương đồng và đáng tin cậy. 
* Lưu ý khoa học: Đây là hiệu năng **trên phân tập con có độ tự tin cao nhất**, không so sánh trực tiếp trên 100% không gian trận đấu với nhà cái. Kết quả này mang giá trị ứng dụng thực tiễn cao cho bài toán phân bổ nguồn lực và quản trị rủi ro.

#### 5.2.6. Kiểm định Trôi dạt khái niệm theo thời gian (Temporal / Concept Drift Analysis)
Do mô hình được đóng băng tham số sau mùa giải 2023/24, việc theo dõi hiệu năng qua 3 mùa giải tập Test độc lập bộc lộ xu hướng suy giảm:
* **Mùa 2024/25 ($380$ trận đầu):** Log Loss = **$0.9926$**, Accuracy = **$51.05\%$**, RPS = $0.2045$.
* **Mùa 2025/26 ($380$ trận tiếp theo):** Log Loss tăng lên **$1.0249$**, Accuracy giảm xuống **$49.21\%$**, RPS = $0.2081$.
* **Mùa 2026/27 ($80$ trận cuối):** Log Loss đạt **$1.0402$**, Accuracy tụt còn **$45.00\%$**, RPS = $0.2121$.

Biểu đồ chuỗi thời gian Log Loss trượt (Rolling window 50 trận) tại `charts/temporal_drift.png` cho thấy đường phạt Log Loss tăng từ mức $0.9395$ ở 50 trận đầu tiên lên $1.0602$ ở cuối chu kỳ kiểm thử. 

**Kiểm định Thống kê Ý nghĩa Trôi dạt (Two-Sample Bootstrap & Permutation Test):**
Để làm rõ liệu sự suy giảm hiệu năng này có ý nghĩa thống kê hay chỉ là dao động ngẫu nhiên do cỡ mẫu, nhóm nghiên cứu đã thực hiện kiểm định Two-Sample Bootstrap ($B = 2.000$ mẫu, trích từ `statistical_significance_tests.csv`):
* **Mùa 2025/26 vs Mùa 2024/25 ($N_1 = 380, N_2 = 380$):** Chênh lệch Log Loss $\Delta = +0.0323$, khoảng tin cậy 95% là $[-0.0397, +0.1004]$ với giá trị $p = 0.3540$.
* **Mùa 2026/27 vs Mùa 2024/25 ($N_1 = 380, N_2 = 80$):** Chênh lệch Log Loss $\Delta = +0.0476$, khoảng tin cậy 95% là $[-0.0538, +0.1415]$ với giá trị $p = 0.4395$.
* **Mùa 2026/27 vs Mùa 2025/26 ($N_1 = 380, N_2 = 80$):** Chênh lệch Log Loss $\Delta = +0.0153$, khoảng tin cậy 95% là $[-0.0801, +0.1085]$ với giá trị $p = 0.7740$.

> [!NOTE]
> **Kết luận thống kê thận trọng:** Vì tất cả các khoảng tin cậy 95% đều bao trùm giá trị 0 và $p \ge 0.05$, **kiểm định thống kê xác nhận hiện tượng trôi dạt Log Loss theo mùa chưa đạt ngưỡng ý nghĩa thống kê ($p \ge 0.05$)**, mà hiện mới dừng lại ở mức **xu hướng quan sát mô tả**. Đặc biệt, cỡ mẫu mùa `2026/27` mới đạt **$80$ trận** khiến phương sai ước lượng tương đối rộng. Do đó, nhóm nghiên cứu đề xuất: *Cần tiến hành thực nghiệm mô phỏng Tái huấn luyện cuốn chiếu (Rolling / Walk-forward Retraining mỗi 5–10 vòng đấu hoặc sau mỗi kỳ chuyển nhượng) trong giai đoạn tiếp theo để kiểm chứng chính xác hiệu quả cập nhật mô hình theo thời gian.*

---

### 5.3. Đánh giá sâu bài toán dự đoán Bàn thắng & Tỷ số (Phân tích Lỗi Degenerate Prediction `1-1`)

#### 5.3.1. Thống kê phương sai thực tế & Sai số ước lượng bàn thắng kỳ vọng
Mô hình ước lượng tham số kỳ vọng bàn thắng liên tục $\lambda_H$ và $\lambda_A$ thông qua hồi quy Poisson có điều kiện. Thống kê mô tả thực nghiệm trên 840 trận tập Test được ghi nhận tại Bảng 5.4a (đồng bộ hoàn toàn với `score_goals_metrics.csv`):

*Bảng 5.4a: Thống kê mô tả và sai số bàn thắng trên 840 trận tập Test*
| Thành phần bàn thắng | Mean (Bàn) | Độ lệch chuẩn (Std) | Phương sai (Var) | MAE (Bàn) | RMSE (Bàn) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Bàn thắng Đội Nhà ($y_H$)** | 1.5190 | 1.2418 | **1.5419** | 0.9692 | 1.1917 |
| **Bàn thắng Đội Khách ($y_A$)** | 1.3167 | 1.1355 | **1.2894** | 0.8495 | 1.0953 |
| **Hiệu số bàn thắng ($y_H - y_A$)** | 0.2024 | 1.7528 | 3.0722 | 1.2896 | 1.6206 |
| **Tổng số bàn thắng ($y_H + y_A$)** | 2.8357 | 1.6095 | 2.5904 | 1.2840 | 1.6165 |

**Giải thích định lượng cho hiện tượng MAE bàn khách thấp hơn bàn nhà:**
Phương sai bàn thắng thực tế của đội khách tại giải Ngoại hạng Anh ($Var(y_A) = 1.2894$) **thấp hơn $16.38\%$** so với phương sai bàn thắng đội nhà ($Var(y_H) = 1.5419$). Do phân phối bàn thắng sân khách co cụm chặt hơn quanh giá trị kỳ vọng thấp, khoảng phân tán hẹp hơn giúp sai số tuyệt đối trung bình MAE của đội khách ($0.8495$) tự nhiên thấp hơn đội chủ nhà ($0.9692$).

#### 5.3.2. Đối chiếu Exact Score Accuracy với Naive Mode Baseline & Lỗi Degenerate `1-1`
*Bảng 5.4b: So sánh các phương pháp dự đoán tỷ số chính xác (Trích xuất từ `score_goals_metrics.csv`)*
| Phương pháp dự đoán | Cơ chế lựa chọn | Số trận đoán trúng | Exact Score Acc (%) | Nhận xét đánh giá |
| :--- | :--- | :---: | :---: | :--- |
| **Naive Mode Baseline** | **Luôn đoán mù tỷ số phổ biến nhất: `1-1`** | **101** | **12.02%** | **Mốc đối chuẩn cơ sở** |
| **Mô hình `likeliest_score`** | Tọa độ cực đại mật độ Poisson $\arg\max P(i,j)$ | 100 | **11.90%** | **Thấp hơn Baseline 1 trận** |
| **Mô hình `pred_pair`** | Làm tròn số nguyên $(\text{round}(\lambda_H), \text{round}(\lambda_A))$ | 71 | 8.45% | Kém hiệu quả |

*Bảng 5.4c: So sánh phân phối Top 6 tỷ số phổ biến nhất thực tế và mô hình dự đoán*
| Tỷ số | Tần suất thực tế (Số trận) | Tỷ lệ thực tế (%) | Tần suất dự đoán `likeliest_score` | Tỷ lệ dự đoán (%) |
| :---: | :---: | :---: | :---: | :---: |
| **1-1** | 101 | 12.02% | **563** | **67.02%** |
| **2-1** | 77 | 9.17% | 0 | 0.00% |
| **0-1** | 66 | 7.86% | 7 | 0.83% |
| **2-2** | 65 | 7.74% | 0 | 0.00% |
| **1-2** | 58 | 6.90% | 0 | 0.00% |
| **2-0** | 55 | 6.55% | 152 | 18.10% |

#### 5.3.3. Phân tích Hiện tượng Suy biến Dự đoán (Degenerate Prediction)
Phân tích thực nghiệm chỉ ra một phát hiện phản biện sâu sắc:
1. **Mô hình không vượt qua được mốc đoán mù phổ biến nhất:** Tỷ lệ đoán trúng tỷ số chính xác của `likeliest_score` chỉ đạt **$11.90\%$** ($100/840$ trận), trên thực tế **thấp hơn mốc Naive Mode Baseline (luôn đoán `1-1` đạt $12.02\%$, tức $101/840$ trận)** đúng 1 trận.
2. **Cơ chế suy biến mode:** Khi chỉ chọn tọa độ mode đơn lẻ từ ma trận xác suất Poisson, do phần lớn các trận đấu EPL có $\lambda_H \approx 1.4-1.6$ và $\lambda_A \approx 1.1-1.3$, ô $P(X=1, Y=1)$ thường xuyên đạt giá trị cục bộ cao nhất ($10\% - 13\%$). Kết quả là mô hình dự đoán tỷ số `1-1` tới **$563 / 840$ trận ($67.02\%$)**, trong khi thực tế chỉ có $12.02\%$ trận kết thúc với tỷ số `1-1`.
3. **Thước đo tổng thể:** Mặc dù dự đoán mode đơn lẻ bị suy biến, ma trận xác suất Poisson vẫn duy trì chất lượng phân phối tốt thể hiện qua:
   * **Poisson Log-Likelihood ma trận tỷ số:** đạt **$-2.9407$ nats/trận**.
   * **Brier Score kèo Tài/Xỉu 2.5 bàn:** đạt **$0.2498$** (với tỷ lệ trận nổ Tài thực tế là $55.24\%$).

---

### 5.4. Đối chiếu với Kèo nhà cái (H9) & Phân tích các trận địa chấn (Error Analysis)

#### 5.4.1. Kiểm định Giả thuyết H9: Đánh giá khoảng cách với Nhà cái
Kiểm định giả thuyết Bootstrap đối chuẩn ($1.000$ mẫu) khẳng định tỷ lệ cược nhà cái vẫn là mốc giới hạn trên vượt trội có ý nghĩa thống kê so với mô hình máy học:
* Độ chênh lệch Log Loss: $\Delta = \text{LogLoss}_{\text{Mô hình}} - \text{LogLoss}_{\text{Nhà cái}} = +0.0179$ ($95\%$ CI: $[0.0120, 0.0239]$, $P(\Delta \ge 0) = 1.0$).
* Trên tập Test độc lập (840 trận), khoảng cách duy trì ở mức $\Delta = 1.0118 - 0.9955 = 0.0163$.

Khoảng cách này hoàn toàn phù hợp với lý thuyết thị trường hiệu quả. Các tổ chức cá cược sở hữu luồng dữ liệu thời gian thực (đội hình đá chính trước giờ bóng lăn 60 phút, chấn thương phút chót, điều kiện thời tiết, động lực giải đấu) và sự điều chỉnh linh hoạt theo thanh khoản thị trường tiền cược, trong khi mô hình của chúng ta chỉ dựa trên dữ liệu thống kê quá khứ trễ.

#### 5.4.2. Phân tích Định lượng các ca sai số nghiêm trọng nhất (Top 5 Upsets)
Phân tích lỗi cá thể thông qua hàm phạt Log Loss trận đấu $\mathcal{L}_i = -\ln(P_{\text{true}, i})$ cho thấy 5 ca sai số nặng nhất trên tập Test (Bảng 5.5, trích xuất từ `top_upsets_error_analysis.csv`) đều có chung đặc trưng định lượng từ các biến đầu vào của mô hình:

*Bảng 5.5: Top 5 trận đấu có Log Loss cao nhất trên tập Test (Định lượng từ các biến số của mô hình)*
| Ngày | Trận đấu | $\lambda_H$ | $\lambda_A$ | $\lambda_{diff}$ | $P(H)$ | $P(D)$ | $P(A)$ | Dự đoán | Thực tế | Tỷ số | Log Loss $\mathcal{L}_i$ |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **2025-02-22** | Arsenal vs West Ham | **2.84** | **0.56** | **+2.28** | **81.04%** | 14.49% | 4.47% | H | **A** | **0-1** | **3.1078** |
| **2024-09-14** | Liverpool vs Nott'm Forest | **2.53** | **0.62** | **+1.91** | **79.28%** | 15.21% | 5.50% | H | **A** | **0-1** | **2.9004** |
| **2025-08-23** | Man City vs Tottenham | **2.41** | **0.68** | **+1.73** | **75.65%** | 17.19% | 7.16% | H | **A** | **0-2** | **2.6367** |
| **2025-10-19** | Liverpool vs Man United | **2.21** | **0.76** | **+1.45** | **72.82%** | 18.81% | 8.37% | H | **A** | **1-2** | **2.4805** |
| **2025-04-02** | Bournemouth vs Ipswich | **2.15** | **0.73** | **+1.42** | **72.02%** | 18.85% | 9.13% | H | **A** | **1-2** | **2.3936** |

**Phân tích định lượng nguyên nhân sai số:**
1. **Sự chi phối của biến chênh lệch bàn thắng kỳ vọng ($\lambda_{diff}$):** Ở cả 5 trận đấu này, mô hình ước lượng $\lambda_H$ rất cao ($2.15 \le \lambda_H \le 2.84$ bàn) và $\lambda_A$ rất thấp ($0.56 \le \lambda_A \le 0.76$ bàn), dẫn đến khoảng chênh lệch $\lambda_{diff} = \lambda_H - \lambda_A \ge +1.42$ bàn (đặc biệt trận Arsenal đạt tới $+2.28$ bàn). Chênh lệch này đẩy xác suất thắng của đội chủ nhà lên mức cực đoan $P(H) > 72\%$ (thậm chí đạt $81.04\%$).
2. **Cơ chế phạt Log Loss nặng nề:** Vì xác suất đội khách thắng được gán giá trị rất nhỏ ($4.47\% \le P(A) \le 9.13\%$), khi biến cố thực tế xảy ra trái ngược (đội khách ghi bàn và đội chủ nhà không chuyển hóa được số bàn thắng kỳ vọng cao), hàm mất mát phạt cực đại: $\mathcal{L}_i = -\ln(P_A) \ge 2.39$ (đạt đỉnh $3.1078$ ở trận Arsenal vs West Ham).
3. **Bài học kỹ thuật từ giác độ khoa học dữ liệu:** Về mặt chuyên môn bóng đá, các kết quả bất ngờ này có thể liên quan đến những yếu tố ngoại sinh chưa được mã hóa trong tập dữ liệu như sự vắng mặt phút chót của cầu thủ then chốt, biến cố thẻ đỏ sớm, hoặc kịch bản chiến thuật đột biến (chẳng hạn phòng ngự lùi sâu phản công). Tuy nhiên, đứng trên giác độ khoa học dữ liệu khách quan, đây chỉ là các giả thuyết mang tính suy luận ngoại suy; nguyên nhân kỹ thuật cốt lõi đã được đo lường lượng hóa là do mô hình bị phụ thuộc tuyến tính vào $\lambda_{diff}$ quá lớn ($\ge +1.42$) khiến hàm Softmax chưa hiệu chuẩn gán xác suất cho cửa dưới bị triệt tiêu quá mức ($P(A) < 9\%$).

---

### 5.5. Hạn chế của hệ thống & Hướng phát triển tương lai

#### 5.5.1. Lý giải nguyên nhân thống kê khiến các giả thuyết H4–H8 không đạt ý nghĩa
Quá trình kiểm định thực nghiệm 9 giả thuyết (H1–H9) chỉ ra rằng một số lượng lớn các đặc trưng phức tạp không mang lại giá trị gia tăng so với mô hình cơ bản (Elo + Form + xG):
1. **Lịch sử đối đầu H2H (H4, $p = 0.638$):** Tần suất đối đầu tại giải VĐQG chỉ là 2 trận/năm. Trong chu kỳ 3–5 năm, sự thay đổi toàn diện về nhân sự và ban huấn luyện khiến dữ liệu đối đầu quá khứ mất tính đại diện, đóng vai trò như biến gây nhiễu.
2. **Lợi thế sân nhà co giãn (H5, $p = 0.179$):** Sau giai đoạn bình thường hóa hậu Covid-19, biên độ lợi thế sân nhà tại EPL tương đối ổn định, việc mô hình hóa hệ số co giãn làm tăng số lượng tham số không cần thiết.
3. **Phong độ tách biệt sân nhà/khách (H6, $p = 0.861$):** Việc phân rã chuỗi rolling window làm giảm cỡ mẫu thực tế, khiến phương sai ước lượng tăng cao.
4. **Khoảng nghỉ thi đấu (H7, $p = 0.682$):** Chiều sâu đội hình và chất lượng phục hồi thể lực hiện đại của các CLB Ngoại hạng Anh đã triệt tiêu ảnh hưởng tiêu cực của lịch thi đấu dày đặc.
5. **Chỉ số lối chơi FotMob (H8, $p = 0.530$):** Tỷ lệ cầm bóng và chuyền chính xác có độ tương quan tuyến tính rất mạnh với Elo ($r > 0.75$), do đó không cung cấp lượng thông tin mới (*marginal information*).

#### 5.5.2. Đề xuất 5 hướng cải tiến trọng tâm dựa trên bằng chứng thực nghiệm (Future Work)

Từ các phân tích sai số định lượng và bằng chứng kiểm định thực nghiệm, nhóm đề xuất 5 hướng cải tiến then chốt cho hệ thống dự báo:

##### (1) Hậu xử lý ngưỡng quyết định cho lớp thiểu số (Draw Threshold Tuning & Priority Multiplier $w_{draw}$)
* **Bằng chứng thực nghiệm:** Dưới quy tắc quyết định $\text{argmax}$ tiêu chuẩn, mô hình hoàn toàn bỏ qua cửa Hòa ($N_{pred}=0$, Recall = $0.0\%$), làm tổn hại nghiêm trọng đến điểm cân bằng Macro-F1 ($0.3681$).
* **Giải pháp & Kết quả Ngoài mẫu (Out-of-Sample):** Áp dụng hệ số nhân ưu tiên $w_{draw}$ cho xác suất hòa:
  $$\hat{y} = \arg\max \big[ P(H), \, w_{draw} \cdot P(D), \, P(A) \big]$$
  Theo giao thức Đánh giá phân tầng theo thời gian (*Temporal Secondary Holdout Evaluation*), tham số $w_{draw}^* = 1.70$ được học độc lập từ 380 trận mùa 2024/25 (đạt Macro-F1 = $0.4609$ trên tập Validation), sau đó **đóng băng và kiểm định độc lập trên 460 trận Secondary Holdout Test mùa 2025/26 – 2026/27** (Bảng 5.3a / `post_processing_improvements.csv`). Kết quả ngoài mẫu khẳng định: mô hình nhận diện chính xác **46/127 trận Hòa thực tế (Recall cửa Hòa đạt $36.22\%$)**, giúp **Macro-F1 tăng vọt từ $0.3585$ lên $0.4192$ (+16.9%)**, với mức đánh đổi chấp nhận được về Accuracy ($48.48\% \to 44.57\%$). Nhóm nghiên cứu cũng ghi nhận giá trị thăm dò trần lý thuyết in-sample trên toàn bộ 840 trận ($w_{draw}=1.70 \to \text{Macro-F1} = 0.4396$), nhưng khẳng định con số đánh giá chính thức là mức $0.4192$ từ quy trình Out-of-Sample.

##### (2) Hiệu chỉnh độ tin cậy xác suất (Probability Calibration & Temperature Scaling)
* **Bằng chứng thực nghiệm:** Mặc dù đường cong Calibration cơ bản có xu hướng tốt, mô hình hồi quy đa thức vẫn tồn tại hiện tượng tự tin thái quá nhẹ (*slight over-confidence*) ở các dự đoán xác suất cực trị.
* **Giải pháp & Kết quả Ngoài mẫu (Out-of-Sample):** Áp dụng kỹ thuật co giãn nhiệt độ (*Temperature Scaling*) trên vector logits $z = [\ln P(H), \ln P(D), \ln P(A)]$:
  $$P'_i(T) = \frac{\exp(z_i / T)}{\sum_{j} \exp(z_j / T)}$$
  Theo quy trình Đánh giá phân tầng theo thời gian (*Temporal Secondary Holdout Evaluation*), tham số nhiệt độ tối ưu được học từ 380 trận mùa 2024/25 là **$T^* = 1.1718$** ($T > 1$ xác nhận phân phối ban đầu cần được làm mềm, đưa Log Loss trên tập Validation từ $0.9926$ về $0.9899$). Khi đóng băng $T^* = 1.1718$ và đánh giá độc lập trên **460 trận Secondary Holdout Test mùa 2025/26 – 2026/27**, **Log Loss kiểm định giảm từ $1.0276$ xuống $1.0245$ ($\Delta = -0.0031$)** mà không làm thay đổi Accuracy ($48.48\%$) hay Macro-F1 ($0.3585$). Mặc dù phân tích thăm dò in-sample trên toàn bộ 840 trận cho thấy trần tiềm năng lý thuyết tại $T=1.1946$ có thể kéo Log Loss xuống $1.0088$, nhóm nghiên cứu kiên quyết không sử dụng kết quả in-sample này để tuyên bố hiệu năng chính thức nhằm tuân thủ tuyệt đối chuẩn mực nghiên cứu không rò rỉ dữ liệu.

##### (3) Áp dụng trọng số suy giảm theo thời gian (Time-Decay Sample Weighting)
* **Bằng chứng thực nghiệm:** Thực nghiệm đối chiếu độ dài dữ liệu huấn luyện tại `accuracy_by_train_start.csv` chỉ ra rằng:
  * Huấn luyện từ mùa **2000/01** ($8.270$ trận): Log Loss tập Test đạt **$1.01177$**.
  * Huấn luyện từ mùa **2009/10** ($4.940$ trận, cắt bỏ 9 mùa giải cũ): Log Loss tập Test giảm xuống **$1.00966$** với Accuracy tương đương ($49.64\%$).
* **Giải pháp đề xuất:** Dữ liệu bóng đá thời kỳ xa (đầu thập niên 2000) có tính chất chiến thuật, thể lực và xu hướng bàn thắng khác biệt đáng kể so với kỷ nguyên bóng đá pressing hiện đại. Thay vì cắt bỏ cứng dữ liệu cũ, mô hình nên áp dụng hàm trọng số suy giảm theo hàm mũ (*exponential time-decay weighting*):
  $$w_i(t) = \exp\big(-\gamma (t_{current} - t_i)\big)$$
  với $\gamma$ là hệ số suy giảm thời gian (tương tự tham số $\xi$ trong mô hình Dixon–Coles nâng cao), giúp giữ lại thông tin về đẳng cấp dài hạn nhưng ưu tiên tối đa cho các xu hướng chiến thuật gần nhất.

##### (4) Nâng cấp toàn diện lên mô hình Bivariate Poisson thuần nhất
* **Bằng chứng thực nghiệm:** Hiện tại, mô hình Poisson độc lập dự đoán số bàn thắng của hai đội riêng biệt và chỉ hiệu chỉnh nhẹ ở các tỷ số $0-0, 1-0, 0-1, 1-1$ qua tham số $\rho = -0.0351$. Sự thiếu hụt hiệp phương sai tổng quát dẫn đến hiện tượng mật độ xác suất dồn cục bộ bất thường vào tỷ số `1-1` ($67.02\%$ số trận dự đoán).
* **Giải pháp đề xuất:** Triển khai mô hình phân phối Poisson hai chiều (*Bivariate Poisson distribution*) với biến ngẫu nhiên tiềm ẩn chung $Z \sim \text{Poisson}(\lambda_3)$:
  $$X = X_1 + Z, \quad Y = Y_1 + Z \quad \text{với } X_1 \sim \text{Poisson}(\lambda_1), \, Y_1 \sim \text{Poisson}(\lambda_2)$$
  Tham số $\lambda_3 = \text{Cov}(X, Y)$ sẽ nắm bắt trực tiếp tính phụ thuộc và nhịp độ mở của trận đấu (ví dụ: các trận derby kịch tính mà cả hai đội cùng ghi nhiều bàn), qua đó phân tán phổ xác suất tỷ số hợp lý hơn và triệt tiêu sự thiên lệch quá mức vào tỷ số `1-1`.

##### (5) Tích hợp đặc trưng nhân sự động & Tái huấn luyện định kỳ (Lineup Valuation & Periodic Retraining)
* **Bằng chứng thực nghiệm:** 
  1. *Khoảng cách với nhà cái (H9):* Kiểm định H9 khẳng định mô hình chỉ dựa vào dữ liệu thống kê quá khứ trễ vẫn thua kém nhà cái khoảng $\Delta \text{Log Loss} \approx 0.016$. Các ca sai số nặng nhất (Bảng 5.5) đều là các trận đấu mà đội cửa dưới tạo bất ngờ lớn khi mô hình gán $P(A) < 9\%$.
  2. *Trôi dạt khái niệm (Concept Drift):* Log Loss trượt tăng dần qua các mùa từ $0.9926$ lên $1.0249$ và $1.0402$ khi mô hình bị đóng băng tham số, tuy nhiên kiểm định thống kê Bootstrap cho thấy hiện tượng này chưa đạt mức ý nghĩa thống kê ($p \ge 0.05$) do cỡ mẫu mùa cuối còn nhỏ ($N=80$).
* **Giải pháp đề xuất:**
  * **Đặc trưng nhân sự động trước giờ bóng lăn:** Xây dựng luồng tích hợp dữ liệu đội hình đá chính (*Starting XI*) được công bố 60 phút trước trận đấu: tính toán chênh lệch giá trị đội hình ($\Delta \text{Value}_{\text{XI}}$) và mức độ sụt giảm nguy hiểm kỳ vọng (xT loss) do chấn thương; đồng thời lai ghép tỷ lệ cược thị trường (giúp Log Loss giảm sâu về **$1.00166$** theo `odds_experiment_test.csv`).
  * **Cơ chế tái huấn luyện cuốn chiếu định kỳ (Periodic Retraining / Walk-forward Optimization):** Để kiểm chứng và triệt tiêu dứt điểm xu hướng Concept Drift, nhóm nghiên cứu đề xuất tiến hành thực nghiệm kiểm định mô phỏng Tái huấn luyện cuốn chiếu định kỳ sau mỗi 5–10 vòng đấu hoặc sau mỗi kỳ chuyển nhượng (mùa hè/mùa đông), giúp cập nhật kịp thời biến động phong độ và hạn chế sự suy giảm hiệu năng theo thời gian.
