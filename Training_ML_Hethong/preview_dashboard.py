"""Bản xem trước dashboard, dựng CHỈ từ các file trong outputs/ (đúng những gì web của TV6 đọc).

Mục đích: chứng minh dữ liệu đầu ra đủ để dựng mọi màn hình, và cho nhóm / giám khảo xem ngay sản phẩm khi web
thật chưa xong. Không phải web chính thức. Một file HTML tự chứa (không cần mạng, không cần server):
    python Training_ML_Hethong/preview_dashboard.py   ->  Training_ML_Hethong/outputs/preview_dashboard.html
predict.py gọi script này sau mỗi lần dự đoán.
"""
from __future__ import annotations

import base64
import html
import json
import sys

import pandas as pd

import readiness_gate as rg

CSS = """
:root{--bg:#f7f7f9;--card:#fff;--ink:#1d1d24;--mute:#6b6b78;--line:#e4e4ea;--h:#2f6fde;--d:#9a9aa8;--a:#d9532c;--ok:#1f9d55}
@media (prefers-color-scheme:dark){:root{--bg:#121216;--card:#1b1b21;--ink:#ececf1;--mute:#9d9daa;--line:#2c2c35}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.45 system-ui,Segoe UI,Roboto,sans-serif}
header{padding:20px 16px 8px;max-width:1100px;margin:auto}h1{margin:0;font-size:22px}header p{margin:4px 0;color:var(--mute)}
nav{position:sticky;top:0;background:var(--bg);border-bottom:1px solid var(--line);z-index:2}
nav div{max-width:1100px;margin:auto;padding:8px 16px;display:flex;gap:14px;overflow-x:auto;white-space:nowrap}
nav a{color:var(--h);text-decoration:none;font-weight:600}
section{max-width:1100px;margin:18px auto;padding:0 16px}h2{font-size:18px;margin:0 0 8px}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin:8px 0}
.match{display:grid;grid-template-columns:1fr 2fr 1fr;gap:10px;align-items:center}
.teams{font-weight:600}.mute{color:var(--mute);font-size:12px}
.bar{display:flex;height:22px;border-radius:6px;overflow:hidden;font-size:12px;color:#fff;font-weight:600}
.bar span{display:flex;align-items:center;justify-content:center;min-width:0}
.badge{display:inline-block;padding:1px 8px;border-radius:10px;font-size:12px;font-weight:600;background:var(--line)}
.badge.cao{background:var(--ok);color:#fff}.badge.vua{background:#7cc79b;color:#0d3b20}
table{border-collapse:collapse;width:100%;background:var(--card)}th,td{padding:6px 8px;border-bottom:1px solid var(--line);text-align:left}
th{font-size:12px;color:var(--mute);font-weight:600}td.num{text-align:right;font-variant-numeric:tabular-nums}
.wrap{overflow-x:auto}select{font:inherit;padding:4px 6px;margin-right:8px}
.heat td{text-align:center;font-size:11px;padding:3px}img{max-width:100%;height:auto}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px}
@media (max-width:640px){.match{grid-template-columns:1fr}}
"""


def esc(x) -> str:
    return html.escape("" if pd.isna(x) else str(x))


def pct(x, digits=0) -> str:
    if pd.isna(x):
        return ""
    v = float(x) * 100
    if v == 0:
        return "≈ 0%"
    if v == 100:
        return "≈ 100%"
    if 0 < v < 1:
        return "&lt; 1%"
    if 99 < v < 100:
        return "&gt; 99%"
    return f"{v:.{digits}f}%"


def bar(ph, pd_, pa) -> str:
    return (f'<div class="bar"><span style="width:{ph*100:.1f}%;background:var(--h)">{pct(ph)}</span>'
            f'<span style="width:{pd_*100:.1f}%;background:var(--d)">{pct(pd_)}</span>'
            f'<span style="width:{pa*100:.1f}%;background:var(--a)">{pct(pa)}</span></div>')


def level_badge(level) -> str:
    return {"cao": '<span class="badge cao">rất chắc</span>', "vừa": '<span class="badge vua">khá chắc</span>'}.get(
        "" if pd.isna(level) else level, "")


def match_card(r) -> str:
    label = {"H": "Đội nhà thắng", "D": "Dễ hòa", "A": "Đội khách thắng"}.get(r.pred_result, "")
    when = f"{esc(r.date)} {esc(getattr(r, 'kickoff_time', ''))}".strip()
    rel = (f"Trong lịch sử, đội được đánh giá cao ở mức tự tin này thắng {pct(r.hist_fav_win_rate)}, không thua "
           f"{pct(r.hist_fav_not_lose_rate)} ({int(r.hist_n):,} trận)." if pd.notna(r.hist_fav_win_rate) else "")
    warn = "" if r.data_quality_flag == "ok" else f' <span class="badge">⚠ {esc(r.data_quality_flag)}</span>'
    return (f'<div class="card"><div class="match"><div><div class="teams">{esc(r.home_team)} – {esc(r.away_team)}</div>'
            f'<div class="mute">{when}</div></div><div>{bar(r.p_home, r.p_draw, r.p_away)}'
            f'<div class="mute">nhà thắng · hòa · khách thắng</div></div><div><b>{esc(r.conclusion)}</b> {level_badge(r.conclusion_level)}'
            f'{warn}<div class="mute">{label}; tỉ số dự đoán {r.pred_home_goals}-{r.pred_away_goals}</div></div></div>'
            f'<div class="mute" style="margin-top:6px">Tỉ số khả dĩ: {esc(r.top_scores)}<br>Vì sao: {esc(r.key_factors)}'
            f'<br>{rel}</div></div>')


def table(df: pd.DataFrame, cols: dict, num: set = frozenset(), fmt: dict | None = None) -> str:
    fmt = fmt or {}
    head = "".join(f"<th>{esc(v)}</th>" for v in cols.values())
    body = "".join("<tr>" + "".join(
        f'<td class="{"num" if c in num else ""}">{fmt[c](r[c]) if c in fmt else esc(r[c])}</td>' for c in cols) + "</tr>"
        for _, r in df.iterrows())
    return f'<div class="wrap"><table><tr>{head}</tr>{body}</table></div>'


def img(path) -> str:
    if not path.exists():
        return ""
    return f'<img alt="{esc(path.stem)}" src="data:image/png;base64,{base64.b64encode(path.read_bytes()).decode()}">'


def build() -> str:
    O = rg.OUTPUTS
    read = lambda n: pd.read_csv(O / n) if (O / n).exists() else pd.DataFrame()
    pred, pairs, sim, ranks = read("predictions.csv"), read("pair_predictions.csv"), read("season_simulation.csv"), \
        read("season_rank_probs.csv")
    strength, sched, lineup, tac, track = read("strength_current.csv"), read("schedule_difficulty.csv"), \
        read("lineup_predictions.csv"), read("tactics_recommendations.csv"), read("track_record.csv")
    asof = sim.data_as_of.iloc[0] if len(sim) else ""
    gen = pred.generated_at.iloc[0] if len(pred) else ""
    S = []
    S.append(f'<header><h1>Đánh giá đội bóng – Ngoại hạng Anh</h1><p>Dữ liệu đến {esc(asof)} · cập nhật {esc(gen)} · '
             f'bản xem trước dựng từ <code>outputs/</code></p></header>')
    S.append('<nav><div><a href="#tran">Trận sắp đá</a><a href="#cap">Chọn hai đội</a><a href="#mua">Cuối mùa</a>'
             '<a href="#doihinh">Đội hình</a><a href="#suc">Sức mạnh</a><a href="#lich">Độ khó lịch</a>'
             '<a href="#chienthuat">Chiến thuật</a><a href="#tin">Độ tin cậy</a></div></nav>')
    if len(pred):
        cards = "".join(match_card(r) for r in pred.head(20).itertuples())
        S.append(f'<section id="tran"><h2>Trận sắp đá</h2>{cards}<p class="mute">Hiển thị 20/{len(pred)} trận.</p></section>')
    if len(pairs):
        teams = sorted(set(pairs.home_team))
        opts = "".join(f"<option>{esc(t)}</option>" for t in teams)
        data = json.dumps(pairs[["home_team", "away_team", "p_home", "p_draw", "p_away", "conclusion", "conclusion_level",
                                 "pred_result", "pred_home_goals", "pred_away_goals", "top_scores", "key_factors",
                                 "hist_fav_win_rate", "hist_fav_not_lose_rate", "data_as_of"]].to_dict("records"),
                          ensure_ascii=False)
        S.append(f'''<section id="cap"><h2>Chọn hai đội</h2><div class="card">Đội nhà <select id="ph">{opts}</select>
Đội khách <select id="pa">{opts}</select><div id="pout" style="margin-top:10px"></div>
<p class="mute">Dự đoán dựa trên phong độ hiện tại; trận cách hơn 2 tuần sẽ kém chính xác hơn.</p></div></section>
<script>const PAIRS={data};const pc=x=>x==null?"":(x*100<1&&x>0?"< 1%":Math.round(x*100)+"%");
function showPair(){{const h=document.getElementById("ph").value,a=document.getElementById("pa").value,o=document.getElementById("pout");
if(h===a){{o.textContent="Chọn hai đội khác nhau.";return;}}const r=PAIRS.find(p=>p.home_team===h&&p.away_team===a);if(!r){{o.textContent="";return;}}
const lv=r.conclusion_level==="cao"?" (rất chắc)":r.conclusion_level==="vừa"?" (khá chắc)":"";
o.innerHTML=`<div class="bar"><span style="width:${{r.p_home*100}}%;background:var(--h)">${{pc(r.p_home)}}</span><span style="width:${{r.p_draw*100}}%;background:var(--d)">${{pc(r.p_draw)}}</span><span style="width:${{r.p_away*100}}%;background:var(--a)">${{pc(r.p_away)}}</span></div>
<p><b>${{r.conclusion}}${{lv}}</b> · tỉ số dự đoán ${{r.pred_home_goals}}-${{r.pred_away_goals}} · khả dĩ: ${{r.top_scores}}</p>
<p class="mute">Vì sao: ${{r.key_factors}}<br>Trong lịch sử, đội được đánh giá cao ở mức này thắng ${{pc(r.hist_fav_win_rate)}}, không thua ${{pc(r.hist_fav_not_lose_rate)}}. Dữ liệu đến ${{r.data_as_of}}.</p>`;}}
document.getElementById("pa").selectedIndex=1;document.getElementById("ph").onchange=showPair;document.getElementById("pa").onchange=showPair;showPair();</script>''')
    if len(sim):
        t = table(sim, {"team": "Đội", "points": "Điểm", "exp_points": "Điểm cuối mùa (kỳ vọng)", "points_p10": "P10",
                        "points_p90": "P90", "p_title": "Vô địch", "p_top4": "Top 4", "p_relegation": "Xuống hạng"},
                  {"points", "exp_points", "points_p10", "points_p90", "p_title", "p_top4", "p_relegation"},
                  {"p_title": pct, "p_top4": pct, "p_relegation": pct, "points_p10": lambda x: f"{x:.0f}",
                   "points_p90": lambda x: f"{x:.0f}"})
        heat = ""
        if len(ranks):
            pv = ranks.pivot(index="team", columns="rank", values="probability").reindex(sim.team)
            rows = "".join("<tr><th>" + esc(tm) + "</th>" + "".join(
                f'<td style="background:rgba(47,111,222,{min(1, v * 2.5):.2f})">{"" if v < 0.01 else round(v * 100)}</td>'
                for v in pv.loc[tm]) + "</tr>" for tm in pv.index)
            heat = (f'<h3>Phân phối thứ hạng cuối mùa (%)</h3><div class="wrap"><table class="heat"><tr><th></th>'
                    + "".join(f"<th>{c}</th>" for c in pv.columns) + f"</tr>{rows}</table></div>")
        S.append(f'<section id="mua"><h2>Bảng xếp hạng dự đoán cuối mùa</h2><p class="mute">{int(sim.n_sims.iloc[0]):,} lần mô '
                 f'phỏng phần còn lại của mùa; P10–P90: 8/10 lần mô phỏng rơi vào khoảng này.</p>{t}{heat}</section>')
    if len(lineup):
        teams = sorted(set(lineup.team))
        data = json.dumps(lineup[["team", "opp", "date", "name", "position", "p_start", "status"]].to_dict("records"),
                          ensure_ascii=False)
        S.append(f'''<section id="doihinh"><h2>Đội hình dự kiến</h2><div class="card"><select id="lt">{"".join(f"<option>{esc(t)}</option>" for t in teams)}</select>
<div id="lout"></div></div></section><script>const LU={data};
function showLU(){{const t=document.getElementById("lt").value,r=LU.filter(x=>x.team===t);if(!r.length)return;
document.getElementById("lout").innerHTML=`<p>Trận tới: gặp ${{r[0].opp}} (${{r[0].date}})</p><table><tr><th>Cầu thủ</th><th>Vị trí</th><th>Xác suất đá chính</th><th>Trạng thái</th></tr>`+
r.slice(0,18).map(x=>`<tr><td>${{x.name}}</td><td>${{x.position}}</td><td class="num">${{Math.round(x.p_start*100)}}%</td><td>${{x.status}}</td></tr>`).join("")+`</table>`;}}
document.getElementById("lt").onchange=showLU;showLU();</script>''')
    if len(strength):
        S.append('<section id="suc"><h2>Sức mạnh thật</h2>' + table(
            strength, {"team": "Đội", "table_rank": "Hạng", "true_strength_rank": "Tầm thật", "projected_points": "Điểm dự kiến",
                       "verdict": "Kết luận"}, {"table_rank", "true_strength_rank", "projected_points"}) + "</section>")
    if len(sched):
        S.append('<section id="lich"><h2>Độ khó 5 trận tới</h2>' + table(
            sched, {"difficulty_rank": "Hạng khó", "team": "Đội", "opponents": "Đối thủ", "expected_points": "Điểm kỳ vọng"},
            {"difficulty_rank", "expected_points"}) + "</section>")
    if len(tac):
        cards = "".join(f'<div class="card"><b>{esc(r.team)}</b> gặp {esc(r.opponent)}: {esc(r.usual_formation)} → '
                        f'<b>{esc(r.recommended_formation)}</b> ({esc(r.recommended_stance)})<div class="mute">{esc(r.explanation)}</div></div>'
                        for r in tac.head(8).itertuples())
        S.append(f'<section id="chienthuat"><h2>Khuyến nghị chiến thuật</h2><p class="mute">Khuyến nghị, không phải dự đoán.</p>{cards}</section>')
    figs = rg.MODELS / "figures"
    tr = (track.iloc[0].note if len(track) and not bool(track.publish.iloc[0]) else "")
    S.append(f'<section id="tin"><h2>Hệ thống đáng tin đến đâu</h2><p>{esc(tr)} Số liệu dưới đây đo trên 889 trận kiểm thử '
             f'(2024/25 trở đi) mà mô hình chưa từng thấy.</p><div class="grid2"><div class="card">{img(figs / "4a_do_tin_cay.png")}</div>'
             f'<div class="card">{img(figs / "4a_hieu_chinh.png")}</div><div class="card">{img(figs / "mua_giai_kiem_chung.png")}</div>'
             f'<div class="card">{img(figs / "cap_dau_do_cu.png")}</div></div></section>')
    return (f'<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,'
            f'initial-scale=1"><title>Đánh giá đội bóng</title><style>{CSS}</style></head><body>{"".join(S)}</body></html>')


def main() -> int:
    out = rg.OUTPUTS / "preview_dashboard.html"
    out.write_text(build(), encoding="utf-8")
    print(f"[preview] {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
