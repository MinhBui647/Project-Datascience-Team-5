"""Column catalogue for the training member (TV7): every column of data/clean -> may a model use it, how, and why.

The registries answer "is attribute X allowed?" one module at a time. This file answers the question TV7 actually
starts from: "data/clean has a few hundred columns, which ones go into my model?".

    build_catalog()  one row per (file, column) of feature_spec.csv:
                     use       dùng ngay | thử trên dev | mô hình riêng | dùng gián tiếp | chỉ gắn cờ | chỉ so sánh |
                               chưa khai thác | không dùng | định danh / mục tiêu
                     modules   what every module does with it (4a, 1, 2, 3, 4b)
                     via       for raw post-match statistics: the pre-match features computed from them
                     how_to    one sentence: what TV7 does with the column
    catalog_md()     CHON_COT_CHO_MO_HINH.md: per module and target, the columns to use / try / leave out
"""
from __future__ import annotations

import re

import pandas as pd

USE_ORDER = ["dùng ngay", "thử trên dev", "mô hình riêng", "dùng gián tiếp", "chỉ gắn cờ", "chỉ so sánh",
             "chưa khai thác", "không dùng", "định danh / mục tiêu"]
OWN_MODEL_KEYS = ("train_from", "source_fresh", "_n5>=")      # conditions that need a model on a shorter history
# stem of a pre-match feature -> stem of the raw match statistic it is computed from
ALIAS = {"xga": "xg", "box_shots": "shots_inside_box", "box_touches": "touches_opp_box", "xgot": "fm_xgot"}
# module 1 inputs (readiness_modules.strength_frame) -> raw statistic stems
STRENGTH_FROM = {"xg": "xgd_pg", "fm_xg": "fm_xgd_pg", "shots_on_target": "sot_diff_pg", "big_chances": "bc_diff_pg"}
TARGET_VI = {"hda": "thắng/hòa/thua", "goals": "số bàn", "both": "cả hai"}


def _fmt(v, nd=4) -> str:
    return "" if pd.isna(v) else f"{v:+.{nd}f}"


def feature_stem(feature: str) -> str:
    """home_home_goals_for5 -> goals_for, diff_big_chances_against5 -> big_chances, home_xga5 -> xg."""
    s = re.sub(r"^(home_home_|away_away_|home_|away_|diff_)", "", feature)
    s = re.sub(r"(5|_pg|380)$", "", s).removesuffix("_against")
    return ALIAS.get(s, s)


def raw_stem(column: str) -> str:
    return re.sub(r"^(home_|away_)", "", column).removesuffix("_legacy")


def use_4a(r) -> str:
    if r.role == "filter":
        return "chỉ gắn cờ"
    if r.role == "reference":
        return "chỉ so sánh"
    if r.status == "approved":
        return "dùng ngay"
    if r.status == "conditional":
        return "mô hình riêng" if any(k in str(r.condition) for k in OWN_MODEL_KEYS) else "thử trên dev"
    return "không dùng"


def evidence_4a(r) -> str:
    ev = []
    if pd.notna(r.delta_ll_hda) and r.target_scope in ("hda", "both", "none"):
        ev.append(f"H/D/A {_fmt(r.delta_ll_hda)} [{_fmt(r.ci_low_hda)}; {_fmt(r.ci_high_hda)}]")
    if pd.notna(r.delta_nll_goals) and r.target_scope in ("goals", "both", "none"):
        ev.append(f"số bàn {_fmt(r.delta_nll_goals)} [{_fmt(r.ci_low_goals)}; {_fmt(r.ci_high_goals)}]")
    return " · ".join(ev)


HOW_TO = {
    "dùng ngay": "đưa thẳng vào mô hình của mục tiêu ghi ở cột target",
    "thử trên dev": "thêm vào mô hình, chỉ giữ nếu sai số trên dev giảm (greedy từng cột)",
    "mô hình riêng": "chỉ dùng trong mô hình học từ mùa có dữ liệu (xem condition); không trộn vào mô hình toàn bộ lịch sử",
    "chỉ gắn cờ": "không đưa vào mô hình; dùng để gắn nhãn 'độ tin cậy thấp' khi dự đoán",
    "chỉ so sánh": "không đưa vào mô hình; chỉ dùng làm mốc so sánh độ chính xác",
    "định danh / mục tiêu": "khóa ghép, nhãn hoặc cờ trạng thái; không phải đầu vào",
}


def _best(uses: list[str]) -> str:
    uses = [u for u in uses if u]
    return min(uses, key=USE_ORDER.index) if uses else "không dùng"


def build_catalog(spec: pd.DataFrame, reg: pd.DataFrame, st_reg: pd.DataFrame, sty_reg: pd.DataFrame,
                  modules: dict, cfg: dict) -> pd.DataFrame:
    reg_by = reg.set_index("feature")
    reg_rows = {r.feature: r for r in reg.itertuples()}
    st_by = st_reg.set_index("feature") if not st_reg.empty else pd.DataFrame()
    sty_by = sty_reg.set_index("feature") if not sty_reg.empty else pd.DataFrame()
    inputs_4a = reg[reg.role.eq("model_input")]
    via_of: dict[str, list[str]] = {}
    for f in inputs_4a.feature:
        via_of.setdefault(feature_stem(f), []).append(f)
    schedule_cols = set(modules.get("schedule", {}).get("features", [])) - {"status"}
    lineup = modules.get("lineup", {})
    lineup_ready = lineup.get("status") in ("READY", "READY_WITH_CONDITIONS")
    lineup_needed = set(cfg.get("lineup", {}).get("needed_columns", []))
    rows = []
    for s in spec.itertuples():
        row = {"file": s.file, "column": s.column, "timing": s.timing, "source": s.source, "use": "", "modules": "",
               "target": "", "status": "", "condition": "", "reason_codes": "", "evidence": "", "via": "", "how_to": ""}
        mods, uses = [], []
        if s.timing in ("id", "target", "flag") and s.file != "player_matches.csv":
            row.update(use="định danh / mục tiêu", how_to=HOW_TO["định danh / mục tiêu"])
            rows.append(row)
            continue

        if s.file == "features.csv":
            if s.column in reg_rows:
                r = reg_rows[s.column]
                u = use_4a(r)
                uses.append(u)
                tgt = r.target_scope if r.status in ("approved", "conditional") else ""
                mods.append(f"4a: {u}" + (f" ({TARGET_VI.get(tgt, tgt)})" if tgt and tgt != "none" else ""))
                row.update(target=tgt, status=r.status, condition=r.condition if pd.notna(r.condition) else "",
                           reason_codes=r.reason_codes, evidence=evidence_4a(r))
            else:
                uses.append("không dùng")
                mods.append("4a: không dùng (feature_spec: model_input_allowed = False)")
            if s.column in schedule_cols:
                uses.append("dùng ngay")
                mods.append("3: dùng ngay (Elo đối thủ → độ khó lịch)")
                mods.append("1: dùng gián tiếp (đầu vào elo)")

        elif s.file == "matches.csv":
            if "odds" in s.column:
                uses.append("chỉ so sánh")
                mods.append("4a: chỉ so sánh (T3, mốc tham chiếu bên ngoài)")
                row.update(reason_codes="T3")
            elif s.timing == "post_match":
                st = raw_stem(s.column)
                via = via_of.get(st, [])
                ok = [v for v in via if reg_by.loc[v, "status"] in ("approved", "conditional")]
                if via:
                    row["via"] = ", ".join(via)
                    uses.append("dùng gián tiếp" if ok else "không dùng")
                    mods.append(f"4a: qua {len(ok)}/{len(via)} đặc trưng trước trận được phép"
                                + (f" ({', '.join(ok[:4])}{'…' if len(ok) > 4 else ''})" if ok else ""))
                if st in STRENGTH_FROM and not st_by.empty and STRENGTH_FROM[st] in st_by.index:
                    stt = st_by.loc[STRENGTH_FROM[st], "status"]
                    uses.append("dùng gián tiếp" if stt != "rejected" else "không dùng")
                    mods.append(f"1: qua {STRENGTH_FROM[st]} ({stt})")
                if not sty_by.empty and st in sty_by.index:
                    stt = sty_by.loc[st, "status"]
                    uses.append("dùng gián tiếp" if stt != "rejected" else "không dùng")
                    mods.append(f"2: chỉ số phong cách ({stt}" +
                                (", dùng phần dư sau khi trừ Elo" if "SP" in str(sty_by.loc[st, "reason_codes"]) else "")
                                + ")")
                if not mods:
                    uses.append("chưa khai thác")
                    mods.append("chưa có đặc trưng trước trận nào tính từ cột này")
                row.update(reason_codes="T1", condition="số liệu sau trận: chỉ dùng qua trung bình các trận trước")
            else:
                uses.append("chưa khai thác")
                mods.append("thông tin trước trận chưa được mã hóa thành đặc trưng số"
                            + (" (sơ đồ thật: ứng viên cho 4c)" if "formation" in s.column else ""))

        elif s.file == "player_matches.csv":
            if s.timing == "id":
                row.update(use="định danh / mục tiêu", how_to=HOW_TO["định danh / mục tiêu"],
                           modules="4b: cột bắt buộc (khóa ghép)" if s.column in lineup_needed else "")
                rows.append(row)
                continue
            u = "thử trên dev" if lineup_ready else "không dùng"
            uses.append(u)
            if s.column in ("starts", "minutes"):
                mods.append("4b: mục tiêu (starts/minutes); dạng trễ (tỉ lệ đá chính, phút các trận trước) làm đầu vào")
            else:
                mods.append("4b/4c: chỉ dạng trễ (trung bình các trận trước, ví dụ điểm/90 phút)")
            row.update(status=lineup.get("status", ""),
                       condition="cổng mới kiểm sự tồn tại dữ liệu cầu thủ, chưa kiểm định đóng góp: chọn trên dev")

        elif s.file == "player_availability.csv":
            if s.timing in ("id", "flag"):
                row.update(use="định danh / mục tiêu", how_to=HOW_TO["định danh / mục tiêu"])
                rows.append(row)
                continue
            uses.append("thử trên dev" if lineup_ready else "không dùng")
            mods.append("4b: danh sách vắng mặt biết trước trận (bucket = upcoming khi dự đoán)")
            row.update(condition="chưa kiểm định đóng góp: so độ chính xác đội hình có / không dùng trên dev")

        use = _best(uses)
        row.update(use=use, modules=" · ".join(mods))
        row["how_to"] = HOW_TO.get(use) or {
            "dùng gián tiếp": "không đưa cột thô vào mô hình (biết sau trận); dùng các đặc trưng ở cột via / modules",
            "chưa khai thác": "chưa mô-đun nào dùng; muốn dùng: TV2 tạo đặc trưng trước trận trong features.py, "
                              "lần chạy cổng sau tự sàng lọc (IA)",
            "không dùng": "không đưa vào mô hình (xem reason_codes / condition)",
        }[use]
        rows.append(row)
    cat = pd.DataFrame(rows)
    cat["_o"] = cat.use.map(USE_ORDER.index)
    return cat.sort_values(["file", "_o", "column"], kind="stable").drop(columns="_o").reset_index(drop=True)


# ---------------------------------------------------------------- markdown for TV7
def _list(cols) -> str:
    return ", ".join(f"`{c}`" for c in cols) or "—"


def catalog_md(cat: pd.DataFrame, reg: pd.DataFrame, st_reg: pd.DataFrame, sty_reg: pd.DataFrame, rep: dict) -> str:
    L = ["# Chọn cột cho mô hình (TV7)", "",
         f"Sinh tự động bởi `readiness.py` lúc {rep.get('created_at', '')} · kết luận cổng: **{rep.get('verdict', '')}**. "
         "Bảng đầy đủ từng cột: `column_catalog.csv` (lọc theo `file`, `use`, `modules`).", "",
         "## 1. Toàn bộ cột của data/clean theo cách dùng", "",
         "| Cách dùng | " + " | ".join(f"`{f}`" for f in sorted(cat.file.unique())) + " | Tổng | Nghĩa là |",
         "|---|" + "---|" * (cat.file.nunique() + 2)]
    tab = cat.groupby(["use", "file"]).size().unstack(fill_value=0)
    for u in USE_ORDER:
        if u in tab.index:
            how = HOW_TO.get(u) or {"dùng gián tiếp": "cột thô sau trận; mô hình dùng đặc trưng tính từ nó",
                                    "chưa khai thác": "chưa mô-đun nào dùng",
                                    "không dùng": "cổng loại (xem mã lý do)"}[u]
            L.append(f"| **{u}** | " + " | ".join(str(int(tab.loc[u].get(f, 0))) for f in sorted(cat.file.unique()))
                     + f" | {int(tab.loc[u].sum())} | {how} |")
    L += ["", f"Tổng {len(cat)} cột. Chỉ các dòng **dùng ngay / thử trên dev / mô hình riêng** là đầu vào mô hình; "
              "còn lại là cột thô sau trận, cột so sánh, khóa ghép hoặc bị loại.", ""]

    # 4a by target
    use = reg[reg.role.eq("model_input")].copy()
    use["use"] = [use_4a(r) for r in use.itertuples()]
    L += ["## 2. Mô-đun 4a: nhận định trận (`features.csv`)", "",
          "Δ < 0 là tốt hơn (log loss cho thắng/hòa/thua, NLL Poisson cho số bàn), CI 95 % bootstrap theo vòng đấu. "
          "Nguồn bằng chứng: I1–I13 = phép thử đăng ký trước; IA = sàng lọc tự động (đã hiệu chỉnh Holm, "
          "tối đa *thử trên dev*).", ""]
    for tgt, dcol in [("hda", "delta_ll_hda"), ("goals", "delta_nll_goals")]:
        t = use[use.target_scope.isin([tgt, "both"])]
        L += [f"### Mục tiêu: {TARGET_VI[tgt]}", ""]
        for u in ["dùng ngay", "thử trên dev", "mô hình riêng"]:
            g = t[t.use.eq(u)].sort_values(dcol)
            L.append(f"**{u.capitalize()}** ({len(g)}): " + ("—" if g.empty else ""))
            for r in g.itertuples():
                src = str(r.reason_codes).split(";")
                src = src[1] if src[0] == "IA" and len(src) > 1 else src[0]
                cond = f" · {r.condition}" if u != "dùng ngay" and isinstance(r.condition, str) and r.condition else ""
                L.append(f"- `{r.feature}` Δ {_fmt(getattr(r, dcol))} ({src}){cond}")
            L.append("")
    rej = use[use.use.eq("không dùng")]
    codes = rej.reason_codes.fillna("").str.split(";").apply(lambda v: "IA" if "IA" in v else v[-1])
    L += [f"**Không dùng** ({len(rej)}), theo lý do:", ""]
    meaning = {"IA": "sàng lọc tự động: không cải thiện rõ", "I0": "chưa có kiểm định", "R1": "gần trùng cột khác",
               "Q0": "cột chữ", "Q5": "quá ít dữ liệu", "T1": "chỉ có sau trận"}
    for code, g in rej.groupby(codes):
        lab = meaning.get(code, "không cải thiện trong phép thử " + code if code.startswith("I") else code)
        L.append(f"- **{code}** ({lab}, {len(g)}): {_list(g.feature)}")
    L.append("")

    # module 1
    if not st_reg.empty:
        L += ["## 3. Mô-đun 1: sức mạnh thật", "", "Mục tiêu: điểm/trận phần còn lại của mùa (Ridge). "
              "Mọi đầu vào được phép đều thử theo tổ hợp trên dev.", ""]
        for stt, lab in [("approved", "Dùng ngay"), ("conditional", "Thử trên dev"), ("rejected", "Không dùng")]:
            g = st_reg[st_reg.status.eq(stt)]
            L.append(f"- **{lab}**: " + (", ".join(f"`{r.feature}`" + (f" ({r.condition})" if isinstance(r.condition, str)
                                                                         and r.condition and stt != "approved" else "")
                                                 for r in g.itertuples()) or "—"))
        rec = rep.get("modules", {}).get("strength", {}).get("recommended")
        if rec:
            L.append(f"- Cổng đề xuất bắt đầu từ: `{rec}`")
        L.append("")
    # module 2
    if not sty_reg.empty:
        ok = sty_reg[sty_reg.status.ne("rejected")]
        sp = ok[ok.reason_codes.astype(str).str.contains("SP")]
        L += ["## 4. Mô-đun 2: phong cách", "",
              f"- **Dùng** ({len(ok)}): {_list(ok.feature)}",
              f"- Trong đó dùng **phần dư sau khi trừ Elo**: {_list(sp.feature)}",
              f"- **Không dùng**: " + (", ".join(f"`{r.feature}` ({r.condition})"
                                                 for r in sty_reg[sty_reg.status.eq('rejected')].itertuples()) or "—"),
              ""]
    # module 3
    sch = rep.get("modules", {}).get("schedule", {})
    L += ["## 5. Mô-đun 3: độ khó lịch", "",
          f"- Trạng thái {sch.get('status', '')}; cột: {_list([c for c in sch.get('features', []) if c != 'status'])} "
          "(Elo đối thủ của các trận sắp đá).", ""]
    # module 4b
    p = cat[cat.file.isin(["player_matches.csv", "player_availability.csv"]) & cat.use.ne("định danh / mục tiêu")]
    L += ["## 6. Mô-đun 4b/4c: đội hình, chiến thuật (dữ liệu cầu thủ)", "",
          "Cổng mới kiểm **sự tồn tại** của dữ liệu cầu thủ, chưa có kiểm định đóng góp: mọi cột dưới đây là "
          "*thử trên dev*, và chỉ được dùng **dạng trễ** (tính từ các trận trước trận cần dự đoán).", ""]
    L += [f"- `{r.file}` · `{r.column}`: {r.modules}" for r in p.itertuples()] + [""]
    # untapped
    un = cat[cat.use.eq("chưa khai thác")]
    if len(un):
        L += ["## 7. Dữ liệu chưa khai thác", "",
              "Có trong data/clean nhưng chưa mô-đun nào dùng. Muốn thử: TV2 tạo đặc trưng trước trận "
              "(ví dụ trung bình 5 trận) trong `features.py`; lần chạy cổng sau sàng lọc tự động (IA) sẽ tự kiểm.", ""]
        L += [f"- `{r.file}` · `{r.column}`: {r.modules}" for r in un.itertuples()] + [""]
    return "\n".join(L) + "\n"
