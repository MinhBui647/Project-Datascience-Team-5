# HƯỚNG DẪN ĐỌC BIỂU ĐỒ & CHỈ SỐ PHÂN TÍCH TRƯỚC TRẬN (PRE-MATCH VISUAL GUIDE)

**Mục đích:** Tài liệu dành cho người xem bóng đá, bình luận viên và chuyên gia phân tích đọc nhanh **Pre-Match Analytics Dashboard** từ 7 nhóm chỉ số đã được chuẩn hóa về **thang điểm 0–100** và **tỷ lệ %** (chỉ phục vụ trực quan hóa, hoàn toàn tách biệt với mô hình huấn luyện ML).

---

## 1. Quy ước Đọc Nhanh Thang điểm 0–100 (Áp dụng chung cho cả 7 Nhóm)

| Khoảng điểm (0–100) | Mức đánh giá | Màu hiển thị gợi ý | Ý nghĩa trực quan |
| :---: | :---: | :---: | :--- |
| **70 – 100** | **Rất mạnh / Nổi trội** | Xanh lá / Xanh dương đậm | Thuộc nhóm dẫn đầu giải đấu ở khía cạnh này; tự động gắn **Badge tích cực** |
| **40 – 69** | **Trung bình / Cân bằng** | Xám trung tính / Vàng nhạt | Duy trì ở mặt bằng chung của giải Ngoại hạng Anh |
| **0 – 39** | **Yếu / Cảnh báo** | Đỏ / Cam đậm | Điểm yếu rõ rệt dễ bị đối thủ khai thác; tự động gắn **Badge cảnh báo** |

---

## 2. Chi tiết 7 Nhóm Chỉ số, Biểu đồ Đề xuất & Quy tắc Nhận định Tự động

### 1. Chỉ số Áp đảo Thế trận & Ép sân (`dominance_score_100`, `dominance_pct`)
* **Công thức & Chuẩn hóa:** Tổng hợp tỷ trọng Cú sút (`40%`), Sút trúng đích (`35%`), Phạt góc (`25%`) — hòa trộn thêm Kiểm soát bóng (`20%`) từ mùa 2010/11 — qua trung bình mũ $\text{EWMA}_6$ (`.shift(1)`). Chuẩn hóa biên `[30%, 70%]` $\rightarrow$ `[0, 100]`.
* **Biểu đồ đề xuất:** **Radar 7 trục** + **Butterfly Bar** đối xứng hai đội.
* **Cách đọc & Badge tự động:**
  * $\ge 70$ điểm (**`Ép sân áp đảo`**): Đội kiểm soát hoàn toàn không gian, liên tục dồn ép đối phương về phần sân nhà.
  * $\le 30$ điểm (**`Chơi chịu trận`**): Đội thường xuyên nhường thế trận, phòng ngự số đông chờ phản công.

### 2. Khả năng Bùng nổ Hiệp 2 (`second_half_score_100`, `second_half_net_goals`, `second_half_goal_share_pct`)
* **Công thức & Chuẩn hóa:** Hiệu số bàn thắng riêng Hiệp 2 trung bình 10 trận $(G_{2H} - GA_{2H})$ chuẩn hóa biên `[-1.0, +1.0]` $\rightarrow$ `[0, 100]`; đi kèm tỷ trọng bàn thắng ghi trong Hiệp 2 (`%`) có làm mịn Bayesian (prior `55%`).
* **Biểu đồ đề xuất:** **Stacked Horizontal Bar (Hiệp 1 vs Hiệp 2 %)** + **Radar**.
* **Cách đọc & Badge tự động:**
  * $\ge 70$ điểm (**`Bùng nổ Hiệp 2`**): Thể lực cuối trận và ghế dự bị mạnh; rất giỏi ghi bàn định đoạt trận đấu sau phút 60.
  * $\le 30$ điểm (**`Hụt hơi cuối trận`**): Dễ xuống sức và thủng lưới vào cuối trận.

### 3. Bản lĩnh Giữ lợi thế & Lội ngược dòng (`resilience_score_100`, `lead_hold_pct`, `comeback_pct`)
* **Công thức & Chuẩn hóa:** Trong 10 trận gần nhất (`.shift(1)`), tính tỷ lệ thắng chung cuộc khi dẫn Hiệp 1 (`lead_hold_pct`, prior `80%`) và tỷ lệ giành điểm khi bị dẫn Hiệp 1 (`comeback_pct`, prior `20%`). Gộp `0.60 × LeadHold + 0.40 × Comeback` chuẩn hóa `[0.40, 0.78]` $\rightarrow$ `[0, 100]`.
* **Biểu đồ đề xuất:** **Dual Progress Bar** (% Giữ lợi thế / % Lội ngược dòng) + **Badge**.
* **Cách đọc & Badge tự động:**
  * $\ge 72$ điểm (**`Bản lĩnh thép`**): Mở tỉ số là gần như nắm chắc 3 điểm và không dễ buông xuôi khi bị dẫn bàn.
  * $\le 30$ điểm (**`Dễ đánh rơi lợi thế`**): Tâm lý mong manh, thường xuyên bị gỡ hòa hoặc thua ngược dù khởi đầu tốt.

### 4. Chất lượng Cơ hội & Mức độ Xâm nhập Vòng cấm (`chance_quality_score_100`, `xg_per_shot`)
* **Công thức & Chuẩn hóa:** Kết hợp tỷ lệ sút trong vòng cấm (`shots_inside_box / shots`), số lần chạm bóng vòng cấm (`touches_opp_box`) và tỷ lệ sút trúng đích (`SOT / Shots`) trong 10 trận (`.shift(1)`). Trước mùa 2016/17 tự động lùi về tổ hợp đại diện `SOT/Shots` + `SOT + 0.5 × Corners`. Chuẩn hóa `[0.42, 0.68]` $\rightarrow$ `[0, 100]`.
* **Biểu đồ đề xuất:** **Radar** + **Kích thước điểm trên Bản đồ Phong cách 20 đội**.
* **Cách đọc & Badge tự động:**
  * $\ge 72$ điểm (**`Khoan phá vòng cấm`**): Biết cách đưa bóng sát khung thành tạo cơ hội ăn bàn rõ rệt thay vì sút xa cầu may.

### 5. Độ Sắc bén Dứt điểm (`finishing_score_100`, `finishing_conv_pct`, `finishing_over_xg`)
* **Công thức & Chuẩn hóa:** Tỷ lệ chuyển hóa cú sút trúng đích thành bàn trong 10 trận (`.shift(1)`, làm mịn Bayesian với prior `25%`), chuẩn hóa biên `[16%, 44%]` $\rightarrow$ `[0, 100]`.
* **Biểu đồ đề xuất:** **Trục tung của Bản đồ Phong cách 20 đội** + **Butterfly Bar** + **Badge**.
* **Cách đọc & Badge tự động:**
  * $\ge 70$ điểm (**`Dứt điểm sát thủ`**): Hàng công chắt chiu cơ hội cực ngọt, không cần sút nhiều vẫn dễ có bàn thắng.
  * $\le 30$ điểm (**`Chân gỗ / Phung phí`**): Bỏ lỡ nhiều cơ hội ngon ăn, dễ rơi vào cảnh "ép sân nhưng không ghi được bàn".

### 6. Lịch sử Bàn thắng Đối đầu H2H (`h2h_goal_tempo_score_100`, `h2h_avg_total_goals`, `h2h_over25_pct`, `home/away_h2h_edge_score_100`)
* **Công thức & Chuẩn hóa:** Tổng bàn thắng trung bình và tỷ lệ nổ Tài 2.5 trong 5 lần gặp gần nhất của đúng cặp đấu (`.shift(1)`, Bayesian shrinkage $k=3$ về trung bình giải `2.75` bàn & `52%` Tài). Chuẩn hóa nhịp độ bàn `[1.80, 3.80]` $\rightarrow$ `[0, 100]`.
* **Biểu đồ đề xuất:** **Đồng hồ Bán nguyệt (Semi-circle Gauge)** cho Nhịp độ Tài/Xỉu + **Trục H2H trên Radar**.
* **Cách đọc & Badge tự động:**
  * $\ge 65$ điểm (**`H2H Mưa bàn thắng`**): Hai đội thường đá cởi mở mỗi khi chạm trán, xác suất nổ Tài 2.5 cao.
  * $\le 35$ điểm (**`H2H Giằng co ít bàn`**): Lịch sử đối đầu khan hiếm bàn thắng, dễ về tỉ số sát nút `0-0`, `1-0`, `1-1`.

### 7. Bất đối xứng Sân bãi (`home_venue_score_100`, `away_venue_score_100`)
* **Công thức & Chuẩn hóa:** Đo phần hiệu suất trội thêm khi đá đúng sân nhà của chủ nhà (`home_fortress_raw`, chuẩn hóa `[-1.5, +1.8]` $\rightarrow$ `[0, 100]`) và bản lĩnh khi đi khách của đội khách (`away_travel_raw`, chuẩn hóa `[-1.8, +1.5]` $\rightarrow$ `[0, 100]`).
* **Biểu đồ đề xuất:** **Diverging Horizontal Bar** + **Badge**.
* **Cách đọc & Badge tự động:**
  * Đội nhà $\ge 70$ (**`Pháo đài sân nhà`**): Đá tại tổ ấm bùng nổ vượt trội so với mặt bằng chung của chính họ.
  * Đội khách $\le 30$ (**`Yếu bóng vía xa nhà`**): Thường xuyên đánh mất phong độ và thủng lưới nhiều hơn hẳn mỗi khi rời sân nhà.

---

## 3. Cách Tái tạo Biểu đồ cho Bất kỳ Trận đấu nào
```bash
cd "PreMatch_Visual_Analytics"

# Tạo toàn bộ dữ liệu CSV + 2 Dashboard mẫu + Bản đồ 20 đội mùa 2025/26
python build_prematch_dashboard.py

# Vẽ Dashboard cho 1 trận cụ thể bất kỳ theo tên đội & mùa giải
python build_prematch_dashboard.py --home "Arsenal" --away "Chelsea" --season "2025/26"
```
