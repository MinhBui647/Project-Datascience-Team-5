# Dashboard & Data Visualization — Thành viên 6 (Hồ Viết Mạnh)

Dashboard Streamlit trình bày dữ liệu, kết quả Link Analysis và dự đoán của mô hình EPL.
**Chỉ đọc** đầu ra của các thành viên khác; không sửa file nào ngoài thư mục `dashboard/`.

## Cách chạy (từ thư mục gốc của repo)

```bash
pip install -r requirements.txt -r dashboard/requirements.txt
python run_pipeline.py            # sinh clean/ và clean/modeling_outputs/ (lần đầu)
streamlit run dashboard/app.py    # mở http://localhost:8501
python dashboard/export_figures.py   # (tuỳ chọn) xuất biểu đồ tĩnh -> dashboard/figures/
```

PNG cần thêm `pip install kaleido` và máy có Chrome; thiếu thì script chỉ xuất HTML.

## Cấu trúc

```
dashboard/
├── app.py                    # điểm vào, khai báo menu các trang (st.navigation)
├── requirements.txt          # streamlit, plotly (bổ sung cho requirements.txt gốc)
├── export_figures.py         # xuất bộ biểu đồ tĩnh cho báo cáo
├── dash_utils/
│   ├── data_loader.py        # đọc clean/, clean/modeling_outputs/, link_analysis/results/ (có cache)
│   ├── charts.py             # mọi hàm vẽ Plotly (màu thống nhất H/D/A)
│   └── predictor.py          # dựng đặc trưng cho cặp đấu + gọi final_models.joblib của TV7
└── pages/
    ├── 0_Tong_quan.py        # chỉ số tổng quan + test_metrics của TV7
    ├── 1_Phong_do.py         # phong độ 5 trận, Elo, điểm tích lũy theo thời gian
    ├── 2_San_nha_San_khach.py# tỷ lệ H/D/A toàn giải, thắng sân nhà/sân khách từng đội
    ├── 3_Doi_dau.py          # lịch sử đối đầu 2 đội
    ├── 4_Mang_luoi.py        # đồ thị đối đầu + PageRank (TV5)
    ├── 5_Du_doan.py          # chọn 2 đội -> xác suất H/D/A, tỷ số dự đoán, ma trận tỷ số
    └── 6_Du_doan_vs_Thuc_te.py # so sánh dự đoán với kết quả thật (predictions_test.csv)
```

## Đầu vào (theo `docs/HANDOVER_TV6_TV8.md`)

| File | Dùng cho trang |
|---|---|
| `clean/matches.csv` | Phong độ, Sân nhà/khách, Đối đầu |
| `clean/master_features.csv` (hoặc `features.csv`) | Elo, dựng đặc trưng cho Dự đoán |
| `link_analysis/results/node_metrics_alltime.csv`, `edges_alltime.csv`, `node_metrics_by_season.csv`, `notable_pairs.csv` | Mạng lưới, Đối đầu |
| `clean/modeling_outputs/final_models.joblib` | Dự đoán |
| `clean/modeling_outputs/predictions_test.csv`, `test_metrics.csv` | Dự đoán vs Thực tế, Tổng quan |

## Dự đoán cho cặp đấu tự chọn

1. Nếu `features.csv` có trận **sắp đá** (`status = upcoming`) đúng cặp đó → dùng dòng đặc trưng chính thức.
2. Nếu không → ghép trạng thái gần nhất của từng đội (Elo, phong độ 5 trận, phong độ sân nhà/sân khách,
   thứ hạng), tính lại `elo_diff`, `diff_*`, `position_diff`, `h2h_*`. Đây là giá trị **trước** trận gần nhất
   của mỗi đội nên là xấp xỉ.

`predictor.py` hỗ trợ mọi loại mô hình cuối của TV7 (LR, HistGB, Dixon-Coles, Blend). Kiểm tra: dự đoán lại
một trận trong `predictions_test.csv` từ dòng `features.csv` của nó cho ra đúng `p_home/p_draw/p_away` đã lưu.
