"""Human-readable outputs of the readiness gate: summary, one file per member, glossary of codes.

Rules for the text: plain Vietnamese, every problem says which module it blocks, the evidence, what to do and how to
know it is done. External pre-match probabilities (odds_* columns) are always called "mốc tham chiếu bên ngoài".
"""
from __future__ import annotations

import pandas as pd

STATUS_VI = {"READY": "✅ Sẵn sàng", "READY_WITH_CONDITIONS": "⚠️ Dùng được, có điều kiện", "NOT_READY": "⛔ Chưa sẵn sàng"}
SEV_ORDER = {"BLOCK": 0, "WARN": 1, "INFO": 2}
SEV_VI = {"BLOCK": "🔴 CHẶN", "WARN": "🟠 CẦN LÀM", "INFO": "🔵 THÔNG TIN"}


def _fmt(v, nd=4):
    return "" if v is None or (isinstance(v, float) and pd.isna(v)) else f"{v:+.{nd}f}"


def module_names(rep: dict) -> dict:
    return {k: v.get("name", k) for k, v in rep.get("modules", {}).items()}


def module_board(rep: dict, person: str | None = None) -> list[str]:
    mods = rep.get("modules", {})
    if not mods:
        return []
    lines = ["| Mô-đun | Câu hỏi trả lời | Trạng thái | Điều kiện / lý do | Việc còn mở thuộc về |", "|---|---|---|---|---|"]
    for k, mo in mods.items():
        deps = ", ".join(mo.get("waiting_on", [])) or "—"
        if person and person in mo.get("waiting_on", []):
            deps = f"**{deps}**"
        lines.append(f"| {mo['name']} | {mo.get('question', '')} | {STATUS_VI.get(mo['status'], mo['status'])} | "
                     f"{'; '.join(mo.get('reasons', [])) or '—'} | {deps} |")
    return lines


def _modules_text(codes: str, names: dict) -> str:
    keys = [c for c in str(codes or "").split(",") if c]
    if "all" in keys:
        return "tất cả mô-đun"
    return ", ".join(names.get(k, k) for k in keys) or "—"


def issue_block(r, names: dict, i: int) -> list[str]:
    title = r.get("title") or r["code"]
    out = [f"### {i}. {SEV_VI.get(r['severity'], r['severity'])} · {r['code']} — {title}", "",
           f"- **Chi tiết:** {r['detail']}",
           f"- **Ảnh hưởng tới:** {_modules_text(r.get('modules', ''), names)}"]
    if str(r.get("evidence") or "").strip() and str(r.get("evidence")) != "nan":
        out.append(f"- **Bằng chứng:** {r['evidence']}")
    out += [f"- **Việc cần làm:** {r.get('action') or '—'}",
            f"- **Xong khi:** {r.get('done_when') or 'lần chạy cổng sau không còn mã này'}"]
    if r.get("notify"):
        out.append(f"- **Người cần biết:** {r['notify'].replace(',', ', ')}")
    return out + [""]


def issues_md(person: str, rep: dict, issues: pd.DataFrame, people: dict) -> str:
    names = module_names(rep)
    issues = issues.copy()
    for c in ["title", "modules", "evidence", "done_when", "notify"]:
        if c not in issues:
            issues[c] = ""
    issues = issues.fillna("")
    mine = issues[issues.owner.eq(person)].sort_values("severity", key=lambda s: s.map(SEV_ORDER))
    fyi = issues[~issues.owner.eq(person) & issues.notify.str.split(",").apply(lambda v: person in v)]
    n = mine.severity.value_counts().to_dict()
    lines = [f"# Readiness: việc của {person} ({people.get(person, '')})", "",
             f"Kết luận chung: **{rep['verdict']}** · features.csv `{rep['inputs']['features_sha256'][:12]}…` · "
             f"{rep['inputs']['n_matches']} trận · tạo lúc {rep['created_at']}", "",
             "## Tóm tắt cho bạn", "",
             f"- {n.get('BLOCK', 0)} việc **chặn** (phải làm ngay) · {n.get('WARN', 0)} việc **cần làm** · "
             f"{n.get('INFO', 0)} thông tin · {len(fyi)} điều **cần biết** (người khác sửa)"]
    waiting = [mo["name"] for mo in rep.get("modules", {}).values() if person in mo.get("waiting_on", [])]
    if waiting:
        lines.append(f"- Mô-đun đang chờ bạn: **{', '.join(waiting)}**")
    if rep["verdict"] == "FAIL":
        who = sorted(set(issues[issues.severity.eq("BLOCK")].owner))
        lines.append(f"- > **Toàn bộ hệ thống đang bị chặn.** Người phải sửa: {', '.join(who)}.")
    lines.append("")
    board = module_board(rep, person)
    if board:
        lines += ["## Bảng trạng thái hệ thống", ""] + board + [""]
    lines += ["## Bạn chịu trách nhiệm", ""]
    if mine.empty:
        lines += ["Không có.", ""]
    for i, (_, r) in enumerate(mine.iterrows(), 1):
        lines += issue_block(r, names, i)
    lines += ["## Để biết (người khác sửa, ảnh hưởng tới bạn)", ""]
    if fyi.empty:
        lines += ["Không có.", ""]
    else:
        lines += ["| Mức | Mã | Vấn đề | Ảnh hưởng tới | Người sửa |", "|---|---|---|---|---|"]
        for _, r in fyi.sort_values("severity", key=lambda s: s.map(SEV_ORDER)).iterrows():
            lines.append(f"| {r.severity} | {r.code} | {r.title or ''}: {r.detail} | "
                         f"{_modules_text(r.modules, names)} | {r.owner} |")
        lines.append("")
    extra = rep.get("_extra_sections", {}).get(person)
    if extra:
        lines += extra
    return "\n".join(lines) + "\n"


def tv7_sections(rep: dict, reg: pd.DataFrame, st_reg: pd.DataFrame, sty_reg: pd.DataFrame) -> list[str]:
    """For the training member: the attributes chosen for every module, with the evidence."""
    lines = ["## Thuộc tính được chọn cho từng mô-đun", "",
             "Đây là danh sách train.py và các mô-đun mới **được phép** dùng. Thuộc tính *conditional* chỉ dùng khi thỏa "
             "điều kiện ghi kèm.", "",
             "> **Bắt đầu từ đâu:** `CHON_COT_CHO_MO_HINH.md` xếp **mọi cột của data/clean** vào một cách dùng "
             "(dùng ngay / thử trên dev / mô hình riêng / dùng gián tiếp / không dùng) theo từng mô-đun và mục tiêu; "
             "chi tiết từng cột trong `column_catalog.csv`.", ""]
    use = reg[reg.role.eq("model_input")]
    lines += ["### 4a. Nhận định trận (`feature_registry.csv`)", "",
              "Bằng chứng ghi theo đúng mục tiêu được duyệt: H/D/A = Δ log loss thắng/hòa/thua, số bàn = Δ NLL Poisson; "
              "CI 95 % bootstrap. Δ < 0 là tốt hơn.", "",
              "| Đặc trưng | Trạng thái | Mục tiêu | Điều kiện | Bằng chứng |", "|---|---|---|---|---|"]
    for _, r in use[use.status.isin(["approved", "conditional"])].iterrows():
        ev = []
        if r.target_scope in ("hda", "both") and pd.notna(r.delta_ll_hda):
            ev.append(f"H/D/A {_fmt(r.delta_ll_hda)} [{_fmt(r.ci_low_hda)}; {_fmt(r.ci_high_hda)}]")
        if r.target_scope in ("goals", "both") and pd.notna(r.delta_nll_goals):
            ev.append(f"số bàn {_fmt(r.delta_nll_goals)} [{_fmt(r.ci_low_goals)}; {_fmt(r.ci_high_goals)}]")
        lines.append(f"| `{r.feature}` | {r.status} | {r.target_scope} | {r.condition} | {' · '.join(ev)} |")
    rej = use[use.status.eq("rejected")]
    reasons = rej.reason_codes.str.split(";").str[-1].value_counts().to_dict()
    lines += ["", f"Bị loại: {len(rej)} đặc trưng · theo lý do: " + ", ".join(f"{k} {v}" for k, v in reasons.items()), ""]
    if not st_reg.empty:
        lines += ["### 1. Sức mạnh thật (`target_registry.csv`, module = strength)", "",
                  "Mục tiêu: điểm/trận ở phần còn lại của mùa. Δ MSE < 0 nghĩa là thêm đầu vào làm dự báo tốt hơn.", "",
                  "| Đầu vào | Trạng thái | Điều kiện | R² nền → R² mới | Δ MSE [CI 95 %] |", "|---|---|---|---|---|"]
        for _, r in st_reg.iterrows():
            r2 = f"{r.r2_base:.3f} → {r.r2_new:.3f}" if pd.notna(r.get("r2_base")) else ""
            dm = f"{_fmt(r.get('delta_mse'))} [{_fmt(r.get('ci_low'))}; {_fmt(r.get('ci_high'))}]" \
                if pd.notna(r.get("delta_mse")) else ""
            lines.append(f"| `{r.feature}` ({r.label}) | {r.status} | {r.condition} | {r2} | {dm} |")
        rec = rep["modules"]["strength"].get("recommended")
        if rec:
            lines += ["", f"Đề xuất cho mô hình Ridge của mô-đun 1: `{rec}` (hai đầu vào tốt nhất trên nguồn còn mới). "
                          "Mỗi đầu vào mới được kiểm định riêng lẻ so với 'điểm/trận'; khi ghép chung, chọn tổ hợp "
                          "cuối cùng trên dev."]
        lines.append("")
    if not sty_reg.empty:
        lines += ["### 2. Hồ sơ phong cách (`target_registry.csv`, module = style)", "",
                  "Dùng số liệu **sau trận** (bài mô tả). Mỗi chỉ số dùng **phần dư sau khi trừ Elo**.", "",
                  "| Chỉ số | Trạng thái | Elo giải thích | Ổn định mùa→mùa | Điều kiện / lý do |", "|---|---|---|---|---|"]
        for _, r in sty_reg.iterrows():
            r2 = f"{r.elo_r2:.0%}" if pd.notna(r.get("elo_r2")) else ""
            pe = f"{r.persistence:.2f}" if pd.notna(r.get("persistence")) else ""
            lines.append(f"| `{r.feature}` | {r.status} | {r2} | {pe} | {r.condition} |")
        ax = rep.get("style_axes", {})
        if ax.get("axes"):
            lines += ["", "Trục phong cách (độ ổn định giữa hai nửa dữ liệu, từng trục: "
                      + ", ".join(f"trục {i + 1} {v}" for i, v in enumerate(ax.get("stability_by_axis", [])))
                      + "; trục dưới ngưỡng không hiển thị):"]
            for a in ax["axes"]:
                lines.append(f"- Trục {a['axis']} ({a['explained']:.0%} phương sai): " +
                             ", ".join(f"{f} {w:+.2f}" for f, w in a["top"]))
        lines.append("")
    sch = rep["modules"].get("schedule", {}).get("evidence", {})
    if sch.get("partial_corr") is not None:
        lines += ["### 3. Độ khó lịch thi đấu", "",
                  f"Đầu vào: `home_elo`, `away_elo`, lợi thế sân nhà {rep['config_used']['schedule_home_adv']} Elo "
                  f"(hai cột này bị loại khỏi mô-đun 4a vì chưa có bài thi thử, nhưng được dùng cho mô-đun 1 và 3, "
                  f"nơi chúng đã được kiểm định riêng). "
                  f"Tương quan riêng phần độ khó – điểm (đã trừ sức mạnh bản thân): {sch['partial_corr']} "
                  f"[{sch['ci_low']}; {sch['ci_high']}] trên {sch['n_windows']} chuỗi {sch['horizon']} trận. "
                  f"Cùng sức mạnh: lịch dễ nhất 20% được {sch['points_easiest20']} điểm, khó nhất 20% được "
                  f"{sch['points_hardest20']} điểm.", ""]
    lu = rep["modules"].get("lineup", {})
    if lu.get("status") in ("READY", "READY_WITH_CONDITIONS"):
        ev = lu.get("evidence", {})
        lines += ["### 4b. Đội hình dự kiến (`player_matches.csv`)", "",
                  f"Cột bắt buộc có đủ: {', '.join(f'`{c}`' for c in lu.get('features', []))}. "
                  f"Các mùa có `starts`: {', '.join(s.replace('/20', '/') for s in ev.get('raw_seasons_with_starts', []))}. "
                  "Mục tiêu: `starts` (đá chính hay không) và `minutes`. Đầu vào chỉ được tính từ các trận **trước** "
                  "trận cần dự đoán (ví dụ số trận đá chính / số phút trong 5 trận gần nhất của chính câu lạc bộ). "
                  "`starts` trống (FPL chưa ghi, 2022/23 vòng 1–15) thì bỏ khỏi tập học, không coi là 0. "
                  "`element` không giữ nguyên giữa các mùa: ghép cầu thủ qua mùa bằng tên + câu lạc bộ. "
                  "Kiểm tra dữ liệu: `data/clean/player_matches_report.json`.", ""]
    return lines


def tv6_sections(rep: dict) -> list[str]:
    lines = ["## Hiển thị trên web", "",
             "| Mô-đun | Hiển thị? | Ghi chú cho người xem |", "|---|---|---|"]
    for mo in rep.get("modules", {}).values():
        show = {"READY": "Có", "READY_WITH_CONDITIONS": "Có, kèm ghi chú", "NOT_READY": "Không (ẩn hoặc 'đang cập nhật')"}
        lines.append(f"| {mo['name']} | {show[mo['status']]} | {'; '.join(mo.get('reasons', [])) or '—'} |")
    lines += ["", "Quy tắc ngôn từ: xác suất công bố trước trận lấy từ bên ngoài (các cột `odds_*`) chỉ được gọi là "
                  "**mốc tham chiếu bên ngoài**, chỉ xuất hiện trong phần so sánh độ chính xác, không hiển thị cho từng trận.", ""]
    return lines


def tv4_sections(reg: pd.DataFrame, sty_reg: pd.DataFrame) -> list[str]:
    """For the gate owner: what the gate cannot decide yet and where to extend it."""
    untested = reg[reg.role.eq("model_input") & reg.reason_codes.eq("I0")].feature.tolist()
    rc = reg.reason_codes.fillna("")
    found = reg[rc.str.startswith("IA") & reg.status.eq("conditional")].feature.tolist()
    lines = ["## Mở rộng cổng", "",
             f"**Sàng lọc tự động (IA)** đã thử {int(rc.str.startswith('IA').sum())} đầu vào chưa đăng ký. "
             f"Có ích rõ sau hiệu chỉnh Holm (đang *conditional*, chờ TV7 xác nhận trên dev): {', '.join(f'`{c}`' for c in found) or 'không có'}. "
             "Muốn cổng duyệt hẳn (approved), đăng ký chúng thành phép thử I trong `influence_tests` "
             "của `Readiness/config/readiness.json` (xem `screening_tests.csv`).", "",
             f"**{len(untested)} đặc trưng chưa có kiểm định nào (I0)** (không đủ điều kiện sàng lọc tự động): "
             + (", ".join(f"`{c}`" for c in untested) or "không có."), ""]
    rej = sty_reg[sty_reg.status.eq("rejected")] if not sty_reg.empty else sty_reg
    if not rej.empty:
        lines += ["**Chỉ số phong cách bị loại** (xem lại nếu có lý do bóng đá để giữ):", ""]
        lines += [f"- `{r.feature}`: {r.condition}" for r in rej.itertuples()] + [""]
    return lines


def tv1_sections(fresh: dict) -> list[str]:
    src = (fresh or {}).get("sources") or {}
    if not src:
        return []
    lines = ["## Độ mới của từng nguồn", "",
             f"So với trận đã đá mới nhất ({fresh.get('latest_played_match', '')}); cũ khi trễ quá {fresh.get('max_lag_days', 7)} ngày.", "",
             "| Nguồn | Dữ liệu cuối | Trễ (ngày) | Độ phủ mùa hiện tại | Trạng thái |", "|---|---|---|---|---|"]
    for name, s in src.items():
        label = "mốc tham chiếu bên ngoài" if name == "odds" else name
        lines.append(f"| {label} | {s.get('last_match_with_data', '')} | {s.get('lag_days', '')} | "
                     f"{s.get('current_season_coverage', 0):.0%} | "
                     f"{'⏹ đã tắt' if s.get('disabled') else '⛔ cũ' if s.get('stale') else '✅ mới'} |")
    return lines + [""]


def summary_md(rep: dict, reg: pd.DataFrame, tests: pd.DataFrame, st_tests: pd.DataFrame,
               previous: pd.DataFrame | None, people: dict) -> str:
    lines = ["# Báo cáo readiness: hệ thống Đánh giá đội bóng Ngoại hạng Anh", "",
             f"**Kết luận chung: {rep['verdict']}** · {rep['inputs']['n_matches']} trận, trận đã đá mới nhất "
             f"{rep['inputs']['latest_played_match']}, HF revision `{str(rep['inputs']['hf_revision'])[:7]}`, "
             f"features.csv `{rep['inputs']['features_sha256'][:12]}…` · tạo lúc {rep['created_at']}", "",
             "## 1. Trạng thái từng mô-đun", ""] + module_board(rep) + [""]
    lines += ["## 2. Ai cần làm gì", "", "| Thành viên | Chặn | Cần làm | Thông tin | Mô-đun đang chờ người này |",
              "|---|---|---|---|---|"]
    for p in people:
        c = rep["issues_by_owner"].get(p, {})
        wait = [mo["name"] for mo in rep["modules"].values() if p in mo.get("waiting_on", [])]
        lines.append(f"| {p} ({people[p]}) | {c.get('BLOCK', 0)} | {c.get('WARN', 0)} | {c.get('INFO', 0)} | "
                     f"{', '.join(wait) or '—'} |")
    lines += ["", "Chi tiết từng người: `ISSUES_<người>.md`. Giải thích mọi mã: `GIAI_THICH_MA.md`.", "",
              "## 3. Lỗi chặn", ""]
    lines += [f"- **{b['code']}** {b['detail']}" for b in rep["blocking"]] or ["Không có."]
    lines += ["", "## 4. Nhận định trận: mức đóng góp của từng nhóm đặc trưng", "",
              "Rolling-origin trên các mùa train + dev, CI 95 % bootstrap theo vòng đấu. Δ < 0: thêm nhóm làm mô hình tốt hơn.", "",
              "| Test | Nhóm | Trận | Δ H/D/A | CI 95 % | Δ số bàn | CI 95 % | Holm p (H/D/A) |", "|---|---|---|---|---|---|---|---|"]
    for _, t in tests.dropna(subset=["delta_hda"]).iterrows():
        lines.append(f"| {t.test_id} | {t['name']} | {int(t.n_matches)} | {_fmt(t.delta_hda)} | [{_fmt(t.ci_low_hda)}; "
                     f"{_fmt(t.ci_high_hda)}] | {_fmt(t.delta_goals)} | [{_fmt(t.ci_low_goals)}; {_fmt(t.ci_high_goals)}] | "
                     f"{t.p_holm_hda:.3f} |")
    if not st_tests.empty:
        lines += ["", "## 5. Sức mạnh thật: đầu vào nào dự báo tốt phần còn lại của mùa", "",
                  "| Test | Đầu vào thêm vào 'điểm/trận' | Dòng | Mùa đánh giá | R² nền → mới | Δ MSE | CI 95 % | Kết luận |",
                  "|---|---|---|---|---|---|---|---|"]
        for _, t in st_tests.iterrows():
            if pd.isna(t.get("delta_mse")):
                lines.append(f"| {t.test_id} | {t['name']} | | | | | | {t.note} |")
                continue
            lines.append(f"| {t.test_id} | {t['name']} | {int(t.n_rows)} | {t.eval_seasons} | {t.r2_base:.3f} → "
                         f"{t.r2_new:.3f} | {_fmt(t.delta_mse)} | [{_fmt(t.ci_low)}; {_fmt(t.ci_high)}] | {t.outcome} |")
    ax = rep.get("style_axes", {})
    lines += ["", "## 6. Hồ sơ phong cách", "",
              f"Chỉ số đạt: {', '.join(rep['modules']['style'].get('features', [])) or 'không có'}."]
    if ax.get("axes"):
        lines += ["Trục phong cách (ổn định từng trục: " + ", ".join(
            f"trục {i + 1} {v}" for i, v in enumerate(ax.get("stability_by_axis", []))) + "):"] + [
            f"- Trục {a['axis']} ({a['explained']:.0%}): " + ", ".join(f"{f} {w:+.2f}" for f, w in a["top"]) for a in ax["axes"]]
    ec = rep.get("elo_calibration", {})
    if ec:
        lines += ["", "## 7. Elo so với kết quả thật", "",
                  f"Kỳ vọng trung bình {ec['overall_expected']}, thực tế {ec['overall_actual']}; lệch lớn nhất "
                  f"{ec['max_gap']} ({ec['worst_bin']})."]
    t = rep["targets"]
    lines += ["", "## 8. Tính chất của mục tiêu (train + dev)", "",
              f"- Tỉ lệ nhãn: H {t['label_share']['H']:.1%} · D {t['label_share']['D']:.1%} · A {t['label_share']['A']:.1%}",
              f"- Bàn thắng trung bình: nhà {t['goals_mean']['home']} · khách {t['goals_mean']['away']}",
              "- Mùa lệch lợi thế sân nhà: " + (", ".join(f"{r['season']} ({r['home_win']:.1%}, z = {r['z']})"
                                                       for r in t["home_win_regimes"]) or "không có")]
    if previous is not None:
        old = previous.set_index("feature").status
        new = reg.set_index("feature").status
        changed = [(c, old[c], new[c]) for c in new.index if c in old.index and old[c] != new[c]]
        lines += ["", "## 9. Thay đổi so với lần chạy trước", ""]
        lines += [f"- `{c}`: {a} → {b}" for c, a, b in changed] or ["Không có đặc trưng nào đổi trạng thái."]
    return "\n".join(lines) + "\n"


def glossary_md(cfg: dict) -> str:
    lines = ["# Giải thích các mã của cổng readiness", "",
             "Mỗi mã có một người sửa (`owner`), người cần biết (`notify`), mô-đun bị ảnh hưởng, việc cần làm và "
             "dấu hiệu xong. Bảng sinh tự động từ `Readiness/config/readiness.json`.", "",
             "| Mã | Vấn đề | Người sửa | Cần biết | Mô-đun | Việc cần làm | Xong khi |", "|---|---|---|---|---|---|---|"]
    names = {k: v["name"] for k, v in cfg["modules"].items()}
    for code, o in cfg["issue_owners"].items():
        mods = "tất cả" if "all" in o.get("modules", []) else ", ".join(names.get(m, m) for m in o.get("modules", []))
        lines.append(f"| {code} | {o.get('title', '')} | {o['owner']} | {', '.join(o.get('notify', [])) or '—'} | "
                     f"{mods or '—'} | {o.get('action', '')} | {o.get('done_when', '')} |")
    lines += ["", "## Mã lý do trong registry", "",
              "| Mã | Nghĩa |", "|---|---|",
              "| I1–I13 | Kiểm định đóng góp cho nhận định trận (rolling-origin, CI 95 %) |",
              "| P1–P6 | Kiểm định đóng góp cho mô-đun Sức mạnh thật |",
              "| I0 | Chưa có kiểm định đóng góp: chưa được dùng |",
              "| IA, IA1… | Sàng lọc tự động đầu vào chưa đăng ký (cùng phép thử như I, hiệu chỉnh Holm); có ích thì "
              "tối đa *conditional* (thử trên dev), không thì bị loại |",
              "| T1 | Thông tin chỉ có sau trận: không được làm đầu vào dự đoán |",
              "| T3 | Mốc tham chiếu bên ngoài: chỉ để so sánh độ chính xác, không đưa vào mô hình |",
              "| Q0 | Cột chữ, đã có dạng số tương ứng |",
              "| Q1 | Thiếu nhiều ở các mùa cũ: chỉ học từ mùa có dữ liệu |",
              "| Q5 | Quá ít dữ liệu |",
              "| Q6 | Nguồn đang cũ |",
              "| Q7 | Cột chỉ dùng để gắn cờ độ tin cậy |",
              "| S1 | Phân phối trôi |",
              "| S3 | Nguồn đổi cách đo |",
              "| R1 | Gần trùng một cột khác |",
              "| ST1 | Chỉ số phong cách không ổn định giữa các mùa |",
              "| SP | Chỉ số chủ yếu đo sức mạnh: dùng phần dư sau khi trừ Elo |",
              "", "## Trạng thái mô-đun", "",
              "| Trạng thái | Nghĩa với web (TV6) |", "|---|---|",
              "| READY | Hiển thị bình thường |",
              "| READY_WITH_CONDITIONS | Hiển thị kèm ghi chú điều kiện |",
              "| NOT_READY | Ẩn hoặc ghi 'đang cập nhật' |"]
    return "\n".join(lines) + "\n"
