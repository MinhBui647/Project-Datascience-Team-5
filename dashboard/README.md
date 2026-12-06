# EPL Forecast Lab — Dashboard (TV6 · KHDL Nhóm 5)

Giao diện trực quan hóa dữ liệu, dự đoán kết quả – tỷ số Ngoại Hạng Anh (`2000/01 – 2026/27`), kiểm định giả thuyết bóng đá (`H1–H8 & H10`), cổng kiểm định Readiness Gate, hệ thống 6 mô-đun ML và phân tích mạng lưới đối đầu 46 CLB.

## Kiến trúc

- **Backend (`dashboard/backend/`):** FastAPI (`:8005`) đọc trực tiếp dữ liệu sạch trong `clean/` (`matches.csv`, `master_features.csv`, `qa_report.json`), kết quả mạng lưới `link_analysis/results/`, trạng thái cổng `Readiness/reports/`, đầu ra 6 mô-đun `Training_ML_Hethong/outputs/` và nạp mô hình `clean/modeling_outputs/final_models.joblib` (Poisson + Dixon–Coles + Logistic Regression).
- **Frontend (`dashboard/frontend/`):** Next.js 16 + React 19 + Tailwind CSS v4 + Apache ECharts (`:3005`) tổ chức theo cấu trúc **4 Tab chính** (kèm trang chuyên sâu `/phan-tich-truoc-tran`), tích hợp **Dual Persona (`Phổ thông` | `Chuyên sâu`)**, **Story Mode (`Kể chuyện`)** và **Dark/Light Theme**.

### 1. Hệ thống 4 Tab chính & Trang chuyên sâu

1. **Tab 1 — `Dự đoán trận đấu` (`predict`):**
   - Chọn 2 đội bất kỳ hoặc trận cầu tâm điểm; mô phỏng **What-If** (`elo_delta_*`, `xg_delta_*`, `goals_delta_*` tác động trực tiếp vào $\lambda_{\text{home}}, \lambda_{\text{away}}$), nhận định AI tiếng Việt + lý do chính, Top tỷ số khả dĩ, heatmap ma trận tỷ số Dixon–Coles `7×7`, thị trường phụ (Over 2.5, BTTS, Clean Sheet), bảng đối chiếu H2H, thẻ gợi ý đội hình/chiến thuật từ 6-module system và so sánh thực tế trước/sau trận.
   - Hỗ trợ 2 chế độ suy luận qua `prediction_mode`: **`season_latest`** (phong độ mới nhất của mùa) và **`pre_match_replay`** (khi truyền `match_id` để tái hiện đúng đặc trưng trước giờ bóng lăn tại `snapshot_date`).
   - Kết nối dữ liệu phân tích trước trận chuyên sâu tại route **`/phan-tich-truoc-tran`** (phong độ, cơ hội, thể lực/nghỉ ngơi, vắng mặt, kỷ luật, hiệp 1/2, H2H).
2. **Tab 2 — `Đua vô địch & Hồ sơ CLB` (`overview`):**
   - Đường đua mùa giải tương tác theo vòng đấu, bảng xếp hạng tích hợp Elo / xG5 / Form 5, mô phỏng mùa giải (`SeasonOutcomePanel`, xác suất vô địch / Top 4 / xuống hạng), sức mạnh thực (`TrueStrengthPanel`), độ khó lịch thi đấu (`ScheduleDifficultyPanel`), phong cách thi đấu (`StyleProfilePanel`), xu hướng EDA 27 mùa và hồ sơ chi tiết từng CLB.
3. **Tab 3 — `Độ tin cậy mô hình` (`trust`):**
   - Đối chiếu các mô hình thuần bóng đá `M0–M7`, phân rã hiệu năng theo mùa Test, Reliability Diagram (ECE), Ma trận nhầm lẫn, **Độ chính xác trượt 38 trận**, **Đánh giá mô hình tỷ số & số bàn thắng** (`ScoreGoalsEvaluationPanel`), Forest Plot kiểm định `H1–H8 & H10`, trạng thái công bố thực tế (`TrackRecordGateCard`) và bảng khám phá toàn bộ tập Test (`predictions_test.csv`).
4. **Tab 4 — `Mạng lưới & Chất lượng dữ liệu` (`explore`):**
   - **Sub-tab `Mạng lưới đối đầu` (`network`):** Đồ thị đối đầu tương tác 46 CLB (Louvain & PageRank), so sánh hạng PageRank vs BXH theo mùa, đối chiếu độ trùng giữa đặc trưng đồ thị `gr_*` và `elo_diff`.
   - **Sub-tab `Chất lượng dữ liệu, EDA & Readiness Gate` (`quality`):** Cổng kiểm định Readiness (`ReadinessGateBanner`, `ModuleStatusGrid`, `IssuesBoardTable`, `ReadinessEvidenceCharts`), kết quả 124 kiểm định QA và bộ phân tích khám phá EDA 27 mùa giải (`EdaHighlights`, `EdaFeatureGroups`, `EdaRelationships`, `TacticalMapPanel`).

### 2. Dual Persona & Story Mode
- **Dual Persona (`Phổ thông` | `Chuyên sâu`):** Nút chuyển trên Header giúp ẩn/hiện thuật ngữ và chẩn đoán kỹ thuật (`λ`, `ρ`, `Log Loss`, `RPS`, `Brier`, `ECE`, `PageRank`, `CI 95%`, chẩn đoán sâu trên Tab Độ tin cậy) và giải thích trực quan qua `TermHelp`.
- **Story Mode (`Kể chuyện`):** Thanh `StoryStepper` 4 bước điều hướng trực tiếp giữa các tab, mùa giải, cặp đấu và tham số What-If theo các kịch bản phân tích mẫu.

---

## Chạy nhanh (1 lệnh / 1 cú nhấp chuột)

- **Windows:** Nhấp đúp `dashboard/START_DASHBOARD.bat` hoặc chạy từ thư mục gốc repo:
  ```bash
  python dashboard/start_dashboard.py
  ```
- Truy cập: `http://localhost:3005` (Trang phân tích trước trận: `http://localhost:3005/phan-tich-truoc-tran`, Swagger API Docs: `http://127.0.0.1:8005/docs`).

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

---

## API Endpoints (`/api/v1/*`)

### Nhóm Lõi, Dự đoán, Mùa giải, Đánh giá & Mạng lưới (`routes.py`)
- `GET /api/v1/healthz` — Kiểm tra trạng thái backend.
- `GET /api/v1/meta` — Danh sách 27 mùa, 46 CLB, chỉ số QA tổng quan và `latest_match_date`.
- `GET /api/v1/data/version` & `POST /api/v1/data/refresh` — Theo dõi phiên bản dữ liệu và kích hoạt đồng bộ Live Sync (`?live=true`).
- `POST /api/v1/predict` & `GET /api/v1/predict` — Dự đoán trận đấu (hỗ trợ `match_id` cho `pre_match_replay` và 6 biến What-If `elo_delta_*`, `xg_delta_*`, `goals_delta_*`).
- `GET /api/v1/league/overview?season=2026/27` — Bảng xếp hạng & đường đua từng vòng.
- `GET /api/v1/league/eda` — Thống kê EDA 27 mùa giải (`2000/01 – 2026/27`).
- `GET /api/v1/club/detail?team=Arsenal&season=2026/27` — Nhật ký trận đấu, lịch sử Elo, sân nhà/khách và điểm tích lũy theo mùa.
- `GET /api/v1/clubs/compare?teams=Arsenal,Liverpool,Manchester%20City` — So sánh phong độ trượt 5 trận và Elo theo thời gian (tối đa 4 CLB).
- `GET /api/v1/evaluation/summary` & `GET /api/v1/evaluation/deep` — Tổng hợp metrics `M0–M7`, Confusion Matrix, ECE, `season_breakdown`, `rolling_accuracy`, kiểm định `H1–H8 & H10`, đánh giá tỷ số/số bàn thắng và chẩn đoán sâu.
- `GET /api/v1/evaluation/predictions` — Khám phá & lọc tập kiểm định Test.
- `GET /api/v1/tactical/matchup` & `GET /api/v1/tactical/league-map` — Hồ sơ chiến thuật 7 chiều cho cặp đấu và toàn giải.
- `GET /api/v1/network/graph` & `GET /api/v1/network/elo-overlap` — Đồ thị đối đầu 46 CLB, Louvain, PageRank và đối chiếu trùng lặp với Elo.
- `GET /api/v1/qa/report` — Chi tiết 124 kiểm định chất lượng dữ liệu.

### Nhóm Hệ thống 6 Mô-đun (`system_routes.py`)
- `GET /api/v1/system/predictions` — Dự đoán trận và cặp đấu từ `Training_ML_Hethong/outputs/`.
- `GET /api/v1/system/match-prep` — Gợi ý đội hình xuất phát & sơ đồ chiến thuật cho cặp đấu.
- `GET /api/v1/system/season-simulation` — Xác suất thứ hạng & điểm cuối mùa từ mô phỏng Monte Carlo.
- `GET /api/v1/system/club-intel` — Sức mạnh thực, độ khó lịch thi đấu và phong cách thi đấu của các CLB.
- `GET /api/v1/system/track-record` — Lịch sử theo dõi độ chính xác ngoài thực tế.

### Nhóm Readiness Gate, EDA Chuyên sâu & Phân tích Trước trận (`readiness_routes.py`, `eda_routes.py`, `tv6_routes.py`)
- `GET /api/v1/readiness/summary`, `/readiness/issues`, `/readiness/evidence` — Trạng thái cổng Readiness, danh sách sự cố theo thành viên và bằng chứng kiểm định.
- `GET /api/v1/eda/explorer`, `/eda/diagnostics`, `/eda/features` — Khám phá dữ liệu EDA theo mùa/đội/sân và danh mục đặc trưng.
- `GET /api/v1/tv6/fixtures` & `GET /api/v1/tv6/prematch` — Dữ liệu phục vụ phòng phân tích trước trận (`/phan-tich-truoc-tran` và các accordion trên Tab Dự đoán).

---

## Xuất bộ biểu đồ tĩnh cho báo cáo (`export_figures.py`)

```bash
pip install "plotly>=5.20"
python dashboard/export_figures.py
```

Kết quả được lưu vào `dashboard/figures/*.html` (và `*.png` nếu có `kaleido` + Chrome). Xem tài liệu chuẩn thiết kế UI và quy chuẩn vẽ biểu đồ ECharts tại [`docs/UI_AND_VISUALIZATION_GUIDE.md`](../docs/UI_AND_VISUALIZATION_GUIDE.md).
