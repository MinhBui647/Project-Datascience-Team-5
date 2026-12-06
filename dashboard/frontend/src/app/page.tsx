"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { forecastApi } from "@/lib/api";
import {
  useDashboardStore,
  type LabSubTab,
  type LabTab,
  type OverviewSubTab,
} from "@/stores/useDashboardStore";
import { AppHeader } from "@/components/layout/AppHeader";
import { StoryStepper } from "@/components/layout/StoryStepper";
import { PredictorView } from "@/features/predictor/PredictorView";
import { LeagueOverviewView } from "@/features/overview/LeagueOverviewView";
import { ReadinessView } from "@/features/readiness/ReadinessView";
import { AnalyticsLabView } from "@/features/lab/AnalyticsLabView";

const VALID_TABS = new Set<LabTab>(["predict", "overview", "readiness", "lab"]);
const VALID_SUBS = new Set<LabSubTab>(["performance", "diagnostics", "network", "quality"]);
const VALID_OVERVIEW_SUBS = new Set<OverviewSubTab>([
  "race_sim",
  "club_strength",
  "eda_history",
]);

function isLabTab(val: string | null): val is LabTab {
  return val !== null && VALID_TABS.has(val as LabTab);
}

function isLabSubTab(val: string | null): val is LabSubTab {
  return val !== null && VALID_SUBS.has(val as LabSubTab);
}

function isOverviewSubTab(val: string | null): val is OverviewSubTab {
  return val !== null && VALID_OVERVIEW_SUBS.has(val as OverviewSubTab);
}

function HomePageContent() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();

  const theme = useDashboardStore((s) => s.theme);
  const activeTab = useDashboardStore((s) => s.activeTab);
  const labSubTab = useDashboardStore((s) => s.labSubTab);
  const overviewSub = useDashboardStore((s) => s.overviewSub);
  const season = useDashboardStore((s) => s.season);
  const selectedClub = useDashboardStore((s) => s.selectedClub);
  const networkClub = useDashboardStore((s) => s.networkClub);
  const networkView = useDashboardStore((s) => s.networkView);
  const prSeason = useDashboardStore((s) => s.prSeason);
  const homeTeam = useDashboardStore((s) => s.homeTeam);
  const awayTeam = useDashboardStore((s) => s.awayTeam);
  const inspectMatchId = useDashboardStore((s) => s.inspectMatchId);

  const [hydratedKey, setHydratedKey] = useState<string | null>(null);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const lastVersionRef = useRef<string | null>(null);
  const isPopStateRef = useRef(false);
  const isInitialHydrationRef = useRef(true);
  const lastWrittenQueryRef = useRef<string | null>(null);
  const urlHadSeasonRef = useRef(false);
  const prevNavRef = useRef<{
    tab: LabTab;
    sub: LabSubTab;
    overviewSub: OverviewSubTab;
  } | null>(null);

  const urlReady = hydratedKey !== null;

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const applySearch = useCallback((search: string, resetMissing: boolean, isPopState: boolean) => {
    const params = new URLSearchParams(search);
    const tabParam = params.get("tab");
    const subParam = params.get("sub");
    const seasonParam = params.get("season");
    const clubParam = params.get("club");
    const viewParam = params.get("view");
    const prSeasonParam = params.get("pr_season");
    const homeParam = params.get("home");
    const awayParam = params.get("away");
    const matchParam = params.get("match");

    const hasAny =
      tabParam !== null ||
      subParam !== null ||
      seasonParam !== null ||
      clubParam !== null ||
      viewParam !== null ||
      prSeasonParam !== null ||
      homeParam !== null ||
      awayParam !== null ||
      matchParam !== null;

    if (!hasAny && !resetMissing) return;

    useDashboardStore.setState((prev) => {
      const nextTab = isLabTab(tabParam)
        ? tabParam
        : resetMissing
          ? "predict"
          : prev.activeTab;

      const nextLabSub =
        nextTab === "lab"
          ? isLabSubTab(subParam)
            ? subParam
            : resetMissing
              ? "performance"
              : prev.labSubTab
          : resetMissing
            ? "performance"
            : prev.labSubTab;

      const nextOverviewSub =
        nextTab === "overview"
          ? isOverviewSubTab(subParam)
            ? subParam
            : resetMissing
              ? "race_sim"
              : prev.overviewSub
          : resetMissing
            ? "race_sim"
            : prev.overviewSub;

      const isNetwork = nextTab === "lab" && nextLabSub === "network";

      return {
        activeTab: nextTab,
        labSubTab: nextLabSub,
        overviewSub: nextOverviewSub,
        ...(seasonParam
          ? { season: seasonParam }
          : isPopState
            ? { season: "2026/27" }
            : {}),
        ...(nextTab === "overview" && clubParam ? { selectedClub: clubParam } : {}),
        ...(isNetwork
          ? {
              networkClub: clubParam || (resetMissing ? null : prev.networkClub),
              networkView: viewParam || (resetMissing ? "force" : prev.networkView),
              prSeason: prSeasonParam || (resetMissing ? "all" : prev.prSeason),
            }
          : {}),
        ...(homeParam ? { homeTeam: homeParam } : {}),
        ...(awayParam ? { awayTeam: awayParam } : {}),
        inspectMatchId: matchParam || null,
        returnContext: null,
      };
    });
  }, []);

  // Track browser Back/Forward popstate
  useEffect(() => {
    const handlePopState = () => {
      isPopStateRef.current = true;
      lastWrittenQueryRef.current = null;
      applySearch(window.location.search, true, true);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [applySearch]);

  // Hydrate state from URL query params on mount AND whenever Next.js <Link> updates searchParams
  useEffect(() => {
    if (!isInitialHydrationRef.current && lastWrittenQueryRef.current === searchKey) {
      lastWrittenQueryRef.current = null;
      setHydratedKey(searchKey);
      return;
    }

    const isInitial = isInitialHydrationRef.current;
    if (isInitial) {
      isInitialHydrationRef.current = false;
      urlHadSeasonRef.current = Boolean(new URLSearchParams(searchKey).get("season"));
    }

    lastWrittenQueryRef.current = null;
    applySearch(searchKey, !isInitial, isPopStateRef.current);

    const snap = useDashboardStore.getState();
    prevNavRef.current = {
      tab: snap.activeTab,
      sub: snap.labSubTab,
      overviewSub: snap.overviewSub,
    };
    setHydratedKey(searchKey);
  }, [searchKey, applySearch]);

  // Keep URL query params synchronized with store state (only after current searchKey has hydrated)
  useEffect(() => {
    if (hydratedKey === null || hydratedKey !== searchKey) return;

    const params = new URLSearchParams();
    params.set("tab", activeTab);
    if (activeTab === "overview") {
      params.set("sub", overviewSub);
      if (overviewSub === "club_strength" && selectedClub) {
        params.set("club", selectedClub);
      }
    } else if (activeTab === "lab") {
      params.set("sub", labSubTab);
      if (labSubTab === "network") {
        if (networkClub) {
          params.set("club", networkClub);
        }
        if (networkView) {
          params.set("view", networkView);
        }
        if (prSeason) {
          params.set("pr_season", prSeason);
        }
      }
    }
    if (season) {
      params.set("season", season);
    }
    params.set("home", homeTeam);
    params.set("away", awayTeam);
    if (inspectMatchId) {
      params.set("match", inspectMatchId);
    }

    const nextSearch = params.toString();
    const nextUrl = `${window.location.pathname}?${nextSearch}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;

    const prevNav = prevNavRef.current;
    const navChanged =
      prevNav !== null &&
      (prevNav.tab !== activeTab ||
        (activeTab === "lab" && prevNav.sub !== labSubTab) ||
        (activeTab === "overview" && prevNav.overviewSub !== overviewSub));

    prevNavRef.current = { tab: activeTab, sub: labSubTab, overviewSub };

    if (isPopStateRef.current) {
      isPopStateRef.current = false;
      if (nextUrl !== currentUrl) {
        lastWrittenQueryRef.current = nextSearch;
        window.history.replaceState(null, "", nextUrl);
      }
      return;
    }

    if (nextUrl === currentUrl) return;

    lastWrittenQueryRef.current = nextSearch;
    if (navChanged) {
      window.history.pushState(null, "", nextUrl);
    } else {
      window.history.replaceState(null, "", nextUrl);
    }
  }, [
    hydratedKey,
    searchKey,
    activeTab,
    labSubTab,
    overviewSub,
    season,
    selectedClub,
    networkClub,
    networkView,
    prSeason,
    homeTeam,
    awayTeam,
    inspectMatchId,
  ]);

  const metaQuery = useQuery({
    queryKey: ["meta"],
    queryFn: () => forecastApi.getMeta(),
  });

  // Real-time smart polling: check lightweight data_version every 30s and on window focus
  const versionQuery = useQuery({
    queryKey: ["data-version"],
    queryFn: () => forecastApi.getDataVersion(),
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    staleTime: 0,
  });

  useEffect(() => {
    const ver = versionQuery.data?.data_version;
    if (!ver) return;
    if (lastVersionRef.current === null) {
      lastVersionRef.current = ver;
      return;
    }
    if (ver !== lastVersionRef.current) {
      lastVersionRef.current = ver;
      void queryClient.invalidateQueries({
        predicate: (q) => q.queryKey[0] !== "data-version",
      });
      setLiveNotice(
        `Đã tự động đồng bộ dữ liệu mới (tới ngày ${versionQuery.data?.latest_match_date ?? ""}).`,
      );
    }
  }, [versionQuery.data?.data_version, versionQuery.data?.latest_match_date, queryClient]);

  useEffect(() => {
    if (!liveNotice) return;
    const t = window.setTimeout(() => setLiveNotice(null), 6000);
    return () => window.clearTimeout(t);
  }, [liveNotice]);

  const didSyncLatestSeasonRef = useRef(false);

  useEffect(() => {
    if (!urlReady || !metaQuery.data) return;
    if (!urlHadSeasonRef.current && !didSyncLatestSeasonRef.current) {
      didSyncLatestSeasonRef.current = true;
      if (season !== metaQuery.data.latest_season) {
        useDashboardStore.setState({ season: metaQuery.data.latest_season });
      }
      return;
    }
    if (!season || !metaQuery.data.seasons.includes(season)) {
      // Preserve inspectMatchId when falling back missing/invalid season on deep links
      useDashboardStore.setState({ season: metaQuery.data.latest_season });
    }
  }, [urlReady, metaQuery.data, season]);

  // Background prefetch Tab 2 overview for active season
  useEffect(() => {
    if (!metaQuery.data) return;
    const activeSeason = metaQuery.data.seasons.includes(season)
      ? season
      : metaQuery.data.latest_season;

    void queryClient.prefetchQuery({
      queryKey: ["league-overview", activeSeason],
      queryFn: () => forecastApi.getLeagueOverview(activeSeason),
    });
  }, [metaQuery.data, season, queryClient]);

  // Background prefetch static Tab 2 & Tab 3 datasets once per data version
  useEffect(() => {
    if (!metaQuery.data) return;
    void queryClient.prefetchQuery({
      queryKey: ["league-eda"],
      queryFn: () => forecastApi.getEda(),
    });
    void queryClient.prefetchQuery({
      queryKey: ["evaluation-summary"],
      queryFn: () => forecastApi.getEvaluationSummary(),
    });
    void queryClient.prefetchQuery({
      queryKey: ["evaluation-deep"],
      queryFn: () => forecastApi.getDeepEvaluation(),
    });
    void queryClient.prefetchQuery({
      queryKey: ["network-graph", "all", 14],
      queryFn: () => forecastApi.getNetworkGraph("all", 14),
    });
  }, [metaQuery.data, queryClient]);

  const effectiveLastSyncAt = versionQuery.data?.last_sync_at || metaQuery.data?.last_sync_at;
  const effectiveSyncSource = versionQuery.data?.sync_source || metaQuery.data?.sync_source;

  return (
    <div className="lab-shell">
      <AppHeader
        meta={metaQuery.data}
        liveNotice={liveNotice}
        onDismissLiveNotice={() => setLiveNotice(null)}
        isSyncing={versionQuery.data?.is_syncing ?? false}
        lastSyncAt={effectiveLastSyncAt}
      />
      <StoryStepper meta={metaQuery.data} />
      <main className="lab-main">
        <div
          key={activeTab}
          role="tabpanel"
          aria-labelledby={`tab-${activeTab}`}
          className="lab-fade-in"
        >
          {activeTab === "predict" ? (
            <PredictorView
              meta={metaQuery.data}
              lastSyncAt={effectiveLastSyncAt}
              syncSource={effectiveSyncSource}
            />
          ) : null}
          {activeTab === "overview" ? <LeagueOverviewView meta={metaQuery.data} /> : null}
          {activeTab === "readiness" ? <ReadinessView /> : null}
          {activeTab === "lab" ? <AnalyticsLabView meta={metaQuery.data} /> : null}
        </div>
      </main>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <HomePageContent />
    </Suspense>
  );
}
