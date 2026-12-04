# `Readiness/`: cổng kiểm định dữ liệu (Data Readiness Gate)

Cổng đứng giữa **dữ liệu đã làm sạch** (`data/clean/`, TV2) và **phần huấn luyện** (`Training ML/`, `Training_ML_Hethong/`, TV7). Mỗi lần chạy, cổng trả lời ba câu:

1. **Dữ liệu có toàn vẹn không?** (lớp 0, D1–D7: niêm phong, QA, khóa trận, nhãn, số trận, schema, tính lại đặc trưng). Sai thì **FAIL**, không mô hình nào được huấn luyện.
2. **Cột nào được mô hình dùng, cho mục tiêu nào, với điều kiện gì?** (registry: `approved` / `conditional` / `rejected`, kèm mã lý do và phép thử đóng góp có khoảng tin cậy).
3. **Mỗi mô-đun của hệ thống có sẵn sàng không, và ai phải sửa gì?** (`READY` / `READY_WITH_CONDITIONS` / `NOT_READY`, việc của từng thành viên).

Giải thích đầy đủ cho người mới: [docs/CO_CHE_READINESS.md](docs/CO_CHE_READINESS.md).

---

## Cách chạy

Từ **thư mục gốc của dự án** (cổng đọc `data/clean/` và `config/` ở đó):

```bash
python Readiness/readiness.py              # ~2–3 phút; mã thoát 0 = PASS / PASS_WITH_WARNINGS, 1 = FAIL
python -m pytest Readiness/tests -q        # 35 kiểm thử
python run_all.py                          # cả chuỗi: làm sạch -> cổng -> huấn luyện -> dự đoán
```

Biến môi trường (dùng cho kiểm thử): `EPL_DATA_DIR` (thay `data/clean`), `EPL_READINESS_OUT` (thay `Readiness/reports`), `EPL_MODEL_FEATURES`.

---

## Cấu trúc

```
Readiness/
├── readiness.py            chương trình chính: lớp 0, mô-đun 4a (6 bước, phép thử I1–I13, sàng lọc IA),
│                           tổng hợp trạng thái, ghi kết quả
├── readiness_modules.py    các mô-đun 1, 2, 3, 4b, 5 và kiểm tra Elo
├── column_catalog.py       danh mục cột cho TV7: mỗi cột của data/clean vào đúng một trong 9 cách dùng
├── readiness_report.py     viết các file .md (tóm tắt, việc của từng người, bảng mã)
├── audit.py                kiểm tra độc lập D3, D4, D7 (EDA/run_eda.py cũng dùng file này)
├── config/readiness.json   MỌI ngưỡng, 13 phép thử đăng ký trước, cấu hình sàng lọc, người phụ trách từng mã
├── docs/CO_CHE_READINESS.md  giải thích cơ chế cho người mới
├── reports/                kết quả lần chạy gần nhất (bản gốc; SINH TỰ ĐỘNG)
└── tests/test_readiness.py
```

## Cổng cần gì từ phần còn lại của dự án

Thư mục này **không tự chạy độc lập**: nó kiểm định dữ liệu và hợp đồng của dự án. Khi clone riêng, đặt `Readiness/` ở gốc dự án cạnh các thư mục sau.

| Đọc | Của ai | Dùng để |
|---|---|---|
| `data/clean/` (`matches.csv`, `features.csv`, `feature_spec.csv`, `qa_report.json`, `source_manifest.json`, `source_freshness.json`, `cleaning_log.csv`, `player_matches.csv`) | TV2 | dữ liệu được kiểm định |
| `config/data_contract.json`, `config/splits.json` | chung cả dự án | schema bắt buộc; ranh giới train / dev / test |
| `docs/data_requests.csv` | chung | yêu cầu dữ liệu giữa các thành viên |
| `Training ML/models/model_features.json` | TV7 | phát hiện mô hình đang dùng cột đã bị loại (M1, CH) |
| `Training ML/outputs/predictions_history.csv` | TV7 | mô-đun 5 (bảng kiểm chứng) |
| `data/raw_data/fpl_api/` | TV1 | mô-đun 4b (dữ liệu cầu thủ) |

## Cổng ghi ra đâu

- `Readiness/reports/`: bản gốc của mọi kết quả.
- `data/clean/readiness/`: bản phát hành (cùng nội dung) để bên huấn luyện đọc và để TV2 đẩy lên Hugging Face cùng `data/clean`.

| File | Nội dung |
|---|---|
| `readiness_report.json` | kết luận (`PASS` / `PASS_WITH_WARNINGS` / `FAIL`), trạng thái từng mô-đun, mã băm đầu vào |
| `feature_registry.csv` | mỗi cột: trạng thái, phạm vi mục tiêu, điều kiện, mã lý do, số liệu kiểm định |
| `influence_tests.csv`, `screening_tests.csv`, `strength_tests.csv`, `target_registry.csv` | chi tiết các phép thử |
| `column_catalog.csv`, `CHON_COT_CHO_MO_HINH.md` | danh mục cột cho TV7 |
| `issues.csv`, `ISSUES_TV*.md`, `READINESS_SUMMARY.md`, `GIAI_THICH_MA.md` | việc của từng người, tóm tắt, bảng mã |

## Ai đọc kết quả của cổng

- `Training ML/readiness_gate.py` và `Training_ML_Hethong/readiness_gate.py` (thuộc hai thư mục huấn luyện): đọc `data/clean/readiness/`, từ chối huấn luyện / dự đoán khi cổng đóng hoặc `features.csv` khác bản đã kiểm định, chỉ dùng cột được phép.
- `Training_ML_Hethong/common.py` đọc `Readiness/config/readiness.json` (ngưỡng của mô-đun 5, cấu hình phong cách, lịch).
- `run_all.py` chạy cổng ở bước 2/6 và dừng chuỗi nếu cổng FAIL.

## Nguyên tắc

1. Ngưỡng nằm trong `config/readiness.json` và được chốt **trước** khi chạy; đổi ngưỡng phải commit kèm lý do.
2. Một cột chỉ được dùng khi **có ích** theo phép thử đóng góp (khoảng tin cậy 95% của mức cải thiện nằm hẳn dưới 0), đo bằng rolling-origin, không bao giờ trên tập test.
3. Cổng không sửa dữ liệu: nó chỉ kết luận và giao việc.
