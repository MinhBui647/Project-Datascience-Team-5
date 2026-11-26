# Kịch Bản & Nội Dung Slide Thuyết Trình Cuối Kỳ — Nhóm 5 (9 Thành Viên)

**Đề tài:** Hệ Thống Khoa Học Dữ Liệu Đầu–Cuối Dự Đoán Kết Quả & Tỷ Số Giải Ngoại Hạng Anh (EPL 2000/01 – 2026/27)  
**Người biên soạn & điều phối tổng thể:** Thành viên 9 — **Đỗ Lê Hoàng (202416208)**

---

## PHẦN A: PHÂN CHIA THỜI LƯỢNG & NỘI DUNG TRÌNH BÀY CHO 9 THÀNH VIÊN
*(Thiết kế theo khung bảo vệ tiêu chuẩn 20–25 phút cho cả nhóm 9 người: mỗi thành viên trình bày 2–2,5 phút, bám sát đúng sản phẩm thực tế đã code).*

| Thứ tự | Thành viên | Vai trò | Số Slide | Thời lượng | Trọng tâm thuyết trình & Điểm nhấn kỹ thuật (Key Takeaways) |
| :---: | :--- | :--- | :---: | :---: | :--- |
| **Mở đầu** | **TV9 — Đỗ Lê Hoàng** | Project Integration & Reporting | Slide 1–2 | 2,0 phút | Giới thiệu bài toán, mục tiêu dự đoán ($H/D/A$ & Tỷ số), bức tranh kiến trúc tổng thể 9 phân hệ (End-to-End Pipeline). |
| **1** | **TV1 — Lê Trường Giang** | Web Crawling | Slide 3–4 | 2,5 phút | Thu thập 7 nguồn dữ liệu qua 27 mùa giải (172 trường thuộc tính), giải pháp chống chặn IP, nén Chiến thuật A (`.tar.gz` cho >10.700 file JSON) và tự động hóa hàng ngày bằng GitHub Actions. |
| **2** | **TV3 — Vũ Đình Đồng** | Big Data Management | Slide 5–6 | 2,5 phút | Kiến trúc lưu trữ đám mây Hugging Face Hub kết hợp PostgreSQL (`epl_raw_storage_v2`) quản lý 8,5 triệu tham chiếu JSONB/CSV theo Snapshot (#368/#369), cơ chế Incremental Auto-Ingest, Auto-Recovery và Read-only Handover. |
| **3** | **TV2 — Bùi Anh Minh** | Data Integration & Preparation | Slide 7–8 | 2,5 phút | Pipeline 6 giai đoạn ghép nối nguồn, chuẩn hóa 46 CLB & 88 trọng tài, 11 quy tắc làm sạch, kỹ nghệ 98 đặc trưng trước trận (Elo động, rolling 5 trận, xG, FotMob, `league_home_adv380`) và **124/124 bài test QA chống rò rỉ dữ liệu**. |
| **4** | **TV4 — Vũ Hoàng Dương** | Exploratory Data Analysis | Slide 9–10 | 2,5 phút | Kiểm toán độc lập (254 kiểm tra, tái tạo 43 cột lịch sử sai khác 0), phân phối bàn thắng (2,73 bàn/trận), sự sụp đổ lợi thế sân nhà mùa COVID-19 (2020/21), phân tích tương quan có điều kiện theo Elo và đề xuất **9 giả thuyết khoa học (`H1–H9`)**. |
| **5** | **TV5 — Đoàn Quốc Khánh** | Link Analysis | Slide 11–12 | 2,5 phút | Đồ thị đối đầu 46 CLB (mật độ 0,775), PageRank suy giảm theo thời gian (half-life 365 ngày, tương quan Spearman **0,937** với BXH cuối mùa), trích xuất 9 biến `gr_*` và kiểm định **H4, H10** (chứng minh tính dư thừa thông tin với Elo: $r = 0,65–0,94$). |
| **6** | **TV7 — Mỵ Duy Hải Anh** | Predictive Modeling | Slide 13–14 | 2,5 phút | Chia tập Train/Dev/Test theo mùa (8.270 / 760 / 840 trận), xây dựng **Poisson + Dixon–Coles** ($\rho = -0,0351$, `lam_diff` out-of-fold 5-fold) và chuỗi mô hình `M0–M7`; kiểm định `H1–H9` bằng Rolling-Origin (Elo, Phong độ, xG đều có ích); M3 đạt Log Loss **1,0118**, Acc **49,6%** (vượt M0 `1,0854` / `41,4%`). |
| **7** | **TV8 — Lưu Hoàng Phương** | Model Evaluation | Slide 15–16 | 2,5 phút | *(Khung chờ ghép kết quả TV8)*: Chia tập theo thời gian (Time-based Expanding Window), bảng so sánh Log Loss, Brier Score, Macro-F1, MAE/RMSE tỷ số, biểu đồ hiệu chuẩn xác suất (Calibration) và tổng kết kiểm định giả thuyết `H1–H10`. |
| **8** | **TV6 — Hồ Viết Mạnh** | Data Visualization & Dashboard | Slide 17–18 | 2,0 phút | *(Khung chờ ghép kết quả TV6)*: Demo trực tiếp Dashboard: tra cứu phong độ CLB, đồ thị mạng lưới đối đầu, chọn cặp đấu xem xác suất Thắng/Hòa/Thua & Tỷ số dự đoán so với thực tế. |
| **Kết thúc** | **TV9 — Đỗ Lê Hoàng** | Project Integration & Reporting | Slide 19–20 | 1,5 phút | Demo 1-click `python run_pipeline.py`, tổng kết hạn chế, bài học kinh nghiệm về chống Data Leakage & quản trị dự án 9 thành viên. |

---

## PHẦN B: NỘI DUNG CHI TIẾT TỪNG SLIDE (SLIDE-BY-SLIDE DECK)

<!-- slide -->
### SLIDE 1: TRANG BÌA (TITLE SLIDE)
* **Tiêu đề chính:** DỰ ĐOÁN KẾT QUẢ VÀ TỶ SỐ TRẬN ĐẤU NGOẠI HẠNG ANH (EPL) DỰA TRÊN DỮ LIỆU ĐA NGUỒN, PHÂN TÍCH MẠNG LƯỚI VÀ HỌC MÁY
* **Phụ đề:** Báo cáo Cuối kỳ Môn Khoa học Dữ liệu — Nhóm 5
* **Danh sách 9 thành viên & phân công:**
  1. Lê Trường Giang (202416187) — Web Crawling
  2. Bùi Anh Minh (202400059) — Data Integration & Preparation
  3. Vũ Đình Đồng (202400036) — Big Data Management
  4. Vũ Hoàng Dương (202416175) — Exploratory Data Analysis
  5. Đoàn Quốc Khánh (202416243) — Link Analysis
  6. Hồ Viết Mạnh — Data Visualization & Dashboard
  7. Mỵ Duy Hải Anh — Predictive Modeling
  8. Lưu Hoàng Phương (202416317) — Model Evaluation
  9. Đỗ Lê Hoàng (202416208) — Project Integration & Reporting

---

<!-- slide -->
### SLIDE 2: BÀI TOÁN, THÁCH THỨC & KIẾN TRÚC TỔNG THỂ (TV9 — Đỗ Lê Hoàng)
* **Mục tiêu kép:**
  1. Dự đoán **Xác suất kết quả trận đấu** $(P_H, P_D, P_A)$ với $P_H + P_D + P_A = 1$.
  2. Dự đoán **Số bàn thắng kỳ vọng & Tỷ số chính xác** $(\hat{y}_{\text{home}}, \hat{y}_{\text{away}})$.
* **3 Thách thức cốt lõi trong dự đoán bóng đá:**
  * *Độ nhiễu tự nhiên cao:* Bóng đá là môn thể thao ghi ít bàn thắng (trung bình 2,73 bàn/trận), tỷ lệ Hòa chiếm gần 25%.
  * *Bất đồng nhất dữ liệu đa nguồn:* Tên đội bóng, định dạng ngày giờ, độ phủ chỉ số (xG chỉ có từ 2014/15, FotMob từ 2010/11) khác nhau giữa các nguồn.
  * *Bẫy rò rỉ dữ liệu tương lai (Temporal Data Leakage):* Chỉ một sai sót nhỏ khi lấy trung bình hoặc chia tập ngẫu nhiên sẽ làm mô hình "nhìn trước tương lai".
* **Kiến trúc giải pháp của Nhóm 5:** Quy trình 6 tầng khép kín từ `7 Nguồn Web/API` $\rightarrow$ `Hugging Face & PostgreSQL Raw Storage` $\rightarrow$ `Clean & Feature Store (124 QA checks)` $\rightarrow$ `EDA & Link Analysis (10 Giả thuyết H1-H10)` $\rightarrow$ `ML & Poisson Modeling` $\rightarrow$ `Interactive Dashboard`.

---

<!-- slide -->
### SLIDE 3: THU THẬP DỮ LIỆU ĐA NGUỒN — 27 MÙA GIẢI EPL (TV1 — Lê Trường Giang)
* **Phạm vi thu thập:** Từ mùa **2000/01 đến 2026/27** (27 mùa giải, ~10.700 trận đấu thô, 172 trường thuộc tính).
* **Ma trận 7 nguồn dữ liệu bổ trợ lẫn nhau:**
  * `Football-Data.co.uk` (32 files): Tỷ số H1/FT, sút, phạt góc, thẻ phạt, trọng tài, tỷ lệ cược nhà cái (Bet365, Pinnacle, Market Avg).
  * `Understat` (4.633 JSON files): Tọa độ cú sút $(X, Y)$, bàn thắng kỳ vọng (`xG`, `npxG`, `xGChain`, `xGBuildup`).
  * `FotMob / Sofascore` (6.146 JSON files): Kiểm soát bóng, Big Chances, sút trong/ngoài vòng cấm, chạm bóng vòng cấm, `xGOT`.
  * `Transfermarkt`, `FBref`, `FPL API`, `Open-Meteo`: Định giá đội hình, khán giả, sân vận động, thời tiết UK.

---

<!-- slide -->
### SLIDE 4: KIẾN TRÚC CRAWLER, NÉN CHIẾN THUẬT A & TỰ ĐỘNG HÓA CI/CD (TV1 — Lê Trường Giang)
* **Xử lý kỹ thuật khi cào dữ liệu quy mô lớn:**
  * Cơ chế Retry với Exponential Backoff, xoay vòng User-Agent, lưu vết URL nguồn, timestamp và nhật ký lỗi.
  * **Chiến thuật A (Archive Strategy):** Đóng gói hơn 10.700 file JSON nhỏ của Understat và FotMob thành các khối `.tar.gz`, giúp tăng tốc độ đồng bộ đám mây gấp 20 lần và tránh lỗi Rate Limit của Hugging Face.
* **Tự động hóa cào gia tăng (Incremental Daily Crawl):**
  * Thiết lập GitHub Actions (`.github/workflows/daily_epl_crawl.yml`) tự động chạy lúc 03:00 UTC hàng ngày, chỉ cào các trận mới diễn ra của mùa 2026/27 và đồng bộ thẳng lên kho `Toibinguz/epl-premier-league-dataset`.

---

<!-- slide -->
### SLIDE 5: QUẢN LÝ DỮ LIỆU LỚN & LƯU TRỮ BẤT BIẾN (TV3 — Vũ Đình Đồng)
* **Kiến trúc lưu trữ 2 tầng (Cloud Lakehouse + Relational/Document DB):**
  * **Tầng phân phối đám mây:** Hugging Face Dataset Hub lưu trữ tập trung `raw_data/`, `2026_2027_new/`, `clean/`.
  * **Tầng quản trị cơ sở dữ liệu (`epl_raw_storage_v2` trên PostgreSQL):**
    * Lưu trữ nguyên bản dữ liệu thô dưới dạng `JSONB` (`raw.raw_records.raw_data`) gắn với bảng quản lý phiên bản tập tin (`raw.file_observations`) và lịch sử Snapshot.
    * Quy mô đã kiểm chứng (Snapshot #368/#369): **298 tập tin nguồn độc lập**, quản lý **8.502.616 tham chiếu bản ghi logic**.

---

<!-- slide -->
### SLIDE 6: ĐỒNG BỘ GIA TĂNG, AUTO-RECOVERY & HANDOVER (TV3 — Vũ Đình Đồng)
* **Cập nhật dữ liệu mới không cần xử lý lại toàn bộ lịch sử (Incremental Ingestion):**
  * Đối chiếu mã băm SHA256 của từng file trên Hugging Face revision mới với manifest trong DB.
  * File không đổi được liên kết tái sử dụng (`incremental_reuse_linker.py`); chỉ những file JSON/CSV mới hoặc thay đổi mới được parse và ghi vào Snapshot mới.
* **Độ tin cậy cấp hệ thống (Enterprise Reliability):**
  * Cơ chế `Controlled Auto-Recovery` có checkpoint journal và retry tự động khi đứt kết nối mạng/DB.
  * Đạt **1.968 bài kiểm thử tự động (Unit & Integration Tests PASSED)**.
  * Giao diện bàn giao dữ liệu chỉ đọc (`raw_data_access.py`) khóa cứng `transaction_read_only=on` qua mạng nội bộ Tailscale VPN.

---

<!-- slide -->
### SLIDE 7: TÍCH HỢP DỮ LIỆU & LÀM SẠCH 6 GIAI ĐOẠN (TV2 — Bùi Anh Minh)
* **Giải quyết xung đột đa nguồn (`Data integration and preprocessing/`):**
  * **Chuẩn hóa thực thể:** Ánh xạ hàng trăm biến thể tên đội bóng (VD: *"Man United"*, *"Manchester Utd"*, *"Man Utd"*) về **46 mã `club_id` duy nhất** và chuẩn hóa 88 trọng tài.
  * **Ghép nối đa nguồn (Multi-source Join):** Kết nối Football-Data + Understat + FotMob + Transfermarkt theo khóa `(season, home_club_id, away_club_id)` với dung sai lịch đấu $\le 1$ ngày; kiểm tra chéo tỷ số giữa các nguồn (`mismatches.csv = 0` xung đột).
* **Bộ 11 quy tắc làm sạch & chuẩn hóa:**
  * Đảm bảo miền giá trị vật lý: Bàn thắng H1 $\le$ FT, Sút trúng đích $\le$ Tổng sút, Kiểm soát bóng $\text{Home} + \text{Away} = 100 \pm 2\%$.
  * Chuẩn hóa tỷ lệ cược nhà cái sang xác suất ngụ ý đã khử biên lợi nhuận (Overround removal): $P_H^{\text{odds}} + P_D^{\text{odds}} + P_A^{\text{odds}} = 1,0$.
* **Sản phẩm bảng trận đấu sạch:** `clean/matches.csv` (**9.870 trận $\times$ 106 cột**).

---

<!-- slide -->
### SLIDE 8: KỸ NGHỆ 98 ĐẶC TRƯNG TRƯỚC TRẬN & 124 KIỂM ĐỊNH QA (TV2 — Bùi Anh Minh)
* **Bảng đặc trưng `clean/features.csv` (9.870 trận $\times$ 113 cột, 98 biến dự báo trước trận):**
  * **Sức mạnh dài hạn:** Hệ thống điểm **Elo động** (`home_elo`, `away_elo`, `elo_diff`, `elo_home_win_prob`) có trọng số hiệu số bàn thắng và hồi quy đầu mùa.
  * **Phong độ ngắn hạn (Rolling 5 trận):** Điểm số (`points5`), bàn thắng/thua (`goals_for5`, `goals_against5`), sút trúng đích, `xg5`, `xga5`, sức mạnh đối thủ (`opp_elo5`), hiệu suất vượt Elo (`perf_vs_elo5`) và thống kê lối chơi FotMob (`possession5`, `big_chances5`, `box_touches5`, `xgot5`).
  * **Đặc trưng bối cảnh & phản hồi từ EDA:** Phong độ riêng sân nhà/sân khách, thứ hạng tạm thời trong mùa (`position_diff`), lịch sử đối đầu 5 trận (`h2h_*`), độ đầy cửa sổ (`window_n5`, `xg_n5`, `fm_n5`), cờ đội mới lên hạng (`promoted`), và lợi thế sân nhà trượt 380 trận (`league_home_adv380`).
* **Chốt chặn chất lượng tự động (`validate.py`):**
  * **124 / 124 bài kiểm tra QA PASSED tuyệt đối (0 Failed)**.
  * Kiểm chứng chống rò rỉ dữ liệu (`leakage_check_passed = True`): Mọi biến tại thời điểm $t$ chỉ dùng dữ liệu $< t$.

---

<!-- slide -->
### SLIDE 9: KHÁM PHÁ DỮ LIỆU (EDA) — PHÂN PHỐI & LỢI THẾ SÂN NHÀ (TV4 — Vũ Hoàng Dương)
* **Kiểm toán độc lập trước khi phân tích (`audit.py`):**
  * Thực hiện **254 bài kiểm tra độc lập (0 Failed)**; tự viết lại thuật toán tái tạo 43 cột lịch sử trên toàn bộ 9.870 trận và xác nhận **0 ô sai khác** so với bảng của Thành viên 2.
* **Các phát hiện thống kê cốt lõi (24 mùa giải đủ 380 trận = 9.120 trận):**
  * **Tỷ lệ kết quả:** Chủ nhà thắng **45,6%** | Hòa **24,8%** | Khách thắng **29,6%** (Tỷ lệ lớp lớn nhất / nhỏ nhất là $1,84$ lần $\rightarrow$ theo dõi riêng Recall lớp Hòa nhưng không cần oversampling thô bạo).
  * **Phân phối bàn thắng:** Chủ nhà ghi trung bình **1,54 bàn/trận**, Đội khách ghi **1,19 bàn/trận** (Tổng **2,73 bàn/trận**).
  * **Lợi thế sân nhà & Cú sốc COVID-19:** Trung bình chủ nhà hơn khách **+0,35 bàn/trận** (KTC Bootstrap 95%: `[0,30; 0,39]`). Riêng mùa **2020/21** (đá sân không khán giả), lợi thế tỷ lệ thắng sân nhà rơi xuống **-2,4%** (so với đỉnh +26,8% mùa 2009/10).
* *(Minh họa trên Slide: Ghép Hình `03_outcomes_goals.png` và Hình `06_home_advantage.png` từ `reports/eda_matches_features/figures/`)*.

---

<!-- slide -->
### SLIDE 10: TƯƠNG QUAN ĐẶC TRƯNG, BẤT THƯỜNG & 9 GIẢ THUYẾT MÔ HÌNH (TV4 — Vũ Hoàng Dương)
* **Phân tích mối liên hệ với kết quả trận đấu:**
  * Tương quan đơn biến (Spearman với hiệu số bàn): `odds_home_prob` ($0,460$) > `elo_diff` ($0,426$) > `diff_ppg` ($0,355$) > `diff_xg5` ($0,333$) > `diff_shots_on_target5` ($0,305$) > `diff_points5` ($0,274$).
  * **Khi điều kiện hóa theo sức mạnh Elo tương đương:** Chênh lệch tỷ lệ thắng theo điểm phong độ 5 trận và H2H co hẹp về gần 0, nhưng chênh lệch theo **`diff_xg5`** vẫn giữ mức **+6,79 điểm %** $\rightarrow$ xG phản ánh chất lượng cơ hội thực chất hơn bàn thắng ngắn hạn.
* **Phát hiện dữ liệu thiếu theo cấu trúc thời gian (Structured Missingness):**
  * Không được `dropna` toàn bảng (sẽ mất >79% số trận lịch sử trước 2014/15) hoặc điền `0` vô căn cứ cho `xG` và `FotMob`.
* **Chuyển giao 9 Giả thuyết Khoa học (`H1` – `H9` trong `hypotheses.csv`)** để bộ phận Modeling & Evaluation kiểm định bằng Log Loss và Brier Score trên các lát cắt thời gian.
* *(Minh họa trên Slide: Ghép Hình `08_feature_associations.png` và Hình `09_strength_conditioned.png`)*.

---

<!-- slide -->
### SLIDE 11: PHÂN TÍCH MẠNG LƯỚI ĐỐI ĐẦU — LINK ANALYSIS (TV5 — Đoàn Quốc Khánh)
* **Biểu diễn Đồ thị Đối đầu Premier League (46 CLB — 9.870 trận):**
  * **Nodes (46):** Các CLB từng tham dự EPL từ 2000/01. **Edges (802 cặp vô hướng):** Mật độ đồ thị đạt **0,775** (nhóm "Big 6" và Everton có bậc liên kết cao nhất, gặp 44–45/45 đối thủ).
  * **Cộng đồng mạng lưới (Louvain Modularity = 0,042):** Không tồn tại ốc đảo cục bộ vì thể thức đấu vòng tròn, chỉ tách nhẹ theo niên đại tham dự giải.
* **Trích xuất 9 Đặc trưng Đồ thị Động Chống Rò rỉ (`gr_*`):**
  * Tại mỗi ngày dự đoán $D$, chỉ dựng đồ thị từ các trận trong 3 năm trước $D$ với trọng số suy giảm mũ theo thời gian (**half-life = 365 ngày**).
  * Điểm trận đấu chuyển hóa thành dòng chảy quyền lực từ đội thua sang đội thắng. Chỉ số **PageRank đối đầu** đạt tương quan hạng Spearman **0,937** với vị trí BXH cuối mùa!
  * Tính thêm: Ưu thế đối thủ chung (`gr_common_opp_diff`), Bắc cầu 2 bước (`gr_trans2_diff`), Đối đầu có trọng số thời gian (`gr_h2h_share`, `gr_h2h_gd`).
* *(Minh họa trên Slide: Ghép Hình `1b_mang_luoi_noi_bat.png` và Hình `2_pagerank_vs_bxh.png` từ `link_analysis/figures/`)*.

---

<!-- slide -->
### SLIDE 12: KIỂM ĐỊNH GIẢ THUYẾT ĐỒ THỊ (H4 & H10) — PHÁT HIỆN VỀ SỰ DƯ THỪA ĐẶC TRƯNG (TV5 — Đoàn Quốc Khánh)
* **Thiết kế kiểm định nghiêm ngặt:** Rolling Expanding Window từng mùa từ `2010/11` đến `2026/27` (**6.140 trận kiểm thử**), đánh giá bằng **Log Loss**, **Brier Score** và **Bootstrap 95% CI theo cặp**.
* **Kết quả thực nghiệm (Gradient Boosting & Logistic Regression):**
  * Khi đứng độc lập, **5 biến đồ thị (`gr_*`) đạt Log Loss `0,9914`**, mạnh gần tương đương **`elo_diff` (`0,9887`)**.
  * Tuy nhiên, khi ghép thêm 5 biến đồ thị vào bộ 85 đặc trưng chuẩn (hoặc ghép H2H vào Elo + Phong độ):
    * **Giả thuyết H10 (Đồ thị bổ sung cho 85 biến):** Log Loss từ `0,9835` $\rightarrow$ `0,9845` ($\Delta = +0,0011$, KTC 95% `[-0,0009; +0,0029]`) $\rightarrow$ **Không cải thiện**.
    * **Giả thuyết H4 (H2H bổ sung cho Elo + Phong độ):** Log Loss giữ nguyên `0,9911` $\rightarrow$ `0,9911` (GBDT) và `0,9810` $\rightarrow$ `0,9812` (LogReg) $\rightarrow$ **Không cải thiện**.
* **Giải thích bản chất Khoa học Dữ liệu:**
  * Tương quan Pearson giữa `gr_common_opp_diff`, `gr_trans2_diff`, `gr_pagerank_log_ratio` với `elo_diff` lên tới **0,65 – 0,94**. Cả Elo và đồ thị đối đầu đều nén thông tin từ cùng một chuỗi kết quả thắng/thua quá khứ $\rightarrow$ chứng minh định lượng hiện tượng **Feature Redundancy**.
* *(Minh họa trên Slide: Hình `4_danh_gia.png` từ `link_analysis/figures/`)*.

---

<!-- slide -->
### SLIDE 13: MÔ HÌNH HÓA — POISSON + DIXON–COLES & HỆ MÔ HÌNH M0–M7 (TV7 — Mỵ Duy Hải Anh)
* **Chiến lược chia tập chống rò rỉ dữ liệu tuyệt đối:**
  * **Train (`2000/01 – 2021/22`):** 8.270 trận | **Dev (`2022/23 – 2023/24`):** 760 trận (chọn mô hình & siêu tham số) | **Test (`2024/25 – 2026/27`):** 840 trận (đánh giá **đúng 1 lần**).
  * Tiền xử lý trong `Pipeline` (fit duy nhất trên tập huấn luyện): `SimpleImputer(median) → ClipPercentile(1, 99) → StandardScaler`.
* **Mô hình Tỷ số (`poisson_dc.py`):**
  * 2 mô hình `PoissonRegressor` (`alpha = 0,01`) dự đoán $\lambda_{\text{home}}, \lambda_{\text{away}}$, kết hợp hiệu chỉnh **Dixon–Coles** ($\rho = -0,0351$) cho các tỷ số thấp (`0-0, 1-0, 0-1, 1-1`).
  * Đặc trưng `lam_diff` đưa sang Logistic Regression được tính **5-fold Out-of-Fold (`GroupKFold` theo mùa)** để chống overfit.
* **Hệ thống 8 mô hình phân loại H/D/A (`M0–M7`):** Từ Baseline tần suất (`M0`), LR Elo (`M1`), LR 6 cột (`M2`), **LR 6 cột + `lam_diff` (`M3` — mô hình chọn cuối)**, Dixon–Coles (`M4`), LR+ (`M5`), HistGradientBoosting (`M6`) đến Blend (`M7`).

---

<!-- slide -->
### SLIDE 14: KẾT QUẢ THỰC NGHIỆM TẬP TEST & KIỂM ĐỊNH GIẢ THUYẾT H1–H9 (TV7 — Mỵ Duy Hải Anh)
* **Bảng xếp hạng trên Tập Test (840 trận mùa `2024/25 – 2026/27`, không dùng Odds):**
  * `M0 Frequency`: Log Loss **1,0854** | RPS **0,2323** | Acc **41,4%**
  * **`M3 LR 6 + lam_diff` (Chọn cuối):** Log Loss **1,0118** | RPS **0,2069** | Brier **0,6071** | Acc **49,6%** (+8,2% so với M0)
  * `M4 Dixon–Coles`: Log Loss **1,0091** | RPS **0,2061** | Brier **0,6053** | Acc **50,2%**
  * *(Tham chiếu) Nhà cái:* Log Loss **0,9955** | RPS **0,2016** | Acc **51,4%**
  * **Dự đoán số bàn thắng:** MAE bàn nhà **0,969** | MAE bàn khách **0,850** | Đúng chính xác tỷ số **8,5%**.
* **Kết quả Kiểm định Rolling-Origin (`2015/16 – 2023/24`, ~3.400 trận, Bootstrap 2.000 lần):**
  * **Có ích có ý nghĩa thống kê:** `H1` Elo ($\Delta\text{LL} = -0,0947$), `H2` Phong độ ($\Delta\text{LL} = -0,0015$), `H3` xG/xGA ($\Delta\text{LL} = -0,0032$).
  * **Không có bằng chứng cải thiện thêm:** `H4` (H2H), `H5` (lợi thế sân nhà trượt), `H6` (phong độ theo sân), `H7` (rest days/lên hạng), `H8` (FotMob).
* *(Minh họa trên Slide: Ghép `hypothesis_tests.png` và `reliability_test.png` từ `clean/modeling_outputs/`)*.

---

<!-- slide -->
### SLIDE 15–16: ĐÁNH GIÁ MÔ HÌNH & TỔNG KẾT 10 GIẢ THUYẾT (TV8 — Lưu Hoàng Phương)
*(Khung cấu trúc chuẩn đã được Thành viên 9 thiết kế sẵn cho Thành viên 8)*:
* **Slide 15 — Chiến lược Chia tập Theo Thời gian & Bảng So sánh Mô hình:**
  * Thiết lập Time-based Split (không để rò rỉ dữ liệu tương lai).
  * Bảng đối chiếu toàn diện: **Log Loss, Brier Score, Accuracy, Macro-F1, Recall lớp Hòa** (cho bài toán $H/D/A$) và **MAE, RMSE, Exact Score Hit Rate** (cho bài toán tỷ số).
* **Slide 16 — Phân tích Độ tin cậy Xác suất (Calibration), Phân tích Lỗi & Kết luận Giả thuyết H1–H10:**
  * Biểu đồ Reliability Diagram (Calibration Curve) kiểm tra xem khi mô hình dự đoán $70\%$ chủ nhà thắng thì thực tế chủ nhà có thắng $\approx 70\%$ không.
  * Phân tích các trận bất ngờ lớn (Big Upsets: đội Elo thấp thắng đậm đội Elo cao) và bảng tổng kết trạng thái **Ủng hộ / Bác bỏ** cho toàn bộ 10 giả thuyết `H1–H10`.

---

<!-- slide -->
### SLIDE 17–18: TRỰC QUAN HÓA DỮ LIỆU & DASHBOARD DỰ ĐOÁN (TV6 — Hồ Viết Mạnh)
*(Khung cấu trúc chuẩn đã được Thành viên 9 thiết kế sẵn cho Thành viên 6)*:
* **Slide 17 — Hệ thống Biểu đồ Phân tích Tương tác:**
  * Diễn biến phong độ Elo & xG của từng CLB theo thời gian; so sánh hiệu suất Sân nhà vs Sân khách; trực quan hóa mạng lưới đối đầu 46 CLB từ kết quả Link Analysis.
* **Slide 18 — Giao diện Dashboard Dự đoán Trận đấu & Đối chiếu Thực tế:**
  * Người dùng chọn **Đội chủ nhà** và **Đội khách**: Hiển thị thanh xác suất Thắng – Hòa – Thua, tỷ số dự đoán, thông số phong độ 5 trận gần nhất và đối chiếu với kết quả thực tế sau khi vòng đấu khép lại.

---

<!-- slide -->
### SLIDE 19–20: TÍCH HỢP HỆ THỐNG, HƯỚNG DẪN TÁI LẬP & KẾT LUẬN (TV9 — Đỗ Lê Hoàng)
* **Slide 19 — Quy trình Tích hợp Tự động (`run_pipeline.py`) & Kiểm soát Chất lượng:**
  * Hợp nhất 5 nhánh Git độc lập về kiến trúc thống nhất, giải quyết triệt để xung đột đường dẫn (`clean/` vs `data/clean/`) và đồng bộ nâng cấp schema `master_features.csv` (**9.870 trận $\times$ 122 cột**).
  * Tái chạy kiểm định toàn dự án chỉ với 1 lệnh: `python run_pipeline.py` (124 QA checks của TV2 + 254 Audit checks của TV4 + 6 Graph Anti-leakage tests của TV5 đều **100% PASSED**).
* **Slide 20 — Tổng kết Đóng góp, Hạn chế & Hướng phát triển:**
  * *Đóng góp nổi bật:* Xây dựng bộ dữ liệu sạch 27 mùa EPL lớn nhất từ 7 nguồn; thiết lập tiêu chuẩn chống Data Leakage nghiêm ngặt; kết nối chặt chẽ từ Giả thuyết EDA sang Kiểm định thống kê bằng Mô hình.
  * *Hạn chế & Hướng mở:* Hiện tại mới bao phủ giải EPL (chưa có dữ liệu ngày nghỉ thực tế ở cúp Châu Âu/FA Cup); các đặc trưng mới dừng ở mức cấp độ CLB trước trận $\rightarrow$ Hướng tiếp theo: Tích hợp dữ liệu đội hình xuất phát (Lineup/Player-level embeddings) từ kho `raw_data/` đã thu thập sẵn.
