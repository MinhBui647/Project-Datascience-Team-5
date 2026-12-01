"""Các hàm vẽ biểu đồ Plotly dùng chung cho mọi trang của Dashboard (TV6)."""
from __future__ import annotations

import networkx as nx
import numpy as np
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go

SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"]
RESULT_COLORS = {"H": SERIES[0], "W": SERIES[0], "D": SERIES[2], "A": SERIES[1], "L": SERIES[1]}
TEMPLATE = "plotly_white"


def _style(fig: go.Figure, title: str | None = None, height: int = 420) -> go.Figure:
    fig.update_layout(template=TEMPLATE, height=height, hovermode="x unified",
                      title=dict(text=title, y=0.98, yanchor="top", x=0, xanchor="left") if title else None,
                      margin=dict(l=10, r=10, t=90 if title else 30, b=10),
                      legend=dict(orientation="h", yanchor="bottom", y=1.0, x=0))
    return fig


# ------------------------------------------------------------------ 1. Phong độ theo thời gian
def form_over_time(tm_by_team: dict[str, pd.DataFrame]) -> go.Figure:
    """Điểm trung bình 5 trận gần nhất (0-3) theo thời gian cho nhiều đội."""
    fig = go.Figure()
    for i, (team, t) in enumerate(tm_by_team.items()):
        fig.add_trace(go.Scatter(
            x=t["date"], y=t["points_roll5"], name=team, mode="lines",
            line=dict(width=2, color=SERIES[i % len(SERIES)]),
            hovertemplate="%{y:.2f} điểm/trận<extra>" + team + "</extra>"))
    fig.update_xaxes(hoverformat="%d/%m/%Y")
    fig.update_yaxes(title="Điểm TB 5 trận gần nhất", range=[0, 3.05])
    return _style(fig, "Phong độ (điểm trung bình 5 trận gần nhất)")


def elo_over_time(features: pd.DataFrame, teams: list[str]) -> go.Figure:
    """Elo trước trận của từng đội theo thời gian (lấy từ features.csv)."""
    fig = go.Figure()
    for i, team in enumerate(teams):
        h = features.loc[features["home_team"] == team, ["date", "home_elo"]].rename(columns={"home_elo": "elo"})
        a = features.loc[features["away_team"] == team, ["date", "away_elo"]].rename(columns={"away_elo": "elo"})
        e = pd.concat([h, a]).sort_values("date")
        fig.add_trace(go.Scatter(x=e["date"], y=e["elo"], name=team, mode="lines",
                                 line=dict(width=2, color=SERIES[i % len(SERIES)]),
                                 hovertemplate="Elo %{y:.0f}<extra>" + team + "</extra>"))
    fig.update_yaxes(title="Elo")
    return _style(fig, "Sức mạnh Elo theo thời gian")


def cumulative_points(t: pd.DataFrame, seasons: list[str]) -> go.Figure:
    """Đường tích lũy điểm qua từng vòng của 1 đội, so sánh nhiều mùa."""
    fig = go.Figure()
    for i, s in enumerate(seasons):
        d = t[t["season"] == s]
        fig.add_trace(go.Scatter(x=d["match_no_in_season"], y=d["cum_points"], name=s, mode="lines+markers",
                                 line=dict(width=2, color=SERIES[i % len(SERIES)]), marker=dict(size=6)))
    fig.update_xaxes(title="Trận thứ")
    fig.update_yaxes(title="Điểm tích lũy")
    return _style(fig, "Điểm tích lũy theo vòng đấu")


# ------------------------------------------------------------------ 2. Sân nhà / sân khách
def league_hda_by_season(matches: pd.DataFrame) -> go.Figure:
    played = matches[matches["status"].eq("played")] if "status" in matches else matches
    rate = (played.groupby("season")["result"].value_counts(normalize=True).unstack().reindex(columns=["H", "D", "A"]))
    fig = go.Figure()
    for k, name in (("H", "Chủ nhà thắng"), ("D", "Hòa"), ("A", "Khách thắng")):
        fig.add_trace(go.Bar(x=rate.index, y=rate[k], name=name, marker_color=RESULT_COLORS[k],
                             marker_line=dict(color="white", width=2),
                             hovertemplate="%{y:.1%}<extra>" + name + "</extra>"))
    fig.update_layout(barmode="stack")
    fig.update_yaxes(tickformat=".0%", title="Tỷ lệ")
    return _style(fig, "Tỷ lệ Thắng/Hòa/Thua của chủ nhà theo mùa (toàn giải)")


def team_home_away_rates(t: pd.DataFrame) -> go.Figure:
    """Tỷ lệ thắng sân nhà vs sân khách theo mùa của 1 đội."""
    r = t.groupby(["season", "venue"])["outcome"].apply(lambda s: (s == "W").mean()).unstack()
    fig = go.Figure()
    for i, v in enumerate(["Sân nhà", "Sân khách"]):
        if v in r:
            fig.add_trace(go.Bar(x=r.index, y=r[v], name=v, marker_color=SERIES[i],
                                 marker_line=dict(color="white", width=2),
                                 hovertemplate="%{y:.1%}<extra>" + v + "</extra>"))
    fig.update_layout(barmode="group")
    fig.update_yaxes(tickformat=".0%", title="Tỷ lệ thắng")
    return _style(fig, "Tỷ lệ thắng sân nhà / sân khách theo mùa")


def home_away_summary(t: pd.DataFrame) -> pd.DataFrame:
    g = t.groupby("venue").agg(so_tran=("outcome", "size"),
                               thang=("outcome", lambda s: (s == "W").mean()),
                               hoa=("outcome", lambda s: (s == "D").mean()),
                               thua=("outcome", lambda s: (s == "L").mean()),
                               ban_thang_tb=("gf", "mean"), ban_thua_tb=("ga", "mean"))
    return g.round(3)


# ------------------------------------------------------------------ 3. Lịch sử đối đầu
def h2h_matches(matches: pd.DataFrame, a: str, b: str) -> pd.DataFrame:
    m = matches[((matches["home_team"] == a) & (matches["away_team"] == b))
                | ((matches["home_team"] == b) & (matches["away_team"] == a))]
    m = m[m["status"].eq("played")] if "status" in m else m
    m = m[["date", "season", "home_team", "away_team", "home_goals", "away_goals", "result"]].copy()
    m["gd_a"] = np.where(m["home_team"] == a, m["home_goals"] - m["away_goals"], m["away_goals"] - m["home_goals"])
    m["winner"] = np.select([m["gd_a"] > 0, m["gd_a"] < 0], [a, b], "Hòa")
    return m.sort_values("date")


def h2h_summary_bar(m: pd.DataFrame, a: str, b: str) -> go.Figure:
    counts = m["winner"].value_counts().reindex([a, "Hòa", b]).fillna(0)
    colors = [RESULT_COLORS["W"], RESULT_COLORS["D"], RESULT_COLORS["L"]]
    fig = go.Figure(go.Bar(x=counts.values, y=[f"{a} thắng", "Hòa", f"{b} thắng"], orientation="h",
                           marker_color=colors, text=counts.astype(int).values, textposition="outside",
                           hovertemplate="%{x} trận<extra></extra>"))
    fig.update_layout(hovermode="closest")
    return _style(fig, f"Tổng hợp {len(m)} lần gặp nhau", height=260)


def h2h_timeline(m: pd.DataFrame, a: str) -> go.Figure:
    colors = [RESULT_COLORS["W"] if g > 0 else RESULT_COLORS["L"] if g < 0 else RESULT_COLORS["D"] for g in m["gd_a"]]
    label = m["home_team"] + " " + m["home_goals"].astype(int).astype(str) + "-" \
        + m["away_goals"].astype(int).astype(str) + " " + m["away_team"]
    fig = go.Figure(go.Bar(x=m["date"], y=m["gd_a"], marker_color=colors, customdata=label,
                           hovertemplate="%{x|%d/%m/%Y}: %{customdata}<extra></extra>"))
    fig.update_yaxes(title=f"Hiệu số (góc nhìn {a})", zeroline=True)
    fig.update_layout(hovermode="closest")
    return _style(fig, "Diễn biến các lần đối đầu")


# ------------------------------------------------------------------ 4. Mạng lưới (Link Analysis)
def network_figure(nodes: pd.DataFrame, edges: pd.DataFrame, min_meetings: int = 10,
                   highlight: list[str] | None = None) -> go.Figure:
    """Đồ thị đối đầu dạng vòng tròn: nút xếp theo cộng đồng rồi PageRank (vị trí cố định, dễ đọc tên đội).

    Đồ thị đối đầu EPL rất dày (mật độ ~0,77) nên bố cục lực (spring) sẽ dồn thành một cục; bố cục vòng tròn
    giữ nguyên vị trí khi đổi bộ lọc.
    """
    n = nodes.sort_values(["community", "pagerank_alltime"], ascending=[True, False]).set_index("team")
    G = nx.Graph()
    G.add_nodes_from(n.index)
    pos = nx.circular_layout(G)
    e = edges[edges["meetings"] >= min_meetings]
    highlight = set(highlight or [])
    if highlight:
        e = e[e["team_a"].isin(highlight) | e["team_b"].isin(highlight)]

    fig = go.Figure()
    # Gom cạnh theo 3 mức độ dày để vẽ nhanh (mỗi mức 1 trace)
    if len(e):
        bins = pd.qcut(e["meetings"], q=min(3, e["meetings"].nunique()), labels=False, duplicates="drop")
        for b, grp in e.groupby(bins):
            xs, ys = [], []
            for u, v in zip(grp["team_a"], grp["team_b"]):
                xs += [pos[u][0], pos[v][0], None]
                ys += [pos[u][1], pos[v][1], None]
            fig.add_trace(go.Scatter(x=xs, y=ys, mode="lines", hoverinfo="skip", showlegend=False,
                                     line=dict(width=0.5 + 1.2 * b, color=f"rgba(110,110,110,{0.15 + 0.2 * b:.2f})")))

    for ci, (comm, grp) in enumerate(n.groupby("community")):
        teams = list(grp.index)
        size = 10 + 26 * (grp["pagerank_alltime"] / n["pagerank_alltime"].max())
        angle = [np.degrees(np.arctan2(pos[t][1], pos[t][0])) for t in teams]
        fig.add_trace(go.Scatter(
            x=[pos[t][0] for t in teams], y=[pos[t][1] for t in teams], mode="markers+text",
            name=f"Cộng đồng {comm} ({len(teams)} đội)", text=teams, textfont=dict(size=10),
            textposition=["middle right" if -90 <= a <= 90 else "middle left" for a in angle],
            marker=dict(size=size, color=SERIES[ci % len(SERIES)], line=dict(color="white", width=2)),
            customdata=np.stack([grp["pagerank_alltime"], grp["degree_opponents"], grp["seasons_in_league"]], axis=1),
            hovertemplate="<b>%{text}</b><br>PageRank: %{customdata[0]:.3f}<br>Số đối thủ: %{customdata[1]}"
                          "<br>Số mùa ở EPL: %{customdata[2]}<extra></extra>"))
    fig.update_xaxes(visible=False, range=[-1.45, 1.45])
    fig.update_yaxes(visible=False, range=[-1.15, 1.15], scaleanchor="x")
    fig.update_layout(hovermode="closest")
    return _style(fig, f"Mạng lưới đối đầu ({len(e)} cạnh: ≥ {min_meetings} lần gặp · kích thước nút = PageRank)",
                  height=720)


def pagerank_vs_points(by_season: pd.DataFrame, season: str) -> go.Figure:
    d = by_season[by_season["season"] == season]
    fig = px.scatter(d, x="rank_points", y="rank_pagerank", text="team", template=TEMPLATE,
                     labels={"rank_points": "Hạng theo điểm", "rank_pagerank": "Hạng theo PageRank"})
    fig.update_traces(marker=dict(size=10, color=SERIES[0], line=dict(color="white", width=2)),
                      textposition="top center", textfont=dict(size=9))
    lim = [0.5, len(d) + 0.5]
    fig.add_trace(go.Scatter(x=lim, y=lim, mode="lines", line=dict(dash="dash", color="gray", width=1),
                             showlegend=False, hoverinfo="skip"))
    fig.update_xaxes(autorange="reversed")
    fig.update_yaxes(autorange="reversed")
    fig.update_layout(hovermode="closest")
    return _style(fig, f"PageRank so với bảng xếp hạng — mùa {season}", height=520)


# ------------------------------------------------------------------ 5. Dự đoán
def hda_prob_bar(p_home: float, p_draw: float, p_away: float, home: str, away: str) -> go.Figure:
    labels = [f"{home} thắng", "Hòa", f"{away} thắng"]
    vals = [p_home, p_draw, p_away]
    fig = go.Figure(go.Bar(x=vals, y=labels, orientation="h", text=[f"{v:.1%}" for v in vals],
                           textposition="outside", marker_color=[RESULT_COLORS[k] for k in "HDA"],
                           hovertemplate="%{x:.1%}<extra></extra>"))
    fig.update_xaxes(tickformat=".0%", range=[0, max(vals) * 1.25])
    fig.update_yaxes(autorange="reversed")
    fig.update_layout(hovermode="closest")
    return _style(fig, "Xác suất kết quả", height=260)


def score_heatmap(M: np.ndarray, home: str, away: str, max_goals: int = 5) -> go.Figure:
    sub = M[: max_goals + 1, : max_goals + 1]
    fig = go.Figure(go.Heatmap(z=sub, x=list(range(max_goals + 1)), y=list(range(max_goals + 1)),
                               colorscale="Blues", text=np.round(sub * 100, 1), texttemplate="%{text}%",
                               hovertemplate=f"{home} %{{y}} - %{{x}} {away}: %{{z:.1%}}<extra></extra>",
                               showscale=False))
    fig.update_xaxes(title=f"Bàn thắng {away}", side="top", dtick=1)
    fig.update_yaxes(title=f"Bàn thắng {home}", autorange="reversed", dtick=1)
    fig.update_layout(hovermode="closest")
    return _style(fig, "Ma trận xác suất tỷ số", height=430)


# ------------------------------------------------------------------ 6. Dự đoán vs Thực tế
def accuracy_by_season(pred: pd.DataFrame) -> go.Figure:
    g = pred.groupby("season").agg(dung_kq=("correct", "mean"), dung_ty_so=("exact_score", "mean"), n=("correct", "size"))
    fig = go.Figure()
    for i, (col, name) in enumerate((("dung_kq", "Đúng kết quả H/D/A"), ("dung_ty_so", "Đúng chính xác tỷ số"))):
        fig.add_trace(go.Bar(x=g.index, y=g[col], name=name, marker_color=SERIES[i],
                             marker_line=dict(color="white", width=2),
                             text=[f"{v:.1%}" for v in g[col]], textposition="outside",
                             hovertemplate="%{y:.1%}<extra>" + name + "</extra>"))
    fig.update_layout(barmode="group")
    fig.update_yaxes(tickformat=".0%", range=[0, 1])
    return _style(fig, "Tỷ lệ dự đoán đúng theo mùa (tập Test)")


def rolling_accuracy(pred: pd.DataFrame, window: int = 38) -> go.Figure:
    d = pred.sort_values("date")
    fig = go.Figure(go.Scatter(x=d["date"], y=d["correct"].rolling(window, min_periods=10).mean(), mode="lines",
                               line=dict(width=2, color=SERIES[0]), name="Đúng H/D/A",
                               hovertemplate="%{y:.1%}<extra></extra>"))
    fig.add_hline(y=1 / 3, line_dash="dot", line_color="gray", annotation_text="Đoán ngẫu nhiên (33%)")
    fig.update_yaxes(tickformat=".0%", range=[0, 1])
    return _style(fig, f"Độ chính xác trượt {window} trận gần nhất")


def predicted_vs_actual_goals(pred: pd.DataFrame) -> go.Figure:
    d = pd.DataFrame({
        "Đội nhà - dự đoán (kỳ vọng)": pred["exp_home_goals"],
        "Đội khách - dự đoán (kỳ vọng)": pred["exp_away_goals"],
    })
    real_h = pred["true_score"].str.split("-").str[0].astype(int)
    real_a = pred["true_score"].str.split("-").str[1].astype(int)
    fig = go.Figure()
    fig.add_trace(go.Bar(x=["Đội nhà", "Đội khách"], y=[real_h.mean(), real_a.mean()], name="Thực tế (TB)",
                         marker_color=SERIES[0], marker_line=dict(color="white", width=2)))
    fig.add_trace(go.Bar(x=["Đội nhà", "Đội khách"], y=[d.iloc[:, 0].mean(), d.iloc[:, 1].mean()],
                         name="Dự đoán (TB bàn kỳ vọng)", marker_color=SERIES[1], marker_line=dict(color="white", width=2)))
    fig.update_layout(barmode="group")
    fig.update_yaxes(title="Bàn thắng trung bình / trận")
    return _style(fig, "Số bàn trung bình: dự đoán vs thực tế", height=360)
