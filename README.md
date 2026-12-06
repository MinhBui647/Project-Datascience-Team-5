# Project Data Science — Team 5: Dự đoán Kết quả & Tỷ số Ngoại Hạng Anh (2000/01 – 2026/27)

Đồ án môn Khoa học Dữ liệu của **Nhóm 5**: xây dựng pipeline hoàn chỉnh từ thu thập dữ liệu đa nguồn, lưu trữ dữ liệu thô, tích hợp và làm sạch, khám phá dữ liệu (EDA) & cổng kiểm định Readiness Gate, phân tích mạng lưới đối đầu (Link Analysis), huấn luyện mô hình dự đoán kết quả (`H/D/A`), phân phối tỷ số & hệ thống 6 mô-đun ML (`2000/01 – 2026/27`, 27 mùa giải, 46 CLB), cùng giao diện trực quan hóa tương tác **EPL Forecast Lab** (`dashboard/`).

Dữ liệu đã làm sạch được đồng bộ trên Hugging Face Dataset Hub (`Toibinguz/epl-premier-league-dataset`) và tự động cập nhật trực tuyến theo thời gian thực ở tầng Dashboard. **Nhánh phát triển tích hợp chính của dự án là `Dev`.**

> **QUY TẮC GIT BẮT BUỘC:** **Không thành viên nào được phép commit hoặc push trực tiếp lên nhánh `Dev` (hoặc `main`).** Mọi thay đổi (code, pipeline, mô hình, UI/Visualization, tài liệu) đều phải tạo nhánh riêng từ `Dev` và gửi **Pull Request (PR)** vào `Dev` để review và merge.

---

## 1. Phân công Thành viên

| STT | Họ tên | Phụ trách | Thư mục / Tài liệu chính | Trạng thái |
| :-: | :--- | :--- | :--- | :---: |
| 1 | Lê Trường Giang (202416187) | Web Crawling | [`crawlers/`](crawlers/), [`crawler_pipeline/`](crawler_pipeline/), [`RAW_DATA_CATALOG.md`](RAW_DATA_CATALOG.md) | Đã tích hợp |
| 2 | Bùi Anh Minh (202400059) | Data Integration & Preparation | [`Data integration and preprocessing/`](Data%20integration%20and%20preprocessing/), [`data/00_master_entities/`](data/00_master_entities/) | Đã tích hợp |
| 3 | Vũ Đình Đồng (202400036) | Big Data Management | [`scripts/`](scripts/), [`sql/`](sql/), [`config/`](config/), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Đã tích hợp |
| 4 | Vũ Hoàng Dương (202416175) | EDA & Readiness Gate | [`reports/eda_matches_features/`](reports/eda_matches_features/), [`Readiness/`](Readiness/) | Đã tích hợp |
| 5 | Đoàn Quốc Khánh (202416243) | Link Analysis | [`link_analysis/`](link_analysis/) | Đã tích hợp |
| 6 | Hồ Viết Mạnh | Data Visualization & Dashboard | [`dashboard/`](dashboard/), [`docs/UI_AND_VISUALIZATION_GUIDE.md`](docs/UI_AND_VISUALIZATION_GUIDE.md) | Đã tích hợp |
| 7 | Mỵ Duy Hải Anh | Predictive Modeling & 6-Module System | [`modeling/`](modeling/), [`Training_ML_Hethong/`](Training_ML_Hethong/) | Đã tích hợp |
| 8 | Lưu Hoàng Phương (202416317) | Model Evaluation | Đánh giá mô hình ([`modeling/`](modeling/), [`Training_ML_Hethong/evaluate_system.py`](Training_ML_Hethong/evaluate_system.py), Tab Độ tin cậy trên Dashboard) | Đã tích hợp |
| 9 | Đỗ Lê Hoàng (202416208) | Project Integration & Reporting | [`run_pipeline.py`](run_pipeline.py), [`run_all.py`](run_all.py), [`docs/FINAL_INTEGRATION_AND_REPORT.md`](docs/FINAL_INTEGRATION_AND_REPORT.md) | Đã tích hợp |

---

## 2. Cấu trúc Thư mục Dự án

```text
Project-Datascience-Team-5/
├── crawlers/                            # Crawler hợp nhất (CI daily_public, local daily_private, history)
├── crawler_pipeline/                    # Pipeline crawl & đồng bộ dữ liệu thô ban đầu
├── scripts/ · sql/ · config/            # Quản lý Raw Storage V2 (PostgreSQL) & hợp đồng dữ liệu
├── data/00_master_entities/             # Danh mục chuẩn CLB & cầu thủ (46 CLB EPL)
├── Data integration and preprocessing/  # Tích hợp, làm sạch, chuẩn hóa & sinh đặc trưng (run_prepare.py, validate.py)
├── Readiness/                           # Cổng kiểm định dữ liệu Data Readiness Gate (readiness.py)
├── reports/eda_matches_features/        # Báo cáo EDA 27 mùa, 254 kiểm định, 16 biểu đồ & 9 giả thuyết
├── link_analysis/                       # Phân tích mạng lưới đối đầu CLB & trích xuất 9 đặc trưng đồ thị (gr_*)
├── modeling/                            # Pipeline mô hình hóa cốt lõi (Poisson + Dixon–Coles, M0–M7, H1–H9)
├── Training_ML_Hethong/                 # Hệ thống ML 6 mô-đun (sức mạnh, phong cách, lịch, trận đấu, đội hình, mùa giải)
├── dashboard/                           # EPL Forecast Lab (Backend FastAPI :8005 + Frontend Next.js :3005)
├── docs/                                # Tài liệu kỹ thuật, từ điển dữ liệu, kiến trúc & báo cáo tích hợp
├── report/                              # Báo cáo LaTeX và nháp báo cáo phần thu thập dữ liệu
├── run_pipeline.py                      # Pipeline tích hợp đầu–cuối (HF Sync -> QA -> EDA -> Link -> Master -> Modeling)
└── run_all.py                           # Chuỗi vận hành hệ thống (Prepare -> Readiness Gate -> Train/Predict 6 mô-đun)
```

---

## 3. Hướng dẫn Cài đặt

### 3.1. Yêu cầu môi trường
- **Git**
- **Python 3.10 trở lên** (dùng cho pipeline KHDL và Backend FastAPI)
- **Node.js 20 trở lên** kèm `npm` (chỉ cần khi chạy hoặc phát triển Frontend Dashboard `dashboard/frontend/`)

### 3.2. Clone mã nguồn & cài đặt thư viện

```bash
# 1. Clone repo và chuyển sang nhánh Dev
git clone https://github.com/MinhBui647/Project-Datascience-Team-5.git
cd Project-Datascience-Team-5
git checkout Dev

# 2. Cài đặt thư viện Python lõi (pipeline, EDA, Link Analysis, Modeling)
pip install -r requirements.txt

# 3. Cài đặt thư viện Backend cho Dashboard
pip install -r dashboard/backend/requirements.txt

# 4. Cài đặt thư viện Frontend cho Dashboard (cần Node.js >= 20)
cd dashboard/frontend
npm install
cd ../..
```

*(Tùy chọn)* Nếu muốn xuất biểu đồ Plotly tĩnh cho báo cáo (`dashboard/export_figures.py`):

```bash
pip install "plotly>=5.20"
```

---

## 4. Hướng dẫn Sử dụng Nhanh

### 4.1. Khởi chạy Dashboard Tương tác (`EPL Forecast Lab`)

> Lưu ý: Nên chạy `python run_pipeline.py` ít nhất 1 lần trước khi mở Dashboard (hoặc `start_dashboard.py` sẽ tự động chuẩn bị dữ liệu sạch và mô hình nếu thiếu).

**Cách 1 — Chạy nhanh bằng 1 lệnh (hoặc nhấp đúp [`dashboard/START_DASHBOARD.bat`](dashboard/START_DASHBOARD.bat) trên Windows):**

```bash
python dashboard/start_dashboard.py
```

Truy cập sau khi khởi động:
- **Giao diện Dashboard:** `http://localhost:3005`
- **Phòng phân tích trước trận (chuyên sâu):** `http://localhost:3005/phan-tich-truoc-tran`
- **Tài liệu API FastAPI (Swagger):** `http://127.0.0.1:8005/docs`

**Cách 2 — Chạy thủ công 2 Terminal (phù hợp khi phát triển UI / API):**

- **Terminal 1 (Backend FastAPI `:8005`, chạy từ gốc repo):**
  ```bash
  python -m uvicorn dashboard.backend.app.main:app --host 127.0.0.1 --port 8005 --reload
  ```
- **Terminal 2 (Frontend Next.js `:3005`):**
  ```bash
  cd dashboard/frontend
  npm run dev -- -p 3005
  ```

Chi tiết kiến trúc giao diện và toàn bộ API endpoints xem tại [`dashboard/README.md`](dashboard/README.md).

### 4.2. Chạy Pipeline Tích hợp & Mô hình Cốt lõi (`run_pipeline.py`)

```bash
# Chạy đầy đủ 6 giai đoạn (HF Sync -> QA -> EDA -> Link Analysis -> Master Table -> Modeling)
python run_pipeline.py

# Chạy nhanh: bỏ qua EDA và Link Analysis (~20 giây)
python run_pipeline.py --skip-eda --skip-link

# Chạy thêm các thử nghiệm phụ (Odds experiment & Train-start year)
python run_pipeline.py --full-modeling

# Tải lại toàn bộ thư mục clean/ mới nhất từ Hugging Face Hub
python run_pipeline.py --force-sync
```

**Tóm tắt 6 giai đoạn của `run_pipeline.py`:**
- **Stage 0 (HF Sync):** Tải và đồng bộ dữ liệu sạch vào `clean/` và `data/clean/` (sau đó `live_sync_service.py` tiếp tục cập nhật các vòng đấu mới nhất mùa `2026/27`).
- **Stage 1 (QA — `validate.py`):** Chạy 124 kiểm định chất lượng và chống rò rỉ dữ liệu.
- **Stage 2 (EDA — `run_eda.py`):** Chạy 254 kiểm tra, xuất 16 biểu đồ PNG, danh mục đặc trưng và `report.html`.
- **Stage 3 (Link Analysis):** Chạy kiểm thử chống rò rỉ và xuất 9 đặc trưng đồ thị (`gr_*`).
- **Stage 4 (Master Table):** Gộp theo `match_id` thành `clean/master_features.csv`.
- **Stage 5 (Modeling — `modeling.train_eval`):** Huấn luyện Poisson + Dixon–Coles và các mô hình `M0–M7`, kiểm định giả thuyết `H1–H9`, đánh giá tập Test và xuất `predictions_test.csv`, `test_metrics.csv`, `hypothesis_tests.csv`, `final_models.joblib` vào `outputs/run_*/` và `clean/modeling_outputs/`.

### 4.3. Chạy Chuỗi Readiness Gate & Hệ thống 6 Mô-đun ML (`run_all.py`)

```bash
# Chạy toàn bộ chuỗi: Prepare -> Readiness Gate -> Train (khi quyết định cổng thay đổi) -> Predict
python run_all.py

# Bắt đầu từ dữ liệu đã có trong data/clean/
python run_all.py --skip-prepare

# Ép huấn luyện lại và chạy đánh giá chi tiết cho hệ thống 6 mô-đun
python run_all.py --skip-prepare --train --evaluate
```

### 4.4. Thu thập Dữ liệu (`crawlers/`)

```bash
# Kiểm tra kế hoạch crawl các nguồn HTTP công khai (CI profile)
python -m crawlers.run --profile ci --scope daily --mode plan

# Chạy thu thập và đồng bộ lên Hugging Face (cần HF_TOKEN)
python -m crawlers.run --profile ci --scope daily --mode execute --sync
```

Trên Windows có thể chạy `start_crawlers.bat` cho các tác vụ local (`daily_public`, `daily_private`, `daily_all`). Lịch chạy tự động hằng ngày trên GitHub Actions được cấu hình tại `.github/workflows/daily_epl_crawl.yml`.

### 4.5. Xuất bộ biểu đồ tĩnh cho Báo cáo / Slide

```bash
python dashboard/export_figures.py
```

Kết quả được xuất vào `dashboard/figures/` (`.html`, kèm `.png` nếu máy có `kaleido` + Chrome).

---

## 5. Tổng quan Giao diện Dashboard (`EPL Forecast Lab`)

Dashboard được thiết kế theo **4 Tab chính**, hỗ trợ **Dual Persona (`Phổ thông` | `Chuyên sâu`)**, **Story Mode (`Kể chuyện`)** và **Dark/Light Theme**:

1. **Tab 1 — `Dự đoán trận đấu` (`predict`):**
   - Chọn cặp đấu bất kỳ hoặc trận cầu tâm điểm; dự báo xác suất `H/D/A`, ma trận tỷ số Dixon–Coles `7×7`, Top tỷ số khả dĩ, thị trường phụ (Over 2.5, BTTS, Clean Sheet) và nhận định tiếng Việt.
   - Mô phỏng **What-If** trực tiếp (`elo`, `xg`, `goals`), chuyển đổi giữa replay trước trận (`pre_match_replay` qua `match_id`) và trạng thái mới nhất (`season_latest`), tích hợp gợi ý đội hình/chiến thuật 6 mô-đun cùng liên kết sang trang chuyên sâu `/phan-tich-truoc-tran`.
2. **Tab 2 — `Đua vô địch & Hồ sơ CLB` (`overview`):**
   - Bảng xếp hạng & đường đua điểm số theo vòng đấu, mô phỏng mùa giải Monte Carlo (`season_simulation.csv`, `season_rank_probs.csv`), sức mạnh thực, độ khó lịch thi đấu, hồ sơ chiến thuật và hồ sơ chi tiết từng CLB qua nhiều mùa.
3. **Tab 3 — `Độ tin cậy mô hình` (`trust`):**
   - Đối chiếu các mô hình thuần bóng đá `M0–M7`, Reliability Diagram (ECE), Ma trận nhầm lẫn, đánh giá mô hình tỷ số & số bàn thắng (`ScoreGoalsEvaluationPanel`), Forest Plot kiểm định giả thuyết `H1–H8 & H10`, theo dõi hiệu năng thực tế (`track_record.csv`) và tra cứu toàn bộ tập kiểm định Test.
4. **Tab 4 — `Mạng lưới & Chất lượng dữ liệu` (`explore`):**
   - **Sub-tab `Mạng lưới đối đầu`:** Đồ thị đối đầu 46 CLB (Louvain & PageRank), so sánh thứ hạng PageRank với BXH và kiểm tra độ trùng thông tin với Elo.
   - **Sub-tab `Chất lượng dữ liệu, EDA & Readiness Gate`:** Tình trạng Cổng kiểm định Readiness, bảng sự cố theo thành viên, kết quả 124 kiểm định QA, cùng phân tích EDA 27 mùa giải.

---

## 6. Kiến trúc Time-Series & Đồng bộ Thời gian thực

1. **Chia tập theo trình tự thời gian (Chronological Split):** Không trộn ngẫu nhiên; mô hình huấn luyện trên các mùa quá khứ, hiệu chỉnh siêu tham số trên Validation và đánh giá ngoài mẫu trên tập Test (`2024/25 – 2026/27`).
2. **Chống rò rỉ tương lai (`date < snapshot_date`):** Toàn bộ đặc trưng trượt (`elo`, `points5`, `xg5`, 9 đặc trưng đồ thị `gr_*`, 7 chiều chiến thuật) tại mốc `snapshot_date` chỉ tính từ các trận đã kết thúc trước thời điểm đó.
3. **Đồng bộ Thời gian thực (`live_sync_service.py`):** Backend chạy vòng lặp nền (cấu hình qua `LIVE_SYNC_INTERVAL_SEC`) và hỗ trợ làm mới tức thì (`POST /api/v1/data/refresh?live=true`), cập nhật `clean/matches.csv`, tái tạo `features.csv`, tính gia tăng `gr_*` vào `clean/master_features.csv` và làm mới store; Frontend tự kiểm tra `/api/v1/data/version` để cập nhật dữ liệu mới nhất.

---

## 7. Quy trình Git & Tài liệu Tham khảo

### 7.1. Quy trình Pull Request (Bắt buộc)

```bash
# 1. Kéo nhánh Dev mới nhất trước khi tách nhánh
git checkout Dev
git pull origin Dev

# 2. Tạo nhánh riêng theo phần việc
git checkout -b <loai>/<ten-nhanh>

# 3. Kiểm tra build nếu có chỉnh sửa Frontend (dashboard/frontend/)
cd dashboard/frontend
npm run typecheck
npm run build
cd ../..

# 4. Commit, push nhánh riêng và tạo Pull Request -> nhánh Dev
git add <cac-file-da-sua>
git commit -m "<type>(<scope>): mo ta ngan gon thay doi"
git push -u origin <loai>/<ten-nhanh>
```

### 7.2. Tài liệu Chi tiết theo Thành phần

- **Hướng dẫn chuẩn UI & Data Visualization:** [`docs/UI_AND_VISUALIZATION_GUIDE.md`](docs/UI_AND_VISUALIZATION_GUIDE.md)
- **Hướng dẫn chi tiết Dashboard & API:** [`dashboard/README.md`](dashboard/README.md)
- **Báo cáo tổng hợp & tích hợp toàn dự án:** [`docs/FINAL_INTEGRATION_AND_REPORT.md`](docs/FINAL_INTEGRATION_AND_REPORT.md)
- **Hướng dẫn bàn giao dữ liệu TV6 & TV8:** [`docs/HANDOVER_TV6_TV8.md`](docs/HANDOVER_TV6_TV8.md)
- **Nguồn dữ liệu thô & API (TV1):** [`RAW_DATA_CATALOG.md`](RAW_DATA_CATALOG.md), [`docs/CHI_TIET_TOAN_BO_NGUON_DU_LIEU_VA_API.md`](docs/CHI_TIET_TOAN_BO_NGUON_DU_LIEU_VA_API.md)
- **Tích hợp & tiền xử lý dữ liệu (TV2):** [`docs/DATA_INTEGRATION_AND_PREPROCESSING.md`](docs/DATA_INTEGRATION_AND_PREPROCESSING.md), [`docs/DATA_DICTIONARY.md`](docs/DATA_DICTIONARY.md)
- **Kiến trúc PostgreSQL Raw Storage V2 (TV3):** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/raw_data_handover.md`](docs/raw_data_handover.md)
- **Khám phá dữ liệu EDA & Readiness Gate (TV4):** [`reports/eda_matches_features/report.md`](reports/eda_matches_features/report.md), [`Readiness/README.md`](Readiness/README.md)
- **Phân tích mạng lưới (TV5):** [`link_analysis/README.md`](link_analysis/README.md)
- **Mô hình hóa & Hệ thống 6 mô-đun (TV7):** [`modeling/Modeling.md`](modeling/Modeling.md), [`Training_ML_Hethong/README.md`](Training_ML_Hethong/README.md)
