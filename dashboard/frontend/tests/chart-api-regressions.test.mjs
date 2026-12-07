import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import test from "node:test";
import ts from "typescript";

const frontendRoot = fileURLToPath(new URL("../", import.meta.url));
const realRequire = createRequire(import.meta.url);

// Exercise the real API clients and computed ECharts options without a browser.
function loadSource(path, options = {}) {
  const filename = resolve(frontendRoot, path);
  const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    fileName: filename,
  });
  const compiledModule = { exports: {} };
  let stateIndex = 0;
  const require = (name) => {
    if (name === "react") return {
      useMemo: (fn) => fn(), useEffect: () => {}, useRef: (value) => ({ current: value }),
      useState: (initial) => [options.states?.[stateIndex++] ?? initial, () => {}],
    };
    if (name === "@tanstack/react-query") return {
      useQuery: (spec) => options.query?.(spec) ?? {},
      useQueries: (spec) => spec.queries.map((q) => options.query?.(q) ?? {}),
    };
    if (name === "@/stores/useDashboardStore") return {
      useDashboardStore: (selector) => selector({ audienceMode: "general", season: "2026/27", selectedClub: "Arsenal", exploreSub: "quality", ...options.store }),
    };
    if (name === "@/features/readiness/ReadinessGateBanner") return {
      formatReadinessTime: () => "—", ReadinessReportDetails: "ReadinessReportDetails", ReadinessVerdictBadge: "ReadinessVerdictBadge",
    };
    if (name.startsWith("@/lib/") || name === "@/components/charts/chartTheme") {
      return loadSource(`src/${name.slice(2)}.ts`, options);
    }
    if (name.startsWith(".")) return loadSource(resolve(dirname(filename), `${name}.tsx`), options);
    if (name.startsWith("@/") || name === "lucide-react") return new Proxy({}, { get: (_, key) => String(key) });
    return realRequire(name);
  };
  runInNewContext(outputText, { module: compiledModule, exports: compiledModule.exports, require, fetch: options.fetch, URLSearchParams }, { filename });
  return compiledModule.exports;
}

function elements(node) {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== "object" || !node.props) return [];
  if (typeof node.type === "function") return [node, ...elements(node.type(node.props))];
  return [node, ...elements(node.props.children)];
}
function renderedText(node) {
  if (Array.isArray(node)) return node.map(renderedText).join("");
  if (typeof node === "string" || typeof node === "number") return String(node);
  return node?.props ? renderedText(node.props.children) : "";
}
const chartOption = (view) => elements(view).find((node) => node.type === "EChartBase").props.option;

for (const [file, client, method] of [["api.ts", "forecastApi", "getMeta"], ["tv6Api.ts", "tv6Api", "getFixtures"]]) {
  test(`${client} formats FastAPI 422 validation locations and messages`, async () => {
    const api = loadSource(`src/lib/${file}`, { fetch: async () => ({ ok: false, status: 422, json: async () => ({ detail: [
      { loc: ["query", "home"], msg: "Field required" }, { loc: ["body", "elo"], msg: "Must be finite" },
    ] }) }) });
    await assert.rejects(api[client][method](), (error) => {
      assert.equal(error.status, 422);
      assert.equal(error.message, "query.home: Field required; body.elo: Must be finite");
      return true;
    });
  });
}

test("error formatter retains server strings and falls back for unsupported details", () => {
  const { apiErrorDetailMessage } = loadSource("src/lib/apiErrors.ts");
  assert.equal(apiErrorDetailMessage("Forbidden"), "Forbidden");
  assert.equal(apiErrorDetailMessage({ unexpected: true }), undefined);
  assert.equal(apiErrorDetailMessage(null), undefined);
});

test("model accuracy tooltip uses the same percentage scale as the axis", () => {
  for (const [metric, expected] of [["accuracy", "49.6%"], ["log_loss", "0.4960"]]) {
    const { ModelComparisonChart } = loadSource("src/features/evaluation/ModelComparisonChart.tsx", { states: [metric] });
    const option = chartOption(ModelComparisonChart({ rows: [], nTest: 100, theme: "dark", audienceMode: "expert" }));
    assert.equal(option.tooltip.valueFormatter(0.496), expected);
  }
});

test("Spearman axis includes low and negative correlations", () => {
  for (const value of [0.4, -0.6, 0.95]) {
    const { SpearmanTrendChart } = loadSource("src/features/network/SpearmanTrendChart.tsx");
    const option = chartOption(SpearmanTrendChart({ seasons: [{ season: "2026/27", spearman: value, status: "in_progress", max_played: 2 }], spearmanMean: 0.93, theme: "light", audienceMode: "expert" }));
    assert.ok(option.yAxis.min <= value);
    assert.ok(option.yAxis.min >= -1);
  }
});

test("historical comparison color stays matched to the selected chip when an earlier query is missing", () => {
  const detail = (team) => ({ club: { team_name: team }, season: "2026/27", elo_history: [{ season: "2026/27", end_elo: 1500 }], ppg: 1, match_log: [] });
  const { HistoricalEdaCharts } = loadSource("src/features/overview/HistoricalEdaCharts.tsx", {
    states: [false, "elo", ["Liverpool", "Chelsea"]],
    query: (q) => q.queryKey[1] === "Chelsea" ? { data: detail("Chelsea") } : { isLoading: true },
  });
  const option = chartOption(HistoricalEdaCharts({ clubDetail: detail("Arsenal"), seasons: ["2026/27"], theme: "dark", audienceMode: "expert", onPredictClub: () => {} }));
  const palette = loadSource("src/components/charts/chartTheme.ts").SERIES_PALETTE;
  assert.equal(option.series.find((s) => s.name === "Chelsea").itemStyle.color, palette[2]);
});

test("BLOCK uses the negative border and icon color", () => {
  const { UnifiedTrustBanner } = loadSource("src/features/evaluation/UnifiedTrustBanner.tsx", {
    query: (q) => ({ data: q.queryKey[0] === "readiness-summary" ? { available: true, verdict: "BLOCK", modules: [] } : { available: true, min_resolved: 30, resolved: 0 } }),
  });
  const view = UnifiedTrustBanner({ nTest: 840, accuracy: 0.496 });
  assert.ok(view.props.className.includes("border-l-negative-mark"));
  const icon = elements(view).find((node) => node.type === "ShieldAlert");
  assert.ok(icon.props.className.includes("text-negative-ink"));
});

test("quality sample counts use the network snapshot rather than meta totals", () => {
  const { DataExploreView } = loadSource("src/features/explore/DataExploreView.tsx", {
    query: (q) => ({ data: q.queryKey[0] === "network-graph" ? { summary: { n_matches: 9870 } } : undefined }),
  });
  const view = DataExploreView({ meta: { total_matches: 9920, total_seasons: 27, total_clubs: 46, clubs: [], season_teams: {} } });
  const text = renderedText(view);
  assert.ok(text.includes("9.870"));
  assert.ok(text.includes("9.920"));
});

test("selective prediction footer reflects available target coverage", () => {
  const { SelectivePredictionChart } = loadSource("src/features/evaluation/SelectivePredictionChart.tsx");
  const view = SelectivePredictionChart({ uncertaintyOos: [
    { target_coverage: 90, n_predicted: 90, accuracy: 0.5, log_loss: 1 },
    { target_coverage: 60, n_predicted: 60, accuracy: 0.6, log_loss: 0.9 },
  ], uncertaintyInsample: [], holdoutSeasons: [], theme: "dark", audienceMode: "expert" });
  const text = renderedText(view);
  assert.ok(text.includes("90% (90 trận)"));
  assert.ok(text.includes("Top 60% (60 trận)"));
  assert.ok(!text.includes("Top 50%"));
});

test("TV6 form and H2H tooltips escape malformed date strings", () => {
  const maliciousDate = '<img src=x onerror="alert(1)">';
  const { FormPanel } = loadSource("src/features/tv6/FormPanel.tsx");
  const form = FormPanel({ data: { status: { available: true }, window: 1, has_xg: false, home: { team: "Arsenal", points: 3, matches: [{ date: maliciousDate, opponent: "Chelsea", venue: "H", gf: 1, ga: 0, result: "W" }] } }, theme: "dark" });
  const formHtml = chartOption(form).tooltip.formatter([{ dataIndex: 0 }]);
  assert.ok(formHtml.includes("&lt;img"));
  assert.ok(!formHtml.includes("<img"));
  const { H2HPanel } = loadSource("src/features/tv6/H2HPanel.tsx");
  const meeting = { date: maliciousDate, home_team: "Arsenal", away_team: "Chelsea", home_goals: 1, away_goals: 0, home_xg: 1.1, away_xg: 0.8, result: "W" };
  const h2h = H2HPanel({ data: { status: { available: true }, n: 0, has_xg: true, meetings: [meeting, { ...meeting, date: "2026-01-01" }], notes: [] }, theme: "dark", home: "Arsenal", away: "Chelsea" });
  const h2hHtml = chartOption(h2h).tooltip.formatter({ dataIndex: 0 });
  assert.ok(h2hHtml.includes("&lt;img"));
  assert.ok(!h2hHtml.includes("<img"));
});

test("prediction errors stay in their own branch instead of claiming missing 4a files", () => {
  const { SystemPredictionCard } = loadSource("src/features/system/SystemPredictionCard.tsx");
  for (const mode of [{ whatIfDirty: true }, { isLatestSeason: false }, { predictMode: "replay" }]) {
    const view = SystemPredictionCard({ homeTeam: "Arsenal", awayTeam: "Chelsea", isPredictError: true, predictError: new Error("Prediction unavailable"), ...mode });
    assert.equal(view.type, "ErrorBanner");
    assert.equal(view.props.message, "Prediction unavailable");
  }
  const missing = SystemPredictionCard({ homeTeam: "Arsenal", awayTeam: "Chelsea", isLatestSeason: false });
  assert.equal(missing.type, "EmptyState");
  assert.ok(!missing.props.description.includes("4a"));
});

test("Hero ignores stale replay data and does not issue a duplicate parent-managed query", () => {
  const requests = [];
  const { SystemPredictionCard } = loadSource("src/features/system/SystemPredictionCard.tsx", {
    store: { inspectMatchId: "match-B" }, query: (spec) => { requests.push(spec); return {}; },
  });
  const view = SystemPredictionCard({
    homeTeam: "Arsenal", awayTeam: "Chelsea", predictMode: "replay", isSystemLoading: false,
    prematchData: { match: { match_id: "match-A", home_team: "Arsenal", away_team: "Chelsea" }, actual: { score: "9-9" } },
    verifiedPrediction: { match_id: "match-A", home_team: "Arsenal", away_team: "Chelsea" },
  });
  assert.ok(!renderedText(view).includes("9-9"));
  assert.ok(elements(view).some((node) => node.type === "EmptyState"));
  SystemPredictionCard({ homeTeam: "Arsenal", awayTeam: "Chelsea", isSystemLoading: false });
  assert.equal(requests.at(-1).enabled, false);
});

test("historical seasons do not show the latest system explanation", () => {
  const { WhyPredictionCard } = loadSource("src/features/system/SystemPredictionCard.tsx");
  assert.equal(WhyPredictionCard({ predictMode: "upcoming", isLatestSeason: false, homeTeam: "Arsenal", awayTeam: "Chelsea", whatIfDirty: false }), null);
});
