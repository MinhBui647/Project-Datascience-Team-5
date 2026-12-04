# GIAO CÔNG VIỆC – THÀNH VIÊN 7 (Training & dự đoán, sau cổng EDA readiness)

> **Mục tiêu:** huấn luyện và dự đoán **chỉ trên dữ liệu và đặc trưng mà cổng EDA đã duyệt**. Khi có vấn đề, luôn biết **ai phải sửa**: lỗi dữ liệu thì TV2, crawler thì TV1, cổng thì TV4, mô hình thì TV7. Luồng: TV2 `run_prepare.py` → TV4 `readiness.py` → TV7 `train.py` → TV7 `predict.py`, chạy cả chuỗi bằng `python run_all.py`. Thiết kế gốc: [THIET_KE_EDA_DATA_READINESS.md](THIET_KE_EDA_DATA_READINESS.md) mục 6.5, 7. Phần của TV2: [GIAO_CONG_VIEC_THANH_VIEN_2.md](GIAO_CONG_VIEC_THANH_VIEN_2.md); phần của TV4: [GIAO_CONG_VIEC_THANH_VIEN_4.md](GIAO_CONG_VIEC_THANH_VIEN_4.md).
>
> ### ✅ Trạng thái 30/11/2026: code đã có trên repo và đã chạy thật
> - `python run_all.py --eda` chạy hết trong 1 phút 51 giây, exit 0.
>   - TV2 kéo crawler revision `362720e`: 9.910 trận (6 sắp đá), QA 124/124.
>   - Cổng ra PASS_WITH_WARNINGS.
>   - Huấn luyện: test log loss **1,0125** (nhà cái 0,9969, tần suất 1,0827).
>   - **Dự đoán xong 6 trận vòng 12** với cờ `ok`.
> - **`train.py` chép đúng notebook:** với đúng 6 cột M3 và tập test 840 trận của notebook, log loss 1,01179 so với 1,01177 ở `run_info.json`; ρ Dixon–Coles −0,0351 so với −0,0351.
> - **33/33 kiểm thử đạt:** 12 của TV7 (`Training ML/tests`) và 21 của EDA.
> - **4 kịch bản lỗi đều ra đúng người sửa** (Bước 6).
>
> **Việc còn lại cho TV7:**
> - Đọc hiểu code và kết quả (Bước 1–5).
> - Sửa notebook trên Colab (Bước 7).
> - Quyết định 3 điểm mô hình (Bước 8).
> - Bàn giao cho TV6 / TV8 (Bước 9).

---

## 0. Luồng và ai biết gì

```text
TV2 run_prepare.py ──► data/clean/ (features.csv + hợp đồng: feature_spec, manifest SHA256, source_freshness)
        ▲   stage 8: in "issues for TV2" + DR mở                  │
        │                                                         ▼
        │                         TV4 readiness.py ──► data/clean/readiness/
        │                                │   readiness_report.json (PASS / PASS_WITH_WARNINGS / FAIL, SHA256)
        └──── ISSUES_TV2.md ◄────────────┤   feature_registry.csv (approved / conditional / rejected)
                                         │   issues.csv: mỗi vấn đề có owner (người sửa) + notify (người cần biết)
              ISSUES_TV7.md ◄────────────┘   ISSUES_TV1/TV2/TV4/TV7.md
                    │                                ▲
                    ▼                                │ model_features.json (mô hình đang dùng cột nào)
TV7 train.py (cổng huấn luyện) ──► Training ML/models/ ─┘
TV7 predict.py (cổng phục vụ) ──► Training ML/outputs/predictions.csv ──► TV6 dashboard
```

| Khi xảy ra | TV2 biết qua | TV7 biết qua | Ai sửa | Luồng làm gì |
|---|---|---|---|---|
| Dữ liệu sai / bị sửa sau công bố (D1–D7), mùa thiếu (D5), cột chưa mô tả (D6) | cuối `run_prepare.py` (stage 8), `ISSUES_TV2.md` mục "Bạn chịu trách nhiệm" | `train.py` / `predict.py` dừng: "Lỗi thuộc TV2 … TV7 không cần sửa code"; `ISSUES_TV7.md` mục "Để biết" | **TV2** | `run_all.py` dừng ở cổng (exit 2), không huấn luyện, không dự đoán |
| Nguồn cũ, ví dụ Understat dừng 31/10 (Q6) | stage 8, `ISSUES_TV2.md` "Để biết" | `[gate] WARN Q6 (TV1 sửa)`; `predict.py` tự chuyển mô hình dự phòng nếu mô hình chính dùng nguồn đó | **TV1** | vẫn dự đoán, cờ `fallback_model` |
| Nguồn đổi cách đo, ví dụ sút trúng đích từ 2013/14 (S3) | stage 8, DR-008 | `[gate] WARN S3 (TV2 sửa)` | **TV2** (xác minh), TV7 (chỉ dùng từ 2013/14) | đặc trưng thành conditional, `train.py` không dùng |
| Không có trận sắp đá (U1) | stage 8, DR-009 | `predict.py`: "predictions.csv rỗng. Người sửa: TV2" | **TV2** | `predictions.csv` rỗng, exit 0 |
| Mô hình dùng đặc trưng bị loại (M1) / đặc trưng đang dùng đổi trạng thái (CH) | — | `ISSUES_TV7.md` "Bạn chịu trách nhiệm"; `predict.py` dùng dự phòng, cờ `model_outdated` | **TV7** | `run_all.py` **tự huấn luyện lại** |
| Có trận mới so với lúc huấn luyện (M2) | — | `ISSUES_TV7.md` (INFO) | TV7 (tùy chọn) | dự đoán bằng mô hình cũ; `--train` để huấn luyện lại |
| Chưa có báo cáo cổng / dữ liệu đổi mà chưa chạy lại cổng | — | `train.py` dừng: "Người sửa: TV4 (chạy lại cổng)" | **TV4** | `run_all.py` luôn chạy cổng trước nên không gặp |

## Lịch làm (gợi ý)

| Thời lượng | Bước |
|---|---|
| 15 phút | Bước 0 – chuẩn bị |
| 45 phút | Bước 1–4 – đọc code `readiness_gate.py`, `train.py`, `predict.py` |
| 15 phút | Bước 5 – chạy `run_all.py` |
| 30 phút | Bước 6 – kiểm thử + 2 kịch bản trình diễn |
| 40 phút | Bước 7 – sửa notebook Colab |
| 30 phút | Bước 8 – 3 quyết định mô hình |
| 20 phút | Bước 9 – bàn giao TV6, TV8 |

---

## Bước 0. Chuẩn bị (15 phút)

```powershell
# ở gốc dự án
pip install -r requirements.txt scipy scikit-learn joblib pytest
git pull                                   # lấy run_all.py, config/, Training ML/*.py, docs/
Test-Path data\clean\readiness\readiness_report.json, config\splits.json, "Training ML\train.py"   # 3 x True
```

Nếu máy chưa có `data/clean` (thư mục `data/` không nằm trong Git), tải từ Hugging Face. Thư mục `clean/readiness/` đi kèm sau khi TV2 chạy `upload.py`:

```powershell
python -c "from huggingface_hub import snapshot_download; snapshot_download('Toibinguz/epl-premier-league-dataset', repo_type='dataset', allow_patterns=['clean/*', 'clean/readiness/*'], local_dir='data')"
```

---

## Bước 1. `Training ML/readiness_gate.py`: cổng phía Training

```python
"""Training / serving side of the EDA readiness gate (TV7).

Reads data/clean/readiness/ (written by TV4's readiness.py, shipped to Hugging Face by TV2's upload.py) and refuses
to train or predict when the data is not approved, saying WHO has to fix WHAT. Used by train.py and predict.py.
"""
from __future__ import annotations

import hashlib
import json
import os
import sys
from pathlib import Path

import pandas as pd

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parent
DATA_DIR = Path(os.environ.get("EPL_DATA_DIR", PROJECT / "data" / "clean"))
READY = DATA_DIR / "readiness"
CONFIG = PROJECT / "config"
MODELS = Path(os.environ.get("EPL_MODELS_DIR", HERE / "models"))
OUTPUTS = Path(os.environ.get("EPL_OUTPUTS_DIR", HERE / "outputs"))
PEOPLE = {"TV1": "Thu thập (crawler)", "TV2": "Tích hợp & làm sạch", "TV4": "EDA", "TV7": "Training / dự đoán"}

if hasattr(sys.stdout, "reconfigure"):              # Windows console (cp1252) cannot print Vietnamese text
    sys.stdout.reconfigure(errors="replace")


class GateClosed(SystemExit):
    """Raised (exit code 2) when training / prediction must not run; the message names the owner."""

    def __init__(self, message: str):
        print("\n" + "=" * 78 + "\nREADINESS GATE CLOSED\n" + message + "\n" + "=" * 78)
        super().__init__(2)


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


class Gate:
    def __init__(self, report: dict, registry: pd.DataFrame, issues: pd.DataFrame, splits: dict):
        self.report, self.registry, self.issues, self.splits = report, registry, issues, splits
        use = registry[registry.role.eq("model_input")]
        self.status = dict(zip(use.feature, use.status))
        self.scope = dict(zip(use.feature, use.target_scope))
        self.condition = dict(zip(use.feature, use.condition.fillna("")))
        self.source = dict(zip(registry.feature, registry.source.fillna("")))

    def allowed(self, feature: str, target: str) -> bool:
        return self.status.get(feature) in ("approved", "conditional") and \
            self.scope.get(feature) in (target, "both")

    def filter(self, candidates: list[str], target: str) -> tuple[list[str], list[str], dict[str, str]]:
        """-> (approved, conditional usable after a dev check, dropped {feature: reason})."""
        approved, conditional, dropped = [], [], {}
        for c in candidates:
            if not self.allowed(c, target):
                dropped[c] = f"{self.status.get(c, 'không có trong registry')} cho {target}"
            elif self.status[c] == "approved":
                approved.append(c)
            elif any(k in self.condition[c] for k in ("train_from", "source_fresh", "_n5>=")):
                dropped[c] = f"conditional cần mô hình riêng: {self.condition[c]}"
            else:
                conditional.append(c)
        return approved, conditional, dropped

    def stale_sources(self) -> set[str]:
        fresh_file = DATA_DIR / "source_freshness.json"
        if not fresh_file.exists():
            return set()
        fresh = json.loads(fresh_file.read_text(encoding="utf-8"))
        return {s for s, v in fresh.get("sources", {}).items() if v.get("stale")}


def _issues_for(issues: pd.DataFrame, person: str) -> pd.DataFrame:
    if issues.empty:
        return issues
    notify = issues.notify.fillna("").str.split(",").apply(lambda v: person in v)
    return issues[issues.owner.eq(person) | notify]


def load(stage: str = "train") -> Gate:
    """Open the gate or raise GateClosed. stage = 'train' or 'predict' (only changes the messages)."""
    rep_file = READY / "readiness_report.json"
    if not rep_file.exists():
        raise GateClosed(f"Chưa có {rep_file}.\n  Người sửa: TV4 (EDA) - chạy "
                         f"EDA/reports/eda_matches_features/readiness.py (hoặc python run_all.py).")
    rep = json.loads(rep_file.read_text(encoding="utf-8"))
    features_csv = DATA_DIR / "features.csv"
    if sha256(features_csv) != rep["inputs"]["features_sha256"]:
        raise GateClosed(
            "features.csv khác bản EDA đã duyệt (SHA256 lệch).\n"
            "  Thường gặp nhất: TV2 vừa chạy lại run_prepare.py có trận mới -> TV4 chạy lại readiness.py "
            "(python run_all.py làm cả hai).\n"
            "  Nếu không ai chạy lại pipeline: file đã bị sửa tay hoặc tải thiếu -> tải lại cả thư mục clean/.\n"
            "  Người sửa: TV4 (chạy lại cổng) / TV2 (nếu dữ liệu sai).")
    issues = pd.read_csv(READY / "issues.csv", encoding="utf-8-sig") if (READY / "issues.csv").exists() \
        else pd.DataFrame(columns=["code", "severity", "owner", "notify", "detail", "action"])
    if rep["verdict"] == "FAIL":
        block = issues[issues.severity.eq("BLOCK")]
        lines = [f"Cổng EDA kết luận FAIL: không {'huấn luyện' if stage == 'train' else 'dự đoán'}."]
        for owner, g in block.groupby("owner"):
            lines.append(f"  Lỗi thuộc {owner} ({PEOPLE.get(owner, '')}):")
            lines += [f"    [{r.code}] {r.detail}\n           -> {r.action}" for r in g.itertuples()]
        if "TV7" not in set(block.owner):
            lines.append("  TV7 không cần sửa code: chờ người sửa xong, chạy lại python run_all.py.")
        raise GateClosed("\n".join(lines))
    registry = pd.read_csv(READY / "feature_registry.csv", encoding="utf-8-sig")
    # config/splits.json in the repo; on Colab (only clean/ from Hugging Face) the copy inside the report
    splits_file = CONFIG / "splits.json"
    splits = json.loads(splits_file.read_text(encoding="utf-8")) if splits_file.exists() else rep["splits_config"]
    if splits != rep.get("splits_config", splits):
        raise GateClosed("config/splits.json khác ranh giới mà cổng EDA đã dùng.\n"
                         "  Người sửa: TV4 + TV7 thống nhất lại splits.json rồi chạy lại readiness.py.")
    mine = _issues_for(issues, "TV7")
    print(f"[gate] readiness {rep['verdict']} ({rep['created_at']}), features.csv {rep['inputs']['features_sha256'][:12]}… OK")
    for r in mine.itertuples():
        if r.severity != "INFO":
            who = "bạn sửa" if r.owner == "TV7" else f"{r.owner} sửa"
            print(f"[gate] {r.severity} {r.code} ({who}): {str(r.detail)[:150]}")
    return Gate(rep, registry, issues, splits)
```

**Điểm chính:**
- `load()` dừng với **exit code 2** và một khung "READINESS GATE CLOSED" nêu người sửa khi:
  - chưa có báo cáo cổng (TV4);
  - SHA256 của `features.csv` lệch bản đã duyệt (TV4 chạy lại cổng, hoặc TV2 nếu dữ liệu sai);
  - cổng FAIL: liệt kê lỗi theo người sửa;
  - `splits.json` khác ranh giới cổng đã dùng (TV4 + TV7).
- Khi cổng mở, nó in các cảnh báo liên quan tới TV7, kèm "bạn sửa" hoặc "TV2 sửa".
- `filter(candidates, target)` chia cột thành ba nhóm:
  - **approved**: dùng ngay;
  - **conditional**: chỉ dùng nếu cải thiện dev;
  - **dropped**: rejected, sai mục tiêu, hoặc conditional cần mô hình riêng (`train_from`, `source_fresh`, `_n5>=`).
- Trên Colab không có thư mục `config/`, nên ranh giới train/dev/test lấy từ bản sao trong báo cáo (`splits_config`).

---

## Bước 2. `Training ML/train.py`: huấn luyện sau cổng

```python
"""Train the H/D/A + score models (TV7) behind the EDA readiness gate.

Model family = notebook EPL_train_dev_test_.ipynb, model M3:
  Poisson regressions for home / away goals -> lam_h, lam_a (out-of-fold on the training set) -> Dixon-Coles rho;
  multinomial logistic regression on the H/D/A features + lam_diff.
Only features that config + feature_registry.csv allow are used; conditional ones only if they lower dev log loss.
Two variants are trained: 'main' and 'fallback' (Elo + form only, all from football-data: used by predict.py when a
main feature is missing or its source is stale).

Writes Training ML/models/: models.joblib, model_features.json (read back by EDA readiness: feedback to TV7),
MODEL_CARD.md, test_metrics.csv, predictions_test.csv.
Usage: python "Training ML/train.py"            exit 2 = readiness gate closed (message says who has to fix it)
"""
from __future__ import annotations

import json
import warnings
from datetime import datetime, timedelta, timezone

import joblib
import numpy as np
import pandas as pd
from scipy.optimize import minimize_scalar
from scipy.stats import poisson
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression, PoissonRegressor
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

import readiness_gate as rg

warnings.filterwarnings("ignore")
SEED = 42
LABELS = ["H", "D", "A"]
MAX_GOALS = 10
C_GRID = [0.01, 0.03, 0.1, 0.3, 1.0]
ALPHAS = [0.01, 0.1, 1.0]
PRODUCTION_REFIT_ALL = True     # after the one test evaluation, refit on every played match for predicting 2026/27

# Candidate features (the notebook's M3 / Poisson sets). The gate removes what the registry does not allow.
LR_CANDIDATES = ["elo_diff", "diff_points5", "diff_goals_for5", "diff_goals_against5", "diff_ppg", "position_diff"]
POI_CANDIDATES = ["elo_diff", "home_goals_for5", "home_goals_against5", "away_goals_for5", "away_goals_against5",
                  "home_home_goals_for5", "away_away_goals_against5", "diff_xg5", "diff_xga5"]
FALLBACK_LR = ["elo_diff", "diff_points5", "diff_goals_for5", "diff_goals_against5"]
FALLBACK_POI = ["elo_diff", "home_goals_for5", "home_goals_against5", "away_goals_for5", "away_goals_against5"]


# ---------------------------------------------------------------- model pieces (same as the notebook)
class ClipPercentile(BaseEstimator, TransformerMixin):
    def fit(self, X, y=None):
        X = np.asarray(X, dtype=float)
        self.lo_, self.hi_ = np.nanpercentile(X, 1, axis=0), np.nanpercentile(X, 99, axis=0)
        return self

    def transform(self, X):
        return np.clip(np.asarray(X, dtype=float), self.lo_, self.hi_)


def prep():
    return [("imp", SimpleImputer(strategy="median")), ("clip", ClipPercentile()), ("sc", StandardScaler())]


def fit_poisson(d, feats, alpha):
    mk = lambda: Pipeline(prep() + [("poi", PoissonRegressor(alpha=alpha, max_iter=3000))])
    return mk().fit(d[feats], d.home_goals), mk().fit(d[feats], d.away_goals)


def oof_lams(d, feats, alpha):
    lh, la = np.full(len(d), np.nan), np.full(len(d), np.nan)
    groups = d.ss.to_numpy()
    for tr, va in GroupKFold(n_splits=min(5, len(np.unique(groups)))).split(d, groups=groups):
        mh, ma = fit_poisson(d.iloc[tr], feats, alpha)
        lh[va], la[va] = mh.predict(d.iloc[va][feats]), ma.predict(d.iloc[va][feats])
    return lh, la


def score_matrix(lh, la, rho=0.0):
    lh, la = np.asarray(lh, float), np.asarray(la, float)
    g = np.arange(MAX_GOALS + 1)
    M = poisson.pmf(g[None, :, None], lh[:, None, None]) * poisson.pmf(g[None, None, :], la[:, None, None])
    if rho:
        M[:, 0, 0] *= 1 - lh * la * rho
        M[:, 0, 1] *= 1 + lh * rho
        M[:, 1, 0] *= 1 + la * rho
        M[:, 1, 1] *= 1 - rho
    M = np.clip(M, 1e-12, None)
    return M / M.sum(axis=(1, 2), keepdims=True)


_I, _J = np.meshgrid(np.arange(MAX_GOALS + 1), np.arange(MAX_GOALS + 1), indexing="ij")
REGION = {"H": _I > _J, "D": _I == _J, "A": _I < _J}


def fit_rho(lh, la, hg, ag):
    hg, ag = np.clip(np.asarray(hg, int), 0, MAX_GOALS), np.clip(np.asarray(ag, int), 0, MAX_GOALS)
    nll = lambda r: -np.log(score_matrix(lh, la, r)[np.arange(len(hg)), hg, ag]).sum()
    return float(minimize_scalar(nll, bounds=(-0.25, 0.25), method="bounded").x)


def onehot(y):
    return np.stack([(np.asarray(y) == k) for k in LABELS], axis=1).astype(float)


def metrics(P, y, name):
    Y = onehot(y)
    c = np.cumsum(P, 1)[:, :2] - np.cumsum(Y, 1)[:, :2]
    return {"model": name, "n": len(y), "log_loss": float(-np.log(np.clip((P * Y).sum(1), 1e-15, 1)).mean()),
            "rps": float((c ** 2).sum(1).mean() / 2), "brier": float(((P - Y) ** 2).sum(1).mean()),
            "accuracy": float((np.array(LABELS)[P.argmax(1)] == np.asarray(y)).mean())}


class Variant:
    """Poisson (lam_h, lam_a) + Dixon-Coles rho + LR on lr_feats + lam_diff."""

    def __init__(self, lr_feats, poi_feats, C, alpha):
        self.lr_feats, self.poi_feats, self.C, self.alpha = lr_feats, poi_feats, C, alpha

    def fit(self, tr):
        tr = tr.copy()
        tr["lam_h"], tr["lam_a"] = oof_lams(tr, self.poi_feats, self.alpha)
        tr["lam_diff"] = tr.lam_h - tr.lam_a
        self.poisson = fit_poisson(tr, self.poi_feats, self.alpha)
        self.rho = fit_rho(tr.lam_h, tr.lam_a, tr.home_goals, tr.away_goals)
        self.lr = Pipeline(prep() + [("lr", LogisticRegression(C=self.C, max_iter=5000))])
        self.lr.fit(tr[self.lr_feats + ["lam_diff"]], tr.result)
        return self

    def lams(self, d):
        return self.poisson[0].predict(d[self.poi_feats]), self.poisson[1].predict(d[self.poi_feats])

    def predict(self, d):
        """-> (P[H, D, A], score matrix, lam_h, lam_a)"""
        lh, la = self.lams(d)
        X = d[self.lr_feats].assign(lam_diff=lh - la)
        P = self.lr.predict_proba(X)[:, [list(self.lr.classes_).index(k) for k in LABELS]]
        return P, score_matrix(lh, la, self.rho), lh, la


def tune(tr, dev, lr_feats, poi_feats):
    """alpha by dev MAE of goals (as the notebook), then C by dev log loss."""
    best_a = min(ALPHAS, key=lambda a: np.mean([np.abs(m.predict(dev[poi_feats]) - dev[t]).mean()
                                                  for m, t in zip(fit_poisson(tr, poi_feats, a),
                                                                  ["home_goals", "away_goals"])]))
    res = {C: metrics(Variant(lr_feats, poi_feats, C, best_a).fit(tr).predict(dev)[0], dev.result, "")["log_loss"]
           for C in C_GRID}
    best_c = min(res, key=res.get)
    return best_c, best_a, res[best_c]


def score_table(M, P):
    pred = np.array(LABELS)[P.argmax(1)]
    hg, ag, likeliest = [], [], []
    for n in range(len(M)):
        masked = np.where(REGION[pred[n]], M[n], -1)
        i, j = np.unravel_index(masked.argmax(), masked.shape)
        gi, gj = np.unravel_index(M[n].argmax(), M[n].shape)
        hg.append(int(i)); ag.append(int(j)); likeliest.append(f"{gi}-{gj}")
    return pred, hg, ag, likeliest


# ---------------------------------------------------------------- main
def main():
    gate = rg.load("train")
    sp = gate.splits
    f = pd.read_csv(rg.DATA_DIR / "features.csv", low_memory=False)
    f["ss"] = f.season.astype(str).str[:4].astype(int)
    played = f[f.status.eq("played") & f.result.isin(LABELS)].sort_values("date")
    train = played[played.ss.between(*sp["train"])]
    dev = played[played.ss.between(*sp["dev"])]
    test = played[played.ss >= sp["test_from"]]
    print(f"train {len(train)} | dev {len(dev)} | test {len(test)} (from {sp['test_from']})")

    # features allowed by the registry
    lr_ok, lr_cond, lr_drop = gate.filter(LR_CANDIDATES, "hda")
    poi_ok, poi_cond, poi_drop = gate.filter(POI_CANDIDATES, "goals")
    dropped = {**{f"hda:{k}": v for k, v in lr_drop.items()}, **{f"goals:{k}": v for k, v in poi_drop.items()}}
    for k, v in dropped.items():
        print(f"  dropped {k:28s} ({v})")
    # conditional features: keep the group only if it lowers dev log loss (condition 'CI contains 0')
    poi_feats = poi_ok + poi_cond
    C, alpha, ll_base = tune(train, dev, lr_ok, poi_feats)
    lr_feats, dev_check = lr_ok, {"base": lr_ok, "dev_log_loss_base": ll_base}
    if lr_cond:
        C2, a2, ll_cond = tune(train, dev, lr_ok + lr_cond, poi_feats)
        dev_check.update(conditional=lr_cond, dev_log_loss_with=ll_cond, kept=ll_cond < ll_base)
        print(f"  dev check conditional {lr_cond}: {ll_base:.4f} -> {ll_cond:.4f} "
              f"({'kept' if ll_cond < ll_base else 'not kept'})")
        if ll_cond < ll_base:
            lr_feats, C, alpha = lr_ok + lr_cond, C2, a2
    fb_lr = [c for c in FALLBACK_LR if gate.allowed(c, "hda")]
    fb_poi = [c for c in FALLBACK_POI if gate.allowed(c, "goals")]
    fb_C, fb_alpha, _ = tune(train, dev, fb_lr, fb_poi)
    print(f"main    : LR {lr_feats} + lam_diff (C={C}), Poisson {poi_feats} (alpha={alpha})")
    print(f"fallback: LR {fb_lr} + lam_diff (C={fb_C}), Poisson {fb_poi} (alpha={fb_alpha})")

    # one evaluation on test, models trained on train + dev
    trdev = pd.concat([train, dev])
    rows, preds = [], {}
    prior = trdev.result.value_counts(normalize=True).reindex(LABELS).to_numpy()
    rows.append(metrics(np.tile(prior, (len(test), 1)), test.result, "M0 tần suất"))
    for name, v in [("main", Variant(lr_feats, poi_feats, C, alpha)), ("fallback", Variant(fb_lr, fb_poi, fb_C, fb_alpha))]:
        P, M, lh, la = v.fit(trdev).predict(test)
        preds[name] = (P, M, lh, la)
        rows.append(metrics(P, test.result, name))
    odds = test[["odds_home_prob", "odds_draw_prob", "odds_away_prob"]].to_numpy(float)
    ok = np.isfinite(odds).all(1)
    rows.append(metrics(odds[ok] / odds[ok].sum(1, keepdims=True), test.result[ok], "(tham chiếu) nhà cái"))
    board = pd.DataFrame(rows)
    print(board.round(4).to_string(index=False))

    rg.MODELS.mkdir(parents=True, exist_ok=True)
    board.to_csv(rg.MODELS / "test_metrics.csv", index=False)
    P, M, lh, la = preds["main"]
    r, phg, pag, lk = score_table(M, P)
    pt = test[["match_id", "season", "date", "home_team", "away_team"]].copy()
    pt["p_home"], pt["p_draw"], pt["p_away"] = P.round(4).T
    pt["pred_result"], pt["pred_home_goals"], pt["pred_away_goals"], pt["likeliest_score"] = r, phg, pag, lk
    pt["exp_home_goals"], pt["exp_away_goals"] = lh.round(2), la.round(2)
    pt["true_result"] = test.result.values
    pt.to_csv(rg.MODELS / "predictions_test.csv", index=False)

    # production models
    prod = played if PRODUCTION_REFIT_ALL else trdev
    main_v = Variant(lr_feats, poi_feats, C, alpha).fit(prod)
    fb_v = Variant(fb_lr, fb_poi, fb_C, fb_alpha).fit(prod)
    joblib.dump({"main": main_v, "fallback": fb_v, "labels": LABELS, "max_goals": MAX_GOALS}, rg.MODELS / "models.joblib")
    now = datetime.now(timezone(timedelta(hours=7))).isoformat(timespec="seconds")
    mf = {
        "trained_at": now, "features_sha256": gate.report["inputs"]["features_sha256"],
        "readiness_created_at": gate.report["created_at"], "readiness_verdict": gate.report["verdict"],
        "registry_sha256": rg.sha256(rg.READY / "feature_registry.csv"),
        "production_rows": len(prod), "production_until": str(prod.date.max()),
        "models": {"main": {"hda": lr_feats, "goals": poi_feats}, "fallback": {"hda": fb_lr, "goals": fb_poi}},
        "hyperparameters": {"main": {"C": C, "alpha": alpha, "rho": main_v.rho},
                            "fallback": {"C": fb_C, "alpha": fb_alpha, "rho": fb_v.rho}},
        "dropped_by_gate": dropped, "dev_check": dev_check,
    }
    (rg.MODELS / "model_features.json").write_text(json.dumps(mf, ensure_ascii=False, indent=2, default=str),
                                                   encoding="utf-8")
    card = [f"# MODEL CARD", "", f"- Huấn luyện: {now}; dữ liệu features.csv `{mf['features_sha256'][:12]}…` "
            f"(readiness {gate.report['verdict']}, {gate.report['created_at']})",
            f"- Chia: train {sp['train']}, dev {sp['dev']}, test từ {sp['test_from']} (config/splits.json)",
            f"- Mô hình chính: LR {lr_feats} + lam_diff (C={C}); Poisson {poi_feats} (alpha={alpha}); "
            f"Dixon-Coles rho={main_v.rho:.4f}",
            f"- Mô hình dự phòng: LR {fb_lr} + lam_diff; Poisson {fb_poi}",
            f"- Bị cổng loại: {dropped or 'không'}", "", "## Kết quả test (một lần, mô hình học trên train + dev)", "",
            "| " + " | ".join(board.columns) + " |", "|" + "---|" * len(board.columns),
            *["| " + " | ".join(f"{v:.4f}" if isinstance(v, float) else str(v) for v in row) + " |"
              for row in board.itertuples(index=False)],
            "",f"- Mô hình dùng để dự đoán học trên {len(prod)} trận đến {prod.date.max()}"]
    (rg.MODELS / "MODEL_CARD.md").write_text("\n".join(card) + "\n", encoding="utf-8")
    print(f"written {rg.MODELS}: models.joblib, model_features.json, MODEL_CARD.md, test_metrics.csv, predictions_test.csv")


if __name__ == "__main__":
    # run through the module 'train' so models.joblib stores train.Variant (not __main__.Variant): predict.py can load it
    import train
    train.main()
```

**So với notebook:**
- **Giống notebook:**
  - tiền xử lý: điền trung vị, cắt phân vị 1–99, chuẩn hóa;
  - Poisson nhà/khách với `lam_h`, `lam_a` out-of-fold theo mùa;
  - ρ Dixon–Coles, logistic H/D/A với `lam_diff`;
  - dò `alpha` theo MAE dev và `C` theo log loss dev;
  - đánh giá test **một lần** trên mô hình học từ train + dev.
- **Khác notebook:**
  - Không còn `LEAK_THRESHOLD`. Rò rỉ đã được cổng xác định bằng **thời điểm** (T1 trong `feature_spec.csv`), không bằng tương quan.
  - Cột ứng viên phải qua `gate.filter`.
  - Có thêm mô hình **dự phòng** (Elo + phong độ, toàn bộ từ football-data) cho `predict.py`.
  - Mô hình dùng để dự đoán học lại trên **mọi trận đã đá** (`PRODUCTION_REFIT_ALL = True`), sau khi đã báo điểm test.
  - Ghi `model_features.json` để cổng EDA kiểm tra ngược (M1 / M2 / CH).
- Trường hợp `__main__` ở cuối file: mô hình được lưu dưới tên `train.Variant` thay vì `__main__.Variant`, nên `predict.py` đọc lại được.

---

## Bước 3. Chạy `train.py` (khoảng 10 giây)

```powershell
python "Training ML\train.py"
```

Kết quả thật ngày 30/11 (rút gọn):

```text
[gate] readiness PASS_WITH_WARNINGS (2026-11-30T13:06:21+07:00), features.csv 61df8c941b56… OK
[gate] WARN S3 (TV2 sửa): home_shots_on_target: trung bình đổi đột ngột từ mùa 2013/14 (7.94 → 4.8, điểm 0.969); đặc trưng bị ảnh hưởng: ['home_shots_on_target5', 'away_shots_o
[gate] WARN S3 (TV2 sửa): away_shots_on_target: trung bình đổi đột ngột từ mùa 2013/14 (6.24 → 3.82, điểm 0.888); đặc trưng bị ảnh hưởng: ['home_shots_on_target5', 'away_shots_
[gate] WARN Y7 (bạn sửa): 2020/21: đội nhà thắng 37.9% so với 46.4% các mùa khác (z = -3.31)
[gate] WARN Q6 (TV1 sửa): nguồn understat cũ: dữ liệu cuối 2026-10-31, trễ 28 ngày; đặc trưng bị ảnh hưởng: ['home_xg_n5', 'away_xg_n5', 'diff_xg5', 'diff_xga5']
train 8270 | dev 760 | test 874 (from 2024)
  dropped hda:position_diff            (rejected cho hda)
  dropped goals:diff_xg5               (conditional cho goals)
  dropped goals:diff_xga5              (conditional cho goals)
  dev check conditional ['diff_points5', 'diff_goals_for5', 'diff_goals_against5', 'diff_ppg']: 0.9530 -> 0.9536 (not kept)
main    : LR ['elo_diff'] + lam_diff (C=0.03), Poisson ['elo_diff', 'home_goals_for5', 'home_goals_against5', 'away_goals_for5', 'away_goals_against5', 'home_home_goals_for5', 'away_away_goals_against5'] (alpha=0.01)
fallback: LR ['elo_diff', 'diff_points5', 'diff_goals_for5', 'diff_goals_against5'] + lam_diff (C=0.01), Poisson ['elo_diff', 'home_goals_for5', 'home_goals_against5', 'away_goals_for5', 'away_goals_against5'] (alpha=0.01)
               model   n  log_loss    rps  brier  accuracy
         M0 tần suất 874    1.0827 0.2316 0.6562    0.4199
                main 874    1.0125 0.2075 0.6076    0.5011
            fallback 874    1.0124 0.2074 0.6076    0.4954
(tham chiếu) nhà cái 870    0.9969 0.2023 0.5970    0.5138
written ...\Project\Training ML\models: models.joblib, model_features.json, MODEL_CARD.md, test_metrics.csv, predictions_test.csv
```

**Đọc kết quả:**
- Cổng bỏ 3 cột:
  - `position_diff`: gần trùng `diff_ppg`, |ρ| = 0,955 (R1);
  - `diff_xg5`, `diff_xga5` cho Poisson: chỉ có bằng chứng cho H/D/A, và cần `train_from>=2014/15`.
- Nhóm conditional (phong độ 5 trận, `diff_ppg`) **không** làm dev tốt hơn (0,9530 → 0,9536), nên mô hình H/D/A chính chỉ còn `elo_diff` + `lam_diff`. Thông tin phong độ vẫn vào mô hình qua `lam_diff`, vì Poisson dùng bàn thắng/thua 5 trận.
- Mô hình chính và dự phòng cho test gần như bằng nhau (1,0125 / 1,0124). Như vậy khi phải chuyển sang dự phòng, chất lượng không giảm.
- Vẫn kém nhà cái 0,016 log loss. Đây là giới hạn đã biết của dữ liệu không có kèo (thiết kế mục 10).

File ghi ra: `Training ML/models/models.joblib`, `model_features.json`, `MODEL_CARD.md`, `test_metrics.csv`, `predictions_test.csv`.

---

## Bước 4. `Training ML/predict.py`: cổng phục vụ và dự đoán vòng tới

```python
"""Predict the upcoming matches (TV7) behind the serving gate.

For every upcoming match in features.csv:
  - main model if all its features are present and their sources are fresh, else the fallback model (Elo + form);
  - data_quality_flag: ok / fallback_model / low_confidence (form window < 5 matches) / model_outdated.
Writes Training ML/outputs/predictions.csv (+ appends predictions_history.csv) for the dashboard.
Usage: python "Training ML/predict.py"     exit 2 = gate closed (message says who has to fix it)
"""
from __future__ import annotations

import json
import sys
import warnings
from datetime import datetime, timedelta, timezone

import joblib
import numpy as np
import pandas as pd

import readiness_gate as rg
from train import ClipPercentile, Variant, score_table  # noqa: F401  (classes needed to unpickle models.joblib)

warnings.filterwarnings("ignore")
COLUMNS = ["match_id", "season", "date", "kickoff_time", "home_team", "away_team", "p_home", "p_draw", "p_away",
           "pred_result", "pred_home_goals", "pred_away_goals", "likeliest_score", "exp_home_goals", "exp_away_goals",
           "model_variant", "data_quality_flag", "flag_detail", "features_sha256", "readiness_verdict", "generated_at"]


def serving_plan(up: pd.DataFrame, main_feats: set, source_of: dict, stale: set, outdated: list):
    """Serving gate for each upcoming match -> (model_variant, data_quality_flag, flag_detail) lists."""
    variant, flags, details = [], [], []
    stale_used = sorted({source_of.get(c, "") for c in main_feats} & stale)
    for _, r in up.iterrows():
        missing = sorted(c for c in main_feats if pd.isna(r.get(c)))
        use_fb = bool(outdated or missing or stale_used)
        fl, det = [], []
        if use_fb:
            fl.append("model_outdated" if outdated else "fallback_model")
            det += [f"thiếu {missing}"] if missing else []
            det += [f"nguồn cũ {stale_used}"] if stale_used else []
        if min(r.get("home_window_n5", 5), r.get("away_window_n5", 5)) < 5:
            fl.append("low_confidence")
            det.append("phong độ < 5 trận")
        variant.append("fallback" if use_fb else "main")
        flags.append(";".join(fl) or "ok")
        details.append("; ".join(det))
    return variant, flags, details


def main() -> int:
    gate = rg.load("predict")
    model_file, mf_file = rg.MODELS / "models.joblib", rg.MODELS / "model_features.json"
    if not model_file.exists():
        raise rg.GateClosed("Chưa có mô hình.\n  Người sửa: TV7 - chạy python \"Training ML/train.py\".")
    models = joblib.load(model_file)
    mf = json.loads(mf_file.read_text(encoding="utf-8"))

    # is the trained main model still allowed by the current registry? (EDA may have rejected a feature since)
    outdated = [f"{t}:{c}" for t, feats in mf["models"]["main"].items() for c in feats if not gate.allowed(c, t)]
    if outdated:
        print(f"[serve] mô hình chính dùng đặc trưng registry không còn cho phép {outdated}: dùng fallback cho mọi "
              f"trận. Người sửa: TV7 - chạy lại train.py")

    f = pd.read_csv(rg.DATA_DIR / "features.csv", low_memory=False)
    up = f[f.status.eq("upcoming")].copy()
    now = datetime.now(timezone(timedelta(hours=7))).isoformat(timespec="seconds")
    rg.OUTPUTS.mkdir(parents=True, exist_ok=True)
    if up.empty:
        pd.DataFrame(columns=COLUMNS).to_csv(rg.OUTPUTS / "predictions.csv", index=False)
        print("[serve] features.csv không có trận sắp đá -> predictions.csv rỗng.\n"
              "        Người sửa: TV2 - vòng tới chỉ được thêm khi còn <= NEXT_ROUND_WINDOW trước giờ đá (DR-009).")
        return 0

    main_feats = set(mf["models"]["main"]["hda"]) | set(mf["models"]["main"]["goals"])
    up["model_variant"], up["data_quality_flag"], up["flag_detail"] = serving_plan(
        up, main_feats, gate.source, gate.stale_sources(), outdated)

    parts = []
    for name, d in up.groupby("model_variant"):
        P, M, lh, la = models[name].predict(d)
        res, hg, ag, lk = score_table(M, P)
        d = d.copy()
        d["p_home"], d["p_draw"], d["p_away"] = P.round(4).T
        d["pred_result"], d["pred_home_goals"], d["pred_away_goals"], d["likeliest_score"] = res, hg, ag, lk
        d["exp_home_goals"], d["exp_away_goals"] = lh.round(2), la.round(2)
        parts.append(d)
    out = pd.concat(parts).sort_values(["date", "kickoff_time"])
    out["features_sha256"] = gate.report["inputs"]["features_sha256"]
    out["readiness_verdict"] = gate.report["verdict"]
    out["generated_at"] = now
    out = out[COLUMNS]
    out.to_csv(rg.OUTPUTS / "predictions.csv", index=False)
    hist = rg.OUTPUTS / "predictions_history.csv"
    out.to_csv(hist, mode="a", header=not hist.exists(), index=False)
    print(f"[serve] {len(out)} trận -> {rg.OUTPUTS / 'predictions.csv'}; "
          f"cờ: {out.data_quality_flag.value_counts().to_dict()}")
    print(out[["date", "home_team", "away_team", "p_home", "p_draw", "p_away", "likeliest_score",
               "data_quality_flag"]].to_string(index=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

**Quy tắc `serving_plan`, áp dụng cho từng trận:**

| Điều kiện | Mô hình | `data_quality_flag` |
|---|---|---|
| đủ đặc trưng, nguồn còn tươi | chính | `ok` |
| thiếu đặc trưng của mô hình chính, hoặc nguồn của nó cũ (Q6) | dự phòng | `fallback_model` (chi tiết trong `flag_detail`) |
| mô hình chính dùng cột registry không còn cho phép | dự phòng cho mọi trận | `model_outdated` |
| một đội có cửa sổ phong độ < 5 trận | giữ nguyên | thêm `low_confidence` |

**Cột của `predictions.csv`**, giao cho TV6:
- trận: `match_id`, `season`, `date`, `kickoff_time`, `home_team`, `away_team`;
- xác suất: `p_home`, `p_draw`, `p_away`;
- kết quả dự đoán: `pred_result`, `pred_home_goals`, `pred_away_goals` (tỉ số khả dĩ nhất trong vùng kết quả dự đoán), `likeliest_score` (tỉ số khả dĩ nhất nói chung), `exp_home_goals`, `exp_away_goals` (λ Poisson);
- độ tin cậy: `model_variant`, `data_quality_flag`, `flag_detail`;
- truy vết: `features_sha256`, `readiness_verdict`, `generated_at`.

Mỗi lần chạy, kết quả cũng được nối thêm vào `predictions_history.csv` để theo dõi sau vòng đấu.

Kết quả thật ngày 30/11 (vòng 12):

```text
[gate] readiness PASS_WITH_WARNINGS (2026-11-30T13:06:56+07:00), features.csv 61df8c941b56… OK
[gate] WARN Q6 (TV1 sửa): nguồn understat cũ: dữ liệu cuối 2026-10-31, trễ 28 ngày; đặc trưng bị ảnh hưởng: ['home_xg_n5', 'away_xg_n5', 'diff_xg5', 'diff_xga5']
[serve] 6 trận -> ...\Project\Training ML\outputs\predictions.csv; cờ: {'ok': 6}
      date      home_team       away_team  p_home  p_draw  p_away pred_result  pred_home_goals  pred_away_goals data_quality_flag
2026-11-29        Everton       Liverpool  0.3000  0.2734  0.4266           A                0                1                ok
2026-11-29       Brighton       Newcastle  0.5914  0.2396  0.1690           H                1                0                ok
2026-11-29 Crystal Palace            Hull  0.3480  0.2772  0.3748           A                0                1                ok
2026-11-29         Fulham     Bournemouth  0.3409  0.2739  0.3852           A                0                1                ok
2026-11-29     Sunderland       Tottenham  0.4367  0.2712  0.2921           H                1                0                ok
2026-11-29        Arsenal Manchester City  0.5305  0.2567  0.2128           H                1                0                ok
```

> `likeliest_score` thường là 1-1 vì với λ khoảng 1,2–1,6 thì 1-1 là ô xác suất lớn nhất của lưới Poisson. Đây là tính chất toán học, không phải lỗi; notebook cũng cho ra như vậy. Dashboard nên hiển thị `pred_home_goals`–`pred_away_goals` (khớp với kết quả H/D/A dự đoán) cùng ba xác suất.

---

## Bước 5. Chạy cả chuỗi: `run_all.py` (ở gốc dự án)

```python
"""Run the whole chain with one command: TV2 prepare -> TV4 readiness gate -> TV7 train (when needed) -> TV7 predict.

Usage (project root):
  python run_all.py                         pull new data, prepare, gate, train if needed, predict
  python run_all.py --skip-prepare          start from the data already in data/clean
  python run_all.py --offline --now 2026-11-21T08:00     passed to run_prepare.py (offline test run)
  python run_all.py --train                 always retrain
  python run_all.py --eda                   also regenerate the full EDA report (run_eda.py, ~30 s)
Stops at the first stage that fails and says whose stage it is; at the end prints the issues per person
(data/clean/readiness/ISSUES_TV*.md). Exit code: 0 ok, 1 a stage failed, 2 the readiness gate closed.
"""
import json
import subprocess
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent
PREPARE = ROOT / "Data integration and preprocessing" / "run_prepare.py"
EDA_DIR = ROOT / "EDA" / "reports" / "eda_matches_features"
TRAIN_DIR = ROOT / "Training ML"
READY = ROOT / "data" / "clean" / "readiness"
PREPARE_ARGS = {"--offline": 0, "--rebuild": 0, "--from-api": 0, "--now": 1}

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(errors="replace")


def run(stage, owner, script, args=()):
    print(f"\n{'#' * 78}\n# {stage}  ({owner})\n{'#' * 78}", flush=True)
    code = subprocess.run([sys.executable, script.name, *args], cwd=script.parent).returncode
    print(f"# {stage}: exit {code}", flush=True)
    return code


def need_training():
    mf = TRAIN_DIR / "models" / "model_features.json"
    if "--train" in sys.argv or not mf.exists() or not (TRAIN_DIR / "models" / "models.joblib").exists():
        return True
    if (READY / "issues.csv").exists():
        issues = pd.read_csv(READY / "issues.csv", encoding="utf-8-sig")
        return bool(issues.code.isin(["M1", "CH"]).any())     # EDA says the model uses features no longer allowed
    return False


def summary():
    if not (READY / "issues.csv").exists():
        return
    rep = json.loads((READY / "readiness_report.json").read_text(encoding="utf-8"))
    issues = pd.read_csv(READY / "issues.csv", encoding="utf-8-sig")
    print(f"\n{'=' * 78}\nREADINESS {rep['verdict']}  - việc của từng người (chi tiết: data/clean/readiness/ISSUES_<người>.md)")
    for person, g in issues.groupby("owner"):
        counts = g.severity.value_counts().to_dict()
        print(f"  {person}: " + ", ".join(f"{k} {v}" for k, v in counts.items())
              + "  | " + ", ".join(sorted(set(g[g.severity.ne('INFO')].code))))
    print("=" * 78)


def main():
    argv = sys.argv[1:]
    prep_args = []
    for i, a in enumerate(argv):
        if a in PREPARE_ARGS:
            prep_args += argv[i:i + 1 + PREPARE_ARGS[a]]
    if "--skip-prepare" not in argv:
        if run("1/4 Tích hợp & làm sạch", "TV2", PREPARE, prep_args):
            print("\nDỪNG: run_prepare.py lỗi hoặc trượt kiểm tra (QA / hợp đồng dữ liệu): xem log phía trên. "
                  "Người sửa: TV2. Các bước sau không chạy.")
            return 1
    if "--eda" in argv and run("EDA báo cáo đầy đủ", "TV4", EDA_DIR / "run_eda.py"):
        print("\nDỪNG: run_eda.py lỗi. Người sửa: TV4.")
        return 1
    gate = run("2/4 Cổng EDA readiness", "TV4", EDA_DIR / "readiness.py")
    summary()
    if gate == 1:
        print("\nDỪNG: cổng EDA kết luận FAIL. Huấn luyện / dự đoán không chạy. Xem người sửa ở bảng trên.")
        return 2
    if gate:
        print("\nDỪNG: readiness.py lỗi khi chạy. Người sửa: TV4.")
        return 1
    if need_training():
        code = run("3/4 Huấn luyện", "TV7", TRAIN_DIR / "train.py")
        if code:
            return code
        run("2b/4 Cổng EDA (cập nhật phản hồi mô hình)", "TV4", EDA_DIR / "readiness.py")
    else:
        print("\n# 3/4 Huấn luyện: bỏ qua (mô hình hiện tại vẫn hợp lệ với registry; --train để ép huấn luyện lại)")
    code = run("4/4 Dự đoán vòng tới", "TV7", TRAIN_DIR / "predict.py")
    summary()
    return code


if __name__ == "__main__":
    sys.exit(main())
```

```powershell
python run_all.py                  # hằng ngày / sau mỗi vòng: kéo dữ liệu mới → cổng → (huấn luyện nếu cần) → dự đoán
python run_all.py --skip-prepare   # dữ liệu đã có sẵn trong data/clean (ví dụ tải từ HF)
python run_all.py --train          # ép huấn luyện lại (ví dụ sau khi có nhiều trận mới: M2)
python run_all.py --eda            # kèm sinh lại báo cáo EDA đầy đủ
```

**Huấn luyện tự động** chạy khi chưa có mô hình, khi có `--train`, hoặc khi cổng báo M1 / CH. Sau khi huấn luyện, `run_all.py` chạy lại cổng một lần để cập nhật phản hồi (M0 / M1 biến mất).

**Mã thoát:**
- `0`: xong;
- `1`: một bước lỗi (log ghi rõ bước của ai);
- `2`: cổng FAIL hoặc cổng đóng.

---

## Bước 6. Kiểm thử và kịch bản trình diễn (30 phút)

`Training ML/tests/test_gate_and_serving.py`:

```python
"""Tests of TV7's gate and serving logic.   Run from the project root:  python -m pytest "Training ML/tests" -q"""
import json
import shutil
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import predict  # noqa: E402
import readiness_gate as rg  # noqa: E402

SOURCE = {"elo_diff": "football_data", "diff_xg5": "understat"}
UP = pd.DataFrame({"elo_diff": [10.0, 20.0], "diff_xg5": [0.3, np.nan], "home_window_n5": [5, 2], "away_window_n5": [5, 5]})


# ---------------------------------------------------------------- serving gate (pure function)
def test_complete_fresh_match_uses_main_model():
    v, f, d = predict.serving_plan(UP.iloc[[0]], {"elo_diff"}, SOURCE, set(), [])
    assert (v, f) == (["main"], ["ok"])


def test_missing_feature_switches_to_fallback():
    v, f, d = predict.serving_plan(UP, {"elo_diff", "diff_xg5"}, SOURCE, set(), [])
    assert v == ["main", "fallback"] and f[1].startswith("fallback_model") and "diff_xg5" in d[1]


def test_stale_source_switches_every_match_to_fallback():
    v, f, d = predict.serving_plan(UP.iloc[[0]], {"elo_diff", "diff_xg5"}, SOURCE, {"understat"}, [])
    assert v == ["fallback"] and "understat" in d[0]


def test_short_form_window_is_low_confidence():
    v, f, d = predict.serving_plan(UP.iloc[[1]], {"elo_diff"}, SOURCE, set(), [])
    assert f == ["low_confidence"] and v == ["main"]


def test_model_using_rejected_feature_is_flagged_outdated():
    v, f, d = predict.serving_plan(UP.iloc[[0]], {"elo_diff"}, SOURCE, set(), ["hda:position_diff"])
    assert v == ["fallback"] and f == ["model_outdated"]


# ---------------------------------------------------------------- training gate on a copy of data/clean
HAS_DATA = (rg.READY / "readiness_report.json").exists()


@pytest.fixture
def clean_copy(tmp_path, monkeypatch):
    for name in ["features.csv", "source_freshness.json"]:
        shutil.copy2(rg.DATA_DIR / name, tmp_path / name)
    shutil.copytree(rg.READY, tmp_path / "readiness")
    monkeypatch.setattr(rg, "DATA_DIR", tmp_path)
    monkeypatch.setattr(rg, "READY", tmp_path / "readiness")
    return tmp_path


@pytest.mark.skipif(not HAS_DATA, reason="run readiness.py first")
def test_gate_opens_on_published_data(clean_copy):
    gate = rg.load("train")
    assert gate.allowed("elo_diff", "hda") and not gate.allowed("position_diff", "hda")


@pytest.mark.skipif(not HAS_DATA, reason="run readiness.py first")
def test_gate_closes_when_features_changed(clean_copy, capsys):
    with open(clean_copy / "features.csv", "ab") as fh:
        fh.write(b"\n")
    with pytest.raises(SystemExit) as e:
        rg.load("train")
    assert e.value.code == 2 and "TV4" in capsys.readouterr().out


@pytest.mark.skipif(not HAS_DATA, reason="run readiness.py first")
def test_gate_closes_on_fail_and_names_the_owner(clean_copy, capsys):
    rep_file = clean_copy / "readiness" / "readiness_report.json"
    rep = json.loads(rep_file.read_text(encoding="utf-8"))
    rep["verdict"] = "FAIL"
    rep_file.write_text(json.dumps(rep), encoding="utf-8")
    issues = pd.DataFrame([{"code": "D6", "severity": "BLOCK", "owner": "TV2", "notify": "TV4,TV7",
                            "detail": "cột chưa có trong feature_spec.csv: ['cot_thu']", "action": "mô tả cột"}])
    issues.to_csv(clean_copy / "readiness" / "issues.csv", index=False)
    with pytest.raises(SystemExit) as e:
        rg.load("train")
    out = capsys.readouterr().out
    assert e.value.code == 2 and "Lỗi thuộc TV2" in out and "cot_thu" in out and "TV7 không cần sửa code" in out


@pytest.mark.skipif(not HAS_DATA, reason="run readiness.py first")
def test_gate_works_on_colab_without_config_folder(clean_copy, monkeypatch, tmp_path):
    monkeypatch.setattr(rg, "CONFIG", tmp_path / "no_config_here")
    assert rg.load("train").splits["test_from"] == 2024


@pytest.mark.skipif(not HAS_DATA, reason="run readiness.py first")
def test_gate_closes_when_splits_differ_from_eda(clean_copy, monkeypatch, tmp_path):
    (tmp_path / "cfg").mkdir()
    splits = json.loads((rg.CONFIG / "splits.json").read_text(encoding="utf-8"))
    (tmp_path / "cfg" / "splits.json").write_text(json.dumps({**splits, "test_from": 2023}), encoding="utf-8")
    monkeypatch.setattr(rg, "CONFIG", tmp_path / "cfg")
    with pytest.raises(SystemExit):
        rg.load("train")


def test_gate_closes_without_report(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(rg, "READY", tmp_path)
    with pytest.raises(SystemExit):
        rg.load("train")
    assert "TV4" in capsys.readouterr().out


def test_filter_keeps_only_allowed_features():
    reg = pd.DataFrame({"feature": ["elo_diff", "position_diff", "diff_ppg", "diff_xg5"],
                        "role": ["model_input"] * 4, "status": ["approved", "rejected", "conditional", "conditional"],
                        "target_scope": ["both", "none", "hda", "hda"],
                        "condition": ["", "", "CI chứa 0", "train_from>=2014/15"], "source": [""] * 4})
    gate = rg.Gate({}, reg, pd.DataFrame(), {})
    ok, cond, dropped = gate.filter(["elo_diff", "position_diff", "diff_ppg", "diff_xg5"], "hda")
    assert ok == ["elo_diff"] and cond == ["diff_ppg"] and set(dropped) == {"position_diff", "diff_xg5"}
```

```powershell
python -m pytest "Training ML/tests" EDA/tests -q
# .................................   33 passed in ~3s
```

**Kịch bản trình diễn cho người chấm.** Cả hai chạy trên **bản sao trong `%TEMP%`**, không đụng dữ liệu thật. Đã chạy thử nguyên văn.

**A. Lỗi dữ liệu → TV2 sửa, TV7 bị chặn và biết lỗi không phải của mình:**

```powershell
Copy-Item -Recurse data\clean "$env:TEMP\clean_tA"
Add-Content "$env:TEMP\clean_tA\features.csv" ""                 # sửa file sau khi TV2 công bố
$env:EPL_DATA_DIR = "$env:TEMP\clean_tA"; $env:EPL_READINESS_OUT = "$env:TEMP\ready_tA"
python "EDA\reports\eda_matches_features\readiness.py" | Select-String "verdict|issues for TV2"
python "Training ML\train.py"; "train exit=$LASTEXITCODE"
Get-Content "$env:TEMP\clean_tA\readiness\ISSUES_TV2.md" -Encoding UTF8 -TotalCount 11
Remove-Item Env:EPL_DATA_DIR, Env:EPL_READINESS_OUT
Remove-Item -Recurse -Force "$env:TEMP\clean_tA", "$env:TEMP\ready_tA"
```

Kết quả mong đợi:

```text
verdict           : FAIL (1 blocking, 19 warnings)
  issues for TV2  : {'WARN': 3, 'INFO': 2, 'BLOCK': 1} -> readiness/ISSUES_TV2.md
==============================================================================
READINESS GATE CLOSED
Cổng EDA kết luận FAIL: không huấn luyện.
  Lỗi thuộc TV2 (Tích hợp & làm sạch):
    [D1] features.csv không khớp SHA256 trong source_manifest.json: dữ liệu bị sửa sau khi TV2 công bố, hoặc tải thiếu file
           -> Không sửa tay file đã công bố. TV2 chạy lại run_prepare.py (contract.py ghi lại SHA256) hoặc người dùng tải lại đủ thư mục clean/
  TV7 không cần sửa code: chờ người sửa xong, chạy lại python run_all.py.
==============================================================================
train exit=2
> **Huấn luyện đang bị chặn.** Người phải sửa: TV2.
| BLOCK | D1 | features.csv không khớp SHA256 ... | TV2 |
```

**B. Mô hình dùng đặc trưng EDA đã loại → TV7 sửa, dự đoán vẫn chạy bằng dự phòng:**

```powershell
Copy-Item -Recurse data\clean "$env:TEMP\clean_tB"
Copy-Item -Recurse "Training ML\models" "$env:TEMP\models_tB"
python -c "import json, os; p = os.path.join(os.environ['TEMP'], 'models_tB', 'model_features.json'); d = json.load(open(p, encoding='utf-8')); d['models']['main']['hda'].append('position_diff'); json.dump(d, open(p, 'w', encoding='utf-8'), indent=2)"
$env:EPL_DATA_DIR = "$env:TEMP\clean_tB"; $env:EPL_READINESS_OUT = "$env:TEMP\ready_tB"; $env:EPL_MODELS_DIR = "$env:TEMP\models_tB"; $env:EPL_MODEL_FEATURES = "$env:TEMP\models_tB\model_features.json"; $env:EPL_OUTPUTS_DIR = "$env:TEMP\out_tB"
python "EDA\reports\eda_matches_features\readiness.py" | Select-String "issues for TV7"
Select-String -Path "$env:TEMP\clean_tB\readiness\issues.csv" -Pattern "^M1" -Encoding UTF8
python "Training ML\predict.py" | Select-String "\[serve\]"
Remove-Item Env:EPL_DATA_DIR, Env:EPL_READINESS_OUT, Env:EPL_MODELS_DIR, Env:EPL_MODEL_FEATURES, Env:EPL_OUTPUTS_DIR
Remove-Item -Recurse -Force "$env:TEMP\clean_tB", "$env:TEMP\ready_tB", "$env:TEMP\models_tB", "$env:TEMP\out_tB"
```

Kết quả mong đợi:

```text
  issues for TV7  : {'WARN': 2} -> readiness/ISSUES_TV7.md
...issues.csv:23:M1,WARN,TV7,TV4,mô hình main/hda đang dùng đặc trưng không còn được phép: ['position_diff'],Chạy lại Training ML/train.py ...
[serve] mô hình chính dùng đặc trưng registry không còn cho phép ['hda:position_diff']: dùng fallback cho mọi trận. Người sửa: TV7 - chạy lại train.py
[serve] 6 trận -> ...\out_tB\predictions.csv; cờ: {'model_outdated': 6}
```

**Ngoài ra đã chạy thử trên một bản sao đầy đủ của dự án**, kể cả pipeline TV2:
- Sửa 1 ô `home_home_goals_for5` rồi để TV2 công bố lại SHA256 → cổng vẫn bắt được bằng **D7**: EDA tự tính lại đặc trưng từ lịch sử. Hai người kiểm tra độc lập.
- Sau khi TV2 chạy lại `run_prepare.py`, `run_all.py` tự phục hồi.
- Khi có M1, `run_all.py` tự huấn luyện lại và M1 biến mất.

---

## Bước 7. Sửa notebook trên Colab (40 phút)

Notebook `EPL_train_dev_test_.ipynb` vẫn giữ làm bản phân tích, nhưng phải đi qua cổng như `train.py`.

**7a. Ô tải dữ liệu** (ô 3). Thêm `readiness` vào `allow_patterns` để tải cả cổng:

```python
    snapshot_download(repo_id=HF_REPO, repo_type='dataset', local_dir='/content/epl--league-dataset',
                      allow_patterns=['*features.csv', '*hypotheses.csv', 'README.md', '*features_report.json',
                                      '*source_freshness.json', '*readiness/*'])
```

**7b. Ô 11.** Xóa khối `LEAK_THRESHOLD` (từ `gd = train['home_goals'] - train['away_goals']` đến `SAFE_FEATS = [...]`) và thay bằng ô sau. Đã chạy thử trên dữ liệu thật: 27/87 cột được phép, `position_diff` bị chặn, in ra các cảnh báo liên quan tới TV7 kèm người sửa.

```python
# ---- Cổng EDA readiness (thay cho khối LEAK_THRESHOLD). Đặt ngay sau khi tính CANDIDATES ----
import hashlib, json
READY = os.path.join(os.path.dirname(FEATURES_CSV), 'readiness')        # clean/readiness/ (tải cùng clean/ từ HF)
rep = json.load(open(os.path.join(READY, 'readiness_report.json'), encoding='utf-8'))
issues = pd.read_csv(os.path.join(READY, 'issues.csv'))
if rep['verdict'] == 'FAIL':
    block = issues[issues.severity.eq('BLOCK')]
    raise SystemExit('Cổng EDA FAIL - người sửa: ' + ', '.join(f'{r.owner} [{r.code}] {r.detail}' for r in block.itertuples()))
if hashlib.sha256(open(FEATURES_CSV, 'rb').read()).hexdigest() != rep['inputs']['features_sha256']:
    raise SystemExit('features.csv khác bản EDA đã duyệt: TV4 chạy lại readiness.py (hoặc tải lại cả clean/)')
REG = pd.read_csv(os.path.join(READY, 'feature_registry.csv'))
OK = REG[REG.role.eq('model_input') & REG.status.isin(['approved', 'conditional'])]
ALLOWED_HDA = set(OK[OK.target_scope.isin(['hda', 'both'])].feature)
ALLOWED_GOALS = set(OK[OK.target_scope.isin(['goals', 'both'])].feature)
LEAKY = []                                                               # rò rỉ đã kiểm bằng thời điểm (T1), không bằng tương quan
SAFE_FEATS = [c for c in CANDIDATES if c in ALLOWED_HDA | ALLOWED_GOALS]
print('readiness', rep['verdict'], '| cột được phép:', len(SAFE_FEATS), '/', len(CANDIDATES))
for r in issues[(issues.owner.eq('TV7') | issues.notify.fillna('').str.contains('TV7')) & issues.severity.ne('INFO')].itertuples():
    print(f'  {r.code} ({r.owner} sửa): {str(r.detail)[:120]}')
```

**7c. Ô 12** (`LR_BASE`). Bỏ `position_diff` (cổng loại vì R1), hoặc giữ lại nhưng phải chứng minh trên dev rằng nó làm tốt hơn `diff_ppg` một mình. `POI_FEATS` giữ nguyên, nhưng `diff_xg5`/`diff_xga5` chỉ dùng khi huấn luyện từ 2014/15 trở đi (xem Bước 8).

**7d. Ô H1–H9** (ô 20–23). Kiểm định nhóm đặc trưng nay là việc của cổng EDA (`influence_tests.csv`, 12 kiểm định I1–I12 cho cả H/D/A và tỉ số). Trong notebook, đọc lại file đó thay vì tự chạy:

```python
hyp = pd.read_csv(os.path.join(READY, 'influence_tests.csv'))
print(hyp[['test_id', 'name', 'delta_hda', 'ci_low_hda', 'ci_high_hda', 'delta_goals', 'ci_low_goals', 'ci_high_goals']].round(4).to_string(index=False))
```

---

## Bước 8. Ba quyết định mô hình cho TV7 (30 phút)

1. **M3 bỏ `position_diff`.** Cổng đã loại cột này (gần trùng `diff_ppg`). `train.py` đã tự bỏ. Ghi lý do vào báo cáo.
2. **Có làm mô hình xG riêng không?**
   - Hiện trạng: `diff_xg5`, `diff_xga5` có ích cho H/D/A (I5: Δ −0,0032 [−0,0061; −0,0003]), nhưng là conditional với điều kiện `train_from>=2014/15; xg_n5>=3; source_fresh(understat)`, và Understat đang cũ (Q6). Vì vậy `train.py` không dùng.
   - Muốn dùng: thêm một biến thể thứ ba chỉ học từ 2014/15, và `predict.py` chỉ chọn biến thể đó khi `understat` không `stale`. Đây là phần mở rộng, chỉ làm sau khi TV1 sửa crawler.
3. **Mùa COVID (Y7).** Đội nhà thắng 37,9 % mùa 2020/21 so với 46,4 % các mùa khác. Cân nhắc trọng số mẫu thấp hơn cho mùa đó, hoặc nhờ TV2 làm DR-006 (`no_crowd`) rồi đề nghị TV4 thêm kiểm định vào `config/readiness.json`.

**Muốn thêm đặc trưng mới:** không tự thêm trong notebook. Gửi TV4 để TV4 thêm một test vào `influence_tests` của `config/readiness.json` (nếu cột đã có); nếu cột chưa có, TV2 mở DR (thiết kế 6.4). Cổng duyệt xong thì `train.py` tự lấy.

---

## Bước 9. Bàn giao (20 phút)

**Cho TV6 (dashboard):**
- Đọc `Training ML/outputs/predictions.csv`, với cột như Bước 4. File rỗng nghĩa là chưa có vòng tới (U1, TV2 xử lý DR-009).
- Hiển thị cờ `data_quality_flag`:
  - `ok`;
  - `fallback_model`: "dữ liệu thiếu, dùng mô hình rút gọn";
  - `low_confidence`: "đội ít trận gần đây";
  - `model_outdated`: "mô hình đang chờ cập nhật".
- Lịch sử dự đoán nằm ở `predictions_history.csv`.

**Cho TV8 (đánh giá):** `Training ML/models/MODEL_CARD.md` ghi các thông tin sau:
- SHA256 dữ liệu và phiên bản cổng;
- đặc trưng đã dùng và đặc trưng bị cổng loại;
- kết quả test một lần, so với tần suất và nhà cái.

`model_features.json` có thêm kết quả kiểm tra dev cho nhóm conditional.

**Tin nhắn mẫu:**

> **[TV7] Mô hình đã qua cổng EDA:**
> - **Dữ liệu và cổng:** 9.910 trận (features.csv `61df8c94…`), cổng PASS_WITH_WARNINGS.
> - **Mô hình chính:**
>   - LR `elo_diff` + `lam_diff`;
>   - Poisson 7 cột: Elo, bàn thắng/thua 5 trận, phong độ đúng sân;
>   - Dixon–Coles ρ = −0,038.
> - **Test 874 trận:** log loss 1,0125 (tần suất 1,0827, nhà cái 0,9969).
> - **Cổng đã loại:** `position_diff` (R1); `diff_xg5`, `diff_xga5` cho Poisson.
> - **Dự đoán vòng 12:** 6 trận trong `Training ML/outputs/predictions.csv`, tất cả cờ `ok`.
> - **Chạy lại cả chuỗi:** `python run_all.py`. Nếu bị chặn, thông báo ghi rõ người sửa.

---

## Bước 10. Commit (repo chính)

```powershell
git add run_all.py "Training ML/readiness_gate.py" "Training ML/train.py" "Training ML/predict.py" "Training ML/tests" docs/GIAO_CONG_VIEC_THANH_VIEN_7.md
git commit -m "Training: train/predict behind the EDA readiness gate, run_all.py"
```

`Training ML/models/` và `Training ML/outputs/` là kết quả sinh ra, đã nằm trong `.gitignore`. Muốn chia sẻ `predictions.csv` cho TV6 thì gửi file hoặc để TV6 chạy `python run_all.py --skip-prepare`.

---

## Checklist

- [ ] `python run_all.py` exit 0, có dòng `[serve] N trận -> ...predictions.csv`
- [ ] `python -m pytest "Training ML/tests" EDA/tests -q` → 33 passed
- [ ] Hai kịch bản A, B cho đúng người sửa; đã chụp màn hình
- [ ] Notebook: tải `readiness/`, ô cổng thay `LEAK_THRESHOLD`, M3 bỏ `position_diff`
- [ ] `MODEL_CARD.md` đã gửi TV8; cột `predictions.csv` đã gửi TV6
- [ ] Đã đọc `data/clean/readiness/ISSUES_TV7.md` và xử lý mục "Bạn chịu trách nhiệm"

## Sự cố thường gặp

| Triệu chứng | Nguyên nhân | Cách xử lý |
|---|---|---|
| `READINESS GATE CLOSED … Chưa có readiness_report.json` | TV4 chưa chạy cổng, hoặc HF chưa có `clean/readiness/` | `python run_all.py --skip-prepare`, hoặc nhờ TV2 `upload.py` sau khi chạy cổng |
| `features.csv khác bản EDA đã duyệt` | TV2 vừa chạy lại pipeline có trận mới | `python run_all.py` (chạy lại cổng trước khi huấn luyện / dự đoán) |
| `Cổng EDA kết luận FAIL … Lỗi thuộc TV2` | lỗi dữ liệu | TV7 không sửa gì; báo TV2 (xem `ISSUES_TV2.md`) |
| `config/splits.json khác ranh giới mà cổng EDA đã dùng` | sửa `splits.json` mà chưa chạy lại cổng | TV4 + TV7 thống nhất rồi chạy lại `readiness.py` |
| `predictions.csv rỗng` | không có trận sắp đá (U1) | bình thường giữa hai vòng; DR-009 cho TV2 |
| `AttributeError: Can't get attribute 'Variant' on <module '__main__'>` | `models.joblib` cũ lưu từ bản không có khối `__main__` cuối `train.py` | chạy lại `python "Training ML\train.py"` |
| Chữ tiếng Việt thành `?` trong log | chạy qua pipe / chuyển hướng ở console cp1252 (cửa sổ PowerShell bình thường hiển thị đúng) | `$env:PYTHONIOENCODING = "utf-8"`; đọc file `.md` bằng `Get-Content -Encoding UTF8` |
| `ModuleNotFoundError: sklearn` / `joblib` | thiếu thư viện | `pip install scikit-learn joblib scipy` |
