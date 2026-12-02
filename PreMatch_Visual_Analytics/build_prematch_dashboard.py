"""
=============================================================================
EPL PRE-MATCH VISUAL ANALYTICS DASHBOARD SUITE
Thư mục độc lập: PreMatch_Visual_Analytics/
Mục tiêu: Xây dựng trọn gói dữ liệu trực quan hóa (thang 0–100 & %), bộ nhãn
          Badge tự động, câu nhận định tự động (Auto Insights), tài liệu
          hướng dẫn đọc (visual_guide.md) và các biểu đồ mẫu 300 DPI cho
          người xem & chuyên gia bóng đá (KHÔNG dùng để huấn luyện mô hình ML).

7 Nhóm Chỉ số Trực quan hóa:
  1. Chỉ số Áp đảo Thế trận & Ép sân           -> Radar + Butterfly Bar (0–100 / %)
  2. Khả năng Bùng nổ Hiệp 2                    -> Stacked Bar H1/H2 + Radar (0–100)
  3. Bản lĩnh Giữ lợi thế & Lội ngược dòng      -> Dual Progress Bar + Badge (0–100 / %)
  4. Chất lượng Cơ hội & Xâm nhập Vòng cấm      -> Radar + Butterfly Bar (0–100)
  5. Độ Sắc bén Dứt điểm                        -> Radar + Badge "Sát thủ / Chân gỗ" (0–100 / %)
  6. Lịch sử Bàn thắng Đối đầu (H2H)            -> Semi-circle Gauge Tài/Xỉu + Badge (0–100)
  7. Bất đối xứng Sân bãi (Khôn nhà Dại chợ)    -> Diverging Bar + Badge "Pháo đài" (0–100)

Cách chạy:
  python build_prematch_dashboard.py
  python build_prematch_dashboard.py --match-id EPL_2025_2026_ARS_CHE
  python build_prematch_dashboard.py --home "Arsenal" --away "Chelsea" --season "2025/26"
=============================================================================
"""

import argparse
import os
import sys
import urllib.request
from pathlib import Path
import numpy as np
import pandas as pd
import matplotlib

# Cấu hình backend đồ họa an toàn cho CLI & Colab/Jupyter
if "google.colab" not in sys.modules and not hasattr(sys, "ps1"):
    try:
        get_ipython()
    except NameError:
        matplotlib.use("Agg")

import matplotlib.pyplot as plt
import matplotlib.gridspec as gridspec
import matplotlib.patches as patches

plt.rcParams["font.sans-serif"] = ["DejaVu Sans", "Arial", "Helvetica", "sans-serif"]
plt.rcParams["axes.unicode_minus"] = False

HF_BASE_URL = "https://huggingface.co/datasets/Toibinguz/epl-premier-league-dataset/resolve/main"
EPS = 1e-6
DPI = 300

# Bảng màu chuẩn báo chí thể thao hiện đại
COLOR_HOME = "#1D4ED8"   # Xanh dương đậm (Đội nhà)
COLOR_AWAY = "#DC2626"   # Đỏ đậm (Đội khách)
COLOR_BG = "#F8FAFC"     # Nền sáng
COLOR_CARD = "#FFFFFF"   # Nền thẻ
COLOR_DARK = "#0F172A"   # Nền header tối
COLOR_TEXT = "#0F172A"   # Chữ chính
COLOR_MUTED = "#475569"  # Chữ phụ
COLOR_GRID = "#CBD5E1"   # Lưới mảnh


# ---------------------------------------------------------------------------
# 1. NẠP DỮ LIỆU GỐC (KHÔNG GHI ĐÈ BẤT KỲ DỮ LIỆU CŨ NÀO)
# ---------------------------------------------------------------------------
def resolve_inputs(out_dir: Path, features_arg: str | None, matches_arg: str | None) -> tuple[Path, Path]:
    """Tìm clean/features.csv & clean/matches.csv; ưu tiên đọc từ thư mục cục bộ hoặc tự tải vào raw_inputs/."""
    raw_dir = out_dir / "raw_inputs"
    os.makedirs(raw_dir, exist_ok=True)
    sibling_raw = out_dir.parent / "Feature_Engineering_V2" / "raw_inputs"

    def _get(user_arg: str | None, fname: str, hf_rel: str) -> Path:
        if user_arg and Path(user_arg).exists():
            return Path(user_arg).resolve()
        if (raw_dir / fname).exists():
            return raw_dir / fname
        if (sibling_raw / fname).exists():
            return sibling_raw / fname
        dest = raw_dir / fname
        print(f">> Đang tải {hf_rel} về {dest} ...")
        urllib.request.urlretrieve(f"{HF_BASE_URL}/{hf_rel}", dest)
        return dest

    return (
        _get(features_arg, "features.csv", "clean/features.csv"),
        _get(matches_arg, "matches.csv", "clean/matches.csv"),
    )


def scale_to_100(series: pd.Series, low: float, high: float) -> pd.Series:
    """Chuẩn hóa tuyến tính có cắt biên [low, high] -> [0, 100] giúp công thức minh bạch & bất biến theo thời gian."""
    return (((series - low) / (high - low)) * 100.0).clip(0.0, 100.0).round(1)


# ---------------------------------------------------------------------------
# 2. TÍNH TOÁN 7 NHÓM CHỈ SỐ & CHUẨN HÓA THANG 0–100 / % (CHỐNG LEAKAGE .shift(1))
# ---------------------------------------------------------------------------
def compute_visual_metrics(features_df: pd.DataFrame, matches_df: pd.DataFrame) -> pd.DataFrame:
    """Tính 7 nhóm chỉ số trực quan hóa hoàn toàn từ các cột có sẵn, chuẩn hóa 0–100 & %."""
    f = features_df.sort_values(["date", "match_id"]).reset_index(drop=True).copy()
    m = matches_df.sort_values(["date", "match_id"]).reset_index(drop=True).copy()

    assert len(f) == len(m) and (f["match_id"].values == m["match_id"].values).all(), (
        "features.csv và matches.csv phải khớp 1-1 theo match_id!"
    )

    # Tạo bảng dài theo đội (2 dòng/trận) để tính rolling/EWMA chống leakage bằng .shift(1)
    home_rec = pd.DataFrame({
        "match_id": m["match_id"], "date": m["date"], "team": m["home_team"], "is_home": 1,
        "gf": m["home_goals"].astype(float), "ga": m["away_goals"].astype(float),
        "ht_gf": m["ht_home_goals"].astype(float), "ht_ga": m["ht_away_goals"].astype(float),
        "shots_for": m["home_shots"].astype(float), "shots_against": m["away_shots"].astype(float),
        "sot_for": m["home_shots_on_target"].astype(float), "sot_against": m["away_shots_on_target"].astype(float),
        "corners_for": m["home_corners"].astype(float), "corners_against": m["away_corners"].astype(float),
        "poss": m["home_possession"].astype(float), "xg": m["home_xg"].astype(float),
        "box_shots": m["home_shots_inside_box"].astype(float),
        "box_touches": m["home_touches_opp_box"].astype(float),
    })
    away_rec = pd.DataFrame({
        "match_id": m["match_id"], "date": m["date"], "team": m["away_team"], "is_home": 0,
        "gf": m["away_goals"].astype(float), "ga": m["home_goals"].astype(float),
        "ht_gf": m["ht_away_goals"].astype(float), "ht_ga": m["ht_home_goals"].astype(float),
        "shots_for": m["away_shots"].astype(float), "shots_against": m["home_shots"].astype(float),
        "sot_for": m["away_shots_on_target"].astype(float), "sot_against": m["home_shots_on_target"].astype(float),
        "corners_for": m["away_corners"].astype(float), "corners_against": m["home_corners"].astype(float),
        "poss": m["away_possession"].astype(float), "xg": m["away_xg"].astype(float),
        "box_shots": m["away_shots_inside_box"].astype(float),
        "box_touches": m["away_touches_opp_box"].astype(float),
    })

    long_df = pd.concat([home_rec, away_rec], ignore_index=True)
    long_df = long_df.sort_values(["team", "date", "match_id"]).reset_index(drop=True)

    # --- Đại lượng cấp 1 trận (chỉ tổng hợp SAU .shift(1)) ---
    shot_share = long_df["shots_for"] / (long_df["shots_for"] + long_df["shots_against"] + EPS)
    sot_share = long_df["sot_for"] / (long_df["sot_for"] + long_df["sot_against"] + EPS)
    corner_share = long_df["corners_for"] / (long_df["corners_for"] + long_df["corners_against"] + EPS)
    base_dom = 0.40 * shot_share + 0.35 * sot_share + 0.25 * corner_share
    long_df["match_dom"] = np.where(long_df["poss"].notna(), 0.80 * base_dom + 0.20 * (long_df["poss"] / 100.0), base_dom)

    long_df["g2h"] = long_df["gf"] - long_df["ht_gf"]
    long_df["ga2h"] = long_df["ga"] - long_df["ht_ga"]
    long_df["gd2h"] = long_df["g2h"] - long_df["ga2h"]

    long_df["lead_ht"] = (long_df["ht_gf"] > long_df["ht_ga"]).astype(float)
    long_df["won_lead_ht"] = ((long_df["ht_gf"] > long_df["ht_ga"]) & (long_df["gf"] > long_df["ga"])).astype(float)
    long_df["trail_ht"] = (long_df["ht_gf"] < long_df["ht_ga"]).astype(float)
    long_df["pts_trail_ht"] = ((long_df["ht_gf"] < long_df["ht_ga"]) & (long_df["gf"] >= long_df["ga"])).astype(float)

    long_df["box_pressure_raw"] = long_df["sot_for"].fillna(0.0) + 0.50 * long_df["corners_for"].fillna(0.0)
    long_df["g_minus_xg"] = long_df["gf"] - long_df["xg"]

    # --- Tổng hợp theo đội với .shift(1) ---
    g = long_df.groupby("team", group_keys=False)

    # Nhóm 1: Áp đảo Thế trận & Ép sân (EWMA span=6 -> % thực & điểm 0–100)
    dom_raw = g["match_dom"].transform(lambda s: s.shift(1).ewm(span=6, min_periods=1).mean()).fillna(0.50)
    long_df["dominance_pct"] = (dom_raw * 100.0).round(1)
    long_df["dominance_score_100"] = scale_to_100(dom_raw, 0.30, 0.70)

    # Nhóm 2: Khả năng Bùng nổ Hiệp 2 (Rolling 10 -> hiệu số H2, tỷ trọng bàn H2 % & điểm 0–100)
    h2_net = g["gd2h"].transform(lambda s: s.shift(1).rolling(10, min_periods=1).mean()).fillna(0.0)
    g2h_sum10 = g["g2h"].transform(lambda s: s.shift(1).rolling(10, min_periods=1).sum()).fillna(0.0)
    gf_sum10 = g["gf"].transform(lambda s: s.shift(1).rolling(10, min_periods=1).sum()).fillna(0.0)
    h2_share = (g2h_sum10 + 3.0 * 0.55) / (gf_sum10 + 3.0)
    long_df["second_half_net_goals"] = h2_net.round(2)
    long_df["second_half_goal_share_pct"] = (h2_share * 100.0).round(1)
    long_df["second_half_score_100"] = scale_to_100(h2_net, -1.0, 1.0)

    # Nhóm 3: Bản lĩnh Giữ lợi thế & Lội ngược dòng (Rolling 10, Bayesian prior 80% / 20%)
    lead_cnt = g["lead_ht"].transform(lambda s: s.shift(1).rolling(10, min_periods=1).sum()).fillna(0.0)
    won_lead = g["won_lead_ht"].transform(lambda s: s.shift(1).rolling(10, min_periods=1).sum()).fillna(0.0)
    lead_hold = (won_lead + 3.0 * 0.80) / (lead_cnt + 3.0)

    trail_cnt = g["trail_ht"].transform(lambda s: s.shift(1).rolling(10, min_periods=1).sum()).fillna(0.0)
    pts_trail = g["pts_trail_ht"].transform(lambda s: s.shift(1).rolling(10, min_periods=1).sum()).fillna(0.0)
    comeback = (pts_trail + 3.0 * 0.20) / (trail_cnt + 3.0)

    long_df["lead_hold_pct"] = (lead_hold * 100.0).round(1)
    long_df["comeback_pct"] = (comeback * 100.0).round(1)
    # Điểm Bản lĩnh tổng hợp 0–100 (60% giữ lợi thế + 40% lội ngược dòng, chuẩn hóa [0.40, 0.78])
    mental_raw = 0.60 * lead_hold + 0.40 * comeback
    long_df["resilience_score_100"] = scale_to_100(mental_raw, 0.40, 0.78)

    # Nhóm 4: Chất lượng Cơ hội & Mức độ Xâm nhập Vòng cấm (Rolling 10)
    shots_sum10 = g["shots_for"].transform(lambda s: s.shift(1).rolling(10, min_periods=1).sum()).fillna(0.0)
    sot_sum10 = g["sot_for"].transform(lambda s: s.shift(1).rolling(10, min_periods=1).sum()).fillna(0.0)
    bp_mean10 = g["box_pressure_raw"].transform(lambda s: s.shift(1).rolling(10, min_periods=1).mean()).fillna(7.5)

    shot_acc = (sot_sum10 + 5.0 * 0.42) / (shots_sum10 + 5.0)
    box_proxy = 0.50 * shot_acc + 0.50 * np.minimum(bp_mean10 / 12.0, 1.0)

    box_shots_sum10 = g["box_shots"].transform(lambda s: s.shift(1).rolling(10, min_periods=3).sum())
    box_shots_ratio = (box_shots_sum10 + 5.0 * 0.65) / (shots_sum10 + 5.0)
    box_touches_mean10 = g["box_touches"].transform(lambda s: s.shift(1).rolling(10, min_periods=3).mean())
    box_touches_norm = np.minimum(box_touches_mean10 / 35.0, 1.0)

    cq_raw = np.where(
        box_shots_ratio.notna() & box_touches_norm.notna(),
        0.45 * box_shots_ratio + 0.35 * shot_acc + 0.20 * box_touches_norm,
        np.where(box_shots_ratio.notna(), 0.55 * box_shots_ratio + 0.45 * shot_acc, box_proxy),
    )
    long_df["chance_quality_score_100"] = scale_to_100(pd.Series(cq_raw, index=long_df.index), 0.42, 0.68)
    xg_sum10 = g["xg"].transform(lambda s: s.shift(1).rolling(10, min_periods=3).sum())
    long_df["xg_per_shot"] = np.where(xg_sum10.notna(), (xg_sum10 / (shots_sum10 + 1.0)).round(3), np.nan)

    # Nhóm 5: Độ Sắc bén Dứt điểm (Rolling 10 -> % chuyển hóa SOT thành bàn & điểm 0–100)
    fin_raw = (gf_sum10 + 10.0 * 0.25) / (sot_sum10 + 10.0)
    long_df["finishing_conv_pct"] = (fin_raw * 100.0).round(1)
    long_df["finishing_score_100"] = scale_to_100(fin_raw, 0.16, 0.44)
    long_df["finishing_over_xg"] = g["g_minus_xg"].transform(lambda s: s.shift(1).rolling(10, min_periods=3).mean()).round(2)

    # Ghép lại thành bảng trận đấu (Home / Away)
    export_team_cols = [
        "dominance_pct", "dominance_score_100",
        "second_half_net_goals", "second_half_goal_share_pct", "second_half_score_100",
        "lead_hold_pct", "comeback_pct", "resilience_score_100",
        "chance_quality_score_100", "xg_per_shot",
        "finishing_conv_pct", "finishing_score_100", "finishing_over_xg",
    ]
    h_df = long_df[long_df["is_home"] == 1][["match_id"] + export_team_cols].rename(columns={c: f"home_{c}" for c in export_team_cols})
    a_df = long_df[long_df["is_home"] == 0][["match_id"] + export_team_cols].rename(columns={c: f"away_{c}" for c in export_team_cols})

    vis_df = f[["match_id", "season", "date", "home_team", "away_team", "home_elo", "away_elo", "home_goals", "away_goals", "result"]].merge(
        h_df, on="match_id", how="left"
    ).merge(a_df, on="match_id", how="left")

    # Nhóm 6: Lịch sử Bàn thắng Đối đầu H2H (5 trận gần nhất theo cặp đấu, .shift(1) + Bayesian shrinkage k=3)
    pair_key = ["__".join(sorted([h, a])) for h, a in zip(m["home_team"], m["away_team"])]
    h2h_tmp = pd.DataFrame({
        "pair_key": pair_key,
        "tot_g": (m["home_goals"] + m["away_goals"]).astype(float),
        "is_o25": ((m["home_goals"] + m["away_goals"]) >= 3).astype(float),
    })
    h2h_tot_sum = h2h_tmp.groupby("pair_key", group_keys=False)["tot_g"].transform(lambda s: s.shift(1).rolling(5, min_periods=1).sum()).fillna(0.0)
    h2h_cnt = h2h_tmp.groupby("pair_key", group_keys=False)["tot_g"].transform(lambda s: s.shift(1).rolling(5, min_periods=1).count()).fillna(0.0)
    h2h_o25_sum = h2h_tmp.groupby("pair_key", group_keys=False)["is_o25"].transform(lambda s: s.shift(1).rolling(5, min_periods=1).sum()).fillna(0.0)

    h2h_avg_goals = (h2h_tot_sum + 3.0 * 2.75) / (h2h_cnt + 3.0)
    h2h_o25_rate = (h2h_o25_sum + 3.0 * 0.52) / (h2h_cnt + 3.0)
    h2h_n = f["h2h_matches"].fillna(0.0)
    h2h_gd_shrunk = (h2h_n / (h2h_n + 3.0)) * f["h2h_home_goal_diff"].fillna(0.0)

    vis_df["h2h_avg_total_goals"] = h2h_avg_goals.round(2)
    vis_df["h2h_over25_pct"] = (h2h_o25_rate * 100.0).round(1)
    vis_df["h2h_goal_tempo_score_100"] = scale_to_100(h2h_avg_goals, 1.80, 3.80)
    vis_df["home_h2h_edge_score_100"] = scale_to_100(h2h_gd_shrunk, -1.50, 1.50)
    vis_df["away_h2h_edge_score_100"] = scale_to_100(-h2h_gd_shrunk, -1.50, 1.50)

    # Nhóm 7: Bất đối xứng Sân bãi (Khôn nhà Dại chợ -> thang 0–100)
    h_fortress = ((f["home_home_points5"] - f["home_points5"]) + 0.50 * (f["home_home_goals_for5"] - f["home_goals_for5"])).fillna(0.0)
    a_travel = ((f["away_away_points5"] - f["away_points5"]) - 0.50 * (f["away_away_goals_against5"] - f["away_goals_against5"])).fillna(0.0)

    vis_df["home_fortress_raw"] = h_fortress.round(2)
    vis_df["away_travel_raw"] = a_travel.round(2)
    vis_df["home_venue_score_100"] = scale_to_100(h_fortress, -1.50, 1.80)
    vis_df["away_venue_score_100"] = scale_to_100(a_travel, -1.80, 1.50)

    # Sinh tự động Badges & Auto Insight Text cho từng trận
    vis_df["home_badges"] = vis_df.apply(lambda r: " | ".join(generate_team_badges(r, "home")), axis=1)
    vis_df["away_badges"] = vis_df.apply(lambda r: " | ".join(generate_team_badges(r, "away")), axis=1)
    vis_df["match_badges"] = vis_df.apply(lambda r: " | ".join(generate_match_badges(r)), axis=1)
    vis_df["auto_insight_summary"] = vis_df.apply(lambda r: " ".join(generate_auto_insights(r)), axis=1)

    return vis_df


# ---------------------------------------------------------------------------
# 3. BỘ SINH BADGE & CÂU NHẬN ĐỊNH TỰ ĐỘNG (AUTO INSIGHT ENGINE)
# ---------------------------------------------------------------------------
def generate_team_badges(row: pd.Series, side: str) -> list[str]:
    """Sinh các thẻ nhãn (Badge) trực quan ngắn gọn cho Đội nhà hoặc Đội khách."""
    badges = []
    dom = row[f"{side}_dominance_score_100"]
    h2 = row[f"{side}_second_half_score_100"]
    res = row[f"{side}_resilience_score_100"]
    cq = row[f"{side}_chance_quality_score_100"]
    fin = row[f"{side}_finishing_score_100"]
    ven = row[f"{side}_venue_score_100"]

    if dom >= 70:
        badges.append("Ép sân áp đảo")
    elif dom <= 30:
        badges.append("Chơi chịu trận")

    if h2 >= 70:
        badges.append("Bùng nổ Hiệp 2")
    elif h2 <= 30:
        badges.append("Hụt hơi cuối trận")

    if fin >= 70:
        badges.append("Dứt điểm sát thủ")
    elif fin <= 30:
        badges.append("Chân gỗ / Phung phí")

    if cq >= 72:
        badges.append("Khoan phá vòng cấm")

    if res >= 72:
        badges.append("Bản lĩnh thép")
    elif res <= 30:
        badges.append("Dễ đánh rơi lợi thế")

    if side == "home" and ven >= 70:
        badges.append("Pháo đài sân nhà")
    elif side == "away" and ven >= 70:
        badges.append("Vua sân khách")
    elif side == "away" and ven <= 30:
        badges.append("Yếu bóng vía xa nhà")

    return badges[:3] if badges else ["Phong độ cân bằng"]


def generate_match_badges(row: pd.Series) -> list[str]:
    """Sinh thẻ nhãn đặc trưng cho toàn cặp đấu."""
    tags = []
    if row["h2h_goal_tempo_score_100"] >= 65:
        tags.append("H2H Mưa bàn thắng")
    elif row["h2h_goal_tempo_score_100"] <= 35:
        tags.append("H2H Giằng co ít bàn")
    else:
        tags.append("H2H Nhịp độ trung bình")

    if abs(row["home_dominance_score_100"] - row["away_dominance_score_100"]) >= 25:
        tags.append("Thế trận một chiều")
    else:
        tags.append("Thế trận giằng co")

    if row["home_h2h_edge_score_100"] >= 70:
        tags.append(f"Lịch sử ủng hộ {row['home_team']}")
    elif row["away_h2h_edge_score_100"] >= 70:
        tags.append(f"Khắc tinh: {row['away_team']}")
    return tags


def generate_auto_insights(row: pd.Series) -> list[str]:
    """Sinh 3 câu nhận định tiếng Việt chuẩn phân tích trước trận từ 7 nhóm chỉ số 0–100."""
    h, a = row["home_team"], row["away_team"]
    lines = []

    # 1. Thế trận & Xâm nhập vòng cấm
    hd, ad = row["home_dominance_score_100"], row["away_dominance_score_100"]
    hcq, acq = row["home_chance_quality_score_100"], row["away_chance_quality_score_100"]
    if abs(hd - ad) < 10:
        lines.append(
            f"• Cục diện thế trận: Hai đội có mức áp đảo khá tương đương ({h}: {hd:.0f}/100 vs {a}: {ad:.0f}/100), chất lượng xâm nhập vòng cấm lần lượt đạt {hcq:.0f} và {acq:.0f}/100."
        )
    elif hd > ad:
        lines.append(
            f"• Cục diện thế trận: {h} nắm quyền kiểm soát vượt trội ({hd:.0f}/100 so với {ad:.0f}/100 của {a}) cùng chỉ số xâm nhập vòng cấm {hcq:.0f}/100 — dự báo thế trận chủ nhà ép sân."
        )
    else:
        lines.append(
            f"• Cảnh báo thế trận: Dù làm khách, {a} lại áp đảo tốt hơn gần đây ({ad:.0f}/100 vs {hd:.0f}/100) với chất lượng cơ hội {acq:.0f}/100 — chủ nhà dễ bị cuốn vào lối chơi của đối thủ."
        )

    # 2. Hiệp 2, Bản lĩnh & Dứt điểm
    h2h, a2h = row["home_second_half_score_100"], row["away_second_half_score_100"]
    hfin, afin = row["home_finishing_score_100"], row["away_finishing_score_100"]
    hres, ares = row["home_resilience_score_100"], row["away_resilience_score_100"]
    top_2h = h if h2h >= a2h else a
    lines.append(
        f"• Hiệp 2 & Độ sắc bén: {top_2h} nhỉnh hơn ở khả năng bùng nổ hiệp 2 ({max(h2h, a2h):.0f}/100 vs {min(h2h, a2h):.0f}/100); độ sắc bén dứt điểm của {h} đạt {hfin:.0f}/100 ({row['home_finishing_conv_pct']:.1f}%) so với {a} đạt {afin:.0f}/100 ({row['away_finishing_conv_pct']:.1f}%), điểm bản lĩnh tâm lý {hres:.0f} vs {ares:.0f}/100."
    )

    # 3. H2H & Sân bãi
    hv, av = row["home_venue_score_100"], row["away_venue_score_100"]
    tempo_desc = "cởi mở, giàu bàn thắng" if row["h2h_goal_tempo_score_100"] >= 65 else ("chặt chẽ, ít bàn" if row["h2h_goal_tempo_score_100"] <= 35 else "cân bằng")
    lines.append(
        f"• Đối đầu H2H & Sân bãi: Lịch sử 5 lần gặp gần nhất có nhịp độ {tempo_desc} (TB {row['h2h_avg_total_goals']:.2f} bàn/trận, {row['h2h_over25_pct']:.0f}% Tài 2.5); điểm lợi thế sân bãi {h} đạt {hv:.0f}/100 so với bản lĩnh sân khách {a} đạt {av:.0f}/100."
    )
    return lines


# ---------------------------------------------------------------------------
# 4. VẼ DASHBOARD TRƯỚC TRẬN (RADAR + BUTTERFLY + STACKED BAR + GAUGE + BADGES)
# ---------------------------------------------------------------------------
def draw_semi_gauge(ax, score_100: float, avg_goals: float, over25_pct: float):
    """Vẽ đồng hồ bán nguyệt (Semi-circle Gauge) cho chỉ số Nhịp độ Bàn thắng H2H."""
    ax.set_aspect("equal")
    ax.axis("off")
    # 3 vùng màu: Xỉu / Trung bình / Tài
    wedges = [
        (180, 120, "#3B82F6", "Ít bàn"),
        (120, 60, "#F59E0B", "Trung bình"),
        (60, 0, "#EF4444", "Mưa bàn"),
    ]
    for t1, t2, col, _ in wedges:
        w = patches.Wedge((0, 0), 1.0, t2, t1, width=0.28, facecolor=col, edgecolor="white", linewidth=2, alpha=0.88)
        ax.add_patch(w)

    # Kim chỉ giá trị (0 -> 180 độ, 100 -> 0 độ)
    angle_deg = 180.0 - (np.clip(score_100, 0, 100) / 100.0) * 180.0
    angle_rad = np.deg2rad(angle_deg)
    ax.plot([0, 0.78 * np.cos(angle_rad)], [0, 0.78 * np.sin(angle_rad)], color=COLOR_DARK, linewidth=3.2, solid_capstyle="round")
    ax.add_patch(patches.Circle((0, 0), 0.08, facecolor=COLOR_DARK, zorder=5))

    ax.text(0, -0.18, f"{score_100:.0f} / 100", ha="center", va="center", fontsize=13.5, weight="bold", color=COLOR_DARK)
    ax.text(0, -0.38, f"TB {avg_goals:.2f} bàn/trận  •  Tài 2.5: {over25_pct:.0f}%", ha="center", va="center", fontsize=9.2, color=COLOR_MUTED, weight="bold")
    ax.text(-0.98, -0.12, "Xỉu", ha="center", fontsize=8.5, color="#2563EB", weight="bold")
    ax.text(0.98, -0.12, "Tài", ha="center", fontsize=8.5, color="#DC2626", weight="bold")
    ax.set_xlim(-1.18, 1.18)
    ax.set_ylim(-0.50, 1.15)
    ax.set_title("Đồng hồ Lịch sử Bàn thắng H2H", fontsize=10.8, weight="bold", color=COLOR_TEXT, pad=4)


def short_team_name(name: str) -> str:
    """Rút gọn tên đội bóng gọn đẹp cho trục biểu đồ."""
    mapping = {
        "Manchester City": "Man City",
        "Manchester United": "Man Utd",
        "Nottingham Forest": "Nott'm Forest",
        "Tottenham": "Tottenham",
        "Crystal Palace": "C. Palace",
        "Wolverhampton": "Wolves",
        "West Ham": "West Ham",
    }
    return mapping.get(name, name[:12])


def plot_prematch_dashboard(row: pd.Series, out_path: Path):
    """Vẽ Full Pre-Match Analytics Dashboard (300 DPI) kết hợp Radar + Butterfly + Stacked Bar H1/H2 + Gauge H2H + Badges."""
    h_team, a_team = row["home_team"], row["away_team"]
    fig = plt.figure(figsize=(17.2, 10.6), facecolor=COLOR_BG)
    gs = gridspec.GridSpec(
        3, 3,
        height_ratios=[0.17, 0.64, 0.19],
        width_ratios=[0.37, 0.39, 0.24],
        hspace=0.30, wspace=0.22
    )

    # --- 1) HEADER + BADGES ---
    ax_head = fig.add_subplot(gs[0, :])
    ax_head.axis("off")
    ax_head.add_patch(patches.FancyBboxPatch((0, 0.04), 1.0, 0.92, boxstyle="round,pad=0.012", facecolor=COLOR_DARK, edgecolor="none", transform=ax_head.transAxes))
    ax_head.text(0.02, 0.74, f"PRE-MATCH ANALYTICS DASHBOARD:  {h_team.upper()}  vs  {a_team.upper()}", color="white", fontsize=14.5, weight="bold", va="center", transform=ax_head.transAxes)
    ax_head.text(0.02, 0.44, f"Mùa {row['season']}  |  Ngày: {str(row['date'])[:10]}  |  Mã trận: {row['match_id']}  |  Thang điểm 0–100 (Dữ liệu trước trận)", color="#CBD5E1", fontsize=9.6, va="center", transform=ax_head.transAxes)
    ax_head.text(0.98, 0.44, f"[{row['match_badges']}]", color="#FDE047", fontsize=9.5, weight="bold", ha="right", va="center", transform=ax_head.transAxes)
    ax_head.text(0.02, 0.16, f"■ {h_team} (Nhà): [{row['home_badges']}]        ■ {a_team} (Khách): [{row['away_badges']}]", color="#93C5FD", fontsize=9.4, weight="bold", va="center", transform=ax_head.transAxes)

    # --- 2) PANEL TRÁI: RADAR 7 TRỤC (THANG 0–100) ---
    ax_rad = fig.add_subplot(gs[1, 0], polar=True, facecolor=COLOR_CARD)
    radar_labels = [
        "Áp đảo\nThế trận", "Bùng nổ\nHiệp 2", "Bản lĩnh\nTâm lý",
        "Chất lượng\nCơ hội", "Sắc bén\nDứt điểm", "Ưu thế\nĐối đầu H2H", "Lợi thế\nSân bãi"
    ]
    h_rad = [
        row["home_dominance_score_100"], row["home_second_half_score_100"], row["home_resilience_score_100"],
        row["home_chance_quality_score_100"], row["home_finishing_score_100"], row["home_h2h_edge_score_100"],
        row["home_venue_score_100"]
    ]
    a_rad = [
        row["away_dominance_score_100"], row["away_second_half_score_100"], row["away_resilience_score_100"],
        row["away_chance_quality_score_100"], row["away_finishing_score_100"], row["away_h2h_edge_score_100"],
        row["away_venue_score_100"]
    ]
    angles = np.linspace(0, 2 * np.pi, len(radar_labels), endpoint=False).tolist()
    ang_c = angles + [angles[0]]
    ax_rad.set_theta_offset(np.pi / 2)
    ax_rad.set_theta_direction(-1)
    ax_rad.set_ylim(0, 100)
    ax_rad.set_yticks([25, 50, 75, 100])
    ax_rad.set_yticklabels(["25", "50", "75", "100"], fontsize=8, color=COLOR_MUTED)
    ax_rad.set_xticks(angles)
    ax_rad.set_xticklabels(radar_labels, fontsize=9.0, weight="bold", color=COLOR_TEXT)
    ax_rad.tick_params(axis="x", pad=10)
    ax_rad.grid(color=COLOR_GRID, linestyle="--", linewidth=0.8)
    ax_rad.spines["polar"].set_color(COLOR_GRID)

    ax_rad.plot(ang_c, h_rad + [h_rad[0]], color=COLOR_HOME, lw=2.5, marker="o", ms=5, label=f"{short_team_name(h_team)} (Nhà)")
    ax_rad.fill(ang_c, h_rad + [h_rad[0]], color=COLOR_HOME, alpha=0.18)
    ax_rad.plot(ang_c, a_rad + [a_rad[0]], color=COLOR_AWAY, lw=2.5, marker="s", ms=5, label=f"{short_team_name(a_team)} (Khách)")
    ax_rad.fill(ang_c, a_rad + [a_rad[0]], color=COLOR_AWAY, alpha=0.14)
    ax_rad.legend(loc="upper center", bbox_to_anchor=(0.5, -0.14), ncol=2, frameon=True, facecolor="white", edgecolor=COLOR_GRID, fontsize=9.2)

    # --- 3) PANEL GIỮA: BUTTERFLY COMPARISON (ĐIỂM 0–100 + GIÁ TRỊ THỰC) ---
    ax_bar = fig.add_subplot(gs[1, 1], facecolor=COLOR_CARD)
    items = [
        ("1. Áp đảo Thế trận", row["home_dominance_score_100"], row["away_dominance_score_100"], f"{row['home_dominance_pct']:.1f}%", f"{row['away_dominance_pct']:.1f}%"),
        ("2. Bùng nổ Hiệp 2", row["home_second_half_score_100"], row["away_second_half_score_100"], f"{row['home_second_half_net_goals']:+.2f}", f"{row['away_second_half_net_goals']:+.2f}"),
        ("3. Bản lĩnh Tâm lý", row["home_resilience_score_100"], row["away_resilience_score_100"], f"{row['home_resilience_score_100']:.0f}đ", f"{row['away_resilience_score_100']:.0f}đ"),
        ("4. Chất lượng Cơ hội", row["home_chance_quality_score_100"], row["away_chance_quality_score_100"], f"{row['home_chance_quality_score_100']:.0f}đ", f"{row['away_chance_quality_score_100']:.0f}đ"),
        ("5. Sắc bén Dứt điểm", row["home_finishing_score_100"], row["away_finishing_score_100"], f"{row['home_finishing_conv_pct']:.1f}%", f"{row['away_finishing_conv_pct']:.1f}%"),
        ("6. Ưu thế Đối đầu H2H", row["home_h2h_edge_score_100"], row["away_h2h_edge_score_100"], f"{row['home_h2h_edge_score_100']:.0f}đ", f"{row['away_h2h_edge_score_100']:.0f}đ"),
        ("7. Lợi thế Sân bãi", row["home_venue_score_100"], row["away_venue_score_100"], f"{row['home_venue_score_100']:.0f}đ", f"{row['away_venue_score_100']:.0f}đ"),
    ]
    y_pos = np.arange(len(items))[::-1]
    for i, (lbl, hs, as_, h_txt, a_txt) in enumerate(items):
        y = y_pos[i]
        ax_bar.barh(y, -100, height=0.52, color="#E2E8F0", alpha=0.45)
        ax_bar.barh(y, 100, height=0.52, color="#E2E8F0", alpha=0.45)
        ax_bar.barh(y, -hs, height=0.52, color=COLOR_HOME, alpha=0.92 if hs >= as_ else 0.48)
        ax_bar.barh(y, as_, height=0.52, color=COLOR_AWAY, alpha=0.92 if as_ >= hs else 0.48)
        ax_bar.text(-104, y, h_txt, ha="right", va="center", fontsize=9.5, weight="bold" if hs >= as_ else "normal", color=COLOR_HOME)
        ax_bar.text(104, y, a_txt, ha="left", va="center", fontsize=9.5, weight="bold" if as_ >= hs else "normal", color=COLOR_AWAY)
        ax_bar.text(0, y + 0.34, lbl, ha="center", va="bottom", fontsize=9.2, weight="bold", color=COLOR_TEXT)

    ax_bar.axvline(0, color="#334155", lw=1.1)
    ax_bar.set_xlim(-142, 142)
    ax_bar.set_ylim(-0.55, len(items) - 0.1)
    ax_bar.set_yticks([])
    ax_bar.set_xticks([-100, -50, 0, 50, 100])
    ax_bar.set_xticklabels(["100", "50", "0", "50", "100"], fontsize=8.5, color=COLOR_MUTED)
    for sp in ("top", "right", "left"):
        ax_bar.spines[sp].set_visible(False)
    ax_bar.spines["bottom"].set_color(COLOR_GRID)
    ax_bar.set_title(f"So sánh Trực diện: {short_team_name(h_team)} vs {short_team_name(a_team)}", fontsize=11.5, weight="bold", color=COLOR_TEXT, pad=12)

    # --- 4) PANEL PHẢI: CHIA 2 Ô (TRÊN: GAUGE H2H, DƯỚI: STACKED BAR TỶ TRỌNG BÀN H1 vs H2) ---
    gs_right = gridspec.GridSpecFromSubplotSpec(2, 1, subplot_spec=gs[1, 2], height_ratios=[0.52, 0.48], hspace=0.34)
    ax_gauge = fig.add_subplot(gs_right[0], facecolor=COLOR_CARD)
    draw_semi_gauge(ax_gauge, row["h2h_goal_tempo_score_100"], row["h2h_avg_total_goals"], row["h2h_over25_pct"])

    ax_stk = fig.add_subplot(gs_right[1], facecolor=COLOR_CARD)
    h_2h_pct = row["home_second_half_goal_share_pct"]
    a_2h_pct = row["away_second_half_goal_share_pct"]
    h_1h_pct = 100.0 - h_2h_pct
    a_1h_pct = 100.0 - a_2h_pct

    teams_short = [short_team_name(h_team), short_team_name(a_team)]
    ax_stk.barh(teams_short, [h_1h_pct, a_1h_pct], color="#94A3B8", height=0.48, label="Hiệp 1 (%)")
    ax_stk.barh(teams_short, [h_2h_pct, a_2h_pct], left=[h_1h_pct, a_1h_pct], color="#F97316", height=0.48, label="Hiệp 2 (%)")
    for idx_t, (p1, p2) in enumerate([(h_1h_pct, h_2h_pct), (a_1h_pct, a_2h_pct)]):
        ax_stk.text(p1 / 2, idx_t, f"{p1:.0f}%", ha="center", va="center", color="white", fontsize=8.8, weight="bold")
        ax_stk.text(p1 + p2 / 2, idx_t, f"{p2:.0f}%", ha="center", va="center", color="white", fontsize=8.8, weight="bold")
    ax_stk.set_xlim(0, 100)
    ax_stk.set_xticks([0, 50, 100])
    ax_stk.set_xticklabels(["0%", "50%", "100%"], fontsize=8, color=COLOR_MUTED)
    ax_stk.tick_params(axis="y", labelsize=9.2)
    for sp in ("top", "right"):
        ax_stk.spines[sp].set_visible(False)
    ax_stk.set_title("Phân bổ Bàn thắng H1 vs H2", fontsize=10.5, weight="bold", color=COLOR_TEXT, pad=6)
    ax_stk.legend(loc="upper center", bbox_to_anchor=(0.5, -0.26), ncol=2, frameon=False, fontsize=8.5)

    # --- 5) PANEL DƯỚI: AUTO INSIGHT BOX ---
    ax_ins = fig.add_subplot(gs[2, :])
    ax_ins.axis("off")
    ax_ins.add_patch(patches.FancyBboxPatch((0, 0.02), 1.0, 0.95, boxstyle="round,pad=0.012", facecolor="#FFFFFF", edgecolor="#CBD5E1", lw=1.2, transform=ax_ins.transAxes))
    ax_ins.text(0.015, 0.84, "NHẬN ĐỊNH TỰ ĐỘNG CHO NGƯỜI XEM & CHUYÊN GIA (AUTO INSIGHTS)", fontsize=10.2, weight="bold", color=COLOR_DARK, transform=ax_ins.transAxes)
    for k, line in enumerate(generate_auto_insights(row)):
        ax_ins.text(0.015, 0.61 - k * 0.23, line, fontsize=9.3, color="#1E293B", va="center", transform=ax_ins.transAxes)

    plt.savefig(out_path, dpi=DPI, bbox_inches="tight", facecolor=COLOR_BG)
    plt.close(fig)
    print(f">> [OK] Đã xuất Dashboard trận đấu: {out_path}")


# ---------------------------------------------------------------------------
# 5. BẢN ĐỒ PHONG CÁCH 20 ĐỘI TOÀN GIẢI (THANG 0–100)
# ---------------------------------------------------------------------------
def plot_league_tactical_map(vis_df: pd.DataFrame, season: str, out_path: Path):
    """Vẽ bản đồ 4 góc phần tư phong cách thi đấu cho 20 đội mùa giải được chọn."""
    sub = vis_df[vis_df["season"] == season]
    h_p = sub[["home_team", "home_dominance_score_100", "home_finishing_score_100", "home_chance_quality_score_100", "home_second_half_score_100"]].rename(
        columns={"home_team": "team", "home_dominance_score_100": "dom", "home_finishing_score_100": "fin", "home_chance_quality_score_100": "cq", "home_second_half_score_100": "h2"}
    )
    a_p = sub[["away_team", "away_dominance_score_100", "away_finishing_score_100", "away_chance_quality_score_100", "away_second_half_score_100"]].rename(
        columns={"away_team": "team", "away_dominance_score_100": "dom", "away_finishing_score_100": "fin", "away_chance_quality_score_100": "cq", "away_second_half_score_100": "h2"}
    )
    prof = pd.concat([h_p, a_p], ignore_index=True).groupby("team", as_index=False).mean()

    fig, ax = plt.subplots(figsize=(11.5, 7.6), facecolor=COLOR_BG)
    ax.set_facecolor(COLOR_CARD)

    sc = ax.scatter(
        prof["dom"], prof["fin"],
        s=(prof["cq"] - prof["cq"].min() + 12) * 14,
        c=prof["h2"], cmap="RdYlGn", vmin=25, vmax=75,
        alpha=0.90, edgecolors="#1E293B", lw=1.2, zorder=3
    )
    ax.axvline(50, color="#64748B", ls="--", lw=1.2, zorder=2)
    ax.axhline(50, color="#64748B", ls="--", lw=1.2, zorder=2)

    xlim = (max(0, prof["dom"].min() - 6), min(100, prof["dom"].max() + 6))
    ylim = (max(0, prof["fin"].min() - 6), min(100, prof["fin"].max() + 6))
    ax.set_xlim(xlim)
    ax.set_ylim(ylim)

    ax.text(xlim[1] - 1, ylim[1] - 1, "ÁP ĐẢO & SẮC BÉN\n(Nhóm đua Vô địch / Top 4)", ha="right", va="top", fontsize=9.2, weight="bold", color="#15803D", bbox=dict(boxstyle="round,pad=0.3", facecolor="#DCFCE7", edgecolor="none", alpha=0.85))
    ax.text(xlim[0] + 1, ylim[1] - 1, "PHẢN CÔNG SẮC LẸM\n(Ít ép sân nhưng tận dụng cực ngọt)", ha="left", va="top", fontsize=9.2, weight="bold", color="#1D4ED8", bbox=dict(boxstyle="round,pad=0.3", facecolor="#DBEAFE", edgecolor="none", alpha=0.85))
    ax.text(xlim[1] - 1, ylim[0] + 1, "ÉP SÂN NHƯNG PHUNG PHÍ\n(Tạo nhiều cơ hội nhưng dứt điểm kém)", ha="right", va="bottom", fontsize=9.2, weight="bold", color="#B45309", bbox=dict(boxstyle="round,pad=0.3", facecolor="#FEF3C7", edgecolor="none", alpha=0.85))
    ax.text(xlim[0] + 1, ylim[0] + 1, "BỊ ĐỘNG & KÉM SẮC\n(Nhóm chịu áp lực trụ hạng)", ha="left", va="bottom", fontsize=9.2, weight="bold", color="#B91C1C", bbox=dict(boxstyle="round,pad=0.3", facecolor="#FEE2E2", edgecolor="none", alpha=0.85))

    for _, r in prof.iterrows():
        ax.annotate(r["team"], (r["dom"], r["fin"]), xytext=(0, 8), textcoords="offset points", ha="center", fontsize=8.8, weight="bold", color=COLOR_TEXT, zorder=4)

    cbar = plt.colorbar(sc, ax=ax, pad=0.02)
    cbar.set_label("Điểm Bùng nổ Hiệp 2 (Thang 0–100)", fontsize=10, weight="bold")
    ax.set_xlabel("Điểm Áp đảo Thế trận & Ép sân (Thang 0–100)", fontsize=11, weight="bold", labelpad=8)
    ax.set_ylabel("Điểm Độ Sắc bén Dứt điểm (Thang 0–100)", fontsize=11, weight="bold", labelpad=8)
    ax.set_title(f"Bản đồ Phong cách Thi đấu 20 Đội EPL — Mùa {season}\n(Kích thước bóng = Điểm Chất lượng Cơ hội  |  Màu sắc = Điểm Bùng nổ Hiệp 2)", fontsize=12.8, weight="bold", pad=12)
    ax.grid(color=COLOR_GRID, ls=":", lw=0.8, zorder=1)

    plt.tight_layout()
    plt.savefig(out_path, dpi=DPI, bbox_inches="tight", facecolor=COLOR_BG)
    plt.close(fig)
    print(f">> [OK] Đã xuất Bản đồ Phong cách 20 đội: {out_path}")


# ---------------------------------------------------------------------------
# 6. XUẤT TÀI LIỆU HƯỚNG DẪN ĐỌC BIỂU ĐỒ (visual_guide.md)
# ---------------------------------------------------------------------------
VISUAL_GUIDE_MD = r"""# HƯỚNG DẪN ĐỌC BIỂU ĐỒ & CHỈ SỐ PHÂN TÍCH TRƯỚC TRẬN (PRE-MATCH VISUAL GUIDE)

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
"""


# ---------------------------------------------------------------------------
# 7. MAIN ENTRYPOINT
# ---------------------------------------------------------------------------
def main():
    parser = argparse.ArgumentParser(description="EPL Pre-Match Visual Analytics Builder")
    parser.add_argument("--features-csv", type=str, default=None, help="Đường dẫn clean/features.csv")
    parser.add_argument("--matches-csv", type=str, default=None, help="Đường dẫn clean/matches.csv")
    parser.add_argument("--match-id", type=str, default=None, help="Vẽ Dashboard riêng cho 1 match_id")
    parser.add_argument("--home", type=str, default=None, help="Tên đội nhà (dùng kèm --away, --season)")
    parser.add_argument("--away", type=str, default=None, help="Tên đội khách")
    parser.add_argument("--season", type=str, default="2025/26", help="Mùa giải vẽ bản đồ toàn giải")
    args = parser.parse_args()

    out_dir = Path(__file__).resolve().parent
    charts_dir = out_dir / "charts"
    os.makedirs(charts_dir, exist_ok=True)

    print("=" * 80)
    print("PRE-MATCH VISUAL ANALYTICS — XÂY DỰNG DỮ LIỆU 0–100 & DASHBOARD TRỰC QUAN")
    print("=" * 80)

    f_path, m_path = resolve_inputs(out_dir, args.features_csv, args.matches_csv)
    features_df = pd.read_csv(f_path, low_memory=False)
    matches_df = pd.read_csv(m_path, low_memory=False)
    print(f">> [1/4] Đã nạp dữ liệu gốc: {len(features_df)} trận (2000/01 – 2026/27)")

    vis_df = compute_visual_metrics(features_df, matches_df)

    # 1. Xuất CSV chuyên dụng cho Dashboard
    out_csv = out_dir / "prematch_visual_metrics.csv"
    vis_df.to_csv(out_csv, index=False, encoding="utf-8-sig")
    print(f">> [2/4] Đã xuất dữ liệu trực quan hóa 0–100: {out_csv} ({vis_df.shape[0]} trận x {vis_df.shape[1]} cột)")

    # 2. Xuất tài liệu hướng dẫn đọc visual_guide.md
    guide_path = out_dir / "visual_guide.md"
    guide_path.write_text(VISUAL_GUIDE_MD.strip() + "\n", encoding="utf-8")
    print(f">> [3/4] Đã xuất tài liệu hướng dẫn đọc biểu đồ: {guide_path}")

    # 3. Xuất biểu đồ mẫu 300 DPI
    print(">> [4/4] Đang xuất các biểu đồ mẫu độ phân giải 300 DPI...")
    if args.match_id:
        hit = vis_df[vis_df["match_id"] == args.match_id]
        if hit.empty:
            raise ValueError(f"Không tìm thấy match_id='{args.match_id}'!")
        plot_prematch_dashboard(hit.iloc[0], charts_dir / f"dashboard_{args.match_id}.png")
    elif args.home and args.away:
        hit = vis_df[(vis_df["home_team"] == args.home) & (vis_df["away_team"] == args.away) & (vis_df["season"] == args.season)]
        if hit.empty:
            raise ValueError(f"Không tìm thấy trận {args.home} vs {args.away} mùa {args.season}!")
        mid = hit.iloc[0]["match_id"]
        plot_prematch_dashboard(hit.iloc[0], charts_dir / f"dashboard_{mid}.png")
    else:
        for mid in ["EPL_2025_2026_MCI_ARS", "EPL_2025_2026_LIV_MUN"]:
            hit = vis_df[vis_df["match_id"] == mid]
            if not hit.empty:
                plot_prematch_dashboard(hit.iloc[0], charts_dir / f"dashboard_{mid}.png")
        plot_league_tactical_map(vis_df, args.season, charts_dir / f"league_tactical_map_{args.season.replace('/', '_')}.png")

    print(f"\n>> HOÀN TẤT! Toàn bộ sản phẩm trực quan hóa nằm gọn trong: {out_dir}")


if __name__ == "__main__":
    main()
