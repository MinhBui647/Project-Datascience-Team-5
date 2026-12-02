# UI/UX Audit & Redesign Plan — EPL Forecast Lab (`dashboard/`)

**Dự án:** Project Data Science Team 5 — Dự đoán kết quả & tỷ số Ngoại Hạng Anh (2000/01 – 2026/27)  
**Phạm vi kiểm toán:** `dashboard/frontend/` (Next.js 16 + React 19 + Tailwind CSS v4 + Apache ECharts) và luồng tương tác với `dashboard/backend/` (FastAPI `:8005`)  
**Môi trường kiểm toán trực tiếp:** `http://localhost:3005` — Desktop `1440×900` (Dark & Light), Tablet `768×1024`, Mobile `390×844`  
**Trạng thái tài liệu:** Bản kế hoạch V2 đã thống nhất (20/20 quyết định sản phẩm & UX) — sẵn sàng triển khai  

---

## 0. Quyết định Sản phẩm & UX Đã Chốt (20/20 Thống nhất)

Qua phiên làm việc đối chiếu mục tiêu thực tế với chủ dự án, toàn bộ định hướng nâng cấp V2 được chốt theo 7 trụ cột sau:

1. **Đối tượng kép & Ngôn ngữ phân tầng (`Phổ thông | Chuyên sâu KHDL`):**
   - Nút gạt ngay trên Header (lưu `localStorage`), mặc định **`Phổ thông`** (ngôn ngữ bóng đá đời thường: *Số bàn dự kiến*, *Chỉ số sức mạnh*, *Độ chính xác dự báo*, *Bản đồ Kỳ phùng địch thủ*, không phơi ký hiệu toán học `λ, ρ, Log Loss, ECE, PageRank, Louvain` gây ngợp).
   - Khi bật **`Chuyên sâu KHDL`**, mở khóa đầy đủ ký hiệu thống kê, hệ số `ρ`, `Log Loss / RPS / Brier / ECE`, `Louvain / PageRank` phục vụ giảng viên và nhóm kỹ thuật.
   - Gắn icon trợ giúp **`(?)` (`TermHelp`)** giải thích các khái niệm cốt lõi bằng 2 câu ví dụ bóng đá dễ hiểu.
2. **Kiến trúc thông tin 3 Tab chính + 3 Sub-tab:**
   - **Tab 1 — `Soi kèo & Dự đoán`** *(màn hình mặc định ứng dụng)*
   - **Tab 2 — `Toàn cảnh mùa giải & CLB`** *(BXH, Đường đua vòng đấu, EDA 27 mùa, Hồ sơ CLB)*
   - **Tab 3 — `Độ tin cậy AI & Góc KHDL`** gồm 3 mục con: `Hiệu năng & Địa chấn` | `Giả thuyết & Bản đồ 46 CLB` | `Sức khỏe dữ liệu 124/124`.
3. **Storytelling Mode (`Kể chuyện / Thuyết trình`) với 3 câu chuyện mẫu:**
   - Nút **`Kể chuyện`** trên Header mở `StoryStepper` 4 bước ngay dưới Header, tự động điều hướng tab/đội/mùa kèm lời bình bóng đá súc tích cho 3 mạch truyện:
     1. *Đại chiến ngôi đầu (Arsenal vs Man City)* — đọc nhận định, tỷ số, và thử kịch bản What-If.
     2. *Địa chấn Big Upset (Khi AI đoán sai)* — từ bảng 840 trận Test nhảy về mổ xẻ trận bất ngờ.
     3. *Cú sụt lợi thế sân nhà mùa COVID 2020/21* — dữ liệu không khán giả và phản hồi từ mô hình.
4. **Tính ứng dụng cao ngay trên Tab 1 (`Soi kèo & Dự đoán`):**
   - Khối **Trận cầu tâm điểm** chọn nhanh 4–5 cặp đấu nổi bật kèm logo 2 đội.
   - **Nhận định AI bằng tiếng Việt tự nhiên** + **3 lý do chính AI nghiêng về kèo** + **Gợi ý Fan & Fantasy** (Tài 2.5, Sạch lưới Clean Sheet, Rủi ro bất ngờ).
   - Nút **"Sao chép nhận định trận đấu"** (copy nhanh bản tin ngắn để dán vào slide/bài viết).
   - **Top 6 tỷ số khả dĩ** đưa lên trước *Bản đồ xác suất tỷ số (7×7)* ở chế độ Phổ thông.
   - **Giả lập kịch bản (What-If)** kèm 3 nút kịch bản nhanh 1-click (*Chủ nhà thăng hoa*, *Khách suy yếu*, *Đôi công rực lửa*) + **thanh so sánh Trước → Sau trực tiếp** (`42.9% → 50.6%, +7.7%`).
5. **Độ mượt mà (Zero-Jank Smoothness):**
   - Dùng `placeholderData: keepPreviousData` + thanh tiến trình mảnh khi đổi đội/kéo What-If (tuyệt đối không nháy trắng thành skeleton).
   - Debounce 120ms khi kéo thanh trượt What-If; số `%` và thanh xác suất lướt mượt (`AnimatedNumber` + CSS transitions 220ms).
   - Tải trước (`prefetchQuery`) dữ liệu Tab 2 & Tab 3 ngay trong nền để bấm chuyển tab hiện tức thì.
   - Hiệu ứng chuyển tab/sub-tab/panel nhẹ nhàng `160ms` (tôn trọng `prefers-reduced-motion`).
6. **Liên thông 1-click giữa các màn hình (Connected Drill-downs):**
   - BXH / Hồ sơ CLB (Tab 2) → bấm **`Dự đoán với đội này →`** nhảy thẳng sang Tab 1.
   - Bảng Địa chấn Big Upset (Tab 3) → bấm **`Mổ xẻ →`** nhảy thẳng sang Tab 1 với đúng cặp đấu & mùa đó.
   - Bản đồ 46 CLB (Tab 3) → bấm **`Xem lịch sử 27 mùa →`** nhảy thẳng sang Hồ sơ CLB ở Tab 2.
7. **Giao diện mặc định & Sửa triệt để lỗi P0/P1:** Giữ Obsidian Dark làm mặc định, hoàn thiện Light Mode tương phản cao chuẩn máy chiếu, và xử lý dứt điểm toàn bộ lỗi biểu đồ/responsive đã kiểm toán bên dưới.

---

## 1. Executive Summary

**EPL Forecast Lab** hiện đã vận hành ổn định về mặt kỹ thuật: toàn bộ 10 nhóm API `/api/v1/*` và 42 logo CLB trả về `200 OK`, không có lỗi JavaScript runtime trên console qua cả 5 tab (`Dự đoán trận đấu`, `Giải đấu & 27 mùa`, `Đánh giá & Giả thuyết`, `Mạng lưới CLB`, `Dữ liệu & QA`), chế độ Sáng/Tối chuyển đổi tức thì và mô hình `final_models.joblib` chạy suy luận What-If trực tiếp mượt mà.

Tuy nhiên, qua kiểm toán trực tiếp trên giao diện sống và đối chiếu toàn bộ 36 file mã nguồn trong `dashboard/frontend/src/`, sản phẩm hiện tại mới đạt mức **MVP kỹ thuật**, chưa đạt chuẩn **SaaS/BI Dashboard thương mại** (tham chiếu Linear, Stripe Dashboard, Vercel Analytics) vì 5 nhóm vấn đề cốt lõi:

1. **Lỗi trình bày dữ liệu & biểu đồ làm sai lệch nhận thức (Data Viz Bugs):**
   - Thanh so sánh **Thứ hạng mùa giải** trên Tab 1 vẽ đảo ngược (`#2` Arsenal dài gấp đôi `#1` Manchester City) do không đảo chiều chuẩn hóa khi `higher_is_better === false`.
   - Biểu đồ **Reliability Diagram** (Tab 3) bị nhãn trục `Tần suất thực tế` đè lên legend; **Confusion Matrix** bị cắt mất chữ bên trái (`ực tế H/D/A`); tiêu đề cột `λ (H–A)` bị CSS `uppercase` biến thành `Λ (H–A)`.
   - Biểu đồ **Hypothesis Forest** (Tab 3) bị `H1 = -0.0947` kéo giãn thang trục X khiến `H2–H10` dính chặt quanh `0`, không đọc được khoảng tin cậy CI 95%.
   - Biểu đồ **EDA 27 mùa** (Tab 2) lệch màu swatch legend (xanh dương vs cột xanh ngọc); **Network Graph** (Tab 4) cắt nhãn vòng tròn ở cạnh dưới (`on Villa`, `castle`), chồng chữ ở chế độ `Lực đẩy`, mờ cạnh ở Light mode, và scatter **PageRank vs BXH** bị nhãn `Hạng PageRank` đè lên mốc `20`.
2. **Lỗi tương phản & định dạng theo ngữ cảnh (Light Mode & QA):**
   - Ma trận tỷ số 7×7 ở chế độ Sáng giữ chữ tối `#0F172A` trên ô xanh đậm (`1-1` `12.6%`), gây tụt tương phản.
   - Tab 5 (`Dữ liệu & QA`) hiển thị nguyên chuỗi Python thô (`[]`, `{}`, `{'2012-03-21': True, ...}`) và trộn tên kiểm định tiếng Anh với badge tiếng Việt.
3. **Vỡ bố cục Responsive trên Tablet (`768px`) & Mobile (`390px`):**
   - Header dính bị cuộn ngang trên `<1024px`, cắt mất Tab 3–5 (`Đ...`, `Dữ liệu & Q...`).
   - Nhật ký trận đấu trong `Hồ sơ CLB` (Tab 2) trên Mobile `390px` bóp cột đối thủ còn `v..` hoặc biến mất hoàn toàn (`vs Nottingham Forest`).
   - Badge H2H trên Mobile tràn viền phải card; 3 tỷ lệ phần trăm mô hình bị ngắt dòng giữa chừng.
4. **Đơn điệu thị giác & thiếu phân cấp thông tin (Visual Monotony):**
   - Mọi khối đều dùng chung một mẫu `.dash-card` viền/nền giống nhau; 4 `KpiCard` lặp lại y hệt ở đầu mỗi trang thay vì dùng **Ruled KPI Strip** cô đọng và phân tầng rõ vùng **Hero / Main Stage / Secondary Analytics / Detail Table**.
   - Thiếu `PageHeader` thống nhất cho từng tab; bộ chọn `Mùa` trên header vẫn hiện ngay cả ở các tab không dùng mùa (`Đánh giá & Giả thuyết`, `Mạng lưới CLB`, `Dữ liệu & QA`).
5. **Thiếu liên kết trạng thái URL & ngữ nghĩa A11y:**
   - Chuyển tab chỉ lưu trong Zustand, không đồng bộ query URL (`?tab=predict&season=2026/27`), nên không chia sẻ link hay dùng Back/Forward của trình duyệt được.
   - Thiếu `role="tablist"` / `role="tab"`, điều hướng bàn phím mũi tên, và component `EmptyState` chuẩn.

**Mục tiêu kế hoạch này:** Cung cấp bản thiết kế lại hệ thống (**Editorial Analytical Lab**) cùng ma trận sửa file chi tiết theo 4 mức ưu tiên `P0 → P3` để đội Frontend nâng cấp toàn diện giao diện mà **giữ nguyên 100% API contracts và business logic backend**.

---

## 2. Current UI/UX Assessment

### A. Visual Design

| Khía cạnh | Đánh giá thực tế (Quan sát trực tiếp + Source Code) | Kết luận |
| :--- | :--- | :--- |
| **Tổng thể & Nhận diện** | Bảng màu Obsidian (`#0B1118` / `#121923` / `#192230`) kết hợp Emerald (`#10B981`) & Violet (`#8B5CF6`) sạch, không lạm dụng neon hay bóng đổ nặng. Tuy nhiên thiếu **Page Header** định danh trang, khiến mọi tab mở đầu đột ngột bằng card/KPI. | Khá tốt ở nền màu, yếu ở phân tầng cấu trúc. |
| **Cân đối & Card Repetition** | Tất cả section đều bọc trong `.dash-card` (`border-radius: 12px`, `border: 1px solid var(--border-hairline)`). Các card KPI đầu trang ở Tab 2, 3, 4, 5 lặp lại 4 hộp rời giống hệt nhau. | Bị lặp card nhẹ, thiếu biến thể bề mặt (Ruled Strip vs Main Stage vs Inset Panel). |
| **Typography & Hierarchy** | Đã dùng `Inter` + `JetBrains Mono` + `tabular-nums`. Nhưng tiêu đề card cùng cỡ `15.5px` cho cả biểu đồ chính lẫn bảng phụ; tiêu đề bảng dùng `uppercase` làm hỏng ký hiệu toán học `λ` thành `Λ`. | Cần phân cấp rõ Display / Page Title / Section Title / Micro-label và khóa `normal-case` cho ký hiệu khoa học. |
| **Light Mode Consistency** | Nền `#F5F7FB` + card `#FFFFFF` sắc nét, nhưng viền nút segment chưa chọn mờ, cạnh đồ thị Network gần như biến mất (`opacity: 0.25`), và chữ đen trên ô đậm của Heatmap 7×7 khó đọc. | Chưa đạt parity giữa Dark và Light mode. |

### B. UX – User Experience

- **Điều hướng & Trạng thái URL:** `AppHeader.tsx` dùng button đổi `activeTab` trong Zustand (`useDashboardStore.ts`), không cập nhật URL (`?tab=...`). Refresh trang hoặc gửi link cho thành viên/giảng viên luôn quay về tab mặc định.
- **Bộ lọc toàn cục gây hiểu nhầm:** Dropdown `Mùa` trên `AppHeader.tsx` luôn hiển thị, nhưng thực tế chỉ tác động lên Tab 1 (`Dự đoán`) và Tab 2 (`Giải đấu`), hoàn toàn vô tác dụng trên Tab 3, 4, 5.
- **Scroll lồng nhau (Nested Scroll Traps):** `Hồ sơ CLB` (Tab 2, `max-h-40`), `Bảng giả thuyết` (Tab 3, `max-h-48`), `PageRank theo mùa` (Tab 4, `max-h-48`) và `QA list` (Tab 5, `max-h-72`) đều tạo hộp cuộn nhỏ bên trong card, buộc người dùng phải rê chuột đúng vùng mới cuộn được.
- **Sai lệch ngữ nghĩa thông tin:**
  - Card KPI thứ 3 của Tab 3 đặt tên `Sai số bàn thắng (MAE / RMSE)` nhưng số lớn là `0.969 / 0.85` (chính là `MAE nhà / MAE khách`), dễ gây hiểu nhầm là `MAE / RMSE`.
  - Danh sách H2H ở Tab 1 đặt 1 logo đội chủ nhà ở tận cùng bên phải cạnh năm mùa giải (`2025/26`), trông giống huy hiệu "đội thắng" dù trận đó Hòa hoặc Khách thắng.

### C. Data Visualization

1. **Tab 1 — `ScoreMatrixHeatmap.tsx`:** Thiếu thanh chú giải thang màu (`visualMap.show: false`), các vạch chia trục thừa nhô ra ở biên ô, ô `<0.4%` trống hoàn toàn, và chữ tối trên ô đậm ở Light mode kém tương phản.
2. **Tab 1 — `MatchupFeatureRadar.tsx`:** Thanh so sánh `Thứ hạng mùa giải` vẽ ngược tỷ lệ (`#2` dài gấp đôi `#1`) vì tính `Math.abs(v) / maxAbs` bất kể `higher_is_better`.
3. **Tab 2 — `SeasonRaceChart.tsx`:** Tương tác hover-scrubbing theo vòng rất tốt, nhưng khi các đội trùng điểm ở `V1–V2` hoặc `5V`, đường trùng đè nhau và chỉ đội đang chọn có nhãn cuối đường.
4. **Tab 2 — `HistoricalEdaCharts.tsx`:** Series cột `Lợi thế sân nhà` đổi màu từng cột qua datum nhưng quên khai báo `itemStyle.color` ở cấp series → legend hiện màu xanh dương/chàm trong khi cột dương là xanh ngọc. Nhãn trục X 27 mùa xoay 40° dày đặc.
5. **Tab 3 — `HypothesisForestChart.tsx`:** `H1` (`-0.0947`) quá lớn so với phần còn lại (`-0.0032..+0.0179`) làm `H2–H10` mất khả năng quan sát trực quan trên trục X; caption trục X sát mép dưới.
6. **Tab 3 — `CalibrationConfusionPanel.tsx`:**
   - Reliability: `yAxis.name` (`Tần suất thực tế`) mặc định nằm ở đỉnh trục Y, đụng thẳng vào legend ngang phía trên.
   - Confusion Matrix: `grid.left: 60` cắt mất phần đầu chữ `Thực tế H/D/A` thành `ực tế H/D/A`.
7. **Tab 4 — `ClubNetworkGraph.tsx` & `PageRankComparisonChart.tsx`:**
   - Layout `Vòng tròn`: nhãn các CLB cung dưới (`Aston Villa`, `Newcastle`, `Everton`, `Tottenham`, `Manchester City`) bị cắt cụt ở mép dưới canvas.
   - Layout `Lực đẩy`: các CLB lớn tụ giữa, nhãn chữ đè kín lên nhau (`Fulham/Chelsea`, `Newcastle/Everton`, `Man Utd/West Ham`).
   - Scatter `PageRank vs BXH`: do `yAxis.inverse: true`, `nameLocation: "end"` mặc định đặt chữ `Hạng PageRank` xuống góc dưới trái, đè trực tiếp lên nhãn `20` của trục X.

### D. Responsive Design (1440px · 768px · 390px)

| Viewport | Hiện trạng quan sát được | Mức độ |
| :--- | :--- | :---: |
| **Desktop (`1440×900`)** | Header 1 hàng gọn; grid 2 cột thoáng; bảng Standings & Test Predictions vừa vặn. Chỉ có lỗi nội tại của từng biểu đồ đã nêu. | Đạt khá |
| **Tablet (`768×1024`)** | Header rớt xuống 2 hàng và thanh `<nav>` tạo **thanh cuộn ngang**, cắt mất chữ tab 5 (`Dữ liệu & Q...`). Grid chính chuyển 1 cột ổn; `SeasonRaceChart` đẩy roster xuống dưới mượt. | Cần sửa Nav |
| **Mobile (`390×844`)** | - Header cao 3 tầng, vẫn có thanh cuộn ngang che tab 3–5 (`Đ...`).<br>- Tab 1: pill H2H thứ 3 tràn mép phải; tỷ lệ 3 mô hình gãy dòng giữa chừng.<br>- Tab 2: **Hồ sơ CLB** bóp tên đối thủ còn `v..` hoặc mất trắng (`vs Nottingham Forest`); legend 2 dòng của EDA đụng mốc `60%` trục Y; bảng BXH có scroll ngang riêng (không vỡ trang nhưng cột đầu chưa sticky). | Nghiêm trọng |

---

## 3. Existing Frontend Architecture

### Công nghệ & Luồng dữ liệu

- **Framework:** Next.js `16.4.6` (App Router, Turbopack), React `19.0.0`, TypeScript `5.8.0` (`strict: true`, `noUncheckedIndexedAccess: true`).
- **Styling:** Tailwind CSS v4 (`@tailwindcss/postcss`, `@theme inline` trong `globals.css`) + CSS custom properties trong `src/styles/tokens.css` & `src/styles/workspace.css`.
- **State & Data Fetching:** Zustand `5.0.8` (persist `theme` & `season` vào `localStorage`, giữ `activeTab` & `selectedClub` trong RAM) + TanStack React Query `5.90.0` (`staleTime: 60_000`).
- **Data Visualization:** Apache ECharts `5.6.0` bọc bởi `EChartBase.tsx` (tự động `ResizeObserver`, `resolveChartFonts` dịch `var(--font-*)` cho canvas).
- **Proxy:** `src/app/api/[...path]/route.ts` forward allowlisted `GET`/`POST` sang FastAPI `http://127.0.0.1:8005/api/v1/*`.

### File Inventory (Toàn bộ 36 file thực tế trong `dashboard/frontend/src/`)

| File Path | Responsibility | Current Issues | Planned Changes |
| :--- | :--- | :--- | :--- |
| `dashboard/frontend/src/app/layout.tsx` | Root HTML, Google Fonts (`Inter`, `JetBrains Mono`, `IBM Plex Mono`), `QueryProvider` | `data-theme="dark"` tĩnh trước hydration | Giữ font & metadata; đồng bộ script/attribute khởi tạo theme sạch |
| `dashboard/frontend/src/app/globals.css` | Import Tailwind v4, tokens, workspace CSS, `@theme inline` | Thiếu custom styling cho range slider & focus ring thống nhất | Thêm class `.lab-range` (token-driven) và utility tương phản |
| `dashboard/frontend/src/app/page.tsx` | Shell chính render `AppHeader` + 5 tab view | Không sync `?tab=` & `?season=` với URL; thiếu `PageHeader` & transition mượt | Thêm URL query sync (`useSearchParams`), wrap tab panel với `role="tabpanel"` |
| `dashboard/frontend/src/app/api/[...path]/route.ts` | Next.js API proxy tới FastAPI `:8005` | Không có lỗi | **Không đụng đến (Preserve)** |
| `dashboard/frontend/src/styles/tokens.css` | CSS variables cho Dark & Light theme | Thiếu token bề mặt nâng cao (`--bg-elevated`), token viền segment light mode, token màu biểu đồ | Bổ sung `--bg-elevated`, `--border-subtle`, tinh chỉnh contrast Light mode |
| `dashboard/frontend/src/styles/workspace.css` | Layout `.lab-header`, `.lab-nav`, `.dash-card`, `.market-*` | Header/nav tràn ngang trên `<1024px`; mọi section dùng chung 1 kiểu `.dash-card` đơn điệu | Redesign `.lab-header` mobile/tablet nav drawer/pills; thêm `.ruled-strip`, `.stage-card`, `.inset-panel` |
| `dashboard/frontend/src/stores/useDashboardStore.ts` | Zustand store (`theme`, `activeTab`, `season`, `selectedClub`) | `activeTab` không sync URL; có thể gộp/đồng bộ cùng `page.tsx` | Hỗ trợ hydrate `activeTab`/`season` từ URL params |
| `dashboard/frontend/src/providers/QueryProvider.tsx` | React Query client provider | Cấu hình ổn (`staleTime: 60s`) | **Không đụng đến (Preserve)** |
| `dashboard/frontend/src/lib/api.ts` | Typed fetch wrapper cho 10 API endpoints | Không có lỗi; giữ nguyên API contracts | **Không đụng đến (Preserve)** |
| `dashboard/frontend/src/lib/clubs.ts` | Metadata màu & logo slug cho 46 CLB | Đầy đủ 46 CLB, khớp 42 PNG + 4 fallback crest | **Không đụng đến (Preserve)** |
| `dashboard/frontend/src/lib/cn.ts` | `clsx` + `tailwind-merge` helper | Chuẩn | **Không đụng đến (Preserve)** |
| `dashboard/frontend/src/types/forecast.ts` | TypeScript interfaces cho toàn bộ API | Khớp 100% Pydantic schemas | **Không đụng đến (Preserve)** |
| `dashboard/frontend/src/components/charts/chartTheme.ts` | Palette Dark/Light, tooltip style, `registerTheme` | Thiếu palette chuẩn cho multi-series & helper tương phản cell heatmap | Bổ sung `SERIES_PALETTE` dùng chung và `getHeatmapLabelColor()` |
| `dashboard/frontend/src/components/charts/EChartBase.tsx` | Lifecycle ECharts (`init`, `ResizeObserver`, `resolveChartFonts`, events) | Dùng tốt; có thể hỗ trợ `themeMode` hoặc auto resize mượt hơn | Bổ sung `loading?: boolean` state tích hợp (tuỳ chọn, giữ backward-compatible) |
| `dashboard/frontend/src/components/layout/AppHeader.tsx` | Sticky header, brand, 5 tabs, Season select, QA pill, Theme toggle | Nav cuộn ngang cắt chữ trên Tablet/Mobile; Season select hiện cả ở tab không dùng mùa | Ẩn/context-tag Season select khi ở Tab 3–5; thêm Mobile tab switcher gọn không tràn; thêm `role="tablist"`/`role="tab"` |
| `dashboard/frontend/src/components/ui/Badge.tsx` | Badge ngữ nghĩa 5 tone | Tốt, cần thêm kích thước `sm` hoặc pill variant cho mobile | Bổ sung `size?: "sm" \| "md"` và `className` linh hoạt |
| `dashboard/frontend/src/components/ui/ClubCrest.tsx` | Hiển thị logo PNG hoặc 3-letter crest fallback | Ổn, 0 lỗi 404 | Thêm `loading="lazy"` và viền sáng nhẹ ở dark mode khi logo tối |
| `dashboard/frontend/src/components/ui/ErrorBanner.tsx` | Banner báo lỗi kèm nút `Thử lại` | Tốt | Tinh chỉnh icon alignment & ARIA `role="alert"` |
| `dashboard/frontend/src/components/ui/KpiCard.tsx` | Card KPI 4 ô giống nhau | Lặp lại hình khối đơn điệu ở mọi tab | Giữ cho card đơn lẻ; **tạo mới `RuledKpiStrip.tsx`** để thay thế hàng 4 KPI ở các tab |
| `dashboard/frontend/src/components/ui/LoadingSkeleton.tsx` | Skeleton 3 hàng chung chung | Không phản ánh cấu trúc Hero/Chart/Table thật | Thêm `variant?: "predictor" \| "overview" \| "table" \| "cards"` |
| `dashboard/frontend/src/features/predictor/PredictorView.tsx` | Tab 1: chọn cặp đấu, What-If, Hero prediction, markets | `input[type=range]` dùng class hardcoded; 3-model row gãy dòng trên Mobile | Thêm `PageHeader`, dùng `RuledKpiStrip` cho 4 markets, sửa wrap 3-model row trên Mobile, nâng cấp What-If slider |
| `dashboard/frontend/src/features/predictor/ScoreMatrixHeatmap.tsx` | Heatmap tỷ số Dixon–Coles 7×7 + Top 6 scorelines | Chữ đen trên ô đậm Light mode; thiếu thanh `visualMap` scale; tick trục nhô ra | Sửa dynamic cell text color, bật compact `visualMap` legend, ẩn `axisTick`, tô nổi Top-1 scoreline |
| `dashboard/frontend/src/features/predictor/MatchupFeatureRadar.tsx` | Thanh so sánh 7 chỉ số trước trận + H2H | **Lỗi logic hiển thị:** thanh `Thứ hạng` bị ngược (`#2 > #1`); H2H crest đặt sai chỗ bên phải; Mobile pill H2H tràn | Đảo chiều chuẩn hóa khi `higher_is_better === false`; đặt crest 2 đội cạnh tên; wrap badge H2H Mobile |
| `dashboard/frontend/src/features/overview/LeagueOverviewView.tsx` | Tab 2: KPI mùa + Race chart + Standings + EDA & Club profile | Thiếu `PageHeader`; 4 KPI lặp lại kiểu cũ | Dùng `PageHeader` + `RuledKpiStrip` + bố cục rõ tầng Main Stage / Table / Deep Dive |
| `dashboard/frontend/src/features/overview/SeasonRaceChart.tsx` | Biểu đồ đua nhiều CLB kiểu Polymarket + roster phải | Đường đầu mùa dính nhau, chỉ 1 nhãn cuối; roster phải mất tên rõ trên một số độ rộng | Tăng rõ độ phân biệt đường focus vs đường nền; cải thiện roster click/hover indicator |
| `dashboard/frontend/src/features/overview/StandingsTable.tsx` | Bảng xếp hạng EPL có tìm kiếm & sort `Hạng/Elo/xG5` | Bảng cuộn ngang trên Mobile thiếu sticky cột `#` + `CLB`; thiếu `EmptyState` khi tìm không ra | Sticky 2 cột đầu trên `<768px`, thêm `EmptyState` khi search rỗng, click row scroll mượt xuống Hồ sơ CLB |
| `dashboard/frontend/src/features/overview/HistoricalEdaCharts.tsx` | Biểu đồ EDA 27 mùa + Hồ sơ CLB & match log | Legend EDA sai màu swatch; nhãn 27 mùa dày; Mobile legend đụng trục `60%`; Mobile match log bóp tên đối thủ còn `v..`; nested scroll | Đặt series `itemStyle.color`; thưa nhãn trục X & đánh dấu mốc COVID `2020/21`; 2-line match card trên Mobile; thay nested scroll bằng nút Xem thêm |
| `dashboard/frontend/src/features/evaluation/EvaluationView.tsx` | Tab 3: KPI + Model bar + Forest + Calibration/CM + 840 Test | Card 3 đề `MAE / RMSE` nhưng giá trị là `MAE Nhà / Khách`; thiếu `PageHeader` | Sửa tiêu đề Card 3 thành `MAE bàn thắng (Nhà / Khách)`, thay bằng `PageHeader` + `RuledKpiStrip` |
| `dashboard/frontend/src/features/evaluation/ModelComparisonChart.tsx` | Biểu đồ cột ngang so sánh `M0–M7` + Bookmaker | Tên model dài `M3 LR 6 + lam_diff` sát trục; khoảng cách nhãn tốt | Thêm badge highlight mô hình chính/nhà cái trong subtitle & tooltip phong phú hơn |
| `dashboard/frontend/src/features/evaluation/HypothesisForestChart.tsx` | Forest plot `H1–H10` + bảng chi tiết | `H1` bóp nát `H2–H10`; caption trục X sát mép dưới; nested scroll bảng | Thêm toggle `Thu phóng H2–H10` (mặc định) vs `Toàn bộ H1–H10` + banner tóm tắt `H1`; tăng `grid.bottom: 48`; bỏ nested scroll bảng |
| `dashboard/frontend/src/features/evaluation/CalibrationConfusionPanel.tsx` | Reliability Diagram (ECE) + Confusion Matrix + bảng Precision/Recall/F1 | Reliability: `yAxis.name` đụng legend; Confusion Matrix: `Thực tế H/D/A` bị cắt bên trái; chữ tối trên ô đậm Light mode | Sửa `yAxis.nameLocation: "middle"`, `grid.top: 48`, `grid.left: 92` cho CM, dynamic text color cho ô CM |
| `dashboard/frontend/src/features/evaluation/TestPredictionsTable.tsx` | Bảng lọc 840 trận Test | `uppercase` biến `λ` thành `Λ`; thiếu `EmptyState` khi filter không khớp | Thêm `normal-case` cho `λ`; thêm `EmptyState` + nút reset bộ lọc |
| `dashboard/frontend/src/features/network/NetworkView.tsx` | Tab 4: KPI mạng lưới + Đồ thị 46 CLB + PageRank scatter/H10 | Thiếu `PageHeader`; 4 KPI lặp lại kiểu cũ | Dùng `PageHeader` + `RuledKpiStrip` |
| `dashboard/frontend/src/features/network/ClubNetworkGraph.tsx` | Đồ thị mạng lưới 46 CLB (`circular` / `force`) + card node chọn | `circular` cắt nhãn cung dưới; `force` đè nhãn lên nhau; cạnh Light mode quá mờ | Thêm bounding box (`top/bottom/left/right`), `labelLayout: { hideOverlap: true }`, tăng repulsion, tăng opacity cạnh Light mode |
| `dashboard/frontend/src/features/network/PageRankComparisonChart.tsx` | Scatter `PageRank vs BXH` + bảng mùa + bảng `H10` | `Hạng PageRank` đè số `20` ở góc dưới trái; nested scroll bảng | Đặt `yAxis.nameLocation: "middle"`, `nameGap: 36`, `grid.left: 56`, `grid.bottom: 48`; mở rộng bảng hoặc phân trang nhẹ |
| `dashboard/frontend/src/features/pipeline/DataQualityView.tsx` | Tab 5: KPI QA + Pipeline 6 stage + Chi tiết `qa_report.json` | Hiển thị raw `[]`, `{}`, Python dict literal và tên tiếng Anh thô | Tạo mapper `formatQaCheck()` sang tiếng Việt sạch sẽ, ẩn raw payload sau nút xem chi tiết |

---

## 4. Main Design Problems

1. **Tính toàn vẹn trực quan dữ liệu (Data Integrity in Visuals):** Một sản phẩm Khoa học Dữ liệu không được phép truyền tải sai tín hiệu thị giác. Lỗi đảo ngược thanh `Thứ hạng` (`#2` dài hơn `#1`), cắt chữ `Thực tế` trên Ma trận nhầm lẫn, đè nhãn trục `Tần suất thực tế` / `Hạng PageRank`, lệch màu legend ở EDA, và `H1` nén nát `H2–H10` làm giảm nghiêm trọng độ tin cậy của dashboard khi trình bày trước giảng viên hoặc người dùng chuyên môn.
2. **Trải nghiệm Mobile & Tablet chưa hoàn chỉnh:** Thanh điều hướng ngang trong sticky header cắt mất Tab 3–5 ở `≤1024px`, và màn hình `Hồ sơ CLB` ở `390px` bóp tên đối thủ thành `v..` — đây là các lỗi vỡ layout thực tế (`P0`).
3. **Đơn điệu về cấu trúc bề mặt & phân cấp thị giác:** Mọi khu vực đều sử dụng cùng một vỏ `.dash-card` khiến mắt người dùng không biết đâu là khu vực kết luận chính (**Primary Stage**), đâu là chỉ số ngữ cảnh (**KPI Strip**), đâu là bằng chứng chi tiết (**Evidence Table**).
4. **Ngữ cảnh điều khiển thiếu nhất quán:** Bộ chọn `Mùa` hiện diện toàn cục nhưng vô hiệu trên 3/5 tab; việc thiếu sync URL query làm mất khả năng deep-link; dữ liệu QA thô (`[]`, `{}`, dict string) làm giảm cảm giác chỉn chu.

---

## 5. Recommended Visual Direction

### A. Visual Identity — *"Editorial Analytical Lab"*

Giữ lại nền **Obsidian Slate (Dark-first)** và **Broadsheet Crisp (Light)** sẵn có vì rất hợp với đối tượng phân tích dữ liệu bóng đá chuyên sâu, đồng thời chuẩn hóa lại theo phong cách **Linear / Vercel Analytics / Stripe**: *phẳng, viền 1px sắc nét, phân cấp bằng độ đậm/cỡ chữ và vách ngăn hairline thay vì nhồi gradient hay shadow.*

- **Màu chủ đạo & Ngữ nghĩa (Semantic Palette):**
  - **Primary Accent:** Emerald (`#10B981` dark / `#059669` light) — đại diện cho tín hiệu mô hình chính, đội chủ nhà trong đối chiếu, kết quả `Đạt` / `Ủng hộ`.
  - **Secondary Accent:** Violet (`#8B5CF6` dark / `#7C3AED` light) — đại diện cho đội khách, mô hình Dixon–Coles / đối chiếu thứ cấp, biến số What-If.
  - **Caution / Draw:** Amber (`#F59E0B` dark / `#D97706` light) — kết quả Hòa, mốc nhà cái (Benchmark), cảnh báo QA.
  - **Alert / Negative:** Rose (`#F43F5E` dark / `#E11D48` light) — vùng xuống hạng, Big Upset, chênh lệch âm bất lợi.
- **3 Tầng bề mặt (Surface Hierarchy):**
  1. `Canvas`: `#0B1118` (Dark) / `#F5F7FB` (Light) — nền tổng thể.
  2. `Surface`: `#121923` (Dark) / `#FFFFFF` (Light) — card chính, stage biểu đồ, bảng dữ liệu.
  3. `Subtle / Inset`: `#192230` (Dark) / `#EFF3F8` (Light) — khối thông số phụ bên trong card, header bảng, input, chip.
- **Hệ thống Typography:**
  - **Page Title:** `20px` (Mobile `18px`), `font-weight: 700`, `letter-spacing: -0.025em`.
  - **Section / Card Title:** `15px`, `font-weight: 650`, `letter-spacing: -0.015em`.
  - **Hero Metric / Big Number:** `28px–34px`, `JetBrains Mono`, `font-weight: 700`, `tabular-nums`.
  - **Table / Body:** `13px` body, `12px` table cell (`tabular-nums` bắt buộc cho mọi số liệu).
  - **Micro Label / Eyebrow:** `11px`, `font-weight: 600`, `uppercase`, `tracking-wider` (tuyệt đối không gắn lên ký hiệu Hy Lạp như `λ`, `ρ`, `Δ`).
- **Border Radius & Elevation:**
  - Card / Stage: `12px`; Control / Input / Button: `8px`; Badge / Pill: `5px` (hoặc `9999px` cho status pill).
  - Elevation: **0 drop-shadow nặng**; phân tầng bằng `1px solid var(--border-hairline)` và hover `var(--border-strong)`.
- **Icon Style:** Lucide icons `strokeWidth={1.75}` kích thước thống nhất `14px` (nút nhỏ), `16px` (nav/header), `18px` (page title).
- **Spacing Scale:** Hệ `4px` (`8 / 12 / 16 / 20 / 24 / 32px`), khoảng cách giữa các tầng trong một trang cố định `20px–24px` (`space-y-5` / `space-y-6`).

### B. Design Language theo từng loại thành phần

1. **Dashboard Overview / Page Flow:** Mỗi trang mở đầu bằng `PageHeader` (Title + 1 câu mô tả + Contextual pill) → `RuledKpiStrip` (1 khối ngang chia cột bằng đường kẻ mảnh thay cho 4 card rời) → **Primary Stage** (biểu đồ/bảng trọng tâm) → **Secondary Grid** → **Detail Table**.
2. **KPI Cards → `RuledKpiStrip`:** 1 container `.dash-card` chia 4 cột (2×2 trên Tablet/Mobile) bằng `divide-x divide-hairline`, giảm 75% nhiễu viền card.
3. **Analytics Cards:** Header gọn gồm `Title` + `Subtitle` bên trái, tối đa 1–2 cụm control (`SegmentedControl`) bên phải; footer chỉ dùng khi cần chú giải hoặc phân trang.
4. **Charts & Data Visualization:** Mọi ECharts phải tuân thủ 5 luật: (1) Không cắt chữ ở biên (`grid` đủ lề hoặc `containLabel: true`), (2) Không để `yAxis.name` va chạm với `legend` hoặc `xAxis` (`nameLocation: "middle"`), (3) Legend khớp đúng màu series, (4) Chữ bên trong ô màu đậm tự động đảo trắng/đen theo độ sáng nền, (5) `tabular-nums` + `JetBrains Mono` cho mọi giá trị trục và tooltip.
5. **Tables:** Header sticky nhẹ nền `--bg-subtle`, dòng cao tối thiểu `40px`, hover highlight rõ; trên Mobile (`<768px`) giữ cột định danh chính sticky hoặc chuyển sang card 2 dòng (`Hồ sơ CLB`).
6. **Navbar / Header:** Sticky 2 vùng rõ: trên Desktop 1 hàng gồm Brand + 5 Tab (`role="tablist"`) + Context Controls (Season select chỉ hiện ở Tab 1 & 2, QA Pill, Theme Toggle). Trên `<1024px`, chuyển 5 tab xuống hàng 2 dạng **grid 5 ô / wrapped pills gọn** để không bao giờ tạo thanh cuộn ngang cắt chữ.
7. **Filters & Search:** Input tìm kiếm có nút xóa nhanh (`X`) khi có text; select/filter đặt cùng hàng với tiêu đề bảng hoặc thanh control thống nhất chiều cao `34px`.
8. **Buttons & Segmented Controls:** Nút chính nền Emerald hoặc `bg-subtle` viền `--border-strong`; ở Light mode, segmented button không chọn cần viền nhẹ hoặc độ chênh nền rõ hơn (`#E2E8F0` vs `#FFFFFF`).
9. **Tabs:** Dùng chuẩn WAI-ARIA `role="tablist"` / `role="tab"` / `aria-selected`, có transition màu mượt `150ms`.
10. **Dropdowns & Sliders:** Native `<select>` đồng bộ nền `--bg-subtle` + viền `--border-hairline` + focus ring `--sig-info`; `<input type="range">` dùng CSS biến `--brand-emerald` / `--brand-violet` với thumb tròn `14px` và badge giá trị live bên cạnh.
11. **Tooltips:** Dùng `getLabTooltipStyle(theme)` thống nhất, hiển thị rõ đơn vị (`%`, `đ`, `bàn`, `Log Loss`) và không bị tràn màn hình nhỏ (`confine: true` trong ECharts).
12. **Modals / Disclosures:** Hạn chế modal nặng; dùng inline expandable disclosure (ví dụ chi tiết raw QA hoặc mở rộng thêm trận đấu) để không cắt đứt mạch đọc.
13. **Empty States:** Khi lọc bảng/tìm kiếm ra 0 kết quả, hiển thị `EmptyState` có icon, thông điệp rõ nguyên nhân và nút `Xóa bộ lọc`.
14. **Loading States:** `LoadingSkeleton` theo đúng layout của tab đang mở (không chỉ 3 thanh xám đồng dạng).
15. **Error States:** `ErrorBanner` có `role="alert"`, thông báo tiếng Việt thân thiện và nút `Thử lại`.

---

## 6. Proposed Design System

Không tạo framework phức tạp dư thừa; mở rộng trực tiếp `dashboard/frontend/src/components/ui/`, `src/components/layout/`, và `src/lib/briefing.ts` để phục vụ đồng bộ 3 Tab chính + Storytelling + Dual Persona:

| Component / File | Vai trò | Dùng ở đâu |
| :--- | :--- | :--- |
| `src/lib/briefing.ts` **(Mới)** | Sinh nhận định trận đấu tiếng Việt, Top 3 lý do, gợi ý Fantasy, text copy và formatter QA sạch | `PredictorView`, `DataQualityView` |
| `src/components/layout/PageHeader.tsx` **(Mới)** | Tiêu đề trang, mô tả mục tiêu 1 dòng, badge trạng thái & slot hành động phải | Cả 3 tab chính (`Predictor`, `Overview`, `AnalyticsLab`) |
| `src/components/layout/StoryStepper.tsx` **(Mới)** | Thanh kể chuyện 4 bước cho 3 Case Study, tự động điều hướng tab/đội/mùa | Phía dưới `AppHeader` khi bật `Kể chuyện` |
| `src/components/ui/AnimatedNumber.tsx` **(Mới)** | Nội suy số `%` và bàn thắng mượt mà 220ms khi đổi kèo / kéo What-If | `PredictorView` Hero Card |
| `src/components/ui/TermHelp.tsx` **(Mới)** | Nút `(?)` popover giải thích Elo, xG, Ma trận tỷ số, Log Loss, Calibration, Mạng lưới | Toàn bộ 3 tab |
| `src/components/ui/RuledKpiStrip.tsx` **(Mới)** | Dải 3–4 KPI nằm trong 1 khung chia vách mảnh (thay 4 `KpiCard` lặp lại) | Tab 1 (4 thị trường), Tab 2, Tab 3 (3 sub-tabs) |
| `src/components/ui/EmptyState.tsx` **(Mới)** | Trạng thái rỗng chuẩn khi search/filter ra 0 dòng, có nút Reset | `StandingsTable`, `TestPredictionsTable`, `DataQualityView` |
| `src/components/ui/SegmentedControl.tsx` **(Mới)** | Chuẩn hóa cụm nút chọn chế độ (`aria-pressed`, viền rõ cả Dark/Light) | Sub-tabs Tab 3, `SeasonRaceChart`, `StandingsTable`, `ModelComparisonChart`, `HypothesisForestChart`, `ClubNetworkGraph` |
| `src/features/lab/AnalyticsLabView.tsx` **(Mới)** | Khung chứa 3 sub-tab của Tab 3 (`Hiệu năng & Địa chấn`, `Giả thuyết & Bản đồ 46 CLB`, `Sức khỏe dữ liệu 124/124`) | Tab 3 |
| `src/components/ui/Badge.tsx` & `LoadingSkeleton.tsx` **(Cập nhật)** | Thêm `size="sm" \| "md"` và skeleton theo đúng layout từng tab | Toàn bộ 3 tab |
| `src/styles/tokens.css`, `workspace.css`, `globals.css` **(Cập nhật)** | Token slider `.lab-range`, `.lab-fade-in`, `.lab-top-progress`, nav 3-tab mobile không scroll ngang | Toàn bộ ứng dụng |

---

## 7. Page-by-Page Redesign Plan (Cấu trúc V2 — 3 Tab + Story Mode)

### Tab 1: Soi kèo & Dự đoán (`PredictorView`)

1. **Mục tiêu:** Trả lời ngay câu hỏi của fan/người chơi Fantasy trước vòng đấu (*ai cửa trên, tỷ số nào dễ nổ, có nên tin sạch lưới/Tài bàn thắng, nếu phong độ thay đổi thì sao?*) đồng thời vẫn giữ đủ chiều sâu cho người xem Chuyên sâu.
2. **Đối tượng sử dụng:** Người hâm mộ/FPL (mặc định `Phổ thông`) và giảng viên/chuyên gia (khi bật `Chuyên sâu KHDL`).
3. **Vấn đề hiện tại:** Thanh so sánh `Thứ hạng mùa giải` vẽ ngược (`#2 > #1`); logo H2H đặt sai vị trí bên phải; heatmap 7×7 khó đọc chữ ở Light mode & thiếu legend; badge H2H tràn viền Mobile; 3-model row gãy dòng; chưa có nhận định ngôn ngữ tự nhiên; đổi đội bị nháy skeleton.
4. **Thành phần giữ lại:** Nút đảo sân (`Swap`), 4 thanh trượt What-If, Hero card 3 kết quả `H/D/A`, thanh xác suất xếp chồng, heatmap 7×7 + Top 6 tỷ số, H2H 6 trận gần nhất.
5. **Thành phần bỏ/sửa:** Sửa công thức tính độ dài thanh feature bar cho `higher_is_better === false`; bỏ logo đơn độc bên phải hàng H2H; bỏ skeleton nháy trắng khi đã có dữ liệu cũ (`keepPreviousData`); thay `λ, ρ` bằng thuật ngữ bóng đá ở chế độ Phổ thông.
6. **Thành phần bổ sung:** `PageHeader`, dải **Trận cầu tâm điểm** (kèm 2 logo), **3 kịch bản What-If nhanh 1-click**, **thanh so sánh Trước → Sau trực tiếp**, `AnimatedNumber`, **Nhận định AI + 3 lý do chính + Gợi ý Fan & Fantasy**, nút **"Sao chép nhận định trận đấu"**, đưa **Top 6 tỷ số** lên trước Ma trận 7×7 ở chế độ Phổ thông.
7. **Bố cục mới (Từ trên xuống dưới):**
   - **Page Header:** `Soi kèo & Dự đoán Trận đấu` + badge mô hình theo `audienceMode` + nút `"Sao chép nhận định"`.
   - **Featured Matchups & Control Bar:** Dải 4 trận cầu tâm điểm có 2 crest + thanh chọn Chủ nhà ↔ Swap ↔ Khách + nút `Giả lập kịch bản`.
   - **What-If Panel (khi mở):** 3 nút kịch bản nhanh + 4 thanh trượt mượt debounced 120ms + dải đối chiếu `Trước → Sau` trực tiếp.
   - **Hero Prediction Stage:** Logo + `Số bàn dự kiến` 2 đội, `AnimatedNumber` tỷ lệ Thắng/Hòa/Thua, thanh xác suất 3 màu, hộp **Nhận định AI & 3 Lý do chính + Gợi ý Fantasy**, `RuledKpiStrip` 4 chỉ số thị trường phụ, và thẻ đối chiếu 3 mô hình.
   - **Analytics Grid (2 cột Desktop / 1 cột Mobile):** Trái là **Top 6 tỷ số khả dĩ + Bản đồ xác suất 7×7** (đã sửa tương phản Light mode & legend); Phải là **So sánh trước trận & Lịch sử H2H** (đã sửa chiều rank & crest 2 đội).

### Tab 2: Toàn cảnh mùa giải & CLB (`LeagueOverviewView`)

1. **Mục tiêu:** Xem đường đua phong độ/sức mạnh theo từng vòng đấu của mùa hiện tại, bảng xếp hạng đầy đủ, câu chuyện dữ liệu 27 mùa (như mùa COVID `2020/21`) và hồ sơ chi tiết từng CLB có nút nhảy thẳng sang Dự đoán.
2. **Vấn đề hiện tại:** Legend biểu đồ EDA lệch màu swatch; legend EDA trên Mobile đè số `60%`; `Hồ sơ CLB` trên Mobile bóp cột đối thủ còn `v..` và dùng nested scroll; BXH cuộn ngang thiếu sticky cột đầu; 4 KPI card lặp lại.
3. **Bố cục mới (Từ trên xuống dưới):**
   - **Page Header:** `Toàn cảnh Mùa giải & Hồ sơ CLB` + badge mùa đang xem.
   - **Overview Strip:** `RuledKpiStrip` 4 chỉ số mùa.
   - **Main Stage (`SeasonRaceChart`):** Đường đua theo vòng (làm mờ các đường nền để nổi bật CLB chọn) + roster chọn CLB.
   - **Detail Table (`StandingsTable`):** BXH sticky 2 cột đầu trên Mobile + nút 1-click **`Dự đoán →`** từng CLB + `EmptyState`.
   - **Deep Dive Grid (2 cột):** Trái là `Xu hướng 27 mùa giải (2000–2027)` (sửa màu legend, chú thích `2020/21 COVID -2.4%`, thưa nhãn X); Phải là `Hồ sơ CLB` (nút **`Dự đoán trận với đội này →`**, card 2 dòng mượt trên Mobile, nút mở rộng không nested scroll).

### Tab 3: Độ tin cậy AI & Góc KHDL (`AnalyticsLabView` — 3 Sub-tabs)

Gom 3 màn hình kỹ thuật cũ (`Evaluation`, `Network`, `QA`) thành 1 khu vực mạch lạc, mặc định giải thích dễ hiểu bằng tiếng bóng đá (`Phổ thông`) và mở khóa toàn bộ thông số học thuật khi bật `Chuyên sâu KHDL`:

- **Sub-tab 3.1 — `Hiệu năng & Địa chấn` (`EvaluationView`):**
  - `RuledKpiStrip` (sửa đúng tiêu đề `Sai số bàn thắng TB (Nhà / Khách)`), `So sánh các mô hình với Nhà cái` (có markLine tham chiếu), `Độ tin cậy xác suất & Ma trận nhầm lẫn` (đã sửa đụng chữ `Tần suất thực tế` và cắt chữ `Thực tế H/D/A`), và `Khám phá 840 trận Test` (sửa `λ` không bị viết hoa `Λ`, thêm nút 1-click **`Mổ xẻ →`** nhảy về Tab 1).
- **Sub-tab 3.2 — `Giả thuyết & Bản đồ 46 CLB` (`HypothesisForestChart` + `NetworkView`):**
  - `Kiểm định 10 giả thuyết (H1–H10)` (mặc định zoom `H2–H10` + banner tóm tắt `H1 = -0.0947` để không bị nén chặt CI).
  - `Bản đồ Kỳ phùng địch thủ (46 CLB)` (Chuyên sâu gọi là *Đồ thị mạng lưới Louvain & PageRank*): sửa cắt nhãn vòng tròn, chồng chữ lực đẩy, mờ cạnh Light mode, sửa đè `Hạng PageRank` lên `20`, và thêm nút **`Xem lịch sử 27 mùa →`** nhảy về Tab 2.
- **Sub-tab 3.3 — `Sức khỏe dữ liệu 124/124` (`DataQualityView`):**
  - `RuledKpiStrip`, Pipeline 6 giai đoạn, cảnh báo nguồn thô và danh mục 124 kiểm định đã Việt hóa sạch sẽ (không còn `[]`, `{}` thô, có `<details>` xem raw nếu cần).

---

## 8. Component-Level Improvement Plan

1. **`AppHeader.tsx` & URL Routing (`page.tsx`):**
   - Đồng bộ `activeTab` (`?tab=predict|overview|evaluation|network|qa`) và `season` (`?season=2026/27`) qua `window.history.replaceState` / `useSearchParams` (dùng `<Suspense>` boundary nếu cần trên Next.js 16).
   - **Context-aware Season Selector:** Chỉ hiện dropdown `Mùa` khi `activeTab === "predict" || activeTab === "overview"`. Trên 3 tab còn lại, thay bằng pill tĩnh ngắn gọn (ví dụ `Test: 2024/25–2026/27` hoặc `27 mùa · 2000–2027`) để người dùng không tưởng nhầm dropdown có tác dụng lọc.
   - **Mobile/Tablet Nav:** Dưới `1024px`, đặt thanh tab thành hàng wrap gọn hoặc scrollable snap **không hiện thanh scrollbar thô**, kèm padding/pills đều nhau hoặc 2 hàng pill 3+2 để **tất cả 5 tab nhìn thấy được đồng thời** không bị cắt chữ `Đ...`.
2. **`RuledKpiStrip.tsx` (Component mới):**
   - Nhận `items: Array<{ label: string; value: string | number; sublabel?: string; tone?: Tone }>`.
   - Render 1 khung `.dash-card` với `grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-hairline`.
3. **`ScoreMatrixHeatmap.tsx`:**
   - Trong `series[0].data`, gán từng điểm `{ value: [a, h, pct], label: { color: getHeatmapTextColor(pct, maxProb, theme) } }`.
   - Bật `visualMap: { show: true, orient: "horizontal", left: "center", bottom: 4, itemWidth: 14, itemHeight: 100, text: ["Cao", "Thấp"], ... }`, tăng `grid.bottom: 66`.
   - Thêm `axisLine: { show: false }, axisTick: { show: false }` cho cả `xAxis` và `yAxis`.
4. **`MatchupFeatureRadar.tsx`:**
   - Tính độ rộng thanh theo quy tắc:
     - Nếu `item.higher_is_better`: giữ `Math.abs(v) / maxAbs`.
     - Nếu `!item.higher_is_better`: với `key === "position"`, dùng `(21 - clamp(v, 1, 20)) / 20`; với chỉ số bàn thua (`goals_against5`), dùng `(maxV + minV - v) / maxV` (đội thủng lưới ít hơn có thanh dài hơn, gắn chú thích nhỏ `(ít hơn = tốt hơn)`).
   - Ở danh sách H2H: bỏ crest đơn lẻ bên phải, đặt `<ClubCrest teamName={m.home_team} size="xs" />` bên trái `m.home_team` và `<ClubCrest teamName={m.away_team} size="xs" />` bên phải `m.away_team`.
5. **`HistoricalEdaCharts.tsx`:**
   - Đặt `itemStyle: { color: palette.emerald }` ở cấp series cho bar `Lợi thế sân nhà`; dùng `markPoint` đánh dấu `2020/21 (-2.4%)`.
   - Trên trục X 27 mùa, dùng `axisLabel: { interval: 2 }` (hoặc `rotate: 35`) và đặt `legend: { top: 0, itemGap: 10 }`, `grid: { top: 52, left: 46, right: 16, bottom: 42 }` để tránh va chạm số `60%` trên Mobile.
   - `Hồ sơ CLB` match log: đổi thành layout 2 dòng trên `<640px` (`flex-col sm:flex-row`) để tên đối thủ luôn đủ chỗ, bỏ `max-h-40 overflow-y-auto` và dùng state `showAllMatches` (mặc định 5 trận, nút `Xem tất cả N trận`).
6. **`HypothesisForestChart.tsx`:**
   - Thêm state `zoomMode: "h2_h10" | "all"` (mặc định `"h2_h10"`). Khi zoom `H2–H10`, hiển thị 1 callout pill ngay phía trên chart: `H1 (Elo vs Tần suất): Δ = -0.0947 [-0.1079, -0.0818] · Ủng hộ mạnh` để không mất dữ liệu `H1` mà vẫn đọc cực rõ CI của `H2–H10`.
   - Đặt `grid: { top: 20, left: 56, right: 24, bottom: 48 }` và `xAxis.nameGap: 28`.
7. **`CalibrationConfusionPanel.tsx`:**
   - Reliability chart: `grid: { top: 48, left: 56, right: 20, bottom: 42 }`, `yAxis: { nameLocation: "middle", nameGap: 38 }`.
   - Confusion Matrix: `grid: { top: 20, left: 94, right: 20, bottom: 44 }`, dynamic text color cho các ô đậm ở Light mode.
8. **`ClubNetworkGraph.tsx` & `PageRankComparisonChart.tsx`:**
   - `ClubNetworkGraph`: thêm `top: 52, bottom: 56, left: 68, right: 68` vào series `graph`; thêm `labelLayout: { hideOverlap: true }`; khi `layout === "force"`, tăng `repulsion: 420`, `edgeLength: [80, 170]`; trong Light mode dùng `lineStyle.color = "#94A3B8"` và `opacity = 0.42`.
   - `PageRankComparisonChart`: đặt `yAxis: { nameLocation: "middle", nameGap: 36 }`, `grid: { top: 20, left: 56, right: 20, bottom: 46 }`.
9. **`DataQualityView.tsx`:**
   - Tạo helper `formatQaDetail(name: string, detail: string)` chuẩn hóa `""`, `"[]"`, `"{}"` và chuỗi dict/list thành tiếng Việt dễ đọc, kèm toggle nhỏ xem chuỗi gốc khi cần.

---

## 9. Exact File Modification Matrix

| Priority | File Path | Component | Current Problem | Proposed Changes | Dependencies | Risk |
| :---: | :--- | :--- | :--- | :--- | :--- | :---: |
| **P0** | `dashboard/frontend/src/features/predictor/MatchupFeatureRadar.tsx` | `MatchupFeatureRadar` | Thanh `Thứ hạng` ngược (`#2 > #1`); H2H crest đặt sai chỗ; Mobile badge tràn | Đảo scale khi `!higher_is_better`; gắn crest 2 đội; wrap badge Mobile | `Badge.tsx`, `ClubCrest.tsx` | Thấp |
| **P0** | `dashboard/frontend/src/features/evaluation/CalibrationConfusionPanel.tsx` | `CalibrationConfusionPanel` | Reliability `yAxis.name` đụng legend; CM cắt chữ `Thực tế`; tương phản Light mode | Sửa `grid` & `yAxis.nameLocation`; dynamic text color CM | `chartTheme.ts` | Thấp |
| **P0** | `dashboard/frontend/src/features/overview/HistoricalEdaCharts.tsx` | `HistoricalEdaCharts` | Legend EDA sai màu; Mobile đụng `60%`; Match log bóp tên đối thủ còn `v..`; nested scroll | Fix series color; tăng `grid.top` & thưa nhãn; 2-line match card Mobile; bỏ nested scroll | `chartTheme.ts`, `Badge.tsx` | Trung bình |
| **P0** | `dashboard/frontend/src/features/network/ClubNetworkGraph.tsx` | `ClubNetworkGraph` | Circle cắt nhãn dưới; Force đè chữ; Light mode mờ cạnh | Thêm padding bounds; `labelLayout: { hideOverlap: true }`; tăng repulsion & edge contrast Light | `chartTheme.ts` | Trung bình |
| **P0** | `dashboard/frontend/src/features/network/PageRankComparisonChart.tsx` | `PageRankComparisonChart` | `Hạng PageRank` đè mốc `20`; nested scroll bảng | `yAxis.nameLocation: "middle"`, tăng `grid.left/bottom`; toggle xem thêm | `chartTheme.ts` | Thấp |
| **P0** | `dashboard/frontend/src/components/layout/AppHeader.tsx` | `AppHeader` | Nav cuộn ngang cắt tab trên Tablet/Mobile; Season select hiện ở tab không liên quan; thiếu ARIA tablist | Responsive wrapped nav `<1024px`; context-aware Season pill; `role="tablist"`/`role="tab"` | `useDashboardStore.ts`, `workspace.css` | Trung bình |
| **P1** | `dashboard/frontend/src/styles/tokens.css` & `workspace.css` | Design Tokens & CSS | Thiếu token slider/ruled-strip; border light mode yếu; card lặp đơn điệu | Thêm `--bg-elevated`, `.lab-range`, `.ruled-strip`, `.lab-nav` responsive | Không | Thấp |
| **P1** | `dashboard/frontend/src/components/layout/PageHeader.tsx` *(Mới)* | `PageHeader` | Các tab thiếu tiêu đề & mô tả ngữ cảnh thống nhất | Tạo component `PageHeader` dùng cho cả 5 tab | `tokens.css` | Thấp |
| **P1** | `dashboard/frontend/src/components/ui/RuledKpiStrip.tsx` *(Mới)* | `RuledKpiStrip` | Lặp 4 card KPI rời ở mọi tab | Tạo dải KPI chia vách mảnh responsive 2×2 / 4×1 | `tokens.css` | Thấp |
| **P1** | `dashboard/frontend/src/components/ui/EmptyState.tsx` *(Mới)* | `EmptyState` | Bảng lọc rỗng chỉ hiện bảng trống | Tạo EmptyState chuẩn có nút reset filter | `tokens.css` | Thấp |
| **P1** | `dashboard/frontend/src/components/ui/SegmentedControl.tsx` *(Mới)* | `SegmentedControl` | Nút segment lặp lại, viền Light mode mờ | Chuẩn hóa 1 component tái sử dụng | `tokens.css` | Thấp |
| **P1** | `dashboard/frontend/src/features/predictor/ScoreMatrixHeatmap.tsx` | `ScoreMatrixHeatmap` | Chữ tối trên ô đậm Light mode; thiếu legend; tick trục thừa | Dynamic text color per-cell; bật `visualMap`; ẩn `axisTick` | `chartTheme.ts` | Thấp |
| **P1** | `dashboard/frontend/src/features/evaluation/HypothesisForestChart.tsx` | `HypothesisForestChart` | `H1` nén nát `H2–H10`; trục X sát mép dưới; nested scroll bảng | Toggle zoom `H2–H10` vs `All` + callout `H1`; tăng `grid.bottom` | `SegmentedControl.tsx`, `chartTheme.ts` | Trung bình |
| **P1** | `dashboard/frontend/src/features/evaluation/EvaluationView.tsx` | `EvaluationView` | Card 3 ghi nhầm `MAE / RMSE`; thiếu `PageHeader` | Sửa title thành `MAE bàn thắng (Nhà / Khách)`; dùng `PageHeader` & `RuledKpiStrip` | `PageHeader.tsx`, `RuledKpiStrip.tsx` | Thấp |
| **P1** | `dashboard/frontend/src/features/evaluation/TestPredictionsTable.tsx` | `TestPredictionsTable` | `uppercase` biến `λ` thành `Λ`; thiếu EmptyState | Thêm `normal-case` cho `λ`; tích hợp `EmptyState` | `EmptyState.tsx` | Thấp |
| **P1** | `dashboard/frontend/src/features/predictor/PredictorView.tsx` | `PredictorView` | 3-model row gãy dòng Mobile; slider hardcoded | Sửa grid/nowrap cho 3-model row; dùng `.lab-range`; dùng `PageHeader` + `RuledKpiStrip` | `PageHeader.tsx`, `RuledKpiStrip.tsx`, `globals.css` | Thấp |
| **P1** | `dashboard/frontend/src/features/pipeline/DataQualityView.tsx` | `DataQualityView` | Hiển thị raw `[]`, `{}`, dict string & tiếng Anh thô | Tích hợp formatter tiếng Việt + disclosure raw JSON; `PageHeader` & `RuledKpiStrip` | `PageHeader.tsx`, `RuledKpiStrip.tsx`, `EmptyState.tsx` | Thấp |
| **P2** | `dashboard/frontend/src/app/page.tsx` & `stores/useDashboardStore.ts` | `HomePage` & Store | Chưa đồng bộ URL `?tab=` & `?season=` | Sync query URL + `<Suspense>` an toàn; keyboard Alt/Tab hỗ trợ | `AppHeader.tsx` | Trung bình |
| **P2** | `dashboard/frontend/src/features/overview/StandingsTable.tsx` | `StandingsTable` | Cuộn ngang Mobile thiếu sticky `#`/`CLB`; thiếu `EmptyState` | Sticky 2 cột đầu trên `<768px`; thêm `EmptyState` & nút reset | `EmptyState.tsx`, `SegmentedControl.tsx` | Thấp |
| **P2** | `dashboard/frontend/src/features/overview/SeasonRaceChart.tsx` | `SeasonRaceChart` | Đường trùng nhau đầu mùa khó phân biệt | Làm mờ nhẹ series nền khi focus 1 CLB; dùng `SegmentedControl` | `SegmentedControl.tsx` | Thấp |
| **P2** | `dashboard/frontend/src/components/ui/LoadingSkeleton.tsx` & `Badge.tsx` | `LoadingSkeleton`, `Badge` | Skeleton 3 thanh giống nhau ở mọi tab | Thêm `variant` theo bố cục tab; `Badge` thêm `size` | `tokens.css` | Thấp |
| **P2** | `dashboard/frontend/src/components/charts/chartTheme.ts` | `chartTheme` | Chưa tập trung hóa palette series & contrast helper | Bổ sung `SERIES_PALETTE` và `getContrastText()` | Không | Thấp |
| **P3** | `dashboard/frontend/src/features/network/NetworkView.tsx` & `overview/LeagueOverviewView.tsx` | Wrapper Views | Tích hợp `PageHeader` & `RuledKpiStrip` | Thay 4 `KpiCard` lặp lại bằng `RuledKpiStrip` + `PageHeader` | `PageHeader.tsx`, `RuledKpiStrip.tsx` | Thấp |
| **P3** | `dashboard/frontend/src/features/evaluation/ModelComparisonChart.tsx` | `ModelComparisonChart` | Tách logic `SegmentedControl`, highlight tốt hơn M3 vs Bookmaker | Dùng `SegmentedControl` và markLine tham chiếu Bookmaker | `SegmentedControl.tsx` | Thấp |

**Ghi chú tách/gộp & phạm vi ảnh hưởng:**
- Không xóa file đang chạy nào. `KpiCard.tsx` vẫn giữ lại cho trường hợp cần card đơn lẻ.
- Sửa `tokens.css`, `workspace.css`, `chartTheme.ts` và `AppHeader.tsx` ảnh hưởng toàn bộ 5 tab nên cần kiểm tra hồi quy đủ cả 5 tab ở Dark + Light mode sau khi sửa.

---

## 10. New Files / Modified Files / Files to Preserve

| Nhóm | Danh sách file cụ thể | Ghi chú |
| :--- | :--- | :--- |
| **New Files (Tạo mới — 4 file)** | • `dashboard/frontend/src/components/layout/PageHeader.tsx`<br>• `dashboard/frontend/src/components/ui/RuledKpiStrip.tsx`<br>• `dashboard/frontend/src/components/ui/EmptyState.tsx`<br>• `dashboard/frontend/src/components/ui/SegmentedControl.tsx` | Chỉ tạo các primitive thực sự được dùng từ 2–5 tab; không tạo abstraction thừa. |
| **Modified Files (Chỉnh sửa — 22 file)** | • Styles & Theme: `src/styles/tokens.css`, `src/styles/workspace.css`, `src/app/globals.css`, `src/components/charts/chartTheme.ts`<br>• Shell & UI: `src/app/page.tsx`, `src/stores/useDashboardStore.ts`, `src/components/layout/AppHeader.tsx`, `src/components/ui/Badge.tsx`, `src/components/ui/LoadingSkeleton.tsx`<br>• Features: `PredictorView.tsx`, `ScoreMatrixHeatmap.tsx`, `MatchupFeatureRadar.tsx`, `LeagueOverviewView.tsx`, `SeasonRaceChart.tsx`, `StandingsTable.tsx`, `HistoricalEdaCharts.tsx`, `EvaluationView.tsx`, `ModelComparisonChart.tsx`, `HypothesisForestChart.tsx`, `CalibrationConfusionPanel.tsx`, `TestPredictionsTable.tsx`, `NetworkView.tsx`, `ClubNetworkGraph.tsx`, `PageRankComparisonChart.tsx`, `DataQualityView.tsx` | Chỉnh sửa thuần UI/UX, layout, ECharts config và accessibility; giữ nguyên type & API payloads. |
| **Files to Preserve (Giữ nguyên 100%)** | • Toàn bộ `dashboard/backend/**` (FastAPI, services, schemas, store)<br>• `dashboard/frontend/src/app/api/[...path]/route.ts`<br>• `dashboard/frontend/src/types/forecast.ts`<br>• `dashboard/frontend/src/lib/api.ts`, `clubs.ts`, `cn.ts`<br>• `dashboard/frontend/src/providers/QueryProvider.tsx`<br>• `dashboard/frontend/src/components/charts/EChartBase.tsx` (chỉ đọc, không cần sửa nếu giữ nguyên prop)<br>• Toàn bộ code ngoài thư mục `dashboard/` (`clean/`, `modeling/`, `link_analysis/`, `run_pipeline.py`) | Đảm bảo không phá API contract, không ảnh hưởng nhánh `Integration_Final`. |

---

## 11. Implementation Dependencies

```mermaid
flowchart TD
    T1["Wave 1 (P1): tokens.css, workspace.css, globals.css, chartTheme.ts"] --> T2["Wave 2 (P1): PageHeader, RuledKpiStrip, EmptyState, SegmentedControl, Badge, LoadingSkeleton"]
    T2 --> T3["Wave 3 (P0): AppHeader + URL Sync (page.tsx, useDashboardStore.ts)"]
    T1 --> T4["Wave 3 (P0): Chart & Logic Fixes (MatchupFeatureRadar, CalibrationConfusion, HistoricalEda, ClubNetworkGraph, PageRankComparison)"]
    T2 --> T5["Wave 4 (P1): View Polish (PredictorView, ScoreMatrixHeatmap, HypothesisForest, EvaluationView, TestPredictionsTable, DataQualityView)"]
    T2 --> T6["Wave 5 (P2/P3): StandingsTable sticky, SeasonRaceChart, LeagueOverviewView, NetworkView, ModelComparisonChart"]
    T3 --> T7["Wave 6: tsc + lint + next build + 30-screen Visual Regression Test"]
    T4 --> T7
    T5 --> T7
    T6 --> T7
```

**Thứ tự triển khai khuyến nghị:** Làm tuần tự từ Wave 1 (Tokens & Chart helpers) → Wave 2 (4 UI primitives) → Wave 3 (các lỗi P0 gây sai dữ liệu & vỡ Mobile) → Wave 4 & 5 (đồng bộ 5 trang) → Wave 6 (Verify 30 tổ hợp màn hình).

---

## 12. Risk Assessment

| Rủi ro | Mức độ | Khả năng | Biện pháp giảm thiểu |
| :--- | :---: | :---: | :--- |
| Sửa CSS trong `workspace.css` / `tokens.css` làm lệch layout một tab khác hoặc hỏng chế độ Sáng | Trung bình | Trung bình | Kiểm tra đồng thời cả 5 tab ở cả Dark và Light mode sau Wave 1 & Wave 3. |
| Thêm `useSearchParams()` trong `page.tsx` gây lỗi Next.js 16 static prerender (`missing suspense boundary`) | Cao | Cao | Bọc phần đọc `useSearchParams()` trong `<Suspense>` hoặc dùng `window.location.search` an toàn trong `useEffect` + `history.replaceState`. |
| Thay đổi ECharts `grid` trên Desktop làm chật biểu đồ trên Mobile `390px` | Trung bình | Trung bình | Dùng hook/đo kích thước nhỏ hoặc truyền prop responsive (`compact`) dựa theo `matchMedia("(max-width: 640px)")`. |
| Thay đổi `ClubNetworkGraph` repulsion làm 46 nút bị đẩy ra ngoài khung nhìn ở `Lực đẩy` | Thấp | Trung bình | Giữ `roam: true` và tinh chỉnh `gravity: 0.14` cân bằng với `repulsion: 420`. |
| Bổ sung UI wrapper lạm dụng render lại `EChartBase` | Thấp | Thấp | Luôn bọc ECharts `option` trong `useMemo` và giữ `EChartBase` tách biệt khỏi state hover nhỏ không liên quan. |

---

## 13. Responsive & Accessibility Plan

### Breakpoints Chuẩn Hóa
- **`≥ 1280px` (Desktop):** Max-width `1460px`, padding `32px`, header 1 hàng, 2 cột cân đối cho grid phân tích, `RuledKpiStrip` 4 cột ngang.
- **`768px – 1279px` (Tablet):** Header 2 hàng — hàng 1 Brand + Context/Theme/QA; hàng 2 thanh 5 tab **wrapped flex / 5 ô đều không scroll ngang**. Grid phân tích chuyển 1 cột (`xl:grid-cols-2`), `RuledKpiStrip` 2×2.
- **`≤ 640px` (Mobile `390px`):** Padding `16px`, thanh tab dạng compact pill 2 hàng hoặc segmented wrap hiển thị trọn chữ tiếng Việt không bị cắt (`Dự đoán`, `Giải đấu`, `Đánh giá`, `Mạng lưới`, `Dữ liệu & QA`). Match log dùng card 2 dòng; bảng rộng có sticky 2 cột đầu (`#`, `CLB`).

### Accessibility (WCAG 2.1 AA)
1. **Tương phản chữ/nền (≥ 4.5:1):** Sửa chữ ô đậm Heatmap 7×7 & Confusion Matrix sang `#FFFFFF` trên nền đậm; tăng độ đậm cạnh mạng lưới Light mode (`#94A3B8`).
2. **Không dùng màu làm tín hiệu duy nhất:** Kết quả `Thắng/Hòa/Thua`, verdict giả thuyết (`Ủng hộ`/`Bác bỏ`), và hạng mục QA (`Đạt`/`Lỗi`) luôn đi kèm chữ/ký hiệu (`T/H/B`, icon check/warning) bên cạnh màu sắc.
3. **Bàn phím & Screen Reader:**
   - Thanh điều hướng tab dùng `role="tablist"`, `role="tab"`, `aria-selected`, hỗ trợ phím `ArrowLeft` / `ArrowRight` / `Home` / `End`.
   - Mọi `<button>` icon-only (`Swap`, `Theme toggle`) có `aria-label` rõ ràng; `EChartBase` giữ `role="img"` + `aria-label`.
   - Touch target các nút lọc, pill và pagination tối thiểu `32px–36px` chiều cao.
   - Tôn trọng `@media (prefers-reduced-motion: reduce)` đã có sẵn.

---

## 14. Testing & Validation Checklist

1. **Kiểm tra tĩnh & Build:**
   - `npm run lint` → 0 error, 0 warning.
   - `npx tsc --noEmit` → 0 lỗi TypeScript strict.
   - `npm run build` → Next.js production build thành công.
2. **Ma trận kiểm tra trực quan 30 màn hình (5 Tabs × 2 Themes × 3 Viewports):**
   - **Desktop `1440×900` (Dark + Light):** Không có nhãn trục đè legend, không cắt chữ `Thực tế`, `Thứ hạng #1` dài hơn `#2`, Heatmap 7×7 chữ đọc rõ trên ô đậm, Network `Vòng tròn` không cắt tên dưới, `Lực đẩy` không chồng nhãn, `H2–H10` đọc rõ trên Forest plot.
   - **Tablet `768×1024` (Dark + Light):** Toàn bộ 5 tab trên Header nhìn thấy đủ, không có thanh cuộn ngang trên Header.
   - **Mobile `390×844` (Dark + Light):** `document.documentElement.scrollWidth <= window.innerWidth`; H2H badges không tràn viền; `Hồ sơ CLB` hiện đầy đủ tên đối thủ; EDA legend không đụng trục Y.
3. **Kiểm tra tương tác & URL:**
   - Chuyển qua 5 tab → URL cập nhật `?tab=...`; nhấn Reload (F5) giữ đúng tab & mùa đang chọn.
   - Chọn What-If `Δ Elo` → số `λ` và xác suất cập nhật mượt; nhấn `Đặt lại 0` trở về chính xác giá trị gốc.
   - Tìm kiếm chuỗi không tồn tại trong `StandingsTable` và `TestPredictionsTable` → hiện `EmptyState` + bấm `Đặt lại` khôi phục bảng.
   - Kiểm tra 0 console errors và 0 failed HTTP requests.

---

## 15. Prioritized Implementation Roadmap

| Giai đoạn | Phạm vi | Tiêu chí hoàn thành (Exit Criteria) |
| :--- | :--- | :--- |
| **Phase 1 — P0 Critical (Sửa lỗi dữ liệu & vỡ Mobile/Charts)** | `MatchupFeatureRadar`, `CalibrationConfusionPanel`, `HistoricalEdaCharts`, `ClubNetworkGraph`, `PageRankComparisonChart`, `AppHeader` | Hết 100% lỗi cắt nhãn, đè chữ, đảo ngược thanh hạng, vỡ layout 390px và tràn nav 768px/390px. |
| **Phase 2 — P1 High Impact (Design System & Visual Hierarchy)** | `tokens.css`, `workspace.css`, `PageHeader`, `RuledKpiStrip`, `EmptyState`, `SegmentedControl`, `ScoreMatrixHeatmap`, `HypothesisForestChart`, `EvaluationView`, `TestPredictionsTable`, `PredictorView`, `DataQualityView` | Toàn bộ 5 tab dùng chung hệ `PageHeader + RuledKpiStrip`, Light mode tương phản đạt AA, Forest H2–H10 đọc rõ, QA không còn `[]`/`{}` thô. |
| **Phase 3 — P2 Enhancement (URL Sync & Interaction Polish)** | `page.tsx`, `useDashboardStore.ts`, `StandingsTable`, `SeasonRaceChart`, `LoadingSkeleton`, `Badge`, `chartTheme` | Deep-link URL `?tab=&season=` hoạt động; keyboard tablist mượt; sticky column trên Mobile BXH. |
| **Phase 4 — P3 Optional (Tinh chỉnh hoàn thiện)** | `LeagueOverviewView`, `NetworkView`, `ModelComparisonChart` | Đồng nhất 100% micro-interactions và markLine tham chiếu Bookmaker. |

---

## 16. Final Recommendations

1. **Giữ nguyên ranh giới Backend/Frontend:** Backend FastAPI (`:8005`) và schema dữ liệu đã chuẩn và chạy nhanh (`200 OK` mọi endpoint). Toàn bộ công việc redesign nên thực hiện thuần trong `dashboard/frontend/src/`, không sửa API contracts để đảm bảo zero-regression.
2. **Đóng gói các sửa lỗi P0 trước khi làm đẹp:** Các lỗi như đảo ngược thanh `Thứ hạng #1 vs #2`, cắt chữ `Thực tế`, hay đè chữ trên `Reliability` / `PageRank` ảnh hưởng trực tiếp tới uy tín học thuật của đồ án KHDL Nhóm 5 — cần ưu tiên xử lý dứt điểm ở bước đầu tiên.
3. **Kiểm chứng chéo Dark & Light mode liên tục:** Nếu thuyết trình trên máy chiếu lớp học, Light mode sẽ thường được sử dụng; hãy đảm bảo kiểm tra kỹ tương phản chữ trong Heatmap 7×7, Confusion Matrix và độ rõ cạnh Network ở Light mode trước khi chốt bản cuối.
