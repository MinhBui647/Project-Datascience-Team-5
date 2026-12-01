"""Xuất bộ biểu đồ tĩnh cho báo cáo / slide (Sản phẩm bàn giao: "Bộ biểu đồ phân tích").

Chạy từ thư mục gốc:  python dashboard/export_figures.py
Kết quả: dashboard/figures/*.html (luôn có) và *.png (nếu đã `pip install kaleido` và máy có Chrome).
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from dash_utils import charts  # noqa: E402
from dash_utils.data_loader import load_features, load_link, load_matches, load_predictions_test, team_matches  # noqa: E402

OUT = Path(__file__).resolve().parent / "figures"
OUT.mkdir(exist_ok=True)
TEAMS = ["Arsenal", "Liverpool", "Manchester City", "Manchester United"]


def save(fig, name):
    fig.write_html(OUT / f"{name}.html", include_plotlyjs="cdn")
    try:
        fig.write_image(OUT / f"{name}.png", width=1200, height=fig.layout.height or 500, scale=2)
        print("PNG + HTML:", name)
    except Exception as exc:  # thiếu kaleido / Chrome -> chỉ có HTML
        print(f"HTML: {name} (bỏ qua PNG: {type(exc).__name__})")


def main():
    matches, features, pred = load_matches(), load_features(), load_predictions_test()
    recent = sorted(matches["season"].unique())[-6:]
    tm = {t: team_matches(matches, t) for t in TEAMS if t in set(matches["home_team"])}
    tm = {t: d[d["season"].isin(recent)] for t, d in tm.items()}
    save(charts.form_over_time(tm), "01_phong_do_5_tran")
    save(charts.elo_over_time(features, list(tm)), "02_elo_theo_thoi_gian")
    save(charts.league_hda_by_season(matches), "03_ty_le_HDA_theo_mua")
    first = next(iter(tm))
    save(charts.team_home_away_rates(team_matches(matches, first)), f"04_san_nha_san_khach_{first}")
    a, b = list(tm)[:2]
    h2h = charts.h2h_matches(matches, a, b)
    save(charts.h2h_summary_bar(h2h, a, b), "05_doi_dau_tong_hop")
    save(charts.h2h_timeline(h2h, a), "06_doi_dau_dien_bien")
    save(charts.network_figure(load_link("node_metrics_alltime"), load_link("edges_alltime"), 20), "07_mang_luoi")
    by_season = load_link("node_metrics_by_season")
    save(charts.pagerank_vs_points(by_season, sorted(by_season["season"].unique())[-2]), "08_pagerank_vs_bxh")
    save(charts.accuracy_by_season(pred), "09_du_doan_dung_theo_mua")
    save(charts.rolling_accuracy(pred), "10_do_chinh_xac_truot")
    save(charts.predicted_vs_actual_goals(pred), "11_ban_thang_du_doan_vs_thuc_te")
    print("Đã lưu vào", OUT)


if __name__ == "__main__":
    main()
