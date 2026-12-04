"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { forecastApi } from "@/lib/api";
import {
  useDashboardStore,
  type LabSubTab,
  type LabTab,
} from "@/stores/useDashboardStore";
import { AppHeader } from "@/components/layout/AppHeader";
import { StoryStepper } from "@/components/layout/StoryStepper";
import { PredictorView } from "@/features/predictor/PredictorView";
import { LeagueOverviewView } from "@/features/overview/LeagueOverviewView";
import { ReadinessView } from "@/features/readiness/ReadinessView";
import { AnalyticsLabView } from "@/features/lab/AnalyticsLabView";

const VALID_TABS = new Set<LabTab>(["predict", "overview", "readiness", "lab"]);
const VALID_SUBS = new Set<LabSubTab>(["performance", "diagnostics", "network", "quality"]);

function isLabTab(val: string | null): val is LabTab {
  return val !== null && VALID_TABS.has(val as LabTab);
}

function isLabSubTab(val: string | null): val is LabSubTab {
  return val !== null && VALID_SUBS.has(val as LabSubTab);
}

export default function HomePage() {
  const queryClient = useQueryClient();
  const theme = useDashboardStore((s) => s.theme);
  const activeTab = useDashboardStore((s) => s.activeTab);
  const labSubTab = useDashboardStore((s) => s.labSubTab);
  const season = useDashboardStore((s) => s.season);
  const homeTeam = useDashboardStore((s) => s.homeTeam);
  const awayTeam = useDashboardStore((s) => s.awayTeam);
  const inspectMatchId = useDashboardStore((s) => s.inspectMatchId);

  const [urlReady, setUrlReady] = useState(false);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const lastVersionRef = useRef<string | null>(null);
  const isPopStateRef = useRef(false);
  const prevNavRef = useRef<{ tab: LabTab; sub: LabSubTab } | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  // Hydrate initial state from URL query params on mount & listen for Back/Forward
  useEffect(() => {
    const applySearch = (search: string, resetMissing: boolean) => {
      const params = new URLSearchParams(search);
      const tabParam = params.get("tab");
      const subParam = params.get("sub");
      const seasonParam = params.get("season");
      const homeParam = params.get("home");
      const awayParam = params.get("away");
      const matchParam = params.get("match");

      const hasAny =
        tabParam !== null ||
        subParam !== null ||
        seasonParam !== null ||
        homeParam !== null ||
        awayParam !== null ||
        matchParam !== null;

      if (!hasAny && !resetMissing) return;

      useDashboardStore.setState((prev) => ({
        activeTab: isLabTab(tabParam)
          ? tabParam
          : resetMissing
            ? "predict"
            : prev.activeTab,
        labSubTab: isLabSubTab(subParam)
          ? subParam
          : resetMissing
            ? "performance"
            : prev.labSubTab,
        ...(seasonParam ? { season: seasonParam } : {}),
        ...(homeParam ? { homeTeam: homeParam } : {}),
        ...(awayParam ? { awayTeam: awayParam } : {}),
        inspectMatchId: matchParam || null,
        returnContext: null,
      }));
    };

    applySearch(window.location.search, false);
    const snap = useDashboardStore.getState();
    prevNavRef.current = { tab: snap.activeTab, sub: snap.labSubTab };
    // Let URL-driven store updates settle before enabling dependent queries.
    const readyTimer = window.setTimeout(() => setUrlReady(true), 0);

    const handlePopState = () => {
      isPopStateRef.current = true;
      applySearch(window.location.search, true);
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.clearTimeout(readyTimer);
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  // Keep URL query params synchronized with store state
  useEffect(() => {
    if (!urlReady) return;
    const params = new URLSearchParams();
    params.set("tab", activeTab);
    if (activeTab === "lab") {
      params.set("sub", labSubTab);
    }
    if (season) {
      params.set("season", season);
    }
    params.set("home", homeTeam);
    params.set("away", awayTeam);
    if (inspectMatchId) {
      params.set("match", inspectMatchId);
    }

    const nextUrl = `${window.location.pathname}?${params.toString()}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;

    const prevNav = prevNavRef.current;
    const navChanged =
      prevNav !== null &&
      (prevNav.tab !== activeTab ||
        (activeTab === "lab" && prevNav.sub !== labSubTab));

    prevNavRef.current = { tab: activeTab, sub: labSubTab };

    if (isPopStateRef.current) {
      isPopStateRef.current = false;
      if (nextUrl !== currentUrl) {
        window.history.replaceState(null, "", nextUrl);
      }
      return;
    }

    if (nextUrl === currentUrl) return;

    if (navChanged) {
      window.history.pushState(null, "", nextUrl);
    } else {
      window.history.replaceState(null, "", nextUrl);
    }
  }, [
    urlReady,
    activeTab,
    labSubTab,
    season,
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

  useEffect(() => {
    if (!urlReady) return;
    if (metaQuery.data && (!season || !metaQuery.data.seasons.includes(season))) {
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
