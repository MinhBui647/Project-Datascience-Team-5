# ⚽ Project Data Science — Team 5: Dự Đoán Kết Quả & Tỷ Số Ngoại Hạng Anh (EPL 2000/01 – 2026/27)

Hệ thống Khoa học Dữ liệu đầu–cuối (End-to-End Pipeline) dự đoán **xác suất kết quả trận đấu (Thắng / Hòa / Thua — H/D/A)** và **số bàn thắng / tỷ số chính xác** cho giải Ngoại Hạng Anh qua **27 mùa giải (2000/01 – 2026/27)** với dữ liệu đa nguồn chuẩn hóa trên **Hugging Face Dataset Hub** (`Toibinguz/epl-premier-league-dataset`).

> **Nhánh tích hợp chính thức (`Integration_Final`):** Hợp nhất mã nguồn sạch từ tất cả các phân hệ chuyên môn, giữ nguyên cấu trúc thư mục gốc của từng thành viên và điều phối chạy kiểm chứng toàn tuyến chỉ với **1 lệnh (`python run_pipeline.py`)**.

---

## 👥 Phân Công & Cấu Trúc Dự Án (9 Thành Viên)

| TV | Họ tên | Vai trò | Thư mục / Nhánh nguồn | Trạng thái tích hợp |
| :-: | :--- | :--- | :--- | :---: |
| **1** | **Lê Trường Giang** (202416187) | Web Crawling | [`crawler_pipeline/`](crawler_pipeline/), [`RAW_DATA_CATALOG.md`](RAW_DATA_CATALOG.md) (`origin/Crawl`) | ✅ Đã tích hợp |
| **2** | **Bùi Anh Minh** (202400059) | Data Integration & Preparation | [`Data integration and preprocessing/`](Data%20integration%20and%20preprocessing/), [`data/00_master_entities/`](data/00_master_entities/) (`origin/Data_itegration`) | ✅ Đã tích hợp |
| **3** | **Vũ Đình Đồng** (202400036) | Big Data Management | [`scripts/`](scripts/), [`sql/`](sql/), [`config/`](config/), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) (`origin/Raw_Storage`) | ✅ Đã tích hợp |
| **4** | **Vũ Hoàng Dương** (202416175) | Exploratory Data Analysis | [`reports/eda_matches_features/`](reports/eda_matches_features/) (`origin/EDA`) | ✅ Đã tích hợp |
| **5** | **Đoàn Quốc Khánh** (202416243) | Link Analysis | [`link_analysis/`](link_analysis/) (`origin/Link_Analysis`) | ✅ Đã tích hợp |
| **6** | **Hồ Viết Mạnh** | Data Visualization & Dashboard | `dashboard/` *(Chờ nộp nhánh)* | ⏳ Sẵn sàng tiếp nhận |
| **7** | **Mỵ Duy Hải Anh** | Predictive Modeling | [`modeling/`](modeling/), [`EPL_train_dev_test_.ipynb`](EPL_train_dev_test_.ipynb) (`origin/predict_model`) | ✅ Đã tích hợp |
| **8** | **Lưu Hoàng Phương** (202416317) | Model Evaluation | `evaluation/` *(Chờ nộp nhánh)* | ⏳ Sẵn sàng tiếp nhận |
| **9** | **Đỗ Lê Hoàng** (202416208) | Project Integration & Reporting | [`run_pipeline.py`](run_pipeline.py), [`docs/FINAL_INTEGRATION_AND_REPORT.md`](docs/FINAL_INTEGRATION_AND_REPORT.md), [`docs/FINAL_PRESENTATION_SLIDES_AND_SCRIPT.md`](docs/FINAL_PRESENTATION_SLIDES_AND_SCRIPT.md) | ✅ Đã hoàn thiện khung & tích hợp 7/9 phần |

---

## 🚀 Hướng Dẫn Cài Đặt & Tái Chạy Toàn Bộ Pipeline (1-Click Reproducibility)

### 1. Cài đặt thư viện
Yêu cầu Python 3.10+.
```bash
pip install -r requirements.txt
```

### 2. Chạy toàn bộ quy trình tích hợp (Từ tải dữ liệu sạch $\rightarrow$ Kiểm định QA $\rightarrow$ EDA $\rightarrow$ Link Analysis $\rightarrow$ Huấn luyện & Đánh giá Mô hình)
```bash
# Chạy đầy đủ từ Stage 0 đến Stage 5 (tự tải clean/ từ Hugging Face nếu chưa có)
python run_pipeline.py
```

Các tùy chọn chạy linh hoạt:
```bash
# Chạy nhanh kiểm định TV2 + Hợp nhất bảng đặc trưng + Huấn luyện & xuất dự đoán TV7 (~20 giây)
python run_pipeline.py --skip-eda --skip-link

# Chạy đầy đủ kèm cả 2 thử nghiệm phụ của TV7 (Odds experiment & Train-start year)
python run_pipeline.py --full-modeling

# Ép tải lại toàn bộ bản clean/ mới nhất từ Hugging Face Hub
python run_pipeline.py --force-sync
```

### 3. Kết quả kiểm chứng sau khi chạy `run_pipeline.py`
* **Stage 0 (HF Sync):** Tải & đồng bộ 1–1 toàn bộ 18 file trong `clean/` và `data/clean/` (9.870 trận, 27 mùa giải `2000-08-19` $\rightarrow$ `2026-10-25`).
* **Stage 1 (TV2 `validate.py`):** **124 / 124 bài kiểm tra QA PASSED** (`leakage_check_passed = True`).
* **Stage 2 (TV4 `run_eda.py`):** **254 / 254 kiểm tra kiểm toán độc lập (0 Failed)**, xuất 16 biểu đồ PNG, 98 đặc trưng ứng viên và `report.html`.
* **Stage 3 (TV5 Link Analysis):** **6 / 6 bài test tự động PASSED**, xuất 9 đặc trưng đồ thị `gr_*` cho đủ 9.870 trận.
* **Stage 4 (TV9 Master Table):** Hợp nhất 1–1 theo `match_id` $\rightarrow$ `clean/master_features.csv` (**9.870 trận $\times$ 122 cột**: 12 định danh + 107 đặc trưng trước trận + 3 nhãn).
* **Stage 5 (TV7 `modeling.train_eval`):** Huấn luyện Poisson + Dixon–Coles & M0–M7, kiểm định H1–H9, đánh giá 1 lần trên tập Test (840 trận mùa `2024/25 – 2026/27`) và xuất `predictions_test.csv`, `test_metrics.csv`, `hypothesis_tests.csv`, `final_models.joblib` vào `outputs/run_*/` (đồng bộ bản gọn sang `clean/modeling_outputs/`).

---

## 📚 Tài Liệu Chi Tiết Từng Phân Hệ
* **Báo cáo tổng hợp cuối kỳ (TV9):** [`docs/FINAL_INTEGRATION_AND_REPORT.md`](docs/FINAL_INTEGRATION_AND_REPORT.md)
* **Nội dung Slide & Kịch bản thuyết trình 9 người (TV9):** [`docs/FINAL_PRESENTATION_SLIDES_AND_SCRIPT.md`](docs/FINAL_PRESENTATION_SLIDES_AND_SCRIPT.md)
* **Hướng dẫn bàn giao đầu vào cho TV6 & TV8:** [`docs/HANDOVER_TV6_TV8.md`](docs/HANDOVER_TV6_TV8.md)
* **Từ điển dữ liệu thô & nguồn API (TV1):** [`RAW_DATA_CATALOG.md`](RAW_DATA_CATALOG.md), [`docs/CHI_TIET_TOAN_BO_NGUON_DU_LIEU_VA_API.md`](docs/CHI_TIET_TOAN_BO_NGUON_DU_LIEU_VA_API.md)
* **Cơ chế Tích hợp & Tiền xử lý (TV2):** [`docs/DATA_INTEGRATION_AND_PREPROCESSING.md`](docs/DATA_INTEGRATION_AND_PREPROCESSING.md)
* **Kiến trúc PostgreSQL Raw Storage V2 (TV3):** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/raw_data_handover.md`](docs/raw_data_handover.md)
* **Báo cáo Khám phá Dữ liệu EDA (TV4):** [`reports/eda_matches_features/report.md`](reports/eda_matches_features/report.md)
* **Báo cáo Phân tích Mạng lưới (TV5):** [`link_analysis/README.md`](link_analysis/README.md)
* **Tài liệu Mô hình hóa & Thực nghiệm (TV7):** [`modeling/Modeling.md`](modeling/Modeling.md)
