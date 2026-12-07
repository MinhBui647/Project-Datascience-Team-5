"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { forecastApi } from "@/lib/api";
import {
  useDashboardStore,
  ZERO_WHAT_IF,
  type ExploreSubTab,
  type LabTab,
  type PredictMode,
} from "@/stores/useDashboardStore";
import { AppHeader } from "@/components/layout/AppHeader";
import { StoryStepper } from "@/components/layout/StoryStepper";
import { PredictorView } from "@/features/predictor/PredictorView";
import { LeagueOverviewView } from "@/features/overview/LeagueOverviewView";
import { ModelTrustView } from "@/features/evaluation/ModelTrustView";
import { DataExploreView } from "@/features/explore/DataExploreView";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { canonicalSearch } from "@/stores/dashboardNavigation";

const VALID_TABS = new Set<LabTab>([
  "predict",
  "overview",
  "trust",
  "explore",
]);

function isLabTab(val: string | null): val is LabTab {
  return val !== null && VALID_TABS.has(val as LabTab);
}

function inferSeasonFromMatchId(matchId: string | null): string | null {
  if (!matchId) return null;
  const m = /^EPL_(\d{4})_(\d{4})_/.exec(matchId);
  if (!m) return null;
  return `${m[1]}/${m[2]!.slice(2)}`;
}

function HomePageContent() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const searchKey = canonicalSearch(searchParams.toString());

  const theme = useDashboardStore((s) => s.theme);
  const activeTab = useDashboardStore((s) => s.activeTab);
  const exploreSub = useDashboardStore((s) => s.exploreSub);
  const predictMode = useDashboardStore((s) => s.predictMode);
  const clubProfileOpen = useDashboardStore((s) => s.clubProfileOpen);
  const selectedIssueCode = useDashboardStore((s) => s.selectedIssueCode);
  const season = useDashboardStore((s) => s.season);
  const selectedClub = useDashboardStore((s) => s.selectedClub);
  const networkClub = useDashboardStore((s) => s.networkClub);
  const networkView = useDashboardStore((s) => s.networkView);
  const prSeason = useDashboardStore((s) => s.prSeason);
  const homeTeam = useDashboardStore((s) => s.homeTeam);
  const awayTeam = useDashboardStore((s) => s.awayTeam);
  const inspectMatchId = useDashboardStore((s) => s.inspectMatchId);

  const [preferencesReady, setPreferencesReady] = useState(false);
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const lastVersionRef = useRef<string | null>(null);
  const isPopStateRef = useRef(false);
  const isInitialHydrationRef = useRef(true);
  const lastWrittenQueryRef = useRef<string | null>(null);
  const urlHadSeasonRef = useRef(false);
  const latestSeasonRef = useRef("2026/27");
  const prevNavRef = useRef<{
    tab: LabTab;
    exploreSub: ExploreSubTab;
    clubProfileOpen: boolean;
    predictMode: PredictMode;
  } | null>(null);

  const urlReady = preferencesReady && hydratedKey !== null;

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve(useDashboardStore.persist?.rehydrate()).then(() => {
      if (!cancelled) setPreferencesReady(true);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const applySearch = useCallback(
    (search: string, resetMissing: boolean, isPopState: boolean) => {
      const params = new URLSearchParams(search);
      const tabParam = params.get("tab");
      const subParam = params.get("sub");
      const modeParam = params.get("mode");
      const seasonParam = params.get("season");
      const clubParam = params.get("club");
      const viewParam = params.get("view");
      const prSeasonParam = params.get("pr_season");
      const homeParam = params.get("home");
      const awayParam = params.get("away");
      const matchParam = params.get("match") ?? params.get("match_id");
      const issueParam = params.get("issue");
      const hash = typeof window !== "undefined" ? window.location.hash : "";

      const hasAny =
        tabParam !== null ||
        subParam !== null ||
        modeParam !== null ||
        seasonParam !== null ||
        clubParam !== null ||
        viewParam !== null ||
        prSeasonParam !== null ||
        homeParam !== null ||
        awayParam !== null ||
        matchParam !== null ||
        issueParam !== null ||
        hash === "#issues" ||
        hash === "#deep-diagnostics";

      if (!hasAny && !resetMissing) return;

      const inferredSeason = inferSeasonFromMatchId(matchParam);
      const effectiveSeasonParam = seasonParam || inferredSeason;
      if (effectiveSeasonParam) {
        urlHadSeasonRef.current = true;
      }

      useDashboardStore.setState((prev) => {
        let nextTab: LabTab = prev.activeTab;
        let nextExploreSub: ExploreSubTab = prev.exploreSub;
        let nextClubProfileOpen = resetMissing ? false : prev.clubProfileOpen;
        let nextDeepDiagnosticsOpen =
          hash === "#deep-diagnostics"
            ? true
            : resetMissing
              ? false
              : prev.deepDiagnosticsOpen;
        let nextSelectedIssueCode =
          issueParam !== null
            ? issueParam || null
            : resetMissing
              ? null
              : prev.selectedIssueCode;

        if (tabParam === "lab") {
          if (subParam === "network") {
            nextTab = "explore";
            nextExploreSub = "network";
          } else if (subParam === "quality") {
            nextTab = "explore";
            nextExploreSub = "quality";
          } else if (subParam === "diagnostics") {
            nextTab = "trust";
            nextDeepDiagnosticsOpen = true;
          } else {
            nextTab = "trust";
          }
        } else if (tabParam === "readiness") {
          if (issueParam !== null || hash === "#issues") {
            nextTab = "explore";
            nextExploreSub = "quality";
            nextSelectedIssueCode = issueParam || null;
          } else {
            nextTab = "trust";
          }
        } else if (tabParam === "overview") {
          if (subParam === "eda_history") {
            nextTab = "explore";
            nextExploreSub = "quality";
          } else if (subParam === "club_strength" || Boolean(clubParam)) {
            nextTab = "overview";
            nextClubProfileOpen = true;
          } else {
            nextTab = "overview";
            nextClubProfileOpen = false;
          }
        } else if (tabParam === "explore") {
          nextTab = "explore";
          nextExploreSub =
            subParam === "quality"
              ? "quality"
              : subParam === "network"
                ? "network"
                : resetMissing
                  ? "network"
                  : prev.exploreSub;
        } else if (tabParam === "trust") {
          nextTab = "trust";
        } else if (tabParam === "predict") {
          nextTab = "predict";
        } else if (isLabTab(tabParam)) {
          nextTab = tabParam;
        } else if (resetMissing) {
          nextTab = "predict";
        }

        let nextPredictMode: PredictMode = prev.predictMode;
        if (modeParam === "replay" || modeParam === "verify") {
          nextPredictMode = "replay";
        } else if (modeParam === "upcoming") {
          nextPredictMode = "upcoming";
        } else if (matchParam) {
          if (inferredSeason && inferredSeason !== latestSeasonRef.current) {
            nextPredictMode = "replay";
          } else {
            nextPredictMode = "upcoming";
          }
        } else if (nextTab === "predict" && resetMissing) {
          nextPredictMode = "upcoming";
        }

        const isNetwork = nextTab === "explore" && nextExploreSub === "network";

        return {
          activeTab: nextTab,
          exploreSub: nextExploreSub,
          predictMode: nextPredictMode,
          clubProfileOpen: nextClubProfileOpen,
          deepDiagnosticsOpen: nextDeepDiagnosticsOpen,
          selectedIssueCode: nextSelectedIssueCode,
          ...(effectiveSeasonParam
            ? { season: effectiveSeasonParam }
            : isPopState
              ? { season: latestSeasonRef.current }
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
          ...(nextPredictMode === "replay"
            ? { whatIfOpen: false, whatIf: ZERO_WHAT_IF }
            : {}),
          inspectMatchId: matchParam || null,
          returnContext: null,
        };
      });
    },
    [],
  );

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
    if (!preferencesReady) return;
    if (!isInitialHydrationRef.current && lastWrittenQueryRef.current === searchKey) {
      lastWrittenQueryRef.current = null;
      setHydratedKey(searchKey);
      return;
    }

    if (
      !isInitialHydrationRef.current &&
      typeof window !== "undefined" &&
      lastWrittenQueryRef.current !== null &&
      searchKey !== canonicalSearch(window.location.search)
    ) {
      return;
    }

    const isInitial = isInitialHydrationRef.current;
    if (isInitial) {
      isInitialHydrationRef.current = false;
      const initialParams = new URLSearchParams(searchKey);
      const initialSeason = initialParams.get("season");
      const initialMatch =
        initialParams.get("match") ?? initialParams.get("match_id");
      urlHadSeasonRef.current = Boolean(
        initialSeason || inferSeasonFromMatchId(initialMatch),
      );
    }

    lastWrittenQueryRef.current = null;
    applySearch(searchKey, !isInitial, isPopStateRef.current);

    const snap = useDashboardStore.getState();
    prevNavRef.current = {
      tab: snap.activeTab,
      exploreSub: snap.exploreSub,
      clubProfileOpen: snap.clubProfileOpen,
      predictMode: snap.predictMode,
    };
    setHydratedKey(searchKey);
  }, [preferencesReady, searchKey, applySearch]);

  // Keep URL query params synchronized with store state (only after current searchKey has hydrated)
  useEffect(() => {
    if (hydratedKey === null || hydratedKey !== searchKey) return;

    const params = new URLSearchParams();
    params.set("tab", activeTab);

    if (activeTab === "predict") {
      if (predictMode === "replay") {
        params.set("mode", "replay");
      }
    } else if (activeTab === "overview") {
      if (clubProfileOpen && selectedClub) {
        params.set("club", selectedClub);
      }
    } else if (activeTab === "explore") {
      params.set("sub", exploreSub);
      if (exploreSub === "network") {
        if (networkClub) {
          params.set("club", networkClub);
        }
        if (networkView) {
          params.set("view", networkView);
        }
        if (prSeason) {
          params.set("pr_season", prSeason);
        }
      } else if (exploreSub === "quality" && selectedIssueCode) {
        params.set("issue", selectedIssueCode);
      }
    }

    if (season) {
      params.set("season", season);
    }
    params.set("home", homeTeam);
    params.set("away", awayTeam);
    if (activeTab === "predict" && inspectMatchId) {
      params.set("match", inspectMatchId);
    }

    const prevNav = prevNavRef.current;
    const navChanged =
      prevNav !== null &&
      (prevNav.tab !== activeTab ||
        (activeTab === "explore" && prevNav.exploreSub !== exploreSub) ||
        (activeTab === "overview" && prevNav.clubProfileOpen !== clubProfileOpen) ||
        (activeTab === "predict" && prevNav.predictMode !== predictMode));

    prevNavRef.current = {
      tab: activeTab,
      exploreSub,
      clubProfileOpen,
      predictMode,
    };

    const preservedHash = navChanged ? "" : window.location.hash;
    const nextSearch = canonicalSearch(params.toString());
    const nextUrl = `${window.location.pathname}?${nextSearch}${preservedHash}`;
    const currentUrl = `${window.location.pathname}?${canonicalSearch(window.location.search)}${window.location.hash}`;

    if (isPopStateRef.current) {
      isPopStateRef.current = false;
      if (nextUrl !== currentUrl) {
        lastWrittenQueryRef.current = nextSearch;
        window.history.replaceState(null, "", nextUrl);
      }
      return;
    }

    if (nextUrl === currentUrl) {
      lastWrittenQueryRef.current = null;
      return;
    }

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
    exploreSub,
    predictMode,
    clubProfileOpen,
    selectedIssueCode,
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

  useEffect(() => {
    if (metaQuery.data?.latest_season) {
      latestSeasonRef.current = metaQuery.data.latest_season;
    }
  }, [metaQuery.data?.latest_season]);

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

  // Scroll to target anchor (#deep-diagnostics or #issues) after hydration if present
  useEffect(() => {
    if (!urlReady) return;
    const hash = window.location.hash;
    if (hash === "#deep-diagnostics" || hash === "#issues") {
      const targetId = hash.slice(1);
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }, [urlReady, activeTab, exploreSub]);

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

  if (!urlReady) return <LoadingSkeleton variant="predictor" />;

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
          {activeTab === "trust" ? <ModelTrustView meta={metaQuery.data} /> : null}
          {activeTab === "explore" ? <DataExploreView meta={metaQuery.data} /> : null}
        </div>
      </main>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<LoadingSkeleton variant="predictor" />}>
      <HomePageContent />
    </Suspense>
  );
}
