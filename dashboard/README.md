# EPL Forecast Lab — Dashboard V2 (TV6 · KHDL Nhóm 5)

Giao diện trực quan hóa dữ liệu, dự đoán kết quả – tỷ số Ngoại Hạng Anh (2000/01 – 2026/27), kiểm định 9 giả thuyết đặc trưng thuần bóng đá (`H1–H8 & H10`) và phân tích mạng lưới đối đầu 46 CLB.

## Kiến trúc V2

- **Backend (`dashboard/backend/`):** FastAPI (`:8005`) đọc trực tiếp dữ liệu sạch trong `clean/` (`matches.csv`, `master_features.csv`, `qa_report.json`), kết quả mạng lưới `link_analysis/results/` và nạp mô hình `clean/modeling_outputs/final_models.joblib` (Poisson + Dixon–Coles + M3 Logistic Regression).
- **Frontend (`dashboard/frontend/`):** Next.js 16 + React 19 + Tailwind CSS v4 + Apache ECharts (`:3005`) tổ chức theo cấu trúc **3 Tab chính + 2 Sub-tab**, tích hợp **Dual Persona (`Phổ thông` | `Chuyên sâu`)** và **Story Mode (`Kể chuyện`)**:

### 1. Hệ thống 3 Tab chính & 2 Sub-tab
1. **Tab 1 — `Phân tích & Dự đoán`:**
   - Chọn 2 đội bất kỳ (hoặc chọn nhanh từ *Trận cầu tâm điểm*), mô phỏng What-If (Elo, xG5 và `goals_delta_home`/`goals_delta_away` tác động trực tiếp vào $\lambda_{\text{home}}, \lambda_{\text{away}}$), nhận định AI tiếng Việt + lý do chính + gợi ý Fan/Fantasy, Top 6 tỷ số khả dĩ, heatmap ma trận tỷ số Dixon–Coles 7×7, thị trường phụ (Over 2.5, BTTS, Clean Sheet) và lịch sử H2H + biểu đồ diễn biến hiệu số đối đầu không rò rỉ tương lai.
   - Hỗ trợ hai chế độ suy luận qua `prediction_mode`: **`season_latest`** (dự báo dựa trên trạng thái mới nhất của mùa đang chọn) và **`pre_match_replay`** (khi truyền `match_id` từ nút `Mổ xẻ →` hoặc Story Mode để nạp đúng đặc trưng trước giờ bóng lăn tại `snapshot_date`).
2. **Tab 2 — `Toàn cảnh mùa giải & CLB`:**
   - Đường đua mùa giải tương tác theo từng vòng đấu, Bảng xếp hạng tích hợp Elo / xG5 / Form 5 (nhảy 1-click sang Tab 1), biểu đồ xu hướng EDA 27 mùa (2000/01 – 2026/27, điểm gãy COVID `-2.4%`), hồ sơ CLB 3 góc nhìn (**Elo 27 mùa**, **Sân nhà / Khách** theo mùa + bảng tổng hợp, **So sánh các mùa** theo vòng) và panel **So sánh phong độ & Elo nhiều CLB** (tối đa 4 đội).
3. **Tab 3 — `Độ tin cậy AI & Góc KHDL`** (gồm **2 Sub-tab**):
   - **3.1 `Hiệu năng & Địa chấn`:** So sánh các mô hình thuần bóng đá `M0–M7`, phân rã hiệu năng theo mùa Test (`season_breakdown`), biểu đồ Reliability Diagram (ECE), Ma trận nhầm lẫn, **Độ chính xác trượt 38 trận**, **Bàn thắng TB dự đoán vs thực tế**, và bộ lọc 840 trận Test (`predictions_test.csv`) phân tách rõ tỷ số nhất quán M3 (`pred_score_consistent`, `consistent_exact_score_rate`) với tỷ số xác suất cao nhất toàn ma trận M4 (`likeliest_score`, `exact_score_rate`).
   - **3.2 `Giả thuyết & Mạng lưới`:** Forest Plot 95% CI cho 9 giả thuyết đặc trưng bóng đá (`H1–H8 & H10`), đồ thị đối đầu tương tác 46 CLB (Louvain & PageRank), so sánh hạng PageRank vs BXH theo mùa và liên kết nhảy chéo về Tab 2.

### 2. Dual Persona & Story Mode
- **Dual Persona (`Phổ thông` | `Chuyên sâu`):** Nút gạt trên Header giúp chuyển đổi giữa ngôn ngữ bóng đá phổ thông (ẩn ký hiệu học thuật nặng, giải thích trực quan qua `TermHelp (?)`) và chế độ chuyên sâu KHDL (hiển thị đầy đủ `λ`, `ρ`, `Log Loss`, `RPS`, `Brier`, `ECE`, `PageRank`, `CI 95%`).
- **Story Mode (`Kể chuyện`):** Thanh `StoryStepper` 4 bước tự động điều hướng tab, sub-tab, mùa giải, cặp đấu và tham số What-If theo 3 kịch bản: *(1) Đại chiến ngôi đầu*, *(2) Địa chấn Big Upset*, và *(3) Mùa COVID 2020/21*.

## Chạy nhanh (1 lệnh / 1 cú nhấp chuột)

- **Windows:** Nhấp đúp `dashboard/START_DASHBOARD.bat` hoặc chạy từ thư mục gốc repo:
  ```bash
  python dashboard/start_dashboard.py
  ```
- Truy cập: `http://localhost:3005` (API Docs: `http://127.0.0.1:8005/docs`).

## Chạy thủ công (2 Terminal từ thư mục gốc repo)

Terminal 1 (Backend FastAPI `:8005`):
```bash
pip install -r dashboard/backend/requirements.txt
python -m uvicorn dashboard.backend.app.main:app --host 127.0.0.1 --port 8005
```

Terminal 2 (Frontend Next.js `:3005`):
```bash
cd dashboard/frontend
npm install
npm run build
npm run start -- -p 3005
```

## API Endpoints (`/api/v1/*`) & Hợp đồng Dữ liệu V2

- `GET /api/v1/healthz` — Kiểm tra trạng thái backend.
- `GET /api/v1/meta` — Danh sách 27 mùa, 46 CLB, chỉ số QA tổng quan và `latest_match_date` (ngày trận đấu mới nhất trong dữ liệu sạch).
- `POST /api/v1/predict` & `GET /api/v1/predict` — Dự đoán trận đấu:
  - **Input mở rộng V2:** Hỗ trợ `match_id` (kích hoạt chế độ replay trước trận từ `master_features.csv`) và 6 biến giả lập What-If: `elo_delta_home`, `elo_delta_away`, `xg_delta_home`, `xg_delta_away`, `goals_delta_home` (`[-2.0, +2.0]`), `goals_delta_away` (`[-2.0, +2.0]`).
  - **Output bổ sung V2:** Trả về `prediction_mode` (`"pre_match_replay"` hoặc `"season_latest"`) và `snapshot_date` (mốc ngày của đặc trưng dùng để suy luận).
- `GET /api/v1/league/overview?season=2026/27` — Bảng xếp hạng & đường đua từng vòng.
- `GET /api/v1/league/eda` — Thống kê 27 mùa giải (2000/01 – 2026/27).
- `GET /api/v1/club/detail?team=Arsenal&season=2026/27` — Nhật ký trận đấu, lịch sử Elo, tỷ lệ thắng Sân nhà/Khách và đường điểm tích lũy nhiều mùa của CLB.
- `GET /api/v1/clubs/compare?teams=Arsenal,Liverpool,Manchester%20City` — So sánh phong độ trượt 5 trận và Elo theo thời gian của tối đa 4 CLB.
- `GET /api/v1/evaluation/summary` — Tổng hợp metrics thuần bóng đá, Confusion Matrix, ECE, `season_breakdown`, `rolling_accuracy` (cửa sổ 38 trận), `goal_averages`, `H1–H8 & H10`, `exact_score_rate` (theo `likeliest_score` M4) và `consistent_exact_score_rate` (theo `pred_home_goals-pred_away_goals` nhất quán với `pred_result` của M3).
- `GET /api/v1/evaluation/predictions` — Khám phá & lọc 840 trận tập Test, mỗi dòng gồm cả `likeliest_score` (M4) và `pred_score_consistent` (tỷ số khớp `pred_result`).
- `GET /api/v1/network/graph?min_meetings=14` — Đồ thị 46 CLB (kèm thành tích đối đầu từng cặp), mô tả cụm Louvain, PageRank cuối mùa vs BXH và kết quả kiểm định H10.
- `GET /api/v1/network/elo-overlap?team=Arsenal` — Mức trùng giữa đặc trưng đồ thị `gr_*` (trước trận) và `elo_diff`: hệ số tương quan, mẫu phân tán và diễn biến Elo/PageRank trước trận của một CLB.
- `GET /api/v1/qa/report` — Chi tiết kiểm định chất lượng dữ liệu thuần bóng đá.

## Xuất bộ biểu đồ tĩnh cho báo cáo (`export_figures.py`)

```bash
pip install "plotly>=5.20"
python dashboard/export_figures.py
```

Kết quả được lưu vào `dashboard/figures/*.html` (và `*.png` nếu có `kaleido` + Chrome). Xem tài liệu chuẩn thiết kế UI, quy chuẩn vẽ biểu đồ ECharts và danh mục repo tham khảo tại [`docs/UI_AND_VISUALIZATION_GUIDE.md`](../docs/UI_AND_VISUALIZATION_GUIDE.md).
