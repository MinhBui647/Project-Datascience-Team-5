# GIAO CÔNG VIỆC – THÀNH VIÊN 4 (EDA & cổng kiểm định dữ liệu – Data Readiness)

> **Mục tiêu trong 1 ngày:** EDA không chỉ viết báo cáo cho người đọc mà còn **ra quyết định máy đọc được**: bộ dữ liệu có đủ điều kiện huấn luyện không (`readiness_report.json`: PASS / PASS_WITH_WARNINGS / FAIL), và từng đặc trưng được dùng hay không (`feature_registry.csv`: approved / conditional / rejected), kèm bằng chứng số. Đây là phần việc của TV4 trong thiết kế [THIET_KE_EDA_DATA_READINESS.md](THIET_KE_EDA_DATA_READINESS.md) (mục 4, 5, 8, 9). Phần của TV2 ở [GIAO_CONG_VIEC_THANH_VIEN_2.md](GIAO_CONG_VIEC_THANH_VIEN_2.md).
>
> **Toàn bộ code trong tài liệu này đã được chạy thử** ngày 26/11/2026 trên một bản sao của `EDA/`, `data/clean/` (9.900 trận, crawler revision `67ed455`) và `config/`:
> - `run_eda.py` chạy hết (30 giây), không còn `KeyError 'window_n5'`; 11 cột mới lấy mô tả từ `feature_spec.csv`.
> - `readiness.py` chạy hết trong khoảng 35 giây: **PASS_WITH_WARNINGS**, 0 lỗi chặn. Chạy lại cho kết quả giống hệt.
> - 21/21 kiểm thử đạt (`pytest`). Sửa 1 byte trong `features.csv` → FAIL D1, exit code 1.
> - **Mỗi vấn đề có người sửa:** cổng ghi `issues.csv` và `ISSUES_TV1/TV2/TV4/TV7.md`. TV2 thấy phần của mình ở cuối `run_prepare.py`, TV7 thấy phần của mình (và bị chặn kèm tên người sửa) trong `train.py` / `predict.py`. Cả chuỗi chạy bằng `python run_all.py` (xem [GIAO_CONG_VIEC_THANH_VIEN_7.md](GIAO_CONG_VIEC_THANH_VIEN_7.md)).
> - Kết quả Elo khớp notebook Training tới 4 chữ số: Δ log loss −0,0947 (H1 trong `hypothesis_tests.csv`).

>
> ### ✅ Trạng thái 30/11/2026: Bước 1–8 đã làm trên repo thật (repo EDA và repo chính, commit local)
> - Code của Bước 1–4, 6 nằm đúng chỗ. Làm lại tài liệu này từ code gốc (`git HEAD` của repo EDA) cho ra code **giống từng byte** với repo.
> - `python run_all.py --eda` chạy thật: dữ liệu 9.910 trận (crawler `362720e`), `run_eda.py` sinh lại báo cáo, cổng ra **PASS_WITH_WARNINGS**, TV7 huấn luyện và dự đoán 6 trận vòng 12.
> - Có `readiness/GIAI_THICH.md`, liên kết trong `EDA/reports/README.md`, và DR-008, DR-009 trong `docs/data_requests.csv`.
> - Còn lại: Bước 9 (`git push` hai repo, nhờ TV2 `upload.py`) và Bước 10 (gửi tin cho TV7).

---

## 0. Tóm tắt: làm xong thì có gì

| # | Sản phẩm | Ai dùng | Để làm gì |
|---|---|---|---|
| 1 | Sửa `EDA/reports/eda_matches_features/feature_catalog.py` | TV4 | đọc mô tả cột từ `feature_spec.csv` của TV2; cột lạ báo **FAIL D6 có tên cột** thay vì `KeyError`. Đóng DR-001 |
| 2 | Sửa `run_eda.py` | TV4 | đọc thẳng `data/clean/` (hoặc `EPL_DATA_DIR`), không phải chép tay vào `EDA/clean/` |
| 3 | `config/splits.json`, `config/readiness.json` (mới) | TV4 + TV7 | ranh giới train/dev/test và **mọi ngưỡng** của cổng, chốt trước khi chạy (chống chọn đặc trưng theo test) |
| 4 | `EDA/reports/eda_matches_features/readiness.py` (mới) | TV4 | cổng kiểm định 7 lớp: D (toàn vẹn), T (thời điểm), Q (chất lượng), S (ổn định), I (ảnh hưởng), R (dư thừa), Y (tính chất mục tiêu) |
| 5 | `readiness/readiness_report.json` | TV7 | kết luận + lỗi chặn + cảnh báo + SHA256 dữ liệu đã duyệt + danh sách đặc trưng theo mục tiêu |
| 6 | `readiness/feature_registry.csv` | TV7 | 98 dòng, mỗi đặc trưng: trạng thái, điều kiện, mã lý do, số đo (thiếu, PSI, Spearman, MI, Δ log loss + CI) |
| 7 | `readiness/influence_tests.csv` | TV7, người chấm | 12 kiểm định đóng góp (rolling-origin + bootstrap theo vòng đấu), cho cả H/D/A và tỉ số |
| 8 | `readiness/READINESS_SUMMARY.md` | cả nhóm, người chấm | trang "Data Readiness Summary" cho người đọc |
| 9 | `readiness/data_requests_new.csv` | TV2 | yêu cầu mới tự sinh khi một kiểm tra trượt |
| 10 | `EDA/tests/test_readiness.py` (mới) | TV4, TV8 | 21 kiểm thử hợp đồng và phân công |
| 11 | `readiness/issues.csv`, `readiness/ISSUES_TV1.md`, `ISSUES_TV2.md`, `ISSUES_TV4.md`, `ISSUES_TV7.md` | từng người | mỗi vấn đề: mức (BLOCK / WARN / INFO), **người sửa** (`owner`), người cần biết (`notify`), việc cần làm |
| 12 | Bản sao trong `data/clean/readiness/` | TV2, TV7 (Colab) | `upload.py` của TV2 đẩy lên HF cùng dữ liệu mà nó chứng nhận; `run_prepare.py` và `train.py`/`predict.py` đọc từ đây |

## Lịch làm trong ngày (gợi ý)

| Thời lượng | Bước |
|---|---|
| 20 phút | Bước 0 – chuẩn bị môi trường, lấy dữ liệu mới của TV2 |
| 25 phút | Bước 1–2 – sửa `feature_catalog.py`, `run_eda.py`, chạy lại EDA |
| 15 phút | Bước 3 – hai file cấu hình (gọi TV7 cùng chốt) |
| 20 phút | Bước 4 – tạo `readiness.py` |
| 30 phút | Bước 5 – chạy cổng, đọc kết quả |
| 20 phút | Bước 6 – kiểm thử + kịch bản sửa dữ liệu |
| 40 phút | Bước 7 – viết giải thích cảnh báo cho báo cáo |
| 15 phút | Bước 8 – sổ yêu cầu (DR-008) |
| 20 phút | Bước 9 – commit, nhờ TV2 upload |
| 15 phút | Bước 10 – bàn giao TV7 |

Tổng khoảng 3,7 giờ.

---

## Bước 0. Chuẩn bị (20 phút)

**Điều kiện:** TV2 đã xong Bước 10 trong file giao việc của TV2 (đã `git push` và `python upload.py`). Mở PowerShell ở thư mục gốc dự án (`...\KHDL\Project`).

```powershell
# 1) Thư viện (Python mặc định trên máy chưa có pandas)
pip install pandas numpy scipy scikit-learn matplotlib pytest huggingface_hub

# 2) Lấy code + hợp đồng dữ liệu của TV2 (config/data_contract.json, docs/data_requests.csv)
git pull

# 3) Có dữ liệu mới chưa? Cả 4 dòng phải là True
Test-Path data\clean\features.csv, data\clean\feature_spec.csv, data\clean\source_freshness.json, config\data_contract.json
```

Nếu máy bạn **không có** `data/clean` (vì `data/` không nằm trong Git), tải từ Hugging Face. Lệnh tạo ra `data/clean/...`:

```powershell
python -c "from huggingface_hub import snapshot_download; snapshot_download('Toibinguz/epl-premier-league-dataset', repo_type='dataset', allow_patterns=['clean/*'], local_dir='data')"
```

Kiểm tra đúng bản dữ liệu mới (phải ra `9900 True`, hoặc nhiều trận hơn nếu TV2 đã chạy lại sau ngày 26/11):

```powershell
python -c "import pandas as pd, json; f = pd.read_csv('data/clean/features.csv', low_memory=False); print(len(f), 'outputs' in json.load(open('data/clean/source_manifest.json', encoding='utf-8')))"
```

Repo EDA là **clone riêng** trong thư mục `EDA/` (nhánh `EDA`, remote Team-5). Xem trạng thái trước khi sửa:

```powershell
cd EDA
git status --short
git log --oneline -1        # 950e797 docs(eda): rerun on pipeline output ...  (chưa push: push luôn ở Bước 9)
cd ..
```

---

## Bước 1. Sửa `feature_catalog.py` (15 phút): đóng DR-001

File: `EDA/reports/eda_matches_features/feature_catalog.py`. Dùng tìm/thay trong VS Code, **không chép đè cả file**. Có 4 chỗ.

**1a.** Chèn hai hàm mới **ngay trên** dòng `def _spearman(values: pd.Series, target: pd.Series) -> float:`

```python
def _from_spec(feature: str, spec: pd.DataFrame | None) -> dict[str, str] | None:
    """Description published by Integration (TV2) in data/clean/feature_spec.csv."""
    if spec is None:
        return None
    rows = spec[(spec["file"] == "features.csv") & (spec["column"] == feature)]
    if rows.empty:
        return None
    r = rows.iloc[0]
    text = lambda v: "" if pd.isna(v) else str(v)
    return {
        "group": text(r["group"]) or "Khác", "definition_vi": text(r["description"]),
        "source_vi": text(r["source"]), "availability_vi": text(r["timing"]),
        "decision_vi": "Mô tả lấy từ feature_spec.csv (TV2); trạng thái dùng cho mô hình xem feature_registry.csv.",
        "caution_vi": f"Miền giá trị: {text(r['domain'])}.",
    }


def unknown_columns(features: pd.DataFrame, spec: pd.DataFrame) -> list[str]:
    """D6: columns of features.csv that feature_spec.csv does not describe."""
    known = set(spec.loc[spec["file"] == "features.csv", "column"])
    return sorted(set(features.columns) - known)
```

**1b.** Đổi dòng khai báo hàm:

```python
# trước
def build_feature_catalog(features: pd.DataFrame, matches: pd.DataFrame) -> pd.DataFrame:
# sau
def build_feature_catalog(features: pd.DataFrame, matches: pd.DataFrame,
                          spec: pd.DataFrame | None = None) -> pd.DataFrame:
```

**1c.** Trong thân hàm, thay đoạn bắt đầu vòng lặp:

```python
# trước
    rows = []
    for feature in features.columns:
        if feature in ID_COLUMNS | TARGET_COLUMNS:
            continue
        values = features[feature]
        spec = _describe(feature)
```

```python
# sau
    if spec is not None:
        unknown = unknown_columns(features, spec)
        if unknown:
            raise ValueError(f"FAIL D6 - cột chưa có trong feature_spec.csv: {unknown}")
    rows = []
    for feature in features.columns:
        if feature in ID_COLUMNS | TARGET_COLUMNS:
            continue
        values = features[feature]
        try:
            described = _describe(feature)           # hand-written Vietnamese text, kept where it exists
        except (KeyError, ValueError):
            described = _from_spec(feature, spec)    # new columns: description from TV2's feature_spec.csv
            if described is None:
                raise ValueError(f"FAIL D6 - chưa có mô tả cho cột {feature}; cần feature_spec.csv của TV2")
        spec_row = described
```

**1d.** Vài dòng bên dưới, trong `rows.append({`:

```python
# trước
            "feature": feature, **spec,
# sau
            "feature": feature, **spec_row,
```

**Vì sao:** mô tả viết tay tiếng Việt (`TEAM_SPECS`) vẫn được giữ nguyên cho 87 cột cũ. Chỉ cột nào `_describe` không biết mới lấy mô tả từ `feature_spec.csv`. Kết quả thử: đúng 11 cột (`home/away_window_n5`, `*_xg_n5`, `*_fm_n5`, `*_form_age_days`, `*_promoted`, `league_home_adv380`).

---

## Bước 2. Sửa `run_eda.py` (10 phút) và chạy lại EDA

File: `EDA/reports/eda_matches_features/run_eda.py`. Có 4 chỗ.

**2a.** Thêm `import os` ngay dưới `import json`:

```python
import json
import os
import platform
```

**2b.** Thay hai dòng `ROOT = ...` và `OUT = ...` (khoảng dòng 28) bằng:

```python
ROOT = Path(__file__).resolve().parents[2]
PROJECT = ROOT.parent
# data/clean of TV2 (or EPL_DATA_DIR, e.g. the clean/ folder downloaded from Hugging Face); old EDA/clean as fallback
DATA_DIR = Path(os.environ.get("EPL_DATA_DIR", PROJECT / "data" / "clean"))
if not DATA_DIR.exists() and (ROOT / "clean").exists():
    DATA_DIR = ROOT / "clean"
OUT = Path(__file__).resolve().parent
```

**2c.** Trong `main()`, thay dòng `paths={...ROOT/"clean"...}` bằng 4 dòng, và truyền `spec` vào catalog:

```python
    paths={"matches":DATA_DIR/"matches.csv","features":DATA_DIR/"features.csv"}
    spec_file=DATA_DIR/"feature_spec.csv"
    spec=pd.read_csv(spec_file) if spec_file.exists() else None
    print(f"Data: {DATA_DIR} | feature_spec.csv: {'yes' if spec is not None else 'NO'}",flush=True)
```

```python
    catalog=build_feature_catalog(raw_f,raw_m,spec)
```

**2d.** Trong `meta = {...}`, dòng `"inputs"` (vì `data/clean` nằm ngoài thư mục `EDA/` nên `relative_to(ROOT)` sẽ lỗi; khi dữ liệu ở ổ đĩa khác, ví dụ bản sao trong `%TEMP%`, ghi đường dẫn tuyệt đối):

```python
        "inputs":{k:{"path":(os.path.relpath(p,PROJECT) if p.drive==PROJECT.drive else str(p)).replace("\\","/"),"sha256":before[k],"bytes":p.stat().st_size}
```

**Chạy lại EDA** (khoảng 30 giây, ghi đè `report.md/html`, các CSV và `figures/` bằng bản 9.900 trận):

```powershell
cd EDA\reports\eda_matches_features
python run_eda.py
```

Kết quả mong đợi:

```text
Data: ...\Project\data\clean | feature_spec.csv: yes
Generated 16 exploratory figures.
Completed: ...\report.html; 98 feature candidates; 9 hypotheses.
```

Kiểm tra nhanh: `data_quality_checks.csv` không có dòng `fail` (thử: 246 pass, 4 warn, 3 info), và 43 kiểm tra `prior_observed_*` (tự tính lại đặc trưng từ lịch sử, chính là D7) đều đạt:

```powershell
python -c "import pandas as pd; q = pd.read_csv('data_quality_checks.csv'); print(q.status.value_counts().to_dict(), q[q.check.str.startswith('prior_observed')].status.value_counts().to_dict())"
```

---

## Bước 3. Tạo hai file cấu hình (15 phút, **cùng TV7**)

Hai file nằm ở `config/` gốc dự án (repo chính, cạnh `data_contract.json` của TV2). Dùng JSON để không phải cài thêm thư viện. Gọi TV7 xem cùng: **chốt trước khi chạy**; sau đó muốn đổi ngưỡng phải commit kèm lý do (thiết kế mục 8).

**`config/splits.json`** (khớp đúng ranh giới notebook Training đang dùng: train 2000–2021, dev 2022–2023, test từ 2024):

```json
{
  "schema_version": 1,
  "season_key": "năm bắt đầu mùa (2021 = mùa 2021/22)",
  "train": [2000, 2021],
  "dev": [2022, 2023],
  "test_from": 2024,
  "influence_eval_from": 2015,
  "note": "EDA và Training cùng đọc file này. EDA chỉ chọn đặc trưng trên train + dev; test chỉ dùng để báo tỉ lệ thiếu và PSI."
}
```

**`config/readiness.json`**:

```json
{
  "schema_version": 1,
  "note": "Ngưỡng của cổng EDA Data Readiness. Chốt trước khi chạy; đổi ngưỡng phải commit kèm lý do.",
  "missing_ok": 0.05,
  "missing_conditional": 0.30,
  "dense_season_missing": 0.05,
  "min_valid_rows": 2000,
  "psi_warn": 0.10,
  "psi_conditional": 0.25,
  "sign_flip_share_warn": 0.20,
  "short_window_share_warn": 0.10,
  "redundancy_rho": 0.90,
  "vif_warn": 10,
  "regime_z": 2.5,
  "break_window": 3,
  "break_min_coverage": 0.95,
  "break_score": 0.8,
  "score_grid_max": 10,
  "bootstrap_B": 2000,
  "seed": 42,
  "lr_C": 0.01,
  "poisson_alpha": 0.01,
  "min_train_rows": 300,
  "filter_suffixes": ["_window_n5", "_xg_n5", "_fm_n5"],
  "benchmark_groups": ["odds"],
  "influence_tests": [
    {"id": "I1", "name": "Elo", "base": "PRIOR", "add": ["elo_diff"]},
    {"id": "I2", "name": "Phong độ 5 trận", "base": ["elo_diff"],
     "add": ["diff_points5", "diff_goals_for5", "diff_goals_against5"]},
    {"id": "I3", "name": "Bảng xếp hạng", "base": ["elo_diff", "diff_points5", "diff_goals_for5", "diff_goals_against5"],
     "add": ["diff_ppg", "position_diff"]},
    {"id": "I4", "name": "Bàn thắng/thua tách nhà-khách", "base": "CORE6",
     "add": ["home_goals_for5", "home_goals_against5", "away_goals_for5", "away_goals_against5"]},
    {"id": "I5", "name": "xG Understat", "base": "CORE6", "add": ["diff_xg5", "diff_xga5"], "filter": "xg"},
    {"id": "I6", "name": "Sút trúng đích", "base": "CORE6", "add": ["diff_shots_on_target5"]},
    {"id": "I7", "name": "Phong độ so với kỳ vọng Elo", "base": "CORE6",
     "add": ["diff_perf_vs_elo5", "home_opp_elo5", "away_opp_elo5"]},
    {"id": "I8", "name": "Đối đầu", "base": "CORE6", "add": ["h2h_matches", "h2h_home_points", "h2h_home_goal_diff"]},
    {"id": "I9", "name": "Lợi thế sân nhà theo thời kỳ", "base": "CORE6", "add": ["league_home_adv380"]},
    {"id": "I10", "name": "Phong độ đúng sân", "base": "CORE6",
     "add": ["home_home_points5", "home_home_goals_for5", "home_home_goals_against5",
             "away_away_points5", "away_away_goals_for5", "away_away_goals_against5"]},
    {"id": "I11", "name": "Lịch thi đấu", "base": "CORE6",
     "add": ["home_rest_days", "away_rest_days", "home_form_age_days", "away_form_age_days",
             "home_promoted", "away_promoted"]},
    {"id": "I12", "name": "Thống kê FotMob", "base": "CORE6", "filter": "fm",
     "add": ["diff_possession5", "diff_big_chances5", "diff_big_chances_against5", "diff_box_touches5",
             "diff_xgot5", "diff_xgot_against5"]}
  ],
  "core6": ["elo_diff", "diff_points5", "diff_goals_for5", "diff_goals_against5", "diff_ppg", "position_diff"],
  "issue_owners": {
    "D1": {"owner": "TV2", "notify": ["TV4", "TV7"], "action": "Không sửa tay file đã công bố. TV2 chạy lại run_prepare.py (contract.py ghi lại SHA256) hoặc người dùng tải lại đủ thư mục clean/"},
    "D2": {"owner": "TV2", "notify": ["TV7"], "action": "Sửa nguyên nhân kiểm tra QA trượt (validate.py) rồi chạy lại run_prepare.py"},
    "D3": {"owner": "TV2", "notify": ["TV7"], "action": "Sửa khóa / trận trùng trong integrate.py hoặc clean.py"},
    "D4": {"owner": "TV2", "notify": ["TV7"], "action": "Sửa nhãn H/D/A hoặc tỉ số trong clean.py"},
    "D5": {"owner": "TV2", "notify": ["TV7"], "action": "Bổ sung trận thiếu, hoặc khai báo mùa thiếu trong known_short_seasons của data_contract.json"},
    "D6": {"owner": "TV2", "notify": ["TV4", "TV7"], "action": "Mô tả cột trong data_dictionary.py, tăng schema_version, ghi docs/CHANGELOG_SCHEMA.md, chạy lại run_prepare.py"},
    "D7": {"owner": "TV2", "notify": ["TV4", "TV7"], "action": "features.py tính khác phép tính độc lập của EDA: kiểm tra lỗi / rò rỉ khi dựng đặc trưng"},
    "DR": {"owner": "TV2", "notify": [], "action": "Xử lý (accepted / wontfix kèm lý do / fixed) trong docs/data_requests.csv"},
    "Q6": {"owner": "TV1", "notify": ["TV2", "TV7"], "action": "TV1 sửa crawler của nguồn; TV7 dự đoán bằng mô hình không dùng nguồn này (predict.py tự chuyển)"},
    "S3": {"owner": "TV2", "notify": ["TV7"], "action": "TV2 xác minh định nghĩa của nguồn (mở DR); TV7 chỉ huấn luyện nhóm đặc trưng này từ mùa đổi cách đo"},
    "S1": {"owner": "TV4", "notify": [], "action": "TV4 giải thích độ trôi trong readiness/GIAI_THICH.md (đặc trưng PSI > 0,25 đã tự thành conditional trong registry)"},
    "S2": {"owner": "TV4", "notify": [], "action": "TV4 xem lại quan hệ đặc trưng – kết quả theo mùa"},
    "Q7": {"owner": "TV7", "notify": [], "action": "Dùng *_window_n5 để gắn cờ low_confidence khi dự đoán"},
    "R2": {"owner": "TV7", "notify": [], "action": "Không đưa đồng thời các cột cộng tuyến vào cùng một mô hình tuyến tính"},
    "Y7": {"owner": "TV7", "notify": ["TV2"], "action": "Cân nhắc biến thời kỳ hoặc trọng số mẫu; TV2 có DR-006 (no_crowd)"},
    "U1": {"owner": "TV2", "notify": ["TV7"], "action": "Thêm vòng tới vào matches.csv sớm hơn (NEXT_ROUND_WINDOW trong update_current_season.py, xem DR-009)"},
    "M0": {"owner": "TV7", "notify": [], "action": "Chạy Training ML/train.py để có mô hình và model_features.json"},
    "M1": {"owner": "TV7", "notify": ["TV4"], "action": "Chạy lại Training ML/train.py: train.py chỉ lấy đặc trưng registry cho phép"},
    "M2": {"owner": "TV7", "notify": [], "action": "Có trận mới so với lúc huấn luyện: chạy lại train.py khi muốn cập nhật mô hình"},
    "CH": {"owner": "TV7", "notify": ["TV4"], "action": "Đặc trưng mô hình đang dùng đổi trạng thái: chạy lại train.py và so lại trên dev"}
  }
}
```

**Ý nghĩa các khóa chính:**
- `influence_tests`: các kiểm định lồng nhau, **đăng ký trước**.
  - `CORE6` là đúng 6 cột của mô hình M3 trong notebook, nên kết quả so trực tiếp được với Training.
  - `filter: "xg"` / `"fm"` nghĩa là chỉ đánh giá trên các trận có ≥ 3/5 trận trước có dữ liệu xG / FotMob (giống notebook).
- `missing_ok` / `missing_conditional`: ngưỡng thiếu Q1, gồm 5 % và 30 %.
- `psi_warn` / `psi_conditional`: ngưỡng độ trôi S1, gồm 0,10 và 0,25.
- `break_*`: phát hiện nguồn đổi cách đo (S3), xem Bước 7.
- `redundancy_rho`: ngưỡng gần trùng R1, đặt |ρ| ≥ 0,90.
- `issue_owners`: **bảng phân công**. Với mỗi mã kiểm tra: ai sửa (`owner`), ai cần biết (`notify`), việc cần làm (`action`). Ví dụ D6 → TV2 sửa, TV4 + TV7 được báo; Q6 → TV1 sửa crawler, TV2 + TV7 được báo; M1 → TV7 sửa. Đổi người phụ trách chỉ cần sửa ở đây.
- `bootstrap_B`: 2.000 lần lấy mẫu; `seed` cố định để chạy lại ra đúng kết quả.

---

## Bước 4. Tạo `readiness.py` (20 phút)

Tạo file mới `EDA/reports/eda_matches_features/readiness.py` (cùng thư mục với `audit.py`, vì nó dùng lại `audit_inputs` cho D3/D4/D7) và chép **nguyên văn**:

```python
"""EDA Data Readiness Gate (TV4): decide whether data/clean is fit for training, and which features may be used.

Reads   data/clean/{matches.csv, features.csv, feature_spec.csv, source_manifest.json, qa_report.json,
                    source_freshness.json, cleaning_log.csv}            (published by TV2, run_prepare.py)
        config/{data_contract.json, splits.json, readiness.json}  and  docs/data_requests.csv
Writes  readiness/readiness_report.json   verdict PASS / PASS_WITH_WARNINGS / FAIL + blocking + warnings
        readiness/feature_registry.csv    one row per feature: approved / conditional / rejected + evidence
        readiness/influence_tests.csv     Δ log loss (H/D/A) and Δ Poisson NLL (goals) with 95 % CI per test
        readiness/data_requests_new.csv   new requests for TV2 when a check fails
        readiness/READINESS_SUMMARY.md    human-readable summary
        and copies the first three files to data/clean/readiness/ so upload.py ships them with the data.

Usage:  python readiness.py            (exit code 1 when the verdict is FAIL)
        set EPL_DATA_DIR to read another clean/ folder (for example the one downloaded from Hugging Face),
        set EPL_READINESS_OUT to write the outputs somewhere else (used for the tamper test).
"""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import sys
import warnings
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import poisson
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.feature_selection import mutual_info_classif
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression, PoissonRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from audit import audit_inputs

warnings.filterwarnings("ignore")
HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[2]
DATA_DIR = Path(os.environ.get("EPL_DATA_DIR", PROJECT / "data" / "clean"))
CONFIG = PROJECT / "config"
OUT = Path(os.environ.get("EPL_READINESS_OUT", HERE / "readiness"))
REQUESTS = PROJECT / "docs" / "data_requests.csv"
# written by TV7's train.py: which features each trained model uses (feedback loop EDA -> TV7)
MODEL_FEATURES = Path(os.environ.get("EPL_MODEL_FEATURES", PROJECT / "Training ML" / "models" / "model_features.json"))
PEOPLE = {"TV1": "Thu thập (crawler)", "TV2": "Tích hợp & làm sạch", "TV4": "EDA", "TV7": "Training / dự đoán"}
LABELS = ["H", "D", "A"]
SCHEMA_VERSION = 1


# ---------------------------------------------------------------- helpers
def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def rel(path: Path) -> str:
    """Path relative to the project; absolute when on another drive (e.g. a test copy in %TEMP%)."""
    path = Path(path)
    return (os.path.relpath(path, PROJECT) if path.drive == PROJECT.drive else str(path)).replace("\\", "/")


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def season_start(season: pd.Series) -> pd.Series:
    return season.astype(str).str[:4].astype(int)


def label_season(year: int) -> str:
    return f"{year}/{str(year + 1)[-2:]}"


def psi(expected: pd.Series, actual: pd.Series, bins: int = 10) -> float:
    """Population Stability Index with quantile bins of `expected`; NaN are ignored (missing is tracked apart)."""
    e, a = expected.dropna().astype(float), actual.dropna().astype(float)
    if len(e) < 50 or len(a) < 30 or e.nunique() < 2:
        return np.nan
    edges = np.unique(np.quantile(e, np.linspace(0, 1, bins + 1)))
    if len(edges) < 3:
        return np.nan
    edges[0], edges[-1] = -np.inf, np.inf
    pe = np.histogram(e, edges)[0] / len(e)
    pa = np.histogram(a, edges)[0] / len(a)
    pe, pa = np.clip(pe, 1e-4, None), np.clip(pa, 1e-4, None)
    return round(float(((pa - pe) * np.log(pa / pe)).sum()), 4)


class ClipPercentile(BaseEstimator, TransformerMixin):
    """Clip each column to the [1, 99] percentiles learnt on the training fold (same as the Training notebook)."""

    def fit(self, X, y=None):
        X = np.asarray(X, dtype=float)
        self.lo_, self.hi_ = np.nanpercentile(X, 1, axis=0), np.nanpercentile(X, 99, axis=0)
        return self

    def transform(self, X):
        return np.clip(np.asarray(X, dtype=float), self.lo_, self.hi_)


def prep():
    return [("imp", SimpleImputer(strategy="median")), ("clip", ClipPercentile()), ("sc", StandardScaler())]


# ---------------------------------------------------------------- layer 1: integrity (BLOCK)
def check_manifest(data_dir: Path, m: pd.DataFrame, f: pd.DataFrame) -> list[dict]:
    """D1: the files we read are exactly the ones TV2 published (SHA256 in source_manifest.json::outputs)."""
    out = []
    man_file = data_dir / "source_manifest.json"
    if not man_file.exists() or "outputs" not in load_json(man_file):
        return [{"code": "D1", "detail": "source_manifest.json không có khối outputs (TV2 chưa chạy contract.py)"}]
    files = load_json(man_file)["outputs"]["files"]
    for name in ["matches.csv", "features.csv", "feature_spec.csv"]:
        if name not in files:
            out.append({"code": "D1", "detail": f"{name} không có trong manifest outputs"})
        elif sha256(data_dir / name) != files[name]["sha256"]:
            out.append({"code": "D1", "detail": f"{name} không khớp SHA256 trong source_manifest.json: dữ liệu bị sửa "
                                                f"sau khi TV2 công bố, hoặc tải thiếu file"})
    if len(m) != len(f):
        out.append({"code": "D1", "detail": f"số dòng matches.csv ({len(m)}) khác features.csv ({len(f)})"})
    return out


def check_qa(data_dir: Path) -> list[dict]:
    """D2: TV2's quality checks passed."""
    qa = load_json(data_dir / "qa_report.json")
    if qa.get("failed"):
        return [{"code": "D2", "detail": f"qa_report.json có kiểm tra trượt: {qa['failed']}"}]
    return []


def check_audit(m: pd.DataFrame, f: pd.DataFrame):
    """D3 / D4 / D7: EDA's own independent audit (keys, labels, features recomputed from history)."""
    checks, issues, details = audit_inputs(m, f)
    failed = checks[checks.status.eq("fail")]
    out = []
    for _, r in failed.iterrows():
        code = "D7" if r.check.startswith("prior_observed_") else (
            "D4" if r.check in {"result_consistent_with_goals", "score_string"} else "D3")
        out.append({"code": code, "detail": f"{r.check}: {r['count']} dòng - {r.detail_vi}"})
    n_recomputed = int(checks.check.str.startswith("prior_observed_").sum())
    return out, checks, issues, n_recomputed


def check_seasons(m: pd.DataFrame, contract: dict) -> tuple[list[dict], list[dict]]:
    """D5: every finished season has 380 matches, except the short seasons declared in data_contract.json."""
    played = m[m.status.eq("played")]
    counts = played.groupby("season").size()
    current = counts.index.max()
    known = set(contract.get("known_short_seasons", []))
    expected = contract.get("season_matches", 380)
    bad = {s: int(n) for s, n in counts.items() if n != expected and s != current and s not in known}
    block = [{"code": "D5", "detail": f"mùa thiếu/thừa trận chưa khai báo: {bad}"}] if bad else []
    warn = [{"code": "D5", "severity": "INFO",
             "detail": f"{s}: {int(counts[s])} trận (đã khai báo thiếu trong data_contract.json)"}
            for s in sorted(known) if s in counts]
    return block, warn


def check_schema(f: pd.DataFrame, spec: pd.DataFrame, contract: dict) -> list[dict]:
    """D6: every column of features.csv is described in feature_spec.csv, same schema_version as the contract."""
    out = []
    known = set(spec.loc[spec.file.eq("features.csv"), "column"])
    unknown = sorted(set(f.columns) - known)
    if unknown:
        out.append({"code": "D6", "detail": f"cột chưa có trong feature_spec.csv: {unknown}"})
    versions = set(spec.schema_version.unique())
    if versions != {contract["schema_version"]}:
        out.append({"code": "D6", "detail": f"schema_version của feature_spec.csv {sorted(versions)} khác "
                                            f"data_contract.json ({contract['schema_version']})"})
    return out


# ---------------------------------------------------------------- layer 5: influence (rolling origin + bootstrap)
def _poisson_nll(y, lam):
    return -poisson.logpmf(np.asarray(y, int), np.clip(lam, 1e-6, None))


def rolling_losses(data: pd.DataFrame, feats, eval_seasons, cfg) -> pd.DataFrame:
    """Train on every season before s, evaluate on season s; returns per-match H/D/A log loss and goals NLL."""
    rows = []
    for s in eval_seasons:
        tr, te = data[data.ss < s], data[data.ss == s]
        if len(te) == 0 or len(tr) < cfg["min_train_rows"]:
            continue
        if feats == "PRIOR":
            p = tr.result.value_counts(normalize=True).reindex(LABELS).fillna(1e-6).to_numpy()
            P = np.tile(p, (len(te), 1))
            lh, la = np.full(len(te), tr.home_goals.mean()), np.full(len(te), tr.away_goals.mean())
        else:
            lr = Pipeline(prep() + [("lr", LogisticRegression(C=cfg["lr_C"], max_iter=5000))])
            lr.fit(tr[feats], tr.result)
            P = lr.predict_proba(te[feats])[:, [list(lr.classes_).index(k) for k in LABELS]]
            ph = Pipeline(prep() + [("poi", PoissonRegressor(alpha=cfg["poisson_alpha"], max_iter=3000))])
            pa = Pipeline(prep() + [("poi", PoissonRegressor(alpha=cfg["poisson_alpha"], max_iter=3000))])
            lh = ph.fit(tr[feats], tr.home_goals).predict(te[feats])
            la = pa.fit(tr[feats], tr.away_goals).predict(te[feats])
        y = te.result.map({k: i for i, k in enumerate(LABELS)}).to_numpy()
        rows.append(pd.DataFrame({
            "match_id": te.match_id.to_numpy(), "cluster": te.cluster.to_numpy(),
            "ll_hda": -np.log(np.clip(P[np.arange(len(te)), y], 1e-15, 1)),
            "nll_goals": _poisson_nll(te.home_goals, lh) + _poisson_nll(te.away_goals, la),
        }))
    return pd.concat(rows, ignore_index=True)


def cluster_bootstrap(diff: np.ndarray, clusters: np.ndarray, B: int, seed: int):
    """Paired bootstrap over match rounds (season + week): Δ mean, 95 % CI, P(Δ >= 0)."""
    frame = pd.DataFrame({"d": diff, "c": clusters}).groupby("c").d.agg(["sum", "size"])
    sums, sizes = frame["sum"].to_numpy(), frame["size"].to_numpy()
    rng = np.random.default_rng(seed)
    idx = rng.integers(0, len(sums), size=(B, len(sums)))
    boots = sums[idx].sum(1) / sizes[idx].sum(1)
    lo, hi = np.percentile(boots, [2.5, 97.5])
    return float(diff.mean()), float(lo), float(hi), float((boots >= 0).mean())


def holm(pvalues: pd.Series) -> pd.Series:
    order = pvalues.sort_values().index
    adj, running = {}, 0.0
    for rank, i in enumerate(order):
        running = max(running, min(1.0, (len(order) - rank) * pvalues[i]))
        adj[i] = running
    return pd.Series(adj).reindex(pvalues.index)


def score_influence(played: pd.DataFrame, splits: dict, cfg: dict) -> pd.DataFrame:
    """Nested, pre-registered tests (config/readiness.json): does adding a feature group to its base model
    lower out-of-time log loss (H/D/A) and Poisson NLL (goals)? Evaluated on train + dev seasons only."""
    pre_test = played[played.ss < splits["test_from"]]
    eval_seasons = list(range(splits["influence_eval_from"], splits["test_from"]))
    filters = {"xg": ("home_xg_n5", "away_xg_n5"), "fm": ("home_fm_n5", "away_fm_n5")}
    cache, rows = {}, []
    for t in cfg["influence_tests"]:
        base = cfg["core6"] if t["base"] == "CORE6" else t["base"]
        missing = [c for c in t["add"] + ([] if base == "PRIOR" else base) if c not in played.columns]
        if missing:
            rows.append({"test_id": t["id"], "name": t["name"], "features": ",".join(t["add"]),
                         "note": f"bỏ qua: thiếu cột {missing}"})
            continue
        data = pre_test
        if t.get("filter"):
            h, a = filters[t["filter"]]
            data = pre_test[(pre_test[h] >= 3) & (pre_test[a] >= 3)]
        new = t["add"] if base == "PRIOR" else list(dict.fromkeys(base + t["add"]))
        key = (str(base), t.get("filter"))
        if key not in cache:
            cache[key] = rolling_losses(data, base, eval_seasons, cfg)
        l0, l1 = cache[key], rolling_losses(data, new, eval_seasons, cfg)
        assert (l0.match_id.to_numpy() == l1.match_id.to_numpy()).all()
        row = {"test_id": t["id"], "name": t["name"], "features": ",".join(t["add"]),
               "base": "PRIOR" if base == "PRIOR" else ",".join(base), "filter": t.get("filter") or "",
               "n_matches": len(l0), "eval_seasons": f"{label_season(eval_seasons[0])}-{label_season(eval_seasons[-1])}"}
        for target, col in [("hda", "ll_hda"), ("goals", "nll_goals")]:
            d, lo, hi, p = cluster_bootstrap(l1[col].to_numpy() - l0[col].to_numpy(), l0.cluster.to_numpy(),
                                             cfg["bootstrap_B"], cfg["seed"])
            row.update({f"base_{target}": l0[col].mean(), f"new_{target}": l1[col].mean(),
                        f"delta_{target}": d, f"ci_low_{target}": lo, f"ci_high_{target}": hi, f"p_{target}": p,
                        f"outcome_{target}": "useful" if hi < 0 else ("weak" if d < 0 else "no_gain")})
        rows.append(row)
        print(f"  {t['id']:4s} {len(t['add']):2d} cols  d_logloss H/D/A {row['delta_hda']:+.4f} "
              f"[{row['ci_low_hda']:+.4f}, {row['ci_high_hda']:+.4f}]  d_goals {row['delta_goals']:+.4f} "
              f"[{row['ci_low_goals']:+.4f}, {row['ci_high_goals']:+.4f}]", flush=True)
    res = pd.DataFrame(rows)
    for target in ["hda", "goals"]:
        ok = res[f"p_{target}"].notna() if f"p_{target}" in res else pd.Series(False, index=res.index)
        res.loc[ok, f"p_holm_{target}"] = holm(res.loc[ok, f"p_{target}"])
    return res


# ---------------------------------------------------------------- layer 7: target properties
def profile_targets(trdev: pd.DataFrame, cfg: dict) -> tuple[dict, list[dict]]:
    hg, ag = trdev.home_goals.astype(int), trdev.away_goals.astype(int)
    lh, la = hg.mean(), ag.mean()
    share = trdev.result.value_counts(normalize=True).reindex(LABELS)
    out = {
        "n_matches": len(trdev),
        "label_share": {k: round(float(v), 4) for k, v in share.items()},
        "goals_mean": {"home": round(float(lh), 3), "away": round(float(la), 3)},
        "goals_dispersion": {"home": round(float(hg.var() / lh), 3), "away": round(float(ag.var() / la), 3)},
        "goals_corr": round(float(np.corrcoef(hg, ag)[0, 1]), 4),
        "low_scores_observed_vs_poisson": {
            s: [round(float(((hg == i) & (ag == j)).mean()), 4), round(float(poisson.pmf(i, lh) * poisson.pmf(j, la)), 4)]
            for s, (i, j) in {"0-0": (0, 0), "1-0": (1, 0), "0-1": (0, 1), "1-1": (1, 1)}.items()},
        "share_team_scores_5plus": round(float(((hg >= 5) | (ag >= 5)).mean()), 4),
        "score_grid_max": cfg["score_grid_max"],
    }
    by_season = trdev.groupby("season").result.apply(lambda r: pd.Series({"n": len(r), "h": (r == "H").sum()})).unstack()
    regimes, warn = [], []
    for s, r in by_season.iterrows():
        others = by_season.drop(index=s)
        p0 = others.h.sum() / others.n.sum()
        z = (r.h / r.n - p0) / np.sqrt(p0 * (1 - p0) / r.n)
        if abs(z) > cfg["regime_z"]:
            regimes.append({"season": s, "home_win": round(float(r.h / r.n), 4), "others": round(float(p0), 4),
                            "z": round(float(z), 2)})
    out["home_win_regimes"] = regimes
    for r in regimes:
        warn.append({"code": "Y7", "detail": f"{r['season']}: đội nhà thắng {r['home_win']:.1%} so với "
                                             f"{r['others']:.1%} các mùa khác (z = {r['z']})"})
    return out, warn


def measurement_breaks(m: pd.DataFrame, spec: pd.DataFrame, cfg: dict) -> list[dict]:
    """S3: persistent jump in a raw match statistic (source changed its definition), e.g. shots on target / shots
    falls from ~0.55 to ~0.34 from 2013/14. Score = |mean of next k seasons - mean of previous k| / overall std."""
    k = cfg["break_window"]
    cols = spec.loc[spec.file.eq("matches.csv") & spec.timing.eq("post_match"), "column"]
    played = m[m.status.eq("played")]
    out = []
    for col in cols:
        if col not in played or not pd.api.types.is_numeric_dtype(played[col]) or played[col].nunique() <= 2:
            continue
        g = played.groupby("season")[col].agg(["mean", lambda v: v.notna().mean()])
        g.columns = ["mean", "coverage"]
        g = g[g.coverage >= cfg["break_min_coverage"]]
        sd = played[col].std()
        best = None
        for i in range(k, len(g) - k + 1):
            before, after = g["mean"].iloc[i - k:i].mean(), g["mean"].iloc[i:i + k].mean()
            score = abs(after - before) / sd if sd > 0 else 0
            if score >= cfg["break_score"] and (best is None or score > best["score"]):
                best = {"column": col, "season": g.index[i], "before": round(float(before), 2),
                        "after": round(float(after), 2), "score": round(float(score), 3)}
        if best:
            best["base"] = col.removeprefix("home_").removeprefix("away_")
            out.append(best)
    return out


# ---------------------------------------------------------------- per-feature metrics (layers 2, 3, 4, 6)
def feature_metrics(f: pd.DataFrame, spec: pd.DataFrame, splits: dict, cfg: dict, fresh: dict,
                    breaks: list[dict]) -> pd.DataFrame:
    fs = spec[spec.file.eq("features.csv") & spec.model_input_allowed.astype(bool)].set_index("column")
    played = f[f.status.eq("played")]
    split = np.select([played.ss.between(*splits["train"]), played.ss.between(*splits["dev"]),
                       played.ss >= splits["test_from"]], ["train", "dev", "test"], "unused")
    train, dev, test = (played[split == k] for k in ["train", "dev", "test"])
    trdev = played[np.isin(split, ["train", "dev"])]
    current = played[played.season.eq(played.season.max())]
    # the current season is only N matches old: compare it with the first N matches of each train season,
    # otherwise early-season values (ppg after 2 games, short windows) look like drift
    train_early = train[train.groupby("season").date.rank(method="first") <= len(current)]
    gd = trdev.home_goals - trdev.away_goals
    y = trdev.result.map({k: i for i, k in enumerate(LABELS)})
    rows = []
    for col, s in fs.iterrows():
        numeric = pd.api.types.is_numeric_dtype(f[col])
        by_season = played.groupby("season")[col].apply(lambda v: v.isna().mean())
        dense = by_season[by_season <= cfg["dense_season_missing"]]
        row = {
            "feature": col, "group": s.group, "source": s.source, "availability": s.timing,
            "numeric": numeric,
            "role": ("filter" if any(col.endswith(x) for x in cfg["filter_suffixes"]) else
                     "benchmark" if s.group in cfg["benchmark_groups"] else "model_input"),
            "n_valid_trdev": int(trdev[col].notna().sum()),
            "missing_train": round(float(train[col].isna().mean()), 4),
            "missing_dev": round(float(dev[col].isna().mean()), 4),
            "missing_test": round(float(test[col].isna().mean()), 4),
            "missing_current": round(float(current[col].isna().mean()), 4),
            "first_valid_season": s.first_valid_season,
            "first_dense_season": dense.index.min() if len(dense) else "",
            "source_last_date": (fresh.get("sources", {}).get(s.source, {}) or {}).get("last_match_with_data", ""),
            "source_stale": bool((fresh.get("sources", {}).get(s.source, {}) or {}).get("stale", False)),
            "break_season": max([b["season"] for b in breaks if b["base"] in col], default=""),
        }
        if numeric:
            v = trdev[col]
            row["psi_train_dev"] = psi(train[col], dev[col])
            row["psi_train_current"] = psi(train_early[col], current[col])
            ok = v.notna()
            row["spearman_gd"] = round(float(v[ok].corr(gd[ok], method="spearman")), 4) if ok.sum() > 30 else np.nan
            sample = trdev[ok].sample(min(int(ok.sum()), 6000), random_state=cfg["seed"])
            row["mi_hda"] = round(float(mutual_info_classif(sample[[col]], y[sample.index], random_state=cfg["seed"])[0]), 4) \
                if len(sample) > 100 else np.nan
            signs = []
            for _, g in trdev.groupby("season"):
                okg = g[col].notna()
                if okg.sum() >= 100 and g.loc[okg, col].nunique() > 1:
                    signs.append(np.sign(g.loc[okg, col].corr(g.home_goals[okg] - g.away_goals[okg], method="spearman")))
            overall = np.sign(row["spearman_gd"]) if pd.notna(row["spearman_gd"]) and abs(row["spearman_gd"]) >= 0.02 else 0
            row["sign_flip_share"] = round(float(np.mean([x != overall for x in signs])), 3) if signs and overall else np.nan
        rows.append(row)
    return pd.DataFrame(rows)


def redundancy(trdev: pd.DataFrame, reg: pd.DataFrame, cfg: dict) -> dict[str, tuple[str, float]]:
    """Spearman |rho| >= threshold between numeric model inputs on train + dev: column -> (closest, rho)."""
    cols = reg[reg.numeric & reg.role.eq("model_input")].feature.tolist()
    sample = trdev.sample(min(6000, len(trdev)), random_state=cfg["seed"])[cols]
    values = sample.corr(method="spearman").abs().to_numpy(copy=True)   # copy: pandas 3 returns read-only views
    np.fill_diagonal(values, 0)
    rho = pd.DataFrame(values, index=cols, columns=cols)
    return {c: (rho[c].idxmax(), round(float(rho[c].max()), 3)) for c in cols if rho[c].max() >= cfg["redundancy_rho"]}


def vif(frame: pd.DataFrame) -> pd.Series:
    x = frame.dropna()
    if len(x) < 100 or x.shape[1] < 2:
        return pd.Series(dtype=float)
    corr = np.corrcoef(x.to_numpy(float), rowvar=False)
    return pd.Series(np.diag(np.linalg.pinv(corr)), index=frame.columns).round(2)


# ---------------------------------------------------------------- decision
def decide_status(r: dict, test: dict | None, cfg: dict) -> tuple[str, str, list[str], str]:
    """One feature -> (status, condition, reason_codes, target_scope). Pure function, unit-tested."""
    if r["availability"] not in ("pre_match", "late"):
        return "rejected", "", ["T1"], "none"
    if r["role"] == "benchmark":
        return "rejected", "chỉ làm mốc so sánh (H9) cho tới khi kèo có thời điểm thu thập", ["T3"], "none"
    if not r["numeric"]:
        return "rejected", "cột chữ (chuỗi W/D/L), đã có dạng số tương ứng", ["Q0"], "none"
    if r["n_valid_trdev"] < cfg["min_valid_rows"]:
        return "rejected", "", ["Q5"], "none"
    if r["role"] == "filter":
        return "approved", "chỉ dùng để lọc/đánh dấu cửa sổ chưa đủ (Q7), không đưa vào mô hình", ["Q7"], "none"
    if test is None:
        return "rejected", "chưa có kiểm định đóng góp; muốn dùng thì thêm test vào config/readiness.json", ["I0"], "none"
    outcomes = {t: test.get(f"outcome_{t}") for t in ("hda", "goals")}
    useful = [t for t, o in outcomes.items() if o == "useful"]
    weak = [t for t, o in outcomes.items() if o == "weak"]
    scope_of = lambda ts: "both" if len(ts) == 2 else (ts[0] if ts else "none")
    reasons, conditions = [test["test_id"]], []
    if useful:
        status, scope = "approved", scope_of(useful)
    elif weak:
        status, scope = "conditional", scope_of(weak)
        conditions.append("CI chứa 0: chỉ dùng nếu cải thiện log loss trên dev")
    else:
        return "rejected", "", reasons, "none"
    if test.get("filter") or r["missing_train"] > cfg["missing_conditional"]:
        status = "conditional"
        conditions.append(f"train_from>={r['first_dense_season'] or r['first_valid_season']}")
        if test.get("filter"):
            conditions.append(f"{test['filter']}_n5>=3")
        reasons.append("Q1")
    elif r["missing_train"] > cfg["missing_ok"]:
        status = "conditional"
        conditions.append("điền trung vị + cờ thiếu")
        reasons.append("Q1")
    for k in ("psi_train_dev", "psi_train_current"):
        if pd.notna(r.get(k)) and r[k] > cfg["psi_conditional"]:
            status = "conditional"
            conditions.append(f"{k}={r[k]} > {cfg['psi_conditional']}: giải thích độ trôi")
            reasons.append("S1")
    if r.get("break_season"):
        status = "conditional"
        conditions.append(f"train_from>={r['break_season']} (nguồn đổi cách đo)")
        reasons.append("S3")
    if r["source_stale"]:
        status = "conditional"
        conditions.append(f"source_fresh({r['source']})")
        reasons.append("Q6")
    return status, "; ".join(conditions), reasons, scope


def build_registry(metrics: pd.DataFrame, tests: pd.DataFrame, redundant: dict, cfg: dict) -> pd.DataFrame:
    test_of = {}
    for _, t in tests.iterrows():
        if pd.notna(t.get("delta_hda")):
            for c in t.features.split(","):
                test_of[c] = t.to_dict()
    rows = []
    for r in metrics.to_dict("records"):
        t = test_of.get(r["feature"])
        status, cond, reasons, scope = decide_status(r, t, cfg)
        r.update(status=status, condition=cond, reason_codes=";".join(reasons), target_scope=scope,
                 test_id=t["test_id"] if t else "",
                 delta_ll_hda=t["delta_hda"] if t else np.nan, ci_low_hda=t["ci_low_hda"] if t else np.nan,
                 ci_high_hda=t["ci_high_hda"] if t else np.nan, delta_nll_goals=t["delta_goals"] if t else np.nan,
                 ci_low_goals=t["ci_low_goals"] if t else np.nan, ci_high_goals=t["ci_high_goals"] if t else np.nan,
                 redundant_of=redundant.get(r["feature"], ("", np.nan))[0],
                 redundant_rho=redundant.get(r["feature"], ("", np.nan))[1])
        rows.append(r)
    reg = pd.DataFrame(rows)
    # R1: two approved / conditional model inputs that are near copies -> keep the one tested first (more basic)
    order = {c: (i, j) for i, t in enumerate(cfg["influence_tests"]) for j, c in enumerate(t["add"])}
    last = (len(cfg["influence_tests"]), 0)
    kept = reg[reg.status.isin(["approved", "conditional"]) & reg.role.eq("model_input")]
    for i, r in kept.sort_values("feature", key=lambda s: s.map(lambda c: order.get(c, last))).iterrows():
        twin = r.redundant_of
        if isinstance(twin, str) and twin in set(kept.feature) and order.get(twin, last) < order.get(r.feature, last) \
                and reg.loc[reg.feature.eq(twin), "status"].iloc[0] in ("approved", "conditional"):
            reg.loc[i, ["status", "condition"]] = ["rejected", f"gần trùng {twin} (|rho| = {r.redundant_rho})"]
            reg.loc[i, "reason_codes"] += ";R1"
    cols = ["feature", "group", "role", "target_scope", "status", "condition", "reason_codes", "availability",
            "test_id", "missing_train", "missing_dev", "missing_test", "missing_current", "first_valid_season",
            "first_dense_season", "psi_train_dev", "psi_train_current", "spearman_gd", "mi_hda", "sign_flip_share",
            "delta_ll_hda", "ci_low_hda", "ci_high_hda", "delta_nll_goals", "ci_low_goals", "ci_high_goals",
            "redundant_of", "redundant_rho", "source", "source_last_date", "n_valid_trdev"]
    return reg[cols]


# ---------------------------------------------------------------- report
def summary_md(rep: dict, reg: pd.DataFrame, tests: pd.DataFrame, previous: pd.DataFrame | None) -> str:
    fmt = lambda v: "" if pd.isna(v) else f"{v:+.4f}"
    lines = [f"# Data Readiness Summary", "",
             f"**Kết luận: {rep['verdict']}** · dữ liệu {rep['inputs']['n_matches']} trận, trận đã đá mới nhất "
             f"{rep['inputs']['latest_played_match']}, HF revision `{str(rep['inputs']['hf_revision'])[:7]}`, "
             f"features.csv `{rep['inputs']['features_sha256'][:12]}…` · tạo lúc {rep['created_at']}", "",
             "## 1. Lỗi chặn", ""]
    lines += [f"- **{b['code']}** {b['detail']}" for b in rep["blocking"]] or ["Không có."]
    lines += ["", "## 2. Cảnh báo", ""] + ([f"- **{w['code']}** {w['detail']}" for w in rep["warnings"]] or ["Không có."])
    lines += ["", "## 3. Mức ảnh hưởng (rolling-origin, CI 95 % bootstrap theo vòng đấu)", "",
              "Δ < 0 nghĩa là thêm nhóm đặc trưng làm mô hình tốt hơn. H/D/A: log loss; tỉ số: NLL Poisson hai đội.", "",
              "| Test | Nhóm | Trận | Δ H/D/A | CI 95 % | Δ tỉ số | CI 95 % | Holm p (H/D/A) |", "|---|---|---|---|---|---|---|---|"]
    for _, t in tests.dropna(subset=["delta_hda"]).iterrows():
        lines.append(f"| {t.test_id} | {t['name']} | {int(t.n_matches)} | {fmt(t.delta_hda)} | [{fmt(t.ci_low_hda)}; "
                     f"{fmt(t.ci_high_hda)}] | {fmt(t.delta_goals)} | [{fmt(t.ci_low_goals)}; {fmt(t.ci_high_goals)}] | "
                     f"{t.p_holm_hda:.3f} |")
    lines += ["", "## 4. Đặc trưng được duyệt", "", "| Đặc trưng | Trạng thái | Mục tiêu | Điều kiện | Mã |", "|---|---|---|---|---|"]
    use = reg[reg.status.isin(["approved", "conditional"]) & reg.role.eq("model_input")]
    for _, r in use.iterrows():
        lines.append(f"| `{r.feature}` | {r.status} | {r.target_scope} | {r.condition} | {r.reason_codes} |")
    counts = reg.groupby(["role", "status"]).size()
    lines += ["", "Tổng: " + ", ".join(f"{role}/{st}: {n}" for (role, st), n in counts.items()), "",
              "Lý do loại (mã đầu tiên): " + ", ".join(
                  f"{k}: {v}" for k, v in reg[reg.status.eq("rejected")].reason_codes.str.split(";").str[0].value_counts().items()),
              "", "## 5. Tính chất đặc thù của mục tiêu (train + dev)", ""]
    t = rep["targets"]
    lines += [f"- Y1 tỉ lệ nhãn: H {t['label_share']['H']:.1%} · D {t['label_share']['D']:.1%} · A {t['label_share']['A']:.1%}",
              f"- Y2 bàn thắng trung bình: nhà {t['goals_mean']['home']} · khách {t['goals_mean']['away']}",
              f"- Y3 phương sai / trung bình: nhà {t['goals_dispersion']['home']} · khách {t['goals_dispersion']['away']}",
              f"- Y4 tương quan bàn thắng hai đội: {t['goals_corr']}",
              "- Y5 tỉ số thấp (thực tế / Poisson độc lập): " + ", ".join(
                  f"{k} {v[0]:.1%} / {v[1]:.1%}" for k, v in t["low_scores_observed_vs_poisson"].items()),
              f"- Y6 trận có đội ghi ≥ 5 bàn: {t['share_team_scores_5plus']:.1%} → lưới tỉ số 0–{t['score_grid_max']}",
              "- Y7 mùa lệch lợi thế sân nhà: " + (", ".join(f"{r['season']} ({r['home_win']:.1%}, z = {r['z']})"
                                                       for r in t["home_win_regimes"]) or "không có")]
    if previous is not None:
        old = previous.set_index("feature").status
        new = reg.set_index("feature").status
        changed = [(c, old[c], new[c]) for c in new.index if c in old.index and old[c] != new[c]]
        lines += ["", "## 6. Thay đổi so với lần chạy trước", ""]
        lines += [f"- `{c}`: {a} → {b}" for c, a, b in changed] or ["Không có đặc trưng nào đổi trạng thái."]
    lines += ["", "## 7. Ai cần làm gì", "",
              "Mỗi vấn đề có người sửa (`owner`) và người cần biết (`notify`); chi tiết từng người trong `ISSUES_TV*.md`.", "",
              "| Người | BLOCK | WARN | INFO |", "|---|---|---|---|"]
    for person, counts in sorted(rep["issues_by_owner"].items()):
        lines.append(f"| {person} ({PEOPLE.get(person, '')}) | {counts.get('BLOCK', 0)} | {counts.get('WARN', 0)} | "
                     f"{counts.get('INFO', 0)} |")
    return "\n".join(lines) + "\n"


def new_requests(blocking: list[dict], warnings_: list[dict]) -> pd.DataFrame:
    """Draft rows for docs/data_requests.csv; checks that already have an open / accepted request are skipped."""
    tracked = set()
    if REQUESTS.exists():
        dr = pd.read_csv(REQUESTS, encoding="utf-8-sig")
        tracked = set(dr.loc[dr.status.isin(["open", "accepted"]), "check_code"])
    blocking = [b for b in blocking if b["code"] not in tracked]
    warnings_ = [w for w in warnings_ if w["code"] not in tracked]
    kind ={"D1": "data_bug", "D2": "data_bug", "D3": "data_bug", "D4": "data_bug", "D5": "data_bug",
            "D6": "doc_gap", "D7": "data_bug", "Q6": "data_bug", "S3": "rule_change"}
    action = {"S3": "Xác minh định nghĩa của nguồn; thêm cờ thời kỳ đo hoặc chỉ dùng từ mùa đổi cách đo"}
    rows = [{"request_id": "", "type": kind.get(x["code"], "data_bug"), "check_code": x["code"],
             "severity": sev, "columns": "", "n_rows": "", "evidence": x["detail"],
             "proposed_action": action.get(x["code"], ""),
             "owner": "TV2", "status": "open", "response_tv2": "", "fixed_in": ""}
            for sev, items in [("BLOCK", blocking), ("WARN", [w for w in warnings_ if w["code"] in ("Q6", "S3")])]
            for x in items]
    return pd.DataFrame(rows, columns=["request_id", "type", "check_code", "severity", "columns", "n_rows", "evidence",
                                       "proposed_action", "owner", "status", "response_tv2", "fixed_in"])


def recheck_requests(blocking: list[dict]) -> list[dict]:
    """A request marked 'fixed' whose check still fails is reopened (design 6.6)."""
    if not REQUESTS.exists():
        return []
    dr = pd.read_csv(REQUESTS, encoding="utf-8-sig")
    failing = {b["code"] for b in blocking}
    return [{"code": "DR", "detail": f"{r.request_id} đã đánh 'fixed' nhưng {r.check_code} vẫn trượt: mở lại"}
            for r in dr.itertuples() if r.status == "fixed" and r.check_code in failing]


# ---------------------------------------------------------------- feedback to TV7 and routing of every issue
def check_model(reg: pd.DataFrame, features_sha: str, previous: pd.DataFrame | None) -> list[dict]:
    """M1 / M2 / CH: compare the features TV7's trained models use (model_features.json) with the new registry."""
    if not MODEL_FEATURES.exists():
        return [{"code": "M0", "severity": "INFO", "detail": f"chưa có {MODEL_FEATURES.name}: TV7 chưa chạy train.py"}]
    mf = load_json(MODEL_FEATURES)
    use = reg[reg.role.eq("model_input") & reg.status.isin(["approved", "conditional"])]
    allowed = {"hda": set(use[use.target_scope.isin(["hda", "both"])].feature),
               "goals": set(use[use.target_scope.isin(["goals", "both"])].feature)}
    out, used = [], set()
    for variant, targets in mf.get("models", {}).items():
        for target, feats in targets.items():
            feats = [c for c in feats if c in set(reg.feature)]        # lam_diff etc. are model outputs, not data
            used |= set(feats)
            bad = [c for c in feats if c not in allowed.get(target, set())]
            if bad:
                out.append({"code": "M1", "detail": f"mô hình {variant}/{target} đang dùng đặc trưng không còn được "
                                                    f"phép: {bad}"})
    if mf.get("features_sha256") and mf["features_sha256"] != features_sha:
        out.append({"code": "M2", "severity": "INFO",
                    "detail": f"mô hình huấn luyện trên features.csv {mf['features_sha256'][:12]}…, dữ liệu hiện tại "
                              f"{features_sha[:12]}… (có trận mới)"})
    if previous is not None:
        old = previous.set_index("feature").status
        new = reg.set_index("feature").status
        changed = [f"{c}: {old[c]} → {new[c]}" for c in sorted(used) if c in old.index and old[c] != new[c]]
        if changed:
            out.append({"code": "CH", "detail": f"đặc trưng mô hình đang dùng đổi trạng thái: {changed}"})
    return out


def route(items: list[dict], severity: str, cfg: dict) -> list[dict]:
    """Attach owner / people to notify / what to do, from config/readiness.json::issue_owners."""
    owners = cfg.get("issue_owners", {})
    out = []
    for x in items:
        o = owners.get(x["code"], {"owner": "TV4", "notify": [], "action": ""})
        out.append({"code": x["code"], "severity": x.get("severity", severity), "owner": o["owner"],
                    "notify": ",".join(o.get("notify", [])), "detail": x["detail"], "action": o.get("action", "")})
    return out


def issues_md(person: str, rep: dict, issues: pd.DataFrame) -> str:
    mine = issues[issues.owner.eq(person)]
    fyi = issues[~issues.owner.eq(person) & issues.notify.str.split(",").apply(lambda v: person in v)]
    lines = [f"# Việc cho {person} ({PEOPLE.get(person, '')}) từ cổng EDA readiness", "",
             f"Kết luận: **{rep['verdict']}** · features.csv `{rep['inputs']['features_sha256'][:12]}…` · "
             f"{rep['inputs']['n_matches']} trận · tạo lúc {rep['created_at']}", ""]
    if rep["verdict"] == "FAIL":
        who = sorted(set(issues[issues.severity.eq("BLOCK")].owner))
        lines += [f"> **Huấn luyện đang bị chặn.** Người phải sửa: {', '.join(who)}.", ""]
    for title, part in [("Bạn chịu trách nhiệm", mine), ("Để biết (người khác sửa, ảnh hưởng tới bạn)", fyi)]:
        lines += [f"## {title}", ""]
        if part.empty:
            lines += ["Không có.", ""]
            continue
        lines += ["| Mức | Mã | Chi tiết | Việc cần làm | Người sửa |", "|---|---|---|---|---|"]
        for _, r in part.sort_values("severity", key=lambda s: s.map({"BLOCK": 0, "WARN": 1, "INFO": 2})).iterrows():
            lines.append(f"| {r.severity} | {r.code} | {r.detail} | {r.action} | {r.owner} |")
        lines.append("")
    return "\n".join(lines)


# ---------------------------------------------------------------- main
def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):          # Windows console (cp1252) cannot print Vietnamese text
        sys.stdout.reconfigure(errors="replace")
    t0 = datetime.now()
    print(f"== EDA readiness gate | data: {DATA_DIR}", flush=True)
    contract, splits, cfg = (load_json(CONFIG / n) for n in ["data_contract.json", "splits.json", "readiness.json"])
    m = pd.read_csv(DATA_DIR / "matches.csv", low_memory=False)
    f = pd.read_csv(DATA_DIR / "features.csv", low_memory=False)
    spec = pd.read_csv(DATA_DIR / "feature_spec.csv")
    fresh_file = DATA_DIR / "source_freshness.json"
    fresh = load_json(fresh_file) if fresh_file.exists() else {}
    manifest = load_json(DATA_DIR / "source_manifest.json") if (DATA_DIR / "source_manifest.json").exists() else {}

    # layer 1
    blocking = check_manifest(DATA_DIR, m, f) + check_qa(DATA_DIR) + check_schema(f, spec, contract)
    audit_block, checks, issues, n_recomputed = check_audit(m, f)
    season_block, warnings_ = check_seasons(m, contract)
    blocking += audit_block + season_block
    blocking += recheck_requests(blocking)
    print(f"layer 1 integrity : {len(blocking)} blocking ({n_recomputed} features recomputed from history)", flush=True)

    # shared frame: played matches with labels and the bootstrap cluster (season + week = one round)
    f = f.assign(ss=season_start(f.season))
    played = f[f.status.eq("played") & f.result.isin(LABELS)].copy()
    played["cluster"] = played.season + "_" + pd.to_datetime(played.date).dt.isocalendar().week.astype(str)
    trdev = played[played.ss.between(splits["train"][0], splits["dev"][1])]

    # layer 2-4 + 6 metrics, layer 5 influence, layer 7 targets
    # measured values only: cells the pipeline filled in (cleaning_log action = imputed, e.g. COVID attendance 0)
    # are not measurements and would fake a break
    measured = m.copy()
    log_file = DATA_DIR / "cleaning_log.csv"
    if log_file.exists():
        log = pd.read_csv(log_file, low_memory=False)
        if "action" in log:
            for col, ids in log[log.action.eq("imputed")].groupby("column").match_id:
                if col in measured:
                    measured.loc[measured.match_id.isin(ids), col] = np.nan
    breaks = measurement_breaks(measured, spec, cfg)
    for b in breaks:
        hit = [c for c in spec.loc[spec.file.eq("features.csv") & spec.model_input_allowed.astype(bool), "column"]
               if b["base"] in c]
        warnings_.append({"code": "S3", "detail": f"{b['column']}: trung bình đổi đột ngột từ mùa {b['season']} "
                                                  f"({b['before']} → {b['after']}, điểm {b['score']}); "
                                                  f"đặc trưng bị ảnh hưởng: {hit}"})
    metrics = feature_metrics(f, spec, splits, cfg, fresh, breaks)
    print(f"layer 2-4 metrics : {len(metrics)} features", flush=True)
    print("layer 5 influence (rolling origin, this takes ~1-2 min):", flush=True)
    tests = score_influence(played, splits, cfg)
    targets, y_warn = profile_targets(trdev, cfg)
    warnings_ += y_warn
    reg = build_registry(metrics, tests, redundancy(trdev, metrics, cfg), cfg)

    # warnings from the registry
    for name, s in fresh.get("sources", {}).items():
        if s.get("stale"):
            hit = reg[reg.source.eq(name) & reg.status.isin(["approved", "conditional"])].feature.tolist()
            warnings_.append({"code": "Q6", "detail": f"nguồn {name} cũ: dữ liệu cuối {s['last_match_with_data']}, "
                                                      f"trễ {s['lag_days']} ngày; đặc trưng bị ảnh hưởng: {hit}"})
    for _, r in reg[reg.status.isin(["approved", "conditional"]) & reg.role.eq("model_input")].iterrows():
        for k in ("psi_train_dev", "psi_train_current"):
            if pd.notna(r[k]) and cfg["psi_warn"] < r[k] <= cfg["psi_conditional"]:
                warnings_.append({"code": "S1", "detail": f"{r.feature}: {k} = {r[k]}"})
        if pd.notna(r.sign_flip_share) and r.sign_flip_share > cfg["sign_flip_share_warn"]:
            warnings_.append({"code": "S2", "detail": f"{r.feature}: đổi dấu Spearman ở {r.sign_flip_share:.0%} số mùa"})
    short = ((trdev.home_window_n5 < 5) | (trdev.away_window_n5 < 5)).mean()
    if short > cfg["short_window_share_warn"]:
        warnings_.append({"code": "Q7", "detail": f"{short:.1%} trận train+dev có cửa sổ phong độ < 5 trận"})
    approved_inputs = reg[reg.status.eq("approved") & reg.role.eq("model_input")].feature.tolist()
    v = vif(trdev[approved_inputs]) if approved_inputs else pd.Series(dtype=float)
    for c, val in v[v > cfg["vif_warn"]].items():
        warnings_.append({"code": "R2", "detail": f"{c}: VIF = {val}"})
    if REQUESTS.exists():
        dr = pd.read_csv(REQUESTS, encoding="utf-8-sig")
        still = dr[dr.status.isin(["open", "accepted"])]
        if len(still):
            warnings_.append({"code": "DR", "detail": f"{len(still)} yêu cầu dữ liệu chưa xong: {still.request_id.tolist()}"})
    n_up = int(m.status.eq("upcoming").sum())
    if n_up == 0:
        warnings_.append({"code": "U1", "detail": "features.csv không có trận sắp đá: predict.py chưa dự đoán được vòng tới"})

    # feedback to TV7: does the trained model still use allowed features?
    OUT.mkdir(parents=True, exist_ok=True)
    prev_file = OUT / "feature_registry.csv"
    previous = pd.read_csv(prev_file) if prev_file.exists() else None
    features_sha = sha256(DATA_DIR / "features.csv")
    warnings_ += check_model(reg, features_sha, previous)

    issues = pd.DataFrame(route(blocking, "BLOCK", cfg) + route(warnings_, "WARN", cfg),
                          columns=["code", "severity", "owner", "notify", "detail", "action"])
    verdict = "FAIL" if blocking else ("PASS_WITH_WARNINGS" if issues.severity.eq("WARN").any() else "PASS")
    use = reg[reg.role.eq("model_input")]
    pick = lambda st, scopes: use[use.status.eq(st) & use.target_scope.isin(scopes)].feature.tolist()
    rep = {
        "schema_version": SCHEMA_VERSION,
        "created_at": datetime.now(timezone(timedelta(hours=7))).isoformat(timespec="seconds"),
        "verdict": verdict,
        "inputs": {
            "data_dir": rel(DATA_DIR),
            "hf_revision": manifest.get("hf_revision", ""),
            "data_schema_version": int(contract["schema_version"]),
            "features_sha256": features_sha,
            "matches_sha256": sha256(DATA_DIR / "matches.csv"),
            "feature_spec_sha256": sha256(DATA_DIR / "feature_spec.csv"),
            "data_contract_sha256": sha256(CONFIG / "data_contract.json"),
            "splits_config_sha256": sha256(CONFIG / "splits.json"),
            "readiness_config_sha256": sha256(CONFIG / "readiness.json"),
            "n_matches": len(m), "latest_played_match": str(pd.to_datetime(m[m.status.eq("played")].date).max().date()),
        },
        "splits": {"train": f"{label_season(splits['train'][0])}-{label_season(splits['train'][1])}",
                   "dev": f"{label_season(splits['dev'][0])}-{label_season(splits['dev'][1])}",
                   "test_from": label_season(splits["test_from"])},
        "splits_config": splits,          # numeric copy for Training on Colab (no config/ folder there)
        "blocking": blocking,
        "warnings": warnings_,
        "issues": issues.to_dict("records"),
        "issues_by_owner": {p: {s: int(n) for s, n in g.severity.value_counts().items()}
                            for p, g in issues.groupby("owner")},
        "upcoming_matches": n_up,
        "targets": targets,
        "feature_sets": {
            "hda_core": pick("approved", ["hda", "both"]),
            "goals_core": pick("approved", ["goals", "both"]),
            "conditional": dict(zip(use[use.status.eq("conditional")].feature, use[use.status.eq("conditional")].condition)),
            "filters": reg[reg.role.eq("filter")].feature.tolist(),
            "benchmark": reg[reg.role.eq("benchmark")].feature.tolist(),
        },
        "registry": "feature_registry.csv",
        "influence_tests": "influence_tests.csv",
        "n_tests": int(tests.delta_hda.notna().sum()),
    }

    reg.to_csv(prev_file, index=False, encoding="utf-8-sig")
    tests.to_csv(OUT / "influence_tests.csv", index=False, encoding="utf-8-sig")
    (OUT / "readiness_report.json").write_text(json.dumps(rep, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    new_requests(blocking, warnings_).to_csv(OUT / "data_requests_new.csv", index=False, encoding="utf-8-sig")
    (OUT / "READINESS_SUMMARY.md").write_text(summary_md(rep, reg, tests, previous), encoding="utf-8")
    issues.to_csv(OUT / "issues.csv", index=False, encoding="utf-8-sig")
    for person in PEOPLE:
        (OUT / f"ISSUES_{person}.md").write_text(issues_md(person, rep, issues), encoding="utf-8")
    publish = DATA_DIR / "readiness"
    publish.mkdir(exist_ok=True)
    for name in ["readiness_report.json", "feature_registry.csv", "influence_tests.csv", "issues.csv",
                 *[f"ISSUES_{p}.md" for p in PEOPLE]]:
        shutil.copy2(OUT / name, publish / name)

    counts = reg[reg.role.eq("model_input")].status.value_counts().to_dict()
    print(f"verdict           : {verdict} ({len(blocking)} blocking, {int(issues.severity.eq('WARN').sum())} warnings)")
    for person, g in issues.groupby("owner"):
        sev = g.severity.value_counts().to_dict()
        print(f"  issues for {person}  : {sev} -> readiness/ISSUES_{person}.md")
    print(f"model inputs      : {counts} | hda_core {rep['feature_sets']['hda_core']}")
    print(f"goals_core        : {rep['feature_sets']['goals_core']}")
    print(f"written           : {OUT} (+ copy in {publish}) in {(datetime.now() - t0).seconds} s")
    return 1 if verdict == "FAIL" else 0


if __name__ == "__main__":
    sys.exit(main())
```

**Giải thích theo lớp:**

| Lớp | Hàm | Mã | Làm gì | Hậu quả khi trượt |
|---|---|---|---|---|
| 1. Toàn vẹn | `check_manifest` | D1 | SHA256 của `matches.csv`, `features.csv`, `feature_spec.csv` khớp khối `outputs` TV2 công bố; số dòng hai bảng bằng nhau | **FAIL** |
| | `check_qa` | D2 | `qa_report.json` không có kiểm tra trượt | **FAIL** |
| | `check_audit` | D3, D4, D7 | dùng lại `audit.py`: khóa, trùng trận, nhãn khớp tỉ số, **tự tính lại 43 đặc trưng từ lịch sử** và so với `features.csv` | **FAIL** |
| | `check_seasons` | D5 | mùa nào khác 380 trận mà chưa khai báo trong `data_contract.json` | **FAIL** |
| | `check_schema` | D6 | cột lạ so với `feature_spec.csv`; `schema_version` lệch hợp đồng | **FAIL** |
| 2. Thời điểm | `decide_status` | T1, T3 | `timing` không phải `pre_match`/`late` → loại (cột rò rỉ). Kèo → chỉ làm mốc so sánh | rejected |
| 3. Chất lượng | `feature_metrics` | Q0, Q1, Q5, Q6, Q7 | Q0: cột chữ. Q1: thiếu theo train/dev/test/mùa hiện tại, mùa "đầy đủ" đầu tiên. Q5: < 2.000 giá trị. Q6: nguồn cũ (`source_freshness.json`). Q7: cột đếm cửa sổ | conditional / rejected |
| 4. Ổn định | `psi`, `measurement_breaks` | S1, S2, S3 | S1: PSI train→dev và train→mùa hiện tại; mùa hiện tại được so với **cùng giai đoạn đầu mùa** của train. S2: Spearman đổi dấu theo mùa. S3: nguồn đổi cách đo | conditional / cảnh báo |
| 5. Ảnh hưởng | `score_influence` | I1–I12 | rolling-origin 2015/16 → 2023/24 (train mọi mùa trước, đánh giá mùa sau). Δ log loss H/D/A (logistic) và Δ NLL Poisson tỉ số. CI 95 % bootstrap theo **vòng đấu** (mùa + tuần), Holm cho so sánh bội | approved / conditional / rejected |
| 6. Dư thừa | `redundancy`, `vif` | R1, R2 | \|ρ\| ≥ 0,90 thì chỉ giữ cột được kiểm định trước; VIF > 10 thì cảnh báo | rejected / cảnh báo |
| 7. Mục tiêu | `profile_targets` | Y1–Y7 | tỉ lệ nhãn, phân tán bàn thắng, tương quan hai đội, 0-0 so với Poisson, đuôi, mùa lệch lợi thế sân nhà | cảnh báo (quyết định họ mô hình) |
| Phản hồi TV7 | `check_model` | M0, M1, M2, CH | đọc `Training ML/models/model_features.json` (do `train.py` ghi): mô hình có đang dùng đặc trưng registry không còn cho phép (M1), dữ liệu có trận mới so với lúc huấn luyện (M2), đặc trưng đang dùng đổi trạng thái (CH) | cảnh báo cho TV7; `run_all.py` tự huấn luyện lại khi có M1 / CH |
| Phân công | `route`, `issues_md` | mọi mã | gắn `owner` / `notify` / `action` từ `issue_owners`, ghi `issues.csv` và `ISSUES_<người>.md`; U1 = không có trận sắp đá | — |

**Quy tắc trạng thái** (`decide_status`, là hàm thuần nên được kiểm thử riêng):
1. Vi phạm T1 / T3 / Q0 / Q5 → `rejected`.
2. Đặc trưng chưa có kiểm định nào → `rejected` (I0). Muốn dùng thì thêm test vào `config/readiness.json`.
3. CI 95 % nằm hẳn dưới 0 ở H/D/A **hoặc** ở tỉ số → `approved`; `target_scope` ghi rõ mục tiêu nào.
4. Δ < 0 nhưng CI chứa 0 → `conditional` ("chỉ dùng nếu cải thiện log loss trên dev").
5. Δ ≥ 0 → `rejected`.
6. Hạ một bậc `approved` → `conditional` kèm điều kiện cụ thể, nếu gặp một trong các trường hợp sau:
   - Q1: thiếu > 30 % hoặc test có lọc → `train_from>=<mùa đầy đủ đầu tiên>`;
   - S1: PSI > 0,25;
   - S3: nguồn đổi cách đo → `train_from>=<mùa đổi>`;
   - Q6: nguồn cũ → `source_fresh(<nguồn>)`.

---

## Bước 5. Chạy cổng và đọc kết quả (30 phút)

```powershell
cd "EDA\reports\eda_matches_features"
python readiness.py
"exit=$LASTEXITCODE"          # 0 = PASS / PASS_WITH_WARNINGS, 1 = FAIL
```

Kết quả mong đợi (đã chạy thử, khoảng 35 giây):

```text
== EDA readiness gate | data: ...\Project\data\clean
layer 1 integrity : 0 blocking (43 features recomputed from history)
layer 2-4 metrics : 98 features
layer 5 influence (rolling origin, this takes ~1-2 min):
  I1    1 cols  d_logloss H/D/A -0.0947 [-0.1066, -0.0815]  d_goals -0.1402 [-0.1589, -0.1206]
  I2    3 cols  d_logloss H/D/A -0.0011 [-0.0022, +0.0001]  d_goals -0.0012 [-0.0029, +0.0007]
  I3    2 cols  d_logloss H/D/A -0.0004 [-0.0010, +0.0002]  d_goals +0.0003 [-0.0005, +0.0010]
  I4    4 cols  d_logloss H/D/A +0.0007 [-0.0000, +0.0014]  d_goals -0.0021 [-0.0039, -0.0004]
  I5    2 cols  d_logloss H/D/A -0.0032 [-0.0061, -0.0003]  d_goals -0.0030 [-0.0073, +0.0013]
  I6    1 cols  d_logloss H/D/A -0.0021 [-0.0042, -0.0001]  d_goals -0.0029 [-0.0055, -0.0004]
  I7    3 cols  d_logloss H/D/A -0.0001 [-0.0013, +0.0011]  d_goals +0.0007 [-0.0008, +0.0020]
  I8    3 cols  d_logloss H/D/A +0.0002 [-0.0010, +0.0015]  d_goals -0.0006 [-0.0020, +0.0009]
  I9    1 cols  d_logloss H/D/A -0.0007 [-0.0023, +0.0008]  d_goals -0.0007 [-0.0019, +0.0004]
  I10   6 cols  d_logloss H/D/A +0.0008 [-0.0006, +0.0021]  d_goals -0.0031 [-0.0054, -0.0007]
  I11   6 cols  d_logloss H/D/A +0.0004 [-0.0010, +0.0018]  d_goals +0.0004 [-0.0008, +0.0015]
  I12   6 cols  d_logloss H/D/A +0.0002 [-0.0039, +0.0041]  d_goals -0.0014 [-0.0050, +0.0019]
verdict           : PASS_WITH_WARNINGS (0 blocking, 19 warnings)
  issues for TV1  : {'WARN': 1} -> readiness/ISSUES_TV1.md
  issues for TV2  : {'WARN': 4, 'INFO': 2} -> readiness/ISSUES_TV2.md
  issues for TV4  : {'WARN': 13} -> readiness/ISSUES_TV4.md
  issues for TV7  : {'WARN': 1} -> readiness/ISSUES_TV7.md
model inputs      : {'rejected': 62, 'conditional': 17, 'approved': 10} | hda_core ['elo_diff']
goals_core        : ['elo_diff', 'home_goals_for5', 'home_goals_against5', 'home_home_points5', 'home_home_goals_for5', 'home_home_goals_against5', 'away_goals_for5', 'away_goals_against5', 'away_away_goals_for5', 'away_away_goals_against5']
written           : ...\Project\EDA\reports\eda_matches_features\readiness (+ copy in ...\Project\data\clean\readiness) in 18 s
```

**Đọc kết quả, những phát hiện chính (đưa vào báo cáo):**

| Phát hiện | Bằng chứng | Quyết định của cổng |
|---|---|---|
| **Elo là thông tin mạnh nhất**, áp đảo mọi nhóm khác | I1: Δ H/D/A −0,0947 [−0,1066; −0,0815], Δ tỉ số −0,140 | `elo_diff` approved cho cả hai mục tiêu |
| Phong độ 5 trận và bảng xếp hạng chỉ thêm **rất ít** sau Elo | I2: −0,0011 [−0,0022; +0,0001]; I3: −0,0004 (CI chứa 0) | conditional: TV7 được dùng nếu dev cải thiện |
| Bàn thắng/thua tách nhà–khách và phong độ đúng sân giúp **dự đoán số bàn**, không giúp H/D/A | I4: Δ tỉ số −0,0021 [−0,0039; −0,0004]; I10: −0,0031 [−0,0054; −0,0007]; Δ H/D/A ≥ 0 | approved với `target_scope = goals`. Đây là căn cứ cho bộ cột của mô hình Poisson |
| xG có ích cho H/D/A | I5: −0,0032 [−0,0061; −0,0003] trên 3.378 trận có xG | conditional: `train_from>=2014/15; xg_n5>=3; source_fresh(understat)`. **Understat đang STALE** (Q6) |
| Sút trúng đích có ích cả hai mục tiêu, **nhưng nguồn đổi cách đo từ 2013/14** | I6: −0,0021 / −0,0029; S3: tỉ lệ sút trúng/sút 0,55 → 0,34, trung bình đội nhà 7,94 → 4,80 | conditional `train_from>=2013/14`; mở DR-008 cho TV2 |
| `position_diff` gần như trùng `diff_ppg` | Spearman \|ρ\| = 0,955 | `position_diff` rejected (R1). **Ảnh hưởng mô hình M3** (xem Bước 10) |
| Đối đầu, lịch thi đấu, FotMob, lợi thế sân theo thời kỳ: không có bằng chứng | I8, I11, I12, I9: CI chứa 0 hoặc Δ ≥ 0 | rejected hoặc conditional |
| Kèo nhà cái | chưa có thời điểm thu thập (T3) | chỉ làm mốc so sánh |
| Tính chất mục tiêu | H 46,0 % · D 24,6 % · A 29,3 %; phương sai/trung bình 1,11 / 1,14; tương quan hai đội −0,083; 0-0 thực tế 7,5 % so với Poisson 6,7 %; 3,8 % trận có đội ghi ≥ 5 bàn | Poisson dùng được, có cơ sở cho hiệu chỉnh Dixon–Coles, lưới tỉ số 0–10 |
| Mùa COVID | 2020/21 đội nhà thắng 37,9 % so với 46,4 % (z = −3,31) | cảnh báo Y7; ủng hộ DR-006 (`no_crowd`) |

**Ai phải làm gì:** mở `readiness/ISSUES_TV2.md` hoặc `readiness/ISSUES_TV7.md`. Mỗi file có hai phần:
- *Bạn chịu trách nhiệm*: việc người đó phải sửa.
- *Để biết*: người khác sửa, nhưng ảnh hưởng tới người đó.

Khi FAIL, đầu file ghi rõ "Huấn luyện đang bị chặn. Người phải sửa: …".

**Kiểm tra nhanh các file đầu ra** (ở thư mục `EDA\reports\eda_matches_features`):

```powershell
python -c "import pandas as pd; r = pd.read_csv('readiness/feature_registry.csv'); print(len(r)); print(r.groupby(['role', 'status']).size())"
```

Mong đợi: 98 dòng. `model_input`: 10 approved, 17 conditional, 62 rejected; `filter`: 6 approved; `benchmark`: 3 rejected.

> **Vì sao H2 ở notebook "CÓ ÍCH" mà ở đây phong độ chỉ "conditional"?** Notebook gộp 5 cột (phong độ + `diff_ppg` + `position_diff`) vào một kiểm định và bootstrap **theo từng trận**. Cổng tách thành I2 và I3, và bootstrap **theo vòng đấu**: các trận cùng vòng có chung bối cảnh (lịch, thời tiết, phong độ cả giải) nên không độc lập, và CI theo vòng trung thực hơn. Tổng mức cải thiện gần như giống nhau (notebook −0,0015; I2 + I3 ở đây ≈ −0,0011 − 0,0004), chỉ CI rộng hơn một chút. Đây là điểm nên trình bày với người chấm như một quyết định phương pháp, không phải mâu thuẫn.

---

## Bước 6. Kiểm thử (20 phút)

Tạo `EDA/tests/test_readiness.py`:

```python
"""Contract tests for the EDA readiness gate.   Run from the project root:  python -m pytest EDA/tests -q"""
import json
import shutil
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "reports" / "eda_matches_features"))
import readiness as rd  # noqa: E402

CFG = rd.load_json(rd.CONFIG / "readiness.json")
HAS_DATA = (rd.DATA_DIR / "features.csv").exists()
needs_data = pytest.mark.skipif(not HAS_DATA, reason="data/clean not found")


def feature(**kw):
    """A clean, numeric, pre-match model input; override fields per test."""
    base = dict(availability="pre_match", role="model_input", numeric=True, n_valid_trdev=7000, missing_train=0.0,
                first_valid_season="2000/01", first_dense_season="2000/01", psi_train_dev=0.01,
                psi_train_current=0.02, source="football_data", source_stale=False)
    base.update(kw)
    return base


USEFUL = {"test_id": "I1", "filter": "", "outcome_hda": "useful", "outcome_goals": "no_gain"}


# ---------------------------------------------------------------- feature decisions (pure function)
def test_useful_clean_feature_is_approved():
    status, cond, reasons, scope = rd.decide_status(feature(), USEFUL, CFG)
    assert (status, scope) == ("approved", "hda") and reasons == ["I1"]


def test_post_match_column_is_rejected_T1_even_if_useful():   # e.g. home_goals copied into home_cheat
    status, _, reasons, _ = rd.decide_status(feature(availability="post_match"), USEFUL, CFG)
    assert status == "rejected" and reasons == ["T1"]


def test_60pct_missing_becomes_conditional_with_train_window():
    status, cond, reasons, _ = rd.decide_status(feature(missing_train=0.6, first_dense_season="2015/16"), USEFUL, CFG)
    assert status == "conditional" and "Q1" in reasons and "train_from>=2015/16" in cond


def test_stale_source_becomes_conditional_Q6():
    status, cond, reasons, _ = rd.decide_status(feature(source="understat", source_stale=True), USEFUL, CFG)
    assert status == "conditional" and "Q6" in reasons and "source_fresh(understat)" in cond


def test_measurement_break_becomes_conditional_S3():
    status, cond, reasons, _ = rd.decide_status(feature(break_season="2013/14"), USEFUL, CFG)
    assert status == "conditional" and "S3" in reasons and "train_from>=2013/14" in cond


@needs_data
def test_shots_on_target_definition_change_is_detected(data):
    m, _, spec, _ = data
    breaks = {b["column"]: b["season"] for b in rd.measurement_breaks(m, spec, CFG)}
    assert breaks.get("home_shots_on_target") == "2013/14" and breaks.get("away_shots_on_target") == "2013/14"


def test_odds_are_benchmark_only_T3():
    status, _, reasons, _ = rd.decide_status(feature(role="benchmark"), USEFUL, CFG)
    assert status == "rejected" and reasons == ["T3"]


def test_untested_feature_is_not_approved():
    assert rd.decide_status(feature(), None, CFG)[0] == "rejected"


def test_no_gain_is_rejected():
    test = {**USEFUL, "outcome_hda": "no_gain"}
    assert rd.decide_status(feature(), test, CFG)[0] == "rejected"


def test_bootstrap_sees_a_real_improvement_and_no_effect():
    rng = np.random.default_rng(0)
    clusters = np.repeat(np.arange(300), 10)
    d, lo, hi, p = rd.cluster_bootstrap(rng.normal(-0.01, 0.05, 3000), clusters, 1000, 0)
    assert hi < 0 and p < 0.05
    d, lo, hi, p = rd.cluster_bootstrap(rng.normal(0, 0.05, 3000), clusters, 1000, 0)
    assert lo < 0 < hi


# ---------------------------------------------------------------- layer 1 on real data (copied to a temp folder)
@pytest.fixture(scope="module")
def data():
    m = pd.read_csv(rd.DATA_DIR / "matches.csv", low_memory=False)
    f = pd.read_csv(rd.DATA_DIR / "features.csv", low_memory=False)
    spec = pd.read_csv(rd.DATA_DIR / "feature_spec.csv")
    contract = rd.load_json(rd.CONFIG / "data_contract.json")
    return m, f, spec, contract


@needs_data
def test_published_data_passes_layer1(data):
    m, f, spec, contract = data
    assert rd.check_manifest(rd.DATA_DIR, m, f) == []
    assert rd.check_qa(rd.DATA_DIR) == []
    assert rd.check_schema(f, spec, contract) == []
    assert rd.check_seasons(m, contract)[0] == []


@needs_data
def test_edited_features_csv_fails_D1(data, tmp_path):
    m, f, _, _ = data
    for name in ["features.csv", "matches.csv", "feature_spec.csv", "source_manifest.json"]:
        shutil.copy2(rd.DATA_DIR / name, tmp_path / name)
    with open(tmp_path / "features.csv", "ab") as fh:     # one extra byte after TV2 published the file
        fh.write(b"\n")
    out = rd.check_manifest(tmp_path, m, f)
    assert [o["code"] for o in out] == ["D1"] and "features.csv" in out[0]["detail"]


@needs_data
def test_unknown_column_fails_D6_with_its_name(data):
    m, f, spec, contract = data
    out = rd.check_schema(f.assign(cot_thu=1), spec, contract)
    assert out[0]["code"] == "D6" and "cot_thu" in out[0]["detail"]


@needs_data
def test_schema_version_mismatch_fails_D6(data):
    m, f, spec, contract = data
    assert rd.check_schema(f, spec, {**contract, "schema_version": contract["schema_version"] + 1})[0]["code"] == "D6"


def test_failed_qa_fails_D2(tmp_path):
    (tmp_path / "qa_report.json").write_text(json.dumps({"failed": ["result matches score"]}), encoding="utf-8")
    assert rd.check_qa(tmp_path)[0]["code"] == "D2"


@needs_data
def test_undeclared_short_season_fails_D5(data):
    m, _, _, contract = data
    short = m.drop(m.index[m.season.eq("2010/11")][:5])
    block, _ = rd.check_seasons(short, contract)
    assert block and "2010/11" in block[0]["detail"]


# ---------------------------------------------------------------- routing: who has to fix what
ALL_CODES = ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "DR", "Q6", "Q7", "S1", "S2", "S3", "R2", "Y7", "U1",
             "M0", "M1", "M2", "CH"]


def test_every_check_code_has_an_owner_and_an_action():
    owners = CFG["issue_owners"]
    assert set(ALL_CODES) <= set(owners)
    assert all(o["owner"] in rd.PEOPLE and o["action"] for o in owners.values())


def test_data_problem_goes_to_TV2_and_TV7_is_told():
    r = rd.route([{"code": "D6", "detail": "cột lạ"}], "BLOCK", CFG)[0]
    assert r["owner"] == "TV2" and "TV7" in r["notify"].split(",") and r["severity"] == "BLOCK"


def test_issue_files_split_by_person():
    issues = pd.DataFrame(rd.route([{"code": "D6", "detail": "cột lạ"}, {"code": "M1", "detail": "position_diff"}],
                                   "WARN", CFG))
    rep = {"verdict": "FAIL", "created_at": "t", "inputs": {"features_sha256": "a" * 64, "n_matches": 1}}
    tv2, tv7 = rd.issues_md("TV2", rep, issues), rd.issues_md("TV7", rep, issues)
    assert "cột lạ" in tv2.split("## Để biết")[0] and "position_diff" not in tv2
    assert "position_diff" in tv7.split("## Để biết")[0] and "cột lạ" in tv7.split("## Để biết")[1]


def test_model_using_rejected_feature_is_reported_to_TV7(tmp_path, monkeypatch):
    reg = pd.DataFrame({"feature": ["elo_diff", "position_diff"], "role": ["model_input"] * 2,
                        "status": ["approved", "rejected"], "target_scope": ["both", "none"]})
    mf = tmp_path / "model_features.json"
    mf.write_text(json.dumps({"features_sha256": "x", "models": {"main": {"hda": ["elo_diff", "position_diff", "lam_diff"]}}}),
                  encoding="utf-8")
    monkeypatch.setattr(rd, "MODEL_FEATURES", mf)
    codes = {o["code"]: o["detail"] for o in rd.check_model(reg, "y", None)}
    assert "position_diff" in codes["M1"] and "lam_diff" not in codes["M1"] and "M2" in codes
    monkeypatch.setattr(rd, "MODEL_FEATURES", tmp_path / "missing.json")
    assert rd.check_model(reg, "y", None)[0]["code"] == "M0"


def test_fixed_request_is_reopened_when_check_still_fails(tmp_path, monkeypatch):
    p = tmp_path / "data_requests.csv"
    pd.DataFrame([{"request_id": "DR-001", "check_code": "D6", "status": "fixed"}]).to_csv(p, index=False)
    monkeypatch.setattr(rd, "REQUESTS", p)
    assert rd.recheck_requests([{"code": "D6", "detail": "x"}])[0]["code"] == "DR"
    assert rd.recheck_requests([]) == []
```

Chạy ở **gốc dự án**:

```powershell
python -m pytest EDA/tests -q
# .....................   21 passed in ~3s
```

Các kiểm thử bám đúng mục 6.6 và 9.3 của thiết kế:
- cột rò rỉ (`post_match`) bị loại T1 dù "có ích";
- cột thiếu 60 % thành `conditional` kèm `train_from`;
- nguồn cũ thành `conditional` (Q6);
- nguồn đổi cách đo thành `conditional` (S3), và phát hiện đúng mùa 2013/14 trên dữ liệu thật;
- sửa 1 byte `features.csv` → D1;
- thêm cột lạ → D6 có tên cột;
- lệch `schema_version` → D6;
- QA trượt → D2;
- mùa thiếu trận chưa khai báo → D5;
- yêu cầu đánh `fixed` mà kiểm tra vẫn trượt → mở lại;
- mọi mã kiểm tra đều có người sửa và việc cần làm;
- lỗi dữ liệu (D6) giao cho TV2 và báo TV7;
- `ISSUES_TV2.md` / `ISSUES_TV7.md` tách đúng phần của từng người;
- mô hình dùng đặc trưng bị loại → M1 cho TV7.

**Kịch bản trình diễn cho người chấm** (sửa dữ liệu thì cổng chặn). Làm trên **bản sao**, không đụng dữ liệu thật:

```powershell
# ở gốc dự án
Copy-Item -Recurse data\clean "$env:TEMP\clean_tamper"
Add-Content "$env:TEMP\clean_tamper\features.csv" ""          # thêm 1 dòng trống = sửa file sau khi TV2 công bố
$env:EPL_DATA_DIR = "$env:TEMP\clean_tamper"; $env:EPL_READINESS_OUT = "$env:TEMP\readiness_tamper"
python "EDA\reports\eda_matches_features\readiness.py"; "exit=$LASTEXITCODE"
Remove-Item Env:EPL_DATA_DIR, Env:EPL_READINESS_OUT
Remove-Item -Recurse -Force "$env:TEMP\clean_tamper", "$env:TEMP\readiness_tamper"
```

Mong đợi: dòng `layer 1 integrity : 1 blocking ...`, sau đó `verdict : FAIL (1 blocking, ...)` và `exit=1`. Chụp màn hình để đưa vào báo cáo.

---

## Bước 7. Viết giải thích cảnh báo (40 phút)

Cổng cố ý **không tự quyết** những gì cần hiểu biết về bóng đá: đặc trưng `conditional` vì độ trôi (S1) hay đổi cách đo (S3) phải có một câu giải thích của người phân tích. Tạo `EDA/reports/eda_matches_features/readiness/GIAI_THICH.md`. Nội dung dưới đây đã được kiểm chứng bằng số liệu thật, chỉ cần chép rồi bổ sung nếu muốn:

```markdown
# Giải thích các cảnh báo của cổng Data Readiness (TV4)

| Đặc trưng / mã | Số liệu | Giải thích | Hành động |
|---|---|---|---|
| `*_shots_on_target5` (S3, S1) | Tỉ lệ sút trúng đích / tổng cú sút: 0,47–0,56 các mùa 2000/01–2012/13, rồi 0,32–0,35 từ 2013/14 đến nay. Trung bình sút trúng đích đội nhà 7,94 → 4,80 | Bước nhảy xảy ra trong một mùa rồi đứng yên, trong khi tổng cú sút gần như không đổi (12–15 mỗi trận), nên nhiều khả năng **nguồn football-data đổi định nghĩa "sút trúng đích"** từ 2013/14 chứ không phải lối chơi thay đổi (TV2 xác minh ở DR-008). Trộn hai thời kỳ làm mô hình học sai thang đo | Chỉ huấn luyện từ 2013/14 cho nhóm này; mở DR-008 cho TV2 |
| `league_home_adv380` (S1) | Trung bình 0,166 (train) → 0,155 (dev) → 0,108 (mùa này) | Lợi thế sân nhà ở Ngoại hạng Anh giảm dần qua thời gian (xu hướng đã biết, mạnh thêm sau COVID). Đặc trưng này **được thiết kế** để theo xu hướng, nên trôi là đúng bản chất | Giữ conditional; nếu dùng, chỉ dùng qua mô hình có kiểm định trên dev |
| `home_opp_elo5`, `away_opp_elo5` (S1) | Elo trung bình theo thời kỳ: 1508 (2000–04) → 1527 (2010–14) → 1544 (2025–) | Elo bị "lạm phát": đội xuống hạng thường rời giải với Elo thấp hơn mức 1450 mà đội lên hạng mang vào, nên tổng Elo của giải tăng dần; mức tuyệt đối của Elo đối thủ vì thế trôi lên. `elo_diff` là hiệu số nên gần như không bị ảnh hưởng | Không dùng mức Elo tuyệt đối; dùng `elo_diff` |
| `away_away_points5` (S1, 0,27) | Độ lệch chuẩn 0,68 (train) → 0,58 (mùa này) | Mùa hiện tại mới 110 trận, cửa sổ 5 trận sân khách còn trải sang mùa trước; mức trôi sát ngưỡng | Theo dõi lại sau 10 vòng nữa |
| S1 cảnh báo nhẹ (0,10–0,25) | `elo_diff`, các cột phong độ bàn thắng | Mùa hiện tại mới 110 trận nên PSI dao động; đã so với cùng giai đoạn đầu mùa của train | Không hành động |
| Q6 Understat | Dữ liệu cuối 31/10, trễ 23 ngày, phủ 88/110 trận mùa này | Lỗi crawler (DR-003, TV1 xử lý) | Khi dự đoán vòng tới: tắt nhóm xG, dùng mô hình không xG |
| Y7 mùa 2020/21 | Đội nhà thắng 37,9 % so với 46,4 % (z = −3,31) | Sân không khán giả do COVID | Ủng hộ DR-006 (`no_crowd`) hoặc trọng số mẫu |
| D5 2003/04, 2004/05 | 335 trận mỗi mùa | Thiếu trong nguồn gốc, đã khai báo trong `data_contract.json` | Không hành động |
```

Sau đó mở `EDA/reports/README.md` (file viết tay; `report.md` thì **không** sửa tay vì `run_eda.py` sinh lại mỗi lần chạy) và thêm dòng liên kết tới trang tóm tắt (đáp ứng mục 5.3 của thiết kế):

```markdown
**Cổng Data Readiness:** [tóm tắt](eda_matches_features/readiness/READINESS_SUMMARY.md) · [giải thích cảnh báo](eda_matches_features/readiness/GIAI_THICH.md) · [việc của từng người](eda_matches_features/readiness/issues.csv)
```

---

## Bước 8. Sổ yêu cầu `docs/data_requests.csv` (15 phút)

Cổng đã tự sinh `readiness/data_requests_new.csv` với 2 dòng S3 (sút trúng đích nhà và khách). Gộp lại thành **một** yêu cầu và thêm dòng sau vào cuối `docs/data_requests.csv` (repo chính; giữ mã hóa *UTF-8 with BOM*):

```csv
DR-008,rule_change,S3,WARN,"home_shots_on_target, away_shots_on_target",,"readiness S3: tỉ lệ sút trúng đích/sút 0,55 → 0,34 từ mùa 2013/14; trung bình đội nhà 7,94 → 4,80, tổng cú sút không đổi",Xác minh định nghĩa sút trúng đích của football-data; thêm cờ thời kỳ đo hoặc chỉ dùng *_shots_on_target5 từ 2013/14,TV2,open,,
```

Thêm luôn DR-009 (cảnh báo U1: `features.csv` không có trận sắp đá trong phần lớn tuần, nên `predict.py` không có gì để dự đoán):

```csv
DR-009,feature_request,U1,WARN,matches.csv (status = upcoming),,"readiness U1 / predict.py: vòng tới chỉ được thêm khi còn <= 1 ngày (NEXT_ROUND_WINDOW), nên 6/7 ngày trong tuần features.csv có 0 trận sắp đá",Nới NEXT_ROUND_WINDOW trong update_current_season.py lên 7 ngày để dự đoán được cả tuần,TV2,open,,
```

Khi dòng này ở trạng thái `open`, lần chạy sau sẽ không sinh lại yêu cầu S3 / U1. DR-001 không cần sửa gì: cổng tự kiểm tra lại mọi yêu cầu `fixed`, và nếu D6 trượt trở lại thì báo mã `DR` để mở lại.

---

## Bước 9. Commit và nhờ TV2 upload (20 phút)

Hai repo khác nhau, vì `EDA/` là clone riêng:

```powershell
# 1) Repo EDA (nhánh EDA)
cd EDA
git add reports/eda_matches_features tests
git status --short          # xem lại: feature_catalog.py, run_eda.py, readiness.py, readiness/, report.*, figures/, tests/
git commit -m "EDA: data readiness gate (readiness_report.json, feature_registry.csv) reading TV2 data contract"
git push                    # đẩy luôn commit 950e797 còn treo
cd ..

# 2) Repo chính: cấu hình dùng chung + sổ yêu cầu
git add config/splits.json config/readiness.json docs/data_requests.csv
git commit -m "Config: splits and readiness thresholds shared by EDA and Training; DR-008"
git push
```

Nhắn TV2 chạy lại `python upload.py` để thư mục `data/clean/readiness/` (do `readiness.py` chép sang) lên HF `clean/readiness/`. TV7 trên Colab tải từ đó.

> **Mỗi khi TV2 chạy lại `run_prepare.py` có trận mới**, SHA256 của `features.csv` đổi, nên phải chạy lại `python readiness.py` (35 giây). Nếu không, TV7 bị chặn với thông báo "features.csv khác bản EDA đã duyệt". Đây là hành vi đúng của cổng.

---

## Bước 10. Bàn giao cho TV7 (Training) (15 phút)

Tin nhắn mẫu:

> **[TV4] Cổng EDA Data Readiness: PASS_WITH_WARNINGS (0 lỗi chặn) cho bộ 9.900 trận, features.csv `601d3d14cd9e…`**
> - Đầu ra ở `EDA/reports/eda_matches_features/readiness/` và trên HF `clean/readiness/`: `readiness_report.json`, `feature_registry.csv`, `influence_tests.csv`, `READINESS_SUMMARY.md`.
> - **H/D/A:** chỉ `elo_diff` đạt mức approved. Phong độ 5 trận, `diff_ppg`, `diff_perf_vs_elo5`, xG (từ 2014/15), sút trúng đích (từ 2013/14) là conditional: được dùng nếu cải thiện log loss trên dev.
> - **Số bàn (Poisson):** approved `elo_diff`, `home/away_goals_for5`, `home/away_goals_against5`, `home_home_*`, `away_away_goals_*`. 7/9 cột của `POI_FEATS` hiện tại đã approved. Riêng `diff_xg5`, `diff_xga5` chỉ có bằng chứng cho H/D/A; với số bàn, CI chứa 0 (I5: −0,0030 [−0,0073; +0,0013]). Đề nghị so Poisson có/không xG trên dev.
> - **M3 cần sửa:** `position_diff` bị loại vì gần trùng `diff_ppg` (|ρ| = 0,955). Đề nghị chạy lại M3 với 5 cột và so trên dev.
> - **Bỏ `LEAK_THRESHOLD = 0.55`** trong notebook: rò rỉ đã được xác định bằng thời điểm (T1) trong `feature_spec.csv`, không bằng tương quan.
> - **Understat đang cũ (Q6):** khi dự đoán vòng tới, dùng mô hình không có xG.
> - Ranh giới train/dev/test đọc từ `config/splits.json` (đúng như notebook đang dùng).

Phía TV7 đã có sẵn `Training ML/readiness_gate.py`: đọc cổng, kiểm tra SHA256, dừng kèm **tên người sửa** khi FAIL, lọc đặc trưng theo registry. `train.py` và `predict.py` gọi nó. Hướng dẫn đầy đủ cho TV7: [GIAO_CONG_VIEC_THANH_VIEN_7.md](GIAO_CONG_VIEC_THANH_VIEN_7.md).

---

## Checklist cuối ngày

- [ ] `python run_eda.py` chạy hết, in `98 feature candidates`, không còn `KeyError`
- [ ] `config/splits.json`, `config/readiness.json` đã chốt cùng TV7
- [ ] `python readiness.py` cho `PASS_WITH_WARNINGS`, exit code 0
- [ ] `feature_registry.csv` có 98 dòng (10 approved, 17 conditional, 62 rejected, 6 filter, 3 benchmark)
- [ ] `python -m pytest EDA/tests -q` → 21 passed
- [ ] Kịch bản sửa dữ liệu cho `FAIL` + exit 1; đã chụp màn hình
- [ ] `readiness/GIAI_THICH.md` đã viết; `report.md` có liên kết tới trang tóm tắt
- [ ] DR-008 đã thêm vào `docs/data_requests.csv`
- [ ] Đã commit + push hai repo; TV2 đã `upload.py`; HF có `clean/readiness/`
- [ ] Đã gửi tin bàn giao + đoạn code cho TV7

## Sự cố thường gặp

| Triệu chứng | Nguyên nhân | Cách xử lý |
|---|---|---|
| `ModuleNotFoundError: No module named 'sklearn'` (hoặc pandas, scipy) | thiếu thư viện | `pip install pandas numpy scipy scikit-learn matplotlib pytest` |
| `KeyError: 'window_n5'` khi chạy `run_eda.py` | chưa làm Bước 1, hoặc không có `feature_spec.csv` | làm Bước 1; kiểm tra `data/clean/feature_spec.csv` tồn tại |
| `FAIL D6 - chưa có mô tả cho cột ...; cần feature_spec.csv của TV2` | dữ liệu cũ (HF chưa được TV2 upload bản mới) | nhờ TV2 chạy `upload.py`, tải lại (Bước 0) |
| `FileNotFoundError ... data\clean\...` | máy chưa có `data/clean` | tải từ HF (Bước 0) hoặc đặt `$env:EPL_DATA_DIR` tới thư mục `clean` của bạn |
| `FileNotFoundError ... config\splits.json` | chưa làm Bước 3 | tạo hai file cấu hình ở `config/` gốc dự án |
| `verdict : FAIL`, mã D1 | `features.csv` khác bản TV2 công bố (sửa tay, tải thiếu, hoặc TV2 chạy lại mà chưa chạy `contract.py`) | tải lại cả thư mục `clean/`; hoặc nhờ TV2 chạy lại `run_prepare.py` |
| `verdict : FAIL`, mã D6 sau khi TV2 thêm cột | TV2 thêm cột nhưng chưa tăng `schema_version` hoặc chưa mô tả | báo TV2 (quy trình trong `CHANGELOG_SCHEMA.md`) |
| `UnicodeEncodeError: 'charmap'` khi tự thêm `print` tiếng Việt | console Windows cp1252 | in tiếng Anh, hoặc `$env:PYTHONIOENCODING = "utf-8"` |
| TV7 báo "features.csv khác bản EDA đã duyệt" | TV2 vừa chạy lại pipeline có trận mới | chạy lại `python readiness.py` rồi nhờ TV2 `upload.py` |
