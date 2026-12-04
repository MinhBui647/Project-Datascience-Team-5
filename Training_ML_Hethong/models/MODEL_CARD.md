# MODEL CARD - hệ thống Đánh giá đội bóng

- Huấn luyện: 2026-12-04T17:05:39+07:00; features.csv `0ef62c1c4770…` (readiness PASS_WITH_WARNINGS, 2026-12-04T16:52:08+07:00)
- Chia: train 2000/01 → 2021/22, dev 2022/23 → 2023/24, test từ 2024/25 (config/splits.json); test chỉ đánh giá một lần, sau đó học lại trên toàn bộ dữ liệu đã có để phục vụ.
- Mô-đun bỏ qua: không

## 1. Sức mạnh thật (READY_WITH_CONDITIONS)

- Đầu vào: {"inputs": ["ppg", "elo", "fm_xgd_pg", "sot_diff_pg", "bc_diff_pg", "gd_pg"], "allowed_by_gate": ["ppg", "elo", "fm_xgd_pg", "sot_diff_pg", "bc_diff_pg", "gd_pg"]}
- Siêu tham số: {"alpha": 1.0, "cutoffs": [10, 19], "selection_trials": 96}
- dev: 80 dòng chung cho mọi tổ hợp
- train production: 236 dòng đến 2025/26

| mô hình | chỉ số | giá trị | n |
|---|---|---|---|
| main ppg+elo+fm_xgd_pg+sot_diff_pg+bc_diff_pg+gd_pg | r2 | 0.4972 | 80 |
| main ppg+elo+fm_xgd_pg+sot_diff_pg+bc_diff_pg+gd_pg | mae | 0.2669 | 80 |
| main ppg+elo+fm_xgd_pg+sot_diff_pg+bc_diff_pg+gd_pg | rmse | 0.3294 | 80 |
| main ppg+elo+fm_xgd_pg+sot_diff_pg+bc_diff_pg+gd_pg | spearman_per_season | 0.6550 | 80 |
| main ppg+elo+fm_xgd_pg+sot_diff_pg+bc_diff_pg+gd_pg | direction_accuracy | 0.6806 | 80 |
| fallback ppg+elo | r2 | 0.3945 | 80 |
| fallback ppg+elo | mae | 0.2929 | 80 |
| fallback ppg+elo | rmse | 0.3614 | 80 |
| fallback ppg+elo | spearman_per_season | 0.6261 | 80 |
| fallback ppg+elo | direction_accuracy | 0.6111 | 80 |
| baseline ppg (Ridge) | r2 | 0.4155 | 80 |
| baseline ppg (Ridge) | mae | 0.2927 | 80 |
| baseline ppg (Ridge) | rmse | 0.3551 | 80 |
| baseline ppg (Ridge) | spearman_per_season | 0.6068 | 80 |
| baseline ppg (Ridge) | direction_accuracy | 0.6944 | 80 |
| baseline giữ nguyên ppg | r2 | 0.1804 | 80 |
| baseline giữ nguyên ppg | mae | 0.3479 | 80 |
| baseline giữ nguyên ppg | rmse | 0.4205 | 80 |
| baseline giữ nguyên ppg | spearman_per_season | 0.6068 | 80 |
| baseline giữ nguyên ppg | direction_accuracy | nan | 80 |

## 2. Hồ sơ phong cách (READY_WITH_CONDITIONS)

- Đầu vào: {"statistics": ["possession", "passes", "pass_accuracy", "shots", "shots_inside_box", "shots_outside_box", "big_chances", "tackles", "interceptions", "clearances", "duels_won", "fouls", "yellow_cards"], "usable_axes": [1]}
- Siêu tham số: {"n_axes": 3, "k_neighbours": 3, "axis_stability_gate": [0.886, 0.505]}
- trục dùng được (độ ổn định ≥ 0.7): [1]
- elo-regression: coef_raw_unit = hệ số Elo, feature_mean = hệ số chặn, feature_scale = độ lệch chuẩn phần dư

| mô hình | chỉ số | giá trị | n |
|---|---|---|---|
| elo-regression + PCA + kNN | mean_persistence | 0.4605 | 40 |
| elo-regression + PCA + kNN | min_persistence | 0.2173 | 40 |
| elo-regression + PCA + kNN | identify_hit1 | 0.1765 | 40 |
| elo-regression + PCA + kNN | identify_hit3 | 0.4118 | 40 |
| elo-regression + PCA + kNN | identify_random_hit1 | 0.0500 | 40 |
| elo-regression + PCA + kNN | identify_random_hit3 | 0.1500 | 40 |
| elo-regression + PCA + kNN | axis1_explained_test | 0.2074 | 40 |
| elo-regression + PCA + kNN | axis2_explained_test | 0.1295 | 40 |
| elo-regression + PCA + kNN | axis3_explained_test | 0.1954 | 40 |
| elo-regression + PCA + kNN | axis1_explained_train | 0.3280 | 40 |
| elo-regression + PCA + kNN | axis2_explained_train | 0.1892 | 40 |
| elo-regression + PCA + kNN | axis3_explained_train | 0.1373 | 40 |
| chỉ số possession | persistence_test | 0.5687 | 40 |
| chỉ số possession | elo_r2_train | 0.7122 | 40 |
| chỉ số possession | elo_r2_test | 0.4883 | 40 |
| chỉ số passes | persistence_test | 0.5446 | 40 |
| chỉ số passes | elo_r2_train | 0.7306 | 40 |
| chỉ số passes | elo_r2_test | 0.0049 | 40 |
| chỉ số pass_accuracy | persistence_test | 0.6090 | 40 |
| chỉ số pass_accuracy | elo_r2_train | 0.5953 | 40 |
| chỉ số pass_accuracy | elo_r2_test | -0.8120 | 40 |
| chỉ số shots | persistence_test | 0.4557 | 40 |
| chỉ số shots | elo_r2_train | 0.6781 | 40 |
| chỉ số shots | elo_r2_test | 0.6783 | 40 |
| chỉ số shots_inside_box | persistence_test | 0.3521 | 40 |
| chỉ số shots_inside_box | elo_r2_train | 0.6607 | 40 |
| chỉ số shots_inside_box | elo_r2_test | 0.6308 | 40 |
| chỉ số shots_outside_box | persistence_test | 0.4226 | 40 |
| chỉ số shots_outside_box | elo_r2_train | 0.3656 | 40 |
| chỉ số shots_outside_box | elo_r2_test | -0.2582 | 40 |
| chỉ số big_chances | persistence_test | 0.2974 | 40 |
| chỉ số big_chances | elo_r2_train | 0.4954 | 40 |
| chỉ số big_chances | elo_r2_test | 0.0307 | 40 |
| chỉ số tackles | persistence_test | 0.5885 | 40 |
| chỉ số tackles | elo_r2_train | 0.1193 | 40 |
| chỉ số tackles | elo_r2_test | 0.1506 | 40 |
| chỉ số interceptions | persistence_test | 0.2935 | 40 |
| chỉ số interceptions | elo_r2_train | 0.1416 | 40 |
| chỉ số interceptions | elo_r2_test | -6.0436 | 40 |
| chỉ số clearances | persistence_test | 0.6500 | 40 |
| chỉ số clearances | elo_r2_train | 0.3539 | 40 |
| chỉ số clearances | elo_r2_test | -0.5657 | 40 |
| chỉ số duels_won | persistence_test | 0.2173 | 40 |
| chỉ số duels_won | elo_r2_train | 0.1223 | 40 |
| chỉ số duels_won | elo_r2_test | -1.2723 | 40 |
| chỉ số fouls | persistence_test | 0.7084 | 40 |
| chỉ số fouls | elo_r2_train | 0.1434 | 40 |
| chỉ số fouls | elo_r2_test | 0.1129 | 40 |
| chỉ số yellow_cards | persistence_test | 0.2783 | 40 |
| chỉ số yellow_cards | elo_r2_train | 0.1165 | 40 |
| chỉ số yellow_cards | elo_r2_test | -0.4865 | 40 |

## 3. Độ khó lịch thi đấu (READY)

- Đầu vào: {"inputs": ["own_elo", "difficulty"], "from_gate": ["home_elo", "away_elo", "status"]}
- Siêu tham số: {"horizon": 5, "home_adv_elo": 65}

| mô hình | chỉ số | giá trị | n |
|---|---|---|---|
| điểm ~ Elo bản thân + độ khó lịch | r2 | 0.2340 | 260 |
| điểm ~ Elo bản thân + độ khó lịch | mae | 2.5052 | 260 |
| điểm ~ Elo bản thân + độ khó lịch | partial_corr_difficulty_points | -0.2019 | 260 |
| điểm ~ Elo bản thân + độ khó lịch | points_easiest20 | 7.4038 | 260 |
| điểm ~ Elo bản thân + độ khó lịch | points_hardest20 | 5.8654 | 260 |
| điểm ~ Elo bản thân + độ khó lịch | points_per_100_elo_difficulty | -1.6163 | 260 |
| baseline điểm ~ Elo bản thân | r2 | 0.1926 | 260 |
| baseline điểm ~ Elo bản thân | mae | 2.5742 | 260 |

## 4a. Nhận định trận (READY)

- Đầu vào: {"main": {"hda": ["elo_diff", "diff_goals_against5"], "goals": ["elo_diff", "home_goals_for5", "home_goals_against5", "home_home_points5", "home_home_goals_for5", "home_home_goals_against5", "away_goals_for5", "away_goals_against5", "away_away_goals_for5", "away_away_goals_against5", "home_elo", "diff_points5", "h2h_matches"]}, "fallback": {"hda": ["elo_diff", "diff_points5", "diff_goals_for5", "diff_goals_against5"], "goals": ["elo_diff", "home_goals_for5", "home_goals_against5", "away_goals_for5", "away_goals_against5"]}, "own_model": {"goals": [], "train_from": 2013, "weight_main": 1.0}, "d
- Siêu tham số: {"main": {"C": 0.1, "alpha": 0.01, "rho": -0.03813335887854604, "dev_log_loss": 0.9521556290009823}, "fallback": {"C": 0.01, "alpha": 0.01, "rho": -0.037773424458570376}, "probability_source": "poisson", "rolling_seasons": [2016, 2023], "own_model_blend": [{"weight_main": 1.0, "rolling_log_loss": 0.9604726846262412, "diff_vs_main": 0.0, "ci_low": 0.0, "ci_high": 0.0}, {"weight_main": 0.75, "rolling_log_loss": 0.9592235163914724, "diff_vs_main": -0.001249168234768965, "ci_low": -0.0020754970009184306, "ci_high": -0.0003892157765884506}, {"weight_main": 0.5, "rolling_log_loss": 0.958603266963161
- nguồn xác suất H/D/A chọn bằng rolling-origin 2016-2023: poisson
- ngưỡng kết luận 'không thua' (chọn trên rolling dev, đúng ≥ 85%): 0.5

| mô hình | chỉ số | giá trị | n |
|---|---|---|---|
| M0 tần suất | log_loss | 1.0831 | 889 |
| M0 tần suất | rps | 0.2314 | 889 |
| M0 tần suất | brier | 0.6564 | 889 |
| M0 tần suất | accuracy | 0.4196 | 889 |
| main | log_loss | 1.0082 | 889 |
| main | rps | 0.2058 | 889 |
| main | brier | 0.6044 | 889 |
| main | accuracy | 0.4983 | 889 |
| main | goals_mae | 0.9032 | 889 |
| main · nguồn logistic | log_loss | 1.0112 | 889 |
| main · nguồn logistic | rolling_dev_log_loss | 0.9624 | 889 |
| main · nguồn poisson (được chọn) | log_loss | 1.0082 | 889 |
| main · nguồn poisson (được chọn) | rolling_dev_log_loss | 0.9605 | 889 |
| main · nguồn avg | log_loss | 1.0091 | 889 |
| main · nguồn avg | rolling_dev_log_loss | 0.9609 | 889 |
| fallback | log_loss | 1.0103 | 889 |
| fallback | rps | 0.2065 | 889 |
| fallback | brier | 0.6059 | 889 |
| fallback | accuracy | 0.4972 | 889 |
| fallback | goals_mae | 0.9049 | 889 |
| (tham chiếu) mốc bên ngoài | log_loss | 0.9975 | 889 |
| (tham chiếu) mốc bên ngoài | rps | 0.2022 | 889 |
| (tham chiếu) mốc bên ngoài | brier | 0.5974 | 889 |
| (tham chiếu) mốc bên ngoài | accuracy | 0.5141 | 889 |
| main: kết luận 'không thua' khi tự tin ≥ 0.45 | precision_not_lose | 0.8219 | 584 |
| main: kết luận 'không thua' khi tự tin ≥ 0.45 | coverage | 0.6569 | 584 |
| main: kết luận 'không thua' khi tự tin ≥ 0.50 | precision_not_lose | 0.8416 | 442 |
| main: kết luận 'không thua' khi tự tin ≥ 0.50 | coverage | 0.4972 | 442 |
| main: kết luận 'không thua' khi tự tin ≥ 0.55 | precision_not_lose | 0.8459 | 305 |
| main: kết luận 'không thua' khi tự tin ≥ 0.55 | coverage | 0.3431 | 305 |
| main: kết luận 'không thua' khi tự tin ≥ 0.60 | precision_not_lose | 0.8927 | 205 |
| main: kết luận 'không thua' khi tự tin ≥ 0.60 | coverage | 0.2306 | 205 |
| main: kết luận 'không thua' khi tự tin ≥ 0.65 | precision_not_lose | 0.8958 | 144 |
| main: kết luận 'không thua' khi tự tin ≥ 0.65 | coverage | 0.1620 | 144 |
| main: kết luận 'không thua' khi tự tin ≥ 0.70 | precision_not_lose | 0.9136 | 81 |
| main: kết luận 'không thua' khi tự tin ≥ 0.70 | coverage | 0.0911 | 81 |
| main: kết luận 'không thua' khi tự tin ≥ 0.75 | precision_not_lose | 0.9444 | 36 |
| main: kết luận 'không thua' khi tự tin ≥ 0.75 | coverage | 0.0405 | 36 |
| main · lớp H | precision | 0.5093 | 373 |
| main · lớp H | recall | 0.8097 | 373 |
| main · lớp H | f1 | 0.6253 | 373 |
| main · lớp H | predicted_share | 0.6670 | 373 |
| main · lớp D | precision | 0.3030 | 233 |
| main · lớp D | recall | 0.0429 | 233 |
| main · lớp D | f1 | 0.0752 | 233 |
| main · lớp D | predicted_share | 0.0371 | 233 |
| main · lớp A | precision | 0.4943 | 283 |
| main · lớp A | recall | 0.4594 | 283 |
| main · lớp A | f1 | 0.4762 | 283 |
| main · lớp A | predicted_share | 0.2958 | 283 |
| main · tổng hợp lớp | macro_f1 | 0.3922 | 889 |
| main · tổng hợp lớp | weighted_f1 | 0.4336 | 889 |
| main · số bàn và tỉ số | home_goals_mae | 0.9637 | 889 |
| main · số bàn và tỉ số | away_goals_mae | 0.8427 | 889 |
| main · số bàn và tỉ số | home_goals_rmse | 1.1862 | 889 |
| main · số bàn và tỉ số | away_goals_rmse | 1.0896 | 889 |
| main · số bàn và tỉ số | total_goals_mae | 1.2719 | 889 |
| main · số bàn và tỉ số | exact_score_hit_likeliest | 0.1237 | 889 |
| main · số bàn và tỉ số | exact_score_hit_pred | 0.0889 | 889 |
| main · số bàn và tỉ số | top3_score_hit | 0.3116 | 889 |

## 6. Mô phỏng mùa giải (READY)

- Đầu vào: {"inputs": "lam_h, lam_a của mô hình số bàn 4a cho mọi trận còn lại", "from_module": "match"}
- Siêu tham số: {"sigma": 0.1, "sigma_grid": [0.0, 0.05, 0.1, 0.15, 0.2], "rps_dev_by_sigma": {"0.0": 0.073268254625, "0.05": 0.0729608902368421, "0.1": 0.07281144966447368, "0.15": 0.0733036726513158, "0.2": 0.07487098105263158}, "n_sims": 20000, "cut_rounds": [0, 10, 19, 29]}
- sigma chọn bằng backtest 2016-2023: 0.1

| mô hình | chỉ số | giá trị | n |
|---|---|---|---|
| mô phỏng (sigma 0.0) | rps | 0.1283 | 40 |
| mô phỏng (sigma 0.0) | brier_title | 0.0588 | 40 |
| mô phỏng (sigma 0.0) | brier_top4 | 0.0939 | 40 |
| mô phỏng (sigma 0.0) | brier_relegation | 0.0956 | 40 |
| mô phỏng (sigma 0.0) | points_mae | 10.3300 | 40 |
| mô phỏng (sigma 0.0) | naive_points_mae | 12.8720 | 40 |
| mô phỏng (sigma 0.0) | rest_ppg_mae | 0.2718 | 40 |
| mô phỏng (sigma 0.0) | p_title_of_champion | 0.1649 | 40 |
| mô phỏng (sigma 0.0) | coverage_p10_p90 | 0.5000 | 40 |
| mô phỏng (sigma 0.0) | rps | 0.0925 | 40 |
| mô phỏng (sigma 0.0) | brier_title | 0.0263 | 40 |
| mô phỏng (sigma 0.0) | brier_top4 | 0.0835 | 40 |
| mô phỏng (sigma 0.0) | brier_relegation | 0.0524 | 40 |
| mô phỏng (sigma 0.0) | points_mae | 8.1600 | 40 |
| mô phỏng (sigma 0.0) | naive_points_mae | 9.7200 | 40 |
| mô phỏng (sigma 0.0) | rest_ppg_mae | 0.2914 | 40 |
| mô phỏng (sigma 0.0) | p_title_of_champion | 0.4597 | 40 |
| mô phỏng (sigma 0.0) | coverage_p10_p90 | 0.5500 | 40 |
| mô phỏng (sigma 0.0) | rps | 0.0666 | 40 |
| mô phỏng (sigma 0.0) | brier_title | 0.0056 | 40 |
| mô phỏng (sigma 0.0) | brier_top4 | 0.0469 | 40 |
| mô phỏng (sigma 0.0) | brier_relegation | 0.0122 | 40 |
| mô phỏng (sigma 0.0) | points_mae | 5.3850 | 40 |
| mô phỏng (sigma 0.0) | naive_points_mae | 6.6528 | 40 |
| mô phỏng (sigma 0.0) | rest_ppg_mae | 0.2825 | 40 |
| mô phỏng (sigma 0.0) | p_title_of_champion | 0.7851 | 40 |
| mô phỏng (sigma 0.0) | coverage_p10_p90 | 0.6750 | 40 |
| mô phỏng (sigma 0.0) | rps | 0.0508 | 40 |
| mô phỏng (sigma 0.0) | brier_title | 0.0003 | 40 |
| mô phỏng (sigma 0.0) | brier_top4 | 0.0579 | 40 |
| mô phỏng (sigma 0.0) | brier_relegation | 0.0065 | 40 |
| mô phỏng (sigma 0.0) | points_mae | 3.5475 | 40 |
| mô phỏng (sigma 0.0) | naive_points_mae | 3.6354 | 40 |
| mô phỏng (sigma 0.0) | rest_ppg_mae | 0.3940 | 40 |
| mô phỏng (sigma 0.0) | p_title_of_champion | 0.9595 | 40 |
| mô phỏng (sigma 0.0) | coverage_p10_p90 | 0.8000 | 40 |
| mô phỏng (sigma 0.1) - được chọn | rps | 0.1243 | 40 |
| mô phỏng (sigma 0.1) - được chọn | brier_title | 0.0511 | 40 |
| mô phỏng (sigma 0.1) - được chọn | brier_top4 | 0.0929 | 40 |
| mô phỏng (sigma 0.1) - được chọn | brier_relegation | 0.0954 | 40 |
| mô phỏng (sigma 0.1) - được chọn | points_mae | 10.2675 | 40 |
| mô phỏng (sigma 0.1) - được chọn | naive_points_mae | 12.8720 | 40 |
| mô phỏng (sigma 0.1) - được chọn | rest_ppg_mae | 0.2702 | 40 |
| mô phỏng (sigma 0.1) - được chọn | p_title_of_champion | 0.1813 | 40 |
| mô phỏng (sigma 0.1) - được chọn | coverage_p10_p90 | 0.7000 | 40 |
| mô phỏng (sigma 0.1) - được chọn | rps | 0.0908 | 40 |
| mô phỏng (sigma 0.1) - được chọn | brier_title | 0.0264 | 40 |
| mô phỏng (sigma 0.1) - được chọn | brier_top4 | 0.0800 | 40 |
| mô phỏng (sigma 0.1) - được chọn | brier_relegation | 0.0548 | 40 |
| mô phỏng (sigma 0.1) - được chọn | points_mae | 8.1550 | 40 |
| mô phỏng (sigma 0.1) - được chọn | naive_points_mae | 9.7200 | 40 |
| mô phỏng (sigma 0.1) - được chọn | rest_ppg_mae | 0.2913 | 40 |
| mô phỏng (sigma 0.1) - được chọn | p_title_of_champion | 0.4269 | 40 |
| mô phỏng (sigma 0.1) - được chọn | coverage_p10_p90 | 0.7250 | 40 |
| mô phỏng (sigma 0.1) - được chọn | rps | 0.0656 | 40 |
| mô phỏng (sigma 0.1) - được chọn | brier_title | 0.0069 | 40 |
| mô phỏng (sigma 0.1) - được chọn | brier_top4 | 0.0464 | 40 |
| mô phỏng (sigma 0.1) - được chọn | brier_relegation | 0.0153 | 40 |
| mô phỏng (sigma 0.1) - được chọn | points_mae | 5.3900 | 40 |
| mô phỏng (sigma 0.1) - được chọn | naive_points_mae | 6.6528 | 40 |
| mô phỏng (sigma 0.1) - được chọn | rest_ppg_mae | 0.2828 | 40 |
| mô phỏng (sigma 0.1) - được chọn | p_title_of_champion | 0.7468 | 40 |
| mô phỏng (sigma 0.1) - được chọn | coverage_p10_p90 | 0.8250 | 40 |
| mô phỏng (sigma 0.1) - được chọn | rps | 0.0504 | 40 |
| mô phỏng (sigma 0.1) - được chọn | brier_title | 0.0005 | 40 |
| mô phỏng (sigma 0.1) - được chọn | brier_top4 | 0.0565 | 40 |
| mô phỏng (sigma 0.1) - được chọn | brier_relegation | 0.0078 | 40 |
| mô phỏng (sigma 0.1) - được chọn | points_mae | 3.5325 | 40 |
| mô phỏng (sigma 0.1) - được chọn | naive_points_mae | 3.6354 | 40 |
| mô phỏng (sigma 0.1) - được chọn | rest_ppg_mae | 0.3924 | 40 |
| mô phỏng (sigma 0.1) - được chọn | p_title_of_champion | 0.9464 | 40 |
| mô phỏng (sigma 0.1) - được chọn | coverage_p10_p90 | 0.8250 | 40 |
| main: mô phỏng (sigma 0.1) - trung bình 4 thời điểm | rps | 0.0828 | 160 |
| main: mô phỏng (sigma 0.1) - trung bình 4 thời điểm | points_mae | 6.8362 | 160 |
| main: mô phỏng (sigma 0.1) - trung bình 4 thời điểm | naive_points_mae | 8.2200 | 160 |
| main: mô phỏng (sigma 0.1) - trung bình 4 thời điểm | coverage_p10_p90 | 0.7688 | 160 |

## 4b. Đội hình dự kiến (READY)

- Đầu vào: {"inputs": ["prev_start", "start_rate3", "start_rate5", "start_rate_season", "min90_rate5", "n_prev", "days_since_played", "prev_season_start_rate", "was_home", "pos_GK", "pos_DEF", "pos_MID", "pos_FWD"], "target": "starts", "data_columns_from_gate": ["element", "team", "kickoff_time", "fixture", "starts", "minutes"]}
- Siêu tham số: {"C": 10.0, "dev_log_loss_by_C": {"0.01": 0.2811711915370134, "0.1": 0.27828720648553634, "1.0": 0.27788283785226214, "10.0": 0.27784229500063595}, "sure_threshold": 0.85, "sure_precision_target": 0.9, "doubtful_factor": 0.7950589663296271}

| mô hình | chỉ số | giá trị | n |
|---|---|---|---|
| logistic (lịch sử ra sân) | log_loss | 0.2996 | 65529 |
| logistic (lịch sử ra sân) | auc | 0.9359 | 65529 |
| logistic (lịch sử ra sân) | accuracy_at_0.5 | 0.8784 | 65529 |
| logistic (lịch sử ra sân) | xi_correct_of_11 | 8.8076 | 65529 |
| logistic (lịch sử ra sân) | baseline_prev_xi_correct_of_11 | 8.5129 | 65529 |
| logistic (lịch sử ra sân) | sure_threshold | 0.8500 | 65529 |
| logistic (lịch sử ra sân) | sure_precision | 0.8974 | 65529 |
| logistic (lịch sử ra sân) | sure_per_club_match | 5.8082 | 65529 |
| baseline tỉ lệ đá chính chung | log_loss | 0.6098 | 65529 |
| baseline tỉ lệ đá chính chung | auc | 0.5000 | 65529 |
| không dùng dữ liệu chấn thương | xi_correct_of_11 | 8.9068 | 3967 |
| có dữ liệu chấn thương (Out = 0, Doubtful × hệ số) | xi_correct_of_11 | 9.0254 | 3967 |
| có dữ liệu chấn thương (Out = 0, Doubtful × hệ số) | doubtful_factor | 0.7951 | 3967 |
| có dữ liệu chấn thương (Out = 0, Doubtful × hệ số) | out_players_who_did_not_start | 0.9941 | 3967 |
| có dữ liệu chấn thương (Out = 0, Doubtful × hệ số) | doubtful_start_rate_calibration | 0.2010 | 3967 |

## 4c. Chiến thuật (READY)

- Đầu vào: {"ovr_inputs": ["total_points per 90", "bps per 90"], "formations": {"4-3-3": "tấn công", "3-4-3": "tấn công", "4-4-2": "cân bằng", "3-5-2": "cân bằng", "4-2-3-1": "cân bằng", "5-3-2": "phòng ngự", "5-4-1": "phòng ngự"}}
- Siêu tham số: {"prior_matches": 3, "prev_season_weight": 0.5, "elo_gap": 75, "change_margin": 1.0, "policy": {"mạnh hơn": {"prefer": ["phòng ngự", "cân bằng"], "basis": "quy tắc chuyên môn; dữ liệu 13 mùa cùng chiều (tốt nhất cân bằng -0.004, kém nhất tấn công -0.081 điểm/trận so với kỳ vọng Elo) nhưng chưa đủ chắc", "stance": "nên đá phòng ngự / cân bằng"}, "ngang tầm": {"prefer": ["cân bằng"], "basis": "quy tắc chuyên môn; dữ liệu 13 mùa cùng chiều (tốt nhất cân bằng +0.017, kém nhất phòng ngự -0.084 điểm/trận so với kỳ vọng Elo) nhưng chưa đủ chắc", "stance": "nên đá cân bằng"}, "yếu hơn": {"prefer": ["t

| mô hình | chỉ số | giá trị | n |
|---|---|---|---|
| OVR đội hình xuất phát (hiệu số bàn ~ Elo + OVR) | r2_gd_elo_only | 0.1323 | 889 |
| OVR đội hình xuất phát (hiệu số bàn ~ Elo + OVR) | r2_gd_elo_plus_ovr | 0.1385 | 889 |
| OVR đội hình xuất phát (hiệu số bàn ~ Elo + OVR) | partial_corr_ovr_gd_given_elo | 0.0762 | 889 |
| OVR đội hình xuất phát (hiệu số bàn ~ Elo + OVR) | goals_per_10_ovr | 0.2588 | 889 |
| đối thủ mạnh hơn · đá cân bằng | points_per_match | 0.7767 | 2114 |
| đối thủ mạnh hơn · đá cân bằng | expected_by_elo | 0.7810 | 2114 |
| đối thủ mạnh hơn · đá cân bằng | above_expected | -0.0043 | 2114 |
| đối thủ mạnh hơn · đá cân bằng | ci_low | -0.0501 | 2114 |
| đối thủ mạnh hơn · đá cân bằng | ci_high | 0.0428 | 2114 |
| đối thủ mạnh hơn · đá phòng ngự | points_per_match | 0.6882 | 680 |
| đối thủ mạnh hơn · đá phòng ngự | expected_by_elo | 0.7070 | 680 |
| đối thủ mạnh hơn · đá phòng ngự | above_expected | -0.0187 | 680 |
| đối thủ mạnh hơn · đá phòng ngự | ci_low | -0.0944 | 680 |
| đối thủ mạnh hơn · đá phòng ngự | ci_high | 0.0647 | 680 |
| đối thủ mạnh hơn · đá tấn công | points_per_match | 0.6900 | 400 |
| đối thủ mạnh hơn · đá tấn công | expected_by_elo | 0.7708 | 400 |
| đối thủ mạnh hơn · đá tấn công | above_expected | -0.0808 | 400 |
| đối thủ mạnh hơn · đá tấn công | ci_low | -0.1633 | 400 |
| đối thủ mạnh hơn · đá tấn công | ci_high | 0.0141 | 400 |
| đối thủ ngang tầm · đá cân bằng | points_per_match | 1.3867 | 2480 |
| đối thủ ngang tầm · đá cân bằng | expected_by_elo | 1.3695 | 2480 |
| đối thủ ngang tầm · đá cân bằng | above_expected | 0.0172 | 2480 |
| đối thủ ngang tầm · đá cân bằng | ci_low | -0.0373 | 2480 |
| đối thủ ngang tầm · đá cân bằng | ci_high | 0.0658 | 2480 |
| đối thủ ngang tầm · đá phòng ngự | points_per_match | 1.2548 | 471 |
| đối thủ ngang tầm · đá phòng ngự | expected_by_elo | 1.3386 | 471 |
| đối thủ ngang tầm · đá phòng ngự | above_expected | -0.0838 | 471 |
| đối thủ ngang tầm · đá phòng ngự | ci_low | -0.2178 | 471 |
| đối thủ ngang tầm · đá phòng ngự | ci_high | 0.0196 | 471 |
| đối thủ ngang tầm · đá tấn công | points_per_match | 1.3309 | 541 |
| đối thủ ngang tầm · đá tấn công | expected_by_elo | 1.3794 | 541 |
| đối thủ ngang tầm · đá tấn công | above_expected | -0.0486 | 541 |
| đối thủ ngang tầm · đá tấn công | ci_low | -0.1656 | 541 |
| đối thủ ngang tầm · đá tấn công | ci_high | 0.0644 | 541 |
| đối thủ yếu hơn · đá cân bằng | points_per_match | 1.9946 | 2056 |
| đối thủ yếu hơn · đá cân bằng | expected_by_elo | 1.9857 | 2056 |
| đối thủ yếu hơn · đá cân bằng | above_expected | 0.0089 | 2056 |
| đối thủ yếu hơn · đá cân bằng | ci_low | -0.0396 | 2056 |
| đối thủ yếu hơn · đá cân bằng | ci_high | 0.0536 | 2056 |
| đối thủ yếu hơn · đá phòng ngự | points_per_match | 2.0442 | 339 |
| đối thủ yếu hơn · đá phòng ngự | expected_by_elo | 2.0308 | 339 |
| đối thủ yếu hơn · đá phòng ngự | above_expected | 0.0134 | 339 |
| đối thủ yếu hơn · đá phòng ngự | ci_low | -0.1046 | 339 |
| đối thủ yếu hơn · đá phòng ngự | ci_high | 0.1435 | 339 |
| đối thủ yếu hơn · đá tấn công | points_per_match | 2.1640 | 799 |
| đối thủ yếu hơn · đá tấn công | expected_by_elo | 2.0959 | 799 |
| đối thủ yếu hơn · đá tấn công | above_expected | 0.0680 | 799 |
| đối thủ yếu hơn · đá tấn công | ci_low | -0.0158 | 799 |
| đối thủ yếu hơn · đá tấn công | ci_high | 0.1444 | 799 |

## Quyết định Y7 (mùa 2020/21 không khán giả)

Không thêm biến thời kỳ: bài thi thử I13 của cổng readiness cho thấy `no_crowd` không giúp thắng/hòa/thua và làm tệ hơn dự đoán số bàn (influence_tests.csv), nên mô hình 4a học trên mọi mùa với cùng một bộ đặc trưng.
