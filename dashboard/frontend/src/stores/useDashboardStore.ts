"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type LabTab = "predict" | "overview" | "trust" | "explore";
export type ExploreSubTab = "network" | "quality";
export type PredictMode = "upcoming" | "replay";
export type AudienceMode = "general" | "expert";
export type ThemeMode = "dark" | "light";
export type StoryId = "title_clash" | "big_upset" | "covid_shock";

export interface WhatIfState {
  eloHome: number;
  eloAway: number;
  xgHome: number;
  xgAway: number;
  goalsHome: number;
  goalsAway: number;
}

export const ZERO_WHAT_IF: WhatIfState = {
  eloHome: 0,
  eloAway: 0,
  xgHome: 0,
  xgAway: 0,
  goalsHome: 0,
  goalsAway: 0,
};

export interface ReturnContext {
  tab: LabTab;
  exploreSub?: ExploreSubTab;
  clubProfileOpen?: boolean;
  label: string;
}

interface DashboardState {
  theme: ThemeMode;
  audienceMode: AudienceMode;
  activeTab: LabTab;
  exploreSub: ExploreSubTab;
  predictMode: PredictMode;
  clubProfileOpen: boolean;
  deepDiagnosticsOpen: boolean;
  selectedIssueCode: string | null;
  season: string;
  selectedClub: string;
  networkClub: string | null;
  networkView: string;
  prSeason: string;
  homeTeam: string;
  awayTeam: string;
  inspectMatchId: string | null;
  returnContext: ReturnContext | null;
  whatIfOpen: boolean;
  whatIf: WhatIfState;
  testOutcomeFilter: string;
  storyOpen: boolean;
  storyId: StoryId;
  storyStep: number;

  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setAudienceMode: (mode: AudienceMode) => void;
  toggleAudienceMode: () => void;
  setActiveTab: (tab: LabTab) => void;
  setExploreSub: (sub: ExploreSubTab) => void;
  setPredictMode: (mode: PredictMode) => void;
  selectReplayMatch: (
    matchId: string,
    home: string,
    away: string,
    season?: string | null,
  ) => void;
  setClubProfileOpen: (open: boolean) => void;
  setDeepDiagnosticsOpen: (open: boolean) => void;
  setSelectedIssueCode: (code: string | null) => void;
  openDataQuality: (issueCode?: string | null) => void;
  openTrust: (deep?: boolean) => void;
  setSeason: (season: string) => void;
  setSelectedClub: (club: string) => void;
  setNetworkClub: (club: string | null) => void;
  setNetworkView: (view: string) => void;
  setPrSeason: (prSeason: string) => void;
  setMatchup: (home: string, away: string) => void;
  syncMatchupForMatch: (matchId: string, home: string, away: string, season?: string | null) => void;
  swapMatchup: () => void;
  setWhatIfOpen: (open: boolean) => void;
  setWhatIf: (patch: Partial<WhatIfState>) => void;
  resetWhatIf: () => void;
  setTestOutcomeFilter: (outcome: string) => void;

  // Story & Cross-Tab Drill-downs
  openStory: (id?: StoryId) => void;
  closeStory: () => void;
  setStoryContext: (
    patch: Partial<
      Pick<
        DashboardState,
        | "storyId"
        | "storyStep"
        | "activeTab"
        | "exploreSub"
        | "predictMode"
        | "clubProfileOpen"
        | "deepDiagnosticsOpen"
        | "selectedIssueCode"
        | "season"
        | "selectedClub"
        | "networkClub"
        | "networkView"
        | "prSeason"
        | "homeTeam"
        | "awayTeam"
        | "inspectMatchId"
        | "returnContext"
        | "whatIfOpen"
        | "whatIf"
        | "testOutcomeFilter"
      >
    >,
  ) => void;
  predictWithClub: (team: string, opponent: string, season?: string) => void;
  inspectMatchup: (
    home: string,
    away: string,
    season: string,
    matchId?: string | null,
    returnCtx?: ReturnContext | null,
  ) => void;
  clearReturnContext: () => void;
  goBackToReturnContext: () => void;
  inspectClubHistory: (team: string) => void;
}

export const useDashboardStore = create<DashboardState>()(
  persist(
    (set) => ({
      theme: "dark",
      audienceMode: "general",
      activeTab: "predict",
      exploreSub: "network",
      predictMode: "upcoming",
      clubProfileOpen: false,
      deepDiagnosticsOpen: false,
      selectedIssueCode: null,
      season: "2026/27",
      selectedClub: "Arsenal",
      networkClub: null,
      networkView: "force",
      prSeason: "all",
      homeTeam: "Arsenal",
      awayTeam: "Manchester City",
      inspectMatchId: null,
      returnContext: null,
      whatIfOpen: false,
      whatIf: ZERO_WHAT_IF,
      testOutcomeFilter: "all",
      storyOpen: false,
      storyId: "title_clash",
      storyStep: 0,

      setTheme: (theme) => set({ theme }),
      toggleTheme: () =>
        set((s) => ({ theme: s.theme === "dark" ? "light" : "dark" })),
      setAudienceMode: (audienceMode) => set({ audienceMode }),
      toggleAudienceMode: () =>
        set((s) => ({
          audienceMode: s.audienceMode === "general" ? "expert" : "general",
        })),

      setActiveTab: (activeTab) => set({ activeTab }),

      setExploreSub: (exploreSub) =>
        set({
          activeTab: "explore",
          exploreSub,
        }),

      setPredictMode: (predictMode) =>
        set((s) =>
          predictMode === "replay"
            ? {
                predictMode: "replay",
                inspectMatchId: s.predictMode === "replay" ? s.inspectMatchId : null,
                whatIfOpen: false,
                whatIf: ZERO_WHAT_IF,
              }
            : {
                predictMode: "upcoming",
                inspectMatchId: null,
              },
        ),

      selectReplayMatch: (matchId, home, away, season) =>
        set({
          activeTab: "predict",
          predictMode: "replay",
          inspectMatchId: matchId,
          homeTeam: home,
          awayTeam: away,
          ...(season ? { season } : {}),
          whatIfOpen: false,
          whatIf: ZERO_WHAT_IF,
        }),

      setClubProfileOpen: (clubProfileOpen) => set({ clubProfileOpen }),
      setDeepDiagnosticsOpen: (deepDiagnosticsOpen) => set({ deepDiagnosticsOpen }),
      setSelectedIssueCode: (selectedIssueCode) => set({ selectedIssueCode }),

      openDataQuality: (issueCode) =>
        set({
          activeTab: "explore",
          exploreSub: "quality",
          ...(issueCode !== undefined ? { selectedIssueCode: issueCode } : {}),
        }),

      openTrust: (deep) =>
        set((s) => ({
          activeTab: "trust",
          ...(deep !== undefined ? { deepDiagnosticsOpen: deep } : {}),
          ...(deep === undefined ? { deepDiagnosticsOpen: s.deepDiagnosticsOpen } : {}),
        })),

      setSeason: (season) =>
        set({ season, inspectMatchId: null, returnContext: null }),
      setSelectedClub: (selectedClub) => set({ selectedClub }),
      setNetworkClub: (networkClub) => set({ networkClub }),
      setNetworkView: (networkView) => set({ networkView }),
      setPrSeason: (prSeason) => set({ prSeason }),
      setMatchup: (homeTeam, awayTeam) =>
        set({
          homeTeam,
          awayTeam,
          whatIf: ZERO_WHAT_IF,
          inspectMatchId: null,
          returnContext: null,
        }),
      // Resolving a deep link is not a manual matchup change: retain its match ID.
      syncMatchupForMatch: (matchId, homeTeam, awayTeam, season) =>
        set((s) => s.inspectMatchId === matchId ? {
          homeTeam,
          awayTeam,
          ...(season ? { season } : {}),
        } : {}),
      swapMatchup: () =>
        set((s) => ({
          homeTeam: s.awayTeam,
          awayTeam: s.homeTeam,
          whatIf: {
            eloHome: s.whatIf.eloAway,
            eloAway: s.whatIf.eloHome,
            xgHome: s.whatIf.xgAway,
            xgAway: s.whatIf.xgHome,
            goalsHome: s.whatIf.goalsAway,
            goalsAway: s.whatIf.goalsHome,
          },
          inspectMatchId: null,
          returnContext: null,
        })),
      setWhatIfOpen: (whatIfOpen) => set({ whatIfOpen }),
      setWhatIf: (patch) =>
        set((s) => ({ whatIf: { ...s.whatIf, ...patch } })),
      resetWhatIf: () => set({ whatIf: ZERO_WHAT_IF }),
      setTestOutcomeFilter: (testOutcomeFilter) => set({ testOutcomeFilter }),

      openStory: (id) =>
        set((s) => ({
          storyOpen: true,
          storyId: id ?? s.storyId,
          storyStep: 0,
        })),
      closeStory: () =>
        set({
          storyOpen: false,
          whatIfOpen: false,
          whatIf: ZERO_WHAT_IF,
        }),
      setStoryContext: (patch) => set((s) => ({ ...s, ...patch })),

      predictWithClub: (team, opponent, season) =>
        set((s) => ({
          activeTab: "predict",
          predictMode: "upcoming",
          season: season ?? s.season,
          homeTeam: team,
          awayTeam: opponent,
          whatIf: ZERO_WHAT_IF,
          inspectMatchId: null,
          returnContext: null,
        })),

      inspectMatchup: (home, away, season, matchId, returnCtx) =>
        set({
          activeTab: "predict",
          predictMode: matchId ? "replay" : "upcoming",
          season,
          homeTeam: home,
          awayTeam: away,
          inspectMatchId: matchId ?? null,
          returnContext: returnCtx ?? null,
          whatIfOpen: false,
          whatIf: ZERO_WHAT_IF,
        }),

      clearReturnContext: () => set({ returnContext: null }),

      goBackToReturnContext: () =>
        set((s) => {
          if (!s.returnContext) return s;
          return {
            activeTab: s.returnContext.tab,
            ...(s.returnContext.exploreSub
              ? { exploreSub: s.returnContext.exploreSub }
              : {}),
            ...(s.returnContext.clubProfileOpen !== undefined
              ? { clubProfileOpen: s.returnContext.clubProfileOpen }
              : {}),
            returnContext: null,
          };
        }),

      inspectClubHistory: (team) =>
        set({
          activeTab: "overview",
          clubProfileOpen: true,
          selectedClub: team,
        }),
    }),
    {
      name: "khdl-epl-forecast-lab-v2",
      skipHydration: true,
      partialize: (s) => ({
        theme: s.theme,
        audienceMode: s.audienceMode,
      }),
      merge: (persisted, current) => {
        const p = persisted as Partial<DashboardState> | undefined;
        return {
          ...current,
          ...(p?.theme === "dark" || p?.theme === "light" ? { theme: p.theme } : {}),
          ...(p?.audienceMode === "general" || p?.audienceMode === "expert"
            ? { audienceMode: p.audienceMode }
            : {}),
        };
      },
    },
  ),
);
