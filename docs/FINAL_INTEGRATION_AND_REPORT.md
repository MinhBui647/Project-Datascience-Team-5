# Báo Cáo Cuối Kỳ & Quy Trình Tích Hợp Hệ Thống Dự Đoán Ngoại Hạng Anh (EPL 2000/01 – 2026/27)

**Môn học:** Nhập môn Khoa học Dữ liệu (Data Science) — **Nhóm 5**  
**Người thực hiện tích hợp & tổng hợp báo cáo:** Thành viên 9 — **Đỗ Lê Hoàng (MSSV: 202416208)**  
**Kho mã nguồn GitHub:** [MinhBui647/Project-Datascience-Team-5](https://github.com/MinhBui647/Project-Datascience-Team-5)  
**Kho dữ liệu đám mây (Hugging Face Hub):** [Toibinguz/epl-premier-league-dataset](https://huggingface.co/datasets/Toibinguz/epl-premier-league-dataset)

---

## 1. Tổng Quan Dự Án & Kiến Trúc Tích Hợp Đầu–Cuối (End-to-End Architecture)

### 1.1. Mục tiêu bài toán
Xây dựng hệ thống Khoa học Dữ liệu hoàn chỉnh (End-to-End Data Science Pipeline) từ khâu thu thập dữ liệu thô đa nguồn, lưu trữ và quản lý dữ liệu lớn, tích hợp và làm sạch, khám phá dữ liệu (EDA), phân tích mạng lưới đối đầu (Link Analysis) cho đến mô hình hóa dự đoán **xác suất kết quả trận đấu (Thắng / Hòa / Thua - $H/D/A$)** và **tỷ số bàn thắng ($\text{Home Goals}, \text{Away Goals}$)** cho giải Ngoại Hạng Anh (English Premier League - EPL) xuyên suốt **27 mùa giải (2000/01 – 2026/27)**.

### 1.2. Sơ đồ kiến trúc luồng dữ liệu thống nhất (Unified Pipeline)

```mermaid
flowchart TD
    subgraph S1["1. Thu thập Dữ liệu Đa nguồn (TV1: Lê Trường Giang)"]
        A1["7 Nguồn Dữ liệu Bóng đá & Thời tiết\n(Football-Data, Understat, FotMob, FBref,\nTransfermarkt, FPL API, Open-Meteo)"] --> A2["Crawler Pipeline & GitHub Actions\n(Nén Chiến thuật A .tar.gz + Incremental Daily)"]
    end

    subgraph S3["3. Quản lý Dữ liệu Lớn (TV3: Vũ Đình Đồng)"]
        A2 --> HF[("Hugging Face Dataset Hub\nToibinguz/epl-premier-league-dataset")]
        HF --> PG[("PostgreSQL Raw Storage V2\n8.5M JSONB/CSV refs, Snapshot #368/#369\nAuto-Ingest & Controlled Recovery")]
    end

    subgraph S2["2. Tích hợp & Kỹ nghệ Đặc trưng (TV2: Bùi Anh Minh)"]
        HF --> B1["Pipeline 6 Giai đoạn (run_prepare.py)\nChuẩn hóa 46 CLB, 88 Trọng tài, 11 quy tắc sạch"]
        PG -. "Read-only Handover CLI\n(raw_data_access.py)" .-> B1
        B1 --> B2["clean/matches.csv (9.870 trận × 106 cột)\nclean/features.csv (9.870 trận × 113 cột, 98 đặc trưng)\nKiểm định tự động: 124/124 QA Checks PASSED"]
    end

    subgraph S45["4 & 5. Khám phá Dữ liệu & Phân tích Mạng lưới"]
        B2 --> C1["TV4 (Vũ Hoàng Dương) — EDA & Kiểm toán độc lập\n254 kiểm tra (0 lỗi), 16 biểu đồ, 9 giả thuyết H1–H9"]
        B2 --> C2["TV5 (Đoàn Quốc Khánh) — Link Analysis\nĐồ thị đối đầu suy giảm thời gian (half-life 365d)\n9 đặc trưng gr_* (PageRank, Common Opp, Transitivity, H2H)"]
        C1 -. "Phản hồi cải tiến đặc trưng\n(window_n5, promoted, rest_days, home_adv380)" .-> B1
    end

    subgraph S9["9. Tích hợp Hệ thống (TV9: Đỗ Lê Hoàng)"]
        B2 --> M["run_pipeline.py\nclean/master_features.csv\n(9.870 trận × 122 cột: 107 đặc trưng trước trận)"]
        C2 --> M
    end

    subgraph S678["6, 7 & 8. Mô hình hóa, Đánh giá & Trực quan hóa"]
        M --> D1["TV7 (Mỵ Duy Hải Anh) — Predictive Modeling\nPhân loại W/D/L (LogReg, RF, XGBoost/GBDT)\nĐếm bàn thắng (Poisson Regression)"]
        D1 --> D2["TV8 (Lưu Hoàng Phương) — Model Evaluation\nTime-based Split, Log Loss, Brier, Macro-F1, MAE/RMSE"]
        D1 --> D3["TV6 (Hồ Viết Mạnh) — Data Visualization & Dashboard\nBiểu đồ tương tác, Mạng lưới CLB & Giao diện Dự đoán"]
        C1 --> D3
        C2 --> D3
    end
```

---

## 2. Kiểm Toán Đầu Vào / Đầu Ra Giữa Các Thành Viên (Data I/O & Schema Verification)

Với vai trò **Thành viên 9 (Project Integration & Reporting)**, tôi đã hợp nhất toàn bộ 5 nhánh trên GitHub (`origin/Crawl`, `origin/Data_itegration`, `origin/Raw_Storage`, `origin/EDA`, `origin/Link_Analysis`) vào nhánh tích hợp `Integration_Final` và phát hiện, xử lý triệt để **3 điểm lệch giao tiếp (Integration Bugs)** giữa các thành viên:

1. **Chuẩn hóa đường dẫn `clean/` và `data/clean/`:**
   * Các module của Thành viên 1, 4, 5 đọc/ghi dữ liệu tại `clean/matches.csv` và `clean/features.csv`, trong khi `integrate.py` và `validate.py` của Thành viên 2 cấu hình `OUT_DIR = ROOT / "data" / "clean"`.
   * **Giải pháp tích hợp:** Script điều phối `run_pipeline.py` tự động tải dữ liệu chuẩn từ Hugging Face Hub và đồng bộ 1–1 giữa `clean/` và `data/clean/`, đảm bảo mọi script của các thành viên chạy trực tiếp từ thư mục gốc mà không cần sửa đường dẫn thủ công.
2. **Đồng bộ nâng cấp Schema `features.csv` (từ 102 cột lên 113 cột) sang bộ kiểm toán EDA:**
   * Ngày 27/10/2026, Thành viên 4 (EDA) chạy báo cáo trên bản `features.csv` 9.850 trận × 102 cột (87 đặc trưng) và đề xuất bổ sung thông tin độ đầy cửa sổ 5 trận, cờ đội mới lên hạng và tách `rest_days` theo mùa.
   * Ngày 08/11/2026 (commit `3aa485c`), Thành viên 2 (Bùi Anh Minh) đã cập nhật dữ liệu lên **9.870 trận** (cập nhật đến vòng đấu ngày 25/10/2026) và nâng `features.csv` lên **113 cột (98 đặc trưng)** bằng cách bổ sung 11 biến mới: `{home,away}_window_n5`, `{home,away}_xg_n5`, `{home,away}_fm_n5`, `{home,away}_form_age_days`, `{home,away}_promoted`, và `league_home_adv380`, đồng thời đặt `rest_days = NaN` ở trận đầu mùa (`played == 0`).
   * **Giải pháp tích hợp:** Tôi đã cập nhật `reports/eda_matches_features/audit.py` và `feature_catalog.py` để khớp với định nghĩa mới của Thành viên 2, đồng thời chạy lại toàn bộ pipeline EDA và Link Analysis trên tập dữ liệu mới nhất **9.870 trận**.
3. **Hợp nhất Đặc trưng Đồ thị (`gr_*`) vào Bảng Đặc trưng Tổng (`clean/master_features.csv`):**
   * Chạy lại `link_analysis/src/build_graph_features.py` trên 9.870 trận để sinh 9 đặc trưng đồ thị (`gr_pagerank_home`, `gr_pagerank_away`, `gr_pagerank_log_ratio`, `gr_common_opp_diff`, `gr_common_opp_n`, `gr_trans2_diff`, `gr_h2h_share`, `gr_h2h_gd`, `gr_h2h_weight`), sau đó ghép 1–1 theo khóa `match_id` với `features.csv` để tạo ra **`clean/master_features.csv` (9.870 dòng × 122 cột, gồm 12 cột định danh, 107 đặc trưng trước trận và 3 cột nhãn)**.

### Bảng tổng hợp sản phẩm bàn giao & kiểm định của từng phân hệ

| Phân hệ & Thành viên | Đầu vào (Input) | Đầu ra chuẩn hóa (Output Artifacts) | Kết quả chạy kiểm định tích hợp (`run_pipeline.py`) |
| :--- | :--- | :--- | :--- |
| **TV1 — Web Crawling**<br>Lê Trường Giang (202416187) | 7 nguồn web/API (2000/01 – 2026/27) | `raw_data/` (7 phân hệ trên Hugging Face Hub, ~10.700 trận, nén `.tar.gz`), `.github/workflows/daily_epl_crawl.yml` | **Đạt 100%**. Đầy đủ 172 trường thuộc tính thô, tự động cập nhật hàng ngày. |
| **TV2 — Data Integration & Prep**<br>Bùi Anh Minh (202400059) | `raw_data/` + `data/00_master_entities/` | `clean/matches.csv` (9.870 × 106)<br>`clean/features.csv` (9.870 × 113)<br>`clean/qa_report.json` | **124 / 124 kiểm tra QA PASSED (0 Failed)**.<br>`leakage_check_passed = True`. |
| **TV3 — Big Data Management**<br>Vũ Đình Đồng (202400036) | Hugging Face commits (`raw_data/`, `clean/`) | PostgreSQL `epl_raw_storage_v2` (`sql/`, `scripts/`), Snapshot #368/#369 (8.502.616 record refs) | **1.968 unit/integration tests PASSED**. Giao diện read-only `raw_data_access.py` hoạt động chuẩn. |
| **TV4 — Exploratory Data Analysis**<br>Vũ Hoàng Dương (202416175) | `clean/matches.csv`<br>`clean/features.csv` | `reports/eda_matches_features/report.html`, `report.md`, 16 biểu đồ PNG, `feature_candidates.csv` (98 biến), `hypotheses.csv` (H1–H9) | **254 kiểm tra kiểm toán độc lập (0 Failed)**.<br>Tái tạo 43 cột lịch sử sai khác **0 ô**. |
| **TV5 — Link Analysis**<br>Đoàn Quốc Khánh (202416243) | `clean/matches.csv`<br>`clean/features.csv` | `link_analysis/results/graph_features_matches.csv` (9.870 × 14), `node_metrics_*.csv`, `evaluation.txt`, 5 biểu đồ mạng lưới | **6 / 6 bài test tự động PASSED** (khớp `networkx.pagerank` sai số $<10^{-8}$, chống rò rỉ tương lai 100%). |
| **TV7 — Predictive Modeling**<br>Mỵ Duy Hải Anh | `clean/features.csv` (9.870 × 113) | `modeling/` (13 module), `EPL_train_dev_test_.ipynb`, `predictions_test.csv` (840 trận), `test_metrics.csv`, `hypothesis_tests.csv`, `final_models.joblib` | **Đạt 100%**. M3 đạt Log Loss `1,0118`, RPS `0,2069`, Acc `49,6%` (vượt M0 `1,0854` / `41,4%`); MAE bàn nhà `0,969`, bàn khách `0,850`. |
| **TV9 — Integration & Reporting**<br>Đỗ Lê Hoàng (202416208) | Toàn bộ 6 nhánh (TV1–5, TV7) | `run_pipeline.py`, `clean/master_features.csv` (9.870 × 122), `README.md`, `requirements.txt`, Báo cáo cuối kỳ, Slide thuyết trình & `HANDOVER_TV6_TV8.md` | **Chạy thông toàn tuyến Stage 0 → Stage 5**, kiểm định đồng bộ 124 QA + 254 EDA + 6 Link + Data Contract TV7 PASSED. |

---

## 3. Tổng Hợp Nội Dung Báo Cáo Cuối Kỳ (Phần 1 → Phần 5 & Thực Nghiệm Cơ Sở)

### 3.1. Nguồn dữ liệu & Quy trình Thu thập (Thành viên 1)
Hệ thống thu thập dữ liệu đa nguồn kết hợp dữ liệu lịch sử (2000/01 – 2025/26) và dữ liệu mùa giải đang diễn ra (2026/27):
1. **Football-Data.co.uk (27 mùa):** Xương sống lịch thi đấu, tỷ số hiệp 1/cả trận (`FTHG`, `FTAG`, `FTR`), thống kê cơ bản (sút, sút trúng đích, phạt góc, lỗi, thẻ vàng/đỏ), trọng tài và tỷ lệ cược nhà cái (`B365`, `Pinnacle`, `Avg`).
2. **Understat (từ 2014/15, 4.633 file JSON):** Chỉ số bàn thắng kỳ vọng (`xG`, `npxG`), tọa độ cú sút $(X, Y)$ và chuỗi đóng góp (`xGChain`, `xGBuildup`).
3. **FotMob / Sofascore (từ 2010/11, >6.146 file JSON):** Kiểm soát bóng (`possession`), cơ hội lớn (`big_chances`, `big_chances_missed`), sút trong/ngoài vòng cấm, chuyền chính xác, chạm bóng trong vòng cấm đối phương (`touches_opp_box`), tắc bóng, cứu thua và `xGOT`.
4. **Transfermarkt, FBref, FPL API, Open-Meteo:** Bổ sung lượng khán giả (`attendance`), thông tin sân vận động, định giá đội hình và khí tượng.

*Giải pháp kỹ thuật nổi bật:* Áp dụng **Chiến thuật A (Archive Compression)** đóng gói hơn 10.700 file JSON nhỏ thành các gói `.tar.gz` để vượt giới hạn rate-limit của Hugging Face Hub, kết hợp GitHub Actions (`daily_epl_crawl.yml`) tự động cào gia tăng (incremental crawl) mỗi ngày lúc 03:00 UTC.

### 3.2. Quản lý Dữ liệu Lớn & Lưu trữ Bất biến (Thành viên 3)
* Thiết kế cơ sở dữ liệu quan hệ kết hợp tài liệu bán cấu trúc **PostgreSQL (`epl_raw_storage_v2`)** với schema `raw` lưu trữ nguyên bản 298 tập tin nguồn tương ứng **8.502.616 tham chiếu bản ghi JSONB/CSV** (Snapshot #368/#369).
* Xây dựng cơ chế **Controlled Auto-Recovery & Incremental Sync**: Mỗi ngày lúc 19:00 (UTC+7), Windows Task Scheduler kích hoạt `auto_ingest --run` để đối chiếu mã băm SHA256 trên Hugging Face revision mới nhất, chỉ nạp các tập tin mới/thay đổi và tái sử dụng (reuse linker) các tập tin lịch sử bất biến.
* Cung cấp giao diện bàn giao chỉ đọc (`scripts/access/raw_data_access.py`) với `transaction_read_only=on` và phân trang keyset pagination qua mạng nội bộ Tailscale VPN.

### 3.3. Tích hợp, Làm sạch & Kỹ nghệ Đặc trưng Chống Rò rỉ (Thành viên 2)
Quy trình `run_prepare.py` gồm 6 giai đoạn tuần tự:
1. **Chuẩn hóa thực thể (Entity Resolution):** Quy đổi toàn bộ biến thể tên đội bóng từ 7 nguồn về đúng **46 mã `club_id` chuẩn** (`data/00_master_entities/club_mapping.csv`) và chuẩn hóa 88 trọng tài. Ghép nối các nguồn theo khóa `(season, home_club_id, away_club_id)` kết hợp kiểm tra độ lệch ngày thi đấu $\le 1$ ngày.
2. **Làm sạch theo miền giá trị (11 quy tắc):** Kiểm tra tính hợp lệ của tỷ số, bàn thắng hiệp 1 $\le$ cả trận, sút trúng đích $\le$ tổng sút, tổng kiểm soát bóng hai đội $= 100 \pm 2\%$, loại bỏ biên lợi nhuận nhà cái (overround) để tổng xác suất ngụ ý `odds_home_prob + odds_draw_prob + odds_away_prob = 1.0`.
3. **Kỹ nghệ Đặc trưng Trước trận (`clean/features.csv` — 98 đặc trưng):**
   * **Hệ thống điểm sức mạnh Elo động (`home_elo`, `away_elo`, `elo_diff`, `elo_home_win_prob`):** Khởi tạo 1500 (đội mới lên hạng 1450), hệ số $K=20$, lợi thế sân nhà $+65$ điểm Elo, điều chỉnh theo hệ số cách biệt bàn thắng và hồi quy 20% về mức trung bình giải (1500) đầu mỗi mùa giải mới.
   * **Phong độ trượt 5 trận gần nhất (`*5`):** Điểm trung bình (`points5`), bàn thắng/bàn thua (`goals_for5`, `goals_against5`), sút trúng đích (`shots_on_target5`), bàn thắng kỳ vọng (`xg5`, `xga5`), sức mạnh đối thủ đã gặp (`opp_elo5`), phong độ vượt kỳ vọng Elo (`perf_vs_elo5`), và các chỉ số lối chơi từ FotMob (`possession5`, `pass_accuracy5`, `big_chances5`, `box_shots5`, `box_touches5`, `xgot5`).
   * **Phong độ theo sân (`home_home_*5`, `away_away_*5`), Thành tích từ đầu mùa (`played`, `ppg`, `goals_for_pg`, `goals_against_pg`, `position`, `position_diff`), Lịch sử đối đầu (`h2h_matches`, `h2h_home_points`, `h2h_home_goal_diff`) và Bối cảnh giải đấu (`league_home_adv380`, `promoted`, `rest_days`, `window_n5`, `form_age_days`).**
   * **Cơ chế chống rò rỉ dữ liệu (Anti-Leakage):** Mọi đặc trưng tại dòng thứ $i$ chỉ được phép đọc trạng thái tích lũy **trước khi trận $i$ diễn ra**. Bộ kiểm thử tự động `validate.py` xác nhận **124/124 bài kiểm tra đạt 100%**.

### 3.4. Khám phá Dữ liệu (EDA) & Hệ thống Giả thuyết Khoa học (Thành viên 4)
Phân tích trên **9.870 trận đã đấu** (trong đó có **24 mùa giải đủ 380 trận = 9.120 trận**; hai mùa lịch sử 2003/04 và 2004/05 có 335 trận trong nguồn Football-Data; mùa hiện tại 2026/27 đã đấu 80 trận tính đến 25/10/2026):
* **Phân phối kết quả & Lợi thế sân nhà:** Trên toàn mẫu, Chủ nhà thắng **45,6%**, Hòa **24,8%**, Đội khách thắng **29,6%**. Trong 24 mùa đủ trận, số bàn thắng trung bình của chủ nhà là **1,538 bàn/trận** (phương sai 1,699), của đội khách là **1,190 bàn/trận** (phương sai 1,343), tổng bàn thắng trung bình **2,728 bàn/trận**. Chênh lệch bàn thắng chủ – khách đạt **+0,348 bàn/trận** (KTC Bootstrap 95% theo mùa: `[0,299; 0,394]`). Đặc biệt, mùa 2020/21 (thi đấu không khán giả do COVID-19) ghi nhận lợi thế sân nhà sụt giảm mạnh xuống mức âm (`H% - A% = -2,4%`), là cơ sở để tạo đặc trưng `league_home_adv380`.
* **Tương quan đặc trưng với kết quả:** Các biến có tương quan hạng Spearman mạnh nhất với hiệu số bàn thắng trận đấu là `odds_home_prob` ($r_s = 0,460$), `elo_diff` ($r_s = 0,426$), `diff_ppg` ($r_s = 0,355$), `diff_xg5` ($r_s = 0,333$), `diff_shots_on_target5` ($r_s = 0,305$) và `diff_points5` ($r_s = 0,274$). Tuy nhiên, khi điều kiện hóa trên các cặp đấu có Elo ngang nhau, hiệu ứng của điểm phong độ và H2H thu hẹp đáng kể, trong khi chênh lệch `xG` 5 trận gần nhất (`diff_xg5`) vẫn duy trì mức chênh tỷ lệ thắng chủ nhà **+6,79 điểm %**.
* **Đề xuất 9 giả thuyết mô hình (`H1` – `H9`):** Đặt khung kiểm định chặt chẽ từ Baseline $\rightarrow$ Elo (`H1`) $\rightarrow$ Phong độ bàn thắng (`H2`) $\rightarrow$ xG (`H3`) $\rightarrow$ Đối đầu H2H (`H4`) $\rightarrow$ Lợi thế sân nhà theo giai đoạn (`H5`) $\rightarrow$ Phong độ sân nhà/khách (`H6`) $\rightarrow$ Độ cũ lịch sử/ngày nghỉ (`H7`) $\rightarrow$ Thống kê FotMob (`H8`) $\rightarrow$ Xác suất nhà cái (`H9`).

### 3.5. Phân tích Mạng lưới Đối đầu (Link Analysis) & Kiểm định H4, H10 (Thành viên 5)
* **Xây dựng đồ thị đối đầu động chống rò rỉ:** Biểu diễn 46 CLB là 46 nút (nodes), 9.870 trận đấu tạo thành 802 cạnh vô hướng giữa các cặp đội từng gặp nhau (mật độ mạng lưới **0,7749** — đồ thị gần đầy đủ; phân cụm Louvain cho modularity rất thấp **0,0424**, phản ánh thể thức vòng tròn 2 lượt công bằng của EPL).
* **PageRank có trọng số thời gian:** Tại mỗi ngày dự đoán $D$, đồ thị chỉ dùng các trận trong cửa sổ 3 năm trước $D$ với trọng số suy giảm mũ theo thời gian $w = 0,5^{\Delta t / 365}$. Trong mỗi trận, đội thua chuyển "phiếu bầu sức mạnh" cho đội thắng theo tỷ lệ điểm quy đổi $s = 0,5 + 0,5 \times \text{clip}(\Delta \text{goals}, -3, 3)/3$. Chỉ số PageRank thu được có tương quan thứ hạng Spearman trung bình tới **0,9367** với Bảng xếp hạng chung cuộc cuối mùa qua 24 mùa giải.
* **Kiểm định giả thuyết H4 & H10 bằng mô hình học máy (Rolling Expanding Window 2010/11 – 2026/27, $n = 6.140$ trận):**

| Mô hình & Tổ hợp Đặc trưng (Rolling Evaluation 2010/11 → 2026/27) | Log Loss ($\downarrow$) | Brier Score ($\downarrow$) | Accuracy ($\uparrow$) | Chênh lệch Log Loss so với tham chiếu (KTC Bootstrap 95%) | Kết luận Kiểm định |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **GBDT — Chỉ dùng Elo (`elo_diff`)** | 0,9887 | 0,5868 | 53,3% | +0,0053 `[-0,0017; +0,0121]` | Baseline bóng đá mạnh |
| **GBDT — Chỉ dùng 5 đặc trưng Đồ thị (`gr_*`)** | 0,9914 | 0,5886 | 52,6% | +0,0079 `[+0,0005; +0,0150]` | Tương đương Elo khi đứng độc lập |
| **GBDT — 85 đặc trưng (Không kèo)** | 0,9945 | 0,5902 | 52,2% | *(Tham chiếu không kèo)* | — |
| **GBDT — 85 đặc trưng (Không kèo) + 5 biến Đồ thị** | 0,9952 | 0,5902 | 52,3% | +0,0007 `[-0,0016; +0,0031]` | **H10 bị bác bỏ** (Không cải thiện) |
| **GBDT — 85 đặc trưng (Có kèo)** | **0,9835** | **0,5827** | **53,2%** | *(Tham chiếu có kèo)* | — |
| **GBDT — 85 đặc trưng (Có kèo) + 5 biến Đồ thị** | 0,9845 | 0,5833 | 52,7% | +0,0011 `[-0,0009; +0,0029]` | **H10 bị bác bỏ** (Trùng thông tin Elo) |
| **LogReg — Elo + Phong độ 5 trận** | **0,9810** | **0,5828** | **53,5%** | *(Tham chiếu kiểm định H4)* | — |
| **LogReg — Elo + Phong độ + H2H (`h2h_*`)** | 0,9815 | 0,5830 | 53,3% | +0,0004 `[-0,0007; +0,0016]` | **H4 bị bác bỏ** |
| **LogReg — Elo + Phong độ + H2H Đồ thị (`gr_h2h_*`)** | 0,9812 | 0,5828 | 53,3% | +0,0002 `[-0,0005; +0,0008]` | **H4 bị bác bỏ** |
| **LogReg — Chỉ dùng Xác suất Kèo (`odds_*_prob`)** | **0,9664** | **0,5727** | **54,4%** | -0,0221 `[-0,0279; -0,0161]` | **H9 được ủng hộ mạnh** |

> **Giá trị học thuật của phát hiện này:** Phân tích tương quan Pearson chỉ ra rằng các đặc trưng đồ thị (`gr_pagerank_log_ratio`, `gr_common_opp_diff`, `gr_trans2_diff`) có tương quan rất cao với `elo_diff` ($r \in [0,65; 0,94]$). Vì cả Elo và PageRank đối đầu đều chắt lọc sức mạnh tương đối từ cùng một chuỗi kết quả thắng/thua quá khứ, việc cộng thêm đặc trưng đồ thị vào một mô hình đã có Elo không mang lại thông tin trực giao mới. Đây là minh chứng điển hình cho nguyên lý **Feature Redundancy (Dư thừa đặc trưng)** trong Khoa học Dữ liệu.

---

### 3.6. Mô hình hóa Dự đoán Kết quả & Tỷ số (Thành viên 7 — Mỵ Duy Hải Anh)
Package `modeling/` thực hiện trọn vẹn 2 bài toán dự đoán trên **9.870 trận (`clean/features.csv`)** với cơ chế chia tập thời gian nghiêm ngặt (`assert max_date(Train) < min_date(Dev) < min_date(Test)`):
* **Train (`2000/01 – 2021/22`):** 8.270 trận (H: 45,9% / D: 24,9% / A: 29,2%) — huấn luyện.
* **Dev (`2022/23 – 2023/24`):** 760 trận (H: 47,2% / D: 22,2% / A: 30,5%) — dò siêu tham số và chọn mô hình.
* **Test (`2024/25 – 2026/27`):** 840 trận (H: 41,4% / D: 26,2% / A: 32,4%) — khóa cứng, chỉ chấm điểm **đúng 1 lần** ở cuối.

#### A. Dự đoán Tỷ số: Poisson Regression + Hiệu chỉnh Dixon–Coles
* Huấn luyện 2 `PoissonRegressor` độc lập (`alpha = 0,01`, tiền xử lý `SimpleImputer(median) → ClipPercentile(1, 99) → StandardScaler`) dự đoán số bàn thắng kỳ vọng $\lambda_{\text{home}}, \lambda_{\text{away}}$.
* Tính `lam_diff = lam_h - lam_a` trên tập Train bằng **5-fold Out-of-Fold `GroupKFold` theo mùa** để ngăn mô hình H/D/A đánh giá quá cao đặc trưng này.
* Hiệu chỉnh ma trận tỷ số $11 \times 11$ bằng hệ số **Dixon–Coles** ($\rho = -0,0351$ trên Train+Dev) cho 4 tỷ số thấp `0-0, 0-1, 1-0, 1-1`.
* **Kết quả dự đoán số bàn trên Test (840 trận):** MAE bàn nhà = **0,969**, MAE bàn khách = **0,850**, tỷ lệ đoán đúng chính xác tỷ số = **8,5%**.

#### B. Phân loại Xác suất H/D/A (`M0` – `M7`) & Kết quả Tập Test (840 trận, không dùng Odds)

| Mô hình | Log Loss ($\downarrow$) | RPS ($\downarrow$) | Brier Score ($\downarrow$) | Accuracy ($\uparrow$) | Ghi chú |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **M0 — Frequency Baseline** | 1,0854 | 0,2323 | 0,6582 | 41,4% | Luôn dự đoán tỷ lệ lịch sử của tập Train |
| **M2 — Logistic Regression (6 cột)** | 1,0132 | 0,2074 | 0,6081 | 49,4% | `elo_diff`, `diff_points5`, `diff_goals_for/against5`, `diff_ppg`, `position_diff` |
| **M3 — LR 6 cột + `lam_diff` (Chọn cuối)** | **1,0118** | **0,2069** | **0,6071** | **49,6%** | Mô hình chính: đơn giản, giải thích tốt (`C = 0,01`) |
| **M7 — Blend (0,25 LR + 0,75 DC)** | 1,0093 | 0,2061 | 0,6055 | 49,9% | Chênh với M3 trên Dev không có ý nghĩa thống kê |
| **M4 — Dixon–Coles (từ ma trận tỷ số)** | **1,0091** | **0,2061** | **0,6053** | **50,2%** | Xác suất H/D/A suy trực tiếp từ phân phối bàn thắng |
| *(Tham chiếu) Thị trường Nhà cái* | *0,9955* | *0,2016* | *0,5961* | *51,4%* | Mốc trần thị trường (`H9`); chênh `0,016` Log Loss |

#### C. Bảng Tổng Kết Kiểm Định Toàn Bộ 10 Giả Thuyết Khoa Học (`H1–H10` + `H9b`)
*(Ghi chú chuẩn hóa của TV9: Để tránh trùng mã `H10` giữa TV5 và TV7, hệ thống thống nhất gọi `H10` là giả thuyết đồ thị của TV5 và gọi thí nghiệm thêm odds làm đặc trưng của TV7 là `H9b`)*:

| Mã | Giả thuyết kiểm định | Nguồn kiểm định | $\Delta$ Log Loss (CI 95% Bootstrap) | Kết luận thống nhất |
| :---: | :--- | :---: | :---: | :---: |
| **H1** | Elo vượt dự đoán theo tần suất | TV7 (Rolling 2015–2023) | **-0,0947** `[-0,108; -0,082]` | **Ủng hộ mạnh (Có ích)** |
| **H2** | Phong độ 5 trận bổ sung ngoài Elo | TV7 (Rolling 2015–2023) | **-0,0015** `[-0,0028; -0,0001]` | **Ủng hộ (Có ích nhẹ)** |
| **H3** | `xG`/`xGA` bổ sung ngoài Elo + bàn thắng | TV7 (Rolling 2015–2023) | **-0,0032** `[-0,0059; -0,0003]` | **Ủng hộ (Có ích)** |
| **H4** | Đối đầu H2H bổ sung sau Elo + phong độ | TV5 & TV7 (kiểm định chéo) | `+0,0002` `[-0,0010; +0,0015]` | **Bác bỏ / Chưa đủ bằng chứng** |
| **H5** | Lợi thế sân nhà trượt (`league_home_adv380`) | TV7 (Rolling 2015–2023) | `-0,0007` `[-0,0022; +0,0009]` | **Chưa đủ bằng chứng** |
| **H6** | Phong độ riêng sân nhà / sân khách | TV7 (Rolling 2015–2023) | `+0,0007` `[-0,0005; +0,0018]` | **Chưa đủ bằng chứng** |
| **H7** | Số ngày nghỉ (`rest_days`) & mới lên hạng | TV7 (Rolling 2015–2023) | `+0,0004` `[-0,0011; +0,0019]` | **Chưa đủ bằng chứng** |
| **H8** | Chỉ số lối chơi FotMob (`possession`, `big_chances`...) | TV7 (Rolling 2015–2023) | `+0,0002` `[-0,0036; +0,0044]` | **Chưa đủ bằng chứng (thiếu 60–78%)** |
| **H9** | Mốc thị trường Odds so với mô hình thuần bóng đá | TV5 & TV7 | `+0,0179` `[+0,012; +0,024]` | **Nhà cái vẫn là mốc trần (+0,016–0,018 LL)** |
| **H9b** | Bổ sung Odds làm đặc trưng (`--use-odds`) | TV7 (Test 840 trận) | `+0,0062` vs nhà cái (`1,0017` vs `0,9955`) | **Odds chứa gần trọn thông tin công khai** |
| **H10** | Đặc trưng đồ thị đối đầu (`gr_*`) bổ sung ngoài Elo | TV5 (Rolling 2010–2026) | `+0,0011` `[-0,0009; +0,0029]` | **Bác bỏ (Trùng thông tin Elo: $r=0,65–0,94$)** |

---

## 4. Hợp Đồng Dữ Liệu (Data Contracts) Chờ Tích Hợp Thành Viên 8 & Thành Viên 6

Sau khi tích hợp thành công Thành viên 7, `run_pipeline.py` đã tự động kiểm chứng và xuất toàn bộ gói đầu vào chuẩn vào `clean/modeling_outputs/` (chi tiết tại [`docs/HANDOVER_TV6_TV8.md`](HANDOVER_TV6_TV8.md)):

1. **Bàn giao cho Thành viên 8 (Evaluation — thư mục `evaluation/`):**
   * Đọc trực tiếp `clean/modeling_outputs/predictions_test.csv` (840 trận Test, 16 cột chuẩn), `test_metrics.csv`, `hypothesis_tests.csv` và `link_analysis/results/evaluation_summary.csv`.
   * Tập trung bổ sung 4 mảnh đánh giá chuyên sâu còn thiếu: **Precision / Recall / Macro-F1 từng lớp (`H/D/A`) & Confusion Matrix**, **RMSE bàn thắng**, **Expected Calibration Error (ECE)** và **Error Analysis (Top các trận sai số nặng nhất)**.
2. **Bàn giao cho Thành viên 6 (Dashboard — thư mục `dashboard/`):**
   * Đọc trực tiếp `clean/matches.csv`, `clean/master_features.csv`, `link_analysis/results/node_metrics_alltime.csv` & `edges_alltime.csv`, `clean/modeling_outputs/predictions_test.csv` và `clean/modeling_outputs/final_models.joblib` (đã được TV9 vá trong `modeling/predict.py` để **luôn lưu** phục vụ tính năng chọn 2 đội dự đoán trực tiếp).

---

## 5. Hướng Dẫn Tái Chạy Toàn Bộ Chương Trình (Reproducibility Guide)

Bất kỳ thành viên nào hoặc giảng viên chấm bài chỉ cần mở Terminal tại thư mục gốc `Project-Datascience-Team-5` và chạy **1 câu lệnh duy nhất**:

```bash
# Chạy toàn bộ quy trình Stage 0 -> Stage 5:
# Đồng bộ HF -> QA (124 checks) -> EDA (254 checks, 16 hình) -> Link Analysis (6 tests) -> master_features.csv -> Modeling TV7 (M0-M7, H1-H9, Test 840 trận, joblib)
python run_pipeline.py
```

Các tùy chọn chạy linh hoạt:
```bash
# Chạy nhanh QA + Master Table + Modeling TV7 (~20 giây)
python run_pipeline.py --skip-eda --skip-link

# Chạy đầy đủ kèm cả 2 thử nghiệm phụ của TV7 (Odds experiment & Train-start year)
python run_pipeline.py --full-modeling

# Ép tải lại toàn bộ dữ liệu sạch mới nhất từ Hugging Face Hub
python run_pipeline.py --force-sync
```
