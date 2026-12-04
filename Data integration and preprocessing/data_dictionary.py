
import pandas as pd

from integrate import HERE, OUT_DIR

OUTPUT = HERE / "DATA_DICTIONARY.md"

# timing = when the value is known; only "Trước trận" / "Sát giờ" columns may be used as model inputs
ID, PRE, LATE, POST, TARGET, FLAG = "Định danh", "Trước trận", "Sát giờ", "Sau trận", "Mục tiêu", "Kỹ thuật"
SIDES = {"home": "đội nhà", "away": "đội khách"}

# column -> (description, unit / domain, source, timing); "{s}" = đội nhà / đội khách
MATCH_COLUMNS = {
    "match_id": ("Mã trận duy nhất `EPL_<năm bắt đầu>_<năm kết thúc>_<NHÀ>_<KHÁCH>`", "chuỗi", "tạo ra", ID),
    "league": ("Tên giải đấu", "`Premier League`", "tạo ra", ID),
    "league_code": ("Mã giải của football-data", "`E0`", "football-data", ID),
    "season": ("Mùa giải", "`2000/01` … `2026/27`", "tạo ra", ID),
    "season_start_year": ("Năm bắt đầu mùa giải", "2000 … 2026", "tạo ra", ID),
    "date": ("Ngày thi đấu", "`YYYY-MM-DD`", "football-data / FPL", PRE),
    "kickoff_time": ("Giờ bóng lăn, giờ Anh", "`HH:MM`", "football-data / FPL", PRE),
    "gameweek": ("Vòng đấu chính thức (chỉ mùa đang diễn ra)", "1 … 38", "FPL", PRE),
    "{side}_club_id": ("Mã 3 chữ cái của {s}", "`ARS`, `MCI`, …", "club_mapping", ID),
    "{side}_team": ("Tên chuẩn của {s}", "chuỗi", "club_mapping", ID),
    "score": ("Tỉ số cả trận `nhà-khách`", "`2-1`", "football-data", TARGET),
    "{side}_goals": ("Số bàn thắng cả trận của {s}", "bàn", "football-data", TARGET),
    "result": ("Kết quả cả trận: H = đội nhà thắng, D = hòa, A = đội khách thắng", "H / D / A", "football-data", TARGET),
    "ht_score": ("Tỉ số hiệp 1", "`1-0`", "football-data", POST),
    "ht_{side}_goals": ("Số bàn hiệp 1 của {s}", "bàn", "football-data", POST),
    "ht_result": ("Kết quả hiệp 1", "H / D / A", "football-data", POST),
    "{side}_shots": ("Tổng số cú sút của {s}", "cú sút", "football-data", POST),
    "{side}_shots_on_target": ("Số cú sút trúng đích của {s}; chỉ có từ 2013/14 (football-data đổi định nghĩa, "
                               "giá trị cũ ở cột `_legacy`, quy tắc R13)", "cú sút", "football-data", POST),
    "{side}_shots_on_target_legacy": ("Sút trúng đích của {s} theo định nghĩa CŨ của football-data (trước 2013/14, "
                                      "tỉ lệ trúng đích / cú sút ≈ 0,55 so với ≈ 0,34 sau đó): chỉ để tra cứu, "
                                      "không so sánh trực tiếp với cột mới", "cú sút", "football-data", POST),
    "{side}_corners": ("Số quả phạt góc của {s}", "lần", "football-data", POST),
    "{side}_fouls": ("Số lỗi {s} phạm phải", "lần", "football-data", POST),
    "{side}_yellow_cards": ("Số thẻ vàng của {s}", "thẻ", "football-data", POST),
    "{side}_red_cards": ("Số thẻ đỏ của {s}", "thẻ", "football-data", POST),
    "{side}_xg": ("Bàn thắng kỳ vọng (xG) của {s}", "xG ≥ 0", "Understat", POST),
    "attendance": ("Số khán giả; 0 = đá sân không khán giả (COVID)", "người", "Transfermarkt / football-data", POST),
    "stadium": ("Sân thi đấu", "chuỗi", "Transfermarkt", PRE),
    "referee": ("Trọng tài chính, chuẩn hóa `<chữ cái đầu> <họ>`", "`M Oliver`", "football-data", PRE),
    "{side}_manager": ("Huấn luyện viên của {s}", "chuỗi", "Transfermarkt", PRE),
    "{side}_formation": ("Sơ đồ chiến thuật xuất phát của {s} (nhãn gốc)", "`4-3-3 Attacking`", "Transfermarkt", LATE),
    "{side}_formation_shape": ("Sơ đồ của {s}, chỉ giữ phần số", "`4-3-3`", "tạo ra", LATE),
    "b365_{o}_odds": ("Tỉ lệ tham chiếu bên ngoài (nguồn b365, lúc mở) cho {O}", "tỉ lệ thập phân > 1", "football-data", PRE),
    "pinnacle_{o}_odds": ("Tỉ lệ tham chiếu bên ngoài (nguồn pinnacle, lúc mở) cho {O}", "tỉ lệ thập phân > 1", "football-data", PRE),
    "avg_{o}_odds": ("Tỉ lệ tham chiếu bên ngoài (trung bình các nguồn, lúc mở) cho {O}", "tỉ lệ thập phân > 1", "football-data", PRE),
    "b365_close_{o}_odds": ("Tỉ lệ tham chiếu bên ngoài (nguồn b365, sát giờ) cho {O}", "tỉ lệ thập phân > 1", "football-data", LATE),
    "pinnacle_close_{o}_odds": ("Tỉ lệ tham chiếu bên ngoài (nguồn pinnacle, sát giờ) cho {O}", "tỉ lệ thập phân > 1", "football-data", LATE),
    "avg_close_{o}_odds": ("Tỉ lệ tham chiếu bên ngoài (trung bình các nguồn, sát giờ) cho {O}", "tỉ lệ thập phân > 1", "football-data", LATE),
    "{side}_possession": ("Tỉ lệ kiểm soát bóng của {s}", "%", "FotMob", POST),
    "{side}_big_chances": ("Số tình huống ngon ăn (big chance) {s} tạo ra", "lần", "FotMob", POST),
    "{side}_big_chances_missed": ("Số tình huống ngon ăn {s} bỏ lỡ", "lần", "FotMob", POST),
    "{side}_shots_inside_box": ("Số cú sút trong vòng cấm của {s} (định nghĩa FotMob: trong + ngoài vòng cấm có thể "
                                "lệch ±1–2 so với `shots` của football-data)", "cú sút", "FotMob", POST),
    "{side}_shots_outside_box": ("Số cú sút ngoài vòng cấm của {s}", "cú sút", "FotMob", POST),
    "{side}_passes": ("Tổng số đường chuyền của {s}", "đường chuyền", "FotMob", POST),
    "{side}_accurate_passes": ("Số đường chuyền chính xác của {s}", "đường chuyền", "FotMob", POST),
    "{side}_pass_accuracy": ("`accurate_passes / passes × 100` của {s}", "%", "tạo ra (FotMob)", POST),
    "{side}_touches_opp_box": ("Số lần chạm bóng trong vòng cấm đối phương của {s}", "lần", "FotMob", POST),
    "{side}_tackles": ("Số pha tắc bóng của {s}", "lần", "FotMob", POST),
    "{side}_interceptions": ("Số pha cắt bóng của {s}", "lần", "FotMob", POST),
    "{side}_clearances": ("Số pha phá bóng của {s}", "lần", "FotMob", POST),
    "{side}_duels_won": ("Số pha tranh chấp thắng của {s}", "lần", "FotMob", POST),
    "{side}_saves": ("Số pha cứu thua của thủ môn {s}", "lần", "FotMob", POST),
    "{side}_fm_xg": ("xG của {s} theo FotMob (khác mô hình xG của Understat)", "xG ≥ 0", "FotMob", POST),
    "{side}_fm_npxg": ("xG không tính phạt đền của {s}", "xG ≥ 0", "FotMob", POST),
    "{side}_fm_xg_open_play": ("xG từ bóng sống của {s}", "xG ≥ 0", "FotMob", POST),
    "{side}_fm_xg_set_play": ("xG từ bóng chết của {s}", "xG ≥ 0", "FotMob", POST),
    "{side}_fm_xgot": ("xG của các cú sút trúng đích (xGOT) của {s}: chất lượng dứt điểm", "xG ≥ 0", "FotMob", POST),
    "fm_match_id": ("Mã trận của FotMob (truy ngược file `raw_data/sofascore`)", "số nguyên", "FotMob", ID),
    "source_flags": ("Nguồn đã ghép: FD = football-data, US = Understat, TM = Transfermarkt, FM = FotMob, "
                     "FPL = lịch FPL", "`FD+US+TM+FM`", "tạo ra", FLAG),
    "attendance_imputed": ("True nếu `attendance` = 0 được suy ra do đá sân không khán giả", "bool", "tạo ra", FLAG),
    "season_complete": ("True nếu mùa có đủ 380 trận", "bool", "tạo ra", FLAG),
    "status": ("`played` = đã đá, `upcoming` = sắp đá / bị hoãn", "played / upcoming", "tạo ra", FLAG),
    "provisional": ("True nếu kết quả tạm lấy từ Understat, chờ football-data", "bool", "tạo ra", FLAG),
    "postponed": ("True nếu trận sắp đá đang bị hoãn", "bool", "tạo ra", FLAG),
}

FEATURE_COLUMNS = {
    "home_elo": ("Elo của đội nhà trước trận", "điểm", PRE),
    "away_elo": ("Elo của đội khách trước trận", "điểm", PRE),
    "elo_diff": ("`home_elo − away_elo`", "điểm", PRE),
    "elo_home_win_prob": ("Điểm kỳ vọng của đội nhà theo Elo (đã cộng 65 điểm sân nhà): thắng + ½ hòa",
                          "0 … 1", PRE),
    "{side}_position": ("Vị trí của {s} trên bảng xếp hạng trước trận (điểm → hiệu số → bàn thắng); "
                        "trống trước trận đầu tiên của mùa", "1 … 20", PRE),
    "position_diff": ("`home_position − away_position` (âm = đội nhà xếp trên)", "−19 … 19", PRE),
    "{side}_form": ("Kết quả 5 trận gần nhất của {s}, cũ → mới", "`WWDLW`", PRE),
    "{side}_wins5": ("Số trận thắng trong 5 trận gần nhất của {s}", "0 … 5", PRE),
    "{side}_draws5": ("Số trận hòa trong 5 trận gần nhất của {s}", "0 … 5", PRE),
    "{side}_losses5": ("Số trận thua trong 5 trận gần nhất của {s}", "0 … 5", PRE),
    "{side}_points5": ("Điểm trung bình/trận, 5 trận gần nhất của {s}", "0 … 3", PRE),
    "{side}_goals_for5": ("Bàn thắng trung bình/trận, 5 trận gần nhất của {s}", "bàn", PRE),
    "{side}_goals_against5": ("Bàn thua trung bình/trận, 5 trận gần nhất của {s}", "bàn", PRE),
    "{side}_shots_on_target5": ("Sút trúng đích trung bình/trận, 5 trận gần nhất của {s}", "cú sút", PRE),
    "{side}_xg5": ("xG trung bình/trận, 5 trận gần nhất của {s}", "xG", PRE),
    "{side}_xga5": ("xG để thủng (xGA) trung bình/trận, 5 trận gần nhất của {s}", "xG", PRE),
    "{side}_opp_elo5": ("Elo trung bình (trước trận) của 5 đối thủ gần nhất của {s}: lịch đấu khó hay dễ",
                        "điểm", PRE),
    "{side}_perf_vs_elo5": ("Phong độ đã tính sức mạnh đối thủ: trung bình (kết quả − điểm kỳ vọng Elo) "
                            "5 trận gần nhất của {s}; > 0 = đá tốt hơn Elo dự đoán", "−1 … 1", PRE),
    "{side}_possession5": ("Kiểm soát bóng trung bình, 5 trận gần nhất của {s}", "%", PRE),
    "{side}_pass_accuracy5": ("Tỉ lệ chuyền chính xác trung bình, 5 trận gần nhất của {s}", "%", PRE),
    "{side}_big_chances5": ("Tình huống ngon ăn tạo ra trung bình/trận, 5 trận gần nhất của {s}", "lần", PRE),
    "{side}_big_chances_against5": ("Tình huống ngon ăn để đối thủ tạo ra trung bình/trận, 5 trận gần nhất của {s}",
                                    "lần", PRE),
    "{side}_box_shots5": ("Sút trong vòng cấm trung bình/trận, 5 trận gần nhất của {s}", "cú sút", PRE),
    "{side}_box_shots_against5": ("Cú sút trong vòng cấm phải nhận trung bình/trận, 5 trận gần nhất của {s}",
                                  "cú sút", PRE),
    "{side}_box_touches5": ("Chạm bóng trong vòng cấm đối phương trung bình/trận, 5 trận gần nhất của {s}",
                            "lần", PRE),
    "{side}_box_touches_against5": ("Số lần đối thủ chạm bóng trong vòng cấm của {s}, trung bình 5 trận gần nhất",
                                    "lần", PRE),
    "{side}_xgot5": ("xGOT (FotMob) trung bình/trận, 5 trận gần nhất của {s}", "xG", PRE),
    "{side}_xgot_against5": ("xGOT phải nhận trung bình/trận, 5 trận gần nhất của {s}", "xG", PRE),
    "home_home_points5": ("Điểm trung bình 5 trận **sân nhà** gần nhất của đội nhà", "0 … 3", PRE),
    "home_home_goals_for5": ("Bàn thắng trung bình 5 trận sân nhà gần nhất của đội nhà", "bàn", PRE),
    "home_home_goals_against5": ("Bàn thua trung bình 5 trận sân nhà gần nhất của đội nhà", "bàn", PRE),
    "away_away_points5": ("Điểm trung bình 5 trận **sân khách** gần nhất của đội khách", "0 … 3", PRE),
    "away_away_goals_for5": ("Bàn thắng trung bình 5 trận sân khách gần nhất của đội khách", "bàn", PRE),
    "away_away_goals_against5": ("Bàn thua trung bình 5 trận sân khách gần nhất của đội khách", "bàn", PRE),
    "{side}_played": ("Số trận {s} đã đá trong mùa trước trận này", "0 … 37", PRE),
    "{side}_ppg": ("Điểm/trận của {s} từ đầu mùa", "0 … 3", PRE),
    "{side}_goals_for_pg": ("Bàn thắng/trận của {s} từ đầu mùa", "bàn", PRE),
    "{side}_goals_against_pg": ("Bàn thua/trận của {s} từ đầu mùa", "bàn", PRE),
    "{side}_rest_days": ("Số ngày nghỉ của {s} kể từ trận trước **trong cùng mùa**; trống ở trận đầu mùa "
                         "(khoảng cách khi đó là kỳ nghỉ hè hoặc thời gian đá ngoài Premier League)", "ngày", PRE),
    "{side}_window_n5": ("Số trận thực có trong cửa sổ phong độ của {s} (< 5 ở đầu dữ liệu hoặc với đội mới); "
                         "các trung bình `*5` dựa trên đúng số trận này", "0 … 5", PRE),
    "{side}_xg_n5": ("Số trận trong cửa sổ phong độ của {s} có xG (Understat); `xg5`, `xga5` là trung bình của "
                     "đúng số trận này, trống khi bằng 0", "0 … 5", PRE),
    "{side}_fm_n5": ("Số trận trong cửa sổ phong độ của {s} có số liệu FotMob (kiểm soát bóng); các chỉ số FotMob "
                     "chi tiết (big chances, xGOT…) có thể dựa trên ít trận hơn", "0 … 5", PRE),
    "{side}_form_age_days": ("Số ngày từ trận cũ nhất trong cửa sổ phong độ của {s} đến trận này; lớn (hàng trăm, "
                             "hàng nghìn ngày) khi đội trở lại Premier League sau một hay nhiều mùa vắng mặt, "
                             "tức phong độ `*5` đã cũ", "ngày", PRE),
    "{side}_promoted": ("1 nếu {s} không đá Premier League mùa trước (đội mới lên hạng), 0 nếu có; "
                        "trống ở mùa 2000/01", "0 / 1", PRE),
    "league_home_adv380": ("Lợi thế sân nhà của cả giải ở thời điểm đó: tỉ lệ chủ nhà thắng − tỉ lệ khách thắng "
                           "trong 380 trận gần nhất trước trận này (≈ một mùa); thấp ở giai đoạn không khán giả "
                           "2020/21; trống khi chưa đủ 380 trận (mùa 2000/01)", "−1 … 1", PRE),
    "no_crowd": ("1 nếu trận đá không có khán giả (COVID, 17/06/2020 – 23/05/2021), 0 nếu có (DR-006)", "0 / 1", PRE),
    "h2h_matches": ("Số lần hai đội gặp nhau được tính (tối đa 5 lần gần nhất)", "0 … 5", PRE),
    "h2h_home_points": ("Điểm trung bình của đội nhà trong các lần gặp đó", "0 … 3", PRE),
    "h2h_home_goal_diff": ("Hiệu số trung bình của đội nhà trong các lần gặp đó", "bàn", PRE),
    "odds_{o}_prob": ("Mốc tham chiếu bên ngoài: xác suất {O} quy đổi từ tỉ lệ trung bình công bố trước trận của football-data "
                      "(cột `Avg`/`BbAv`, thiếu thì nguồn b365), đã chuẩn hóa để ba xác suất cộng bằng 1. Đây không phải số "
                      "sát giờ; theo `notes.txt` của football-data, số liệu được thu chiều thứ Sáu (trận cuối tuần) hoặc "
                      "chiều thứ Ba (trận giữa tuần). "
                      "Trống ở 2000/01–2001/02 và ở mọi trận sắp đá", "0 … 1", PRE),
    "diff_points5": ("`home_points5 − away_points5`", "", PRE),
    "diff_goals_for5": ("`home_goals_for5 − away_goals_for5`", "", PRE),
    "diff_goals_against5": ("`home_goals_against5 − away_goals_against5`", "", PRE),
    "diff_shots_on_target5": ("`home_shots_on_target5 − away_shots_on_target5`", "", PRE),
    "diff_xg5": ("`home_xg5 − away_xg5`", "", PRE),
    "diff_xga5": ("`home_xga5 − away_xga5`", "", PRE),
    "diff_ppg": ("`home_ppg − away_ppg`", "", PRE),
    **{f"diff_{k}": (f"`home_{k} − away_{k}`", "", PRE)
       for k in ["perf_vs_elo5", "possession5", "big_chances5", "big_chances_against5", "box_touches5",
                 "xgot5", "xgot_against5"]},
}
# player_matches.csv (module 4b, stage 5b players.py): column -> (description, unit / domain, source, timing)
PLAYER_COLUMNS = {
    "match_id": ("Mã trận, khóa ghép với `matches.csv`", "`EPL_2025_2026_ARS_AVL`", "FPL + matches.csv", ID),
    "season": ("Mùa giải", "`2025/26`", "FPL", ID),
    "round": ("Vòng đấu (gameweek) của FPL", "1 … 38", "FPL", ID),
    "date": ("Ngày thi đấu (giờ Anh), lấy từ `matches.csv`", "YYYY-MM-DD", "matches.csv", ID),
    "kickoff_time": ("Giờ bóng lăn (UTC)", "`2025-08-16T14:00Z`", "FPL", ID),
    "fixture": ("Mã trận của FPL trong mùa", "số nguyên", "FPL", ID),
    "club_id": ("Câu lạc bộ của cầu thủ", "mã 3 chữ", "FPL + club_mapping", ID),
    "opp_club_id": ("Câu lạc bộ đối thủ", "mã 3 chữ", "FPL + club_mapping", ID),
    "was_home": ("Câu lạc bộ của cầu thủ đá sân nhà", "True / False", "FPL", ID),
    "element": ("Mã cầu thủ của FPL (ổn định trong một mùa, KHÔNG giữ nguyên giữa các mùa)", "số nguyên", "FPL", ID),
    "name": ("Tên cầu thủ", "chữ", "FPL", ID),
    "position": ("Vị trí: GK / DEF / MID / FWD", "GK / DEF / MID / FWD", "FPL", ID),
    "team": ("Tên câu lạc bộ theo FPL", "chữ", "FPL", ID),
    "minutes": ("Số phút thi đấu (0 = có trong đội hình đăng ký nhưng không vào sân)", "0 … 130", "FPL", TARGET),
    "starts": ("1 = đá chính, 0 = không đá chính; trống khi FPL chưa ghi (2022/23 vòng 1–15) hoặc vòng đá 2 trận "
               "không tách được", "0 / 1", "FPL", TARGET),
    "total_points": ("Điểm FPL của cầu thủ trong trận (trống ở vòng đá 2 trận)", "điểm", "FPL", POST),
    "bps": ("Điểm hiệu suất chi tiết (Bonus Points System) của FPL trong trận: cộng/trừ theo từng hành động "
            "(chuyền, tắc bóng, sút, cứu thua, lỗi...); trống ở vòng đá 2 trận", "điểm", "FPL", POST),
}
# player_availability.csv (module 4b, stage 5b): absences per match from WhoScored previews (crawler)
AVAIL_COLUMNS = {
    "match_id": ("Mã trận, khóa ghép với `matches.csv`", "`EPL_2026_2027_TOT_FUL`", "WhoScored + matches.csv", ID),
    "season": ("Mùa giải", "`2026/27`", "WhoScored", ID),
    "date": ("Ngày thi đấu", "YYYY-MM-DD", "WhoScored", ID),
    "bucket": ("`played` = trận đã đá, `upcoming` = trận sắp đá (preview trước trận)", "played / upcoming", "WhoScored", FLAG),
    "club_id": ("Câu lạc bộ của cầu thủ vắng mặt", "mã 3 chữ", "WhoScored + club_mapping", ID),
    "opp_club_id": ("Câu lạc bộ đối thủ", "mã 3 chữ", "WhoScored + club_mapping", ID),
    "player": ("Tên cầu thủ theo WhoScored", "chữ", "WhoScored", ID),
    "element": ("Mã cầu thủ FPL của mùa (ghép tên trong đội hình FPL của câu lạc bộ); trống khi không ghép được",
                "số nguyên", "WhoScored + FPL", ID),
    "fpl_name": ("Tên đầy đủ theo FPL của cầu thủ đã ghép", "chữ", "FPL", ID),
    "name_match": ("Cách ghép tên: exact / tokens / last_name / none", "chữ", "players.py", FLAG),
    "reason_category": ("Lý do vắng: injury / suspended / other", "chữ", "WhoScored", LATE),
    "status": ("`Out` = chắc chắn vắng, `Doubtful` = bỏ ngỏ", "Out / Doubtful", "WhoScored", LATE),
    "is_injury": ("Vắng vì chấn thương", "True / False", "WhoScored", LATE),
    "is_suspended": ("Vắng vì treo giò", "True / False", "WhoScored", LATE),
    "is_doubtful": ("Khả năng ra sân bỏ ngỏ", "True / False", "WhoScored", LATE),
    "ws_rating": ("Điểm trung bình WhoScored của cầu thủ trong mùa (thang 1–10)", "điểm", "WhoScored", LATE),
}
OUTCOMES = {"home": "đội nhà thắng", "draw": "hòa", "away": "đội khách thắng"}


def expand(spec):
    """Expand {side} / {o} templates into one entry per real column."""
    out = {}
    for key, val in spec.items():
        if "{side}" in key:
            for side, word in SIDES.items():
                out[key.format(side=side)] = tuple(v.format(s=word) if isinstance(v, str) else v for v in val)
        elif "{o}" in key:
            for o, word in OUTCOMES.items():
                out[key.format(o=o)] = tuple(v.replace("{O}", word) if isinstance(v, str) else v for v in val)
        else:
            out[key] = val
    return out


def type_name(s):
    if pd.api.types.is_bool_dtype(s) or set(s.dropna().unique()) <= {True, False, "True", "False"}:
        return "bool"
    if pd.api.types.is_integer_dtype(s) or (pd.api.types.is_float_dtype(s) and s.dropna().mod(1).eq(0).all()
                                            and s.notna().any()):
        return "int"
    return "float" if pd.api.types.is_float_dtype(s) else "text"


def measure(df, col):
    # "status" means played / upcoming in matches.csv; other files (player_availability.csv: Out / Doubtful) use all rows
    played = df[df.status == "played"] if "status" in df and df.status.eq("played").any() else df
    s = df[col]
    filled = df.loc[s.notna(), "season"]
    example = s.dropna().iloc[len(s.dropna()) // 2] if s.notna().any() else ""
    typ = type_name(s)
    if typ == "int" and example != "":
        example = int(float(example))
    elif isinstance(example, float):
        example = round(example, 3)
    return (typ, f"{played[col].isna().mean():.1%}", filled.min() if len(filled) else "–", f"`{example}`")


def table(df, spec, with_source):
    head = "| Cột | Kiểu | Mô tả | Đơn vị / miền | " + ("Nguồn | " if with_source else "") + \
           "Thời điểm | Có từ mùa | % thiếu* | Ví dụ |"
    lines = [head, "|" + "---|" * (head.count("|") - 1)]
    for col in df.columns:
        if col not in spec:
            raise ValueError(f"no description for column {col}")
        d = spec[col]
        typ, miss, first, ex = measure(df, col)
        src = f"{d[2]} | " if with_source else ""
        timing = d[3] if with_source else d[2]
        lines.append(f"| `{col}` | {typ} | {d[0]} | {d[1]} | {src}{timing} | {first} | {miss} | {ex} |")
    return "\n".join(lines)


def main():
    m = pd.read_csv(OUT_DIR / "matches.csv", low_memory=False)
    f = pd.read_csv(OUT_DIR / "features.csv", low_memory=False)
    match_spec = expand(MATCH_COLUMNS)
    feat_spec = {**{c: (v[0], v[1], v[3]) for c, v in match_spec.items()}, **expand(FEATURE_COLUMNS)}
    played = m.status.eq("played")

    doc = f"""# Data Dictionary – Premier League 2000/01 → 2026/27

Bộ dữ liệu sạch và bảng đặc trưng cho bài toán dự đoán tỉ số và xác suất Thắng/Hòa/Thua.
Tạo bởi `Data integration and preprocessing/` chỉ từ `data/raw_data/`; file này được sinh tự động
bằng `data_dictionary.py` – các cột *Kiểu*, *Có từ mùa*, *% thiếu*, *Ví dụ* được đo trên dữ liệu hiện tại.

## Tổng quan

| File (`data/clean/`) | Một dòng là | Số dòng | Số cột | Dùng cho |
|---|---|---|---|---|
| `matches.csv` | một trận | {len(m):,} ({played.sum():,} đã đá, {(~played).sum()} sắp đá) | {m.shape[1]} | phân tích, bộ dữ liệu sạch |
| `features.csv` | một trận | {len(f):,} | {f.shape[1]} | huấn luyện / dự đoán |

- Khóa chung: `match_id` (một trận chỉ có một dòng trong mỗi file).
- Mùa: {m.season.min()} → {m.season.max()}; 2003/04 và 2004/05 chỉ có 335/380 trận (thiếu trong nguồn gốc);
  mùa {m.season.max()} đang diễn ra.
- Cột **Thời điểm** cho biết khi nào giá trị được biết:

| Thời điểm | Ý nghĩa | Dùng làm đầu vào mô hình? |
|---|---|---|
| {ID} | khóa, tên | không (chỉ để ghép / tra cứu) |
| {PRE} | biết trước ngày thi đấu | **có** |
| {LATE} | chỉ biết ngay trước giờ bóng lăn (tỉ lệ tham chiếu sát giờ, đội hình) | có, nếu dự đoán sát giờ |
| {POST} | thống kê của chính trận đấu | **không** – chỉ dùng qua trung bình các trận trước (`features.csv`) |
| {TARGET} | điều cần dự đoán | là nhãn |
| {FLAG} | cờ chất lượng / trạng thái | lọc dữ liệu |

\\* % thiếu tính trên các trận **đã đá**. Trận sắp đá không có kết quả, thống kê và tỉ lệ tham chiếu.

## 1. `matches.csv` – bộ dữ liệu sạch

{table(m, match_spec, with_source=True)}

## 2. `features.csv` – bảng đặc trưng

Mọi đặc trưng chỉ dùng các trận đá **trước** trận đang xét (đã tự kiểm tra, xem `features_report.json`).
Trận sắp đá dùng mọi kết quả đã biết tới lúc chạy. Tiền tố `home_` / `away_` = đội nhà / đội khách.

{table(f, feat_spec, with_source=False)}

### Elo
Bắt đầu 1500 (mùa 2000/01), đội mới lên hạng 1450; sau mỗi trận đội nhà nhận
Δ = 20 × hệ số cách biệt × (kết quả − E), đội khách nhận −Δ, với kết quả = 1 / 0,5 / 0 và
E = 1 / (1 + 10^((Elo_khách − Elo_nhà − 65) / 400)); hệ số cách biệt = 1 (≤1 bàn), 1,5 (2 bàn),
(11 + cách biệt) / 8 (≥3 bàn). Đầu mỗi mùa Elo được kéo 20 % về 1500.

## 3. Lưu ý khi sử dụng
- Chia train/test **theo thời gian**, không chia ngẫu nhiên.
- Nên bỏ mùa 2000/01 khi huấn luyện (Elo, phong độ chưa có lịch sử).
- xG chỉ có từ 2014/15; tỉ lệ tham chiếu sát giờ và giờ đá từ 2019/20; sân, HLV, sơ đồ từ 2012/13 đến 2025/26.
- FotMob (thư mục `raw_data/sofascore`) có từ 2010/11 (mùa này thiếu 111 trận): đến 2015/16 chỉ có kiểm soát bóng;
  tình huống ngon ăn, sút trong vòng cấm, chuyền, tắc bóng… từ 2016/17; xG, xGOT FotMob từ 2020/21;
  chạm bóng trong vòng cấm đủ từ 2024/25 (khoảng 70–90 % các mùa 2020/21–2023/24). Các đặc trưng `*5` từ FotMob
  trống khi 5 trận trước không có số liệu – nên huấn luyện mô hình dùng chúng trên dữ liệu từ 2016/17.
  Một chỉ số FotMob chỉ được giữ ở mùa mà FotMob công bố nó cho ≥ 50 % số trận (quy tắc R12).
- **Sút trúng đích** chỉ có từ 2013/14: football-data đổi định nghĩa (tỉ lệ trúng đích / cú sút 0,55 → 0,34, FotMob
  xác nhận cùng bước nhảy). Giá trị cũ nằm ở `*_shots_on_target_legacy` (quy tắc R13, `config/data_contract.json`
  → `measurement_changes`); không trộn hai cột khi tính phong độ.
- Nguồn: mùa đang diễn ra lấy từ đầu ra của crawler trên Hugging Face (`2026_2027_new/`) ở một revision cố định;
  `data/clean/source_manifest.json` ghi revision, đường dẫn và SHA256 từng file – cùng khóa với Raw Storage.
- `provisional = True`: kết quả tạm (chỉ có tỉ số + xG), sẽ được thay khi football-data cập nhật.
- **Mốc tham chiếu bên ngoài và trận sắp đá:** dòng `upcoming` dựng từ lịch FPL nên `odds_*_prob` luôn trống. Mô hình
  dự đoán vòng tới không được dựa vào các cột này; chúng chỉ dùng làm mốc so sánh độ chính xác trên các trận đã đá.
- **Độ tin cậy của phong độ** (theo báo cáo EDA): `window_n5`, `xg_n5`, `fm_n5` cho biết mỗi trung bình `*5` dựa trên
  bao nhiêu trận; `form_age_days` và `promoted` đánh dấu đội trở lại giải với phong độ cũ. Dùng chúng để lọc
  (ví dụ chỉ huấn luyện trên `xg_n5 ≥ 3` khi thử xG) hoặc làm đặc trưng, và để phân tích độ nhạy.
- Hai mùa 2003/04, 2004/05 thiếu 45 trận mỗi mùa trong nguồn gốc nên vị trí BXH, `ppg` của các mùa này chỉ gần đúng;
  `matches.csv` có cột `season_complete` để loại khi cần.
- Quy tắc làm sạch và mọi ô đã sửa: `data/clean/cleaning_log.csv` (cột `action`: `nulled` / `imputed` /
  `corrected` / `dropped_row`), `clean_report.json`. Miền giá trị và ngưỡng làm sạch: `config/data_contract.json`.
- **Hợp đồng dữ liệu cho EDA / huấn luyện** (giai đoạn 7, `contract.py`): `data/clean/feature_spec.csv` là bảng này
  ở dạng máy đọc (thêm `group`, `source`, `model_input_allowed`, `schema_version`); `source_freshness.json` cho biết
  nguồn nào đang cũ (`stale`); khối `outputs` trong `source_manifest.json` ghi SHA256 của mọi file công bố.
  Lịch sử thay đổi cột: `docs/CHANGELOG_SCHEMA.md`.
"""
    pm_file = OUT_DIR / "player_matches.csv"
    if pm_file.exists():
        pm = pd.read_csv(pm_file, low_memory=False).assign(status="played")
        doc += f"""
## 4. `player_matches.csv` – cầu thủ theo trận (mô-đun 4b. Đội hình dự kiến)

Một dòng = một cầu thủ có trong danh sách đội ở một trận đã đá ({len(pm):,} dòng, {pm.element.nunique()} mã cầu thủ,
các mùa {", ".join(sorted(pm.season.unique()))}). Nguồn: `raw_data/fpl_api/fpl_merged_gw_<mùa>.csv`; mùa đang diễn ra
lấy từ API FPL (`event/<vòng>/live`). Chỉ các mùa có cột `starts` (từ 2022/23). Kiểm tra (giai đoạn 5b, `players.py`):
mỗi câu lạc bộ đúng 11 người đá chính mỗi trận, mọi dòng ghép được với `matches.csv`, không trùng (trận, cầu thủ);
kết quả trong `player_matches_report.json`.

{table(pm.drop(columns="status"), PLAYER_COLUMNS, with_source=True)}
"""
    av_file = OUT_DIR / "player_availability.csv"
    if av_file.exists():
        av = pd.read_csv(av_file, low_memory=False)
        doc += f"""
## 5. `player_availability.csv` – cầu thủ vắng mặt theo trận (mô-đun 4b)

Một dòng = một cầu thủ vắng mặt (chấn thương / treo giò / bỏ ngỏ) ở một trận ({len(av):,} dòng). Nguồn: trang preview
WhoScored do crawler thu thập (`2026_2027_new/matches/missing_player/all.json` → `raw_data/whoscored/`). Trận đã đá dùng
để học và kiểm chứng, trận sắp đá (`bucket = upcoming`) dùng khi dự đoán đội hình. Kiểm tra trong
`player_matches_report.json` → `availability`.

{table(av, AVAIL_COLUMNS, with_source=True)}
"""
    OUTPUT.write_text(doc, encoding="utf-8")
    print(f"{OUTPUT.name}: {len(match_spec)} + {len(expand(FEATURE_COLUMNS))} column descriptions")


if __name__ == "__main__":
    main()
