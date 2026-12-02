# Nghiên cứu Khả thi & Kiến trúc Tích hợp Time Series — Dự án Dự đoán Ngoại Hạng Anh (KHDL Nhóm 5)

**Tài liệu chuyên đề:** Đánh giá định lượng & đề xuất kiến trúc Time Series cho pipeline `modeling/` và `dashboard/`  
**Phạm vi dữ liệu:** `clean/matches.csv` & `clean/features.csv` (9.870 trận đã đấu, 27 mùa giải `2000/01 – 2026/27`)  
**Nguyên tắc liêm chính khoa học:** Toàn bộ thực nghiệm mô hình hóa & chọn siêu tham số (`Thí nghiệm A–D`) được thực hiện **100% trên Train (`2000/01–2021/22`, 8.270 trận), Dev (`2022/23–2023/24`, 760 trận) và Rolling-Origin CV (`2015/16–2023/24`, 3.420 trận)** — **tuyệt đối không chạm tập Test khóa cứng (`2024/25–2026/27`, 840 trận)**.

---

## 1. Executive Verdict (Kết luận tổng quan)

> **Trả lời thẳng câu hỏi *"Có tích hợp được Time Series vào dự án không?"*:**  
> **CÓ — rất phù hợp và mang lại giá trị thực tiễn cao**, **NHƯNG** bắt buộc phải phân biệt rạch ròi hai trường phái:
> 1. **Time Series cho dữ liệu sự kiện bóng đá bất đều (*Irregular Panel / State-Space Filters / Exponential Decay / Structural Break Detection / Monte Carlo Forward Paths*):** **RẤT PHÙ HỢP.** Thực chất, hệ thống hiện tại đã đứng trên nền tảng các bộ lọc không gian trạng thái tuần tự theo thời gian; việc nâng cấp có kiểm soát sẽ giúp tăng chiều sâu phân tích, dải bất định (uncertainty bands) và dự báo quỹ đạo mùa giải trên Dashboard Tab 2.
> 2. **Time Series cổ điển đơn biến (*ARIMA / SARIMA / Prophet chạy trực tiếp lên chuỗi tỷ số hoặc điểm số từng đội*):** **KHÔNG PHÙ HỢP.** Áp dụng trực tiếp các mô hình đồng biến cách đều (regularly-spaced univariate) lên dữ liệu bóng đá vi phạm hầu hết các giả định cấu trúc của chuỗi dữ liệu (khoảng cách ngày thi đấu không đều, phụ thuộc tương tác hai đội, đứt gãy mùa giải/chuyển nhượng, biến mục tiêu rời rạc).

---

## 2. Kiểm toán các yếu tố Time Series đang có sẵn trong dự án

Một ngộ nhận phổ biến là coi pipeline hiện tại chỉ là "Tabular ML tĩnh". Thực tế, khi kiểm toán mã nguồn `Data integration and preprocessing/features.py`, `link_analysis/src/build_graph_features.py` và `modeling/`, Nhóm 5 **đã vận dụng 4 kỹ thuật chuỗi thời gian cốt lõi** ở tầng đặc trưng và đánh giá:

| Thành phần hiện hữu | Ký hiệu / File nguồn | Bản chất Time Series | Cơ chế toán học đang chạy |
| :--- | :--- | :--- | :--- |
| **1. Dynamic Elo Rating** | `home_elo`, `away_elo`, `elo_diff` (`Data integration.../features.py:12,136,165-167`) | **Recursive State-Space Filter** (bộ lọc trạng thái đệ quy phi tuyến bậc 1) | Cập nhật tuần tự sau mỗi trận: $R_t = R_{t-1} + K \cdot m(\Delta g) \cdot (S - \hat{S})$ với $K=20$, lợi thế sân nhà $+65$, và **hồi quy đầu mùa (Mean Reversion)**: $R_{\text{new}} = 0.8 R_{\text{old}} + 0.2 \times 1500$. Đây chính là nhân tố mạnh nhất của mô hình (`H1`: $\Delta\text{LL} = -0.0947$). |
| **2. Cửa sổ trượt 5 trận (`*5`)** | `points5`, `goals_for5`, `xg5`, `home_home_*5` (`features.py:10,49-50`) | **Simple Moving Average (SMA-5)** theo thứ tự trận (*match-time window*) | `deque(maxlen=5)` gán trọng số đồng đều $1/5$ cho 5 trận gần nhất của mỗi đội (và 5 trận theo sân), triệt tiêu tức thì ở trận thứ $t-6$. |
| **3. Đặc trưng đồ thị suy giảm mũ (`gr_*`)** | `gr_pagerank_*`, `gr_common_opp_diff`, `gr_h2h_*` (`build_graph_features.py:24-27,84`) | **Time-Decayed Dynamic Network** (trọng số suy giảm mũ theo thời gian thực $\Delta t$) | Mọi cạnh quá khứ trong cửa sổ 3 năm (`1095d`) được gán trọng số $w = 0.5^{\Delta t / 365}$ (`HALF_LIFE_DAYS = 365`; riêng H2H dùng `half-life = 1095d`). |
| **4. Chỉ số vĩ mô giải đấu & Chia tập** | `league_home_adv380` (`features.py:11,158`); `modeling/data.py`, `hypothesis.py` | **Macro Rolling Window** + **Chronological Split & Rolling-Origin CV** | `league_home_adv380` lấy trung bình trượt 380 trận gần nhất của toàn giải; chia tập bảo toàn thứ tự thời gian (`assert max(Train) < min(Dev) < min(Test)`) kèm kiểm định **Rolling-Origin** (`2015/16–2023/24`) và **124/124 QA chống rò rỉ**. |

**Hệ quả quan trọng từ kiểm toán:** Mô hình hiện tại **không thiếu** tín hiệu chuỗi thời gian ở kỳ vọng điểm (*first moment*) — bằng chứng là `H1` (`elo_diff`) chiếm phần áp đảo sức mạnh dự báo (`|corr| = 0.441` với hiệu số bàn thắng, hệ số chuẩn hóa M3 `coef_H = +0.293`), còn `H2` (phong độ SMA-5) chỉ bổ sung $\Delta\text{LL} = -0.0015$ và `H3` (`xg5`) bổ sung $\Delta\text{LL} = -0.0032$. Khoảng trống thực sự nằm ở **làm mượt trọng số thời gian**, **đo lường bất định trạng thái (second moment)**, **xử lý đứt gãy vĩ mô**, và **mô phỏng chuỗi tương lai (forward simulation)**.

---

## 3. Vì sao ARIMA / SARIMA / Prophet đơn biến KHÔNG phù hợp để dự đoán trận đấu trực tiếp?

Việc ép bài toán dự đoán kết quả trận đấu sang ARIMA, SARIMA hay Facebook Prophet đơn biến trên chuỗi điểm/bàn thắng của từng CLB thất bại vì **5 lý do toán học và nghiệp vụ** được kiểm chứng trực tiếp trên dữ liệu Nhóm 5:

1. **Khoảng cách quan sát bất đều nghiêm trọng (*Irregularly Spaced Time Index*):**  
   ARIMA/SARIMA giả định bước thời gian $\Delta t$ cố định ($t, t+1, t+2$). Trong tập Train+Dev (`9.030` trận), thống kê trực tiếp trên `17.580` lượt ra sân trong mùa cho thấy `rest_days` dao động từ **2 ngày đến 107 ngày** (bách phân vị 10% = 3 ngày, trung vị = 7 ngày, trung bình = 7,52 ngày, bách phân vị 90% = 14 ngày do kỳ nghỉ ĐTQG hoặc hoãn trận). Xét độ tuổi của cửa sổ 5 trận (`form_age_days`), trung vị là **40 ngày**, p90 = **111 ngày**, p99 = **481 ngày**, và cực đại lên tới **6.020 ngày** (~16,5 năm đối với đội trở lại Ngoại Hạng Anh sau nhiều mùa vắng bóng). Một phép dịch lag $y_{t-1}$ trên chỉ số trận bỏ qua hoàn toàn sự khác biệt giữa mật độ thi đấu 3 ngày/trận và quãng nghỉ 6 năm.
2. **Phụ thuộc chéo theo cặp đấu (*Dyadic Cross-Sectional Dependence*):**  
   Bàn thắng của Arsenal ở vòng tới không phải là hàm tự hồi quy của chuỗi bàn thắng Arsenal trong quá khứ ($y_{i,t} = f(y_{i,t-1}, \dots)$), mà phụ thuộc mạnh vào *đối thủ $j$* (Man City vs Luton) và *địa điểm* (Emirates vs sân khách). Prophet/ARIMA đơn biến mù hoàn toàn trước biến ngoại sinh tương tác $(i, j)$ nếu không biến thành mô hình hồi quy cặp đấu (khi đó phần tự hồi quy đơn biến trở nên thừa thãi so với Elo/xG).
3. **Nhảy bước cấu trúc giữa hai mùa giải (*Inter-Season Regime Jumps & Unbalanced Panel*):**  
   Mỗi mùa giải cách nhau 2–3 tháng nghỉ hè, đi kèm biến động đội hình/HLV và **thăng hạng/xuống hạng (3 đội mới mỗi mùa)**. Tập dữ liệu 27 mùa gồm **46 CLB** tạo thành một *unbalanced panel* liên tục đứt gãy; mùa ngắn/thiếu lịch sử như đội mới lên hạng không đủ độ dài chuỗi tối thiểu để ước lượng tham số mùa vụ SARIMA ($S=38$) hay thành phần `yearly seasonality` của Prophet.
4. **Bản chất phân phối mục tiêu rời rạc & hàm mất mát xác suất:**  
   Đầu ra cốt lõi của bài toán là phân phối xác suất đa lớp $(P_H, P_D, P_A)$ tối ưu **Log Loss / RPS** và phân phối đếm số bàn rời rạc $\mathbb{Z}_{\ge 0}$ (Poisson/Dixon–Coles). ARIMA/Prophet giả định sai số liên tục phân phối chuẩn (Gaussian homoskedastic), không bảo toàn ràng buộc $\sum P = 1$ và không xử lý được hiện tượng tỷ số thấp đặc trưng của bóng đá ($\rho_{\text{Dixon-Coles}} = -0.0351$).
5. **Bài học thực nghiệm trực tiếp từ `H5` và `M6 HistGB` trong chính dự án:**  
   Theo `modeling/Modeling.md`, mô hình phi tuyến phức tạp `M6 HistGB` trên toàn bộ 87 cột an toàn đạt Dev Log Loss **`0.9597`**, kém hơn cả `M1 LR Elo` (`0.9529`, chỉ 1 đặc trưng) lẫn `M3 LR 6 + lam_diff` (`0.9526`). Tương tự, `H5` (`league_home_adv380`) đạt $\Delta\text{LL} = -0.0007$ (CI 95% `[-0.0022, +0.0009]`, chưa đủ bằng chứng). Nguyên nhân cốt lõi là **tỷ lệ tín hiệu/nhiễu (SNR) của bóng đá rất thấp** (ngay cả thị trường nhà cái trên Dev cũng chỉ đạt Log Loss `0.9375`, cách M3 khoảng `0.015`). Vì vậy, các mô hình chuỗi thời gian nhiều tham số tự do trên từng CLB chắc chắn sẽ overfit vào nhiễu ngắn hạn.

---

## 4. Phân tích 4 hướng tích hợp Time Series & Kết quả thực nghiệm trên Train/Dev

Toàn bộ thí nghiệm định lượng dưới đây chạy đọc-chỉ-đọc trên `clean/features.csv` và `clean/matches.csv`, tái lập chính xác pipeline tiền xử lý (`SimpleImputer(median) → ClipPercentile(1,99) → StandardScaler`) và siêu tham số chuẩn (`Poisson alpha=0.01`, `LR C=0.01`) của `modeling/`. **Tập Test (`2024/25–2026/27`, 840 trận) được khóa cứng hoàn toàn khỏi mọi vòng chạy mô hình.**

### Đường cơ sở đối chứng (Baseline Reproduction trên Dev, $N = 760$ trận)
- **Poisson (`alpha = 0.01`, `POI_FEATS`):** `MAE_home = 1.0022`, `MAE_away = 0.9155`, **`MAE_avg = 0.9588`**, H/D/A Log Loss (Poisson độc lập) = `0.9508`.
- **M2 (`LR 6 cols`, `C = 0.01`):** Log Loss = `0.9534`, RPS = `0.1964`, Brier = `0.5648`, Accuracy = `55.39%`.
- **M3 (`LR 6 cols + lam_diff`, `C = 0.01` — mô hình chính):** Log Loss = **`0.9526`**, RPS = `0.1961`, Brier = `0.5641`, Accuracy = `55.26%`.
- **M4 (`Dixon–Coles`):** Log Loss = `0.9512`, RPS = `0.1956`, Brier = `0.5633`, Accuracy = `55.66%`.
- **Rolling-Origin Base (`M2 LR 6 cols`, 2015/16–2023/24, $N = 3.420$ trận):** Log Loss = **`0.9697`**.

---

### Hướng 1: EWMA & Time-Decayed Sample Weighting (`exp(-ξ·Δt/365)`)

#### 1A. Thay thế SMA-5 bằng EWMA tính thuần túy trước trận theo thời gian thực
Thay vì cắt cứng ở 5 trận với trọng số bằng nhau $1/5$, ta duy trì trạng thái trượt mũ theo chuỗi trận của từng đội: $S_t = \alpha y_t + (1 - \alpha) S_{t-1}$ (cập nhật **sau** khi trận $t$ kết thúc; trận $t+1$ chỉ đọc $S_t$, không rò rỉ). Bảng dưới đây so sánh trực tiếp SMA-5 với EWMA ($\alpha \in \{0.15, 0.25, 0.35\}$) trên **Dev (`760` trận)** và **Rolling-Origin CV (`3.420` trận)**:

| Biến thể đặc trưng phong độ | Poisson `MAE_avg` (Dev $\downarrow$) | Poisson `MAE_H / MAE_A` (Dev) | `M2 LR` Dev LL ($\downarrow$) | `M3 LR` Dev LL ($\downarrow$) & $\Delta$ vs SMA-5 [CI 95%] | `M4 DC` Dev LL ($\downarrow$) | Rolling-Origin `M2` ($N=3.420$) $\Delta$LL [CI 95%] |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Baseline (SMA-5)** | 0.9588 | 1.0022 / 0.9155 | **0.9534** | 0.9526 *(chuẩn)* | 0.9512 | 0.9697 *(chuẩn)* |
| **EWMA ($\alpha = 0.15$)** | **0.9571** | **1.0002 / 0.9140** | 0.9535 | 0.9526 (`+0.0001` `[-0.0019, +0.0020]`) | 0.9512 | `0.9697` (`+0.0000` `[-0.0009, +0.0010]`) |
| **EWMA ($\alpha = 0.25$)** | 0.9577 | 1.0006 / 0.9149 | 0.9536 | 0.9528 (`+0.0002` `[-0.0013, +0.0017]`) | 0.9510 | `0.9697` (`-0.0001` `[-0.0008, +0.0006]`) |
| **EWMA ($\alpha = 0.35$)** | 0.9578 | 1.0003 / 0.9152 | 0.9536 | **0.9525** (`-0.0001` `[-0.0018, +0.0018]`) | **0.9507** | `0.9699` (`+0.0001` `[-0.0007, +0.0010]`) |
| **Cộng thêm EWMA ($\alpha=0.25$) vào M3** | — | — | — | 0.9533 (`+0.0007` `[-0.0008, +0.0022]`) | — | `0.9697` (`-0.0000` `[-0.0008, +0.0008]`) |

**Nhận định định lượng (1A):**
- Ở bài toán **hồi quy số bàn thắng (Poisson)** và **Dixon–Coles H/D/A**, cả 3 mức $\alpha$ của EWMA đều **cải thiện ổn định** so với SMA-5 (`MAE_avg` giảm từ `0.9588` xuống **`0.9571`** tại $\alpha=0.15$; `M4 DC` Log Loss giảm từ `0.9512` xuống **`0.9507`** tại $\alpha=0.35$). Lý do là EWMA loại bỏ bước nhảy nhiễu khi một trận thắng đậm từ 5 vòng trước bị đẩy ra khỏi cửa sổ, đồng thời bảo toàn trí nhớ liên mùa tốt hơn ở 5 vòng đầu mùa giải.
- Ngược lại, trong **Logistic Regression (M2/M3)**, thay thế hoặc cộng thêm EWMA chỉ cho $\Delta\text{LL} \approx \pm 0.0001$ (CI 95% chứa 0) vì `elo_diff` bản thân đã là một bộ lọc mũ đệ quy nên hấp thụ gần hết thông tin chuỗi thắng/bàn thắng quá khứ.

#### 1B. Time-Decayed Sample Weighting ($w_i = \exp(-\xi \cdot \Delta t_i / 365)$)
Kiểm tra giả thuyết: *"Các trận từ đầu những năm 2000 phản ánh chiến thuật cũ; gán trọng số suy giảm mũ theo tuổi trận đấu $\Delta t_i$ (tính đến ngày cuối của tập huấn luyện) có giúp mô hình thích nghi tốt hơn với bóng đá hiện đại không?"*

| Hệ số suy giảm $\xi$ | Half-life (năm) | $N_{\text{eff}}$ (Train = 8.270) | Poisson `MAE_avg` (Dev $\downarrow$) | Poisson H/D/A LL (Dev) | `M2 LR` Dev LL | `M3 LR` Dev LL & $\Delta$ [CI 95%] | Rolling-Origin `M2` ($N=3.420$) $\Delta$LL [CI 95%] |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **0.00** *(đồng đều)* | $\infty$ | 8.270 | 0.9588 | **0.9508** | 0.9534 | 0.9526 *(chuẩn)* | 0.9697 *(chuẩn)* |
| **0.05** | 13,9 năm | 7.528 | 0.9584 | **0.9508** | **0.9529** | **0.9521** (`-0.0005` `[-0.0021, +0.0010]`) | 0.9700 (`+0.0003` `[-0.0004, +0.0010]`) |
| **0.10** | 6,9 năm | 6.029 | **0.9581** | 0.9510 | 0.9532 | **0.9521** (`-0.0005` `[-0.0037, +0.0026]`) | 0.9707 (`+0.0009` `[-0.0005, +0.0023]`) |
| **0.15** | 4,6 năm | 4.673 | **0.9581** | 0.9515 | 0.9540 | 0.9526 (`-0.0000` `[-0.0045, +0.0045]`) | 0.9716 (`+0.0018` `[-0.0002, +0.0039]`) |
| **0.25** | 2,8 năm | 3.003 | 0.9584 | 0.9526 | 0.9567 | 0.9545 (`+0.0019` `[-0.0049, +0.0089]`) | **0.9738** (`+0.0041` `[+0.0011, +0.0071]`, **hại**) |
| **0.35** | 2,0 năm | 2.167 | 0.9591 | 0.9537 | 0.9595 | 0.9567 (`+0.0041` `[-0.0044, +0.0127]`) | — |
| **0.50** | 1,4 năm | 1.528 | 0.9604 | 0.9550 | 0.9632 | 0.9596 (`+0.0070` `[-0.0031, +0.0172]`) | — |

**Nhận định kinh tế lượng (1B):**
- Đây là minh họa kinh điển cho **đánh đổi Thiên lệch – Phương sai (Bias–Variance Trade-off)**: Trên Dev (`2022/23–2023/24`), mức suy giảm rất nhẹ $\xi \in [0.05, 0.10]$ hạ nhẹ `Poisson MAE_avg` (`0.9588` $\rightarrow$ `0.9581`) và `M3 Dev Log Loss` (`0.9526` $\rightarrow$ `0.9521`), nhưng không đạt ý nghĩa thống kê (`CI 95%` chứa 0).
- Khi đẩy $\xi \ge 0.25$, cỡ mẫu hiệu dụng $N_{\text{eff}} = (\sum w_i)^2 / \sum w_i^2$ tụt xuống $\le 3.003$ trận, làm phương sai ước lượng hệ số tăng vọt và khiến mô hình **kém đi rõ rệt**. Trên Rolling-Origin 9 mùa ($N=3.420$), $\xi = 0.25$ làm Log Loss tăng có ý nghĩa thống kê (`+0.0041`, CI `[+0.0011, +0.0071]`). Kết luận này hoàn toàn nhất quán với thí nghiệm `10c` trong `Modeling.md` (`train từ 2000/01 vs 2009/10` cho chênh lệch `0.0%` Accuracy). **Bài học:** Quan hệ cấu trúc `elo_diff → P(H/D/A)` khá bất biến qua các thập kỷ; nếu dùng trọng số thời gian, chỉ nên thử nghiệm ở vùng rất nhẹ ($\xi \le 0.05$) hoặc chỉ dùng cho **hệ số chặn trung bình bàn thắng giải đấu** (xem Hướng 2).

---

### Hướng 2: Macro Structural Break / Change-Point Detection & Team Strength Uncertainty Band

#### 2A. Chẩn đoán chuỗi thời gian vĩ mô 27 mùa (`clean/matches.csv`)
Phân tích 4 chuỗi vĩ mô theo mùa giải (trình bày song song cả **27 mùa `2000/01–2026/27`** và **26 mùa đã kết thúc `2000/01–2025/26`** vì mùa `2026/27` mới đá 80 trận; lưu ý mùa `2003/04` và `2004/05` có 335 trận trong bộ dữ liệu sạch):

| Chuỗi vĩ mô theo mùa | Trung bình (27 mùa / 26 mùa hoàn chỉnh) | Độ lệch chuẩn | Min (Mùa) | Max (Mùa) | `ACF(1)` | `ACF(2)` | Xu hướng tuyến tính / mùa ($p$-value, $R^2$) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **`home_win_pct` (%)** | 45,415 / 45,671 | 3,289 / 3,066 | 37,895 (`2020/21`) | 50,789 (`2009/10`) | +0,110 / +0,046 | -0,054 / -0,211 | `-0,2012` / mùa ($p=0,0102, R^2=0,236$) |
| **`draw_pct` (%)** | 24,918 / 24,771 | 2,856 / 2,806 | 18,684 (`2018/19`) | 29,211 (`2010/11`) | -0,073 / -0,132 | +0,148 / +0,161 | `-0,0814` / mùa ($p=0,2565, R^2=0,051$) *(dừng)* |
| **`home_adv_pct` (`H%-A%`)** | 15,748 / 16,113 | 6,252 / 6,075 | **-2,368** (`2020/21`) | 26,842 (`2009/10`) | +0,301 / +0,297 | +0,159 / +0,068 | **`-0,4839`** / mùa ($p=0,0007, R^2=0,377$) |
| **`avg_total_goals`** | 2,720 / 2,718 | 0,166 / 0,169 | 2,450 (`2006/07`) | **3,279** (`2023/24`) | **+0,552** / **+0,552** | **+0,373** / +0,358 | **`+0,0134`** / mùa ($p=0,0003, R^2=0,408$) |

*(Ngưỡng ý nghĩa 95% của hàm tự tương quan nhiễu trắng với $N=27$ là $\pm 1.96/\sqrt{27} = \pm 0.377$.)*

**Ba phát hiện cấu trúc quan trọng từ bảng chẩn đoán:**
1. **Cú sốc ngoại sinh COVID `2020/21` là Structural Break điển hình:** `home_adv_pct` rơi xuống **`-2,368%`** (`-2,4%`, đội khách thắng `40,26%` vs chủ nhà `37,89%`). So với 25 mùa hoàn chỉnh không COVID (`mean = 16,852%`, `SD = 4,863%`), điểm gãy này đạt **$z = -3,953$**; so với 19 mùa tiền-COVID `2000/01–2018/19` (`mean = 18,185%`, `SD = 4,176%`), đạt **$z = -4,922$**. Ngay mùa `2021/22` (khán giả trở lại), lợi thế sân nhà hồi phục về `8,95%` rồi `19,74%` ở `2022/23`. Đây là **lý do toán học khiến `league_home_adv380` thất bại ở `H5`**: một cửa sổ trượt nhìn ngược 380 trận (~1 mùa) luôn bị **trễ pha 1 năm** — chỉ phát hiện ra COVID khi COVID sắp hết, rồi mang nhầm bóng ma không khán giả sang đầu mùa `2021/22`!
2. **Xu hướng suy giảm dài hạn của lợi thế sân nhà (`-0,48` điểm %/mùa, $R^2 = 0,377$):** Ngay cả ngoài COVID, lợi thế sân nhà tại EPL có xu hướng giảm cấu trúc dài hạn từ vùng `~20%` (thập niên 2000) xuống vùng `~10–14%` (thập niên 2020), giải thích vì sao `draw_pct` giữ ổn định như nhiễu trắng (`ACF1 = -0,073`, $p = 0,257$) trong khi tỷ lệ khách thắng tăng dần.
3. **Đợt bùng nổ bàn thắng sau năm 2022 (`Post-2022 Goal Surge`):** Trong 4 chuỗi vĩ mô, **`avg_total_goals` là chuỗi duy nhất có tự tương quan mạnh vượt ngưỡng nhiễu trắng** (`ACF(1) = +0,552 > 0,377`, `ACF(2) = +0,373`). Giai đoạn `2000/01–2021/22` (22 mùa) ghi nhận trung bình `2,6746` bàn/trận (`SD = 0,1179`), nhưng giai đoạn `2022/23–2025/26` tăng vọt lên **`2,9539`** bàn/trận (`SD = 0,2294`, $\Delta = +0,2793$ bàn/trận, Welch $t = 2,379, p = 0,0900$, đạt đỉnh lịch sử **`3,2789`** bàn/trận ở mùa `2023/24` — gắn với thay đổi luật bù giờ và lối chơi pressing hiện đại). Điều này chỉ ra rằng **mức nền tổng bàn thắng (Poisson intercept)** biến thiên có quán tính dài hạn (`ACF1 = +0,552`) — một tín hiệu Time Series thực sự mà `PoissonRegressor` không trọng số trên toàn bộ 2000–2022 đang ước lượng hơi thấp cho kỷ nguyên mới!

#### 2B. Tín hiệu Bất định Thời gian (*Temporal Uncertainty / Elo Volatility*) — Giá trị cho State-Space & Calibration
Để kiểm tra xem mô hình không gian trạng thái kiểu **Glicko / Kalman Filter** (theo dõi thêm độ bất định $\sigma_{i,t}$ bên cạnh điểm kỳ vọng $\mu_{i,t}$) có mang tín hiệu thực trên dữ liệu EPL hay không, ta đo Log Loss theo 3 chiều biến động thời gian trên **Dev (`760` trận)** và **Rolling-Origin (`3.420` trận)**:

| Chiều bất định thời gian | Phân đoạn | Dev `2022/23–2023/24` ($N=760$, M3) | Rolling-Origin `2015/16–2023/24` ($N=3.420$, M2) | Ý nghĩa định lượng |
| :--- | :--- | :---: | :---: | :--- |
| **Số trận đã đấu đầu mùa (`min_played`)** | Đầu mùa ($\le 3$ trận)<br>Đầu–Giữa ($4\text{–}9$ trận)<br>Giữa–Cuối ($\ge 10$ trận) | $n=81$: LL = `0.9253`<br>$n=122$: LL = `0.9115`<br>$n=557$: LL = `0.9656` | $n=363$: LL = **`0.9906`** (`\|ΔElo\|=100.3`)<br>$n=542$: LL = `0.9708` (`\|ΔElo\|=103.1`)<br>$n=2515$: LL = **`0.9665`** (`\|ΔElo\|=126.6`) | Trên mẫu lớn 9 mùa, 4 vòng đầu mùa có sai số dự báo cao hơn rõ rệt (`+0.0241` LL) do thông tin đầu mùa mỏng và phương sai Elo đầu mùa lớn. |
| **Mật độ ngày nghỉ (`rest_days`)** | Khai mùa (`NaN`)<br>Dày đặc ($\le 3$ ngày)<br>Bình thường ($4\text{–}10$ ngày)<br>Nghỉ dài ($>10$ ngày) | $n=20$: LL = `0.8623`<br>$n=153$: LL = `0.9729`<br>$n=458$: LL = `0.9615`<br>$n=129$: LL = `0.9110` | $n=92$: LL = `0.9763`<br>$n=661$: LL = `0.9455`<br>$n=2059$: LL = `0.9789`<br>$n=608$: LL = `0.9641` | Không nhất quán giữa Dev và Rolling-Origin; khớp với kết luận bác bỏ `H7` (`rest_days` không thêm tín hiệu ổn định). |
| **Độ biến động bất ngờ Elo 5 trận (`mean_elo_vol5`)** | T1 — Biến động thấp<br>T2 — Biến động vừa<br>T3 — Biến động cao<br>*Spearman corr vs LL* | `vol=0.2738` → LL **`0.9254`**<br>`vol=0.3748` → LL `0.9474`<br>`vol=0.4676` → LL **`0.9892`**<br>$r_s = +0.0703$ ($p = 0.0535$) | `vol=0.2762` → LL **`0.9243`**<br>`vol=0.3775` → LL `0.9840`<br>`vol=0.4714` → LL **`1.0020`**<br>$r_s = +0.0750$ ($p < 0.0001$) | **Phát hiện đắt giá:** Log Loss tăng đơn điệu `+0.064` (Dev) và **`+0.078`** (Rolling-Origin) từ nhóm ổn định sang nhóm biến động mạnh! |

Khi đưa `diff_elo_vol5` làm biến đầu vào cho LR trong Rolling-Origin (`H11-vol`), kết quả cho $\Delta\text{LL} = +0.0001$ (CI `[-0.0001, +0.0003]`, $p = 0.8935$). Điều này chứng minh một nguyên lý quan trọng của State-Space Modeling: **Độ biến động (Volatility $\sigma_t$) là tín hiệu của mô-men bậc 2 (độ rộng phân phối / rủi ro bất ngờ), không làm dịch chuyển trung bình (mô-men bậc 1) theo hướng đội nhà hay đội khách.** Do đó, nó **không nên** nhồi vào hồi quy tuyến tính làm biến đoán H/D/A, mà **nên** dùng để dựng dải tin cậy (Uncertainty Band) trên Tab 2 và cảnh báo *Độ rủi ro trận đấu (Volatility Risk)* trên Tab 1/Tab 3!

---

### Hướng 3: Sequence Deep Learning (LSTM / GRU / Temporal Transformer)

Đánh giá tính khả thi kỹ thuật và thống kê khi áp dụng kiến trúc chuỗi sâu (LSTM/GRU hoặc Transformer trên chuỗi trận của 2 đội):
1. **Ràng buộc kích thước mẫu & số chiều hiệu dụng:** Tập Train có $8.270$ trận ($\approx 413$ trận/CLB ở trạng thái 20 CLB/mùa), trong khi các đội mới lên hạng chỉ có $0\text{–}38$ trận gần nhất và bộ dữ liệu FotMob/xG bị khuyết $60\text{–}78\%$ ở nửa đầu giai đoạn 2000–2024. Với số lượng quan sát nhỏ như vậy, ngay cả một LSTM 1–2 tầng kết hợp attention đối xứng hai đội cũng dễ dàng có vài nghìn đến vài chục nghìn tham số tự do.
2. **Chứng cứ từ `M6 HistGB`:** Trên chính tập dữ liệu này, `HistGradientBoostingClassifier` đã được giữ cực kỳ bảo thủ (`max_depth=2..3`, `min_samples_leaf=50`, `L2=1.0`, `early_stopping=True`), nhưng vẫn đạt Dev Log Loss **`0.9597`** — **kém hơn mô hình chỉ dùng 1 biến `M1 LR Elo` (`0.9529`) tới `0.0068`**. Khi một mô hình cây nông đã overfit nhiễu bóng đá, không có cơ sở thực nghiệm nào cho thấy mạng hồi quy sâu sẽ tổng quát hóa tốt hơn trên $8.270$ trận.
3. **Đánh đổi minh bạch & vận hành ("Glass-Box"):** Pipeline hiện tại (`final_models.joblib` dung lượng ~`6.7 KB`, huấn luyện lại toàn tuyến ~20 giây, tất định `SEED=42`, cho phép giải thích từng hệ số chuẩn hóa và What-If trực tiếp) là tài sản cốt lõi của Dashboard V2. Sequence Deep Learning phá vỡ khả năng giải thích nhân quả đơn giản này và tăng rủi ro rò rỉ dữ liệu theo batch/sequence padding.

---

### Hướng 4: Monte Carlo Forward Path Simulation (Chuỗi giả lập phần còn lại mùa giải)

Khác với việc dùng chuỗi thời gian để dự đoán *từng trận đơn lẻ*, **Monte Carlo Forward Path Simulation** biến đầu ra hiện có của `Poisson + Dixon–Coles` ($\lambda_{H,m}, \lambda_{A,m}, \rho$) thành một **quá trình ngẫu nhiên mô phỏng toàn bộ các vòng đấu còn lại của mùa giải**, trả lời các câu hỏi chuỗi thời gian được ưa chuộng nhất ở sản phẩm thể thao chuẩn thị trường (Opta Supercomputer, FiveThirtyEight SPI): *Xác suất Vô địch, Top 4, Xuống hạng và Dải điểm kỳ vọng `[P10, P50, P90]` (Fan Chart) cho từng CLB.*

Để kiểm chứng tính khả thi định lượng **không chạm Test**, ta chạy thử nghiệm backtest trên **mùa Dev `2023/24`** tại điểm cắt giữa mùa (sau `190` trận đầu, mô phỏng `5.000` kịch bản cho `190` trận lượt về bằng `PoissonRegressor` chỉ fit trên dữ liệu trước vòng 20 của `2023/24`):

- **Hiệu năng tính toán:** Vector hóa hoàn toàn bằng NumPy chạy **`5.000` quỹ đạo × `190` trận trong `154,7 ms`** — hoàn toàn đủ nhanh để phục vụ API real-time hoặc cache theo mỗi lần cập nhật dữ liệu mới.
- **Độ chính xác dự báo điểm cuối mùa (từ nửa mùa GW19):**
  - `Liverpool` (42đ ở GW19): kỳ vọng `83,8đ` `[77–90]`, thực tế `82đ`, `P(Vô địch) = 41,2%`, `P(Top 4) = 99,7%`.
  - `Manchester City` (37đ ở GW19): kỳ vọng `83,4đ` `[77–90]`, thực tế `91đ`, `P(Vô địch) = 41,9%`, `P(Top 4) = 99,5%`.
  - `Arsenal` (40đ ở GW19): kỳ vọng `80,3đ` `[74–87]`, thực tế `89đ`, `P(Vô địch) = 16,2%`, `P(Top 4) = 98,2%`.
  - Nhóm cuối bảng: `Sheffield United` (`22,0đ` `[16–28]`, thực tế `16đ`, `P(Xuống hạng) = 99,4%`), `Burnley` (`26,5đ`, thực tế `24đ`, `94,6%`), `Luton` (`33,4đ`, thực tế `26đ`, `59,8%`).
  - **Tổng hợp toàn giải 20 CLB:** `MAE(điểm kỳ vọng cuối mùa vs thực tế) = 4,16 điểm`; độ bao phủ khoảng tin cậy 80% `[P10, P90]` đạt **`70,0%` (14/20 CLB)**.
- **Phân tích sai số độ bao phủ (`70%` vs `80%` danh nghĩa):** Vì nguyên mẫu tĩnh giữ cố định $(\lambda_{H,m}, \lambda_{A,m})$ tính tại GW19 cho cả 19 vòng còn lại, mô phỏng bỏ qua **hiệu ứng khuếch đại trạng thái động** (nếu một đội thắng liên tiếp ở vòng 20–25, Elo của họ tăng lên và kéo xác suất thắng vòng 26–38 tăng theo). Nâng cấp thành **Dynamic State-Space Monte Carlo** (cập nhật lại Elo + EWMA qua từng vòng bên trong mỗi đường mô phỏng) sẽ khôi phục đúng phương sai đuôi và đưa độ bao phủ `[P10, P90]` tiệm cận chuẩn `80%`.

---

## 5. Kiến trúc đề xuất tích hợp vào Pipeline (`modeling/`) & Dashboard (`dashboard/`)

### 5.1. Đề xuất mở rộng Pipeline (`modeling/`) & Thiết kế Giả thuyết `H11`

Để giữ nguyên triết lý kiểm chứng khoa học chặt chẽ của `modeling/hypothesis.py`, mọi nâng cấp chuỗi thời gian **phải vượt qua kiểm định `H11` trên Rolling-Origin (`2015/16–2023/24`, $N=3.420$)** trước khi được phép đưa vào mô hình chính hoặc đánh giá một lần trên Test:

```text
clean/matches.csv & features.csv
   │
   ▼ [Mở rộng Feature Engineering / modeling/time_series.py]
   ├─ (1) EWMA Form (α=0.15 cho Poisson goals; α=0.25 cho điểm) — song song với SMA-5
   ├─ (2) State-Space Uncertainty (Elo Volatility σ_t = rolling std surprise 5 trận + early-season RD)
   └─ (3) Macro Regime & Goal-Rate Drift (tỷ lệ bàn thắng giải đấu trượt 190/380 trận + COVID break flag)
   │
   ▼ [Kiểm định Giả thuyết H11 trên Rolling-Origin 2015/16–2023/24 (KHÓA TEST)]
   ├─ H11a: EWMA thay SMA-5 trong Poisson + Dixon-Coles (chấm theo Score Log-Lik & Goal MAE)
   ├─ H11b: Time-Decay Sample Weighting nhẹ (ξ=0.05) vs Không trọng số (ξ=0.00)
   └─ H11c: Macro Goal-Rate Intercept Calibration trong Poisson (bắt xu hướng +0.28 bàn hậu 2022)
   │
   ▼ [Forward Simulation Engine — modeling/season_sim.py (hoặc service backend)]
   └─ Dynamic Monte Carlo (N=5.000 kịch bản) cho các trận upcoming / phần còn lại mùa giải
       └─ Xuất: p_title, p_top4, p_relegation, pts_p10 / p50 / p90 theo vòng đấu
```

**Lưu ý quan trọng về cấu trúc `H11`:** Thử nghiệm ban đầu của chúng tôi cho thấy trên bài toán **phân loại H/D/A (`M2/M3 LR`)**, cả `H11a` (`Δ = -0.0001`, CI `[-0.0008, +0.0006]`), `H11b` (`ξ=0.05`: `Δ = +0.0003`, CI `[-0.0004, +0.0010]`) và `H11-vol` (`Δ = +0.0001`) đều **chưa đủ bằng chứng vượt `M3`** trên Log Loss H/D/A. Tuy nhiên, **`H11a` và `H11c` có tiềm năng thực sự ở nhánh dự báo bàn thắng (`PoissonRegressor` / `Score Matrix`)**, nơi EWMA giảm Goal MAE xuống `0.9571` và `avg_total_goals` có `ACF(1) = +0.552`.

### 5.2. Tích hợp gọn vào Dashboard Tab 2 (Chống phình UI)

Theo khuyến nghị từ báo cáo kiểm toán sản phẩm (`docs/PRODUCT_AUDIT_REPORT.md`), giao diện hiện tại **không nên mở thêm Tab 4 hay nhồi thêm thẻ rời trên Tab 1**. Mọi giá trị Time Series mới được lồng ghép trực tiếp vào **3 vị trí có sẵn trên Tab 2 (`Toàn cảnh mùa giải & CLB`)** và **1 nhãn nhỏ trên Tab 1/3**:

1. **Biểu đồ Elo 27 mùa CLB (`HistoricalEdaCharts.tsx`, Tab 2) → Bổ sung `Uncertainty Band (±1σ)`:**  
   Vẽ thêm dải mờ quanh đường Elo dựa trên `elo_vol5` / khoảng bất định đầu mùa (`min_played <= 3`), đi kèm trục Y chuẩn (`"Chỉ số sức mạnh (Elo)"`) và đường đứt nét `1500 (TB giải)`. Người dùng nhìn thấy ngay giai đoạn nào CLB thi đấu ổn định (dải hẹp) và giai đoạn nào CLB thất thường khó đoán (dải rộng).
2. **Biểu đồ Xu hướng 27 mùa (`HistoricalEdaCharts.tsx`, Tab 2) → Bổ sung chế độ `Tổng bàn thắng/trận` + Chú thích điểm gãy cấu trúc:**  
   Gắn `markArea` / `markPoint` rõ ràng cho **COVID `2020/21` ($z = -3,95$)** và **Làn sóng bàn thắng hậu 2022 (`2022/23–2025/26`: `2,95` vs `2,67` bàn/trận)**, kèm ghi chú mùa `2026/27*` mới đá 80 trận.
3. **Đường đua mùa giải (`SeasonRaceChart.tsx`) & BXH (`StandingsTable.tsx`, Tab 2) → Thêm toggle `Dự báo cuối mùa (Fan Chart)`:**  
   Khi mùa giải đang diễn ra (`upcoming > 0` hoặc chọn điểm cắt giữa mùa), người dùng có thể bật lớp phủ **Fan Chart `[P10 – P50 – P90]`** kéo dài đường điểm từ vòng hiện tại tới vòng 38, cùng 3 cột xác suất nhỏ (`Vô địch %`, `Top 4 %`, `Xuống hạng %`) trong bảng BXH. Không tạo trang mới, giữ nguyên bố cục 3 tab gọn gàng.
4. **Cảnh báo *Độ bất định / Rủi ro địa chấn* (Tab 1 & Tab 3):**  
   Dùng phân vị `mean_elo_vol5` (nhóm T3 có Log Loss cao hơn nhóm T1 `+0.064` trên Dev và `+0.078` trên Rolling-Origin) để gắn badge ngữ cảnh *"Biến động phong độ cao — Dễ xảy ra bất ngờ"* thay vì nhồi thêm một biến vô hiệu vào mô hình dự đoán.

---

## 6. Khuyến nghị hành động

| Nhóm hành động | Hạng mục cụ thể | Tác động kỳ vọng | Mức ưu tiên & Lý do định lượng |
| :--- | :--- | :--- | :--- |
| **NÊN LÀM NGAY**<br>*(Giá trị cao, không rủi ro overfit mô hình chính)* | **1. Tích hợp Monte Carlo Forward Path Simulation cho Tab 2** | Tạo tính năng đột phá tương đương Opta / FiveThirtyEight (`Fan Chart`, `% Vô địch / Top 4 / Xuống hạng`). | **Cao:** Chạy 5.000 đường mô phỏng chỉ mất `154,7 ms`; dùng trực tiếp mô hình `Poisson + Dixon–Coles` sẵn có khi có lịch `upcoming`. |
| | **2. Hiển thị Structural Break Annotations & Elo Uncertainty Band trên Tab 2** | Nâng chất lượng kể chuyện KHDL của Tab 2 từ "mô tả tĩnh" lên "phân tích chuỗi thời gian có ngữ cảnh". | **Cao:** Trực quan hóa trực tiếp hai kết quả đã chứng minh (`z = -3,95` ở COVID `2020/21` và `+0,078` LL ở nhóm `elo_vol5` cao). |
| | **3. Gắn chỉ báo Volatility Risk (`mean_elo_vol5`) cho Tab 1 / Tab 3** | Giải thích cho người dùng khi nào xác suất AI dễ gặp bất ngờ (dù không đổi điểm số kỳ vọng). | **Trung bình–Cao:** Khai thác tín hiệu phương sai bậc 2 ($r_s = +0.0750, p < 0.0001$) mà không làm hỏng độ hiệu chỉnh `M3`. |
| **NÊN THỬ NGHIỆM LÀM `H11`**<br>*(Kiểm định chặt trên Rolling-Origin trước khi chốt)* | **4. Kiểm định `H11a` (EWMA $\alpha=0.15\text{–}0.35$) & `H11c` (Macro Goal Intercept) riêng cho nhánh Poisson / Dixon–Coles** | Có thể hạ nhẹ `Goal MAE` (`0.9588 → 0.9571`) và thích nghi đợt tăng bàn thắng hậu 2022 (`2,95` bàn/trận). | **Trung bình:** Cần test chính thức trên Rolling-Origin theo `score_log_likelihood` và `MAE` trước khi quyết định thay `SMA-5`. |
| | **5. Nâng cấp Dynamic State-Space Monte Carlo (cập nhật Elo/EWMA trong vòng lặp mô phỏng)** | Khắc phục thiếu phân tán đuôi (`coverage 70% → ~80%`) cho Fan Chart mùa giải. | **Trung bình:** Làm sau khi hoàn thiện bộ mô phỏng tĩnh bước 1. |
| **KHÔNG NÊN LÀM**<br>*(Lãng phí công sức hoặc phản tác dụng)* | **6. Thay mô hình trận đấu bằng ARIMA / SARIMA / Prophet đơn biến** | Giảm mạnh chất lượng dự báo, không xử lý được lịch bất đều `2–107 ngày` và cặp đối đầu. | **Loại bỏ:** Sai bản chất bài toán (*Irregular Dyadic Panel*). |
| | **7. Dùng Sequence Deep Learning (LSTM / GRU / Temporal Transformer) thay `M3`** | Dễ overfit tương tự `M6 HistGB` (`0.9597` vs `0.9526`), mất khả năng giải thích Glass-Box. | **Loại bỏ:** Mẫu Train `8.270` trận với tỷ lệ nhiễu bóng đá không ủng hộ kiến trúc sâu. |
| | **8. Áp Time-Decay Weighting mạnh ($\xi \ge 0.25$) lên toàn bộ `M3 LR`** | Làm suy giảm hiệu năng có ý nghĩa thống kê (`+0.0041` LL trên Rolling-Origin tại $\xi=0.25$). | **Loại bỏ:** Làm giảm $N_{\text{eff}}$ không cần thiết khi quan hệ Elo–Xác suất ổn định qua thời gian. |
