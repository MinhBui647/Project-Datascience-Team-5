import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import { canonicalSearch } from "../src/stores/dashboardNavigation.ts";
import { keepFixtureData } from "../src/features/predictor/queryContext.ts";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const saved = new Map([["khdl-epl-forecast-lab-v2", JSON.stringify({
  state: { theme: "light", audienceMode: "expert", season: "2024/25" }, version: 0,
})]]);
globalThis.window = { localStorage: {
  getItem: (key) => saved.get(key) ?? null,
  setItem: (key, value) => saved.set(key, value),
  removeItem: (key) => saved.delete(key),
} };
const { useDashboardStore } = await import("../src/stores/useDashboardStore.ts");

function prematchHook(queryResults = []) {
  const configs = [];
  const source = readFileSync(new URL("../src/features/predictor/usePrematchData.ts", import.meta.url), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, require: (name) => {
    if (name === "react") return { useMemo: (fn) => fn() };
    if (name === "@tanstack/react-query") return { useQuery: (config) => {
      configs.push(config);
      return queryResults[configs.length - 1] ?? {};
    } };
    return name.endsWith("tv6Api") ? { tv6Api: {} } : { forecastApi: {} };
  } });
  return { run: exports.usePrematchData, configs };
}
const params = {
  canQuery: true, audienceMode: "expert", predictMode: "upcoming",
  homeTeam: "Arsenal", awayTeam: "Chelsea", effectiveSeason: "2026/27",
  inspectMatchId: null, isLatestSeason: true,
  openAccordions: { matrix: true, comparison: true, squad: true, h2h: true },
};

test("preferences hydrate after SSR defaults and ignore stale persisted navigation", async () => {
  assert.equal(useDashboardStore.getState().theme, "dark");
  assert.equal(useDashboardStore.getState().audienceMode, "general");
  await useDashboardStore.persist.rehydrate();
  assert.equal(useDashboardStore.getState().theme, "light");
  assert.equal(useDashboardStore.getState().audienceMode, "expert");
  assert.equal(useDashboardStore.getState().season, "2026/27");
});

test("equivalent encoded links share a query key across Back/Forward", () => {
  assert.equal(canonicalSearch("?tab=predict&home=Manchester%20City&away=West%20Ham"),
    canonicalSearch("away=West+Ham&home=Manchester+City&tab=predict"));
  assert.notEqual(canonicalSearch("tab=trust"), canonicalSearch("tab=predict"));
});

test("resolving an upcoming deep link retains match and ignores late resolution", () => {
  useDashboardStore.setState({ inspectMatchId: "upcoming-A" });
  useDashboardStore.getState().syncMatchupForMatch("upcoming-A", "Fulham", "Tottenham", "2026/27");
  assert.equal(useDashboardStore.getState().inspectMatchId, "upcoming-A");
  assert.equal(useDashboardStore.getState().homeTeam, "Fulham");
  useDashboardStore.setState({ inspectMatchId: "upcoming-B" });
  useDashboardStore.getState().syncMatchupForMatch("upcoming-A", "Arsenal", "Chelsea");
  assert.equal(useDashboardStore.getState().homeTeam, "Fulham");
});

test("historical club navigation and season selection retain requested context", () => {
  useDashboardStore.getState().inspectClubHistory("Luton");
  assert.equal(useDashboardStore.getState().clubProfileOpen, true);
  assert.equal(useDashboardStore.getState().selectedClub, "Luton");
  useDashboardStore.getState().selectReplayMatch("EPL_2026_2027_A", "Arsenal", "Chelsea", "2026/27");
  useDashboardStore.getState().setSeason("2023/24");
  assert.equal(useDashboardStore.getState().season, "2023/24");
  assert.equal(useDashboardStore.getState().inspectMatchId, null);
});

test("placeholder is limited to the same fixture, season and replay snapshot", () => {
  const data = { actual_match: { match_id: "A" } };
  const fixture = ["Arsenal", "Chelsea", "2023/24", "A"];
  const previous = { queryKey: ["predict", ...fixture, 0] };
  assert.equal(keepFixtureData(data, previous, fixture), data);
  for (const [index, value] of [[0, "Liverpool"], [1, "Luton"], [2, "2024/25"], [3, "B"], [3, null]]) {
    const next = [...fixture]; next[index] = value;
    assert.equal(keepFixtureData(data, previous, next), undefined);
  }
});

test("historical free-pair accordions cannot request current TV6 context", () => {
  const hook = prematchHook();
  hook.run({ ...params, effectiveSeason: "2023/24", isLatestSeason: false });
  assert.equal(hook.configs[1].enabled, false);
  assert.equal(hook.configs[1].placeholderData, undefined);
  assert.equal(hook.configs[1].queryKey.at(-1), "2023/24");
});

test("verify waits for the requested replay instead of querying a previous match", () => {
  const oldMatch = { match: { match_id: "A", season: "2020/21", home_team: "Fulham" } };
  const hook = prematchHook([{}, { data: oldMatch }]);
  hook.run({ ...params, predictMode: "replay", inspectMatchId: "B" });
  assert.equal(hook.configs[2].enabled, false);
  const current = prematchHook([{}, { data: { match: { match_id: "B", season: "2023/24", home_team: "Luton" } } }]);
  current.run({ ...params, predictMode: "replay", inspectMatchId: "B" });
  assert.equal(current.configs[2].enabled, true);
  assert.equal(current.configs[2].queryKey[2], "2023/24");
  assert.equal(current.configs[2].queryKey[3], "Luton");
});
