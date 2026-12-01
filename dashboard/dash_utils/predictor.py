"""Dự đoán cho 1 cặp đấu bất kỳ bằng final_models.joblib của TV7 (không sửa code của TV7, chỉ import).

Cách dựng dòng đặc trưng cho cặp (home, away):
  1. Nếu features.csv có trận SẮP ĐÁ (status = upcoming) đúng cặp này -> dùng luôn dòng đó (chính xác nhất).
  2. Nếu không -> ghép "trạng thái gần nhất" của từng đội:
       - cột home_* lấy từ trận gần nhất của đội nhà (đội đó đá sân nhà hay sân khách đều được),
       - cột home_home_* lấy từ trận SÂN NHÀ gần nhất của đội nhà; away_away_* từ trận SÂN KHÁCH gần nhất của đội khách,
       - tính lại elo_diff, position_diff, diff_* và h2h_*.
     Lưu ý: đây là giá trị TRƯỚC trận gần nhất của mỗi đội, nên chưa tính kết quả của chính trận đó (xấp xỉ).
"""
from __future__ import annotations

import joblib
import numpy as np
import pandas as pd
import streamlit as st

from .data_loader import MODEL_OUT_DIR, _require  # noqa: F401  (data_loader thêm ROOT vào sys.path)

from modeling.models import proba_HDA            # noqa: E402
from modeling.poisson_dc import matrix_to_hda, predict_lams, score_matrix  # noqa: E402
from modeling.predict import score_table          # noqa: E402


@st.cache_resource(show_spinner=False)
def load_bundle() -> dict:
    return joblib.load(_require(MODEL_OUT_DIR / "final_models.joblib"))


def _team_cols(columns, side: str):
    """Trả về (cột chung của đội, cột riêng theo sân) cho side = 'home' hoặc 'away'."""
    other = "away" if side == "home" else "home"
    skip = {f"{side}_team", f"{side}_club_id", f"{side}_goals"}
    general, venue = [], []
    for c in columns:
        if not c.startswith(f"{side}_") or c in skip:
            continue
        suffix = c[len(side) + 1:]
        if suffix.startswith(f"{side}_"):          # home_home_* / away_away_*
            venue.append(c)
        elif f"{other}_{suffix}" in columns:       # có cặp tương ứng ở đội kia -> chỉ số của đội
            general.append(suffix)
    return general, venue


def _last_row(features: pd.DataFrame, team: str, side: str | None = None):
    played = features[features["status"].eq("played")] if "status" in features else features
    if side == "home":
        rows = played[played["home_team"] == team]
    elif side == "away":
        rows = played[played["away_team"] == team]
    else:
        rows = played[(played["home_team"] == team) | (played["away_team"] == team)]
    return None if rows.empty else rows.iloc[-1]


def _h2h(matches: pd.DataFrame, home: str, away: str, n: int = 5) -> dict:
    m = matches[((matches["home_team"] == home) & (matches["away_team"] == away))
                | ((matches["home_team"] == away) & (matches["away_team"] == home))]
    m = m[m["status"].eq("played")].tail(n) if "status" in m else m.tail(n)
    if m.empty:
        return {"h2h_matches": 0, "h2h_home_points": np.nan, "h2h_home_goal_diff": np.nan}
    gf = np.where(m["home_team"] == home, m["home_goals"], m["away_goals"])
    ga = np.where(m["home_team"] == home, m["away_goals"], m["home_goals"])
    pts = np.select([gf > ga, gf == ga], [3, 1], 0)
    return {"h2h_matches": len(m), "h2h_home_points": pts.mean(), "h2h_home_goal_diff": (gf - ga).mean()}


def build_pair_row(features: pd.DataFrame, matches: pd.DataFrame, home: str, away: str):
    """Trả về (DataFrame 1 dòng, nguồn: 'fixture' | 'snapshot')."""
    if "status" in features:
        up = features[features["status"].eq("upcoming") & (features["home_team"] == home)
                      & (features["away_team"] == away)]
        if len(up):
            return up.iloc[[0]].reset_index(drop=True), "fixture"

    cols = list(features.columns)
    row = {c: np.nan for c in cols}
    row.update({"home_team": home, "away_team": away})
    last_global = features[features["status"].eq("played")].iloc[-1] if "status" in features else features.iloc[-1]
    for c in ("season", "league_home_adv380"):
        if c in cols:
            row[c] = last_global[c]

    for team, side in ((home, "home"), (away, "away")):
        general, venue = _team_cols(cols, side)
        last_any = _last_row(features, team)
        if last_any is not None:
            src_side = "home" if last_any["home_team"] == team else "away"
            for suffix in general:
                row[f"{side}_{suffix}"] = last_any[f"{src_side}_{suffix}"]
        last_venue = _last_row(features, team, side)
        if last_venue is not None:
            for c in venue:
                row[c] = last_venue[c]

    def diff(a, b):
        return row[a] - row[b] if pd.notna(row.get(a)) and pd.notna(row.get(b)) else np.nan

    if "elo_diff" in cols:
        row["elo_diff"] = diff("home_elo", "away_elo")
    if "elo_home_win_prob" in cols and pd.notna(row.get("elo_diff")):
        row["elo_home_win_prob"] = 1 / (1 + 10 ** (-(row["elo_diff"] + 65) / 400))
    if "position_diff" in cols:
        row["position_diff"] = diff("home_position", "away_position")
    for c in cols:
        if c.startswith("diff_"):
            row[c] = diff(f"home_{c[5:]}", f"away_{c[5:]}")
    row.update({k: v for k, v in _h2h(matches, home, away).items() if k in cols})

    out = pd.DataFrame([row])
    num = [c for c in cols if pd.api.types.is_numeric_dtype(features[c])]
    out[num] = out[num].apply(pd.to_numeric, errors="coerce")
    return out, "snapshot"


def _final_proba(bundle: dict, row: pd.DataFrame, M: np.ndarray) -> np.ndarray:
    spec, model = bundle["final_spec"], bundle["final_model"]
    kind = spec["kind"]
    if kind in ("lr", "hgb"):
        feats = list(getattr(model, "feature_names_in_", spec["feats"]))
        return proba_HDA(model, row[feats])
    if kind == "dc":
        return matrix_to_hda(M)
    if kind == "blend":   # final_model = mô hình của spec["a"], spec["b"] là Dixon-Coles
        feats = list(getattr(model, "feature_names_in_", spec["a"]["feats"]))
        return spec["w"] * proba_HDA(model, row[feats]) + (1 - spec["w"]) * matrix_to_hda(M)
    raise ValueError(f"Mô hình cuối loại '{kind}' không hỗ trợ dự đoán cho cặp đấu tự chọn")


def predict_pair(row_df: pd.DataFrame) -> dict:
    bundle = load_bundle()
    row = row_df.copy()
    lam_h, lam_a = predict_lams(bundle["poisson_models"], row, bundle["poi_feats"])
    row["lam_h"], row["lam_a"] = lam_h, lam_a
    row["lam_diff"] = lam_h - lam_a
    M = score_matrix(lam_h, lam_a, bundle["rho"])
    P = _final_proba(bundle, row, M)
    pred_result, phg, pag, likeliest = score_table(M, P)
    return {
        "model": bundle.get("final_name", "?"),
        "p_home": float(P[0, 0]), "p_draw": float(P[0, 1]), "p_away": float(P[0, 2]),
        "pred_result": str(pred_result[0]), "pred_score": f"{phg[0]}-{pag[0]}", "likeliest_score": likeliest[0],
        "exp_home_goals": float(lam_h[0]), "exp_away_goals": float(lam_a[0]),
        "score_matrix": M[0],
    }
