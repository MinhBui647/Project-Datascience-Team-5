# EPL Crawlers

Standalone raw collection only: Football-Data, FPL and Open-Meteo on CI;
FotMob/WhoScored through the ignored local crawler subtree. No Stage, cleaning,
Silver, feature or model runtime is included. Understat crawling stays retired.

## Pham vi ban giao cho repository nhom

Ban Git nay ban giao engine crawler, nguon CI (Football-Data, FPL, Open-Meteo),
launcher, capture manifest va cong upload Hugging Face. Pham vi cua thanh vien
phu trach dung o thu thap du lieu tho; khong gom tich hop/clean, Silver, feature
hoac model. Khong khang dinh clone Git nay chay du ca nam nguon ngay lap tuc.

| Thanh phan khong kem trong Git | Ly do | Anh huong khi chay |
|---|---|---|
| `crawlers/private_crawlers/` (FotMob, WhoScored va buoc chuan bi browser) | Ma local duoc version/backup trong kho Git private theo chinh sach du an. | `daily_private`, phan private cua `daily_all`/`all`, va FotMob history can khoi phuc subtree nay. Thieu subtree se bao loi, khong gia lap thanh cong. |
| Raw, reference that, browser profile va ket qua runtime | Du lieu va trang thai local khong nam trong repository ma nguon. | Clone moi khong co san du lieu/cache/profile cua may da kiem chung. |
| Token va quyen truy cap dataset HF private | Credentials khong duoc commit. | Doc danh muc HF va upload can token hop le, dung quyen dataset. |
| Code tich hop/lam sach, Silver, feature va model | Ngoai pham vi ban crawler nay; refactor da dong bang o moc rieng. | Khong dung ban nay de tai tao clean data hoac chay model. |

Nguon public va local deu duoc mo ta dung vai tro; viec khong kem implementation
local khong co nghia la du lieu FotMob/WhoScored do nguon CI thu thap. De xem
interface khong crawl/upload, dung `python -m crawlers --task daily_public --mode plan`.
Ket qua chay that, gioi han mau browser va buoc valid chua tu dong hoa duoc ghi
ro o cac muc ben duoi. `plan` khong phai bang chung da crawl thanh cong.

## Start from the root (Daily flow)

Double-click `start_crawlers.bat` or run `./start_crawlers.ps1` without arguments to open the interactive daily launcher menu and choose `daily_public`, `daily_private`, or `daily_all`. When HF upload is enabled (`--sync`), daily crawlers download to an isolated temporary staging folder under `crawlers/.runtime/work/capture/_staging/` and delete the temporary files automatically after upload completes.

```powershell
.\start_crawlers.ps1
.\start_crawlers.ps1 -Task daily_public
.\start_crawlers.ps1 -Task daily_public,daily_private
.\start_crawlers.ps1 -Profile ci
.\start_crawlers.ps1 -Mode plan
.\start_crawlers.ps1 -Source fotmob,whoscored -NoUpload
```

Both files resolve the root independently of the caller's current directory and
return the crawler exit code. Optional arguments include `-Task`, `-PythonExe`,
`-RunId`, `-SeasonLabel`, `-HfRevision` (an existing HF branch), `-Interactive`,
`-NonInteractive`, and `-Json`. `-Mode plan` performs no crawl/upload/browser
startup. Set `CRAWLER_NO_PAUSE=1` to suppress the BAT pause when invoking it
from automation. Private browser preparation stays within the ignored private
subtree; the root scripts contain only generic launcher glue.

```powershell
python -m pip install -e "."
python -m crawlers --task daily_public --mode execute --sync
python -m crawlers --profile ci --scope daily --mode plan
python -m crawlers --profile ci --scope daily --mode execute --sync
```

## Standalone one-shot historical crawler (`crawlers.history`)

`crawlers/history/` is completely isolated from the daily flow (no shared adapters,
no HF upload since historical data is already stored on HF, and runs once via a
completion marker at `crawlers/.runtime/work/history/history_once_completed.json`).
It covers all 7 legacy `raw_data/` sources with truthful status notes:

- `football_data` (`2000/01`–`2025/26` `E0.csv` -> `raw_data/football_data_co_uk/`): active
- `understat` (`2014/15`–`2025/26` -> `raw_data/understat/`): **dead/retired** (main API returns HTML bot-challenge; `vaastav` mirror 2021–2024 open)
- `sofascore` (`2010/11`–`2025/26` -> `raw_data/sofascore/`): **dead HTTP / private browser only** (HTTP 401 `x-mas` required; static history skips browser)
- `fpl_api` (`2016/17`–`2025/26` `vaastav` CSVs -> `raw_data/fpl_api/`): active
- `open_meteo` (`2021`–`2026` stadium hourly JSONs -> `raw_data/open_meteo/stadiums/`): active
- `transfermarkt` (9 R2 open dump `.csv.gz` tables -> `raw_data/transfermarkt/`): **frozen** (~06/2026; live site has CAPTCHA)
- `fbref` (`2017/18`–`2024/25` StatsBomb/Opta mirror -> `raw_data/fbref/`): **dead HTTP / external static archive** (Cloudflare/429 blocks scraping; archived on HF)

```powershell
python -m crawlers.history --status
python -m crawlers.history
```

Only execute contacts source sites; --sync additionally uploads to HF using HF_TOKEN.
HF_REPO_ID selects the dataset. Public clones contain no browser implementation.
HF_REVISION optionally selects an existing HF branch for isolated live runs.
With the private subtree restored locally, install .[local] and use --profile local.

## Live execution verified on 2026-12-05

These checks executed the actual CLI, HTTP sources, Chrome and HF gateway;
pytest, mocked sources and mocked browsers were not used.

- Daily CI: Football-Data 130 played rows; FPL 380 fixtures, 20 teams and 677
  players; Open-Meteo 130 weather entries with no remaining required cache keys.
- History Football-Data: 26 real CSV downloads, 380 matches per season, 9,880 total.
- FotMob: a new browser capture of finished match 5795544 through the dispatcher,
  into an isolated runtime containing one real fixture selected from the source snapshot.
- WhoScored: 9 real HTML pages, including one played and one upcoming match;
  schedule discovery returned 130 played + 250 upcoming matches. The played
  live-statistics HTML contains matchCentreData. Team/player page crawls were disabled
  for this bounded live check.
- HF: private branch crawler-live-check-20261205T042933Z; all 40 capture artifacts
  were downloaded back at their pinned commit revisions and matched size/SHA256.
  Unchanged history files were a valid no-op upload. Dataset main remained unchanged.

The test branch and local test logs/manifests/read-back copies were removed on
2026-12-05 at the operator's request. The figures above describe that historical
bounded run, not a current audit or a bulk rebuild of all browser-source seasons.
Raw local storage, reference inputs, browser profiles, credentials, private Git
metadata and the external refactor recovery archive were retained.

## Data-state validation

The intended safe sequence is:

```text
Inspect HF -> Compare source -> Download temporary files -> Validate locally
           -> Upload -> Verify stored HF data -> Delete confirmed temporary files
```

| Transition | Required evidence |
|---|---|
| HF inspected | Correct dataset/branch and recorded revision; an access/read error is not an empty inventory. |
| Source compared | Expected artifact identities compared with HF identities, not just counts. Mutable snapshots have an explicit refresh policy. |
| Downloaded -> locally valid | Required payload structure, source IDs, content and file hashes checked; empty/error/challenge responses rejected. |
| Locally valid -> uploaded | Successful HF commit with the actual artifact list and commit revision; partial runs remain marked incomplete. |
| Uploaded -> remotely verified | Read the committed objects or verify authoritative remote content digests against local hashes. A returned commit SHA alone is not a read-back check. |
| Remotely verified -> cleaned | Remove only verified temporary files inside the run directory; retain failed/unuploaded/unverified files for retry. |

Current CLI limitations: `plan` is offline planning; `execute --sync` combines
crawl/upload/cleanup in one invocation. There are no independent phase commands
for pausing and resuming between these states. The current automatic cleanup
accepts upload success without the separate remote verification gate above;
therefore the full state-validation contract is not yet implemented. The manual
40-artifact read-back run above does not establish that gate for future runs.

All default local artifacts live under crawlers/.runtime (gitignored).
BET_DATA_DIR can select a separate local capture workspace; HF prefixes remain
raw_data/ and 2026_2027_new/. HF_TOKEN is preferred; an ignored local
.local/access_token_hf.txt remains supported for existing local setups.

Refactor is frozen at original local commit f1661e9f. Public checkpoint:
https://github.com/toibinguz/EPL_Data_Crawler/tree/archive/refactor-freeze-20261205
This independent-history checkpoint excludes private code, real data and secrets.
The local recovery archive preserves those separately; it is required to restore
the complete pre-extraction workspace.

Local recovery: `Z:/Desktop/Bet-refactor-local-20261205/workspace/`.
Original Git history: `Z:/Desktop/Bet-refactor-local-20261205/refactor-history.bundle`.
The original local ref is `freeze/refactor-local-20261205`; public checkpoint
commit is `3ba3e861`. Restore into a separate directory before resuming refactor.

```powershell
git config core.hooksPath .githooks
python .githooks/check_public_boundary.py --index --ref HEAD
```

Do not push the old mixed-history branch. Public deliveries require an audited
independent-history snapshot. Private source remains private even when moved.
