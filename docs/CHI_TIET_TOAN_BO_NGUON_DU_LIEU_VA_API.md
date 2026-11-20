# ÁNH XẠ 1 - 1 CHI TIẾT TOÀN BỘ FILE THU THẬP DỮ LIỆU (CRAWL DATA)
## DỰ ÁN DỰ ĐOÁN KẾT QUẢ & TỈ SỐ NGOẠI HẠNG ANH (PREMIER LEAGUE)
**Phần phụ trách: Web Crawling & Data Ingestion (Lê Trường Giang - MSSV: 202416187)**

---

## 1. PHẠM VI DỮ LIỆU THU THẬP

Hệ thống cào và lưu trữ dữ liệu thô của dự án chỉ nằm trong đúng **2 thư mục**:
1. `raw_data/`: Chứa toàn bộ dữ liệu nền tảng lịch sử (2000/01 đến 2025/26) và các bản sao lưu.
2. `2026_2027_new/`: Chứa toàn bộ dữ liệu cào cập nhật hàng ngày cho mùa giải đang diễn ra (2026/27).

Mọi tệp dữ liệu trong 2 thư mục này được ánh xạ 1 - 1 về nguồn cung cấp, phương thức thu thập và nội dung thông tin chứa bên trong.

---

## 2. ÁNH XẠ CHI TIẾT THƯ MỤC `2026_2027_new/` (MÙA GIẢI HIỆN TẠI 2026/27)

Thư mục này nhận dữ liệu từ quy trình tự động hóa GitHub Actions chạy hàng ngày lúc 03:00 UTC (`crawler_pipeline/daily_raw_crawler.py`).

| STT | Tên File / Cụm File | Nguồn Cung Cấp | Phương Thức Thu Thập | Định Dạng & Dung Lượng | Thông Tin Chứa Bên Trong |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **1** | `football_data_raw_2627.csv` | Football-Data.co.uk<br>`https://www.football-data.co.uk/mmz4281/2627/E0.csv` | HTTP GET định kỳ (Tải file CSV tích lũy cả mùa) | CSV<br>(~30 KB, 60 dòng) | Kết quả 60 trận đã đấu mùa 2026/27: ngày giờ (`Date`, `Time`), đội nhà/khách (`HomeTeam`, `AwayTeam`), tỷ số FT/HT (`FTHG`, `FTAG`, `HTHG`, `HTAG`), kết quả (`FTR`, `HTR`), sút (`HS`, `AS`, `HST`, `AST`), phạt góc (`HC`, `AC`), phạm lỗi (`HF`, `AF`), thẻ vàng/đỏ (`HY`, `AY`, `HR`, `AR`), trọng tài (`Referee`), tỷ lệ cược mở/đóng 1X2 từ Bet365, Pinnacle, William Hill, Betfair, kèo chấp Châu Á (AH) và kèo Tài/Xỉu (O/U). |
| **2** | `fotmob_fixtures_2026_2027.json` | FotMob REST API<br>`https://www.fotmob.com/api/data/leagues?id=47&season=2026%2F2027` | FotMob API Call | JSON<br>(~902 KB) | Danh mục toàn bộ 380 trận đấu của mùa 2026/27: `id` (FotMob Match ID), thời gian thi đấu chuẩn UTC, ID câu lạc bộ, trạng thái hoàn thành (`status.finished`), tỷ số khi trận đấu kết thúc. |
| **3** | `fpl_bootstrap_latest.json` | Fantasy Premier League Official API<br>`https://fantasy.premierleague.com/api/bootstrap-static/` | Official REST API Call | JSON<br>(~1.9 MB) | Snapshot tổng thể mùa 2026/27: 20 CLB (`teams`: chỉ số sức mạnh công/thủ sân nhà/khách `strength_*`), danh sách toàn bộ cầu thủ (`elements`: vị trí, giá tiền, % sở hữu, chỉ số ICT `influence`, `creativity`, `threat`, tình trạng chấn thương `news`, `chance_of_playing_next_round`), và danh mục 38 vòng đấu (`events`). |
| **4** | `fpl_fixtures_latest.json` | Fantasy Premier League Official API<br>`https://fantasy.premierleague.com/api/fixtures/` | Official REST API Call | JSON<br>(~281 KB) | Lịch thi đấu 380 trận mùa 2026/27 kèm chỉ số độ khó lịch thi đấu FDR (`team_h_difficulty`, `team_a_difficulty` theo thang điểm 1-5), mã trận, bàn thắng, kiến tạo, điểm bonus FPL của các trận đã kết thúc. |
| **5** | `understat_raw_2026_2027.json` | Understat AJAX Endpoint<br>`https://understat.com/getLeagueData/EPL/2026` | Understat API Call (Header: `X-Requested-With: XMLHttpRequest`) | JSON<br>(~302 KB) | Toàn bộ lịch thi đấu và số liệu tổng kết mùa 2026/27 của Understat: mảng `dates` (gồm `id` trận Understat, ngày giờ, tỷ số, tổng $xG$ đội nhà, $xG$ đội khách, cờ hoàn thành `isResult`), thống kê CLB trong `teams`, thống kê cầu thủ trong `players`. |
| **6** | `weather_cache_2026_2027.json` | Open-Meteo Archive API<br>`https://archive-api.open-meteo.com/v1/archive` | Open-Meteo REST API Call (theo tọa độ GPS sân và giờ bóng lăn) | JSON<br>(~6 KB) | Bộ đệm thời tiết cho các trận mùa 2026/27 ánh xạ theo khóa `{lat}_{lon}_{date}_{hour}` gồm: nhiệt độ mặt sân (`temp` - °C), độ ẩm (`humidity` - %), lượng mưa (`precipitation` - mm), tốc độ gió (`wind` - km/h), mã hiện tượng thời tiết WMO (`weather_code`). |
| **7** | `matches/fotmob/{match_id}.json`<br>*(Tập hợp 60 file tương ứng 60 trận đã đấu)* | FotMob REST API<br>`https://www.fotmob.com/api/data/matchDetails?matchId={match_id}` | FotMob API Call (Cào tăng tiến theo Delta) | 60 file JSON<br>(~250-400 KB/file) | Biên bản chi tiết từng trận đấu: `content.lineup` (đội hình 11 cầu thủ đá chính, dự bị, vị trí sa bàn, sơ đồ chiến thuật formation `4-3-3`, `4-2-3-1`, HLV 2 đội), `content.shotmap.shots` (tọa độ vị trí dứt điểm mét thực tế $x, y$, tọa độ mặt phẳng khung thành $x, y$, $xG$, $xGOT$, cầu thủ sút), `content.stats` (54 chỉ số kiểm soát bóng, chạm bóng trong vòng cấm, tắc bóng), `content.momentum` (chuỗi áp lực từng phút 1 đến 90), `content.playerStats` (chấm điểm rating FotMob từng cầu thủ). |
| **8** | `matches/understat/{match_id}.json`<br>*(Tập hợp 60 file tương ứng 60 trận đã đấu)* | Understat AJAX Endpoint<br>`https://understat.com/getMatchData/{match_id}` | Understat API Call (Cào tăng tiến theo Delta) | 60 file JSON<br>(~30-45 KB/file) | Chi tiết thông số kỳ vọng từng trận: mảng `shots` (toàn bộ các cú sút kèm tọa độ chuẩn hóa $X, Y \in [0, 1]$, $xG$, tình huống bóng sống/cố định/phạt góc/penalty, chân sút, người kiến tạo `player_assisted`, hành động trước đó `lastAction`) và đối tượng `rosters` (danh sách cầu thủ ra sân kèm 2 chỉ số triển khai bóng `xGChain`, `xGBuildup`). |
| **9** | `heatmaps/sample_match_5795363_Arsenal_vs_Coventry_City/`<br>*(Dữ liệu mẫu bản đồ nhiệt trận khai màn)* | FotMob Heatmap API<br>`https://www.fotmob.com/api/data/heatmap/match/{id}/heatmaps` | FotMob REST API & Vector Rendering | Thư mục chứa 2 file JSON và 31 file ảnh SVG | Bản đồ nhiệt mẫu trận Arsenal vs Coventry City: `heatmap_raw.json` (chứa template SVG và chuỗi vòng tròn nhiệt của toàn bộ cầu thủ), `player_touch_coordinates.json` (mảng tọa độ chạm bóng $x, y$ trích xuất chuẩn hóa trên sân $105\text{m} \times 68\text{m}$), và thư mục `svg/` chứa 31 file ảnh SVG bản đồ nhiệt hoàn chỉnh có nền sân bóng thực tế cho từng cầu thủ ra sân. |

---

## 3. BẢNG DANH MỤC THUỘC TÍNH THU THẬP MÙA 2026 - 2027 (PHÂN CHIA 3 NHÓM)

Dưới đây là bảng phân loại toàn bộ các thuộc tính thực tế thu thập được trong mùa giải 2026 - 2027 (tại thư mục `2026_2027_new/`), chia làm 3 nhóm theo đúng yêu cầu: **Thống kê đội bóng**, **Thống kê trận đấu**, và **Thống kê cầu thủ**.

---

### 3.1. NHÓM 1: THỐNG KÊ ĐỘI BÓNG (TEAM / CLUB STATISTICS)

| STT | Tên thuộc tính | Ý nghĩa thuộc tính (Ứng dụng nếu có) | Nguồn |
| :---: | :--- | :--- | :--- |
| 1 | `name` / `short_name` | Tên câu lạc bộ và mã viết tắt 3 ký tự chuẩn hóa (ARS, MCI, CHE...). Dùng làm khóa nhận diện thực thể CLB toàn hệ thống. | FPL / FotMob / Understat / Football-Data |
| 2 | `strength` | Điểm đánh giá sức mạnh tổng thể của CLB do ban chuyên môn Premier League xếp hạng (thang 1 - 5). Dùng làm trọng số sức mạnh ban đầu. | FPL Official API |
| 3 | `strength_overall_home` | Điểm sức mạnh tổng thể của CLB khi thi đấu trên sân nhà. Dùng lượng hóa lợi thế sân nhà của từng đội bóng. | FPL Official API |
| 4 | `strength_overall_away` | Điểm sức mạnh tổng thể của CLB khi thi đấu trên sân khách. Dùng lượng hóa năng lực khi phải đá sân khách. | FPL Official API |
| 5 | `strength_attack_home` | Chỉ số sức công phá hàng công khi thi đấu tại sân nhà. Dùng dự báo số bàn thắng kỳ vọng sân nhà. | FPL Official API |
| 6 | `strength_attack_away` | Chỉ số sức công phá hàng công khi thi đấu tại sân khách. Dùng dự báo số bàn thắng kỳ vọng sân khách. | FPL Official API |
| 7 | `strength_defence_home` | Chỉ số phòng ngự khi thi đấu tại sân nhà. Dùng dự báo xác suất sạch lưới và số bàn thua sân nhà. | FPL Official API |
| 8 | `strength_defence_away` | Chỉ số phòng ngự khi thi đấu tại sân khách. Dùng dự báo số bàn thua sân khách. | FPL Official API |
| 9 | `played`, `win`, `draw`, `loss` | Số trận đã đấu, số trận thắng, hòa, thua tích lũy từ đầu mùa đến thời điểm khảo sát. Dùng tính tỷ lệ thắng và điểm trung bình mỗi trận (PPG). | FPL / Understat |
| 10 | `points` (`pts`) | Tổng số điểm đạt được trên bảng xếp hạng Premier League. Dùng làm biến vị thế và động lực thi đấu. | FPL / Understat |
| 11 | `form` | Điểm phong độ tổng hợp của đội bóng qua các vòng đấu gần nhất do ban chuyên môn tính toán. | FPL Official API |
| 12 | `formation` | Sơ đồ chiến thuật đội hình ra sân (ví dụ: `4-2-3-1`, `4-3-3`, `3-4-2-1`). Dùng phân tích tương quan chiến thuật giữa 2 đội (Tactical matchup). | FotMob |
| 13 | `xG` (Team History) | Tổng số bàn thắng kỳ vọng của đội trong từng vòng đấu đã qua. Dùng tính trung bình trượt phong độ tấn công kỳ vọng (`xg5`). | Understat |
| 14 | `xGA` (Team History) | Tổng số bàn thua kỳ vọng của đội trong từng vòng đấu đã qua. Dùng tính trung bình trượt phong độ phòng ngự kỳ vọng (`xga5`). | Understat |
| 15 | `npxG` (Team History) | Bàn thắng kỳ vọng không tính phạt đền (Non-penalty xG). Đo lường chất lượng cơ hội phối hợp mở thực tế. | Understat |
| 16 | `npxGA` (Team History) | Bàn thua kỳ vọng không tính phạt đền. Đo lường độ vững chắc thực sự của khối phòng ngự. | Understat |
| 17 | `npxGD` | Hiệu số bàn thắng kỳ vọng không tính phạt đền ($npxG - npxGA$). Thước đo phong độ chuẩn xác nhất loại trừ yếu tố may rủi penalty. | Understat |
| 18 | `ppda` | Số đường chuyền đối phương thực hiện được trên mỗi hành động phòng ngự của đội (Passes per Defensive Action). Đo cường độ pressing tầm cao (càng thấp pressing càng dữ dội). | Understat |
| 19 | `ppda_allowed` | Chỉ số PPDA đối phương áp đặt lên đội bóng. Đo lường khả năng cầm bóng thoát pressing của đội. | Understat |
| 20 | `deep` | Số đường chuyền thành công vào khu vực 20 mét tính từ khung thành đối phương. Đo lường mức độ đe dọa tiếp cận vòng cấm. | Understat |
| 21 | `deep_allowed` | Số đường chuyền nguy hiểm đối phương đưa được vào phạm vi 20 mét của đội nhà. Đo lường khả năng phong tỏa khoảng trống trước cấm địa. | Understat |
| 22 | `xpts` | Điểm số kỳ vọng (Expected Points) tính từ mô hình mô phỏng xác suất. So sánh $pts - xpts$ để phát hiện đội đang may mắn hay đen đủi so với phong độ thực. | Understat |

---

### 3.2. NHÓM 2: THỐNG KÊ TRẬN ĐẤU (MATCH STATISTICS & CONTEXT)

| STT | Tên thuộc tính | Ý nghĩa thuộc tính (Ứng dụng nếu có) | Nguồn |
| :---: | :--- | :--- | :--- |
| 1 | `Date`, `Time` | Ngày và giờ bóng lăn (UTC / giờ địa phương). Dùng phân định ranh giới trước trận (Point-in-Time) đảm bảo Zero Data Leakage. | Football-Data.co.uk / FotMob / Understat |
| 2 | `HomeTeam`, `AwayTeam` | Tên hai câu lạc bộ chủ nhà và đội khách. Khóa ghép nối dữ liệu giữa các nguồn. | Football-Data.co.uk / FotMob / Understat |
| 3 | `Referee` | Tên trọng tài chính điều khiển trận đấu. Dùng tính tỷ lệ phạt thẻ và xu hướng bắt penalty của trọng tài trước trận. | Football-Data.co.uk |
| 4 | `team_h_difficulty`, `team_a_difficulty` | Chỉ số độ khó trận đấu FDR (Fixture Difficulty Rating: 1 - 5) do Premier League chấm cho đội nhà và đội khách. | FPL Official API |
| 5 | `temp` | Nhiệt độ không khí tại sân lúc bóng lăn (°C). Biến bối cảnh khí tượng. | Open-Meteo Archive API |
| 6 | `humidity` | Độ ẩm tương đối của không khí tại sân (%). | Open-Meteo Archive API |
| 7 | `precipitation` | Lượng mưa tích lũy trong khung giờ diễn ra trận đấu (mm). Đánh giá mặt sân trơn ướt ảnh hưởng lối chơi ban bật. | Open-Meteo Archive API |
| 8 | `wind` | Vận tốc gió giật tại sân (km/h). Đánh giá ảnh hưởng đến các đường bóng bổng và cố định. | Open-Meteo Archive API |
| 9 | `weather_code` | Mã hiện tượng thời tiết WMO (Code 0: quang đãng, Code 61-65: mưa, Code 71-75: tuyết). | Open-Meteo Archive API |
| 10 | `FTHG`, `FTAG` | Số bàn thắng cả trận của đội nhà và đội khách (Full Time Goals). Nhãn mục tiêu dự đoán tỷ số. | Football-Data.co.uk |
| 11 | `FTR` | Kết quả cả trận (Full Time Result: H = Home win, D = Draw, A = Away win). Nhãn mục tiêu chính cho bài toán phân loại 1X2. | Football-Data.co.uk |
| 12 | `HTHG`, `HTAG` | Số bàn thắng trong hiệp 1 của đội nhà và đội khách (Half Time Goals). Nhãn dự đoán kết quả nửa trận. | Football-Data.co.uk |
| 13 | `HTR` | Kết quả hiệp 1 (Half Time Result: H/D/A). | Football-Data.co.uk |
| 14 | `HS`, `AS` | Tổng số cú sút của đội nhà và đội khách (Home/Away Shots). | Football-Data.co.uk / FotMob |
| 15 | `HST`, `AST` | Số cú sút trúng đích của đội nhà và đội khách (Shots on Target). Dùng tính hiệu suất sút trúng đích. | Football-Data.co.uk / FotMob |
| 16 | `ShotsOffTarget` | Số cú sút đi chệch khung thành của hai đội. | FotMob |
| 17 | `blocked_shots` | Số cú sút bị hậu vệ đối phương cản phá. | FotMob |
| 18 | `shots_inside_box` | Số cú sút được thực hiện từ bên trong vòng cấm địa 16m50. Đo khả năng xuyên phá hàng thủ. | FotMob |
| 19 | `shots_outside_box` | Số cú sút được thực hiện từ ngoài vòng cấm (sút xa). | FotMob |
| 20 | `shots_woodwork` | Số lần dứt điểm trúng cột dọc hoặc xà ngang. | FotMob |
| 21 | `HC`, `AC` (`corners`) | Số quả phạt góc của đội nhà và đội khách. Dùng tính xu hướng ép biên và bóng cố định. | Football-Data.co.uk / FotMob |
| 22 | `HF`, `AF` (`fouls`) | Số pha phạm lỗi của đội nhà và đội khách. | Football-Data.co.uk / FotMob |
| 23 | `HY`, `AY` (`yellow_cards`) | Số thẻ vàng của đội nhà và đội khách. | Football-Data.co.uk / FotMob |
| 24 | `HR`, `AR` (`red_cards`) | Số thẻ đỏ của đội nhà và đội khách. Yếu tố gây biến dạng đột ngột thế trận. | Football-Data.co.uk / FotMob |
| 25 | `Offsides` | Số lần hai đội bị thổi phạt việt vị. | FotMob |
| 26 | `BallPossesion` | Tỷ lệ phần trăm kiểm soát bóng (%) của hai đội. Đo lường lối chơi áp đặt hay phòng ngự lùi sâu. | FotMob |
| 27 | `expected_goals` (`xG` / `HxG`, `AxG`) | Bàn thắng kỳ vọng cả trận của đội nhà và đội khách. Thước đo cơ hội thực tế vượt trội hơn số bàn thắng thô. | Understat / FotMob / Football-Data |
| 28 | `expected_goals_open_play` | Bàn thắng kỳ vọng sinh ra từ các pha phối hợp bóng sống. | FotMob |
| 29 | `expected_goals_set_play` | Bàn thắng kỳ vọng sinh ra từ các tình huống bóng chết (đá phạt, phạt góc). | FotMob |
| 30 | `expected_goals_non_penalty` (`npxG`) | Bàn thắng kỳ vọng không tính phạt đền cả trận. | FotMob / Understat |
| 31 | `expected_goals_on_target` (`xGOT`) | Bàn thắng kỳ vọng sau khi bóng đã đi trúng hướng khung thành (đo độ hiểm của đường bóng). | FotMob |
| 32 | `big_chance` | Số cơ hội ghi bàn rõ rệt (mười mươi) tạo ra trong trận. | FotMob |
| 33 | `big_chance_missed` | Số cơ hội rõ rệt bị bỏ lỡ đáng tiếc. | FotMob |
| 34 | `passes` | Tổng số đường chuyền thực hiện trong trận của hai đội. | FotMob |
| 35 | `accurate_passes` | Số đường chuyền chính xác và tỷ lệ chuyền bóng chính xác (%). Đo độ nhuyễn trong triển khai lối chơi. | FotMob |
| 36 | `own_half_passes` / `opposition_half_passes` | Số đường chuyền bên phần sân nhà và sân đối phương. | FotMob |
| 37 | `long_balls_accurate` | Số đường chuyền dài chính xác (số lần và %). Đo lường mức độ dùng bóng dài. | FotMob |
| 38 | `accurate_crosses` | Số pha tạt cánh chính xác (số lần và %). Đo hiệu quả tấn công biên. | FotMob |
| 39 | `touches_opp_box` | Số lần chạm bóng trong vòng cấm đối phương. Thước đo sức ép vòng cấm. | FotMob |
| 40 | `tackles` | Số pha tắc bóng thành công của hai đội. | FotMob |
| 41 | `interceptions` | Số pha cắt đường chuyền thành công. | FotMob |
| 42 | `shot_blocks` | Số lần lăn xả chặn cú sút của đối phương. | FotMob |
| 43 | `clearances` | Số pha phá bóng giải nguy của hàng phòng ngự. | FotMob |
| 44 | `keeper_saves` | Số pha cứu thua của thủ môn hai đội. | FotMob |
| 45 | `duel_won` | Số pha tranh chấp tay đôi chiến thắng. Đo độ thắng thế về thể lực và đối đầu 1v1. | FotMob |
| 46 | `ground_duels_won` | Tỷ lệ thắng tranh chấp tay đôi trên mặt đất (%). | FotMob |
| 47 | `aerials_won` | Tỷ lệ thắng không chiến trên không (%). | FotMob |
| 48 | `dribbles_succeeded` | Số pha rê bóng qua người thành công (số lần và %). | FotMob |
| 49 | `physical_metrics_distance_covered` | Tổng quãng đường di chuyển của cả đội trong trận (mét). Đo tổng thể lực tiêu hao. | FotMob |
| 50 | `physical_metrics_running` | Quãng đường chạy bộ cường độ trung bình (mét). | FotMob |
| 51 | `physical_metrics_sprinting` | Quãng đường bứt tốc nước rút cường độ cao (mét). | FotMob |
| 52 | `physical_metrics_number_of_sprints` | Số lần bứt tốc nước rút trong trận. Đo cường độ pressing và tốc độ trận đấu. | FotMob |
| 53 | `momentum` | Mảng 90 giá trị thể hiện xung lực ép sân theo từng phút (1 - 90). Dùng phân tích diễn biến thế trận thời gian thực (in-play). | FotMob |
| 54 | `shot_x`, `shot_y` | Tọa độ vị trí vung chân sút trên sân (mét thực hoặc tỷ lệ $[0, 1]$). Dùng vẽ biểu đồ nhiệt cú sút (Shotmap). | FotMob / Understat |
| 55 | `onGoalShot` (`goalCrossedY`, `goalCrossedZ`) | Tọa độ điểm bóng bay cắt qua mặt phẳng khung thành. Đo độ hiểm hóc góc sút. | FotMob |
| 56 | `situation` | Tình huống dẫn đến cú sút (Bóng sống, Cố định, Phạt góc, Penalty, Đá phạt trực tiếp). | Understat / FotMob |
| 57 | `shotType` | Bộ phận tiếp xúc dứt điểm (Chân trái, Chân phải, Đánh đầu). | Understat / FotMob |
| 58 | `lastAction` | Hành động ngay trước cú dứt điểm (Chọc khe, Tạt bóng, Chuyền ngang, Rê bóng, Tranh chấp). | Understat |
| 59 | `B365H`, `B365D`, `B365A` | Tỷ lệ cược mở 1X2 của nhà cái Bet365. Dùng tính xác suất ngụ ý (Implied Probability) làm benchmark. | Football-Data.co.uk |
| 60 | `PSH`, `PSD`, `PSA` | Tỷ lệ cược mở 1X2 của nhà cái Pinnacle (chuẩn đối sánh sắc bén nhất). | Football-Data.co.uk |
| 61 | `AvgH`, `AvgD`, `AvgA` | Tỷ lệ cược mở trung bình của toàn bộ các nhà cái trên thị trường. | Football-Data.co.uk |
| 62 | `MaxH`, `MaxD`, `MaxA` | Tỷ lệ cược mở cao nhất trên thị trường. | Football-Data.co.uk |
| 63 | `B365CH`, `B365CD`, `B365CA` | Tỷ lệ cược đóng 1X2 của Bet365 ngay sát giờ bóng lăn (sau khi đã có đội hình chính thức). | Football-Data.co.uk |
| 64 | `AvgCH`, `AvgCD`, `AvgCA` | Tỷ lệ cược đóng trung bình thị trường sát giờ bóng lăn. Phản ánh thông tin dòng tiền chốt. | Football-Data.co.uk |
| 65 | `B365>2.5`, `B365<2.5` (`Avg>2.5`, `Avg<2.5`) | Kèo Tài / Xỉu tổng số bàn thắng 2.5 trái. Dùng dự đoán xác suất trận đấu nhiều hay ít bàn thắng. | Football-Data.co.uk |
| 66 | `AHh` | Mức chấp kèo Châu Á (Handicap line: -0.5, -1.0, +0.25...). Lượng hóa trực tiếp khoảng cách sức mạnh bằng số bàn chấp. | Football-Data.co.uk |
| 67 | `B365AHH`, `B365AHA` | Tỷ lệ cược chấp Châu Á mở của Bet365. | Football-Data.co.uk |
| 68 | `B365CAHH`, `B365CAHA` | Tỷ lệ cược chấp Châu Á đóng của Bet365 sát giờ bóng lăn. | Football-Data.co.uk |
| 69 | `attackingZones` | Tỷ lệ % phân bổ các pha hãm thành qua Cánh trái (`left`), Trung lộ (`center`), Cánh phải (`right`) chia theo hiệp 1, hiệp 2 và cả trận. Đo lường hướng tấn công chủ đạo của hai đội. | FotMob |
| 70 | `player_throws` | Tổng số lần ném biên của hai đội trong trận đấu. | FotMob |
| 71 | `BVH`, `BVD`, `BVA` (`BVCH`, `BVCD`, `BVCA`) | Tỷ lệ cược 1X2 mở và đóng của nhà cái BetVictor. | Football-Data.co.uk |
| 72 | `BWH`, `BWD`, `BWA` (`BWCH`, `BWCD`, `BWCA`) | Tỷ lệ cược 1X2 mở và đóng của nhà cái Betway. | Football-Data.co.uk |
| 73 | `PPH`, `PPD`, `PPA` (`PPCH`, `PPCD`, `PPCA`) | Tỷ lệ cược 1X2 mở và đóng của nhà cái Paddy Power. | Football-Data.co.uk |
| 74 | `SKBH`, `SKBD`, `SKBA` (`SKBCH`, `SKBCD`, `SKBCA`) | Tỷ lệ cược 1X2 mở và đóng của nhà cái SkyBet. | Football-Data.co.uk |
| 75 | `BFEH`, `BFED`, `BFEA` (`BFECH`, `BFECD`, `BFECA`) | Tỷ lệ cược 1X2 mở và đóng của sàn giao dịch Betfair Exchange (phản ánh dòng tiền cược P2P). | Football-Data.co.uk |
| 76 | `MaxC>2.5`, `MaxC<2.5` (`AvgC>2.5`, `AvgC<2.5`) | Tỷ lệ cược đóng Tài / Xỉu 2.5 bàn cao nhất và trung bình thị trường sát giờ bóng lăn. | Football-Data.co.uk |
| 77 | `AHCh`, `MaxCAHH`, `MaxCAHA` (`AvgCAHH`, `AvgCAHA`) | Mức chấp kèo Châu Á đóng và tỷ lệ ăn tiền sát giờ thi đấu (Closing Asian Handicap). Đo biến động kèo chấp. | Football-Data.co.uk |

---

### 3.3. NHÓM 3: THỐNG KÊ CẦU THỦ (PLAYER STATISTICS & PERFORMANCE)

| STT | Tên thuộc tính | Ý nghĩa thuộc tính (Ứng dụng nếu có) | Nguồn |
| :---: | :--- | :--- | :--- |
| 1 | `first_name`, `second_name`, `web_name` | Họ, tên và tên hiển thị trên áo đấu. Dùng định danh cá nhân cầu thủ. | FPL / FotMob / Understat |
| 2 | `birth_date` | Ngày sinh của cầu thủ. Dùng tính độ tuổi chính xác tại ngày diễn ra trận đấu. | FPL Official API |
| 3 | `element_type` (`position`) | Vị trí thi đấu chính (1: GK - Thủ môn, 2: DEF - Hậu vệ, 3: MID - Tiền vệ, 4: FWD - Tiền đạo). Dùng phân nhóm vị trí. | FPL / Understat / FotMob |
| 4 | `squad_number` (`shirtNumber`) | Số áo thi đấu của cầu thủ. | FPL / FotMob |
| 5 | `team` (`team_code`, `team_title`) | Đội bóng chủ quản đang thi đấu. | FPL / Understat / FotMob |
| 6 | `chance_of_playing_next_round` | Khả năng ra sân vòng tiếp theo ($0\%, 25\%, 50\%, 75\%, 100\%$). Đo lường tổn thất lực lượng trước giờ thi đấu. | FPL Official API |
| 7 | `news` | Báo cáo chi tiết về tình trạng chấn thương hoặc án phạt treo giò. | FPL Official API |
| 8 | `now_cost` | Mức giá niêm yết của cầu thủ trong Fantasy Premier League (£0.1m, ví dụ 125 = £12.5 triệu). Đại diện cho đẳng cấp và chất lượng cầu thủ. | FPL Official API |
| 9 | `selected_by_percent` | Tỷ lệ người chơi sở hữu cầu thủ (%). Đo mức độ tin tưởng của cộng đồng. | FPL Official API |
| 10 | `transfers_in`, `transfers_out` | Số lượt chuyển nhượng mua vào / bán ra trong tuần. Đo biến động phong độ và kỳ vọng. | FPL Official API |
| 11 | `total_points` | Tổng điểm thưởng tích lũy của cầu thủ từ đầu mùa. | FPL Official API |
| 12 | `points_per_game` | Điểm số trung bình mỗi trận đã đấu. | FPL Official API |
| 13 | `form` | Điểm số phong độ bình quân qua các vòng đấu gần nhất (30 ngày). Dùng làm đặc trưng phong độ cá nhân trước trận. | FPL Official API |
| 14 | `minutes` (`time`) | Tổng số phút thi đấu từ đầu mùa. Đo mức độ cày ải và vai trò trụ cột. | FPL / Understat |
| 15 | `starts` | Số trận có tên trong đội hình xuất phát 11 người. | FPL Official API |
| 16 | `goals_scored` (`goals`) | Số bàn thắng ghi được từ đầu mùa. | FPL / Understat |
| 17 | `assists` | Số đường kiến tạo thành bàn từ đầu mùa. | FPL / Understat |
| 18 | `clean_sheets` | Số trận giữ sạch lưới khi có mặt trên sân (với GK và hậu vệ). | FPL Official API |
| 19 | `goals_conceded` | Số bàn thua phải nhận khi thi đấu trên sân. | FPL Official API |
| 20 | `own_goals` | Số bàn phản lưới nhà. | FPL Official API |
| 21 | `penalties_saved` | Số pha cản phá phạt đền thành công của thủ môn. | FPL Official API |
| 22 | `penalties_missed` | Số quả phạt đền cầu thủ sút hỏng. | FPL Official API |
| 23 | `yellow_cards`, `red_cards` | Tổng số thẻ vàng và thẻ đỏ cá nhân phải nhận từ đầu mùa. | FPL / Understat |
| 24 | `saves` | Tổng số pha cứu thua của thủ môn. | FPL Official API |
| 25 | `bonus`, `bps` | Điểm thưởng hiệu năng trận đấu (Bonus Points System). | FPL Official API |
| 26 | `expected_goals` (`xG`) | Tổng bàn thắng kỳ vọng của cá nhân cầu thủ từ đầu mùa. Đo lường khả năng chọn vị trí dứt điểm. | FPL / Understat |
| 27 | `expected_assists` (`xA`) | Tổng kiến tạo kỳ vọng từ đầu mùa. Đo chất lượng các đường chuyền tạo cơ hội cho đồng đội. | FPL / Understat |
| 28 | `expected_goal_involvements` (`xGI`) | Tổng đóng góp bàn thắng kỳ vọng ($xG + xA$). Đo tổng sức đe dọa tấn công của cá nhân. | FPL Official API |
| 29 | `expected_goals_conceded` (`xGC`) | Tổng bàn thua kỳ vọng khi cầu thủ phòng ngự có mặt trên sân. | FPL Official API |
| 30 | `expected_goals_per_90` | Bàn thắng kỳ vọng trung bình mỗi 90 phút thi đấu. Chuẩn hóa hiệu suất dứt điểm không phụ thuộc số phút ra sân. | FPL Official API |
| 31 | `expected_assists_per_90` | Kiến tạo kỳ vọng trung bình mỗi 90 phút thi đấu. | FPL Official API |
| 32 | `expected_goal_involvements_per_90` | Đóng góp bàn thắng kỳ vọng trên mỗi 90 phút thi đấu. | FPL Official API |
| 33 | `npg`, `npxG` | Bàn thắng thực tế và bàn thắng kỳ vọng không tính penalty của cá nhân cầu thủ. | Understat |
| 34 | `xGChain` | Tổng xG của mọi chuỗi tấn công có sự tham gia chạm bóng của cầu thủ. Thước đo mức độ đóng góp vào lối chơi chung. | Understat |
| 35 | `xGBuildup` | Tổng xG của chuỗi triển khai bóng từ tuyến dưới (loại bỏ người dứt điểm và kiến tạo). Đo lường khả năng tổ chức lối chơi của tiền vệ mỏ neo/trung vệ. | Understat |
| 36 | `key_passes` | Số đường chuyền quyết định trực tiếp mở ra cơ hội dứt điểm cho đồng đội. | Understat |
| 37 | `shots` | Tổng số cú dứt điểm đã thực hiện. | Understat |
| 38 | `influence` | Điểm đo lường mức độ ảnh hưởng đến kết quả trận đấu (chỉ số độc quyền FPL). | FPL Official API |
| 39 | `creativity` | Điểm đo lường mức độ sáng tạo tạo cơ hội ăn bàn (chỉ số độc quyền FPL). | FPL Official API |
| 40 | `threat` | Điểm đo lường mức độ đe dọa trực tiếp lên khung thành đối phương (chỉ số độc quyền FPL). | FPL Official API |
| 41 | `ict_index` | Điểm tổng hợp của Influence, Creativity và Threat. Xếp hạng toàn diện năng lực cầu thủ. | FPL Official API |
| 42 | `minutes_played` | Số phút thi đấu thực tế trong một trận đấu cụ thể. | FotMob / Understat |
| 43 | `rating` | Điểm số thuật toán chấm điểm màn trình diễn cầu thủ sau trận (thang 1.0 - 10.0). | FotMob |
| 44 | `chances_created` | Số cơ hội ăn bàn tạo ra trong trận đấu cụ thể. | FotMob |
| 45 | `touches` | Số lần chạm bóng của cầu thủ trong trận. | FotMob |
| 46 | `touches_opp_box` | Số lần chạm bóng trong vòng cấm đối phương của cầu thủ trong trận. | FotMob |
| 47 | `dispossessed` | Số lần cầu thủ bị đối phương cướp bóng trong chân. | FotMob |
| 48 | `tackles` | Số pha tắc bóng thành công của cầu thủ trong trận. | FotMob |
| 49 | `interceptions` | Số pha cắt đường chuyền của cầu thủ trong trận. | FotMob |
| 50 | `clearances` | Số pha phá bóng giải nguy trong trận. | FotMob |
| 51 | `shot_blocks` | Số lần lăn xả chặn cú sút trong trận. | FotMob |
| 52 | `recoveries` | Số pha thu hồi bóng hai trong trận. | FotMob |
| 53 | `dribbled_past` | Số lần cầu thủ phòng ngự bị đối phương rê bóng qua người. | FotMob |
| 54 | `duels_won` | Số pha tranh chấp tay đôi chiến thắng trong trận. | FotMob |
| 55 | `aerials_won` | Số pha tranh chấp bóng bổng chiến thắng trong trận. | FotMob |
| 56 | `was_fouled` | Số lần cầu thủ bị đối phương phạm lỗi. | FotMob |
| 57 | `fouls_committed` | Số lần cầu thủ phạm lỗi với đối phương. | FotMob |
| 58 | `physical_metrics_topspeed` | Tốc độ bứt tốc tối đa của cầu thủ trong trận (km/h). | FotMob |
| 59 | `physical_metrics_distance_covered` | Quãng đường cầu thủ đã chạy trong trận (mét). | FotMob |
| 60 | `physical_metrics_running` | Quãng đường chạy cường độ trung bình của từng cầu thủ trong trận (mét). | FotMob |
| 61 | `expected_goals_on_target_faced` | Bàn thắng kỳ vọng trúng đích mà thủ môn phải đối mặt (xGOT faced). Đo lường độ khó thực tế của các pha dứt điểm hiểm hóc hướng vào cầu môn. | FotMob |
| 62 | `goals_prevented` | Số bàn thua thủ môn đã ngăn chặn thành công ($= \text{xGOT faced} - \text{Bàn thua thực tế}$). Chỉ số vàng đánh giá phong độ phản xạ của thủ môn. | FotMob |
| 63 | `keeper_diving_save` | Số pha cứu thua bằng động tác bay người xuất thần của thủ môn. | FotMob |
| 64 | `saves_inside_box` | Số pha cản phá các cú dứt điểm hiểm hóc trong vòng cấm địa 16m50. | FotMob |
| 65 | `keeper_sweeper` | Số lần thủ môn băng ra ngoài vòng cấm quét bóng giải nguy (vai trò thủ môn quét sweeper-keeper). | FotMob |
| 66 | `keeper_high_claim` | Số lần thủ môn bật cao bắt dính các quả tạt bóng bổng và phạt góc vào vòng cấm. | FotMob |
| 67 | `punches` | Số lần thủ môn đấm bóng giải nguy khi bị áp sát. | FotMob |
| 68 | `conceded_penalties` | Số lần cầu thủ phạm lỗi cá nhân dẫn đến quả phạt đền penalty. | FotMob |
| 69 | `line_breaking_passes` | Số đường chuyền xuyên tuyến xé toang các khối phòng ngự đối phương. Đo lường nhãn quan chiến thuật và khả năng thoát pressing. | FotMob |
| 70 | `passes_into_final_third` | Số đường chuyền tịnh tiến đưa bóng vào 1/3 sân cuối cùng của đối phương. | FotMob |
| 71 | `crosses_accurate` | Số quả tạt cánh chính xác của cầu thủ vào vòng cấm đối phương. | FotMob |
| 72 | `heatmap_touch_coordinates` | Tập hợp toàn bộ các cặp tọa độ $(cx, cy)$ trên sân $105\text{m} \times 68\text{m}$ của từng pha chạm bóng trong suốt trận đấu. Thu thập từ API `heatmapUrl` phục vụ trích xuất không gian và phân cụm vị trí thi đấu. | FotMob Heatmap API |
| 73 | `heatmap_svg` | File ảnh vector SVG thể hiện trực quan bản đồ nhiệt di chuyển và mật độ chạm bóng trên nền sân bóng thực tế. | FotMob Heatmap API / Local Render |

---

## 4. ÁNH XẠ CHI TIẾT THƯ MỤC `raw_data/` (DỮ LIỆU NỀN TẢNG LỊCH SỬ)

---

### 4.1. Phân mục `raw_data/football_data_co_uk/` (27 tệp CSV - 2.98 MB)

* **Nguồn cung cấp:** Website dữ liệu bóng đá mở của Joseph Buchdahl: `https://www.football-data.co.uk/mmz4281/{season_code}/E0.csv`
* **Phương thức thu thập:** HTTP GET tải trực tiếp file CSV.

| Tên File | Nguồn & Phương Thức | Thông Tin Chứa Bên Trong |
| :--- | :--- | :--- |
| `football_data_raw_0001.csv`<br>đến<br>`football_data_raw_2526.csv`<br>*(26 tệp lịch sử)* | HTTP GET tải trực tiếp từ Football-Data.co.uk | Dữ liệu kết quả và kèo cá cược trọn vẹn của 26 mùa giải (mỗi file 380 trận = 9,880 trận): ngày đấu (`Date`), đội nhà/khách (`HomeTeam`, `AwayTeam`), tỷ số FT/HT (`FTHG`, `FTAG`, `HTHG`, `HTAG`), kết quả (`FTR`, `HTR`), sút bóng (`HS`, `AS`), sút trúng đích (`HST`, `AST`), phạt góc (`HC`, `AC`), phạm lỗi (`HF`, `AF`), thẻ vàng (`HY`, `AY`), thẻ đỏ (`HR`, `AR`), trọng tài (`Referee`), lượng khán giả (`Attendance`), tỷ lệ cược 1X2 mở/đóng từ Bet365, Pinnacle, William Hill, Ladbrokes, Betfair Exchange, kèo chấp Châu Á (AH) và kèo Tài/Xỉu (O/U). |
| `football_data_raw_2627.csv`<br>*(1 tệp mùa hiện tại)* | HTTP GET định kỳ từ Football-Data.co.uk | Bản sao lưu (mirror) của file `2026_2027_new/football_data_raw_2627.csv` phục vụ kiểm toán đồng bộ. |

---

### 4.2. Phân mục `raw_data/understat/` (20 tệp + 1 thư mục chứa 4,620 tệp - 194.87 MB)

* **Nguồn cung cấp:** Understat.com (`https://understat.com`) và kho mở `vaastav/Fantasy-Premier-League`.
* **Phương thức thu thập:** Gọi AJAX Endpoint (`getLeagueData`, `getMatchData`) kết hợp nhập dữ liệu mở.

| Tên File / Cụm File | Nguồn Cung Cấp | Phương Thức Thu Thập | Thông Tin Chứa Bên Trong |
| :--- | :--- | :--- | :--- |
| `understat_raw_2014_2015.json`<br>đến<br>`understat_raw_2026_2027.json`<br>*(13 tệp JSON tổng quan mùa)* | Understat AJAX Endpoint<br>`https://understat.com/getLeagueData/EPL/{year}` | Understat API Call | Snapshot tổng quan từng mùa giải từ 2014/15 đến 2026/27: mảng `dates` (380 trận/mùa, `id` trận đấu, ngày giờ, tỷ số, $xG$ đội nhà, $xG$ đội khách, cờ hoàn thành `isResult`), thống kê CLB trong `teams`, thống kê cầu thủ trong `players`. |
| `cache_matches/{match_id}.json`<br>*(Tập hợp 4,620 file JSON)* | Understat AJAX Endpoint<br>`https://understat.com/getMatchData/{match_id}` | Understat API Call | Biên bản chi tiết 4,620 trận đấu từ 2014/15 đến 2025/26: mảng `shots` (tọa độ cú sút $X,Y \in [0, 1]$, $xG$, loại tình huống, bộ phận dứt điểm, cầu thủ kiến tạo `player_assisted`, hành động trước đó `lastAction`) và đối tượng `rosters` (danh sách cầu thủ thi đấu, phút ra sân, chỉ số `xGChain`, `xGBuildup`). |
| `understat_matches_cache.tar.gz`<br>*(Dung lượng 16.1 MB)* | Đóng gói nội bộ hệ thống | Nén tar.gz từ thư mục `cache_matches/` | Chứa toàn bộ 4,620 file JSON của `cache_matches/` phục vụ đồng bộ nhanh lên Hugging Face Hub. |
| `understat_matches_all_2014_2027.csv`<br>*(Dung lượng 500 KB, 4,940 dòng)* | Tổng hợp từ Understat Overview API | Bảng phẳng tổng hợp | Tổng hợp 4,940 trận từ 2014 đến 2027: ngày thi đấu, đội nhà, đội khách, tỷ số thực tế, $xG$ nhà, $xG$ khách, xác suất thắng/hòa/thua dự báo bởi Understat. |
| `understat_players_all_2014_2027.csv`<br>*(Dung lượng 1.0 MB, 6,845 dòng)* | Tổng hợp từ Understat Overview API | Bảng phẳng tổng hợp | Thống kê cầu thủ theo từng mùa: số trận (`games`), số phút (`time`), bàn thắng (`goals`), $xG$, kiến tạo (`assists`), $xA$, số cú sút (`shots`), đường chuyền quyết định (`key_passes`), `xGChain`, `xGBuildup`. |
| `vaastav_understat_player_{season}.csv`<br>*(4 tệp: 2021_2022 đến 2024_2025)* | Kho mở GitHub `vaastav/Fantasy-Premier-League` | External Open Dataset | Bảng đối chiếu chéo chỉ số xG, xA, key passes của cầu thủ kết hợp giữa FPL và Understat. |

---

### 4.3. Phân mục `raw_data/sofascore/` (Lõi FotMob: 15 tệp + 2 thư mục chứa 6,192 tệp - 1.09 GB)

* **Nguồn cung cấp:** FotMob Internal REST API (`https://www.fotmob.com/api/data/...`).
* **Phương thức thu thập:** Gọi trực tiếp REST API nội bộ của FotMob bằng User-Agent trình duyệt web chuẩn.

| Tên File / Cụm File | Nguồn Cung Cấp | Phương Thức Thu Thập | Thông Tin Chứa Bên Trong |
| :--- | :--- | :--- | :--- |
| `fotmob_league_2010_2011.json`<br>đến<br>`fotmob_league_2020_2021.json`<br>*(11 tệp JSON tổng quan mùa)* | FotMob REST API<br>`https://www.fotmob.com/api/data/leagues?id=47&season=...` | FotMob API Call | Lịch thi đấu và kết quả cả mùa của 11 mùa giải (380 trận/mùa, `id` trận đấu FotMob, ngày giờ UTC, mã CLB, tỷ số kết thúc). |
| `fotmob_fixtures_2026_2027.json` | FotMob REST API | FotMob API Call | Bản sao lưu của file lịch đấu mùa 2026/27. |
| `cache_matches/{match_id}.json`<br>*(Tập hợp 6,141 file JSON lịch sử)* | FotMob REST API<br>`https://www.fotmob.com/api/data/matchDetails?matchId={match_id}` | FotMob API Call | Biên bản chi tiết 6,141 trận đấu từ mùa 2010/11 đến 2025/26: `content.lineup` (đội hình xuất phát, danh sách dự bị, vị trí sa bàn, sơ đồ chiến thuật formation `4-2-3-1`, `3-4-2-1`), `content.shotmap.shots` (tọa độ mét $x,y$, tọa độ khung thành, $xG$, $xGOT$, cầu thủ dứt điểm), `content.stats` (54 chỉ số kiểm soát bóng, tắc bóng, chạm bóng trong vòng cấm), `content.momentum` (chuỗi xung lực ép sân 90 phút), `content.playerStats` (rating cầu thủ). |
| `cache_2026_2027/{match_id}.json`<br>*(Tập hợp 51 file JSON mùa mới)* | FotMob REST API | FotMob API Call | Các trận đấu đầu mùa giải 2026/27 được cào trong giai đoạn khởi tạo hệ thống. |
| `sofascore_matches_cache.tar.gz`<br>*(Dung lượng 91.7 MB)* | Đóng gói nội bộ hệ thống | Nén tar.gz từ thư mục `cache_matches/` | Chứa toàn bộ 6,141 file JSON của `cache_matches/` phục vụ đồng bộ nhanh lên Hugging Face Hub. |
| `fotmob_epl_47_details.csv`<br>*(Dung lượng 23.2 MB)* | Bóc tách từ FotMob API | Bảng phẳng tổng hợp | Bảng phẳng tổng hợp toàn bộ các thông số sút bóng, đội hình và sự kiện từ các file JSON. |
| `fotmob_team_match_stats.csv`<br>*(Dung lượng 912 KB)* | Bóc tách từ FotMob API | Bảng phẳng tổng hợp | Bảng phẳng tổng hợp 54 thông số cấp câu lạc bộ trong từng trận đấu. |

---

### 4.4. Phân mục `raw_data/fpl_api/` (35 tệp - 49.87 MB)

* **Nguồn cung cấp:** Fantasy Premier League Official API (`fantasy.premierleague.com`) và kho mở `vaastav/Fantasy-Premier-League`.
* **Phương thức thu thập:** Official REST API cho mùa mới; Nhập tệp CSV mở cho 10 mùa lịch sử (2016/17 đến 2025/26).

| Tên File / Cụm File | Nguồn Cung Cấp | Phương Thức Thu Thập | Thông Tin Chứa Bên Trong |
| :--- | :--- | :--- | :--- |
| `fpl_bootstrap_latest.json`<br>& `fpl_fixtures_latest.json` | Premier League Fantasy Official API | Official REST API Call | Bản sao lưu snapshot mùa 2026/27: danh mục 20 đội, chỉ số sức mạnh CLB, danh sách cầu thủ, chỉ số ICT, tình trạng chấn thương, lịch thi đấu và FDR. |
| `fpl_cleaned_players_{season}.csv`<br>*(10 tệp: 2016/17 đến 2025/26)* | Kho mở GitHub `vaastav/Fantasy-Premier-League` | External Open Dataset | Thống kê tổng hợp mùa của từng cầu thủ: `first_name`, `second_name`, `goals_scored`, `assists`, `total_points`, `minutes`, `clean_sheets`, giá tiền, tỷ lệ người chơi sở hữu. |
| `fpl_fixtures_{season}.csv`<br>*(8 tệp: 2018/19 đến 2025/26)* | Kho mở GitHub `vaastav/Fantasy-Premier-League` | External Open Dataset | Lịch đấu và kết quả lịch sử: mã trận `code`, vòng đấu `event`, `kickoff_time`, tỷ số và chỉ số FDR hai đội (`team_h_difficulty`, `team_a_difficulty`). |
| `fpl_merged_gw_{season}.csv`<br>*(10 tệp lớn: 2016/17 đến 2025/26, 3.0 – 5.4 MB/file)* | Kho mở GitHub `vaastav/Fantasy-Premier-League` | External Open Dataset | Dữ liệu từng vòng đấu (Gameweek) của từng cầu thủ (33 đến 56 cột): số phút ra sân, bàn thắng, kiến tạo, điểm thưởng (`bonus`, `bps`), điểm kỳ vọng (`xP`), và bộ ba chỉ số ICT Index (`influence`, `creativity`, `threat`). |
| `fpl_teams_{season}.csv`<br>*(5 tệp: 2021/22 đến 2025/26)* | Kho mở GitHub `vaastav/Fantasy-Premier-League` | External Open Dataset | Chỉ số sức mạnh của 20 CLB mỗi mùa: số trận thắng/hòa/thua, điểm phong độ, hệ số sức mạnh tấn công/phòng ngự sân nhà/khách. |

---

### 4.5. Phân mục `raw_data/open_meteo/` (1 tệp CSV + 1 thư mục chứa 27 tệp JSON - 51.20 MB)

* **Nguồn cung cấp:** Open-Meteo Historical Archive API dựa trên mô hình khí quyển tái phân tích ECMWF ERA5 Reanalysis.
* **Phương thức thu thập:** Gọi Open-Meteo REST API theo tọa độ GPS và ngày giờ thi đấu.

| Tên File / Cụm File | Nguồn Cung Cấp | Phương Thức Thu Thập | Thông Tin Chứa Bên Trong |
| :--- | :--- | :--- | :--- |
| `epl_weather_archive_2000_2021.csv`<br>*(Dung lượng 3.85 MB, 68,481 dòng)* | Mô hình khí tượng ERA5 Reanalysis qua Open-Meteo API | External Historical Climate Dataset | Dữ liệu thời tiết theo ngày từ 2000 đến 2021 tại 9 vùng địa lý trọng điểm của Vương quốc Anh: `region`, `date`, `latitude`, `longitude`, `temperature_c` (nhiệt độ), `precipitation_mm` (lượng mưa), `wind_speed_kmh` (tốc độ gió). |
| `stadiums/{stadium_name}.json`<br>*(Tập hợp 27 tệp JSON)* | Open-Meteo Archive API<br>`https://archive-api.open-meteo.com/v1/archive` | Open-Meteo REST API Call | Dữ liệu thời tiết theo từng giờ của 27 sân vận động tương ứng 27 CLB Ngoại hạng Anh dựa trên tọa độ GPS thực tế: nhiệt độ không khí (`temperature_2m` - °C), nhiệt độ cảm nhận (`apparent_temperature`), độ ẩm tương đối (`relative_humidity_2m` - %), lượng mưa (`precipitation` - mm), tốc độ gió (`wind_speed_10m` - km/h), mã hiện tượng thời tiết WMO (`weather_code`). |

---

### 4.6. Phân mục `raw_data/transfermarkt/` (9 tệp nén `.csv.gz` - 229.95 MB)

* **Nguồn cung cấp:** Kho dữ liệu mở `dcaribou/transfermarkt-datasets` (Dmitry Fischer) trên GitHub/Kaggle (Cấp phép CC0 1.0 Universal Public Domain).
* **Phương thức thu thập:** External Open Dataset (Bộ dữ liệu mở đồng bộ từ Transfermarkt).

| Tên File | Nguồn Cung Cấp & Phương Thức | Thông Tin Chứa Bên Trong |
| :--- | :--- | :--- |
| `tfm_player_valuations_full.csv.gz`<br>*(Dung lượng 6.86 MB, > 650,000 dòng)* | Transfermarkt Open Dataset | Lịch sử biến động giá trị chuyển nhượng của mọi cầu thủ từ năm 2000 đến nay: mã cầu thủ (`player_id`), ngày ghi nhận (`date`), giá trị thị trường quy đổi Euro (`market_value_in_eur`), CLB chủ quản (`current_club_name`, `current_club_id`). Dùng thuật toán `merge_asof` lấy giá trị ngay trước giờ bóng lăn, không rò rỉ dữ liệu tương lai. |
| `tfm_games_full.csv.gz`<br>*(Dung lượng 4.76 MB, 5,320 trận)* | Transfermarkt Open Dataset | Danh mục trận đấu từ 2012 đến 2026: mã trận (`game_id`), mùa giải (`season`), vòng đấu (`round`), ngày đấu (`date`), ID đội nhà/khách, bàn thắng, sân vận động (`stadium`), số lượng khán giả (`attendance`), trọng tài (`referee`). |
| `tfm_game_events_full.csv.gz`<br>*(Dung lượng 43.36 MB)* | Transfermarkt Open Dataset | Sự kiện từng phút trong trận: mã sự kiện (`game_event_id`), ngày, mã trận, phút diễn ra (`minute`), loại sự kiện (`type`: Bàn thắng, Thẻ phạt, Thay người), ID đội bóng, ID cầu thủ liên quan. |
| `tfm_game_lineups_full.csv.gz`<br>*(Dung lượng 119.99 MB)* | Transfermarkt Open Dataset | Đội hình thi đấu từ 2012 đến 2026: mã biên bản (`game_lineups_id`), ngày, mã trận, ID cầu thủ, tên cầu thủ, phân loại (`type`: đá chính `starting_lineup` hoặc dự bị `substitutes`), vị trí thi đấu (`position`), số áo (`number`), băng đội trưởng (`team_captain`). |
| `tfm_transfers_full.csv.gz`<br>*(Dung lượng 5.54 MB)* | Transfermarkt Open Dataset | Lịch sử chuyển nhượng: ID cầu thủ, ngày chuyển nhượng (`transfer_date`), mùa giải (`transfer_season`), CLB chuyển nhượng (`from_club_id`), CLB tiếp nhận (`to_club_id`), mức phí chuyển nhượng (`transfer_fee`). |
| `tfm_appearances_full.csv.gz`<br>*(Dung lượng 43.16 MB)* | Transfermarkt Open Dataset | Thống kê ra sân của từng cầu thủ trong từng trận: mã bản ghi (`appearance_id`), mã trận, mã cầu thủ, CLB, số phút thi đấu thực tế (`minutes_played`), bàn thắng, kiến tạo, thẻ vàng, thẻ đỏ. |
| `tfm_players_full.csv.gz`<br>*(Dung lượng 4.19 MB)* | Transfermarkt Open Dataset | Hồ sơ nhân khẩu học tĩnh của cầu thủ: ID cầu thủ, họ tên, quốc tịch (`country_of_citizenship`), ngày sinh (`date_of_birth`), vị trí sở trường (`sub_position`), chân thuận (`foot`), chiều cao tính bằng cm (`height_in_cm`). |
| `tfm_clubs_full.csv.gz`<br>*(Dung lượng 51 KB)* | Transfermarkt Open Dataset | Danh mục 29 CLB Ngoại hạng Anh: ID CLB, tên CLB, tổng giá trị đội hình (`total_market_value`), quy mô đội hình (`squad_size`), tuổi trung bình (`average_age`), số ngoại binh (`foreigners_number`), tên sân nhà, sức chứa sân. |
| `tfm_club_games_full.csv.gz`<br>*(Dung lượng 2.04 MB)* | Transfermarkt Open Dataset | Thông số đối đầu và bối cảnh bảng xếp hạng tại thời điểm đá: mã trận, mã CLB, bàn thắng ghi được, vị trí trên BXH trước trận (`own_position`), tên HLV trưởng (`own_manager_name`), ID đối thủ, vị trí BXH của đối thủ (`opponent_position`). |

---

### 4.7. Phân mục `raw_data/fbref/` (16 tệp CSV - 283.50 MB)

* **Nguồn cung cấp:** Dữ liệu StatsBomb/Opta lưu trữ trên FBref (Sports Reference LLC).
* **Phương thức thu thập:** External Open Data Mirror (Trích xuất từ FBref qua các công cụ học thuật `worldfootballR` và `soccerdata`, gồm 8 mùa giải từ 2017/18 đến 2024/25).

| Tên File | Nguồn Cung Cấp & Phương Thức | Thông Tin Chứa Bên Trong |
| :--- | :--- | :--- |
| `ENG_M_1st_defense_player_advanced_match_stats.csv`<br>(43.58 MB, 49 cột)<br>& `ENG_M_1st_defense_team_advanced_match_stats.csv`<br>(2.75 MB, 44 cột) | FBref / StatsBomb Mirror | Thống kê phòng ngự và áp sát: Áp sát theo 3 khu vực sân (`Pressures_Def_3rd`, `Pressures_Mid_3rd`, `Pressures_Att_3rd`), tắc bóng (`Tkl`), cản cú sút (`Blocks`), cắt bóng (`Int`), phá bóng (`Clr`), lỗi cá nhân dẫn đến cú dứt điểm của đối phương (`Err`). |
| `ENG_M_1st_passing_player_advanced_match_stats.csv`<br>(45.90 MB, 55 cột)<br>& `ENG_M_1st_passing_team_advanced_match_stats.csv`<br>(0.28 MB, 50 cột) | FBref / StatsBomb Mirror | Thống kê chuyền bóng: Tỷ lệ chuyền ngắn/trung bình/dài, đường chuyền tịnh tiến hướng lên ít nhất 10 yards (`PrgP`), đường chuyền mở ra cơ hội sút (`KP`), đường chuyền vào vòng cấm đối phương (`PPA`, `CrsPA`). |
| `ENG_M_1st_passing_types_player_advanced_match_stats.csv`<br>(43.66 MB, 48 cột)<br>& `ENG_M_1st_passing_types_team_advanced_match_stats.csv`<br>(2.74 MB, 43 cột) | FBref / StatsBomb Mirror | Phân loại đường chuyền: Bóng sống (`Live`), bóng chết cố định (`Dead`), đá phạt (`FK`), ném biên, đường chuyền bị bắt việt vị. |
| `ENG_M_1st_possession_player_advanced_match_stats.csv`<br>(44.16 MB, 55 cột)<br>& `ENG_M_1st_possession_team_advanced_match_stats.csv`<br>(2.94 MB, 50 cột) | FBref / StatsBomb Mirror | Thống kê kiểm soát và tịnh tiến: Chạm bóng theo 3 phần sân (`Touches_Def_3rd`, `Touches_Mid_3rd`, `Touches_Att_3rd`), dẫn bóng tịnh tiến (`PrgC`), qua người thành công (`Succ`), bị cướp bóng (`Dis`). |
| `ENG_M_1st_misc_player_advanced_match_stats.csv`<br>(42.49 MB, 49 cột)<br>& `ENG_M_1st_misc_team_advanced_match_stats.csv`<br>(2.75 MB, 44 cột) | FBref / StatsBomb Mirror | Thống kê đối kháng: Tranh chấp trên không thắng/thua (`Won`, `Lost`, `Won%`), phạm lỗi (`Fls`), bị phạm lỗi (`Fld`), thu hồi bóng hai (`Recov`). |
| `ENG_M_1st_match_shooting.csv`<br>(20.30 MB, 23 cột) | FBref / StatsBomb Mirror | Toàn bộ các cú sút trong trận: Cầu thủ, phút, khoảng cách dứt điểm tính bằng mét (`Distance`), bộ phận chạm bóng, chỉ số $PSxG$ (Post-Shot Expected Goals). |
| `ENG_M_1st_summary_player_advanced_match_stats.csv`<br>(4.57 MB, 58 cột) | FBref / StatsBomb Mirror | Tổng hợp các chỉ số tạo cơ hội: Bàn thắng kỳ vọng (`xG`), bàn thắng kỳ vọng không tính phạt đền (`npxG`), kiến tạo kỳ vọng (`xAG`), hành động dẫn đến cú sút (`SCA`), hành động dẫn đến bàn thắng (`GCA`). |
| `ENG_M_1st_keeper_player_advanced_match_stats.csv`<br>(3.15 MB, 52 cột)<br>& `ENG_M_1st_keeper_team_advanced_match_stats.csv`<br>(3.15 MB, 51 cột) | FBref / StatsBomb Mirror | Thống kê thủ môn nâng cao: Bàn thua ngăn chặn kỳ vọng (`PSxG+/-`), tỷ lệ cắt các pha tạt bóng bổng (`Stp%`), số đường phát bóng dài. |
| `ENG_M_1st_match_summary.csv`<br>(18.25 MB, 33 cột) | FBref / StatsBomb Mirror | Tóm tắt trận đấu và dòng thời gian các sự kiện chính. |
| `fbref_epl_team_advanced_match_stats.csv`<br>(2.83 MB, 53 cột) | FBref / StatsBomb Mirror | Bảng tổng hợp toàn bộ các chỉ số vi mô nâng cao ở cấp độ câu lạc bộ cho từng trận đấu. |

---

## 5. TỔNG HỢP PHÂN LOẠI THU THẬP BẰNG SỐ LIỆU

| Phân Loại Thu Thập | Nguồn Cung Cấp | Thư Mục / Tệp Đại Diện | Số Lượng Tệp | Tổng Dung Lượng |
| :--- | :--- | :--- | :---: | :---: |
| **Cào Động Qua API Calls** | • Football-Data.co.uk (HTTP GET)<br>• Understat AJAX Endpoint<br>• FotMob REST API<br>• FPL Official REST API<br>• Open-Meteo Archive REST API | `2026_2027_new/`<br>`raw_data/football_data_co_uk/`<br>`raw_data/understat/cache_matches/`<br>`raw_data/sofascore/cache_matches/`<br>`raw_data/open_meteo/stadiums/` | **10,845 files** | **~1.33 GB** |
| **Nhập Từ Open Datasets & Mirrors** | • Transfermarkt Open Dataset (DCaribou)<br>• FPL Historical (Vaastav Repo)<br>• FBref StatsBomb Historical Mirror<br>• ECMWF ERA5 Climate Reanalysis | `raw_data/transfermarkt/` (9 file gz)<br>`raw_data/fpl_api/` (33 file csv)<br>`raw_data/fbref/` (16 file csv)<br>`raw_data/open_meteo/epl_weather_*.csv` | **64 files** | **~520 MB** |
| **TỔNG CỘNG** | **7 Nguồn Độc Lập** | **`raw_data/` + `2026_2027_new/`** | **10,909 files** | **~1.85 GB** |
