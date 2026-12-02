# Project Data Science — Team 5: Dự đoán Kết quả & Tỷ số Ngoại Hạng Anh (2000/01 – 2026/27)

Đồ án môn Khoa học Dữ liệu của **Nhóm 5**: xây dựng pipeline hoàn chỉnh từ thu thập dữ liệu, quản lý kho dữ liệu thô, tích hợp và làm sạch, khám phá dữ liệu (EDA), phân tích mạng lưới đối đầu, huấn luyện mô hình dự đoán kết quả (Thắng / Hòa / Thua — `H/D/A`) & phân phối tỷ số cho giải Ngoại Hạng Anh (EPL) qua 27 mùa giải (`2000/01 – 2026/27`, 9.870 trận đấu), cùng giao diện trực quan hóa tương tác **EPL Forecast Lab** (`dashboard/`).

Dữ liệu đã làm sạch được đồng bộ trên Hugging Face Dataset Hub (`Toibinguz/epl-premier-league-dataset`). **Nhánh phát triển tích hợp chính của dự án là `Dev`.**

---

## 1. Phân công Thành viên

| STT | Họ tên | Phụ trách | Thư mục / Tài liệu chính | Trạng thái |
| :-: | :--- | :--- | :--- | :---: |
| 1 | Lê Trường Giang (202416187) | Web Crawling | [`crawler_pipeline/`](crawler_pipeline/), [`RAW_DATA_CATALOG.md`](RAW_DATA_CATALOG.md) (`origin/Crawl`) | Đã tích hợp |
| 2 | Bùi Anh Minh (202400059) | Data Integration & Preparation | [`Data integration and preprocessing/`](Data%20integration%20and%20preprocessing/), [`data/00_master_entities/`](data/00_master_entities/) (`origin/Data_itegration`) | Đã tích hợp |
| 3 | Vũ Đình Đồng (202400036) | Big Data Management | [`scripts/`](scripts/), [`sql/`](sql/), [`config/`](config/), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) (`origin/Raw_Storage`) | Đã tích hợp |
| 4 | Vũ Hoàng Dương (202416175) | Exploratory Data Analysis | [`reports/eda_matches_features/`](reports/eda_matches_features/) (`origin/EDA`) | Đã tích hợp |
| 5 | Đoàn Quốc Khánh (202416243) | Link Analysis | [`link_analysis/`](link_analysis/) (`origin/Link_Analysis`) | Đã tích hợp |
| 6 | Hồ Viết Mạnh | Data Visualization & Dashboard | [`dashboard/`](dashboard/), [`docs/UI_AND_VISUALIZATION_GUIDE.md`](docs/UI_AND_VISUALIZATION_GUIDE.md) | Đã tích hợp |
| 7 | Mỵ Duy Hải Anh | Predictive Modeling | [`modeling/`](modeling/), [`EPL_train_dev_test_.ipynb`](EPL_train_dev_test_.ipynb) (`origin/predict_model`) | Đã tích hợp |
| 8 | Lưu Hoàng Phương (202416317) | Model Evaluation | `evaluation/` | Chờ cập nhật |
| 9 | Đỗ Lê Hoàng (202416208) | Project Integration & Reporting | [`run_pipeline.py`](run_pipeline.py), [`docs/FINAL_INTEGRATION_AND_REPORT.md`](docs/FINAL_INTEGRATION_AND_REPORT.md) | Đã tích hợp |

---

## 2. Hướng dẫn Cài đặt Dự án

### 2.1. Yêu cầu môi trường
- **Git**
- **Python 3.10 trở lên** (dùng cho toàn bộ pipeline KHDL và Backend FastAPI)
- **Node.js 20 trở lên** kèm `npm` (chỉ cần khi chạy hoặc phát triển giao diện Web Dashboard `dashboard/frontend/`)

### 2.2. Clone mã nguồn & cài đặt thư viện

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

*(Tùy chọn)* Nếu muốn dùng script xuất biểu đồ tĩnh cho báo cáo (`dashboard/export_figures.py`), cài thêm Plotly:

```bash
pip install "plotly>=5.20"
```

---

## 3. Hướng dẫn Sử dụng Dự án

### 3.1. Chạy Pipeline Dữ liệu & Mô hình (`run_pipeline.py`)

Lệnh mặc định sẽ tự động tải dữ liệu sạch từ Hugging Face (nếu thư mục `clean/` chưa có), chạy kiểm tra chất lượng dữ liệu, EDA, Link Analysis, gộp bảng đặc trưng tổng hợp và huấn luyện/đánh giá mô hình:

```bash
python run_pipeline.py
```

Các tùy chọn chạy nhanh / nâng cao:

```bash
# Bỏ qua EDA và Link Analysis, chỉ kiểm tra dữ liệu + gộp bảng + train/eval (~20 giây)
python run_pipeline.py --skip-eda --skip-link

# Chạy thêm cả 2 thử nghiệm phụ của phần Modeling (Odds experiment & Train-start year)
python run_pipeline.py --full-modeling

# Tải lại toàn bộ thư mục clean/ mới nhất từ Hugging Face Hub
python run_pipeline.py --force-sync
```

**Tóm tắt 6 giai đoạn trong `run_pipeline.py`:**
- **Stage 0 (HF Sync):** Tải và đồng bộ 18 file dữ liệu sạch trong `clean/` và `data/clean/` (9.870 trận đấu qua 27 mùa, từ `2000-08-19` đến `2026-10-25`).
- **Stage 1 (QA — TV2 `validate.py`):** Chạy 124 bài kiểm tra chất lượng và chống rò rỉ dữ liệu (`leakage_check_passed = True`).
- **Stage 2 (EDA — TV4 `run_eda.py`):** Chạy 254 kiểm tra dữ liệu, xuất 16 biểu đồ PNG, 98 đặc trưng ứng viên và `report.html`.
- **Stage 3 (Link Analysis — TV5):** Chạy 6 test tự động và xuất 9 đặc trưng đồ thị (`gr_*`) cho toàn bộ 9.870 trận.
- **Stage 4 (Master Table — TV9):** Gộp các bảng theo `match_id` thành `clean/master_features.csv` (9.870 dòng × 122 cột: 12 định danh, 107 đặc trưng trước trận, 3 nhãn).
- **Stage 5 (Modeling — TV7 `modeling.train_eval`):** Huấn luyện Poisson + Dixon–Coles và các mô hình `M0–M7`, kiểm định giả thuyết `H1–H9`, đánh giá trên tập Test (840 trận mùa `2024/25 – 2026/27`). Đầu ra (`predictions_test.csv`, `test_metrics.csv`, `hypothesis_tests.csv`, `final_models.joblib`) được lưu vào `outputs/run_*/` và đồng bộ sang `clean/modeling_outputs/`.

### 3.2. Khởi chạy Dashboard Tương tác (`EPL Forecast Lab`)

> Lưu ý: Hãy chạy `python run_pipeline.py` ít nhất 1 lần trước khi mở Dashboard (hoặc để `start_dashboard.py` tự động chạy bước chuẩn bị dữ liệu nếu thiếu).

**Cách 1 — Chạy nhanh bằng 1 lệnh (hoặc nhấp đúp `dashboard/START_DASHBOARD.bat` trên Windows):**

```bash
python dashboard/start_dashboard.py
```

Sau khi khởi động xong, mở trình duyệt tại:
- **Giao diện Dashboard:** `http://localhost:3005`
- **Tài liệu API FastAPI (Swagger):** `http://127.0.0.1:8005/docs`

**Cách 2 — Chạy thủ công 2 Terminal (phù hợp khi đang code UI / API):**

- **Terminal 1 (Backend FastAPI `:8005`, chạy từ thư mục gốc repo):**
  ```bash
  python -m uvicorn dashboard.backend.app.main:app --host 127.0.0.1 --port 8005 --reload
  ```
- **Terminal 2 (Frontend Next.js `:3005`):**
  ```bash
  cd dashboard/frontend
  npm run dev -- -p 3005
  ```

Chi tiết các Tab và API endpoints xem tại [`dashboard/README.md`](dashboard/README.md).

### 3.3. Xuất bộ biểu đồ tĩnh cho Báo cáo / Slide

```bash
python dashboard/export_figures.py
```

Script sẽ tạo 11 biểu đồ Plotly (`.html`, kèm `.png` nếu máy có `kaleido` + Chrome) trong thư mục `dashboard/figures/`.

---

## 4. Hướng dẫn cho Thành viên làm UI & Data Visualization

### 4.1. Tài liệu Chuẩn Bắt buộc

Thành viên phụ trách **UI, UX hoặc vẽ biểu đồ (Data Visualization)** **PHẢI lấy file sau làm tài liệu chuẩn gốc**:

- 👉 **[`docs/UI_AND_VISUALIZATION_GUIDE.md`](docs/UI_AND_VISUALIZATION_GUIDE.md)** — Quy định đầy đủ về:
  - Kiến trúc tách lớp FastAPI + Next.js Proxy (`ALLOWED_API_PATHS`) + Apache ECharts.
  - Hệ sinh thái component (`shadcn/ui`, `Tremor Raw`, `Magic UI`, `Aceternity UI`, `EChartBase`) và Design Tokens Dark/Light (`tokens.css`).
  - Quy chuẩn vẽ biểu đồ không cắt nhãn, đảo chiều đúng logic, chống rò rỉ tương lai (`snapshot_date`) và đồng bộ `Phổ thông / Chuyên sâu`.
  - Checklist 6 bước khi thêm API hoặc biểu đồ mới.
  - Danh mục website bóng đá, dashboard mẫu và các repo tham khảo chung.

Tài liệu bổ trợ nên đọc thêm khi chỉnh sửa UI/UX:
- [`dashboard/README.md`](dashboard/README.md) — Danh sách màn hình, API endpoints và hướng dẫn chạy.
- [`dashboard/UI_UX_AUDIT_AND_REDESIGN_PLAN.md`](dashboard/UI_UX_AUDIT_AND_REDESIGN_PLAN.md) — Các lỗi UI/UX cần tránh lặp lại và định hướng thiết kế V2.
- [`docs/PRODUCT_AUDIT_REPORT.md`](docs/PRODUCT_AUDIT_REPORT.md) — Báo cáo kiểm toán trải nghiệm sản phẩm và độ tin cậy dữ liệu hiển thị.

### 4.2. Quy trình Git & Pull Request (Bắt buộc cho UI / Visualize)

Để tránh xung đột mã nguồn và giữ nhánh `Dev` luôn chạy ổn định:
**Mọi thành viên khi làm một tính năng UI hoặc biểu đồ/visualization mới đều phải tạo một nhánh riêng tách từ `Dev`, kiểm tra chạy/build đạt chuẩn trên máy mình, sau đó mở Pull Request (PR) vào nhánh `Dev` để chủ dự án review và merge.** Không commit hoặc push trực tiếp lên `Dev`.

```bash
# 1. Cập nhật nhánh Dev mới nhất
git checkout Dev
git pull origin Dev

# 2. Tạo nhánh riêng cho phần UI / Visualization bạn phụ trách
# Ví dụ: feat/ui-match-timeline hoặc feat/viz-club-radar
git checkout -b feat/ui-<ten-tinh-nang>

# 3. Code và kiểm tra trước khi push (trong dashboard/frontend/)
cd dashboard/frontend
npm run typecheck
npm run lint
npm run build
cd ../..

# 4. Commit và push nhánh riêng lên GitHub, sau đó tạo Pull Request -> nhánh Dev
git add .
git commit -m "feat(ui): mo ta ngan tinh nang UI/Visualize"
git push -u origin feat/ui-<ten-tinh-nang>
```

---

## 5. Tài liệu Tham khảo Theo từng Phần của Dự án

- **Hướng dẫn chuẩn UI & Data Visualization:** [`docs/UI_AND_VISUALIZATION_GUIDE.md`](docs/UI_AND_VISUALIZATION_GUIDE.md)
- **Hướng dẫn chi tiết Dashboard & API:** [`dashboard/README.md`](dashboard/README.md)
- **Báo cáo tổng hợp toàn dự án:** [`docs/FINAL_INTEGRATION_AND_REPORT.md`](docs/FINAL_INTEGRATION_AND_REPORT.md)
- **Hướng dẫn bàn giao dữ liệu cho TV6 & TV8:** [`docs/HANDOVER_TV6_TV8.md`](docs/HANDOVER_TV6_TV8.md)
- **Nguồn dữ liệu thô & API (TV1):** [`RAW_DATA_CATALOG.md`](RAW_DATA_CATALOG.md), [`docs/CHI_TIET_TOAN_BO_NGUON_DU_LIEU_VA_API.md`](docs/CHI_TIET_TOAN_BO_NGUON_DU_LIEU_VA_API.md)
- **Tích hợp & tiền xử lý dữ liệu (TV2):** [`docs/DATA_INTEGRATION_AND_PREPROCESSING.md`](docs/DATA_INTEGRATION_AND_PREPROCESSING.md)
- **Kiến trúc PostgreSQL Raw Storage V2 (TV3):** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/raw_data_handover.md`](docs/raw_data_handover.md)
- **Khám phá dữ liệu EDA (TV4):** [`reports/eda_matches_features/report.md`](reports/eda_matches_features/report.md)
- **Phân tích mạng lưới (TV5):** [`link_analysis/README.md`](link_analysis/README.md)
- **Mô hình hóa & thực nghiệm (TV7):** [`modeling/Modeling.md`](modeling/Modeling.md)
