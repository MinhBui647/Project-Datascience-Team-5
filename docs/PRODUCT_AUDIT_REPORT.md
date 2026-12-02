# BÁO CÁO KIỂM TOÁN SẢN PHẨM & ĐÁNH GIÁ CHIẾN LƯỢC (PRODUCT AUDIT REPORT)

**Sản phẩm kiểm toán:** `EPL Forecast Lab · KHDL Nhóm 5` (`dashboard/`)  
**Phạm vi dữ liệu & mô hình:** Giải Ngoại Hạng Anh (EPL) 27 mùa giải (`2000/01 – 2026/27`, 9.870 trận đấu; 840 trận Test `2024/25 – 2026/27`)  
**Môi trường trải nghiệm trực tiếp:** `http://localhost:3005` (Desktop `1440×900`, Tablet `768×1024`, Mobile `390×844`; chế độ Dark & Light)  
**Vai trò thực hiện:** Senior Product Manager — Đánh giá độc lập (Review & Planning Only)  
**Ngày báo cáo:** 02/12/2026  

---

> **Quy ước minh bạch nhận định trong báo cáo:**  
> Mọi nội dung dưới đây phân tách rõ bốn cấp độ thông tin:  
> - **[Quan sát]:** Hành vi, giao diện, văn bản thấy trực tiếp khi dùng ứng dụng trên trình duyệt.  
> - **[Dữ liệu]:** Con số, cấu trúc, logic đọc trực tiếp từ source code, tài liệu hoặc output trong `clean/`.  
> - **[Nhận định]:** Đánh giá chuyên môn về sản phẩm, UX, trực quan hóa dữ liệu và chiến lược.  
> - **[Giả thuyết]:** Ước lượng hành vi hoặc tần suất sử dụng cần kiểm chứng thêm bằng dữ liệu người dùng thực tế.

---

## 1. Executive Summary

### Bối cảnh & Điểm xuất phát
**[Dữ liệu]** `EPL Forecast Lab · KHDL Nhóm 5` là một ứng dụng web hoàn chỉnh về mặt kỹ thuật, kết hợp backend FastAPI (`:8005`, nạp trực tiếp dữ liệu sạch, kết quả phân tích mạng lưới và mô hình `final_models.joblib`) với frontend Next.js 16 + React 19 + Apache ECharts (`:3005`). Theo tài liệu `dashboard/UI_UX_AUDIT_AND_REDESIGN_PLAN.md`, sản phẩm đã trải qua một vòng tái thiết kế V2 nhằm thu gọn từ 5 tab xuống 3 tab chính, bổ sung nút chuyển ngôn ngữ `Phổ thông / Chuyên sâu`, thanh hướng dẫn `Kể chuyện`, nhận định tiếng Việt tự nhiên và các liên kết nhảy chéo giữa các màn hình.

### Đánh giá thẳng thắn
**[Nhận định]** Sản phẩm hiện đạt khoảng **7.5/10 về năng lực kỹ thuật và chiều sâu học thuật**, nhưng mới đạt **5.5–6.0/10 về độ rõ ràng sản phẩm (Product Clarity) và độ tin cậy ngữ nghĩa (Data Trust)**. Dù không gặp lỗi runtime khi thao tác trên trình duyệt, sản phẩm đang tự làm suy yếu giá trị lớn nhất của chính mình bằng hai vấn đề mang tính hệ thống:

1. **Quá tải nhận thức do "nén giao diện" nhưng không "cắt trùng lặp":**  
   **[Quan sát & Dữ liệu]** Khi thu gọn từ 5 tab xuống 3 tab và thêm 6 lớp tính năng V2 (chế độ `Phổ thông/Chuyên sâu`, `Kể chuyện`, `124/124`, `Trận cầu tâm điểm`, `Nhận định nhanh + 3 lý do + Gợi ý Fan & Fantasy`, `Giả lập kịch bản`), đội phát triển hầu như không loại bỏ các khối cũ tương đương. Kết quả là màn hình đầu tiên (`Phân tích & Dự đoán`) có tới **9 điều khiển trên Header + 9 điều khiển chọn trận + 6 khối thông tin xếp chồng trong Hero Card**, nhiều chỉ số bị lặp lại gần như nguyên văn cách nhau vài chục pixel (ví dụ `Gợi ý nhanh cho Fan & Fantasy (FPL)` lặp lại chính 4 thẻ `≥ 3 bàn`, `BTTS`, `Clean Sheet` ngay bên dưới).

2. **Bốn lỗ hổng "tự mâu thuẫn dữ liệu" (`P0 Data Trust Bugs`):**  
   Với một sản phẩm đặt trọng tâm vào độ tin cậy khoa học, những sai lệch sau trực tiếp làm mất niềm tin của cả người dùng phổ thông lẫn chuyên gia:
   - **Lệch thời điểm dữ liệu & rò rỉ tương lai khi xem mùa quá khứ:** Khi bấm `Mổ xẻ →` từ bảng 840 trận Test hoặc bật `Kể chuyện` bước 2 (`2024/25 Manchester City vs Tottenham`), backend (`predictor_service.py`) tính dự đoán bằng **snapshot cuối mùa** thay vì đặc trưng trước trận đấu đó (`74.65%` chủ thắng so với `66.62%` thực tế trong `predictions_test.csv`), đồng thời kéo cả lịch sử đối đầu H2H năm `2026` (`2026-05-10`) vào các mùa quá khứ `2015/16` và `2024/25`.
   - **Nút kịch bản What-If không tạo ra bất kỳ thay đổi nào (`0.0000%`):** Nút `Đôi công rực lửa` (`+40/+40 Elo`, `+0.6/+0.6 xG`) cho kết quả giống hệt dự đoán gốc (`42.94% → 42.94%`, `λ = 1.466–1.228`, `Over 2.5 = 50.5%`) vì mô hình `final_models.joblib` chỉ nhận biến chênh lệch (`elo_diff`, `diff_xg5`), khiến hai mức cộng bằng nhau bị triệt tiêu hoàn toàn.
   - **Kết luận AI mâu thuẫn với `3 lý do chính`:** Ở cặp `Chelsea vs Liverpool`, tiêu đề kết luận *"Chelsea nhỉnh hơn"* (`40.2% vs 32.5%`), nhưng cả 3 lý do liệt kê đều nghiêng về Liverpool hoặc hòa nhau (`Liverpool trội hơn về sức mạnh nền`, `Liverpool đạt phong độ 5 trận tốt hơn`, `Khả năng tạo cơ hội tương đương`) vì `briefing.ts` bỏ sót **lợi thế sân nhà** khỏi danh sách lý do.
   - **Ẩn dữ liệu tạo lỗ hổng & ghép nhãn gây hiểu nhầm:** Bảng khám phá 840 trận hiển thị `Dự đoán: H (1-1)` (ghép kết quả thắng từ M3 với tỷ số hòa cao nhất từ M4), trong khi Tab 3.2 ẩn `H9` và mốc `Bookmaker` tạo bước nhảy khó hiểu `H8 → H10` dù tiêu đề và kịch bản kể chuyện vẫn ghi *"10 giả thuyết H1–H10"*.

### Định hướng cốt lõi đề xuất
**[Nhận định]** Sản phẩm cần ngừng cố nhét toàn bộ đồ án KHDL lên một giao diện hỗn hợp. Thay vào đó, cần tái định vị thành **"Glass-Box EPL Forecast & Analytics Lab"** — phòng thí nghiệm dự đoán xác suất và tỷ số Ngoại Hạng Anh minh bạch bằng tiếng Việt, tổ chức theo **3 tầng Progressive Disclosure**:  
**(1) Dự đoán hành động & mô phỏng trung thực toán học** $\rightarrow$ **(2) Bối cảnh mùa giải & hồ sơ CLB** $\rightarrow$ **(3) Kiểm toán khoa học & bằng chứng thực nghiệm không giấu khuyết điểm**.

---

## 2. Phương pháp đánh giá và phạm vi khảo sát

Cuộc kiểm toán được thực hiện tuần tự qua 4 giai đoạn độc lập để tránh thiên kiến từ tài liệu hoặc mã nguồn:

| Giai đoạn | Phạm vi & Cách thực hiện | Dữ liệu / Bằng chứng thu thập |
| :--- | :--- | :--- |
| **1. Blind Product Experience** | Mở `http://localhost:3005` trên trình duyệt sống trước khi đọc bất kỳ README, tài liệu hay mã nguồn nào. Trải nghiệm dưới góc nhìn người dùng lần đầu ở desktop `1440×900`, tablet `768×1024`, mobile `390×844`; thử toàn bộ tab, sub-tab, theme Sáng/Tối, chế độ `Phổ thông`/`Chuyên sâu`, `Kể chuyện`, What-If, tìm kiếm, sắp xếp, phân trang và nhảy chéo. | Nhật ký quan sát 64 bước tương tác + ảnh chụp màn hình kiểm chứng từ host (`final_step_64.png`). |
| **2. Product & Technical Audit** | Đọc đối chiếu tài liệu hệ thống (`README.md`, `dashboard/README.md`, `dashboard/UI_UX_AUDIT_AND_REDESIGN_PLAN.md`, `dashboard/UI_UX_IMPLEMENTATION_CHECKLIST.md`, `docs/FINAL_INTEGRATION_AND_REPORT.md`, `docs/HANDOVER_TV6_TV8.md`) với mã nguồn Backend (`routes.py`, 4 services), Frontend (`36+` file `src/`) và dữ liệu thực trong `clean/modeling_outputs/`. | Đối chiếu 3 góc nhìn (UI thực tế – Tài liệu – Code) và chạy script đọc chỉ đọc kiểm chứng `final_models.joblib`, `predictions_test.csv`, `predict_matchup()`. |
| **3. UI/UX, Data Viz & Storytelling Audit** | Kiểm tra thứ bậc thông tin, điều hướng, thiết kế tương tác, khả năng đọc trên từng viewport; đánh giá từng biểu đồ/bảng theo 5 tiêu chí; kiểm tra mạch kể chuyện 7 bước với 2 nhóm đối tượng (Không chuyên & Chuyên môn). | Đánh giá chi tiết 11 cụm biểu đồ/bảng và 3 kịch bản trong `StoryStepper.tsx`. |
| **4. Strategy & Competitive Research** | Tìm kiếm thông tin trực tiếp trên Internet về các sản phẩm chuẩn thị trường trong phân tích & dự đoán EPL (Opta Analyst, ClubElo, Understat, FiveThirtyEight SPI, FotMob, FBref, Fantasy Football Hub / FPL Review) để xác định định vị và điểm khác biệt có bằng chứng. | Bảng so sánh 7 chiều và phân tầng 4 mức độ khác biệt thị trường. |

**Giới hạn phạm vi:** Thực hiện đúng nguyên tắc *Review & Planning Only*, không sửa bất kỳ dòng code, cấu hình hay dữ liệu nào, không chạy lại crawler hay pipeline huấn luyện.

---

## 3. Blind Product Experience

### A. Ấn tượng ban đầu (`1440×900` Above-the-Fold)
- **[Quan sát]** Mục đích tổng thể được nhận diện ngay từ màn hình đầu tiên: đây là một công cụ dự đoán kết quả, tỷ số và phân tích trận đấu Ngoại Hạng Anh bằng AI (`Phân tích & Dự đoán Trận đấu`, `Mô hình AI thể thao`, `Gợi ý nhanh cho Fan & Fantasy (FPL)`).
- **[Quan sát]** Điểm khởi đầu khá rõ nhờ dải `Trận cầu tâm điểm` và hai ô chọn `Đội chủ nhà (Home)` / `Đội khách (Away)` đặt ngay đầu trang. Tuy nhiên, mật độ phần tử tương tác ở màn hình đầu tiên rất cao:
  - **Thanh Header dính:** 1 nút thương hiệu + 3 tab chính + 1 dropdown `Mùa` + 4 nút công cụ (`Phổ thông`, `Kể chuyện`, `124/124`, `Sáng`) = **9 nút/điều khiển**.
  - **Thanh điều khiển trận đấu:** `Sao chép nhận định` (1) + 4 nút trận cầu tâm điểm (4) + 2 dropdown chọn đội (2) + nút đổi sân (1) + `Giả lập kịch bản` (1) = **9 điều khiển**.
  - **Khối kết quả đầu tiên:** Hero Card hiển thị đồng thời xác suất Thắng/Hòa/Thua, bàn thắng dự kiến, thanh phân bổ, khối `Nhận định nhanh từ AI`, `3 lý do chính đứng sau dự đoán`, `Gợi ý nhanh cho Fan & Fantasy (FPL)` và hàng 4 thẻ thị trường phụ (`≥ 3 bàn`, `BTTS`, `Clean Sheet` nhà/khách).
- **[Quan sát]** Khi mới mở ứng dụng và khi chuyển quay lại Tab 1, các thẻ dự đoán thoáng hiện hộp skeleton tối trong giây lát trước khi đổ số. Khi đổi cặp đấu nhanh, các con số `%` chạy hiệu ứng tăng giảm chậm hơn một nhịp so với đoạn văn `Nhận định nhanh từ AI` đã cập nhật ngay.
- **[Quan sát]** Ngôn ngữ chủ yếu là tiếng Việt, pha trộn nhiều thuật ngữ tiếng Anh/KHDL (`Home/Away`, `Clean Sheet`, `BTTS`, `xG`, `PPG`, `xG5`, `Log Loss`, `Macro-F1`, `RMSE`, `RPS`, `Big Upset`, `PageRank`). Người xem bóng đá Việt Nam quen thuộc một phần (`Clean Sheet`, `xG`), nhưng bị ngợp khi sang chế độ `Chuyên sâu` hoặc Tab 3.

### B. Khả năng điều hướng
- **[Quan sát]** Cấu trúc toàn cục gồm 3 tab chính (`Phân tích & Dự đoán`, `Toàn cảnh mùa giải & CLB`, `Độ tin cậy AI & Góc KHDL`) và 3 sub-tab trong Tab 3 (`Hiệu năng & Địa chấn`, `Yếu tố quyết định & Bản đồ`, `Sức khỏe dữ liệu 124/124`). Không có footer.
- **[Quan sát]** Các luồng nhảy chéo hoạt động trơn tru: bấm `Dự đoán` từ BXH hoặc Hồ sơ CLB ở Tab 2 mở đúng Tab 1 với CLB đó làm chủ nhà; bấm `Mổ xẻ` ở Tab 3.1 mở Tab 1 với đúng cặp đấu & mùa giải; bấm `Xem lịch sử 27 mùa` ở Tab 3.2 mở Tab 2 với hồ sơ CLB đó.
- **[Quan sát — Điểm vướng điều hướng]:**
  1. **URL không bao giờ thay đổi:** Dù chuyển tab, đổi mùa hay chọn cặp đấu nào, thanh địa chỉ luôn đứng yên ở `http://localhost:3005/`. Không thể dùng nút Back/Forward của trình duyệt hay gửi link trực tiếp tới một trận đấu.
  2. **Nút `124/124` trên Header gây khó hiểu:** Người dùng mới không biết `124/124` là gì cho tới khi bấm vào (nút này lại biến mất ở màn hình `<1024px`).
  3. **Dính trạng thái sub-tab:** Sau khi bấm `124/124` để nhảy vào Tab 3.3, nếu chuyển sang Tab 1 rồi bấm lại tab chính `Độ tin cậy AI & Góc KHDL`, màn hình mở lại Tab 3.3 thay vì mục đầu tiên `Hiệu năng & Địa chấn`.
  4. **Lệch highlight thoáng qua khi chạy `Kể chuyện`:** Khi chuyển bước từ Tab 1 sang Tab 3 trong Story Mode, gạch chân sáng của Tab 1 thoáng giữ lại trong khi nội dung Tab 3 đã hiện ra.
  5. **Thay đổi vùng chọn Mùa trên Header:** Khi ở Tab 1 & 2, bên phải hiển thị dropdown chọn `Mùa`; khi sang Tab 3, dropdown biến thành nhãn tĩnh `27 mùa · 840 Test`.

### C. Khả năng sử dụng & Responsive
- **[Quan sát]** Nút `Sao chép nhận định` không phát sinh bất kỳ phản hồi nào trên giao diện khi bấm trong môi trường kiểm thử (không thông báo thành công, không đổi nhãn/icon, không báo lỗi).
- **[Quan sát]** Trong Header chế độ desktop `2026/27`, chữ `"Mùa"` nằm lệch cao hơn một chút so với `"2026/27"` bên cạnh.
- **[Quan sát]** Ở Tab 2 mùa `2026/27` (mới có 8 vòng đấu), hai nút `10V` và `20V` trong `Đường đua mùa giải` vẫn sáng và bấm được dù không có dữ liệu quá 8 vòng. Khi chuyển nhóm `Top 6` sang `Trụ hạng`, CLB đang chọn (`Liverpool` #4) vẫn bị ghim vào danh sách cùng các đội #15–#19.
- **[Quan sát — Tablet `768×1024`]:** Header xuống 2 dòng còn xem được, nhưng bảng BXH 13 cột rộng `765.5px` đặt trong khung `724px` khiến **cột `Thao tác` / nút `Dự đoán` ngoài cùng bên phải bị cắt**.
- **[Quan sát — Mobile `390×844`]:**
  - Header dính 3 tầng cao khoảng `160px` (~19% chiều cao màn hình), đẩy toàn bộ kết quả dự đoán xuống dưới nếp gấp đầu tiên.
  - Nút `Kể chuyện` trên mobile chỉ còn icon quyển sách, **không có nhãn chữ hay `aria-label`**.
  - Bảng BXH có chiều rộng `765.5px` trong khung `346.4px` (tràn ngang `~419px`), phải kéo ngang rất dài mới thấy cột điểm/thao tác.

### D. Khả năng hiểu nội dung (Góc nhìn người không chuyên)
- **[Quan sát]** Chế độ `Phổ thông` ở Tab 1 giải thích khá thân thiện (`Chủ thắng 68.2%`, `Số bàn dự kiến: 2.07 bàn`, nút `(?)` mở giải thích rõ ràng). Lời giải thích phía trên Ma trận nhầm lẫn ở Tab 3.1 (*"Kết quả Hòa hiếm khi có xác suất cao nhất..."*) thực sự giúp người đọc hiểu vì sao `Hòa (D)` có tỷ lệ trúng `0.0%`.
- **[Quan sát — Những điểm khó hiểu hoặc gây hiểu nhầm nghiêm trọng]:**
  1. **Mâu thuẫn nhận định vs lý do (`Chelsea vs Liverpool`):** Tiêu đề báo *"Chelsea nhỉnh hơn"* (`40.2%` vs `32.5%`), nhưng cả 3 thẻ `3 lý do chính` đều nói Liverpool mạnh hơn/phong độ tốt hơn hoặc ngang nhau. Người dùng không hiểu tại sao AI lại chọn Chelsea.
  2. **Badge `Dự đoán: H (1-1)` ở Tab 3.1:** Trận `Arsenal vs Liverpool (60% / 24% / 17%)` hiện `H (1-1)`. Người dùng phổ thông đọc thành "AI dự đoán Chủ nhà thắng với tỷ số hòa 1-1".
  3. **Đối đầu tương lai xuất hiện trong mùa quá khứ:** Khi xem mùa `2015/16` hoặc `2024/25`, danh sách đối đầu H2H vẫn liệt kê trận ngày `2026-05-10`, trái ngược với lời khẳng định hệ thống không dùng dữ liệu tương lai.
  4. **Nhãn `So với thực tế` trong `Giả lập kịch bản`:** Nằm cạnh kết quả sau khi kéo thanh trượt What-If, khiến người dùng hiểu nhầm đang so sánh với tỷ số trận đấu thật ngoài đời thay vì so với dự đoán gốc của AI.
  5. **Trục & ký hiệu thiếu ngữ cảnh:** Biểu đồ Elo 27 mùa của CLB (`1598–1770`) không có tên trục Y, đơn vị hay chú giải; danh sách giả thuyết nhảy từ `H8` thẳng sang `H10` không thấy `H9`; đồ thị 46 CLB chỉ hiện tên ~10 đội lớn còn ~36 chấm tròn không có nhãn; các thẻ Tab 3 (`1.0118`, `1.0091`, `Uy tín 2.579`, `PPG`, `xG5`, `RPS`) khó tự diễn giải nếu không mở từng nút `(?)`.

### E. Tổng hợp 5 danh mục bắt buộc của Blind Product Experience

| Hạng mục | Nội dung ghi nhận thực tế |
| :--- | :--- |
| **1. Những gì thực sự quan sát được** | 3 tab chính, 3 sub-tab Tab 3, 27 mùa, Dark/Light mode, `Phổ thông`/`Chuyên sâu`, What-If, `Kể chuyện`, lọc/tìm/phân trang và các nút nhảy chéo hoạt động không báo lỗi HTTP/runtime. Cắt cột bảng BXH ở `768px`, tràn bảng `419px` và header `~160px` ở `390px`. Các mâu thuẫn hiển thị: `Chelsea nhỉnh hơn` nhưng 3 lý do nghiêng Liverpool; `H (1-1)`; H2H `2026` trong mùa `2015/16`; thiếu `H9`; `So với thực tế`. |
| **2. Những gì chưa hiểu (trước khi đọc tài liệu)** | Ý nghĩa con số `124/124` trên Header; lý do biến mất `H9` giữa `H8` và `H10`; đơn vị và mốc tham chiếu của trục Y biểu đồ Elo (`1598–1770`); ý nghĩa trực tiếp của `Log Loss 1.0118` hay `Uy tín 2.579` với quyết định bóng đá; tại sao `H` lại đi kèm `(1-1)`. |
| **3. Những gì phải tự suy đoán** | Nút `Sao chép nhận định` có thực sự copy vào clipboard hay không; `So với thực tế` thực chất là so với dự đoán cơ sở; 36 chấm không tên trên bản đồ 46 CLB là các đội ít mùa/ít uy tín phải chọn qua dropdown; bảng BXH bị cắt ở tablet/mobile vẫn có thể kéo ngang được. |
| **4. Thao tác không thực hiện được / phản hồi lỗi** | Không thể điều hướng Back/Forward trình duyệt hoặc copy URL để mở lại đúng trận/tab; nút `Sao chép nhận định` không cho thấy bất kỳ phản hồi nào trên UI khi bấm; nút `Kể chuyện` trên mobile thiếu `aria-label` nhận diện văn bản. |
| **5. Điểm gây khó chịu lớn nhất** | (1) Mâu thuẫn nội tại làm lung lay niềm tin (`Chelsea nhỉnh hơn` + 3 lý do Liverpool, `H (1-1)`, H2H tương lai trong mùa cũ); (2) Không có URL routing; (3) Vỡ bảng BXH ở tablet/mobile & header mobile quá cao; (4) Nút `Sao chép nhận định` im lặng & nút `124/124` tối nghĩa; (5) Quá nhiều lớp thông tin lặp nhau ở màn hình đầu Tab 1. |

---

## 4. Tổng quan chức năng hiện tại & Đối chiếu 3 góc nhìn

### Kiến trúc & Dữ liệu thực tế trong mã nguồn
- **[Dữ liệu]** Backend (`dashboard/backend/app/api/routes.py`) cung cấp 10 endpoint `/api/v1/*`: `healthz`, `meta`, `predict` (`GET`/`POST`), `league/overview`, `league/eda`, `club/detail`, `evaluation/summary`, `evaluation/predictions`, `network/graph`, `qa/report`. Dữ liệu đọc từ `clean/matches.csv` (9.870 trận), `clean/master_features.csv`, `clean/qa_report.json`, `clean/modeling_outputs/*` (`final_models.joblib`, `predictions_test.csv`, `test_metrics.csv`, `hypothesis_tests.csv`, `run_info.json`) và `link_analysis/results/*`.
- **[Dữ liệu]** Frontend (`dashboard/frontend/src/`) sử dụng Next.js 16 + Zustand (`useDashboardStore.ts`) + TanStack Query (`page.tsx` prefetch ngầm Tab 2 & Tab 3) + ECharts (`EChartBase.tsx`).

### Đối chiếu 3 góc nhìn: Trải nghiệm thực tế — Tài liệu — Source Code

| STT | Điểm không nhất quán / Phát hiện | Góc nhìn 1: UI Thực tế | Góc nhìn 2: Tài liệu | Góc nhìn 3: Source Code & Data |
| :-: | :--- | :--- | :--- | :--- |
| **1** | **Trạng thái hoàn thành Dashboard** | Giao diện 3 tab + V2 đầy đủ đang chạy tại `:3005`. | `README.md:18` vẫn ghi `dashboard/` ở trạng thái **`Chờ cập nhật`**; `dashboard/README.md:8-13` vẫn mô tả kiến trúc **5 phân hệ** cũ. | `AppHeader.tsx` & `AnalyticsLabView.tsx` đã chuyển sang cấu trúc **3 tab chính + 3 sub-tab**. |
| **2** | **Dữ liệu snapshot cuối mùa khi `Mổ xẻ` lịch sử** | Story 2 & nút `Mổ xẻ →` nhảy về Tab 1 kèm lời dẫn *"trước giờ bóng lăn AI nghiêng về..."*. | `StoryStepper.tsx:94,113` khẳng định không nhìn trộm dữ liệu tương lai. | `predictor_service.py:76-144` luôn lấy **`tail(5)` cuối mùa** và BXH cuối mùa. Kiểm chứng trực tiếp: trận `2024/25 MCI vs TOT` (`2024-11-23`) trong `predictions_test.csv` là `66.62%`, nhưng UI Tab 1 tính ra **`74.65%`** (+8.03 điểm %). |
| **3** | **Rò rỉ H2H tương lai ở mùa quá khứ** | Chọn mùa `2015/16` hoặc `2024/25` vẫn thấy kết quả đối đầu năm `2026`. | Cam kết hệ thống chống rò rỉ dữ liệu tương lai (`DataQualityView.tsx`). | `predictor_service.py:327-356` lọc `store.matches` toàn bộ 27 mùa không cắt theo `season` hay ngày trận đấu đang xem. |
| **4** | **Kịch bản What-If `Đôi công rực lửa` vô tác dụng (`0.0000%`)** | Kéo `+40/+40 Elo` và `+0.6/+0.6 xG` hoặc bấm `Đôi công rực lửa` nhưng dự đoán đứng im. | `UI_UX_AUDIT_AND_REDESIGN_PLAN.md:32` mô tả có 3 nút 1-click hoạt động với thanh `Trước → Sau`. | `final_models.joblib` dùng `poi_feats` (`elo_diff`, `diff_xg5`, `diff_xga5`, `home_goals_for5`...) và `lr_feats` (`elo_diff`, `diff_points5`...). Cộng đều hai bên làm `diff = 0`. Kiểm chứng: `ARS vs MCI` gốc `42.94%`, `λ = 1.466–1.228`; bấm `Đôi công rực lửa` vẫn ra **`42.94%`, `λ = 1.466–1.228`, `Over 2.5 = 50.5%`**. |
| **5** | **Ẩn `H9` và mốc `Bookmaker` gây thiếu hụt ngữ cảnh** | Biểu đồ so sánh không có nhà cái; giả thuyết nhảy `H8 → H10`. | `dashboard/README.md:3,11` & `HypothesisForestChart.tsx` ghi **"So sánh với mốc nhà cái"** & **"10 giả thuyết H1–H10"**. | `ModelComparisonChart.tsx:40-42` lọc bỏ `bookmaker`, `HypothesisForestChart.tsx:43-47` lọc bỏ `H9` & `bookmaker`, dù `test_metrics.csv` (`0.9955` vs `1.0118`) và `hypothesis_tests.csv` (`H9 delta = +0.0179`) có sẵn dữ liệu. |
| **6** | **Sai lệch chỉ số đoán trúng tỷ số (`8.5%` vs `11.9%`)** | KPI Tab 3.1 hiển thị `Tỷ lệ đoán trúng tỷ số 11.9%`. | `docs/FINAL_INTEGRATION_AND_REPORT.md:148` báo cáo tỷ lệ đoán trúng tỷ số là **`8,5%`**. | `predictions_test.csv` có cả `pred_home_goals/away_goals` (trùng `true_score` **`8.45%`**) và `likeliest_score` từ Dixon–Coles (trùng `true_score` **`11.90%`**); `evaluation_service.py:138` lấy `likeliest_score` nên ra `11.9%`. |
| **7** | **Ghép nhãn M3 với tỷ số M4 (`H (1-1)`)** | Bảng 840 trận Test hiện `H (1-1)` ở nhiều trận (`MUN vs FUL`, `EVE vs BHA`...). | Không có tài liệu nào giải thích việc ghép hai mô hình vào một badge. | `TestPredictionsTable.tsx:192` ghép `r.pred_result` (của M3) với `r.likeliest_score` (của M4), bỏ qua `pred_home_goals`/`pred_away_goals` có sẵn trong CSV. |
| **8** | **Đồng bộ URL không được triển khai** | URL luôn cố định tại `http://localhost:3005/`. | `UI_UX_AUDIT_AND_REDESIGN_PLAN.md:293-294` nêu kế hoạch sync `?tab=...&season=...`. | `page.tsx` và `useDashboardStore.ts` chỉ lưu state trong Zustand RAM / `localStorage`, chưa kết nối URL search params. |
| **9** | **Dữ liệu `season_breakdown` bị bỏ phí** | Tab 3.1 không có bảng hiệu năng tách theo từng mùa Test (`2024/25`, `2025/26`, `2026/27`). | `HANDOVER_TV6_TV8.md:22` yêu cầu phân tích lỗi theo từng mùa Test. | `evaluation_service.py:166-179` đã tính và trả về đầy đủ `season_breakdown`, nhưng Frontend không render. |

---

## 5. Functional Audit — Đánh giá toàn bộ chức năng

Dưới đây là danh sách toàn bộ chức năng theo khu vực. Cột **Tần suất dự kiến** là **[Giả thuyết]** dựa trên kinh nghiệm thiết kế sản phẩm thể thao/dữ liệu vì chưa có telemetry thực tế.

| Khu vực / Chức năng | Giải quyết vấn đề gì? | Đối tượng cần | Mức quan trọng | Tần suất [Giả thuyết] | Trùng lặp? | Nên ở màn chính? | Có thể gộp / đơn giản? | Giá trị mất nếu bỏ | Quyết định |
| :--- | :--- | :--- | :---: | :--- | :--- | :---: | :--- | :--- | :---: |
| **Header: 3 Tab chính** (`AppHeader.tsx`) | Điều hướng 3 mảng: Dự đoán, Giải đấu, Kiểm chứng AI | Cả 2 nhóm | Cao | Mọi phiên | Không | Có | Giữ 3 tab, thu gọn chiều cao mobile | Mất cấu trúc đa tầng | **KEEP** |
| **Header: Chọn `Mùa giải`** | Chuyển ngữ cảnh mùa (`2000/01–2026/27`) | Cả 2 nhóm | Cao | Thường xuyên | Không | Có (Tab 1–2) | Đã ẩn ở Tab 3 (tốt), sửa lệch dọc chữ `"Mùa"` | Không xem được lịch sử 27 mùa | **IMPROVE** |
| **Header: Toggle `Phổ thông / Chuyên sâu`** | Điều chỉnh độ kỹ thuật của ngôn ngữ | Cả 2 nhóm | Cao | 1 lần/phiên | Không | Có | Nâng cấp từ "đổi tên nhãn" sang "ẩn/hiện khối kỹ thuật" | Người mới ngợp hoặc chuyên gia thiếu số liệu | **IMPROVE** |
| **Header: Nút `Kể chuyện` (`StoryStepper`)** | Dẫn dắt 3 câu chuyện mẫu 4 bước | Người mới, giảng viên | Trung bình | Thấp (trình diễn/khám phá) | Không | Có (dạng nút phụ gọn) | Sửa lời bình sai sự thật, thêm `aria-label` mobile | Mất công cụ demo nhanh cho người lần đầu | **IMPROVE** |
| **Header: Nút `124/124` (QA Pill)** | Nhảy nhanh tới mục QA trong Tab 3 | Chuyên gia / giảng viên | Thấp | Rất thấp | Trùng badge ở PageHeader Tab 3 | **Không** | Chuyển vào badge trong Tab 3 hoặc footer | Không mất chức năng, giải phóng 1 nút Header | **DEMOTE** |
| **Header: Toggle `Sáng / Tối`** | Đổi theme phục vụ đọc tối hoặc chiếu slide | Cả 2 nhóm | Trung bình | Thấp | Không | Có | Giữ nguyên | Giảm khả năng chiếu slide hội trường | **KEEP** |
| **Tab 1: `Trận cầu tâm điểm` (4 pills)** | Bắt đầu nhanh với 4 cặp đấu lớn không cần mở dropdown | Người mới, Fan | Cao | Cao | Không | Có | Tự động lấy lịch vòng tới ở bản nâng cấp | Tăng ma sát lúc mới vào trang | **KEEP** |
| **Tab 1: Chọn `Home / Away` & `Swap`** | Tự chọn cặp đấu bất kỳ và đảo sân nhà/khách | Cả 2 nhóm | Cốt lõi | Cao | Không | Có | Giữ nguyên | Mất công năng chính của công cụ dự đoán | **KEEP** |
| **Tab 1: Nút `Sao chép nhận định`** | Chia sẻ nhanh bản tóm tắt trận đấu | Fan, người thuyết trình | Trung bình | Thấp–TB | Không | Có | Thêm fallback `execCommand` + toast thông báo rõ | Không copy nhanh văn bản nhận định | **IMPROVE** |
| **Tab 1: `Giả lập kịch bản` (4 sliders)** | Thử thay đổi phong độ/sức mạnh xem độ nhạy dự đoán | Cả 2 nhóm | Cao | Trung bình | Không | Có (đóng mặc định) | Hiện 2/4 biến triệt tiêu nhau (`Đôi công rực lửa` = 0%); rút gọn thành chênh lệch hoặc mở khóa `goals_for5` | Mất tính tương tác khác biệt của lab | **IMPROVE** |
| **Tab 1: Preset `Đôi công rực lửa`** | Mô phỏng trận nhiều bàn thắng bằng 1 click | Fan, FPL | Thấp | Trung bình | Không | Không (nếu vô tác dụng) | Gỡ bỏ hoặc sửa backend để tăng `home/away_goals_for5` | Không mất gì vì hiện tại thay đổi bằng 0.0% | **REMOVE** |
| **Tab 1: Hero H/D/A % + Stacked Bar + xG** | Trả lời ngay xác suất thắng/hòa/thua & bàn dự kiến | Cả 2 nhóm | Cốt lõi | Mọi phiên | Không | Có | Giữ bố cục chính | Mất giá trị cốt lõi sản phẩm | **KEEP** |
| **Tab 1: `Nhận định nhanh AI` + `3 lý do`** | Giải thích bằng tiếng Việt vì sao AI nghiêng về 1 đội | Người không chuyên | Cao | Mọi phiên | Trùng 7 thanh `So sánh sức mạnh` bên dưới | Có (rút gọn) | Bổ sung **Lợi thế sân nhà** để hết mâu thuẫn với xác suất; gộp số chi tiết xuống bảng bên dưới | Người dùng không hiểu lý do của mô hình | **MERGE** |
| **Tab 1: `Gợi ý Fan & Fantasy (FPL)`** | Dịch xác suất thành lời khuyên Tài/Xỉu, Clean Sheet, rủi ro | Fan, FPL | Trung bình | Cao | **Trùng 100%** với 4 thẻ thị trường ngay dưới | Không (tách rời) | Gộp làm 1 khối duy nhất: 4 thẻ thị trường có nhãn kết luận trực tiếp (ví dụ badge `Mức trung bình`, `ARS sáng hơn`) | Giảm lặp chữ mà vẫn giữ trọn thông tin FPL | **MERGE** |
| **Tab 1: Dải 4 thẻ Thị trường phụ** (`≥3 bàn`, `BTTS`, `CS`) | Cung cấp xác suất dẫn xuất từ ma trận Dixon–Coles | Fan, FPL, chuyên gia | Cao | Cao | Trùng khối FPL ở trên | Có | Kết hợp badge nhận định từ khối FPL vào 4 thẻ này | Mất số liệu phụ trợ thiết thực | **IMPROVE** |
| **Tab 1: `Đối chiếu 3 mô hình` (M3/M4/M7)** | Cho thấy độ đồng thuận giữa LR, Dixon–Coles và Blend | Chuyên gia | Thấp | Thấp | Trùng kết quả Tab 3.1 | **Không** (ở `Phổ thông`) | Ẩn ở `Phổ thông`, chỉ mở trong `Chuyên sâu` hoặc accordion | Người dùng phổ thông đỡ rối bởi 3 dòng % gần giống nhau | **DEMOTE** |
| **Tab 1: `Top 6 tỷ số` & `Heatmap 7×7`** | Xem tỷ số cụ thể khả dĩ nhất và phân phối bàn thắng | Cả 2 nhóm | Cao | Cao | Không | Có | Giữ thứ tự `Phổ thông` ưu tiên Top 6; thêm ký hiệu thắng/hòa/thua | Mất chiều sâu dự đoán tỷ số | **KEEP** |
| **Tab 1: `So sánh sức mạnh` & `H2H 6 trận`** | Xem 7 chỉ số đầu vào và đối đầu lịch sử | Cả 2 nhóm | Cao | Cao | Lặp 3 chỉ số với `3 lý do` | Có | Thêm dòng `Lợi thế sân nhà`, cắt H2H theo ngày/mùa đang xem | Thiếu bằng chứng đối chiếu trước trận | **IMPROVE** |
| **Tab 2: `RuledKpiStrip` mùa giải** | Tóm tắt quy mô số trận, TB bàn, đội đầu bảng, mẫu 27 mùa | Cả 2 nhóm | Trung bình | Trung bình | Nhẹ với BXH | Có | Giữ gọn | Thiếu bức tranh tổng quan đầu trang | **KEEP** |
| **Tab 2: `Đường đua mùa giải` (`SeasonRaceChart`)** | Theo dõi diễn biến điểm/Elo/hiệu số qua từng vòng | Fan, chuyên gia | Cao | Trung bình | Không | Có | Vô hiệu `10V`/`20V` khi `maxRound < 10/20`; tách nhãn CLB ghim ngoài nhóm | Mất biểu đồ kể chuyện phong độ theo vòng | **IMPROVE** |
| **Tab 2: `Bảng xếp hạng EPL` + Tìm/Sắp xếp + `Dự đoán`** | Tra cứu thứ hạng, Elo, xG5, phong độ và nhảy sang Tab 1 | Cả 2 nhóm | Cốt lõi | Cao | Không | Có | Ẩn bớt cột phụ (`T/H/B/PPG`) ở Tablet/Mobile để không cắt nút `Dự đoán` | Mất bảng tra cứu trung tâm | **IMPROVE** |
| **Tab 2: `Xu hướng 27 mùa` (COVID -2.4%)** | Cho thấy xu thế lợi thế sân nhà & biến cố 2020/21 | Chuyên gia, người thích dữ liệu | Trung bình | Thấp | Không | Có (tầng dưới) | Ghi chú rõ mùa `2026/27` mới đá 80 trận (chưa đủ 380 trận) | Mất insight lịch sử giá trị nhất phần EDA | **IMPROVE** |
| **Tab 2: `Hồ sơ CLB` (Elo 27 mùa + Nhật ký trận)** | Xem lịch sử sức mạnh dài hạn và chuỗi trận của 1 CLB | Fan, chuyên gia | Cao | Trung bình | Không | Có (tầng dưới) | Thêm tên trục Y `"Chỉ số sức mạnh (Elo)"` + vạch ngang `1500` | Biểu đồ Elo khó đọc với người mới | **IMPROVE** |
| **Tab 3.1: `KPI Hiệu năng` & `So sánh mô hình`** | Chứng minh AI vượt mốc ngẫu nhiên (`M0`) như thế nào | Chuyên gia, người đánh giá | Cao | Thấp–TB | Không | Có (Tab 3) | Khôi phục tùy chọn xem mốc `Bookmaker (0.9955)`; giải thích lý do chọn M3 dù M4 đạt `1.0091`; hiển thị `season_breakdown` | Không đánh giá được chất lượng mô hình | **IMPROVE** |
| **Tab 3.1: `Calibration` & `Confusion Matrix`** | Kiểm chứng độ trung thực xác suất và giải thích lớp Hòa 0% | Chuyên gia | Cao | Thấp | Không | Có (Tab 3) | Giữ nguyên cấu trúc; thêm tóm tắt 1 câu cho người không chuyên | Mất bằng chứng kiểm định mạnh nhất sản phẩm | **KEEP** |
| **Tab 3.1: `Khám phá 840 trận Test` & `Mổ xẻ →`** | Soi từng trận đúng/sai và các trận Big Upset | Cả 2 nhóm | Cao | Trung bình | Không | Có (Tab 3) | Tách cột `Dự đoán M3` và `Tỷ số cao nhất M4` để bỏ `H (1-1)`; `Mổ xẻ →` phải truyền đúng snapshot trước trận | Mất công cụ kiểm chứng từng trận ("Glass-Box") | **IMPROVE** |
| **Tab 3.2: `Forest Plot H1–H10`** | Trình bày biến nào thực sự giúp mô hình chính xác hơn | Chuyên gia, giảng viên | Cao | Thấp | Không | Có (Tab 3.2) | Hiển thị lại `H9` (hoặc giải thích tách riêng rõ ràng) để không tạo lỗ hổng `H8 → H10` | Mất kết luận khoa học cốt lõi về chọn đặc trưng | **IMPROVE** |
| **Tab 3.2: `Bản đồ 46 CLB` & `PageRank vs BXH`** | Trực quan hóa mạng lưới đối đầu 27 mùa & kiểm định `H10` | Chuyên gia, giảng viên | Trung bình | Thấp | Phục vụ minh họa cho H10 | **Không ở tầng đầu** | Đặt sau Forest Plot H1–H10 như bằng chứng minh họa cho kết luận *"trùng với Elo"* | Mất dấu ấn kỹ thuật Link Analysis của nhóm | **DEMOTE** |
| **Tab 3.3: `Sức khỏe dữ liệu 124/124` & Pipeline 6 bước** | Chứng minh dữ liệu sạch, không rò rỉ, ghi nhận đóng góp nhóm | Giảng viên, người kiểm toán | Trung bình | Rất thấp (1 lần kiểm tra) | Không | **Không** (thu vào tầng QA/Phương pháp) | Giữ làm trang phụ lục kỹ thuật trong Tab 3; gỡ nút tắt `124/124` khỏi Header | Thiếu minh bạch quy trình làm sạch | **DEMOTE** |
| **[Đề xuất] `URL Query Sync`** | Lưu `?tab=&sub=&season=&home=&away=` trên URL | Cả 2 nhóm | **Cao** | Mọi phiên | Không | Hạ tầng | Đồng bộ 2 chiều URL ↔ Zustand | Không chia sẻ được link trận đấu & lỗi nút Back | **ADD** |
| **[Đề xuất] `Chế độ Replay trước trận` cho mùa cũ** | Đọc đúng đặc trưng trước trận từ `master_features.csv` / `predictions_test.csv` khi xem trận đã đá | Cả 2 nhóm | **Cao** | Trung bình | Không | Có (khi `Mổ xẻ` trận cũ) | Phân tách rõ *Xem lại dự đoán trước trận* vs *Giả lập cuối mùa* | Giải quyết triệt để lỗi lệch `66.62% → 74.65%` | **ADD** |
| **[Đề xuất] `Bảng hiệu năng theo mùa Test`** | Hiển thị `season_breakdown` (`2024/25`, `2025/26`, `2026/27`) backend đã tính sẵn | Chuyên gia | Trung bình | Thấp | Không | Có (Tab 3.1) | Dùng dữ liệu API có sẵn từ `evaluation_service.py` | Bỏ phí dữ liệu đã tính để kiểm tra độ ổn định theo mùa | **ADD** |
| **[Đề xuất] `Lịch thi đấu vòng sắp tới` (Chiến lược)** | Tự động nạp các cặp đấu cuối tuần tới thay 4 pill tĩnh | Fan, FPL | Cao (Dài hạn) | Hàng tuần | Thay thế 4 pill tĩnh | Có | Lấy lịch upcoming từ crawler khi có dữ liệu | Sản phẩm thiếu lý do quay lại hàng tuần | **ADD** |

---

## 6. UI/UX & Information Architecture Audit

### 6.1. Đánh giá 4 khía cạnh UI/UX

#### A. Information Hierarchy (Thứ bậc thông tin)
- **[Quan sát & Nhận định]** Dù V2 đã giới thiệu `RuledKpiStrip` và `PageHeader`, Tab 1 (`PredictorView.tsx`) vẫn mắc lỗi **thứ bậc phẳng do nhồi quá nhiều lớp ưu tiên cao cùng lúc**. Ngay phía trên nếp gấp `1440×900`, người dùng phải xử lý đồng thời:
  1. Thanh Header 9 nút;
  2. Dải `Trận cầu tâm điểm` + 2 dropdown + 2 nút hành động (`Sao chép nhận định`, `Giả lập kịch bản`);
  3. Hero Card chứa 3 xác suất lớn + bàn thắng dự kiến + thanh ngang + hộp `Nhận định nhanh` + 3 hộp `Lý do` + 3 hộp `FPL` + 4 thẻ `Thị trường phụ` + 3 dòng `Đối chiếu mô hình`.
- **[Nhận định]** Thông tin chiếm nhiều diện tích thị giác nhưng giá trị gia tăng thấp nhất là khối **`3 hộp FPL`** (vì lặp 100% với 4 thẻ `RuledKpiStrip` ngay dưới) và **`Đối chiếu 3 mô hình`** (3 dãy số gần giống nhau ngay trong Hero Card). Việc chia nhỏ cùng một thông điệp thành 3–4 định dạng trên cùng một màn hình khiến người dùng không biết đâu là điểm nhấn chính.

#### B. Navigation (Điều hướng)
- **[Nhận định]** Việc gom 5 trang thành 3 tab lớn (`Dự đoán` – `Giải đấu & CLB` – `Độ tin cậy AI`) là một quyết định kiến trúc đúng hướng. Tuy nhiên còn 4 điểm gãy:
  1. **Header quá tải điều khiển toàn cục:** 9 thành phần trên 1 thanh khiến nút `124/124` bị mất ở `<1024px`, còn trên mobile `390px` biến thành khối dính cao ~160px.
  2. **Thiếu đồng bộ URL:** Không có `?tab=` và `?season=`, làm vô hiệu nút Back/Forward của trình duyệt.
  3. **Trạng thái sub-tab dính (`useDashboardStore.ts:92-93`):** Bấm `124/124` gọi `setLabSubTab("qa")`, sau đó dù quay về Tab 1 và bấm lại Tab 3 (`setActiveTab("lab")`), người dùng vẫn bị kẹt ở mục QA thay vì về mục mở đầu của Tab 3.
  4. **Không có breadcrumbs / chỉ dấu ngữ cảnh khi nhảy chéo:** Khi bấm `Mổ xẻ →` từ Tab 3.1 sang Tab 1, không có nút *"← Quay lại danh sách Big Upset"* nên người dùng phải tự nhớ đường quay về.

#### C. Interaction Design (Thiết kế tương tác)
- **[Quan sát & Nhận định]**
  - **Ảo giác điều khiển trong What-If:** Có 4 thanh trượt độc lập nhưng 2/4 biến chỉ tham gia qua hiệu số (`elo_diff`, `diff_xg5`). Khi người dùng bấm `Đôi công rực lửa` hoặc tự kéo cả 2 đội tăng ngang nhau, mô hình đứng im hoàn toàn — vi phạm nguyên tắc phản hồi tức thì (*Feedback Principle*).
  - **Thao tác thừa / phản hồi im lặng:** `Sao chép nhận định` không xử lý trường hợp clipboard bị chặn hoặc không có toast toàn cục; trên Tab 2, chọn `10V`/`20V` khi mùa `2026/27` mới đá 8 vòng không bị khóa hay chú thích.
  - **Cần Progressive Disclosure mạnh hơn:** Nút `Phổ thông / Chuyên sâu` hiện chủ yếu đổi chữ (*Elo* $\leftrightarrow$ *Sức mạnh*) chứ chưa ẩn bớt các thành phần thuần học thuật (như 3 dòng mô hình M3/M4/M7, bảng H10, hay raw metric `Log Loss 1.0118` chưa diễn giải).

#### D. Visual Design, Responsive & Accessibility
- **[Quan sát]** Điểm mạnh rõ rệt: bảng màu Obsidian Dark (`#0B1118` / `#121923`) kết hợp Emerald / Amber / Violet sạch sẽ, nhất quán mã màu Chủ nhà / Hòa / Khách xuyên suốt từ thanh xác suất đến biểu đồ Calibration; dùng `JetBrains Mono` + `tabular-nums` giúp cột số thẳng hàng dễ đọc.
- **[Quan sát — Điểm yếu cụ thể]:**
  - **Tablet (`768×1024`) & Mobile (`390×844`):** Bảng BXH `StandingsTable.tsx` có 13 cột (rộng thực tế `765.5px`), bị cắt nút `Dự đoán` bên phải ở `768px` và tràn `419px` ở `390px`.
  - **Accessibility (A11y):** Nút `Kể chuyện` trên `<640px` ẩn `<span>Kể chuyện</span>` bằng `hidden sm:inline` nhưng **quên thêm `aria-label`**, khiến nút chỉ còn icon không có tên truy cập (`button [ref=e318]`). Ngược lại, `role="tablist"` và mũi tên bàn phím trên Desktop đã được làm tốt.
  - **Căn chỉnh nhỏ:** Chữ `"Mùa"` trong `<label>` trên `AppHeader.tsx:104-118` bị lệch cao hơn option `"2026/27"` trong `<select>`; nhãn trục Y biểu đồ Elo CLB bị thiếu.

---

### 6.2. Đề xuất Information Architecture & Cấu trúc giao diện mới

**[Nhận định]** Không cần đập bỏ cấu trúc 3 tab hiện có — 3 tab này đã phân tách đúng 3 nhu cầu: **Dự đoán** – **Bối cảnh** – **Kiểm chứng**. Cần sắp xếp lại **trọng số hiển thị** và áp dụng Progressive Disclosure thật sự:

```mermaid
flowchart TD
    HDR["Header tinh gọn: Brand + 3 Tab + Mua giai (Tab 1-2) + Che do (Pho thong/Chuyen sau) + Sang/Toi"]
    HDR --> T1["Tab 1: Du doan Tran dau (Action Hub)"]
    HDR --> T2["Tab 2: Mua giai & Ho so CLB (Context Hub)"]
    HDR --> T3["Tab 3: Kiem chung AI & Phuong phap (Trust Hub)"]

    T1 --> T1A["Tang 1 - Hero Ket luan: Chon cap dau + Ty le H/D/A + Ban du kien + 1 cau Nhan dinh AI"]
    T1 --> T1B["Tang 2 - Bằng chung & Ung dung: 4 The thi truong (gop FPL) + Top 6 ty so/Heatmap + 7 chi so & H2H"]
    T1 --> T1C["Tang 3 - Mo rong khi can: Gia lap What-If (co tac dong thuc) + Doi chieu M3/M4/M7 (Chuyen sau)"]

    T2 --> T2A["Duong dua theo vong (khoa 10V/20V khi chua du vong)"]
    T2 --> T2B["Bang xep hang EPL (rut gon cot tren Tablet/Mobile, giu nut Du doan)"]
    T2 --> T2C["27 mua EDA (note mua 2026/27 dang da) + Ho so CLB (them truc Y Elo & moc 1500)"]

    T3 --> T3A["3.1 Hieu nang & Dia chan: So sanh mo hinh (bat/tat Bookmaker) + Theo mua Test + Calibration/CM + 840 tran"]
    T3 --> T3B["3.2 Yeu to quyet dinh & Mang luoi: Forest Plot H1-H10 (minh bach H9) -> Ban do 46 CLB minh hoa H10"]
    T3 --> T3C["3.3 Phu luc Du lieu & QA 124/124 (dat trong Tab 3, bo khoi Header chinh)"]
```

#### Bảng so sánh Trước / Sau (Header & Tab 1)

| Khu vực | Hiện tại (Trước) | Đề xuất (Sau) | Lợi ích trực tiếp |
| :--- | :--- | :--- | :--- |
| **Thanh Header** | 9 thành phần (có nút `124/124` tối nghĩa, `Kể chuyện` chiếm chỗ toàn cục) | **6 thành phần:** Brand, 3 Tab, Mùa (Tab 1–2), `Phổ thông / Chuyên sâu`, `Sáng / Tối`, và nút `Hướng dẫn nhanh` (gom Kể chuyện) | Giảm 33% nhiễu Header; giảm chiều cao sticky header trên mobile `390px` từ 3 tầng xuống 2 tầng. |
| **Hero Card Tab 1** | 6 khối xếp chồng (Tỷ lệ + Nhận định + 3 lý do + 3 hộp FPL + 4 thẻ thị trường + 3 dòng mô hình) | **3 khối gọn:** (1) Tỷ lệ H/D/A + Bàn dự kiến + Badge ngữ cảnh; (2) 1 câu Nhận định AI + 3 tag lý do ngắn (có Lợi thế sân nhà); (3) 4 thẻ Thị trường phụ đã tích hợp kết luận FPL | Loại bỏ trùng lặp 100% giữa FPL Tips và 4 thẻ thị trường; đẩy `Đối chiếu 3 mô hình` vào chế độ `Chuyên sâu` hoặc accordion. |
| **Luồng `Mổ xẻ →` trận cũ** | Mở Tab 1 với dữ liệu cuối mùa (`74.65%`) | Mở Tab 1 ở chế độ **Replay trước trận** (dữ liệu đúng ngày đá `66.62%`) kèm pill `← Quay lại 840 trận` | Khôi phục toàn vẹn lời hứa "không nhìn trộm tương lai" và sửa đường quay về bị mất. |

---

## 7. Data Visualization Audit — Đánh giá từng biểu đồ & chỉ số

| # | Biểu đồ / Bảng / Chỉ số | A. Mục đích & Quyết định hỗ trợ | B. Tính phù hợp loại hình | C. Khả năng diễn giải | D. Giá trị phân tích | E. Quyết định & Hành động cụ thể |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **Hero Xác suất H/D/A + Stacked Bar + Bàn dự kiến** (`PredictorView.tsx`) | Trả lời: *Đội nào cửa trên, cách biệt lớn tới đâu, trận có nhiều bàn không?* | Rất phù hợp (3 số lớn + thanh tỷ lệ 100% trực quan ngay). | Tốt về màu sắc, nhưng ở chế độ `Phổ thông` phần chữ `3 lý do` thiếu lợi thế sân nhà. | Cao — là lõi sản phẩm. | **CẢI TIẾN:** Giữ visual chính; đưa lợi thế sân nhà vào giải thích; bỏ lặp với FPL Tips. |
| **2** | **4 Thẻ Thị trường phụ + FPL Tips + 3-Model Strip** (`PredictorView.tsx`) | Hỗ trợ quyết định Tài/Xỉu (≥3 bàn), BTTS, Clean Sheet và kiểm tra độ đồng thuận mô hình. | `RuledKpiStrip` gọn, nhưng xếp ngay dưới khối FPL Tips gây trùng lặp; 3 dòng mô hình thừa với người phổ thông. | Dễ hiểu ở 4 thẻ thị trường; khó hiểu ở 3 dòng `M3/M4/M7` khi ở `Phổ thông`. | Trung bình–Cao cho FPL; thấp cho 3 dòng lặp. | **GỘP & CHUYỂN CẤP PHỤ:** Gộp badge nhận định FPL vào 4 thẻ thị trường; chuyển bảng 3 mô hình vào `Chuyên sâu`. |
| **3** | **Top 6 tỷ số & Heatmap 7×7 Dixon–Coles** (`ScoreMatrixHeatmap.tsx`) | Trả lời: *Tỷ số cụ thể nào dễ xảy ra nhất và phân phối bàn thắng rộng hay hẹp?* | Rất phù hợp: Top 6 cho câu trả lời nhanh, Heatmap 7×7 cho bức tranh toàn phần. | Tốt ở `1440px` và Light/Dark mode (đã có `visualMap` và đổi màu chữ động). | Cao — trực quan hóa rất tốt mô hình Poisson/DC. | **CẢI TIẾN:** Đính chấm màu H/D/A nhỏ trên từng thẻ Top 6 tỷ số để tránh nhầm tỷ số đơn lẻ `1-1` với kết quả chung cuộc. |
| **4** | **7 Thanh so sánh trước trận & H2H 6 trận** (`MatchupFeatureRadar.tsx`) | Giải thích *tại sao* AI ra xác suất đó thông qua 7 đặc trưng và lịch sử gặp nhau. | Thanh đối xứng hai chiều dễ so sánh ưu thế tương đối. | Thanh `Thứ hạng` đã sửa đúng hướng (`#1` dài hơn `#2`), nhưng **lệch với `3 lý do`** khi không có dòng Sân nhà; **H2H rò rỉ trận tương lai `2026`** ở mùa cũ. | Cao cho Feature Comparison; Trung bình cho H2H (do H4 đã chứng minh H2H không thêm giá trị dự báo). | **CẢI TIẾN:** Lọc H2H `date < ngày trận đấu` (hoặc cuối mùa đang chọn); bổ sung dòng chỉ báo *Lợi thế sân nhà*; gộp vai trò giải thích chi tiết với `3 lý do`. |
| **5** | **Đường đua mùa giải (`SeasonRaceChart`)** | Theo dõi cuộc đua vô địch / trụ hạng qua từng vòng đấu. | Multi-line + roster phải (kiểu Polymarket) rất phù hợp và mượt khi rê chuột. | Dễ hiểu; tuy nhiên ở `2026/27` (8 vòng) nút `10V`/`20V` không có tác dụng, và chuyển `Top 6 ↔ Trụ hạng` tự ghim đội cũ gây bất ngờ. | Cao cho kể chuyện mùa giải. | **CẢI TIẾN:** Vô hiệu `10V`/`20V` khi `maxRound < window`; khi đổi cohort nên tự focus vào đội đầu nhóm mới thay vì ghép lẫn. |
| **6** | **Bảng xếp hạng Ngoại Hạng Anh (`StandingsTable`)** | Tra cứu bảng điểm kèm Elo, xG5, phong độ 5 trận và nhảy sang Dự đoán. | Bảng chuẩn thể thao, màu vùng UCL/UEL/Xuống hạng rõ. | Viết tắt `Tr, T, H, B, HS, PPG, xG5` chưa có tooltip chú thích ở header bảng; bị cắt ở `768px` và tràn `419px` ở `390px`. | Cao — xương sống Tab 2. | **CẢI TIẾN:** Ẩn cột thứ yếu (`T, H, B, PPG`) dưới `1024px` để giữ nguyên cột `CLB`, `Điểm`, `Elo`, `Dự đoán`; thêm tooltip chú thích đầu cột. |
| **7** | **Xu hướng 27 mùa giải (`HistoricalEdaCharts`)** | Cho thấy xu hướng dài hạn H%/A% và cú sụt lợi thế sân nhà `-2.4%` mùa COVID. | Kết hợp 2 đường + cột chênh lệch + markPoint COVID rất hợp lý. | Dễ hiểu; cần lưu ý cột `2026/27` mới chỉ có 80 trận (gần 1/5 mùa) dễ bị hiểu nhầm là xu hướng cả mùa. | Cao — tạo ra insight đắt giá nhất phần EDA. | **CẢI TIẾN:** Thêm chú thích nhỏ cho mùa `2026/27* (mới 80 trận)` và giải thích 1 dòng cột thanh màu xanh/đỏ là `Chủ thắng % – Khách thắng %`. |
| **8** | **Biểu đồ Elo 27 mùa CLB (`HistoricalEdaCharts`)** | Theo dõi sức mạnh dài hạn của 1 CLB qua các thời kỳ thăng trầm. | Line + area chart phù hợp chuỗi thời gian. | **Yếu:** Trục Y (`1598–1770`) **không có tên trục, không đơn vị, không mốc trung bình `1500`**, khiến người mới không biết 1700 là cao hay thấp. | Trung bình–Cao nếu có mốc tham chiếu. | **CẢI TIẾN:** Bắt buộc thêm tiêu đề trục Y (`Elo / Sức mạnh`) và đường nét đứt `1500 (TB giải)`. |
| **9** | **KPI Hiệu năng & Biểu đồ So sánh Mô hình (`EvaluationView` + `ModelComparisonChart`)** | Chứng minh chất lượng mô hình AI (`M3`, `M4`, `M7`) so với `M0` và nhà cái. | Bar ngang sắp xếp rõ ràng, `containLabel: true` không cắt chữ. | **Yếu ở `Phổ thông`:** Hiện `1.0118` như con số vô hồn không có thang đo; ẩn mất mốc `Bookmaker (0.9955)`; chưa giải thích vì sao chọn M3 dù M4 đạt `1.0091 / 50.2%`. | Cao với chuyên gia nếu đủ tham chiếu. | **CẢI TIẾN:** Thêm nút bật/tắt `Mốc nhà cái (0.9955)`; ở `Phổ thông` dùng chỉ số dễ hiểu (`Cải thiện so với đoán mò M0` hoặc Accuracy) kèm tooltip giải thích; thêm bảng `season_breakdown` đã có từ backend. |
| **10** | **Calibration Curve + Confusion Matrix (`CalibrationConfusionPanel`)** | Kiểm chứng độ trung thực xác suất (ECE) và lý do lớp Hòa ít được đoán cứng. | Cặp biểu đồ chuẩn mực nhất trong khoa học phân loại xác suất. | Giải thích trên Confusion Matrix rất hay; khoảng cách trục Y & legend sạch sẽ (đã sửa tốt ở V2). | Rất cao — chứng minh trực quan chiều sâu KHDL. | **GIỮ NGUYÊN** (thêm 1 câu tóm tắt ngắn từ ECE ở chế độ `Phổ thông` để người không chuyên biết đường gần chéo = trung thực). |
| **11** | **Forest Plot `H1–H10`, Đồ thị 46 CLB & Bảng 840 trận (`HypothesisForestChart`, `ClubNetworkGraph`, `PageRankComparisonChart`, `TestPredictionsTable`)** | Kiểm chứng đặc trưng nào hữu ích (`H1–H3`) và đặc trưng nào dư thừa (`H4`, `H10`); soi lỗi từng trận. | Forest Plot chuẩn thống kê; Scatter `PageRank vs BXH` rõ `r_s = 0.937`; Đồ thị 46 CLB đẹp nhưng 36 nút không nhãn khó đọc. | Forest Plot nhảy `H8 → H10` do ẩn `H9` gây khó hiểu; Bảng 840 trận hiện `H (1-1)` sai ngữ nghĩa. | Forest Plot & Bảng 840 trận: **Rất cao**; Đồ thị 46 CLB: **Trung bình** (chỉ minh họa cho một biến đã bị H10 loại bỏ). | **CẢI TIẾN & PHÂN TẦNG:** Forest Plot khôi phục/chú thích `H9`; Đưa Đồ thị 46 CLB xuống sau Forest Plot như phụ lục minh họa cho H10; Bảng 840 trận tách cột `Dự đoán M3` vs `Tỷ số cao nhất M4` và sửa `Mổ xẻ →`. |

---

## 8. Data Storytelling Audit

### 8.1. Kiểm tra trình tự kể chuyện 7 bước

| Bước Storytelling | Trạng thái trên luồng duyệt tự nhiên | Trạng thái trong chế độ `Kể chuyện` | Đánh giá |
| :--- | :--- | :--- | :--- |
| **1. Context (Bối cảnh)** | **Yếu:** Mở Tab 1 vào thẳng 2 CLB mà không báo đang ở vòng mấy mùa `2026/27`, dữ liệu dừng ngày `25/10/2026`, hay mô hình là gì. | **Khá:** Có đặt bối cảnh cho 3 câu chuyện (Đại chiến, Big Upset, COVID). | Cần 1 dòng ngữ cảnh dữ liệu toàn cục rõ ràng. |
| **2. Question (Câu hỏi)** | **Khá:** Tab 1 đặt câu hỏi trận đấu; Tab 3.2 đặt câu hỏi *"Yếu tố bóng đá nào thực sự giúp AI đoán đúng hơn?"*. | **Tốt:** Mỗi bước nêu rõ câu hỏi dẫn dắt. | Tiêu đề câu hỏi ở Tab 3.2 viết rất tốt, cần nhân rộng sang Tab 1–2. |
| **3. Evidence (Bằng chứng)** | **Có lỗ hổng nghiêm trọng:** Bị dính H2H tương lai ở mùa cũ, snapshot cuối mùa khi `Mổ xẻ`, và ẩn `H9`/`Bookmaker`. | **Bị gãy ở Story 2:** `MCI vs TOT` hiện `74.65%` thay vì `66.62%` trong tập Test. | Phải sửa nguồn dữ liệu trước khi kể chuyện về độ chính xác. |
| **4. Analysis (Phân tích)** | **Tốt ở Tab 3.1** (Calibration + Confusion Matrix + giải thích lớp Hòa); **Yếu ở Tab 1** (bỏ qua lợi thế sân nhà trong `3 lý do`). | **Khá**, nhưng thiếu giải thích vì sao M3 được chọn thay M4. | Cần đồng bộ giải thích với đúng trọng số của mô hình. |
| **5. Insight (Phát hiện)** | **Rất mạnh ở 3 điểm:** COVID `-2.4%`, Lớp Hòa 0% recall khi argmax, và `H4/H10` chứng minh H2H & đồ thị trùng lặp với Elo. | **Mâu thuẫn nhẹ ở Story 3:** Từ COVID `-2.4%` suy ra thắng lợi của `Elo + Phong độ + xG` dù `H5` (biến sinh từ COVID) không có ý nghĩa thống kê. | Khai thác thêm insight thật từ `H9` và lý do chọn M3 trên Dev. |
| **6. Implication (Ý nghĩa)** | **Trung bình:** Có giải thích ý nghĩa không dùng `argmax` cho lớp Hòa, nhưng thiếu ý nghĩa thực tế của các con số `Log Loss 1.0118` hay `Uy tín 2.579`. | **Khá:** Nhấn mạnh ý nghĩa *"vì sao không nhồi H2H & đồ thị vào mô hình"*. | Cần dịch ý nghĩa con số ra ngôn ngữ quyết định. |
| **7. Action (Hành động)** | **Yếu ngoài Tab 1:** Tab 1 có gợi ý FPL và What-If (nhưng lỗi `Đôi công rực lửa`), Tab 2–3 mới dừng ở nhảy chéo quay lại Tab 1 chứ chưa trả lời *"tôi dùng điều này cho vòng đấu cuối tuần thế nào?"*. | Kết thúc bằng *"dự đoán bất kỳ cặp đấu nào cho vòng cuối tuần"*. | Thiếu danh sách trận vòng sắp tới để hành động thật. |

### 8.2. Năm đoạn Storytelling đang yếu hoặc vượt quá dữ liệu
1. **[Dữ liệu & Nhận định] Khoảng trống M3 vs M4:** Trong `test_metrics.csv`, `M4 Dixon-Coles` tốt hơn `M3` trên cả 4 thước đo (`Log Loss 1.0091 vs 1.0118`, `RPS 0.2061 vs 0.2069`, `Brier 0.6053 vs 0.6071`, `Accuracy 50.2% vs 49.6%`). Trên UI lại gọi M3 là *"Mô hình chính"* mà không giải thích vì sao (theo chuẩn phương pháp trong tài liệu, M3 được chốt trên tập Dev trước khi mở Test để chống p-hacking, đồng thời có độ đơn giản giải thích cao). **Đây là một câu chuyện liêm chính khoa học cực kỳ thuyết phục nếu được kể ra**, thay vì để người chuyên môn nhìn vào và nghi ngờ đội ngũ chọn nhầm mô hình.
2. **[Dữ liệu & Quan sát] Story 3 (`Mùa COVID 2020/21`) kết luận vượt quá bằng chứng:** Lời thoại bước 3 nói phát hiện COVID dẫn tới kiểm định `H1–H10` và *"chứng minh Elo + Phong độ 5 trận + xG là 3 động lực giá trị nhất"*. Thực tế biến được tạo ra từ phát hiện COVID (`league_home_adv380`, giả thuyết `H5`) lại có kết luận **`not enough evidence`** (`Δ = -0.0007`, CI `[-0.0022, +0.0009]`). Thừa nhận thẳng điều này sẽ làm câu chuyện khoa học đáng tin hơn nhiều.
3. **[Quan sát] Story 2 (`Địa chấn Big Upset`) tự phá vỡ tính trung thực ở Bước 2 & Bước 4:** Bước 2 nhảy sang `2024/25 MCI vs TOT` nhưng API `predict_matchup` trả về dự đoán cuối mùa (`74.65%`) kèm H2H tương lai năm `2026`, rồi ngay Bước 4 lại khẳng định *"cam kết không nhìn trộm dữ liệu tương lai"*.
4. **[Quan sát] Khẩu hiệu *"10 giả thuyết H1–H10"* vs thực tế chỉ thấy 9 (`H1–H8, H10`):** Việc ẩn `H9` không chú thích khiến người đọc chuyên môn cảm thấy có điều gì đó bị che giấu (đặc biệt khi `H9` chính là kết luận *"nhà cái vẫn thắng mô hình thuần bóng đá"*).
5. **[Nhận định] Thiếu mạch nối tự nhiên giữa 3 Tab khi tắt `Kể chuyện`:** Người dùng bình thường sau khi xem Tab 1 không có lời mời hợp lý sang Tab 2 (xem phong độ vòng gần đây của 2 đội trên Đường đua) hoặc Tab 3 (kiểm tra trận gần nhất của 2 đội này AI đoán đúng hay sai).

### 8.3. Kiểm tra với hai nhóm đối tượng

| Tiêu chí kiểm tra | Nhóm A — Người không chuyên | Nhóm B — Người có chuyên môn |
| :--- | :--- | :--- |
| **Hiểu sản phẩm nói về gì?** | **Đạt:** Hiểu ngay là AI dự đoán bóng đá EPL. | **Đạt:** Nhận diện nhanh bài toán xác suất H/D/A + tỷ số. |
| **Hiểu chỉ số cơ bản / Có chiều sâu phân tích?** | **Đạt một phần:** Hiểu `%` Thắng/Hòa/Thua, bàn dự kiến ở Tab 1; **bị ngợp** ở Tab 2 (`PPG`, `xG5`, trục Y Elo) và Tab 3 (`1.0118`, `Uy tín 2.579`). | **Khá tốt ở Tab 3:** Có Reliability, ECE, Confusion Matrix, Bootstrap CI 95%, PageRank Spearman, 124 QA checks; **thiếu** `season_breakdown` và mốc `Bookmaker` / `H9`. |
| **Nhận ra phát hiện quan trọng & kiểm tra căn cứ?** | **Yếu:** Bị nhiễu bởi `Chelsea nhỉnh hơn` nhưng 3 lý do nghiêng Liverpool; `H (1-1)`; không rõ `124/124` là gì. | **Bị suy giảm tin cậy:** Phát hiện ngay `Mổ xẻ` dùng snapshot cuối mùa, H2H rò rỉ tương lai, `Đôi công rực lửa` = 0%, M3 kém M4 trên Test không giải thích, thiếu `H9`. |
| **Biết sử dụng thông tin thế nào?** | Dùng để tham khảo nhanh cặp đấu, Tài/Xỉu, Clean Sheet; nhưng thiếu lịch thi đấu vòng tới để dùng hàng tuần. | Dùng tốt để đánh giá phương pháp KHDL (đặc biệt phát hiện Feature Redundancy ở H4 & H10). |

**[Nhận định]** Nút gạt `Phổ thông / Chuyên sâu` hiện tại chủ yếu mới thực hiện **đổi nhãn (Label Swapping)**, chưa thực hiện **phân tầng cấu trúc (Structural Layering)**. Cần phân tầng rõ: chế độ `Phổ thông` ẩn các bảng học thuật thuần túy (3-model strip, bảng CI/H10, đồ thị 46 CLB nếu không chủ động mở) và thay số `Log Loss 1.0118` bằng thang diễn giải dễ hiểu (*"Tốt hơn 42% mức sai số nền M0"* kèm số gốc ở hover/Chuyên sâu).

---

## 9. Target Audience & Product Value

### Trả lời 5 câu hỏi đánh giá giá trị thực tế
1. **Nếu không biết sản phẩm được tạo ra như thế nào, có đáng sử dụng không?**  
   **Có ở mức tham khảo & học tập; Chưa đủ mạnh để dùng thường xuyên hàng tuần.** Một người yêu bóng đá tại Việt Nam có thể vào xem xác suất trước trận, tỷ số khả dĩ và kéo thử kịch bản bằng tiếng Việt miễn phí. Tuy nhiên, nếu không biết đây là đồ án KHDL của nhóm sinh viên, người dùng sẽ dễ hụt hẫng khi thấy dữ liệu dừng ở ngày `25/10/2026` (không có lịch vòng cuối tuần tới), thiếu thông tin chấn thương/đội hình và gặp các mâu thuẫn ngữ nghĩa đã nêu.
2. **Đang giải quyết vấn đề thực tế hay chỉ trình diễn dữ liệu?**  
   Hiện đang **lai 50/50**: Tab 1 hướng tới nhu cầu thực tế (*soi trận đấu*), nhưng vẫn mang tư duy trình diễn (*khoe 3 mô hình, giữ 4 slider không khớp bậc tự do*); Tab 2 & Tab 3 thiên nặng về trình diễn các phần việc của đồ án (EDA, Link Analysis, Evaluation, 6 bước của các thành viên).
3. **Người dùng có lý do gì để quay lại sử dụng?**  
   **Hiện tại rất yếu.** Do thiếu lịch thi đấu vòng tiếp theo (*Upcoming Gameweek*) và dữ liệu dừng tĩnh tại mốc `25/10/2026`, người dùng ngoài nhóm tác giả hầu như chỉ dùng 1 lần để khám phá rồi rời đi.
4. **Giá trị cốt lõi trong 1–2 câu:**  
   > *"EPL Forecast Lab là phòng thí nghiệm dự đoán xác suất và tỷ số Ngoại Hạng Anh bằng tiếng Việt theo triết lý hộp kính (Glass-Box) — nơi mọi dự báo trước trận đều đi kèm giải thích nguyên nhân, mô phỏng kịch bản và công cụ tự kiểm chứng trực tiếp trên 840 trận thực tế không rò rỉ dữ liệu."*
5. **Nếu loại bỏ 50% chức năng, giá trị cốt lõi còn không?**  
   **Còn nguyên — thậm chí sắc nét hơn.** Nếu giữ lại: (1) Dự đoán cặp đấu + Top 6 tỷ số & Heatmap + 4 thị trường phụ, (2) What-If trung thực toán học, (3) Bảng xếp hạng + Hồ sơ CLB, (4) So sánh mô hình + Calibration/CM + Bảng 840 trận Big Upset + Forest Plot H1–H10, đồng thời gộp/hạ cấp phần trùng lặp (FPL block lặp, 3-model strip trên màn chính, 124/124 trên Header, Đồ thị 46 CLB ở tầng phụ), sản phẩm mất đi gần 50% thành phần giao diện nhưng bảo toàn và làm nổi bật **>85% giá trị cốt lõi**.

### Định vị đối tượng & Cấu trúc tính năng
- **Core Value Proposition:** Dự đoán xác suất & tỷ số EPL minh bạch bằng tiếng Việt, cho phép người dùng tự kiểm tra lý do, mô phỏng kịch bản giả định và soi lại lịch sử dự đoán đúng/sai của AI.
- **Primary Target Audience (Mũi nhọn):**
  1. *Người chơi bóng đá số liệu / cộng đồng Fantasy Premier League (FPL) & Fan EPL ưa phân tích tại Việt Nam* (cần xác suất thắng, sạch lưới, nhiều bàn và lý do ngắn gọn trước vòng đấu).
  2. *Người học, giảng viên và nhà đánh giá KHDL ứng dụng* (cần thấy pipeline chống rò rỉ, Calibration, Confusion Matrix và kiểm định giả thuyết thực nghiệm).
- **Secondary Target Audience:** Fan bóng đá phổ thông xem nhanh tỷ số dự đoán các trận cầu tâm điểm cuối tuần.
- **Main Use Cases (3 JTBD chính):**
  1. Trước vòng đấu: Tra cứu xác suất Thắng/Hòa/Thua, tỷ số dễ về, khả năng giữ sạch lưới / ≥ 3 bàn và thử kịch bản khi một đội sa sút hoặc thăng hoa.
  2. Giữa tuần / Sau vòng đấu: Soi lại vì sao AI đoán đúng hoặc sẩy chân ở các trận bất ngờ (Big Upset) và kiểm tra phong độ thực tế của CLB trên đường đua mùa giải.
  3. Đánh giá phương pháp KHDL: Kiểm chứng độ trung thực xác suất (Calibration) và bằng chứng vì sao mô hình chỉ chọn Elo + Phong độ + xG mà loại bỏ H2H và đồ thị mạng lưới.
- **Core Features:** Match Predictor + Score Matrix + Derived Markets + What-If Simulator (chuẩn toán học) + Standings/Club Form + Model Evaluation & Test Explorer.
- **Supporting Features:** Story Mode (`Kể chuyện`), 27-Season EDA, Network Graph 46 CLB (minh họa H10), QA 124/124 Audit Log.

---

## 10. Competitive Analysis & Differentiation

Qua nghiên cứu đối chiếu với các sản phẩm thực tế trên thị trường phân tích & dự đoán Ngoại Hạng Anh:

| Tiêu chí so sánh | **EPL Forecast Lab (Hiện tại)** | **Opta Analyst (Supercomputer)** | **ClubElo** | **Understat** | **FiveThirtyEight SPI (Chuẩn tham chiếu)** | **FotMob / FBref** | **Fantasy Football Hub / FPL Review** |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Đối tượng chính** | Fan EPL Việt Nam ưa số liệu & người đánh giá KHDL | Độc giả thể thao toàn cầu, truyền thông | Người quan tâm xác suất vĩ mô & cược số liệu | Nhà phân tích chiến thuật, fan FPL | Độc giả báo chí dữ liệu, nhà phân tích mô hình | Fan xem trực tiếp (FotMob) / chuyên gia tra cứu (FBref) | Người chơi FPL chuyên sâu |
| **Vấn đề giải quyết** | Dự đoán 1 trận + minh bạch kiểm định mô hình KHDL | Dự báo xác suất trận & mô phỏng thứ hạng cuối mùa | Xếp hạng sức mạnh dài hạn & xác suất trận đấu | Đo chất lượng cơ hội (xG, xPts, PPDA) | Mô phỏng đường đua vô địch/trụ hạng qua Monte Carlo | Tỉ số live, momentum (FotMob) / kho dữ liệu sự kiện (FBref) | Tối ưu điểm kỳ vọng cầu thủ (xPts) & chuyển nhượng FPL |
| **Cách tổ chức nội dung** | 3 Tab (Dự đoán – Mùa giải/CLB – Độ tin cậy AI), nhồi nhiều khối trên Tab 1 | Bài viết phân tích kết hợp bảng xác suất phân màu rõ ràng | Cực tối giản, bảng Elo thuần số liệu | Trang giải đấu, CLB, trận đấu với shot-map | Bảng xác suất tổng thể + trang chi tiết từng giải/trận | Mobile-first (FotMob) / bảng tra cứu dày đặc (FBref) | Planner nhiều vòng đấu, Fixture Ticker |
| **Khả năng phân tích** | Poisson + Dixon–Coles + LR; 27 mùa; Calibration, Forest H1–H10, PageRank | Opta Power Rankings + Odds + Opta Vision + Monte Carlo | Elo động liên quốc gia + lợi thế sân nhà biến thiên | Shot-level xG/xA, PPDA, không có dự đoán kết quả UI | Bivariate Poisson + xG + định giá Transfermarkt | Ratings theo sự kiện (FotMob) / StatsBomb event stats | Monte Carlo + dữ liệu chấn thương/phút thi đấu từng cầu thủ |
| **Data Storytelling** | Có `Kể chuyện` 3 case study + nhận định tự nhiên, nhưng còn lỗi mâu thuẫn | **Xuất sắc:** Gắn số liệu mô phỏng trực tiếp vào bối cảnh chấn thương, HLV | Gần như không có (thuần bảng số) | Trực quan shot-map tự nói nhưng ít văn bản dẫn | **Xuất sắc:** Công khai đường Calibration và câu chuyện biến động xác suất | Trực quan diễn biến 90 phút rất mượt (FotMob) | Tập trung ra quyết định đội hình FPL |
| **Trải nghiệm người dùng** | Gọn màu sắc, nhưng quá tải Tab 1, thiếu URL sync, lỗi bảng mobile | Đẹp, dễ chia sẻ mạng xã hội | Cũ kỹ, chuyên sâu | Nhanh nhưng giao diện phân tích thô | Chuẩn mực báo chí tương tác | Rất mượt trên mobile (FotMob) | Chức năng chuyên sâu trả phí (SaaS) |

### Phân loại tính khác biệt (Không suy diễn thiếu bằng chứng)

1. **Chức năng phổ biến trên thị trường (Table Stakes):**  
   Xác suất Thắng/Hòa/Thua, bàn thắng kỳ vọng, chỉ số Elo, xG 5 trận, Bảng xếp hạng, lịch sử đối đầu H2H, tỷ lệ Over 2.5 / BTTS / Clean Sheet. Những thứ này ClubElo, Understat, FotMob hay các trang tỷ số đều cung cấp ở mức độ nhất định.
2. **Chức năng được kết hợp theo cách có giá trị:**  
   Kết hợp sức mạnh dài hạn kiểu **ClubElo** + phong độ **xG** ngắn hạn kiểu **Understat** + ma trận tỷ số **Dixon–Coles 7×7** + **What-If tương tác trực tiếp** + dữ liệu 27 mùa vào cùng một giao diện tiếng Việt miễn phí, tự vận hành không phụ thuộc dịch vụ ngoài.
3. **Điểm khác biệt thực sự (Genuine Differentiation):**  
   **Kiến trúc "Hộp kính" cho phép người dùng tự kiểm toán mô hình (Glass-Box Auditability).** Hầu hết sản phẩm thương mại (Opta, FotMob, FFH) hoạt động như hộp đen hoặc chỉ khoe tỷ lệ đoán đúng. `EPL Forecast Lab` đặt ngay bên cạnh công cụ dự đoán toàn bộ **840 trận kiểm định thực tế** (cho phép lọc Big Upset để soi lỗi AI), **đường Calibration ECE**, **124 bài kiểm định chống rò rỉ**, và công bố thẳng **các giả thuyết bị bác bỏ (`H4`, `H10`)** giải thích vì sao không nhồi H2H hay đồ thị mạng lưới vào mô hình. Đây là tài sản định vị độc đáo nhất mà đội phát triển đang sở hữu — nhưng đang tự làm mờ đi do để sót 4 lỗi `P0` và giấu mất `H9`/`Bookmaker`.
4. **Những điểm CHƯA đủ bằng chứng để khẳng định là khác biệt:**
   - *Độ chính xác vượt trội thị trường:* **Sai / Không có bằng chứng.** Ngược lại, dữ liệu kiểm chứng `test_metrics.csv` và `H9` chứng minh tỷ lệ nhà cái (`Log Loss 0.9955`, `Accuracy 51.4%`) vẫn vượt mô hình thuần bóng đá M3 (`1.0118`, `49.6%`).
   - *Công cụ FPL chuyên sâu:* Chưa có dữ liệu cầu thủ (xG/xA cá nhân, phút thi đấu dự kiến, chấn thương, lịch FDR nhiều vòng) nên chỉ dừng ở mức "gợi ý vui cho Fan/FPL".
   - *Khả năng giữ chân người dùng hằng tuần:* Chưa có bằng chứng và hiện thiếu lịch vòng đấu sắp tới để tạo thói quen quay lại.

---

## 11. Danh sách vấn đề và mức độ ưu tiên (P0 / P1 / P2 / P3)

| ID | Vấn đề | Bằng chứng | Nguyên nhân gốc | Tác động | Giải pháp | Ưu tiên | Độ tin cậy |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :---: |
| **P0-1** | `Mổ xẻ →` và Story 2 dùng snapshot cuối mùa thay vì dữ liệu trước trận | `predictor_service.py:76-144`; trận `2024/25 MCI vs TOT` (`2024-11-23`) trong `predictions_test.csv` là `66.62%` nhưng UI Tab 1 ra `74.65%` | `_team_snapshot` luôn lấy `tail(5)` và BXH toàn mùa, không hỗ trợ tra cứu theo `match_id` / ngày trận đấu | Phản tác dụng hoàn toàn cam kết *"không nhìn trộm tương lai"* ở Tab 3 & Story 2 | Khi mở trận đã đấu từ `Mổ xẻ` hoặc Story, nạp đúng dòng trước trận từ `master_features.csv` / `predictions_test.csv` (tách rõ *Replay lịch sử* vs *Giả lập cuối mùa*) | **P0** | Cao |
| **P0-2** | Rò rỉ lịch sử H2H tương lai vào các mùa quá khứ | Chọn mùa `2015/16` hoặc `2024/25` trên Tab 1 vẫn hiển thị H2H ngày `2026-05-10` (`predictor_service.py:327-356`) | Truy vấn `store.matches` toàn bộ 27 mùa không lọc `season <= selected_season` (hoặc `date < match_date`) | Mất tính nhất quán lịch sử và gây nghi ngờ rò rỉ dữ liệu | Lọc H2H chỉ gồm các trận có ngày/mùa không vượt quá thời điểm đang xem | **P0** | Cao |
| **P0-3** | Nút What-If `Đôi công rực lửa` trả về biến thiên `0.0000%` | `PredictorView.tsx:52-58`; kiểm chứng Python trên `ARS vs MCI` cho xác suất `42.94%`, `λ = 1.466–1.228`, `Over 2.5 = 50.5%` hoàn toàn không đổi | `final_models.joblib` dùng `elo_diff` và `diff_xg5`; cộng `+40/+40` hay `+0.6/+0.6` bị triệt tiêu hoàn toàn | Người dùng thấy nút preset bấm không có tác dụng, mất niềm tin vào bộ giả lập | Gỡ `Đôi công rực lửa` hoặc mở biến `home_goals_for5`/`away_goals_for5` trong What-If để tác động trực tiếp vào $\lambda_H, \lambda_A$ | **P0** | Cao |
| **P0-4** | Kết luận AI mâu thuẫn với `3 lý do chính` | `Chelsea vs Liverpool` (`Step 8`): tiêu đề *"Chelsea nhỉnh hơn"* (`40.2% vs 32.5%`) nhưng cả 3 lý do đều nghiêng về Liverpool hoặc hòa; `briefing.ts:53-92` | `buildMatchBriefing` chỉ trích `elo`, `points5`, `xg5`, bỏ qua **lợi thế sân nhà** (tương đương +65 Elo / hệ số chặn mô hình) | Người đọc cảm thấy AI nói một đằng giải thích một nẻo | Đưa yếu tố *Điểm tựa sân nhà* thành lý do ưu tiên khi đội chủ nhà thắng nhờ lợi thế sân, hoặc dùng đúng đóng góp từng biến từ mô hình | **P0** | Cao |
| **P0-5** | Vỡ bảng BXH & Header quá cao trên Tablet/Mobile | `768×1024`: bảng `765.5px` trong khung `724px` cắt nút `Dự đoán`. `390×844`: Header 3 tầng `~160px` (19% màn hình), nút `Kể chuyện` thiếu `aria-label`, bảng tràn `419px` | `StandingsTable.tsx:109-130` giữ đủ 13 cột trên mọi màn hình; `AppHeader.tsx:151-154` ẩn text mobile không thêm `aria-label` | Không bấm được thao tác chính trên Tablet/Mobile, vi phạm A11y | Ẩn cột thứ yếu (`T, H, B, PPG`) dưới `1024px`, thu gọn header mobile và bổ sung `aria-label` cho nút `Kể chuyện` | **P0** | Cao |
| **P1-1** | Nhãn `Dự đoán: H (1-1)` tự mâu thuẫn | `TestPredictionsTable.tsx:192` hiển thị `H (1-1)` cho `ARS vs LIV (60%/24%/17%)` | Ghép `pred_result` của M3 (`H`) với `likeliest_score` của M4 (`1-1`) vào chung một badge | Người không chuyên hiểu sai là "đoán thắng 1-1"; chuyên gia thấy thiếu chặt chẽ | Tách thành 2 thông tin rõ: *Kết quả (M3): H* và *Tỷ số khả dĩ nhất (M4): 1-1* (hoặc dùng `pred_home_goals-pred_away_goals`) | **P1** | Cao |
| **P1-2** | Ẩn lặng lẽ `H9` và mốc `Bookmaker` gây lỗ hổng `H8 → H10` | UI nhảy thẳng `H8` sang `H10`, thiếu nhà cái dù `README`, `AnalyticsLabView.tsx:34`, `StoryStepper.tsx:142` ghi *"10 giả thuyết H1–H10"* | `ModelComparisonChart.tsx:40-42` & `HypothesisForestChart.tsx:43-47` filter bỏ cứng không chú thích | Gây nghi ngờ giấu kết quả bất lợi (`H9` chứng minh nhà cái tốt hơn mô hình) | Thêm nút gạt hiển thị mốc đối chiếu `Bookmaker (0.9955)` và hiển thị đầy đủ `H9` kèm nhãn *(Mốc tham chiếu thị trường)* | **P1** | Cao |
| **P1-3** | Quá tải nhận thức & trùng lặp thông tin trên Tab 1 | 9 nút Header + 9 điều khiển trận + 6 khối Hero; `FPL Tips` lặp lại 100% với 4 thẻ `RuledKpiStrip` (`PredictorView.tsx:657-710`) | V2 thêm nhiều khối mới mà không gộp/xóa khối trùng | Phản hồi *"quá nhiều nút, quá nhiều thông tin, không rõ điểm nổi bật"* | Gộp `FPL Tips` vào 4 thẻ thị trường phụ; rút `Đối chiếu 3 mô hình` vào `Chuyên sâu`; thu gọn Header | **P1** | Cao |
| **P1-4** | Không có URL routing (`?tab=&season=&home=&away=`) | Mọi trạng thái đều giữ nguyên URL `http://localhost:3005/` (`page.tsx`, `useDashboardStore.ts`) | Chỉ lưu state trong Zustand RAM / `localStorage` | Không chia sẻ được link một cặp đấu cụ thể, nút Back/Forward vô dụng | Đồng bộ `activeTab`, `labSubTab`, `season`, `home`, `away` với URL query string | **P1** | Cao |
| **P1-5** | Nút `Sao chép nhận định` thất bại im lặng | Bấm nút trong trình duyệt kiểm thử không có toast, icon hay thông báo lỗi (`PredictorView.tsx:175-185`) | `catch {}` nuốt lỗi im lặng khi `navigator.clipboard` không khả dụng, không có fallback | Người dùng không biết đã copy được chưa | Thêm fallback `textarea + execCommand("copy")` và hiển thị thông báo rõ cả khi thành công lẫn thất bại | **P1** | Cao |
| **P1-6** | Sai lệch số liệu tỷ số chính xác (`8.5%` vs `11.9%`) & thiếu giải thích chọn M3 | Báo cáo tổng kết ghi `8,5%`, Tab 3.1 ghi `11.9%`; M4 đạt `1.0091 / 50.2%` tốt hơn M3 `1.0118 / 49.6%` | `evaluation_service.py:138` dùng `likeliest_score`, báo cáo dùng `pred_home/away_goals`; UI không giải thích quy tắc chọn M3 trên Dev | Gây bối rối cho giảng viên/chuyên gia đối chiếu báo cáo với dashboard | Chuẩn hóa 1 định nghĩa hoặc chú thích rõ cả hai; thêm 1 dòng giải thích nguyên tắc chọn M3 trên Dev để tránh p-hacking | **P1** | Cao |
| **P2-1** | Nhãn `So với thực tế` trong What-If gây hiểu nhầm | `PredictorView.tsx:438`: `"Tác động kịch bản (So với thực tế):"` | Copy từ V2 viết chưa chính xác đối tượng so sánh | Người dùng tưởng đang so với kết quả trận đấu ngoài đời | Đổi thành `"So với dự đoán gốc (chưa giả lập):"` | **P2** | Cao |
| **P2-2** | Chế độ `Phổ thông` còn số trần thiếu ngữ cảnh & thiếu trục Y Elo | Tab 3.1 hiện `1.0118`, `1.0091`; Tab 3.2 hiện `Uy tín 2.579`; Tab 2 biểu đồ Elo CLB trống nhãn trục Y | `Phổ thông` chỉ đổi nhãn chữ, chưa chuyển đổi đơn vị/thang tham chiếu | Người không chuyên không biết `1.0118` hay `1715` là tốt hay xấu | Thêm trục Y `"Chỉ số sức mạnh (Elo)"` + mốc `1500`; bổ sung thang diễn giải `% cải thiện` cạnh Log Loss ở `Phổ thông` | **P2** | Cao |
| **P2-3** | Nút `124/124` khó hiểu & gây dính sub-tab 3.3 | `AppHeader.tsx:157-168` & `useDashboardStore.ts:92-93` | Đặt QA pill ở Header toàn cục và giữ `labSubTab` khi đổi tab | Người mới không hiểu `124/124`; quay lại Tab 3 bị kẹt ở màn phụ lục | Gỡ khỏi Header chính (đặt tại PageHeader Tab 3) và reset/tách rõ sub-tab mặc định | **P2** | Cao |
| **P2-4** | Bỏ phí `season_breakdown`; bật `10V`/`20V` khi chỉ có 8 vòng; ghim lẫn CLB | `evaluation_service.py:166-179`; `SeasonRaceChart.tsx:52-63,208-218` | Frontend không render `season_breakdown` và không khóa nút theo `maxRound` | Mất góc nhìn ổn định theo từng mùa Test; trải nghiệm nhỏ thiếu tinh tế | Hiển thị bảng `season_breakdown` ở Tab 3.1; disable `10V`/`20V` khi `maxRound < 10/20`; reset CLB focus khi đổi `Top 6 ↔ Trụ hạng` | **P2** | Cao |
| **P3-1** | Lệch dọc nhãn `"Mùa"` trên Header & flash highlight tab khi chạy Story | `AppHeader.tsx:104-118`; chuyển bước Story Mode | Căn chỉnh baseline `<select>` và đồng bộ render state | Vết xước thẩm mỹ nhỏ | Căn `leading-none` / `items-center` cho selector; giữ đồng bộ tab highlight | **P3** | Trung bình |
| **P3-2** | Trễ animation số `%` so với text AI & nháy skeleton khi đổi tab | `AnimatedNumber` 220ms vs `briefing` cập nhật ngay; mount lại view khi đổi tab | `home/page.tsx:75-77` unmount tab cũ khi chuyển tab | Cảm giác giật nhẹ khi chuyển nhanh | Giữ mount hoặc tăng tốc interpolation khi đổi cặp đấu | **P3** | Trung bình |
| **P3-3** | `README.md` & `dashboard/README.md` lệch phiên bản V2 | `README.md:18` ghi `Chờ cập nhật`; `dashboard/README.md:8` ghi `5 phân hệ` | Tài liệu chưa được cập nhật sau khi hoàn thiện V2 | Gây nhầm lẫn cho người mới đọc repo | Cập nhật lại mô tả 3 tab + 3 sub-tab và trạng thái hoàn thành | **P3** | Cao |

---

## 12. Định hướng sản phẩm đề xuất

### Tuyên ngôn định vị đề xuất
> **EPL Forecast Lab** là công cụ **dự đoán trận đấu Ngoại Hạng Anh minh bạch kiểu "Hộp kính"** dành cho cộng đồng người yêu bóng đá số liệu Việt Nam và những người nghiên cứu KHDL ứng dụng — nơi mỗi dự đoán đều được giải thích bằng nguyên nhân thực tế, cho phép thử nghiệm kịch bản giả định trung thực và đối chiếu trực diện với lịch sử 840 trận kiểm định thực tế.

### Nguyên tắc chuyển dịch sản phẩm
1. **Ít nút hơn nhờ gộp đúng chỗ, không phải xóa mù quáng:** Giữ nguyên sức mạnh tính toán (Poisson, Dixon–Coles, LR, Calibration, Forest Plot, 840 trận Test), chỉ xóa bỏ phần lặp lại (`FPL Tips` trùng với `RuledKpiStrip`), gỡ nút chết (`Đôi công rực lửa`), và hạ cấp phụ lục (`124/124`, `3-model strip`, `46-club graph`) xuống đúng vị trí của chúng.
2. **Liêm chính dữ liệu là không thể thương lượng:** Một lỗi nhỏ như H2H năm `2026` trong mùa `2015/16` hoặc What-If đứng im `0.0%` phá hủy toàn bộ công sức xây dựng 124 bài kiểm tra QA.
3. **Phân tầng thực chất thay vì đổi nhãn:** Chế độ `Phổ thông` phải thực sự ít khối hơn, ít jargon hơn và có mốc quy chiếu; chế độ `Chuyên sâu` mở khóa trọn vẹn các bảng kiểm định và công thức học thuật.

---

## 13. Roadmap cải tiến (3 giai đoạn)

### Giai đoạn 1 — Quick Wins (1–3 ngày, tác động nhận thức ngay)
1. **Sửa lỗi What-If & Copy (`P0-3`, `P1-5`, `P2-1`):** Gỡ hoặc tạm ẩn nút `Đôi công rực lửa` (hoặc điều chỉnh ngay công thức để nút này thay đổi được `home/away_goals_for5`), đổi `"So với thực tế"` thành `"So với dự đoán gốc"`, thêm fallback + toast cho `Sao chép nhận định`.
2. **Sửa mâu thuẫn giải thích & nhãn (`P0-4`, `P1-1`, `P2-2`):** Bổ sung lý do *Điểm tựa sân nhà* vào `briefing.ts`, tách nhãn `H (1-1)` thành kết quả M3 và tỷ số M4, thêm trục Y + vạch `1500` cho biểu đồ Elo CLB, thêm `aria-label` cho nút `Kể chuyện` mobile, vô hiệu `10V`/`20V` khi chưa đủ vòng, cập nhật `README.md` & `dashboard/README.md`.

### Giai đoạn 2 — Structural Improvements (1–2 tuần, sửa kiến trúc & niềm tin)
1. **Khôi phục Replay trước trận chuẩn (`P0-1`, `P0-2`):** Cập nhật `predictor_service.py` nhận tùy chọn `match_id` (khi bấm `Mổ xẻ →` hoặc Story) để đọc đúng đặc trưng trước trận trong `master_features.csv` / `predictions_test.csv` và lọc H2H không vượt quá ngày trận đấu.
2. **Tái cấu trúc Tab 1 & Header (`P1-3`, `P1-4`, `P2-3`, `P0-5`):** Triển khai URL query sync (`?tab=&sub=&season=&home=&away=`); gộp `FPL Tips` vào 4 thẻ thị trường phụ; ẩn `3-model strip` vào `Chuyên sâu`; gỡ `124/124` khỏi Header; rút gọn cột bảng BXH trên Tablet/Mobile để không cắt nút `Dự đoán`.
3. **Minh bạch hóa Tab 3 (`P1-2`, `P1-6`, `P2-4`):** Thêm nút bật/tắt mốc `Bookmaker` & `H9`, hiển thị bảng `season_breakdown`, thêm chú thích nguyên tắc chọn `M3` trên Dev và đồng bộ định nghĩa tỷ số chính xác (`8.5%` vs `11.9%`).

### Giai đoạn 3 — Strategic Improvements (3–6 tuần, tạo giá trị sử dụng dài hạn)
1. **Xây dựng `Upcoming Matchweek Hub` (Lịch thi đấu vòng sắp tới):** Tự động nạp các trận sắp đá cuối tuần từ crawler để thay thế 4 nút `Trận cầu tâm điểm` tĩnh — tạo lý do thực tế khiến người dùng quay lại mỗi tuần.
2. **Nâng cấp What-If Simulator thực thụ:** Cho phép điều chỉnh riêng biệt *Sức tấn công* (`goals_for5`, `xg5`) và *Độ chắc phòng ngự* (`goals_against5`, `xga5`) của từng đội để mô phỏng được kịch bản nhiều bàn thắng (*Đôi công*) hay chặt chẽ (*Tử thủ*) thay vì chỉ dịch chuyển hiệu số thắng/thua.
3. **Mở rộng mô phỏng kết cục mùa giải (tùy chọn chiến lược):** Nếu muốn tiệm cận các chuẩn như Opta Analyst / FiveThirtyEight, dùng mô hình Poisson/Dixon–Coles hiện có để chạy Monte Carlo mô phỏng 38 vòng còn lại, xuất xác suất Vô địch / Top 4 / Xuống hạng cho Tab 2.

---

## 14. Top 5 quyết định quan trọng nhất & Đánh giá tổng kết

### Trả lời thẳng thắn 10 câu hỏi kết luận sản phẩm (Mục 13)
1. **Sản phẩm hiện tại tốt đến đâu?** Rất chắc về nền tảng kỹ thuật, pipeline sạch và giàu chiều sâu dữ liệu (khoảng **7.5/10 kỹ thuật**), nhưng trải nghiệm và độ chặt chẽ ngữ nghĩa còn lộn xộn (**5.5–6.0/10 sản phẩm**).
2. **Vấn đề nghiêm trọng nhất là gì?** Bốn lỗ hổng tự mâu thuẫn dữ liệu (`Mổ xẻ` dùng snapshot cuối mùa `74.65%` thay vì `66.62%`, H2H rò rỉ năm `2026`, `Đôi công rực lửa` đổi `0.00%`, và `3 lý do` trái ngược kết luận) làm lung lay niềm tin cốt lõi vào tính trung thực của AI.
3. **Những chức năng nào đang làm sản phẩm trở nên phức tạp?** Chồng chéo `FPL Tips` + 4 thẻ thị trường + `3 lý do` + `7 thanh so sánh` + `3-model strip` trên cùng màn hình Tab 1; 9 nút trên Header (đặc biệt `124/124`); đồ thị 46 CLB đặt ngang hàng với các biểu đồ đánh giá chính dù H10 đã chứng minh dư thừa.
4. **Những chức năng nào thực sự tạo ra giá trị?** Dự đoán H/D/A + Top 6 tỷ số/Heatmap + 4 thị trường phụ; BXH kèm Elo/xG5 + Đường đua mùa giải; Bộ kiểm định Calibration + Confusion Matrix + Bảng 840 trận Big Upset + Forest Plot H1–H10.
5. **Điểm mạnh nổi bật nhất là gì?** Triết lý **"Hộp kính" (Glass-Box)** hiếm có: đặt công cụ dự đoán sống ngay cạnh bằng chứng kiểm định 840 trận, giải thích được vì sao Hòa `0%` recall và dám chứng minh giả thuyết nào vô ích (`H4`, `H10`).
6. **Sản phẩm có định vị rõ ràng không?** **Chưa.** Đang đứng giữa một app soi trận đấu cho Fan/FPL và một dashboard báo cáo đồ án KHDL cho giảng viên.
7. **Data Storytelling có logic và thuyết phục không?** Có ý tưởng tốt (`Kể chuyện`, COVID `-2.4%`, Calibration), nhưng đang **bị gãy thuyết phục** ở các điểm rò rỉ dữ liệu Story 2, suy diễn quá đà từ COVID ở Story 3, ẩn `H9` và không giải thích vì sao chọn `M3` thay `M4`.
8. **Sản phẩm có hữu ích với người dùng mục tiêu không?** **Hữu ích để tham khảo và đánh giá năng lực KHDL**, nhưng **chưa đủ động lực quay lại hàng tuần** cho người chơi bóng đá/FPL thực chiến do thiếu lịch vòng đấu sắp tới và dữ liệu dừng ở `25/10/2026`.
9. **Điều gì khiến sản phẩm đáng dùng thay vì giải pháp khác?** Khả năng vừa dự đoán tỷ số/xác suất bằng tiếng Việt hoàn toàn miễn phí, vừa tự tay "mổ xẻ" 840 trận sai/đúng và kiểm tra giả thuyết khoa học của mô hình — điều mà FotMob, Understat hay ClubElo không gộp chung cùng một nơi.
10. **Nếu chỉ được thực hiện 5 thay đổi quan trọng nhất, sẽ chọn gì?** Xem danh sách Top 5 ngay bên dưới.

### Top 5 quyết định quan trọng nhất cần thực hiện

| Thứ tự | Quyết định chiến lược | Mã vấn đề xử lý | Lý do bắt buộc ưu tiên |
| :-: | :--- | :--- | :--- |
| **1** | **Khôi phục toàn vẹn thời gian & toán học của Predictor** | `P0-1`, `P0-2`, `P0-3`, `P0-4` | Không một tính năng UI đẹp nào cứu được một dashboard KHDL nếu `Mổ xẻ` sai xác suất `8%`, rò rỉ trận năm `2026`, nút What-If đổi `0.0%` và lý do phản bác kết luận. |
| **2** | **Cắt trùng lặp & giảm tải màn hình đầu (Tab 1 + Header)** | `P1-3`, `P2-3` | Giải quyết trực tiếp phản hồi *"quá nhiều nút, quá nhiều chữ"* bằng cách gộp FPL Tips vào 4 thẻ thị trường, rút `124/124` khỏi Header và đưa bảng 3 mô hình vào `Chuyên sâu`. |
| **3** | **Minh bạch hóa khoa học tuyệt đối (Không giấu `H9`, giải thích M3/M4, sửa `H (1-1)`)** | `P1-1`, `P1-2`, `P1-6` | Biến điểm nhạy cảm thành điểm khác biệt lớn nhất: công khai mốc nhà cái (`H9`), giải thích chọn M3 trên Dev để chống p-hacking và đồng bộ số liệu `8.5%` vs `11.9%`. |
| **4** | **Hoàn thiện hạ tầng dùng thật (`URL Routing`, `Responsive Tablet/Mobile`, `Copy Feedback`)** | `P0-5`, `P1-4`, `P1-5` | Cho phép chia sẻ link trận đấu, không cắt mất nút `Dự đoán` trên Tablet/Mobile, khắc phục lỗi A11y và phản hồi nút bấm. |
| **5** | **Kết nối lịch thi đấu vòng sắp tới (`Upcoming Fixtures Hub`)** | Định hướng chiến lược | Biến sản phẩm từ bản demo tĩnh mốc `25/10/2026` thành một công cụ sống có lý do quay lại vào mỗi cuối tuần Ngoại Hạng Anh. |

---

## 15. Những điểm chưa thể xác minh và cần kiểm chứng thêm

1. **Hành vi & tần suất sử dụng thực tế của người dùng:** Repo chưa gắn analytics/clickstream nên toàn bộ nhận định về tần suất sử dụng trong Phần 5 chỉ là **[Giả thuyết]**, cần đo thực tế hoặc phỏng vấn 5–10 người dùng mục tiêu (Fan EPL / người chơi FPL / giảng viên).
2. **Độ trễ mạng & hành vi trên thiết bị di động thật:** Đã kiểm chứng responsive bằng giả lập viewport `768×1024` và `390×844`, nhưng chưa đo trên điện thoại thật hoặc điều kiện mạng chậm (3G/4G) và chưa chạy công cụ quét tự động tương phản màu WCAG toàn bộ Light Mode trên mọi sub-tab.
3. **Biểu đồ Đường đua mùa `2026/27` ở giai đoạn cuối mùa:** Do dữ liệu `2026/27` mới cập nhật tới vòng 8 (80 trận), hành vi hiển thị 38 vòng chỉ kiểm chứng gián tiếp qua các mùa quá khứ (`2020/21`, `2024/25`).
4. **Cơ chế Clipboard API của nút `Sao chép nhận định`:** Trong môi trường trình duyệt kiểm toán, bấm nút không tạo phản hồi thị giác. Cần xác nhận thêm hành vi thực tế trên trình duyệt người dùng cuối ở cả `localhost` và tên miền triển khai thật.
5. **Hệ thống thu thập & lưu trữ phía sau (`crawler_pipeline/`, PostgreSQL V2):** Theo giới hạn *Review & Planning Only*, báo cáo không chạy lại `run_pipeline.py` hay truy vấn trực tiếp PostgreSQL; các thông số về crawl hàng ngày và 124 QA checks được đối chiếu qua `docs/FINAL_INTEGRATION_AND_REPORT.md` và các tệp output trong `clean/`.
