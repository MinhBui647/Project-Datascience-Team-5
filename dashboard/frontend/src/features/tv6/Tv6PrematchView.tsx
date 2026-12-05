"use client";

import { useEffect, useMemo, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, ClipboardList, Database, Moon, Sun } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { cn } from "@/lib/cn";
import { tv6Api } from "@/lib/tv6Api";
import { useDashboardStore } from "@/stores/useDashboardStore";
import type { Tv6FixturesResponse, Tv6PrematchResponse } from "@/types/tv6";
import { AbsencePanel } from "./AbsencePanel";
import { ActualPanel } from "./ActualPanel";
import { ChancesPanel } from "./ChancesPanel";
import { DisciplinePanel } from "./DisciplinePanel";
import { FormPanel } from "./FormPanel";
import { H2HPanel } from "./H2HPanel";
import { HalftimePanel } from "./HalftimePanel";
import { RestPanel } from "./RestPanel";
import { Note, pct, shortDate, type Tv6Theme, teamColors } from "./tv6Shared";

type Mode = "upcoming" | "pair" | "verify";

const MODES: Array<{ id: Mode; label: string }> = [
  { id: "upcoming", label: "Trận sắp đá" },
  { id: "pair", label: "Chọn 2 đội bất kỳ" },
  { id: "verify", label: "Kiểm chứng trận đã đá" },
];

const MODE_BADGE: Record<Tv6PrematchResponse["match"]["mode"], string> = {
  upcoming: "Trước trận",
  verify: "Kiểm chứng",
  pair: "Cặp đấu giả định",
};

function dayBefore(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function selectCls(accent?: string) {
  return cn(
    "w-full rounded-lg border border-hairline bg-subtle px-3 py-2.5 text-sm font-semibold text-ink outline-none",
    accent ?? "focus:border-positive-mark",
  );
}

function QuickFacts({ d }: { d: Tv6PrematchResponse }) {
  const { home_team: home, away_team: away } = d.match;
  const facts: ReactNode[] = [];
  const fh = d.form.home;
  const fa = d.form.away;
  if (fh && fa && fh.matches.length && fa.matches.length) {
    facts.push(
      <>
        Phong độ {fh.matches.length} trận: <b>{home} {fh.points} điểm</b>, <b>{away} {fa.points} điểm</b>
      </>,
    );
  }
  const ab = d.absences;
  if (ab.home && ab.away) {
    facts.push(
      <>
        Vắng mặt: {home} {ab.home.n_out} người ({pct(ab.home.lost_minutes_share, 1)} phút), {away} {ab.away.n_out} người (
        {pct(ab.away.lost_minutes_share, 1)} phút)
      </>,
    );
  }
  const r = d.rest;
  if (r.home?.rest_days != null && r.away?.rest_days != null) {
    facts.push(
      <>
        Ngày nghỉ: {home} {r.home.rest_days}, {away} {r.away.rest_days}
      </>,
    );
  }
  const h = d.h2h;
  if (h.n) {
    facts.push(
      <>
        Đối đầu {h.n} trận: {home} thắng {h.wins}, hòa {h.draws}, thua {h.losses}
      </>,
    );
  }
  if (!facts.length) return null;
  return (
    <ul className="grid grid-cols-1 gap-2 text-xs text-ink-secondary md:grid-cols-2">
      {facts.map((f, i) => (
        <li key={i} className="rounded-lg border border-hairline bg-subtle px-3 py-2">
          {f}
        </li>
      ))}
    </ul>
  );
}

function MatchHeader({ d, theme }: { d: Tv6PrematchResponse; theme: Tv6Theme }) {
  const c = teamColors(theme);
  const m = d.match;
  return (
    <section className="dash-card">
      <div className="dash-card-body space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <ClubCrest teamName={m.home_team} size="lg" />
            <div>
              <div className="text-lg font-bold text-ink" style={{ borderBottom: `3px solid ${c.home}` }}>
                {m.home_team}
              </div>
              <div className="text-[11px] text-ink-muted">Chủ nhà</div>
            </div>
            <span className="px-2 font-mono text-lg font-bold text-ink-muted">{m.score ?? "vs"}</span>
            <div>
              <div className="text-lg font-bold text-ink" style={{ borderBottom: `3px solid ${c.away}` }}>
                {m.away_team}
              </div>
              <div className="text-[11px] text-ink-muted">Đội khách</div>
            </div>
            <ClubCrest teamName={m.away_team} size="lg" />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
            <Badge tone={m.mode === "verify" ? "info" : m.mode === "pair" ? "neutral" : "positive"}>{MODE_BADGE[m.mode]}</Badge>
            {m.date ? (
              <span className="inline-flex items-center gap-1">
                <CalendarDays size={13} /> {shortDate(m.date)}
              </span>
            ) : null}
            {m.season ? <span>Mùa {m.season}</span> : null}
            <span className="text-ink-muted">· Số liệu tính đến hết ngày {shortDate(dayBefore(m.cutoff_date))}</span>
          </div>
        </div>
        <QuickFacts d={d} />
      </div>
    </section>
  );
}

function Controls({
  fixtures,
  mode,
  current,
  onMode,
  onSelectMatch,
  onSelectPair,
}: {
  fixtures: Tv6FixturesResponse;
  mode: Mode;
  current: Tv6PrematchResponse | undefined;
  onMode: (m: Mode) => void;
  onSelectMatch: (id: string) => void;
  onSelectPair: (home: string, away: string) => void;
}) {
  const home = current?.match.home_team ?? fixtures.teams[0] ?? "";
  const away = current?.match.away_team ?? fixtures.teams[1] ?? "";
  const currentId = current?.match.match_id ?? "";
  return (
    <section className="dash-card">
      <div className="dash-card-body space-y-3">
        <div role="tablist" aria-label="Chế độ phân tích" className="inline-flex flex-wrap gap-1 rounded-lg border border-hairline bg-subtle p-1">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              onClick={() => onMode(m.id)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors",
                mode === m.id ? "bg-surface text-ink shadow-sm" : "text-ink-secondary hover:text-ink",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>

        {mode === "upcoming" ? (
          <label className="block space-y-1.5 text-xs">
            <span className="font-medium text-ink-muted">Chọn trận trong lịch thi đấu ({fixtures.upcoming.length} trận)</span>
            <select
              value={fixtures.upcoming.some((f) => f.match_id === currentId) ? currentId : ""}
              onChange={(e) => e.target.value && onSelectMatch(e.target.value)}
              className={selectCls()}
            >
              <option value="" disabled>
                — Chọn trận —
              </option>
              {fixtures.upcoming.map((f) => (
                <option key={f.match_id} value={f.match_id}>
                  {shortDate(f.date)} · {f.home_team} vs {f.away_team}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {mode === "pair" ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-ink-muted">Đội chủ nhà</span>
              <select value={home} onChange={(e) => onSelectPair(e.target.value, away)} className={selectCls()}>
                {fixtures.teams.map((t) => (
                  <option key={t} value={t} disabled={t === away}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-ink-muted">Đội khách</span>
              <select value={away} onChange={(e) => onSelectPair(home, e.target.value)} className={selectCls("focus:border-info-mark")}>
                {fixtures.teams.map((t) => (
                  <option key={t} value={t} disabled={t === home}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-[11px] text-ink-muted md:col-span-2">
              Nếu cặp đấu có trong lịch sắp tới, trang tự dùng ngày thi đấu đó. Nếu không, số liệu tính đến trận gần nhất đã đá.
            </p>
          </div>
        ) : null}

        {mode === "verify" ? (
          <label className="block space-y-1.5 text-xs">
            <span className="font-medium text-ink-muted">Chọn một trận đã đá để xem hồ sơ trước trận và đối chiếu với kết quả thật</span>
            <select
              value={fixtures.recent_played.some((f) => f.match_id === currentId) ? currentId : ""}
              onChange={(e) => e.target.value && onSelectMatch(e.target.value)}
              className={selectCls("focus:border-info-mark")}
            >
              <option value="" disabled>
                — Chọn trận —
              </option>
              {fixtures.recent_played.map((f) => (
                <option key={f.match_id} value={f.match_id}>
                  {shortDate(f.date)} · {f.home_team} {f.score} {f.away_team}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
    </section>
  );
}

export function Tv6PrematchView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const theme = useDashboardStore((s) => s.theme);
  const toggleTheme = useDashboardStore((s) => s.toggleTheme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const matchId = params.get("match");
  const home = params.get("home");
  const away = params.get("away");
  const modeParam = params.get("mode") as Mode | null;
  const hasSelection = Boolean(matchId || (home && away));

  const fixturesQ = useQuery({ queryKey: ["tv6", "fixtures"], queryFn: tv6Api.getFixtures, staleTime: 60_000 });
  const prematchQ = useQuery({
    queryKey: ["tv6", "prematch", matchId, home, away],
    queryFn: () => tv6Api.getPrematch({ matchId, home, away }),
    enabled: hasSelection,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  const setQuery = (next: Record<string, string | null>) => {
    const q = new URLSearchParams();
    Object.entries(next).forEach(([k, v]) => {
      if (v) q.set(k, v);
    });
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  };

  // Mở trang không kèm tham số: chọn trận sắp đá gần nhất.
  useEffect(() => {
    const first = fixturesQ.data?.upcoming[0];
    if (!hasSelection && first) {
      setQuery({ match: first.match_id, mode: "upcoming" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasSelection, fixturesQ.data]);

  const data = prematchQ.data;
  const mode: Mode = modeParam && MODES.some((m) => m.id === modeParam)
    ? modeParam
    : data?.match.mode === "verify"
      ? "verify"
      : data?.match.mode === "pair"
        ? "pair"
        : "upcoming";

  const onMode = (m: Mode) => {
    const f = fixturesQ.data;
    if (!f) return;
    const nextUp = f.upcoming[0];
    const lastPlayed = f.recent_played[0];
    if (m === "upcoming" && nextUp) setQuery({ match: nextUp.match_id, mode: m });
    else if (m === "verify" && lastPlayed) setQuery({ match: lastPlayed.match_id, mode: m });
    else if (m === "pair") {
      setQuery({ home: data?.match.home_team ?? f.teams[0] ?? null, away: data?.match.away_team ?? f.teams[1] ?? null, mode: m });
    }
  };

  const panels = useMemo(() => {
    if (!data) return [];
    const list: Array<{ key: string; available: boolean; node: ReactNode }> = [
      { key: "form", available: data.form.status.available, node: <FormPanel data={data.form} theme={theme} /> },
      {
        key: "chances",
        available: data.chances.status.available,
        node: <ChancesPanel data={data.chances} theme={theme} home={data.match.home_team} away={data.match.away_team} />,
      },
      { key: "absences", available: data.absences.status.available, node: <AbsencePanel data={data.absences} theme={theme} /> },
      { key: "rest", available: data.rest.status.available, node: <RestPanel data={data.rest} theme={theme} /> },
      {
        key: "h2h",
        available: data.h2h.status.available,
        node: <H2HPanel data={data.h2h} theme={theme} home={data.match.home_team} away={data.match.away_team} />,
      },
      { key: "halftime", available: data.halftime.status.available, node: <HalftimePanel data={data.halftime} theme={theme} /> },
      { key: "discipline", available: data.discipline.status.available, node: <DisciplinePanel data={data.discipline} theme={theme} /> },
    ];
    // Bảng có dữ liệu lên trước, giữ nguyên thứ tự đánh số.
    return [...list.filter((p) => p.available), ...list.filter((p) => !p.available)];
  }, [data, theme]);

  const backHref = data
    ? `/?tab=predict&home=${encodeURIComponent(data.match.home_team)}&away=${encodeURIComponent(data.match.away_team)}`
    : "/?tab=predict";

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-30 border-b border-hairline bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-6">
          <div className="flex items-center gap-3">
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-subtle px-3 py-1.5 text-xs font-semibold text-ink-secondary hover:text-ink"
            >
              <ArrowLeft size={14} /> Quay lại dashboard
            </Link>
            <div className="flex items-center gap-2">
              <ClipboardList size={18} className="text-positive-ink" />
              <h1 className="text-base font-bold text-ink">Phòng phân tích trước trận</h1>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Chuyển giao diện sáng" : "Chuyển giao diện tối"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-hairline bg-subtle text-ink-secondary hover:text-ink cursor-pointer"
          >
            {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-5 md:px-6">
        <p className="max-w-3xl text-sm text-ink-secondary">
          Mỗi bảng trả lời một câu hỏi nhà phân tích đặt ra trước trận. Mọi con số chỉ dùng các trận đã đá trước ngày thi đấu, kèm mức
          trung bình của giải để so sánh. Trang không dùng tỷ lệ cược.
        </p>

        {fixturesQ.error ? (
          <ErrorBanner
            title="Không tải được lịch thi đấu"
            message={fixturesQ.error instanceof Error ? fixturesQ.error.message : "Lỗi gọi API."}
            onRetry={() => void fixturesQ.refetch()}
          />
        ) : null}

        {fixturesQ.data ? (
          <Controls
            fixtures={fixturesQ.data}
            mode={mode}
            current={data}
            onMode={onMode}
            onSelectMatch={(id) => setQuery({ match: id, mode })}
            onSelectPair={(h, a) => h !== a && setQuery({ home: h, away: a, mode: "pair" })}
          />
        ) : null}

        {fixturesQ.data?.data_sources.notes.length ? (
          <Note tone={fixturesQ.data.data_sources.has_clean_matches ? "neutral" : "info"}>
            <span className="inline-flex items-center gap-1 font-semibold">
              <Database size={12} /> Dữ liệu: {fixturesQ.data.data_sources.matches_file}
              {fixturesQ.data.data_sources.last_played_date
                ? ` · trận gần nhất ${shortDate(fixturesQ.data.data_sources.last_played_date)}`
                : ""}
            </span>
            <ul className="mt-1 list-disc pl-4">
              {fixturesQ.data.data_sources.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </Note>
        ) : null}

        {prematchQ.error ? (
          <ErrorBanner
            title="Không tải được hồ sơ trận đấu"
            message={prematchQ.error instanceof Error ? prematchQ.error.message : "Lỗi gọi API."}
            onRetry={() => void prematchQ.refetch()}
          />
        ) : null}

        {!data && (prematchQ.isLoading || fixturesQ.isLoading) ? <LoadingSkeleton variant="cards" /> : null}

        {data ? (
          <div className={cn("space-y-5 transition-opacity", prematchQ.isFetching && "opacity-60")}>
            <MatchHeader d={data} theme={theme} />
            {data.actual ? <ActualPanel data={data} theme={theme} /> : null}
            {panels.map((p) => (
              <div key={p.key}>{p.node}</div>
            ))}
          </div>
        ) : null}
      </main>
    </div>
  );
}
