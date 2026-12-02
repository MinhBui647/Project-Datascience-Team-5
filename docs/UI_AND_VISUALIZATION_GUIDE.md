# Hướng dẫn Chuẩn Thiết kế UI & Trực quan hóa Dữ liệu (EPL Forecast Lab)

> **Tài liệu chuẩn dành cho thành viên thiết kế UI và phát triển Data Visualization** trong thư mục `dashboard/`.  
> Mọi màn hình mới, component giao diện và biểu đồ tương tác đều phải tuân thủ các quy chuẩn kiến trúc, màu sắc, kiểu chữ và kiểm chứng kỹ thuật nêu trong tài liệu này.

---

## 1. Kiến trúc Tổng thể & Tech Stack (`dashboard/`)

### 1.1. Luồng dữ liệu từ Pipeline tới Giao diện

```mermaid
flowchart LR
    P["Pipeline KHDL (run_pipeline.py)\nclean/ · link_analysis/results/ · final_models.joblib"]
    API["FastAPI Backend (:8005)\nDataStore + Services + Pydantic v2"]
    PROXY["Next.js Same-Origin Proxy\n/api/[...path] → 127.0.0.1:8005"]
    UI["Next.js 16 + React 19 + Apache ECharts (:3005)\n3 Tab chính · Dual Persona · Story Mode"]
    EXP["dashboard/export_figures.py\nPlotly + Kaleido → dashboard/figures/"]

    P --> API
    API --> PROXY
    PROXY --> UI
    P --> EXP
```

### 1.2. Tech Stack & Phiên bản Chuẩn

| Tầng | Công nghệ / Thư viện | Phiên bản (`package.json` / `requirements.txt`) | Vai trò |
| :--- | :--- | :--- | :--- |
| **Backend API** | FastAPI | `>=0.115.0` | Khung REST API hiệu năng cao, tự sinh OpenAPI `/docs` |
| | Uvicorn | `>=0.30.0` | ASGI server phục vụ Backend trên `127.0.0.1:8005` |
| | Pydantic v2 | `>=2.7.0` | Định nghĩa schema JSON và kiểm tra kiểu dữ liệu đầu vào/ra |
| | Pandas / NumPy / SciPy | `>=2.0.0` / `>=1.24.0` / `>=1.10.0` | Xử lý dữ liệu trận đấu, đặc trưng, rolling windows |
| | scikit-learn / joblib / NetworkX | `>=1.3.0` / `>=1.3.0` / `>=3.0` | Nạp `final_models.joblib`, suy luận Poisson/Dixon–Coles/LR và đồ thị CLB |
| **Frontend Web** | Next.js | `^16.0.0` | App Router, API proxy (`/api/[...path]`), build production |
| | React / React DOM | `^19.0.0` | Component tương tác cho các tab phân tích & dự đoán |
| | TypeScript | `^5.8.0` | Type-safe đồng bộ 1-1 với schema Backend |
| | Tailwind CSS | `^4.1.0` | Utility styling ánh xạ qua CSS tokens (`tokens.css`) |
| | Apache ECharts | `^5.6.0` | Engine duy nhất cho mọi biểu đồ tương tác trên web |
| | TanStack Query | `^5.90.0` | Fetch, cache, `keepPreviousData` và `prefetchQuery` giữa các tab |
| | Zustand | `^5.0.8` | State toàn cục (tab, mùa, cặp đấu, chế độ ngôn ngữ, theme, Story Mode) |
| | Lucide React | `^0.544.0` | Bộ icon vector thống nhất (hạn chế dùng emoji trang trí) |
| **Xuất biểu đồ báo cáo** | Plotly (+ Kaleido tùy chọn) | `>=5.20` | Xuất 11 biểu đồ tĩnh `.html` / `.png` qua `dashboard/export_figures.py` |

### 1.3. Cấu trúc File Cốt lõi của `dashboard/`

| Đường dẫn | Trách nhiệm |
| :--- | :--- |
| `dashboard/backend/app/core/store.py` | Singleton `DataStore` nạp dữ liệu sạch, Link Analysis và `final_models.joblib` |
| `dashboard/backend/app/schemas/models.py` | Hợp đồng dữ liệu Pydantic v2 cho toàn bộ API |
| `dashboard/backend/app/services/*.py` | Logic tính toán (`predictor_service`, `league_service`, `evaluation_service`, `network_service`) |
| `dashboard/backend/app/api/routes.py` | Khai báo endpoints `/api/v1/*` |
| `dashboard/frontend/src/app/api/[...path]/route.ts` | Proxy nội bộ Next.js → FastAPI (kiểm soát qua `ALLOWED_API_PATHS`) |
| `dashboard/frontend/src/types/forecast.ts` | TypeScript interfaces khớp 1-1 với `schemas/models.py` |
| `dashboard/frontend/src/lib/api.ts` | Typed fetch wrapper `forecastApi` |
| `dashboard/frontend/src/stores/useDashboardStore.ts` | Zustand store đồng bộ với query URL trên `src/app/page.tsx` |
| `dashboard/frontend/src/styles/tokens.css` | Design tokens cho cả chế độ Dark & Light |
| `dashboard/frontend/src/styles/workspace.css` | Layout shell, header, `.dash-card`, `.ruled-strip`, control styles |
| `dashboard/frontend/src/components/charts/chartTheme.ts` | Bảng màu `SERIES_PALETTE`, `getLabPalette()`, `getLabTooltipStyle()`, `getHeatmapLabelColor()` |
| `dashboard/frontend/src/components/charts/EChartBase.tsx` | Wrapper chuẩn cho ECharts (`ResizeObserver`, font resolution, event binding) |
| `dashboard/frontend/src/features/*` | Các module theo nghiệp vụ: `predictor/`, `overview/`, `evaluation/`, `network/`, `pipeline/`, `lab/` |
| `dashboard/export_figures.py` | Script xuất 11 biểu đồ tĩnh cho báo cáo/slide vào `dashboard/figures/` |

---

## 2. Hệ sinh thái Component & Design System

### 2.1. Phân chia Trách nhiệm giữa các Hệ mẫu UI

Hệ thống sử dụng kiến trúc **source-owned components** đặt trong `dashboard/frontend/src/components/ui/`, dùng chung 100% CSS variables từ `tokens.css`:

| Hệ mẫu / Thư viện | Vai trò trong Kiến trúc | Thành phần áp dụng | Quy tắc giới hạn |
| :--- | :--- | :--- | :--- |
| **shadcn/ui** *(Radix UI + Tailwind CSS v4)* | Nền tảng UI primitives & accessibility | `Badge`, `ErrorBanner`, `EmptyState`, `LoadingSkeleton`, `SegmentedControl`, `TermHelp` popover, điều khiển form | Không dùng `shadcn/ui Chart` (vì bọc Recharts) |
| **Tremor Raw / Tremor Blocks** *(patterns)* | Khối telemetry & mật độ dashboard phân tích | `RuledKpiStrip`, bảng xếp hạng / bảng test có `tabular-nums`, dải chỉ báo trạng thái | **Không cài `@tremor/react`** hay Recharts; viết thuần Tailwind theo token dự án |
| **Magic UI** *(patterns)* | Phản hồi số liệu & bố cục bất đối xứng | `AnimatedNumber` (cuộn số mượt `tabular-nums`), bố cục lưới theo tỷ trọng thông tin | Không dùng hiệu ứng nền động, meteor, particles hay confetti |
| **Aceternity UI** *(tiết chế)* | Chuyển trạng thái tab & nhấn viền tinh tế | Chuyển tab/sub-tab mượt, nhấn viền `1px` khi active | **Cấm** glowing neon borders, gradient nền chuyển động, glassmorphism nặng |
| **Apache ECharts** | **Engine duy nhất** cho toàn bộ biểu đồ web | Heatmap tỷ số, đường đua mùa giải, biểu đồ EDA, H2H, Network 46 CLB, Reliability, Forest Plot, Rolling Accuracy | Không cài thêm `recharts`, `chart.js`, `apexcharts`, `nivo` hay `visx` |

### 2.2. Hệ thống Màu sắc (`dashboard/frontend/src/styles/tokens.css`)

Mọi component phải dùng CSS tokens/Tailwind utilities ánh xạ từ `tokens.css` — **không hardcode mã màu hex rải rác trong JSX/TSX**. Hệ thống hỗ trợ đầy đủ **Obsidian Dark (mặc định)** và **Crisp Light** đạt chuẩn tương phản WCAG 2.1 AA:

| Nhóm Token | Dark Mode (`[data-theme="dark"]`) | Light Mode (`[data-theme="light"]`) | Mục đích sử dụng |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` / `--bg-surface` | `#0b1118` / `#121923` | `#f5f7fb` / `#ffffff` | Nền trang và bề mặt card / biểu đồ |
| `--bg-subtle` / `--bg-elevated` | `#192230` / `#1e2938` | `#eff3f8` / `#ffffff` | Vùng phụ, hover row, tooltip container |
| `--border-hairline` / `--border-strong` | `rgba(240,246,252,0.09)` / `0.18` | `#e2e8f0` / `#cbd5e1` | Đường kẻ phân tách `1px` và viền control |
| `--text-primary` / `--text-secondary` / `--text-muted` | `#f0f6fc` / `#b6c2cf` / `#8492a6` | `#0f172a` / `#334155` / `#64748b` | Phân cấp tiêu đề, nội dung, nhãn trục |
| `--brand-emerald` / `--brand-violet` | `#10b981` / `#8b5cf6` | `#059669` / `#7c3aed` | Hai màu nhận diện chủ đạo |
| `--sig-positive` / `--sig-negative` | `#10b981` / `#f43f5e` | `#059669` / `#e11d48` | Tín hiệu tích cực (thắng / vượt ngưỡng) vs tiêu cực |
| `--sig-warning` / `--sig-info` | `#f59e0b` / `#8b5cf6` | `#d97706` / `#7c3aed` | Hòa / cảnh báo / thông tin đội khách & sự kiện |

### 2.3. Typography & Ngôn ngữ Phân tầng

- **Font chữ:** `Inter` cho giao diện/nội dung (`--font-sans`), `JetBrains Mono` cho số liệu kỹ thuật và trục tọa độ (`--font-mono`). Luôn bật `tabular-nums` ở bảng số liệu, xác suất và KPI để các cột số thẳng hàng khi thay đổi giá trị.
- **Bảo toàn ký hiệu toán học:** Các tiêu đề bảng có ký hiệu khoa học (`λ`, `ρ`, `xG`, `p0`) phải giữ `normal-case` — không áp `uppercase` làm biến dạng `λ` thành `Λ`.
- **Đối tượng kép (`audienceMode`: `"general"` | `"expert"`):**
  - Chế độ **`Phổ thông`** (mặc định): ưu tiên tiếng Việt bóng đá tự nhiên (*Số bàn dự kiến*, *Chỉ số sức mạnh*, *Độ lệch kèo*), ẩn ký hiệu học thuật nặng và giải thích ngắn gọn qua nút `TermHelp (?)`.
  - Chế độ **`Chuyên sâu`**: mở khóa đầy đủ `λ`, `ρ`, `Log Loss`, `RPS`, `Brier`, `ECE`, `CI 95%`, `PageRank`.
- **Chống lặp khối & Responsive:**
  - Dùng `RuledKpiStrip` ở đầu mỗi trang thay cho 4 thẻ rời rạc lặp lại; tránh lồng card có viền bên trong card có viền; hạn chế tạo hộp cuộn nhỏ lồng nhau (`nested scroll`).
  - Hỗ trợ mượt trên 3 mốc màn hình: Desktop (`1440×900`), Tablet (`768×1024`) và Mobile (`390×844`); tôn trọng `prefers-reduced-motion`.

---

## 3. Quy chuẩn Vẽ Biểu đồ (`ECharts`)

Mọi biểu đồ tương tác trên Frontend phải tuân thủ các nguyên tắc sau:

1. **Dùng chung wrapper & theme:**
   - Luôn khởi tạo qua `<EChartBase option={...} height={...} ariaLabel="..." />` (tự xử lý `ResizeObserver`, font CSS variables và lifecycle `dispose`).
   - Lấy màu qua `getLabPalette(theme)`, chuỗi đa đội qua `SERIES_PALETTE`, tooltip qua `getLabTooltipStyle(theme)` và thoát HTML bằng `escapeHtml()` trong custom tooltip formatter.
2. **Tối ưu Data-Ink Ratio:**
   - Đường lưới dùng `palette.hairline`, tránh khung viền thừa.
   - Khi series đổi màu từng cột theo giá trị (`itemStyle` trong từng điểm `data`), **bắt buộc** khai báo `itemStyle.color` ở cấp series để ô màu trong `legend` hiển thị đúng.
3. **Không cắt cụt hoặc chồng chéo nhãn (Zero Label Overlap):**
   - Chừa đủ `grid.top`, `grid.left`, `grid.bottom` cho nhãn trục xoay nghiêng và `markLine` / `markPoint` (ví dụ mốc COVID `2020/21` hay trục nghịch đảo `yAxis.inverse: true` của scatter PageRank).
   - Đặt `confine: true` trong tooltip để không bị tràn khỏi khung canvas.
4. **Chuẩn hóa đúng chiều chỉ số & tương phản:**
   - Với thanh so sánh đối đầu hai đội (`MatchupFeatureRadar`), nếu `higher_is_better === false` (như *Thứ hạng mùa giải*, *Bàn thua TB*), **bắt buộc đảo chiều tỷ lệ thanh** để đội có chỉ số tốt hơn luôn có thanh dài hơn.
   - Heatmap phải dùng `getHeatmapLabelColor(ratio, theme)` để chữ trên ô đậm ở Light mode luôn đạt độ tương phản cao.
5. **Trung thực dữ liệu & chống rò rỉ tương lai:**
   - Khi hiển thị đối đầu lịch sử (`H2H`) hoặc dự đoán lại trận đấu quá khứ (`pre_match_replay`), mọi dữ liệu và biểu đồ diễn biến phải cắt tại `snapshot_date`.
   - Giao diện người dùng chỉ hiển thị các chỉ số và mô hình **thuần bóng đá** (không đưa tỷ lệ cược nhà cái vào các màn hình đánh giá chính).

---

## 4. Quy trình Thêm Biểu đồ / Màn hình UI mới (Checklist 6 bước)

Khi thành viên mở rộng Dashboard với một biểu đồ hoặc endpoint mới, thực hiện lần lượt:

1. **Backend Schema & Service (`dashboard/backend/app/`):**
   - Khai báo Pydantic response model trong `schemas/models.py` (ưu tiên thêm trường có giá trị mặc định để giữ tương thích ngược).
   - Viết logic xử lý trong `services/*.py` (dùng `clean_float()` / `clean_int()` loại `NaN`/`Inf` trước khi trả JSON) và đăng ký route tại `api/routes.py`.
2. **Next.js Proxy Allowlist (`dashboard/frontend/src/app/api/[...path]/route.ts`):**
   - Thêm đường dẫn endpoint mới (ví dụ `"v1/clubs/compare"`) vào `ALLOWED_API_PATHS`. *Nếu thiếu bước này, proxy sẽ trả `404` khi frontend gọi API.*
3. **TypeScript Types & API Client:**
   - Đồng bộ interface vào `dashboard/frontend/src/types/forecast.ts` và thêm hàm gọi trong `dashboard/frontend/src/lib/api.ts`.
4. **Component UI & Biểu đồ (`dashboard/frontend/src/features/<domain>/`):**
   - Fetch dữ liệu bằng TanStack Query (`useQuery`, dùng `placeholderData: keepPreviousData` để tránh nháy khung).
   - Vẽ biểu đồ bằng `EChartBase` + `useMemo`, hỗ trợ cả `theme` (`dark` / `light`) và `audienceMode` (`general` / `expert`).
5. **Kiểm chứng kỹ thuật trước khi tạo Pull Request:**
   - Kiểm tra Backend bằng `fastapi.testclient.TestClient` (xác nhận `200 OK`, schema đúng, không lỗi `NaN` và không rò rỉ tương lai).
   - Chạy kiểm tra Frontend trong `dashboard/frontend/`:
     ```bash
     npm run typecheck
     npm run lint
     npm run build
     ```
   - Kiểm tra trực quan trên trình duyệt ở cả Dark/Light mode và các kích thước Desktop (`1440px`), Tablet (`768px`), Mobile (`390px`).
6. **Xuất biểu đồ báo cáo (nếu cần cho slide/báo cáo Word):**
   - Bổ sung hàm vẽ tương ứng vào `dashboard/export_figures.py` và chạy `python dashboard/export_figures.py` để kiểm tra xuất file vào `dashboard/figures/`.

---

## 5. Thư viện Cảm hứng Thiết kế UI / Biểu đồ & Danh mục Repo Tham khảo Chung

Phần này tổng hợp các website, hệ sinh thái UI và repository mã nguồn mở dùng làm cảm hứng thẩm mỹ, thiết kế biểu đồ và chuẩn tham chiếu kỹ thuật cho dự án.

### 5.1. Sản phẩm Phân tích Bóng đá (Cảm hứng Biểu đồ & Storytelling Thể thao)

| Nền tảng | Liên kết | Điểm tham khảo chính cho UI & Biểu đồ |
| :--- | :--- | :--- |
| **Opta Analyst** | https://theanalyst.com/competition/premier-league | Ngôn ngữ kể chuyện báo chí thể thao, trình bày xác suất thắng/hòa/thua, Power Rankings và bối cảnh trận đấu |
| **FotMob** | https://www.fotmob.com | Cách tổ chức Match Center, huy hiệu CLB, chỉ số xG/xGOT, chuỗi phong độ và so sánh đối đầu H2H |
| **SofaScore** | https://www.sofascore.com | Trực quan hóa momentum trận đấu, tách thông số Sân nhà / Sân khách và lịch sử đối đầu |
| **Understat** | https://understat.com | Chuẩn trình bày thông số `xG`, `xGA`, `xPTS` và đường tiến triển cơ hội qua từng vòng |
| **FBref** | https://fbref.com | Bảng thống kê có cấu trúc chặt chẽ, phân tách chỉ số tấn công/phòng ngự rõ ràng |
| **Polymarket** | https://polymarket.com | Cảm hứng trực tiếp cho biểu đồ đường đua nhiều đường tương tác (`SeasonRaceChart`) kèm danh sách đội bên phải |
| **Hudl StatsBomb** | https://www.hudl.com/en_gb/products/statsbomb | Chuẩn mực biểu đồ định lượng bóng đá hiện đại, tách biệt rõ dữ liệu kỳ vọng và kết quả thực tế |
| **Flourish** | https://flourish.studio | Nhịp điệu kể chuyện tương tác, chuyển tiếp mượt giữa các khung biểu đồ (cảm hứng cho Story Mode) |

### 5.2. SaaS & Editorial Analytics Benchmarks (Cảm hứng Layout, Typography & Mật độ)

| Sản phẩm tham khảo | Liên kết | Điểm học hỏi về UI/UX |
| :--- | :--- | :--- |
| **Stripe Dashboard** | https://stripe.com | Viền mảnh `1px`, phân cấp số liệu tài chính sắc nét với `tabular-nums`, bố cục bảng và thẻ KPI gọn |
| **Linear** | https://linear.app | Giao diện tối Obsidian tinh gọn, độ tương phản chữ chuẩn xác, điều hướng nhanh không thừa chi tiết |
| **Vercel Analytics** | https://vercel.com/analytics | Cách trình bày time-series, dải số liệu `Ruled Strip` và chế độ Sáng/Tối đồng nhất |
| **Mercury** | https://mercury.com | Bảng biểu tài chính sạch sẽ, nhấn vào số liệu cốt lõi và danh sách sự kiện dễ quét mắt |
| **PostHog** | https://posthog.com | Tách lớp thông tin giữa người dùng phổ thông và chế độ phân tích kỹ thuật chuyên sâu |
| **Financial Times / NYT Upshot** | — | Triết lý *Editorial Broadsheet*: giảm nhiễu khung viền, để biểu đồ làm trung tâm trên sân khấu thoáng |

### 5.3. Hệ sinh thái UI Components, Màu sắc & Công cụ Thiết kế

| Tên công cụ / Hệ mẫu | Liên kết | Mục đích sử dụng |
| :--- | :--- | :--- |
| **shadcn/ui** | https://ui.shadcn.com · [Dashboard Examples](https://ui.shadcn.com/examples/dashboard) · [Themes](https://ui.shadcn.com/themes) | Tham khảo pattern component truy cập tốt (accessibility) trên nền Radix UI + Tailwind |
| **Radix UI** | https://www.radix-ui.com | Chuẩn hành vi tương tác cho Tabs, Popover, Dialog, Tooltip |
| **Tremor Raw** | https://raw.tremor.so | Tham khảo các khối phân tích telemetry (`Tracker`, `StatusIndicator`, `RuledMetricStrip`) |
| **Magic UI** | https://magicui.design | Cảm hứng micro-interaction tinh tế (`NumberTicker`, `BentoGrid`) |
| **Aceternity UI** | https://ui.aceternity.com | Tham khảo hiệu ứng chuyển tab và highlight thẻ có tiết chế |
| **Impeccable** | https://impeccable.style/docs/ · [GitHub](https://github.com/pbakaus/impeccable) | Bộ quy chuẩn kiểm toán chất lượng thị giác, typography và chống thiết kế rập khuôn |
| **Tailwind CSS** | https://tailwindcss.com/docs | Tài liệu chính thức Tailwind v4 (`@theme inline`, CSS variables) |
| **Coolors / Color Hunt** | https://coolors.co · https://colorhunt.co | Khám phá và cân chỉnh sắc độ bảng màu hài hòa |
| **WebAIM Contrast Checker** | https://webaim.org/resources/contrastchecker/ | Kiểm tra độ tương phản chữ trên nền Dark/Light đạt chuẩn WCAG 2.1 AA (`≥ 4.5:1`) |
| **Google Fonts** | https://fonts.google.com | Nguồn font `Inter`, `JetBrains Mono`, `IBM Plex Mono` hỗ trợ đầy đủ dấu tiếng Việt |

### 5.4. Gallery & Repository Thư viện Web / Trực quan hóa

| Thư viện / Repo | Liên kết | Ghi chú |
| :--- | :--- | :--- |
| **Apache ECharts** | https://echarts.apache.org/examples/en/index.html · [GitHub](https://github.com/apache/echarts) | Kho ví dụ chính thức về Heatmap, Graph, Scatter, Line, Custom Series, Tooltip |
| **Vega-Lite** | https://vega.github.io/vega-lite/examples/ | Tham khảo ngữ pháp đồ họa thống kê (Grammar of Graphics) cho dot plot, error bar, layered charts |
| **FastAPI** | https://github.com/fastapi/fastapi | Tài liệu & mã nguồn chuẩn Backend API |
| **Full Stack FastAPI Template** | https://github.com/fastapi/full-stack-fastapi-template | Mẫu cấu trúc tách Backend FastAPI + Frontend React/TypeScript |
| **Next.js** | https://github.com/vercel/next.js | App Router, Route Handlers Proxy và tối ưu build |
| **React** | https://github.com/facebook/react | Thư viện UI nền tảng |
| **TanStack Query** | https://github.com/TanStack/query | Quản lý server-state & prefetch dữ liệu |
| **Zustand** | https://github.com/pmndrs/zustand | Quản lý client-state gọn nhẹ |
| **Plotly.py** | https://github.com/plotly/plotly.py | Thư viện xuất biểu đồ tĩnh/HTML trong `dashboard/export_figures.py` |

### 5.5. Repository Khoa học Dữ liệu & Football Analytics Mã nguồn mở

| Kho lưu trữ | Liên kết | Nội dung tham khảo |
| :--- | :--- | :--- |
| **soccerdata** | https://github.com/probberechts/soccerdata | Quy trình thu thập và chuẩn hóa dữ liệu bóng đá từ FBref, Understat, Football-Data, ClubElo |
| **penaltyblog** | https://github.com/martineastwood/penaltyblog | Cài đặt chuẩn cho mô hình Poisson, Dixon–Coles, Elo và đánh giá RPS |
| **mplsoccer** | https://github.com/andrewRowlinson/mplsoccer | Chuẩn trực quan hóa dữ liệu bóng đá trong cộng đồng Python Sports Analytics |
| **statsbombpy** | https://github.com/statsbomb/statsbombpy | Cấu trúc dữ liệu xG và sự kiện trận đấu |
| **scikit-learn / pandas / NetworkX** | https://github.com/scikit-learn/scikit-learn · https://github.com/pandas-dev/pandas · https://github.com/networkx/networkx | Nền tảng mô hình xác suất, xử lý chuỗi thời gian và phân tích mạng lưới 46 CLB |

### 5.6. Tài liệu Học thuật & Nội bộ Liên quan

- **Học thuật nền tảng:**
  - Dixon, M. J., & Coles, S. G. (1997). *Modelling Association Football Scores and Inefficiencies in the Football Betting Market*. Journal of the Royal Statistical Society: Series C, 46(2), 265–280.
  - Constantinou, A. C., & Fenton, N. E. (2012). *Solving the problem of inadequate scoring rules for assessing probabilistic football forecast models*. Journal of Quantitative Analysis in Sports, 8(1).
- **Tài liệu nội bộ trong repo:**
  - Hướng dẫn chạy & API Dashboard: [`../dashboard/README.md`](../dashboard/README.md)
  - Kế hoạch kiểm toán & chuẩn UX/UI chi tiết: [`../dashboard/UI_UX_AUDIT_AND_REDESIGN_PLAN.md`](../dashboard/UI_UX_AUDIT_AND_REDESIGN_PLAN.md)
  - Báo cáo kiểm toán sản phẩm: [`PRODUCT_AUDIT_REPORT.md`](PRODUCT_AUDIT_REPORT.md)
  - Hướng dẫn bàn giao dữ liệu TV6 & TV8: [`HANDOVER_TV6_TV8.md`](HANDOVER_TV6_TV8.md)
  - Báo cáo tổng hợp cuối kỳ: [`FINAL_INTEGRATION_AND_REPORT.md`](FINAL_INTEGRATION_AND_REPORT.md)
