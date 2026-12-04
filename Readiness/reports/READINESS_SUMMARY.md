# Báo cáo readiness: hệ thống Đánh giá đội bóng Ngoại hạng Anh

**Kết luận chung: PASS_WITH_WARNINGS** · 9970 trận, trận đã đá mới nhất 2026-12-02, HF revision `1301b13`, features.csv `0ef62c1c4770…` · tạo lúc 2026-12-04T18:14:59+07:00

## 1. Trạng thái từng mô-đun

| Mô-đun | Câu hỏi trả lời | Trạng thái | Điều kiện / lý do | Việc còn mở thuộc về |
|---|---|---|---|---|
| 1. Sức mạnh thật | Đội mạnh cỡ nào, thành tích có xứng với cách chơi không? | ⚠️ Dùng được, có điều kiện | một số đầu vào chỉ dùng từ mùa có dữ liệu (train_from) | — |
| 2. Hồ sơ phong cách | Đội chơi kiểu gì, so với các đội cùng sức mạnh? | ⚠️ Dùng được, có điều kiện | chỉ trục 1 ổn định giữa hai nửa dữ liệu (trục 1: 0.886, trục 2: 0.505; ngưỡng 0.7): web chỉ hiển thị trục đó và từng chỉ số | — |
| 3. Độ khó lịch thi đấu | Các trận sắp tới khó hay dễ? | ✅ Sẵn sàng | — | — |
| 4a. Nhận định trận | Trận tới ra sao? | ✅ Sẵn sàng | — | TV4, TV7 |
| 4b. Đội hình dự kiến | Ai sẽ ra sân? | ✅ Sẵn sàng | — | — |
| 5. Bảng kiểm chứng | Hệ thống đã đúng bao nhiêu? | ⚠️ Dùng được, có điều kiện | mới có 15 dự đoán đã có kết quả (cần 30): chưa công bố tỉ lệ đúng | — |

## 2. Ai cần làm gì

| Thành viên | Chặn | Cần làm | Thông tin | Mô-đun đang chờ người này |
|---|---|---|---|---|
| TV1 (Thu thập dữ liệu (crawler)) | 0 | 0 | 1 | — |
| TV2 (Tích hợp & làm sạch) | 0 | 0 | 0 | — |
| TV4 (EDA & cổng readiness) | 0 | 1 | 1 | 4a. Nhận định trận |
| TV6 (Web / dashboard) | 0 | 0 | 1 | — |
| TV7 (Huấn luyện mô hình) | 0 | 1 | 2 | 4a. Nhận định trận |

Chi tiết từng người: `ISSUES_<người>.md`. Giải thích mọi mã: `GIAI_THICH_MA.md`.

## 3. Lỗi chặn

Không có.

## 4. Nhận định trận: mức đóng góp của từng nhóm đặc trưng

Rolling-origin trên các mùa train + dev, CI 95 % bootstrap theo vòng đấu. Δ < 0: thêm nhóm làm mô hình tốt hơn.

| Test | Nhóm | Trận | Δ H/D/A | CI 95 % | Δ số bàn | CI 95 % | Holm p (H/D/A) |
|---|---|---|---|---|---|---|---|
| I1 | Elo | 3420 | -0.0947 | [-0.1066; -0.0815] | -0.1402 | [-0.1589; -0.1206] | 0.000 |
| I2 | Phong độ 5 trận | 3420 | -0.0011 | [-0.0022; +0.0001] | -0.0012 | [-0.0029; +0.0007] | 0.418 |
| I3 | Bảng xếp hạng | 3420 | -0.0004 | [-0.0010; +0.0002] | +0.0003 | [-0.0005; +0.0010] | 0.756 |
| I4 | Bàn thắng/thua tách nhà-khách | 3420 | +0.0007 | [-0.0000; +0.0014] | -0.0021 | [-0.0039; -0.0004] | 1.000 |
| I5 | xG Understat | 3378 | -0.0032 | [-0.0061; -0.0003] | -0.0030 | [-0.0073; +0.0013] | 0.198 |
| I6 | Sút trúng đích | 3420 | -0.0027 | [-0.0058; +0.0003] | -0.0041 | [-0.0076; -0.0006] | 0.450 |
| I7 | Phong độ so với kỳ vọng Elo | 3420 | -0.0001 | [-0.0013; +0.0011] | +0.0007 | [-0.0008; +0.0020] | 1.000 |
| I8 | Đối đầu | 3420 | +0.0002 | [-0.0010; +0.0015] | -0.0006 | [-0.0020; +0.0009] | 1.000 |
| I9 | Lợi thế sân nhà theo thời kỳ | 3420 | -0.0007 | [-0.0023; +0.0008] | -0.0007 | [-0.0019; +0.0004] | 1.000 |
| I10 | Phong độ đúng sân | 3420 | +0.0008 | [-0.0006; +0.0021] | -0.0031 | [-0.0054; -0.0007] | 1.000 |
| I11 | Lịch thi đấu | 3420 | +0.0004 | [-0.0010; +0.0018] | +0.0004 | [-0.0008; +0.0015] | 1.000 |
| I12 | Thống kê FotMob | 3390 | +0.0002 | [-0.0039; +0.0041] | -0.0014 | [-0.0050; +0.0019] | 1.000 |
| I13 | Không khán giả (COVID, DR-006 / Y7) | 3420 | +0.0002 | [-0.0006; +0.0011] | +0.0011 | [+0.0006; +0.0015] | 1.000 |

## 5. Sức mạnh thật: đầu vào nào dự báo tốt phần còn lại của mùa

| Test | Đầu vào thêm vào 'điểm/trận' | Dòng | Mùa đánh giá | R² nền → mới | Δ MSE | CI 95 % | Kết luận |
|---|---|---|---|---|---|---|---|
| P1 | Elo | 360 | 2015/16-2023/24 | 0.485 → 0.597 | -0.0278 | [-0.0434; -0.0133] | useful |
| P2 | Hiệu số bàn | 360 | 2015/16-2023/24 | 0.485 → 0.510 | -0.0061 | [-0.0148; +0.0019] | weak |
| P3 | Hiệu số xG Understat | 320 | 2016/17-2023/24 | 0.494 → 0.593 | -0.0253 | [-0.0376; -0.0132] | useful |
| P4 | Hiệu số xG FotMob | 80 | 2022/23-2023/24 | 0.479 → 0.583 | -0.0279 | [-0.0551; -0.0029] | useful |
| P5 | Hiệu số sút trúng đích | 356 | 2015/16-2023/24 | 0.505 → 0.571 | -0.0164 | [-0.0297; -0.0039] | useful |
| P6 | Hiệu số cơ hội lớn | 240 | 2018/19-2023/24 | 0.466 → 0.514 | -0.0122 | [-0.0244; -0.0007] | useful |

## 6. Hồ sơ phong cách

Chỉ số đạt: possession, passes, pass_accuracy, shots, shots_inside_box, shots_outside_box, big_chances, tackles, interceptions, clearances, duels_won, fouls, yellow_cards.
Trục phong cách (ổn định từng trục: trục 1 0.886, trục 2 0.505):
- Trục 1 (30%): pass_accuracy -0.40, possession -0.39, passes -0.38, shots_inside_box -0.37, shots -0.37
- Trục 2 (18%): interceptions +0.48, shots_outside_box +0.48, duels_won +0.45, big_chances -0.27, shots +0.25
- Trục 3 (16%): yellow_cards -0.50, fouls -0.48, tackles -0.43, passes +0.30, big_chances -0.26

## 7. Elo so với kết quả thật

Kỳ vọng trung bình 0.5805, thực tế 0.5833; lệch lớn nhất 0.022 (kỳ vọng 0.655 -> thực tế 0.633).

## 8. Tính chất của mục tiêu (train + dev)

- Tỉ lệ nhãn: H 46.0% · D 24.6% · A 29.3%
- Bàn thắng trung bình: nhà 1.535 · khách 1.173
- Mùa lệch lợi thế sân nhà: 2020/21 (37.9%, z = -3.31)

## 9. Thay đổi so với lần chạy trước

Không có đặc trưng nào đổi trạng thái.
