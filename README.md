# Project Data Science - Team 5: Dự đoán kết quả & tỷ số Ngoại Hạng Anh (2000/01 - 2026/27)

Đồ án môn Khoa học Dữ liệu của Nhóm 5: xây dựng pipeline thu thập, xử lý dữ liệu và dự đoán xác suất kết quả trận đấu (Thắng / Hòa / Thua - H/D/A) cũng như số bàn thắng / tỷ số cho giải Ngoại Hạng Anh (EPL) qua 27 mùa giải (2000/01 - 2026/27). Dữ liệu đã làm sạch được đồng bộ trên Hugging Face Dataset Hub (`Toibinguz/epl-premier-league-dataset`).

Nhánh `Integration_Final` gom code từ các phần việc của nhóm, giữ nguyên thư mục riêng của từng thành viên và có file `run_pipeline.py` để chạy lại toàn bộ luồng từ đầu đến cuối.

---

## Phân công thành viên

| STT | Họ tên | Phụ trách | Thư mục / Tài liệu chính | Trạng thái |
| :-: | :--- | :--- | :--- | :---: |
| 1 | Lê Trường Giang (202416187) | Web Crawling | [`crawler_pipeline/`](crawler_pipeline/), [`RAW_DATA_CATALOG.md`](RAW_DATA_CATALOG.md) (`origin/Crawl`) | Đã tích hợp |
| 2 | Bùi Anh Minh (202400059) | Data Integration & Preparation | [`Data integration and preprocessing/`](Data%20integration%20and%20preprocessing/), [`data/00_master_entities/`](data/00_master_entities/) (`origin/Data_itegration`) | Đã tích hợp |
| 3 | Vũ Đình Đồng (202400036) | Big Data Management | [`scripts/`](scripts/), [`sql/`](sql/), [`config/`](config/), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) (`origin/Raw_Storage`) | Đã tích hợp |
| 4 | Vũ Hoàng Dương (202416175) | Exploratory Data Analysis | [`reports/eda_matches_features/`](reports/eda_matches_features/) (`origin/EDA`) | Đã tích hợp |
| 5 | Đoàn Quốc Khánh (202416243) | Link Analysis | [`link_analysis/`](link_analysis/) (`origin/Link_Analysis`) | Đã tích hợp |
| 6 | Hồ Viết Mạnh | Data Visualization & Dashboard | `dashboard/` | Chờ cập nhật |
| 7 | Mỵ Duy Hải Anh | Predictive Modeling | [`modeling/`](modeling/), [`EPL_train_dev_test_.ipynb`](EPL_train_dev_test_.ipynb) (`origin/predict_model`) | Đã tích hợp |
| 8 | Lưu Hoàng Phương (202416317) | Model Evaluation | `evaluation/` | Chờ cập nhật |
| 9 | Đỗ Lê Hoàng (202416208) | Project Integration & Reporting | [`run_pipeline.py`](run_pipeline.py), [`docs/FINAL_INTEGRATION_AND_REPORT.md`](docs/FINAL_INTEGRATION_AND_REPORT.md) | Đã tích hợp (7/9 phần) |

---

## Hướng dẫn cài đặt và chạy lại pipeline

### 1. Cài đặt môi trường

Yêu cầu Python 3.10 trở lên:

```bash
pip install -r requirements.txt
```

### 2. Chạy pipeline

Lệnh mặc định sẽ tự tải dữ liệu `clean/` từ Hugging Face (nếu local chưa có), chạy kiểm tra dữ liệu, EDA, Link Analysis, gộp bảng đặc trưng và huấn luyện/đánh giá mô hình:

```bash
python run_pipeline.py
```

Một số tùy chọn khác khi cần chạy nhanh hoặc debug:

```bash
# Bỏ qua EDA và Link Analysis, chỉ kiểm tra dữ liệu + gộp bảng + train/eval (~20s)
python run_pipeline.py --skip-eda --skip-link

# Chạy thêm cả 2 thử nghiệm phụ của phần Modeling (Odds experiment & Train-start year)
python run_pipeline.py --full-modeling

# Tải lại toàn bộ thư mục clean/ mới nhất từ Hugging Face Hub
python run_pipeline.py --force-sync
```

### 3. Các bước chính trong `run_pipeline.py`

- **Stage 0 (HF Sync):** Tải và đồng bộ 18 file dữ liệu sạch trong `clean/` và `data/clean/` (9.870 trận đấu qua 27 mùa, từ `2000-08-19` đến `2026-10-25`).
- **Stage 1 (QA - TV2 `validate.py`):** Chạy 124 bài kiểm tra chất lượng và kiểm tra rò rỉ dữ liệu (`leakage_check_passed = True`).
- **Stage 2 (EDA - TV4 `run_eda.py`):** Chạy 254 kiểm tra dữ liệu, xuất 16 biểu đồ PNG, 98 đặc trưng ứng viên và file `report.html`.
- **Stage 3 (Link Analysis - TV5):** Chạy 6 test tự động và xuất 9 đặc trưng đồ thị (`gr_*`) cho toàn bộ 9.870 trận.
- **Stage 4 (Master Table - TV9):** Gộp các bảng theo `match_id` thành `clean/master_features.csv` (9.870 dòng x 122 cột: 12 cột định danh, 107 đặc trưng trước trận, 3 cột nhãn).
- **Stage 5 (Modeling - TV7 `modeling.train_eval`):** Huấn luyện Poisson + Dixon-Coles và các mô hình M0-M7, kiểm định giả thuyết H1-H9, đánh giá trên tập Test (840 trận từ mùa 2024/25 đến 2026/27). Kết quả (`predictions_test.csv`, `test_metrics.csv`, `hypothesis_tests.csv`, `final_models.joblib`) được lưu vào `outputs/run_*/` và đồng bộ sang `clean/modeling_outputs/`.

---

## Tài liệu tham khảo theo từng phần

- Báo cáo tổng hợp: [`docs/FINAL_INTEGRATION_AND_REPORT.md`](docs/FINAL_INTEGRATION_AND_REPORT.md)
- Hướng dẫn bàn giao dữ liệu cho TV6 & TV8: [`docs/HANDOVER_TV6_TV8.md`](docs/HANDOVER_TV6_TV8.md)
- Nguồn dữ liệu thô & API (TV1): [`RAW_DATA_CATALOG.md`](RAW_DATA_CATALOG.md), [`docs/CHI_TIET_TOAN_BO_NGUON_DU_LIEU_VA_API.md`](docs/CHI_TIET_TOAN_BO_NGUON_DU_LIEU_VA_API.md)
- Tích hợp & tiền xử lý dữ liệu (TV2): [`docs/DATA_INTEGRATION_AND_PREPROCESSING.md`](docs/DATA_INTEGRATION_AND_PREPROCESSING.md)
- Kiến trúc PostgreSQL Raw Storage V2 (TV3): [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/raw_data_handover.md`](docs/raw_data_handover.md)
- Khám phá dữ liệu EDA (TV4): [`reports/eda_matches_features/report.md`](reports/eda_matches_features/report.md)
- Phân tích mạng lưới (TV5): [`link_analysis/README.md`](link_analysis/README.md)
- Mô hình hóa & thực nghiệm (TV7): [`modeling/Modeling.md`](modeling/Modeling.md)
