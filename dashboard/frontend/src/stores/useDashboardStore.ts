"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type LabTab = "predict" | "overview" | "readiness" | "lab";
export type LabSubTab = "performance" | "diagnostics" | "network" | "quality";
export type OverviewSubTab = "race_sim" | "club_strength" | "eda_history";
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
  subTab?: LabSubTab;
  label: string;
}

interface DashboardState {
  theme: ThemeMode;
  audienceMode: AudienceMode;
  activeTab: LabTab;
  labSubTab: LabSubTab;
  overviewSub: OverviewSubTab;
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
  setLabSubTab: (sub: LabSubTab) => void;
  setOverviewSub: (sub: OverviewSubTab) => void;
  setSeason: (season: string) => void;
  setSelectedClub: (club: string) => void;
  setNetworkClub: (club: string | null) => void;
  setNetworkView: (view: string) => void;
  setPrSeason: (prSeason: string) => void;
  setMatchup: (home: string, away: string) => void;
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
        | "labSubTab"
        | "overviewSub"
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
      labSubTab: "performance",
      overviewSub: "race_sim",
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
      setLabSubTab: (labSubTab) => set({ activeTab: "lab", labSubTab }),
      setOverviewSub: (overviewSub) => set({ activeTab: "overview", overviewSub }),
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
      swapMatchup: () =>
        set((s) => ({
          homeTeam: s.awayTeam,
          awayTeam: s.homeTeam,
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
            ...(s.returnContext.subTab ? { labSubTab: s.returnContext.subTab } : {}),
            returnContext: null,
          };
        }),

      inspectClubHistory: (team) =>
        set({
          activeTab: "overview",
          overviewSub: "club_strength",
          selectedClub: team,
        }),
    }),
    {
      name: "khdl-epl-forecast-lab-v2",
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
