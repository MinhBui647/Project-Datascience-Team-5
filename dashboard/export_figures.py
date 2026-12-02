"""Xuất bộ 11 biểu đồ tĩnh cho báo cáo / slide (chuyển từ TV6, thuần Python + Plotly).

Chạy từ thư mục gốc repo:
    python dashboard/export_figures.py

Kết quả lưu vào `dashboard/figures/*.html` (luôn có) và `*.png` (nếu đã cài `kaleido` và có Chrome).
"""
from __future__ import annotations

from pathlib import Path

import networkx as nx
import numpy as np
import pandas as pd

try:
    import plotly.express as px
    import plotly.graph_objects as go
except ImportError as exc:  # pragma: no cover
    raise SystemExit(
        "Thiếu thư viện `plotly`. Cài bằng: pip install \"plotly>=5.20\""
    ) from exc

ROOT = Path(__file__).resolve().parents[1]
CLEAN_DIR = ROOT / "clean"
MODEL_OUT_DIR = CLEAN_DIR / "modeling_outputs"
LINK_DIR = ROOT / "link_analysis" / "results"
OUT = Path(__file__).resolve().parent / "figures"

SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"]
RESULT_COLORS = {"H": SERIES[0], "W": SERIES[0], "D": SERIES[2], "A": SERIES[1], "L": SERIES[1]}
TEMPLATE = "plotly_white"
TEAMS = ["Arsenal", "Liverpool", "Manchester City", "Manchester United"]


def _style(fig: go.Figure, title: str | None = None, height: int = 440) -> go.Figure:
    fig.update_layout(
        template=TEMPLATE,
        height=height,
        hovermode="x unified",
        title=dict(text=title, y=0.98, yanchor="top", x=0, xanchor="left") if title else None,
        margin=dict(l=20, r=20, t=88 if title else 30, b=20),
        legend=dict(orientation="h", yanchor="bottom", y=1.02, x=0),
    )
    return fig


def _load_matches() -> pd.DataFrame:
    df = pd.read_csv(CLEAN_DIR / "matches.csv", low_memory=False)
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    return df.sort_values(["date", "match_id"]).reset_index(drop=True)


def _load_features() -> pd.DataFrame:
    path = CLEAN_DIR / "master_features.csv"
    if not path.exists():
        path = CLEAN_DIR / "features.csv"
    df = pd.read_csv(path, low_memory=False)
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    return df.sort_values(["date", "match_id"]).reset_index(drop=True)


def _load_predictions_test() -> pd.DataFrame:
    df = pd.read_csv(MODEL_OUT_DIR / "predictions_test.csv")
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    df["correct"] = df["pred_result"] == df["true_result"]
    df["pred_score"] = df["pred_home_goals"].astype(str) + "-" + df["pred_away_goals"].astype(str)
    df["exact_score"] = df["pred_score"] == df["true_score"]
    return df.sort_values(["date", "match_id"]).reset_index(drop=True)


def _team_matches(matches: pd.DataFrame, team: str) -> pd.DataFrame:
    played = matches[matches["status"].eq("played")] if "status" in matches else matches
    home = played[played["home_team"] == team].assign(
        venue="Sân nhà",
        opponent=lambda d: d["away_team"],
        gf=lambda d: d["home_goals"],
        ga=lambda d: d["away_goals"],
    )
    away = played[played["away_team"] == team].assign(
        venue="Sân khách",
        opponent=lambda d: d["home_team"],
        gf=lambda d: d["away_goals"],
        ga=lambda d: d["home_goals"],
    )
    t = pd.concat([home, away])[["match_id", "date", "season", "venue", "opponent", "gf", "ga"]]
    t = t.sort_values("date").reset_index(drop=True)
    t["outcome"] = np.select([t["gf"] > t["ga"], t["gf"] < t["ga"]], ["W", "L"], default="D")
    t["points"] = t["outcome"].map({"W": 3, "D": 1, "L": 0})
    t["points_roll5"] = t["points"].rolling(5, min_periods=1).mean()
    return t


def _fig_form_over_time(tm_by_team: dict[str, pd.DataFrame]) -> go.Figure:
    fig = go.Figure()
    for i, (team, t) in enumerate(tm_by_team.items()):
        fig.add_trace(
            go.Scatter(
                x=t["date"],
                y=t["points_roll5"],
                name=team,
                mode="lines",
                line=dict(width=2, color=SERIES[i % len(SERIES)]),
            )
        )
    fig.update_yaxes(title="Điểm TB 5 trận gần nhất", range=[0, 3.05])
    return _style(fig, "Phong độ (điểm trung bình 5 trận gần nhất)")


def _fig_elo_over_time(features: pd.DataFrame, teams: list[str]) -> go.Figure:
    fig = go.Figure()
    for i, team in enumerate(teams):
        h = features.loc[features["home_team"] == team, ["date", "home_elo"]].rename(
            columns={"home_elo": "elo"}
        )
        a = features.loc[features["away_team"] == team, ["date", "away_elo"]].rename(
            columns={"away_elo": "elo"}
        )
        e = pd.concat([h, a]).sort_values("date")
        fig.add_trace(
            go.Scatter(
                x=e["date"],
                y=e["elo"],
                name=team,
                mode="lines",
                line=dict(width=2, color=SERIES[i % len(SERIES)]),
            )
        )
    fig.update_yaxes(title="Elo")
    return _style(fig, "Sức mạnh Elo theo thời gian")


def _fig_league_hda_by_season(matches: pd.DataFrame) -> go.Figure:
    played = matches[matches["status"].eq("played")] if "status" in matches else matches
    rate = (
        played.groupby("season")["result"]
        .value_counts(normalize=True)
        .unstack()
        .reindex(columns=["H", "D", "A"])
    )
    fig = go.Figure()
    for k, name in (("H", "Chủ nhà thắng"), ("D", "Hòa"), ("A", "Khách thắng")):
        fig.add_trace(
            go.Bar(
                x=rate.index,
                y=rate[k],
                name=name,
                marker_color=RESULT_COLORS[k],
                marker_line=dict(color="white", width=1.5),
            )
        )
    fig.update_layout(barmode="stack")
    fig.update_yaxes(tickformat=".0%", title="Tỷ lệ")
    return _style(fig, "Tỷ lệ Thắng/Hòa/Thua của chủ nhà theo mùa (toàn giải)")


def _fig_team_home_away_rates(t: pd.DataFrame, team: str) -> go.Figure:
    r = t.groupby(["season", "venue"])["outcome"].apply(lambda s: (s == "W").mean()).unstack()
    fig = go.Figure()
    for i, v in enumerate(["Sân nhà", "Sân khách"]):
        if v in r:
            fig.add_trace(
                go.Bar(
                    x=r.index,
                    y=r[v],
                    name=v,
                    marker_color=SERIES[i],
                    marker_line=dict(color="white", width=1.5),
                )
            )
    fig.update_layout(barmode="group")
    fig.update_yaxes(tickformat=".0%", title="Tỷ lệ thắng")
    return _style(fig, f"Tỷ lệ thắng sân nhà / sân khách theo mùa — {team}")


def _h2h_matches(matches: pd.DataFrame, a: str, b: str) -> pd.DataFrame:
    m = matches[
        ((matches["home_team"] == a) & (matches["away_team"] == b))
        | ((matches["home_team"] == b) & (matches["away_team"] == a))
    ]
    m = m[m["status"].eq("played")] if "status" in m else m
    m = m[["date", "season", "home_team", "away_team", "home_goals", "away_goals", "result"]].copy()
    m["gd_a"] = np.where(
        m["home_team"] == a,
        m["home_goals"] - m["away_goals"],
        m["away_goals"] - m["home_goals"],
    )
    m["winner"] = np.select([m["gd_a"] > 0, m["gd_a"] < 0], [a, b], "Hòa")
    return m.sort_values("date")


def _fig_h2h_summary_bar(m: pd.DataFrame, a: str, b: str) -> go.Figure:
    counts = m["winner"].value_counts().reindex([a, "Hòa", b]).fillna(0)
    colors = [RESULT_COLORS["W"], RESULT_COLORS["D"], RESULT_COLORS["L"]]
    fig = go.Figure(
        go.Bar(
            x=counts.values,
            y=[f"{a} thắng", "Hòa", f"{b} thắng"],
            orientation="h",
            marker_color=colors,
            text=counts.astype(int).values,
            textposition="outside",
        )
    )
    fig.update_layout(hovermode="closest")
    return _style(fig, f"Tổng hợp {len(m)} lần gặp nhau ({a} vs {b})", height=280)


def _fig_h2h_timeline(m: pd.DataFrame, a: str) -> go.Figure:
    colors = [
        RESULT_COLORS["W"] if g > 0 else RESULT_COLORS["L"] if g < 0 else RESULT_COLORS["D"]
        for g in m["gd_a"]
    ]
    fig = go.Figure(go.Bar(x=m["date"], y=m["gd_a"], marker_color=colors))
    fig.update_yaxes(title=f"Hiệu số (góc nhìn {a})", zeroline=True)
    fig.update_layout(hovermode="closest")
    return _style(fig, f"Diễn biến các lần đối đầu (góc nhìn {a})")


def _fig_network(nodes: pd.DataFrame, edges: pd.DataFrame, min_meetings: int = 20) -> go.Figure:
    n = nodes.sort_values(["community", "pagerank_alltime"], ascending=[True, False]).set_index("team")
    G = nx.Graph()
    G.add_nodes_from(n.index)
    pos = nx.circular_layout(G)
    e = edges[edges["meetings"] >= min_meetings]

    fig = go.Figure()
    if len(e):
        bins = pd.qcut(e["meetings"], q=min(3, e["meetings"].nunique()), labels=False, duplicates="drop")
        for b, grp in e.groupby(bins):
            xs, ys = [], []
            for u, v in zip(grp["team_a"], grp["team_b"]):
                xs += [pos[u][0], pos[v][0], None]
                ys += [pos[u][1], pos[v][1], None]
            fig.add_trace(
                go.Scatter(
                    x=xs,
                    y=ys,
                    mode="lines",
                    hoverinfo="skip",
                    showlegend=False,
                    line=dict(width=0.5 + 1.2 * b, color=f"rgba(110,110,110,{0.15 + 0.2 * b:.2f})"),
                )
            )

    for ci, (comm, grp) in enumerate(n.groupby("community")):
        teams = list(grp.index)
        size = 10 + 26 * (grp["pagerank_alltime"] / n["pagerank_alltime"].max())
        angle = [np.degrees(np.arctan2(pos[t][1], pos[t][0])) for t in teams]
        fig.add_trace(
            go.Scatter(
                x=[pos[t][0] for t in teams],
                y=[pos[t][1] for t in teams],
                mode="markers+text",
                name=f"Cộng đồng {comm} ({len(teams)} đội)",
                text=teams,
                textfont=dict(size=10),
                textposition=["middle right" if -90 <= a <= 90 else "middle left" for a in angle],
                marker=dict(
                    size=size,
                    color=SERIES[ci % len(SERIES)],
                    line=dict(color="white", width=2),
                ),
            )
        )
    fig.update_xaxes(visible=False, range=[-1.45, 1.45])
    fig.update_yaxes(visible=False, range=[-1.15, 1.15], scaleanchor="x")
    fig.update_layout(hovermode="closest")
    return _style(
        fig,
        f"Mạng lưới đối đầu ({len(e)} cạnh: ≥ {min_meetings} lần gặp · kích thước nút = PageRank)",
        height=720,
    )


def _fig_pagerank_vs_points(by_season: pd.DataFrame, season: str) -> go.Figure:
    d = by_season[by_season["season"] == season]
    fig = px.scatter(
        d,
        x="rank_points",
        y="rank_pagerank",
        text="team",
        template=TEMPLATE,
        labels={"rank_points": "Hạng theo điểm", "rank_pagerank": "Hạng theo PageRank"},
    )
    fig.update_traces(
        marker=dict(size=10, color=SERIES[0], line=dict(color="white", width=2)),
        textposition="top center",
        textfont=dict(size=9),
    )
    lim = [0.5, len(d) + 0.5]
    fig.add_trace(
        go.Scatter(
            x=lim,
            y=lim,
            mode="lines",
            line=dict(dash="dash", color="gray", width=1),
            showlegend=False,
            hoverinfo="skip",
        )
    )
    fig.update_xaxes(autorange="reversed")
    fig.update_yaxes(autorange="reversed")
    fig.update_layout(hovermode="closest")
    return _style(fig, f"PageRank so với bảng xếp hạng — mùa {season}", height=520)


def _fig_accuracy_by_season(pred: pd.DataFrame) -> go.Figure:
    g = pred.groupby("season").agg(dung_kq=("correct", "mean"), dung_ty_so=("exact_score", "mean"))
    fig = go.Figure()
    for i, (col, name) in enumerate((("dung_kq", "Đúng kết quả H/D/A"), ("dung_ty_so", "Đúng chính xác tỷ số"))):
        fig.add_trace(
            go.Bar(
                x=g.index,
                y=g[col],
                name=name,
                marker_color=SERIES[i],
                marker_line=dict(color="white", width=1.5),
                text=[f"{v:.1%}" for v in g[col]],
                textposition="outside",
            )
        )
    fig.update_layout(barmode="group")
    fig.update_yaxes(tickformat=".0%", range=[0, 1])
    return _style(fig, "Tỷ lệ dự đoán đúng theo mùa (tập Test)")


def _fig_rolling_accuracy(pred: pd.DataFrame, window: int = 38) -> go.Figure:
    d = pred.sort_values("date")
    min_p = min(10, max(2, len(d) // 3))
    fig = go.Figure(
        go.Scatter(
            x=d["date"],
            y=d["correct"].rolling(window, min_periods=min_p).mean(),
            mode="lines",
            line=dict(width=2, color=SERIES[0]),
            name="Đúng H/D/A",
        )
    )
    fig.add_hline(y=1 / 3, line_dash="dot", line_color="gray", annotation_text="Đoán ngẫu nhiên (33%)")
    fig.update_yaxes(tickformat=".0%", range=[0, 1])
    return _style(fig, f"Độ chính xác trượt {window} trận gần nhất")


def _fig_predicted_vs_actual_goals(pred: pd.DataFrame) -> go.Figure:
    real_h = pred["true_score"].str.split("-").str[0].astype(int)
    real_a = pred["true_score"].str.split("-").str[1].astype(int)
    fig = go.Figure()
    fig.add_trace(
        go.Bar(
            x=["Đội nhà", "Đội khách"],
            y=[real_h.mean(), real_a.mean()],
            name="Thực tế (TB)",
            marker_color=SERIES[0],
            marker_line=dict(color="white", width=1.5),
        )
    )
    fig.add_trace(
        go.Bar(
            x=["Đội nhà", "Đội khách"],
            y=[pred["exp_home_goals"].mean(), pred["exp_away_goals"].mean()],
            name="Dự đoán (TB bàn kỳ vọng)",
            marker_color=SERIES[1],
            marker_line=dict(color="white", width=1.5),
        )
    )
    fig.update_layout(barmode="group")
    fig.update_yaxes(title="Bàn thắng trung bình / trận")
    return _style(fig, "Số bàn trung bình: dự đoán vs thực tế", height=360)


def save(fig: go.Figure, name: str) -> None:
    fig.write_html(OUT / f"{name}.html", include_plotlyjs="cdn")
    try:
        fig.write_image(OUT / f"{name}.png", width=1200, height=fig.layout.height or 500, scale=2)
        print("PNG + HTML:", name)
    except Exception as exc:
        print(f"HTML: {name} (bỏ qua PNG: {type(exc).__name__})")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    matches = _load_matches()
    features = _load_features()
    pred = _load_predictions_test()
    nodes = pd.read_csv(LINK_DIR / "node_metrics_alltime.csv")
    edges = pd.read_csv(LINK_DIR / "edges_alltime.csv")
    by_season = pd.read_csv(LINK_DIR / "node_metrics_by_season.csv")

    recent = sorted(matches["season"].unique())[-6:]
    tm = {t: _team_matches(matches, t) for t in TEAMS if t in set(matches["home_team"])}
    tm_recent = {t: d[d["season"].isin(recent)] for t, d in tm.items()}

    save(_fig_form_over_time(tm_recent), "01_phong_do_5_tran")
    save(_fig_elo_over_time(features[features["season"].isin(recent)], list(tm_recent)), "02_elo_theo_thoi_gian")
    save(_fig_league_hda_by_season(matches), "03_ty_le_HDA_theo_mua")

    first = next(iter(tm))
    save(_fig_team_home_away_rates(tm[first], first), f"04_san_nha_san_khach_{first}")

    a, b = list(tm)[:2]
    h2h = _h2h_matches(matches, a, b)
    save(_fig_h2h_summary_bar(h2h, a, b), "05_doi_dau_tong_hop")
    save(_fig_h2h_timeline(h2h, a), "06_doi_dau_dien_bien")
    save(_fig_network(nodes, edges, 20), "07_mang_luoi")
    save(_fig_pagerank_vs_points(by_season, sorted(by_season["season"].unique())[-2]), "08_pagerank_vs_bxh")
    save(_fig_accuracy_by_season(pred), "09_du_doan_dung_theo_mua")
    save(_fig_rolling_accuracy(pred), "10_do_chinh_xac_truot")
    save(_fig_predicted_vs_actual_goals(pred), "11_ban_thang_du_doan_vs_thuc_te")
    print("Đã xuất 11 biểu đồ vào:", OUT)


if __name__ == "__main__":
    main()
