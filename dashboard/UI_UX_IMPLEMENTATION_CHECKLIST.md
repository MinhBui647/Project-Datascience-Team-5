# UI/UX Implementation Checklist V2 — EPL Forecast Lab (`dashboard/`)

Danh sách triển khai đồng bộ theo 20 quyết định đã thống nhất: **Dual Persona (`Phổ thông | Chuyên sâu KHDL`)**, **3 Tab chính + 3 Sub-tab**, **Storytelling 3 Case Study**, **Zero-Jank Smoothness**, **1-Click Drill-Downs**, và **Sửa triệt để lỗi P0/P1**.

> **Ràng buộc:** Giữ nguyên 100% `dashboard/backend/**`, `src/app/api/[...path]/route.ts`, `src/types/forecast.ts`, `src/lib/api.ts`, và toàn bộ file ngoài `dashboard/`.

---

## Wave 1 — Nền tảng Design Tokens, Smooth CSS, Store & Helpers (`B1`)

### `UI-01` — Nâng cấp Tokens, Custom Slider, Motion Transitions & Responsive 3-Tab CSS
- **Mục tiêu:** Thêm bề mặt `--bg-elevated`, slider `.lab-range`, `.lab-fade-in`, `.lab-top-progress` và nav 3-tab không tràn trên Tablet/Mobile.
- **File cần sửa:** `dashboard/frontend/src/styles/tokens.css`, `dashboard/frontend/src/styles/workspace.css`, `dashboard/frontend/src/app/globals.css`
- **Priority:** `P0`
- **Acceptance Criteria:**
  - [ ] Segment buttons có viền rõ ở cả Dark & Light mode.
  - [ ] `.lab-fade-in` tôn trọng `@media (prefers-reduced-motion: reduce)`.
  - [ ] Nav 3-tab trên `<1024px` không tạo thanh cuộn ngang.

### `UI-02` — Mở rộng Store (`useDashboardStore.ts`) cho Dual Persona, Story Mode & Drill-downs
- **Mục tiêu:** Lưu `audienceMode` (`general` | `expert`), `activeTab` (`predict` | `overview` | `lab`), `labSubTab` (`performance` | `network` | `qa`), matchup state, `storyState`, và các action chuyển tab 1-click.
- **File cần sửa:** `dashboard/frontend/src/stores/useDashboardStore.ts`
- **Priority:** `P0`
- **Acceptance Criteria:**
  - [ ] `predictWithClub`, `inspectMatchup`, `inspectClubHistory` nhảy đúng tab + cặp đấu + mùa chỉ bằng 1 click.

### `UI-03` — Tạo `chartTheme.ts` contrast helper & `src/lib/briefing.ts`
- **Mục tiêu:** Thêm `getHeatmapLabelColor()` cho Heatmap/Confusion Matrix và `buildMatchBriefing()` + `formatQaCheck()` để dịch thuật ngữ toán học sang ngôn ngữ bóng đá đời thường.
- **File cần sửa / tạo mới:** `dashboard/frontend/src/components/charts/chartTheme.ts`, `dashboard/frontend/src/lib/briefing.ts` *(Mới)*
- **Priority:** `P0`
- **Acceptance Criteria:**
  - [ ] `buildMatchBriefing` sinh headline, Top 3 lý do, gợi ý Fantasy và bản tin copyable tiếng Việt chuẩn.
  - [ ] `formatQaCheck` loại bỏ chuỗi `[]` / `{}` thô trên UI.

---

## Wave 2 — UI Primitives, Header & StoryStepper (`B2`)

### `UI-04` — Tạo 6 Primitives dùng chung (`AnimatedNumber`, `TermHelp`, `RuledKpiStrip`, `SegmentedControl`, `EmptyState`, `PageHeader`)
- **Mục tiêu:** Đồng nhất cấu trúc thị giác, lướt số mượt mà và giải thích thuật ngữ thân thiện qua `(?)`.
- **File cần tạo mới:**
  - `dashboard/frontend/src/components/ui/AnimatedNumber.tsx`
  - `dashboard/frontend/src/components/ui/TermHelp.tsx`
  - `dashboard/frontend/src/components/ui/RuledKpiStrip.tsx`
  - `dashboard/frontend/src/components/ui/SegmentedControl.tsx`
  - `dashboard/frontend/src/components/ui/EmptyState.tsx`
  - `dashboard/frontend/src/components/layout/PageHeader.tsx`
- **File cần sửa:** `dashboard/frontend/src/components/ui/Badge.tsx`, `dashboard/frontend/src/components/ui/LoadingSkeleton.tsx`
- **Priority:** `P1`
- **Acceptance Criteria:**
  - [ ] `AnimatedNumber` nội suy số mượt trong 220ms.
  - [ ] `TermHelp` giải thích rõ `elo`, `xg`, `score_matrix`, `log_loss`, `calibration`, `network`.

### `UI-05` — Redesign `AppHeader.tsx` (3 Tabs, Dual Persona Toggle, Story Button, Context Season) & `StoryStepper.tsx`
- **Mục tiêu:** Thu gọn thành 3 tab, thêm nút `Phổ thông | Chuyên sâu KHDL`, nút `Kể chuyện`, ẩn selector Mùa khi ở Tab 3, và hỗ trợ 3 câu chuyện dẫn dắt 4 bước.
- **File cần sửa / tạo mới:** `dashboard/frontend/src/components/layout/AppHeader.tsx`, `dashboard/frontend/src/components/layout/StoryStepper.tsx` *(Mới)*
- **Priority:** `P0`
- **Acceptance Criteria:**
  - [ ] Hỗ trợ `role="tablist"` / `role="tab"` + phím mũi tên Trái/Phải.
  - [ ] Tablet `768px` và Mobile `390px` hiển thị đủ 3 tab không bị cắt chữ.
  - [ ] Bấm `Kể chuyện` mở thanh dẫn 4 bước với 3 Case Study hoạt động trơn tru.

---

## Wave 3 — Nâng cấp Tab 1 (`Soi kèo & Dự đoán`) (`B3`)

### `UI-06` — Nâng cấp `PredictorView.tsx` (Trận cầu tâm điểm, What-If mượt & Nhận định ứng dụng)
- **Mục tiêu:** Thêm dải trận cầu tâm điểm có 2 crest, 3 kịch bản What-If nhanh 1-click, debounce 120ms + `keepPreviousData` (không nháy skeleton), so sánh `Trước → Sau` trực tiếp, khối Nhận định AI + 3 lý do + Gợi ý Fantasy + nút Sao chép nhận định.
- **File cần sửa:** `dashboard/frontend/src/features/predictor/PredictorView.tsx`
- **Priority:** `P0`
- **Acceptance Criteria:**
  - [ ] Kéo thanh trượt What-If hoặc đổi đội không bao giờ nháy trắng thành skeleton.
  - [ ] Nút `Sao chép nhận định trận đấu` copy thành công và hiện phản hồi `Đã sao chép`.
  - [ ] Trên Mobile `390px`, tỷ lệ 3 mô hình không bị ngắt dòng giữa chừng.

### `UI-07` — Sửa Heatmap 7×7 (`ScoreMatrixHeatmap.tsx`) & Thanh hạng + H2H (`MatchupFeatureRadar.tsx`)
- **Mục tiêu:** Đưa Top 6 tỷ số lên trước ở chế độ Phổ thông, sửa tương phản chữ trắng trên ô đậm Light mode, bật `visualMap` legend; sửa thanh `Thứ hạng` ngược (`#1 > #2`), đặt crest 2 đội trong H2H và bọc badge Mobile.
- **File cần sửa:** `dashboard/frontend/src/features/predictor/ScoreMatrixHeatmap.tsx`, `dashboard/frontend/src/features/predictor/MatchupFeatureRadar.tsx`
- **Priority:** `P0`
- **Acceptance Criteria:**
  - [ ] `#1` có thanh dài hơn `#2` trong `Thứ hạng mùa giải`.
  - [ ] Chữ `12.6%`, `9.5%`, `8.9%` trong Light mode có màu trắng sắc nét.
  - [ ] Danh sách H2H hiển thị logo cho cả 2 đội và không tràn mép phải ở `390px`.

---

## Wave 4 — Nâng cấp Tab 2 (`Toàn cảnh mùa giải & CLB`) (`B4`)

### `UI-08` — Nâng cấp `LeagueOverviewView.tsx`, `SeasonRaceChart.tsx`, `StandingsTable.tsx` & `HistoricalEdaCharts.tsx`
- **Mục tiêu:** Dùng `PageHeader + RuledKpiStrip`, làm mờ đường nền ở `SeasonRaceChart`, sticky 2 cột đầu BXH trên Mobile + nút `Dự đoán →`, sửa màu swatch legend EDA + chống đụng trục `60%`, sửa vỡ tên đối thủ `v..` trong `Hồ sơ CLB` Mobile và thêm nút `Dự đoán trận với đội này →`.
- **File cần sửa:**
  - `dashboard/frontend/src/features/overview/LeagueOverviewView.tsx`
  - `dashboard/frontend/src/features/overview/SeasonRaceChart.tsx`
  - `dashboard/frontend/src/features/overview/StandingsTable.tsx`
  - `dashboard/frontend/src/features/overview/HistoricalEdaCharts.tsx`
- **Priority:** `P0`
- **Acceptance Criteria:**
  - [ ] Swatch legend bar EDA có màu xanh ngọc khớp cột dương + đánh dấu mốc `2020/21 COVID`.
  - [ ] Trên `390px`, tên đối thủ trong `Hồ sơ CLB` hiển thị trọn vẹn, không còn `v..`.
  - [ ] Bấm `Dự đoán →` từ BXH hoặc Hồ sơ CLB nhảy sang Tab 1 với đúng đội đang chọn.

---

## Wave 5 — Xây dựng Tab 3 (`Độ tin cậy AI & Góc KHDL`) & Sửa toàn bộ lỗi Biểu đồ (`B5` + `B6`)

### `UI-09` — Tạo `AnalyticsLabView.tsx` & Sửa lỗi Tab con `Hiệu năng & Địa chấn`
- **Mục tiêu:** Tổ chức 3 sub-tabs mượt mà; sửa tiêu đề `MAE bàn thắng (Nhà / Khách)`, sửa `yAxis.name` đụng legend ở Reliability, sửa cắt chữ `Thực tế` ở Confusion Matrix, sửa `Λ` thành `λ`, thêm nút `Mổ xẻ →` nhảy sang Tab 1 và `markLine` Bookmaker.
- **File cần tạo mới / sửa:**
  - `dashboard/frontend/src/features/lab/AnalyticsLabView.tsx` *(Mới)*
  - `dashboard/frontend/src/features/evaluation/EvaluationView.tsx`
  - `dashboard/frontend/src/features/evaluation/ModelComparisonChart.tsx`
  - `dashboard/frontend/src/features/evaluation/CalibrationConfusionPanel.tsx`
  - `dashboard/frontend/src/features/evaluation/TestPredictionsTable.tsx`
- **Priority:** `P0`
- **Acceptance Criteria:**
  - [ ] Chữ `Thực tế H/D/A` và `Tần suất thực tế` hiển thị hoàn chỉnh không cắt, không đè.
  - [ ] Cột bảng giữ đúng `λ (H–A)` ở chế độ Chuyên sâu và `Bàn dự kiến` ở chế độ Phổ thông.

### `UI-10` — Sửa Forest `H1–H10`, Network `46 CLB`, Scatter `PageRank` & `DataQualityView`
- **Mục tiêu:** Zoom mặc định `H2–H10` + callout `H1`; thêm bounds & `hideOverlap` cho Network Graph + cạnh đậm hơn ở Light mode + nút `Xem lịch sử 27 mùa →`; sửa `Hạng PageRank` đè số `20`; Việt hóa sạch QA bỏ `[]`/`{}` thô.
- **File cần sửa:**
  - `dashboard/frontend/src/features/evaluation/HypothesisForestChart.tsx`
  - `dashboard/frontend/src/features/network/NetworkView.tsx`
  - `dashboard/frontend/src/features/network/ClubNetworkGraph.tsx`
  - `dashboard/frontend/src/features/network/PageRankComparisonChart.tsx`
  - `dashboard/frontend/src/features/pipeline/DataQualityView.tsx`
- **Priority:** `P0`
- **Acceptance Criteria:**
  - [ ] Không còn cắt nhãn cung dưới ở `Vòng tròn`, không chồng chữ ở `Lực đẩy`, cạnh Light mode rõ ràng.
  - [ ] Không còn `[]` / `{}` thô trong danh mục QA.

### `UI-11` — Kết nối `src/app/page.tsx` với Background Prefetch & Smooth Tab Transitions
- **Mục tiêu:** Prefetch dữ liệu Tab 2 & Tab 3 trong nền, bọc `role="tabpanel"` kèm `.lab-fade-in`.
- **File cần sửa:** `dashboard/frontend/src/app/page.tsx`
- **Priority:** `P1`
- **Acceptance Criteria:**
  - [ ] Chuyển giữa 3 tab chính và 3 sub-tab diễn ra tức thì (0ms chờ sau khi tải trang).

---

## Wave 6 — Kiểm định cuối cùng (`Stage C`)
- **UI-12:** Chạy `npm run lint`, `npx tsc --noEmit`, `npm run build` (0 error, 0 warning), khởi động FastAPI `:8005` + Next.js `:3005`, kiểm tra trực quan qua browser trên Dark/Light, `Phổ thông`/`Chuyên sâu`, `Kể chuyện`, Desktop `1440px`, Tablet `768px`, Mobile `390px`.
