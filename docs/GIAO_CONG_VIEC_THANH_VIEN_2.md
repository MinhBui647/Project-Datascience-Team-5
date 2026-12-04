# GIAO CÔNG VIỆC – THÀNH VIÊN 2 (Tích hợp & làm sạch dữ liệu)

> **Mục tiêu trong 1 ngày:** khâu tích hợp công bố một **hợp đồng dữ liệu** mà EDA (TV4) và Training (TV7) đọc tự động được. Đây là phần việc của TV2 trong thiết kế [THIET_KE_EDA_DATA_READINESS.md](THIET_KE_EDA_DATA_READINESS.md) (mục 6).
>
> **Code trong tài liệu này đã được chạy thử** ngày 26/11/2026 trên một bản sao của `Data integration and preprocessing/` và `data/`, toàn bộ pipeline chạy offline:
> - `matches.csv` và `cleaned.csv` trùng từng byte với bản cũ.
> - `features.csv` chỉ lệch nhiễu số thực 2e-16 (giống mọi lần chạy lại).
> - QA vẫn 124/124.
> - Các chốt chặn bắt lỗi đúng như mô tả ở Bước 6.

> ### ✅ Trạng thái 26/11/2026: Bước 0–8 đã làm xong trên repo thật (nhánh `Data_itegration`, commit local)
> | Bước | Kết quả kiểm tra |
> |---|---|
> | 0 | Commit riêng phần việc dở (`ec97cfd`), sao lưu `data/clean_backup_20261126` |
> | 1–4 | `contract.py`, `config/data_contract.json` (57 miền giá trị, trùng 100% hằng số cũ), 3 chỗ sửa `clean.py`, `run_prepare.py` có giai đoạn 7 |
> | 5 offline (`--now 2026-10-27T17:31`) | So với bản sao lưu: `matches.csv`, `cleaned.csv` trùng từng byte; `features.csv` lệch ≤ 2,2e-16, cùng mẫu ô trống; `cleaning_log.csv` cùng 2.063 dòng, chỉ thêm cột `action` |
> | 5 online (crawler revision `67ed455`) | exit 0, 9.900 trận, QA 124/124, kiểm tra rò rỉ đạt; Understat `STALE` (31/10, trễ 23 ngày, phủ 88/110 trận); 7/7 file khớp SHA256 trong manifest; chạy lại lần 2 cho cùng SHA256 |
> | 6 | Test 1, Test 2 cho đúng kết quả. Thêm: thiếu mô tả cột → `main()` trả `False`, không ghi đè file nào; thiếu `data_contract.json` → dừng với hướng dẫn |
> | 7–8 | `docs/CHANGELOG_SCHEMA.md`, `docs/data_requests.csv` (UTF-8 có BOM, 7 yêu cầu) |
> | Không ảnh hưởng | EDA chỉ đọc `matches.csv`, `features.csv`; notebook Training chỉ tải `features_report.json`, không đọc khóa bên trong; danh sách cột `features.csv` không đổi |
>
> **Còn lại cho TV2:** Bước 10 (`python upload.py` lên HF, `git push`) và Bước 11 (gửi tin bàn giao). Bước 9 chưa làm (chờ TV4, TV7 đồng ý).
>
> **30/11/2026:** đã thêm Bước 12 (giai đoạn 8 `readiness_feedback.py`: TV2 thấy ngay việc cổng EDA giao) và `run_all.py` chạy cả chuỗi. Việc mới: DR-008, DR-009.
>
> **Lưu ý môi trường:** Python mặc định trên máy chưa có pandas. Chạy `pip install -r requirements.txt` ở gốc dự án một lần trước khi chạy pipeline.

---

## 0. Tóm tắt: làm xong thì có gì

| # | Sản phẩm | Ai dùng | Để làm gì |
|---|---|---|---|
| 1 | `Data integration and preprocessing/contract.py` (mới, giai đoạn 7 của pipeline) | TV2 | sinh 3 thứ bên dưới mỗi lần chạy `run_prepare.py` |
| 2 | `data/clean/feature_spec.csv` | TV4, TV7 | từ điển dữ liệu dạng bảng: mỗi cột một dòng, có `timing`, `group`, `source`, `model_input_allowed`, `first_valid_season`, `missing_played`, `schema_version`. Sửa tận gốc lỗi `KeyError 'window_n5'` của EDA |
| 3 | `data/clean/source_freshness.json` | TV4, TV7 | ngày dữ liệu mới nhất của từng nguồn. Ví dụ thật: Understat dừng ở 31/10, trễ 23 ngày → `stale: true` |
| 4 | Khối `outputs` trong `data/clean/source_manifest.json` | TV4, TV7 | SHA256, số dòng, số cột của mọi file công bố, để EDA và Training kiểm tra đúng bản dữ liệu |
| 5 | `config/data_contract.json` (mới) | TV2, TV4 | miền giá trị và ngưỡng làm sạch dùng chung, thay cho hằng số viết cứng trong `clean.py` |
| 6 | Cột `action` trong `data/clean/cleaning_log.csv` | TV4 | phân biệt giá trị bị xóa (`nulled`), được điền (`imputed`), được sửa (`corrected`), bị bỏ dòng (`dropped_row`) |
| 7 | `docs/CHANGELOG_SCHEMA.md` (mới) | cả nhóm | lịch sử thay đổi cột |
| 8 | `docs/data_requests.csv` (mới) | TV2 ↔ TV4 | sổ yêu cầu EDA → TV2, có sẵn câu trả lời của TV2 cho DR-001…DR-007 |

## Lịch làm trong ngày (gợi ý)

| Thời lượng | Bước |
|---|---|
| 15 phút | Bước 0 – chuẩn bị, sao lưu |
| 60 phút | Bước 1–4 – thêm code |
| 30 phút | Bước 5 – chạy pipeline, kiểm tra đầu ra |
| 15 phút | Bước 6 – thử chốt chặn |
| 45 phút | Bước 7–8 – changelog, sổ yêu cầu |
| 20 phút | Bước 10 – upload Hugging Face, commit |
| 15 phút | Bước 11 – bàn giao cho TV4, TV7 |
| *(30 phút, chỉ khi còn thời gian)* | Bước 9 – đặc trưng `no_crowd` (tùy chọn) |

Tổng khoảng 3,5 giờ cho phần bắt buộc.

---

## Bước 0. Chuẩn bị (15 phút)

Mở PowerShell ở thư mục gốc dự án (`...\KHDL\Project`).

```powershell
# 1) Xem trạng thái: clean.py, run_prepare.py, update_current_season.py đang có thay đổi chưa commit
git status --short

# 2) Commit phần việc đang dở trước (pull_from_crawler, source_manifest...) để tách riêng với việc hôm nay
git add "Data integration and preprocessing/update_current_season.py" "Data integration and preprocessing/clean.py" "Data integration and preprocessing/run_prepare.py" "Data integration and preprocessing/DATA_DICTIONARY.md"
git commit -m "Integration: pull current season from crawler output on HF, write source_manifest"

# 3) Sao lưu dữ liệu sạch hiện tại (data/ không nằm trong Git)
Copy-Item -Recurse data\clean data\clean_backup_20261126
```

> Trước khi commit ở bước 2, mở `git diff` xem lại một lượt cho chắc đó đúng là các thay đổi của bạn.

---

## Bước 1. Tạo `contract.py` (20 phút)

Tạo file mới `Data integration and preprocessing/contract.py` và chép **nguyên văn** đoạn dưới.

```python
"""Stage 7: data contract published by Integration (TV2) for EDA readiness (TV4) and Training (TV7).

Writes into data/clean/:
  feature_spec.csv      one row per column of matches.csv and features.csv (machine-readable DATA_DICTIONARY)
  source_freshness.json last date each source has data for, lag versus the latest played match
  source_manifest.json  + block "outputs": SHA256 / rows / columns of every published file
  qa_report.json, features_report.json  + key "schema_version"

Run alone:        python contract.py
Create contract:  python contract.py --init-contract   (writes config/data_contract.json from clean.py constants)
"""
import hashlib
import json
import sys
from datetime import datetime, timezone

import pandas as pd

import data_dictionary as dd
from integrate import HERE, OUT_DIR

CONTRACT_FILE = HERE.parent / "config" / "data_contract.json"
SPEC_FILE = OUT_DIR / "feature_spec.csv"
FRESHNESS_FILE = OUT_DIR / "source_freshness.json"
MANIFEST_FILE = OUT_DIR / "source_manifest.json"

TIMING = {dd.ID: "id", dd.PRE: "pre_match", dd.LATE: "late", dd.POST: "post_match",
          dd.TARGET: "target", dd.FLAG: "flag"}
MODEL_INPUT_TIMINGS = {"pre_match", "late"}

# source -> (description, function(matches) -> boolean Series "this played match has data from the source")
SOURCES = {
    "football_data": ("kết quả, cú sút, kèo (football-data.co.uk)",
                      lambda m: m.result.notna() & ~m.provisional.astype(str).str.lower().eq("true")),
    "understat": ("xG (Understat)", lambda m: m.home_xg.notna()),
    "fotmob": ("thống kê trận (FotMob)", lambda m: m.home_possession.notna()),
    "odds": ("kèo trung bình thị trường (football-data)",
             lambda m: m[[c for c in m.columns if c.endswith("_odds")]].notna().any(axis=1)),
}

# feature-name pattern -> (group, source); first match wins, so specific patterns come first
GROUPS = [
    (("xg_n5", "xg5", "xga5"), "xg_form", "understat"),
    (("fm_n5", "possession5", "pass_accuracy5", "big_chances", "box_", "xgot"), "fotmob_form", "fotmob"),
    (("odds_",), "odds", "odds"),
    (("elo",), "elo", "football_data"),
    (("h2h_",), "head_to_head", "football_data"),
    (("position", "ppg", "_played", "_pg"), "table", "football_data"),
    (("rest_days", "form_age_days", "promoted", "window_n5"), "schedule", "football_data"),
    (("league_home_adv", "no_crowd"), "league_context", "football_data"),
    (("form", "wins5", "draws5", "losses5", "points5", "goals_for5", "goals_against5", "shots_on_target5",
      "perf_vs_elo5"), "form", "football_data"),
]


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_contract():
    if not CONTRACT_FILE.exists():
        raise SystemExit(f"missing {CONTRACT_FILE}: run 'python contract.py --init-contract' once")
    return json.loads(CONTRACT_FILE.read_text(encoding="utf-8"))


def init_contract():
    """One-off: export the constants hard-coded in clean.py / validate.py into config/data_contract.json."""
    import clean
    import validate
    if CONTRACT_FILE.exists():
        print(f"{CONTRACT_FILE} already exists, not overwritten")
        return
    contract = {
        "schema_version": 1,
        "ranges": {c: list(v) for c, v in clean.RANGES.items()},
        "possession_tolerance": clean.POSSESSION_TOLERANCE,
        "fotmob_min_season_coverage": clean.FM_MIN_SEASON_COVERAGE,
        "referee_min_matches": clean.REFEREE_MIN_MATCHES,
        "closed_doors": [str(d.date()) for d in clean.CLOSED_DOORS],
        "season_matches": clean.SEASON_MATCHES,
        "known_short_seasons": sorted(validate.KNOWN_INCOMPLETE),
        "freshness_max_lag_days": 7,
    }
    CONTRACT_FILE.parent.mkdir(parents=True, exist_ok=True)
    CONTRACT_FILE.write_text(json.dumps(contract, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"created {CONTRACT_FILE} ({len(contract['ranges'])} value ranges)")


def group_of(column):
    for patterns, group, source in GROUPS:
        if any(p in column for p in patterns):
            return group, source
    return "other", ""


def build_spec(m, f, schema_version):
    match_spec = dd.expand(dd.MATCH_COLUMNS)
    feat_spec = {**{c: (v[0], v[1], v[3]) for c, v in match_spec.items()}, **dd.expand(dd.FEATURE_COLUMNS)}
    feature_cols = set(dd.expand(dd.FEATURE_COLUMNS))
    rows, missing = [], []
    for file, df, spec in [("matches.csv", m, match_spec), ("features.csv", f, feat_spec)]:
        played = df[df.status == "played"]
        for col in df.columns:
            if col not in spec:
                missing.append(f"{file}:{col}")
                continue
            d = spec[col]
            timing = TIMING.get(d[3] if file == "matches.csv" else d[2], "unknown")
            source = d[2] if file == "matches.csv" else ""
            group = ""
            if file == "features.csv" and col in feature_cols:
                group, source = group_of(col)
            filled = df.loc[df[col].notna(), "season"]
            rows.append({
                "file": file, "column": col, "dtype": dd.type_name(df[col]),
                "description": d[0], "domain": d[1], "group": group, "source": source, "timing": timing,
                "model_input_allowed": file == "features.csv" and col in feature_cols and timing in MODEL_INPUT_TIMINGS,
                "first_valid_season": filled.min() if len(filled) else "",
                "missing_played": round(float(played[col].isna().mean()), 4) if len(played) else None,
                "schema_version": schema_version,
            })
    return pd.DataFrame(rows), missing


def check_schema_change(spec, schema_version):
    """Adding / removing a column without bumping schema_version is an error: EDA must re-approve."""
    if not SPEC_FILE.exists():
        return None
    old = pd.read_csv(SPEC_FILE)
    old_version = int(old.schema_version.iloc[0]) if len(old) else 0
    key = lambda d: set(zip(d.file, d.column))
    added, removed = sorted(key(spec) - key(old)), sorted(key(old) - key(spec))
    if (added or removed) and schema_version <= old_version:
        return (f"columns changed (added {added}, removed {removed}) but schema_version is still {schema_version}: "
                f"bump schema_version in {CONTRACT_FILE.name} and log it in docs/CHANGELOG_SCHEMA.md")
    return None


def build_freshness(m, max_lag):
    played = m[m.status == "played"].copy()
    played["d"] = pd.to_datetime(played.date)
    latest = played.d.max()
    current = played[played.season == played.season.max()]
    out = {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
           "latest_played_match": str(latest.date()), "current_season": str(played.season.max()),
           "max_lag_days": max_lag, "sources": {}}
    for name, (desc, has) in SOURCES.items():
        mask = has(played)
        last = played.loc[mask, "d"].max()
        lag = int((latest - last).days) if pd.notna(last) else None
        out["sources"][name] = {
            "description": desc,
            "last_match_with_data": str(last.date()) if pd.notna(last) else None,
            "lag_days": lag,
            "stale": lag is None or lag > max_lag,
            "current_season_coverage": round(float(has(current).mean()), 4) if len(current) else None,
        }
    up = m[m.status == "upcoming"]
    out["upcoming_matches"] = len(up)
    return out


def file_entry(path):
    entry = {"sha256": sha256_file(path), "bytes": path.stat().st_size}
    if path.suffix == ".csv":
        df = pd.read_csv(path, low_memory=False)
        entry.update(rows=len(df), columns=df.shape[1])
    return entry


def add_key(path, key, value):
    data = json.loads(path.read_text(encoding="utf-8"))
    data[key] = value
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2, default=str), encoding="utf-8")


def main():
    print("\n== Stage 7: data contract")
    contract = load_contract()
    version = int(contract["schema_version"])
    m = pd.read_csv(OUT_DIR / "matches.csv", low_memory=False)
    f = pd.read_csv(OUT_DIR / "features.csv", low_memory=False)
    errors = []

    spec, missing = build_spec(m, f, version)
    if missing:
        errors.append(f"no description in data_dictionary.py for: {missing}")
    change = check_schema_change(spec, version)
    if change:
        errors.append(change)
    other = spec[(spec.file == "features.csv") & spec.model_input_allowed & (spec.group == "other")]
    if len(other):
        errors.append(f"features without a group (extend GROUPS in contract.py): {other.column.tolist()}")
    if errors:  # keep the previous spec so the next run still detects the change
        for e in errors:
            print(f"  FAILED : {e}")
        return False
    spec.to_csv(SPEC_FILE, index=False, encoding="utf-8")

    fresh = build_freshness(m, int(contract.get("freshness_max_lag_days", 7)))
    FRESHNESS_FILE.write_text(json.dumps(fresh, ensure_ascii=False, indent=2), encoding="utf-8")

    for name in ["qa_report.json", "features_report.json"]:
        add_key(OUT_DIR / name, "schema_version", version)

    published = ["matches.csv", "features.csv", "feature_spec.csv", "source_freshness.json",
                 "qa_report.json", "features_report.json", "cleaning_log.csv"]
    outputs = {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
               "schema_version": version, "contract_sha256": sha256_file(CONTRACT_FILE),
               "files": {n: file_entry(OUT_DIR / n) for n in published if (OUT_DIR / n).exists()}}
    manifest = json.loads(MANIFEST_FILE.read_text(encoding="utf-8")) if MANIFEST_FILE.exists() else {}
    manifest["outputs"] = outputs
    MANIFEST_FILE.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    n_inputs = int(spec[spec.file == "features.csv"].model_input_allowed.sum())
    print(f"feature_spec.csv    : {len(spec)} columns ({n_inputs} allowed as model inputs), schema v{version}")
    for name, s in fresh["sources"].items():
        flag = "STALE" if s["stale"] else "ok"
        print(f"freshness {name:13s}: {s['last_match_with_data']} (lag {s['lag_days']} days) {flag}")
    print(f"manifest outputs    : {len(outputs['files'])} files, features.csv sha256 "
          f"{outputs['files']['features.csv']['sha256'][:12]}...")
    return True


if __name__ == "__main__":
    if "--init-contract" in sys.argv:
        init_contract()
    else:
        sys.exit(0 if main() else 1)
```

**Giải thích ngắn từng phần:**
- **`build_spec`** đọc trực tiếp `MATCH_COLUMNS` và `FEATURE_COLUMNS` trong `data_dictionary.py`, nên mô tả cột chỉ nằm ở **một nơi**.
- **`model_input_allowed`** chỉ là `True` với cột thuộc `FEATURE_COLUMNS` có thời điểm "Trước trận" hoặc "Sát giờ". Kết quả là đúng 98 cột, khớp 98 đặc trưng.
- **`check_schema_change`** báo lỗi khi thêm hoặc bớt cột mà quên tăng `schema_version`. Mục đích là buộc EDA duyệt lại.
- **`build_freshness`** so ngày cuối cùng mỗi nguồn có dữ liệu với trận đã đá gần nhất. Nó **không** dùng ngày hôm nay, để không báo động giả trong tuần nghỉ FIFA.
- **`main`** dừng mà không ghi đè `feature_spec.csv` khi có lỗi, để lần chạy sau vẫn phát hiện được thay đổi.
- Thông báo in ra đều là tiếng Anh, vì console Windows mặc định (cp1252) bị lỗi `UnicodeEncodeError` khi in tiếng Việt. Nội dung tiếng Việt chỉ nằm trong file đầu ra (UTF-8).

---

## Bước 2. Tạo `config/data_contract.json` (5 phút)

Chạy **một lần**. Lệnh này xuất các hằng số đang viết cứng trong `clean.py` và `validate.py` ra file JSON, nên giá trị giữ nguyên 100%.

```powershell
cd "Data integration and preprocessing"
python contract.py --init-contract
# created ...\Project\config\data_contract.json (57 value ranges)
```

Nội dung (rút gọn):

```json
{
  "schema_version": 1,
  "ranges": { "home_goals": [0, 20], "home_possession": [10, 90], "...": "57 cột" },
  "possession_tolerance": 2,
  "fotmob_min_season_coverage": 0.5,
  "referee_min_matches": 5,
  "closed_doors": ["2020-06-17", "2021-05-23"],
  "season_matches": 380,
  "known_short_seasons": ["2003/04", "2004/05"],
  "freshness_max_lag_days": 7
}
```

> **Quy tắc từ nay:** muốn đổi ngưỡng làm sạch thì sửa file JSON này (và báo TV4), **không** sửa hằng số trong `clean.py`. File nằm ở `config/` gốc dự án và **được commit vào Git**, khác với `data/`.

---

## Bước 3. Sửa `clean.py` (15 phút): 3 chỗ nhỏ

Dùng chức năng tìm/thay trong VS Code. **Không chép đè cả file**, vì file gốc xuống dòng kiểu CRLF và đang có thay đổi của bạn.

**3a. Dòng import** (khoảng dòng 7). Thêm `HERE`:

```python
# trước
from integrate import CURRENT_SEASON, FM_COLUMNS, FM_FLOAT, OUT_DIR
# sau
from integrate import CURRENT_SEASON, FM_COLUMNS, FM_FLOAT, HERE, OUT_DIR
```

**3b. Đọc hợp đồng.** Chèn đoạn này **ngay trước** dòng `FLOAT_COLUMNS = {"home_xg", "away_xg"} | ...`, tức là sau dấu `}` đóng `RANGES`:

```python
# ---- data contract shared with EDA: config/data_contract.json overrides the constants above (they stay as fallback)
CONTRACT_FILE = HERE.parent / "config" / "data_contract.json"
if CONTRACT_FILE.exists():
    _contract = json.loads(CONTRACT_FILE.read_text(encoding="utf-8"))
    RANGES = {col: tuple(rng) for col, rng in _contract["ranges"].items()}
    POSSESSION_TOLERANCE = _contract.get("possession_tolerance", POSSESSION_TOLERANCE)
    FM_MIN_SEASON_COVERAGE = _contract.get("fotmob_min_season_coverage", FM_MIN_SEASON_COVERAGE)
    REFEREE_MIN_MATCHES = _contract.get("referee_min_matches", REFEREE_MIN_MATCHES)
    CLOSED_DOORS = tuple(pd.Timestamp(d) for d in _contract.get("closed_doors", CLOSED_DOORS))

```

`validate.py` đang `from clean import RANGES` nên cũng tự dùng ngưỡng mới, không cần sửa.

**3c. Cột `action` trong `cleaning_log.csv`.** Trong `main()`, tìm dòng tạo `log_df` và chèn 3 dòng ngay sau nó:

```python
    log_df = pd.DataFrame(log, columns=["match_id", "column", "old_value", "new_value", "rule", "reason"])
    # action lets EDA tell measured values from values the pipeline removed or filled in
    log_df["action"] = np.select([log_df.rule.eq("R1"), log_df.rule.eq("R9"), log_df.new_value.isna()],
                                 ["dropped_row", "imputed", "nulled"], default="corrected")
    log_df.to_csv(OUT_DIR / "cleaning_log.csv", index=False)
```

Kết quả thật trên dữ liệu hiện tại: R12 → 1.602 `nulled`, R9 → 441 `imputed`, R6 → 10 `nulled`, R7 → 6 `corrected`, R3 → 2 `nulled`, R11 → 2 `nulled`.

---

## Bước 4. Nối vào `run_prepare.py` (5 phút)

```python
import sys

import contract                      # <-- thêm
import data_dictionary
import features
import update_current_season
import validate


def main():
    update_current_season.main()   # reads --offline / --rebuild / --from-api / --now from the command line
    print("\n== Stage 5: features")
    features.main()
    print("\n== Stage 6: quality checks")
    ok = validate.main()
    data_dictionary.main()
    ok = contract.main() and ok   # <-- thêm: stage 7: feature_spec, source_freshness, manifest outputs
    return ok
```

`contract.main()` chạy **sau** `data_dictionary.main()`. Vì vậy nếu thiếu mô tả cột, `data_dictionary.py` đã dừng trước với `ValueError: no description for column ...`. Đây là chốt chặn đầu tiên và đã có sẵn.

---

## Bước 5. Chạy và kiểm tra đầu ra (30 phút)

### 5.1 Chạy pipeline thật (online, kéo dữ liệu mới nhất từ crawler trên HF)

```powershell
cd "Data integration and preprocessing"
python run_prepare.py
```

Cuối log phải có (số liệu có thể khác chút theo ngày):

```text
== Stage 6: quality checks
QA: 124/124 checks passed
...
DATA_DICTIONARY.md: 106 + 98 column descriptions

== Stage 7: data contract
feature_spec.csv    : 219 columns (98 allowed as model inputs), schema v1
freshness football_data: 2026-11-23 (lag 0 days) ok
freshness understat    : 2026-10-31 (lag 23 days) STALE     <-- đúng: Understat đang hỏng
freshness fotmob       : 2026-11-23 (lag 0 days) ok
freshness odds         : 2026-11-23 (lag 0 days) ok
manifest outputs    : 7 files, features.csv sha256 ...
```

> `STALE` **không** làm pipeline dừng: đó là thông tin cho EDA và cổng dự đoán xử lý (tắt nhóm xG, dùng mô hình dự phòng). Pipeline chỉ dừng (exit 1) khi QA trượt hoặc hợp đồng sai.

> ⚠️ **Đừng chạy `--offline` với ngày hôm nay** khi dữ liệu thô trên máy đã cũ. Pipeline sẽ coi các trận đã đá nhưng chưa có kết quả là trận "sắp đá" (lần thử ra hàng chục dòng upcoming từ 08/11 đến 23/11). Khi cần chạy offline để thử, cố định thời điểm bằng ngày của dữ liệu thô:
> `python run_prepare.py --offline --now 2026-10-27T17:21`

### 5.2 Kiểm tra nhanh các file mới

Chạy ở thư mục `Data integration and preprocessing`:

```powershell
python -c "import json, hashlib; from pathlib import Path; d = Path('../data/clean'); man = json.loads((d / 'source_manifest.json').read_text(encoding='utf-8'))['outputs']; [print(n.ljust(22), 'OK' if hashlib.sha256((d / n).read_bytes()).hexdigest() == e['sha256'] else 'LECH', e.get('rows', '-')) for n, e in man['files'].items()]"
```

Kết quả mong đợi: 7 dòng đều `OK` (`matches.csv`, `features.csv`, `feature_spec.csv`, `source_freshness.json`, `qa_report.json`, `features_report.json`, `cleaning_log.csv`).

```powershell
python -c "import pandas as pd; s = pd.read_csv('../data/clean/feature_spec.csv'); f = s[s.file == 'features.csv']; print(f[f.model_input_allowed].groupby(['group', 'source']).size())"
```

Kết quả mong đợi (tổng 98):

```text
elo             football_data     9
fotmob_form     fotmob           28
form            football_data    26
head_to_head    football_data     3
league_context  football_data     1
odds            odds              3
schedule        football_data     8
table           football_data    12
xg_form         understat         8
```

### 5.3 Chứng minh dữ liệu không đổi

So với bản sao lưu ở Bước 0:

```powershell
python -c "import pandas as pd, numpy as np; a = pd.read_csv('../data/clean/features.csv', low_memory=False); b = pd.read_csv('../data/clean_backup_20261126/features.csv', low_memory=False); print(a.shape, b.shape, list(a.columns) == list(b.columns))"
```

Nếu chạy online, số dòng sẽ **tăng** (có trận mới từ crawler, ví dụ 9.870 → 9.900). Như vậy là đúng. Danh sách cột phải giống hệt nhau (`True`).

---

## Bước 6. Thử chốt chặn (15 phút, không làm hỏng dữ liệu)

Chạy ở thư mục `Data integration and preprocessing`:

```powershell
python -W ignore -c "import pandas as pd, contract as c; m = pd.read_csv(c.OUT_DIR / 'matches.csv', low_memory=False); f = pd.read_csv(c.OUT_DIR / 'features.csv', low_memory=False); print('Test 1:', c.build_spec(m, f.assign(cot_thu=1), 1)[1]); print('Test 2:', c.check_schema_change(c.build_spec(m, f.drop(columns=['elo_diff']), 1)[0], 1))"
```

Kết quả mong đợi (đã chạy thử):

```text
Test 1: ['features.csv:cot_thu']
Test 2: columns changed (added [], removed [('features.csv', 'elo_diff')]) but schema_version is still 1: bump schema_version in data_contract.json and log it in docs/CHANGELOG_SCHEMA.md
```

- **Test 1:** một cột không có mô tả bị phát hiện, đúng lỗi mà EDA từng gặp với `window_n5`.
- **Test 2:** bỏ một cột mà không tăng phiên bản thì bị chặn.

Chụp màn hình hai kết quả này để đưa vào báo cáo: đây là bằng chứng "kiểm thử hợp đồng" cho người chấm.

---

## Bước 7. Tạo `docs/CHANGELOG_SCHEMA.md` (10 phút)

```markdown
# Lịch sử thay đổi schema dữ liệu (TV2)

Quy tắc: thêm / bớt / đổi tên / đổi định nghĩa cột trong `matches.csv` hoặc `features.csv`
→ tăng `schema_version` trong `config/data_contract.json` → ghi một mục ở đây → báo TV4 chạy lại EDA readiness.

| schema_version | Ngày | Thay đổi | Lý do / yêu cầu | Ảnh hưởng |
|---|---|---|---|---|
| 1 | 2026-11-26 | Mốc đầu tiên: matches.csv 106 cột, features.csv 113 cột (98 đặc trưng). Công bố `feature_spec.csv`, `source_freshness.json`, khối `outputs` trong `source_manifest.json`, cột `action` trong `cleaning_log.csv`, `config/data_contract.json` | DR-001; thiết kế EDA Data Readiness | Không đổi giá trị dữ liệu |
```

(Nếu làm Bước 9 thì thêm dòng `2`.)

---

## Bước 8. Tạo sổ yêu cầu `docs/data_requests.csv` (35 phút)

Đây là câu trả lời chính thức của TV2 cho các vấn đề EDA đã phát hiện. Lưu thành file CSV, mã hóa UTF-8. Trong VS Code: *Save with Encoding → UTF-8 with BOM*, để Excel đọc đúng tiếng Việt.

```csv
request_id,type,check_code,severity,columns,n_rows,evidence,proposed_action,owner,status,response_tv2,fixed_in
DR-001,doc_gap,D6,BLOCK,"*_window_n5,*_xg_n5,*_fm_n5 (11 cột)",,"run_eda.py: KeyError 'window_n5'",Xuất từ điển dạng máy đọc,TV2,fixed,"data/clean/feature_spec.csv sinh tự động từ data_dictionary.py; EDA đọc file này thay cho TEAM_SPECS",schema v1
DR-002,rule_change,Q4,WARN,"home/away_shots_inside_box, shots_outside_box",163,"EDA data_issues.csv: cross_source_shots",Thêm quy tắc R13 hoặc ghi chú định nghĩa,TV2,accepted,"Chưa xác minh được do khác định nghĩa giữa FotMob và Football-Data hay do lỗi nguồn. Tạm thời: đề nghị không đưa *_box_shots5 vào mô hình (nhóm FotMob đã không có ích ở H8). Làm R13 sau hạn nộp",
DR-003,data_bug,Q6,WARN,"home_xg, away_xg",,"source_freshness.json: understat last 2026-10-31, lag 23 ngày, phủ 80% mùa này",Sửa crawler Understat,TV1,accepted,"TV2 đã công bố trạng thái stale trong source_freshness.json để EDA/predict tự tắt nhóm xG; phần sửa crawler thuộc TV1",
DR-004,rule_change,Q4,WARN,"home_rest_days, away_rest_days",40,"EDA data_quality_checks: rest_days_gt30 (20 + 20)",Thêm cờ long_break,TV2,wontfix,"H7 (khoảng nghỉ) không có ích: Δ log loss +0,0004, CI chứa 0; cột không vào mô hình. Đã ghi rõ trong DATA_DICTIONARY: rest_days chỉ tính trận EPL",
DR-005,feature_request,Q1,WARN,"*_xg5",,"xG thiếu 63,5% ở train (có cấu trúc, trước 2014/15)",Thêm cờ xg_available,TV2,wontfix,"Đã có sẵn *_xg_n5 (số trận có xG trong cửa sổ 5 trận): cờ = *_xg_n5 > 0, không cần cột mới",
DR-006,feature_request,Y7,WARN,no_crowd,472,"Đội nhà thắng 37,9% mùa 2020/21 vs 45,7%",Thêm cột no_crowd,TV2,accepted,"Code sẵn ở Bước 9 (tùy chọn); chỉ bật khi TV4/TV7 đồng ý vì làm thay đổi features.csv (schema v2)",
DR-007,feature_request,T3,WARN,odds_*_prob,,"Kèo chưa có thời điểm thu thập",Ghi odds_collected_at,TV1,wontfix,"Kèo lịch sử của football-data là kèo trung bình/chốt, trận sắp đá không có kèo; kèo chỉ dùng làm mốc so sánh (H9), không làm đặc trưng",
```

**Ý nghĩa trạng thái:**
- `fixed`: đã sửa; lần chạy EDA sau xác nhận lại.
- `accepted`: đồng ý và đã lên lịch.
- `wontfix`: không sửa, **phải có lý do**.

---

## Bước 9 (TÙY CHỌN, chỉ khi còn thời gian và TV4, TV7 đồng ý): đặc trưng `no_crowd` cho DR-006

> Bước này làm `features.csv` có thêm 1 cột (99 đặc trưng), nên EDA và Training phải chạy lại. Nếu không kịp, giữ DR-006 ở trạng thái `accepted` là đủ.

**9a. `features.py`.** Thêm import ngay dưới `from integrate import OUT_DIR`:

```python
from clean import CLOSED_DOORS
```

Trong `build_features`, ngay sau dòng `out["position_diff"] = out.home_position - out.away_position`:

```python
    # DR-006: matches behind closed doors (COVID); known before kick-off
    out["no_crowd"] = pd.to_datetime(out.date).between(*CLOSED_DOORS).astype(int)
```

Trong `feature_columns`, thêm `"no_crowd"` vào tập tên:

```python
            (c in {"h2h_matches", "h2h_home_points", "h2h_home_goal_diff", "position_diff", "league_home_adv380",
                   "no_crowd"} or
```

**9b. `data_dictionary.py`.** Trong `FEATURE_COLUMNS`, thêm ngay trên dòng `"h2h_matches": (`:

```python
    "no_crowd": ("1 nếu trận đá không có khán giả (COVID, 17/06/2020 – 23/05/2021), 0 nếu có", "0 / 1", PRE),
```

**9c. Tăng phiên bản.** Trong `config/data_contract.json` đổi `"schema_version": 1` thành `2`, rồi thêm dòng `2` vào `CHANGELOG_SCHEMA.md`.

**Kết quả đã chạy thử:**
- **Trước khi tăng phiên bản:** contract báo `FAILED : columns changed (added [('features.csv', 'no_crowd')] ...)`.
- **Sau khi tăng:** `feature_spec.csv : 220 columns (99 allowed as model inputs), schema v2`; kiểm tra rò rỉ vẫn đạt; `no_crowd = 1` ở 92 trận mùa 2019/20 và 380 trận mùa 2020/21 (tổng 472).

---

## Bước 10. Upload Hugging Face và commit (20 phút)

```powershell
# ở thư mục gốc dự án
python upload.py          # đẩy toàn bộ data/clean (kể cả feature_spec.csv, source_freshness.json) lên clean/ trên HF

git add "Data integration and preprocessing/contract.py" "Data integration and preprocessing/clean.py" "Data integration and preprocessing/run_prepare.py" "Data integration and preprocessing/data_dictionary.py" "Data integration and preprocessing/DATA_DICTIONARY.md" config/data_contract.json docs/CHANGELOG_SCHEMA.md docs/data_requests.csv docs/GIAO_CONG_VIEC_THANH_VIEN_2.md docs/THIET_KE_EDA_DATA_READINESS.md
git commit -m "Integration: publish data contract (feature_spec, source_freshness, manifest outputs) for EDA readiness"
git push
```

> Kiểm tra `git status` trước khi `git add`: **không** commit `access_token_hf.txt` hay thư mục `data/`.

---

## Bước 11. Bàn giao cho TV4 (EDA) và TV7 (Training) (15 phút)

Tin nhắn mẫu gửi nhóm:

> **[TV2] Hợp đồng dữ liệu schema v1 đã lên HF (`clean/`)**
> - `feature_spec.csv`: 219 dòng, mô tả mọi cột của `matches.csv` và `features.csv`. Cột `model_input_allowed = True` đánh dấu 98 đặc trưng; có `group`, `source`, `timing`, `first_valid_season`, `missing_played`. **TV4:** thay `TEAM_SPECS` trong `feature_catalog.py` bằng đọc file này là hết lỗi `KeyError 'window_n5'`.
> - `source_freshness.json`: **Understat đang STALE** (dữ liệu cuối 31/10). TV4 đưa vào kiểm tra Q6; TV7 tạm không dựa vào xG cho vòng tới.
> - `source_manifest.json` có khối `outputs` với SHA256 của `features.csv`. EDA và Training so mã này trước khi chạy.
> - `cleaning_log.csv` có thêm cột `action` (`nulled` / `imputed` / `corrected`).
> - Ngưỡng làm sạch dùng chung: `config/data_contract.json` (trong Git).
> - Trả lời 7 yêu cầu của EDA: `docs/data_requests.csv`.

Đoạn code TV4 dùng để đọc hợp đồng (đưa kèm tin nhắn):

```python
import hashlib, json
from pathlib import Path
import pandas as pd

DATA = Path("data/clean")   # hoặc thư mục clean/ tải từ HF
man = json.loads((DATA / "source_manifest.json").read_text(encoding="utf-8"))["outputs"]
for name in ["matches.csv", "features.csv"]:
    sha = hashlib.sha256((DATA / name).read_bytes()).hexdigest()
    assert sha == man["files"][name]["sha256"], f"{name} không khớp manifest: tải lại dữ liệu"

spec = pd.read_csv(DATA / "feature_spec.csv")
feats = spec[(spec.file == "features.csv") & spec.model_input_allowed]
unknown = set(pd.read_csv(DATA / "features.csv", nrows=0).columns) - set(spec[spec.file == "features.csv"].column)
assert not unknown, f"FAIL D6 - cột chưa có mô tả: {sorted(unknown)}"

fresh = json.loads((DATA / "source_freshness.json").read_text(encoding="utf-8"))
stale_sources = [s for s, v in fresh["sources"].items() if v["stale"]]        # ví dụ ['understat']
stale_features = feats[feats.source.isin(stale_sources)].column.tolist()        # nhóm xg_form -> tắt khi dự đoán
```

---

## Bước 12. Nhận phản hồi từ cổng EDA readiness (đã làm 30/11/2026)

Sau khi TV4 dựng cổng ([GIAO_CONG_VIEC_THANH_VIEN_4.md](GIAO_CONG_VIEC_THANH_VIEN_4.md)), mọi vấn đề cổng phát hiện đều có **người sửa**. Phần của TV2 được in ngay ở cuối `run_prepare.py` (giai đoạn 8, chỉ thông tin, không bao giờ làm pipeline dừng), và nằm trong `data/clean/readiness/ISSUES_TV2.md`.

**12a.** File mới `Data integration and preprocessing/readiness_feedback.py`:

```python
"""Stage 8 (information only): what the EDA readiness gate (TV4) last reported for TV2, and the open data requests.

Reads data/clean/readiness/{readiness_report.json, issues.csv} and docs/data_requests.csv. Never fails the pipeline.
Run alone: python readiness_feedback.py
"""
import hashlib
import json
import sys

import pandas as pd

from integrate import HERE, OUT_DIR

READY = OUT_DIR / "readiness"
REQUESTS = HERE.parent / "docs" / "data_requests.csv"


def main(person="TV2"):
    print("\n== Stage 8: feedback from EDA readiness")
    rep_file = READY / "readiness_report.json"
    if not rep_file.exists():
        print("no readiness report yet: TV4 runs EDA/reports/eda_matches_features/readiness.py (or python run_all.py)")
        return
    rep = json.loads(rep_file.read_text(encoding="utf-8"))
    sha = hashlib.sha256((OUT_DIR / "features.csv").read_bytes()).hexdigest()
    same = sha == rep["inputs"]["features_sha256"]
    print(f"last readiness: {rep['verdict']} at {rep['created_at']} "
          f"({'for this features.csv' if same else 'for the PREVIOUS features.csv: TV4 must rerun readiness.py'})")
    if (READY / "issues.csv").exists():
        issues = pd.read_csv(READY / "issues.csv", encoding="utf-8-sig")
        notify = issues.notify.fillna("").str.split(",").apply(lambda v: person in v)
        mine = issues[issues.owner.eq(person) & ~issues.severity.eq("INFO")]
        fyi = issues[notify & ~issues.owner.eq(person) & ~issues.severity.eq("INFO")]
        print(f"issues for {person}: {len(mine)} to fix, {len(fyi)} to know -> data/clean/readiness/ISSUES_{person}.md")
        for r in mine.itertuples():
            print(f"  [{r.severity} {r.code}] {str(r.detail)[:110]}")
    if REQUESTS.exists():
        dr = pd.read_csv(REQUESTS, encoding="utf-8-sig")
        todo = dr[dr.owner.eq(person) & dr.status.isin(["open", "accepted"])]
        print(f"open data requests for {person}: {todo.request_id.tolist()} (docs/data_requests.csv)")


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
    main()
```

**12b.** Trong `run_prepare.py`, thêm `import readiness_feedback` và một dòng sau `contract.main()`:

```python
    ok = contract.main() and ok    # stage 7: feature_spec, source_freshness, manifest outputs
    readiness_feedback.main()      # stage 8: what EDA readiness last reported for TV2 (never fails)
    return ok
```

**Kết quả thật** (chạy `python readiness_feedback.py` ngày 30/11):

```text
== Stage 8: feedback from EDA readiness
last readiness: PASS_WITH_WARNINGS at 2026-11-30T13:06:56+07:00 (for this features.csv)
issues for TV2: 3 to fix, 2 to know -> data/clean/readiness/ISSUES_TV2.md
  [WARN S3] home_shots_on_target: trung bình đổi đột ngột từ mùa 2013/14 (7.94 → 4.8, điểm 0.969); ...
  [WARN S3] away_shots_on_target: trung bình đổi đột ngột từ mùa 2013/14 (6.24 → 3.82, điểm 0.888); ...
  [WARN DR] 5 yêu cầu dữ liệu chưa xong: ['DR-002', 'DR-003', 'DR-006', 'DR-008', 'DR-009']
open data requests for TV2: ['DR-002', 'DR-006', 'DR-008', 'DR-009'] (docs/data_requests.csv)
```

**Cách đọc:**
- `for this features.csv`: báo cáo cổng khớp dữ liệu vừa tạo.
- `for the PREVIOUS features.csv`: bạn vừa tạo dữ liệu mới, cổng chưa chạy lại. `python run_all.py` (ở gốc dự án) chạy cổng ngay sau bước của bạn.
- Lỗi **BLOCK** (D1–D7) chặn TV7 huấn luyện và dự đoán. `train.py` / `predict.py` in "Lỗi thuộc TV2 …" nên TV7 biết phải chờ bạn. Sửa ở đúng quy tắc trong `clean.py` / `features.py`, chạy lại `run_prepare.py`, rồi `run_all.py`.

**Việc mới cho TV2 từ cổng** (đã ghi trong `docs/data_requests.csv`):

| Mã | Nội dung | Đề xuất |
|---|---|---|
| DR-008 (S3) | Tỉ lệ sút trúng đích / tổng cú sút giảm từ ~0,55 (2000/01–2012/13) xuống ~0,34 từ 2013/14, trong khi tổng cú sút không đổi. Nhiều khả năng football-data đổi định nghĩa | xác minh; thêm cờ thời kỳ đo hoặc ghi chú trong `DATA_DICTIONARY.md` |
| DR-009 (U1) | Vòng tới chỉ được thêm khi còn ≤ 1 ngày (`NEXT_ROUND_WINDOW`), nên phần lớn thời gian `predictions.csv` rỗng | nới lên 7 ngày trong `update_current_season.py`, tăng `schema_version` nếu đổi cột (không đổi cột thì không cần) |

**Chạy cả chuỗi bằng một lệnh** (TV2 → cổng → huấn luyện nếu cần → dự đoán): `python run_all.py`. Nếu bước của TV2 lỗi, `run_all.py` dừng ngay với dòng "Người sửa: TV2".

---

## Checklist cuối ngày

- [ ] `python run_prepare.py` kết thúc với `QA: 124/124` và có khối `== Stage 7: data contract`, exit code 0
- [ ] `data/clean/feature_spec.csv` có 219 dòng, 98 dòng `model_input_allowed = True`
- [ ] `data/clean/source_freshness.json` báo đúng Understat `stale: true`
- [ ] Lệnh kiểm tra 5.2 cho 7 dòng `OK`
- [ ] Hai test ở Bước 6 cho đúng kết quả; đã chụp màn hình
- [ ] `config/data_contract.json`, `docs/CHANGELOG_SCHEMA.md`, `docs/data_requests.csv` đã commit
- [ ] Đã chạy `upload.py`; trên HF thư mục `clean/` có `feature_spec.csv` và `source_freshness.json`
- [ ] Đã gửi tin bàn giao cho TV4, TV7
- [ ] *(tùy chọn)* Bước 9 xong, schema v2, đã báo TV4/TV7 chạy lại

## Sự cố thường gặp

| Triệu chứng | Nguyên nhân | Cách xử lý |
|---|---|---|
| `ModuleNotFoundError: No module named 'pandas'` | Python trên máy chưa cài thư viện | `pip install -r requirements.txt` ở gốc dự án |
| `missing ...config\data_contract.json: run 'python contract.py --init-contract' once` | chưa làm Bước 2 | chạy lệnh đó trong thư mục `Data integration and preprocessing` |
| `UnicodeEncodeError: 'charmap' codec ...` khi tự thêm lệnh `print` tiếng Việt | console Windows cp1252 | in tiếng Anh, hoặc chạy `$env:PYTHONIOENCODING = "utf-8"` trước |
| `ValueError: no description for column X` (từ `data_dictionary.py`) | thêm cột vào `features.py` mà quên mô tả | thêm mục vào `FEATURE_COLUMNS` |
| `FAILED : columns changed ... schema_version is still N` | đổi cột mà chưa tăng phiên bản | tăng `schema_version` trong `config/data_contract.json`, ghi changelog |
| `FAILED : features without a group` | đặc trưng mới có tên không khớp mẫu nào trong `GROUPS` | thêm mẫu tên vào `GROUPS` trong `contract.py` |
| Hàng chục trận "upcoming" có ngày đã qua | chạy `--offline` với dữ liệu thô cũ | chạy online, hoặc thêm `--now <ngày của dữ liệu thô>` |
| Lỗi mạng khi kéo HF | mất kết nối | chạy lại sau; tạm thời dùng `--offline --now ...` để thử code |
