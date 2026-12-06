"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ChevronDown,
  Compass,
  Info,
  Repeat,
  ShieldAlert,
  UserCheck,
  Users,
  UserX,
} from "lucide-react";
import { forecastApi } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useDashboardStore } from "@/stores/useDashboardStore";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import type {
  ClubMatchPrep,
  FormationOvrItem,
  LineupPlayerItem,
  TacticsRecommendationItem,
} from "@/types/system";

export interface LineupTacticsPanelProps {
  homeTeam: string;
  awayTeam: string;
  matchId?: string | null;
  embedded?: boolean;
  hideAbsences?: boolean;
}

const POSITION_GROUPS = [
  { key: "GK", label: "Thủ môn (GK)" },
  { key: "DEF", label: "Hậu vệ (DEF)" },
  { key: "MID", label: "Tiền vệ (MID)" },
  { key: "FWD", label: "Tiền đạo (FWD)" },
] as const;

function resolvePlayerStatusBadge(status: string): {
  label: string;
  tone: BadgeTone;
} {
  const norm = status.trim().toLowerCase();
  if (norm.includes("chắc chắn")) {
    return { label: "chắc chắn đá chính", tone: "positive" };
  }
  if (norm.includes("bỏ ngỏ")) {
    return { label: "bỏ ngỏ", tone: "warning" };
  }
  if (!norm) {
    return { label: "dự kiến", tone: "neutral" };
  }
  return { label: status, tone: "neutral" };
}

function normTeam(name: string | null | undefined): string {
  return (name ?? "").trim().toLowerCase();
}

function formatChangeReason(reason: string): string {
  const norm = reason.trim().toLowerCase();
  if (norm === "keep") return "Giữ sơ đồ ổn định";
  if (norm === "absences") return "Điều chỉnh do thiếu nhân sự";
  if (norm === "stance") return "Điều chỉnh theo đối thủ";
  return reason;
}

function formatOvr(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return val.toFixed(1);
}

function PlayerStartRow({
  player,
  isExpert,
}: {
  player: LineupPlayerItem;
  isExpert: boolean;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(player.p_start * 100)));
  const statusMeta = resolvePlayerStatusBadge(player.status);

  return (
    <div className="rounded-lg border border-hairline bg-subtle/50 px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2">
          <span className="truncate text-xs font-semibold text-ink">
            {player.name}
          </span>
          <Badge tone={statusMeta.tone} size="sm">
            {statusMeta.label}
          </Badge>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isExpert &&
          player.start_rate5 !== null &&
          Number.isFinite(player.start_rate5) ? (
            <span className="text-xs font-mono text-ink-muted tabular-nums">
              5G: {Math.round(player.start_rate5 * 100)}%
            </span>
          ) : null}
          <span className="font-mono text-xs font-bold tabular-nums text-ink">
            {pct}%
          </span>
        </div>
      </div>

      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-300",
            statusMeta.tone === "positive"
              ? "bg-positive-mark"
              : statusMeta.tone === "warning"
                ? "bg-warning-mark"
                : "bg-info-mark",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function FormationMiniBars({
  items,
  recommendedFormation,
}: {
  items: FormationOvrItem[];
  recommendedFormation: string;
}) {
  if (items.length === 0) return null;
  const displayed = items.slice(0, 7);
  const ovrs = displayed.map((i) => i.ovr);
  const minOvr = Math.min(...ovrs);
  const maxOvr = Math.max(...ovrs);
  const floor = Math.max(0, minOvr - 4);
  const span = Math.max(1, maxOvr - floor);

  return (
    <div className="space-y-1.5">
      <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
        OVR theo {displayed.length} sơ đồ khả dụng
      </div>
      <div className="space-y-1.5">
        {displayed.map((item) => {
          const isRecommended =
            item.formation.trim() === recommendedFormation.trim();
          const widthPct = Math.max(
            18,
            Math.min(100, Math.round(((item.ovr - floor) / span) * 100)),
          );
          return (
            <div
              key={item.formation}
              className="grid grid-cols-[58px_1fr_42px] items-center gap-2 text-xs"
            >
              <span
                className={cn(
                  "font-mono tabular-nums",
                  isRecommended
                    ? "font-bold text-positive-ink"
                    : "text-ink-secondary",
                )}
              >
                {item.formation}
              </span>
              <div className="h-2 overflow-hidden rounded-full bg-surface border border-hairline/70">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-300",
                    isRecommended ? "bg-positive-mark" : "bg-neutral-mark/70",
                  )}
                  style={{ width: `${widthPct}%` }}
                />
              </div>
              <span
                className={cn(
                  "text-right font-mono tabular-nums",
                  isRecommended
                    ? "font-bold text-positive-ink"
                    : "text-ink-secondary",
                )}
              >
                {item.ovr.toFixed(1)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TacticsBlock({
  tactics,
  isExpert,
}: {
  tactics: TacticsRecommendationItem;
  isExpert: boolean;
}) {
  const pairCount = Math.max(
    tactics.replaced.length,
    tactics.replacements.length,
  );
  const pairedSwaps = Array.from({ length: pairCount }, (_, idx) => ({
    outPlayer: tactics.replaced[idx] ?? "—",
    inPlayer: tactics.replacements[idx] ?? "—",
  }));

  return (
    <div className="rounded-xl border border-info-border/60 bg-subtle/40 p-4 space-y-4">
      {/* Header + Nhãn bắt buộc */}
      <div className="space-y-2 border-b border-hairline pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
            <Compass size={14} className="text-info-ink" />
            <span>4c. Khuyến nghị chiến thuật</span>
          </div>
          <Badge tone="info" size="sm">
            <Info size={11} />
            Khuyến nghị chuyên môn (không phải dự đoán)
          </Badge>
        </div>

        <div className="rounded-lg border border-info-border/40 bg-info-bg/40 px-3 py-2 text-xs text-info-ink">
          <span className="font-semibold">
            Khuyến nghị chuyên môn (không phải dự đoán):
          </span>{" "}
          gợi ý cách tiếp cận và sơ đồ tối ưu dựa trên tương quan Elo và lực lượng hiện có.
        </div>
      </div>

      {/* Stance + Basis */}
      <div className="rounded-lg border border-hairline bg-surface/70 p-3 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-ink-muted">Cách tiếp cận đề xuất</span>
          <div className="flex items-center gap-1.5">
            {tactics.opponent_class ? (
              <Badge tone="neutral" size="sm">
                Đối thủ: {tactics.opponent_class}
              </Badge>
            ) : null}
            {isExpert &&
            tactics.elo_gap !== null &&
            Number.isFinite(tactics.elo_gap) ? (
              <Badge tone="neutral" size="sm">
                Elo {tactics.elo_gap > 0 ? `+${Math.round(tactics.elo_gap)}` : Math.round(tactics.elo_gap)}
              </Badge>
            ) : null}
          </div>
        </div>
        <div className="text-base font-bold text-ink">
          {tactics.recommended_stance || "—"}
        </div>
        {tactics.stance_basis ? (
          <p className="text-xs text-ink-secondary leading-relaxed">
            <span className="font-semibold text-ink">Cơ sở: </span>
            {tactics.stance_basis}
          </p>
        ) : null}
      </div>

      {/* So sánh sơ đồ quen dùng vs khuyến nghị */}
      <div
        className={cn(
          "rounded-lg border p-3 space-y-2",
          tactics.formation_changed
            ? "border-warning-border bg-warning-bg/50"
            : "border-hairline bg-surface/60",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-ink-secondary">
            So sánh sơ đồ chiến thuật
          </span>
          {tactics.formation_changed ? (
            <Badge tone="warning" size="sm">
              <Repeat size={11} />
              Đề xuất đổi sơ đồ
            </Badge>
          ) : (
            <Badge tone="positive" size="sm">
              Giữ sơ đồ quen dùng
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-md border border-hairline bg-surface px-3 py-1.5">
            <div className="text-xs uppercase text-ink-muted">Quen dùng</div>
            <div className="font-mono text-sm font-semibold text-ink-secondary">
              {tactics.usual_formation || "—"}
            </div>
          </div>

          <ArrowRight
            size={16}
            className={cn(
              tactics.formation_changed ? "text-warning-ink" : "text-ink-muted",
            )}
          />

          <div
            className={cn(
              "rounded-md border px-3 py-1.5",
              tactics.formation_changed
                ? "border-warning-border bg-surface"
                : "border-positive-border bg-positive-bg/40",
            )}
          >
            <div className="text-xs uppercase text-ink-muted">
              Khuyến nghị
            </div>
            <div className="font-mono text-sm font-bold text-ink">
              {tactics.recommended_formation || "—"}
            </div>
          </div>

          {tactics.formation_changed && tactics.change_reason ? (
            <span className="text-xs text-ink-muted">
              Lý do:{" "}
              <strong className="text-ink-secondary">
                {formatChangeReason(tactics.change_reason)}
              </strong>
            </span>
          ) : null}
        </div>
      </div>

      {/* 3 mức OVR */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg border border-hairline bg-surface/60 p-2.5 text-center">
          <div className="text-xs text-ink-muted">OVR đủ lực lượng</div>
          <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-ink">
            {formatOvr(tactics.team_ovr_full_squad)}
          </div>
        </div>
        <div className="rounded-lg border border-hairline bg-surface/60 p-2.5 text-center">
          <div className="text-xs text-ink-muted">OVR sơ đồ quen</div>
          <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-ink-secondary">
            {formatOvr(tactics.team_ovr_usual_now)}
          </div>
        </div>
        <div className="rounded-lg border border-positive-border/60 bg-positive-bg/40 p-2.5 text-center">
          <div className="text-xs text-positive-ink">OVR khuyến nghị</div>
          <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-positive-ink">
            {formatOvr(tactics.team_ovr_recommended)}
          </div>
        </div>
      </div>

      {/* Mini bar ovr_by_formation */}
      <FormationMiniBars
        items={tactics.ovr_by_formation}
        recommendedFormation={tactics.recommended_formation}
      />

      {/* Ghép cặp replaced -> replacements */}
      {pairedSwaps.length > 0 ? (
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Phương án thay thế nhân sự thiếu hụt
          </div>
          <div className="space-y-1.5">
            {pairedSwaps.map((pair, idx) => (
              <div
                key={`${pair.outPlayer}-${idx}`}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-hairline bg-surface/60 px-3 py-2 text-xs"
              >
                <span className="text-negative-ink font-medium">
                  {pair.outPlayer}
                </span>
                <ArrowRight size={14} className="text-ink-muted shrink-0" />
                <span className="text-positive-ink font-semibold">
                  {pair.inPlayer}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Toàn văn explanations */}
      {tactics.explanations.length > 0 ? (
        <div className="space-y-1.5 border-t border-hairline pt-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Giải thích chi tiết
          </div>
          <ul className="space-y-1.5 text-xs text-ink-secondary leading-relaxed">
            {tactics.explanations.map((line, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-info-mark" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function ClubPrepColumn({
  prep,
  roleLabel,
  fallbackTeamName,
  isExpert,
  hideAbsences = false,
}: {
  prep: ClubMatchPrep | null;
  roleLabel: "Đội nhà" | "Đội khách";
  fallbackTeamName: string;
  isExpert: boolean;
  hideAbsences?: boolean;
}) {
  const [benchOpen, setBenchOpen] = useState(false);

  if (!prep) {
    return (
      <div className="rounded-xl border border-hairline bg-surface p-5">
        <div className="flex items-center gap-2.5 mb-3">
          <ClubCrest teamName={fallbackTeamName} size="md" />
          <div>
            <Badge tone={roleLabel === "Đội nhà" ? "positive" : "info"} size="sm">
              {roleLabel}
            </Badge>
            <h3 className="text-base font-bold text-ink mt-1">
              {fallbackTeamName}
            </h3>
          </div>
        </div>
        <EmptyState
          title={`Chưa có dữ liệu đội hình cho ${fallbackTeamName}`}
          description="Đội bóng này hiện chưa nằm trong danh sách trận chuẩn bị sắp tới."
        />
      </div>
    );
  }

  const xi = prep.starting_xi.slice(0, 11);
  const groupedXi = POSITION_GROUPS.map((group) => ({
    ...group,
    players: xi.filter((p) => p.position.trim().toUpperCase() === group.key),
  })).filter((g) => g.players.length > 0);

  const otherXi = xi.filter(
    (p) =>
      !POSITION_GROUPS.some(
        (g) => g.key === p.position.trim().toUpperCase(),
      ),
  );

  const tacticsAbsentFallback =
    prep.absent_players.length === 0 ? (prep.tactics?.absent ?? []) : [];

  return (
    <div className="rounded-xl border border-hairline bg-surface p-4 sm:p-5 space-y-5">
      {/* Header CLB */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3.5">
        <div className="flex items-center gap-3">
          <ClubCrest teamName={prep.team} size="md" />
          <div>
            <div className="flex items-center gap-2">
              <Badge
                tone={roleLabel === "Đội nhà" ? "positive" : "info"}
                size="sm"
              >
                {roleLabel}
              </Badge>
              {prep.date ? (
                <span className="text-xs text-ink-muted tabular-nums">
                  {prep.date}
                </span>
              ) : null}
            </div>
            <h3 className="mt-1 text-base font-bold text-ink">{prep.team}</h3>
          </div>
        </div>
        {prep.opponent ? (
          <span className="text-xs text-ink-muted">
            Đối thủ: <strong className="text-ink-secondary">{prep.opponent}</strong>
          </span>
        ) : null}
      </div>

      {/* 4b. Đội hình dự kiến */}
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
            <Users size={14} className="text-positive-ink" />
            <span>4b. Đội hình dự kiến ({xi.length} cầu thủ)</span>
          </div>
          <Badge tone="neutral" size="sm">
            <UserCheck size={11} />
            {isExpert ? "Xác suất đá chính (p_start)" : "Xác suất đá chính"}
          </Badge>
        </div>

        {xi.length === 0 ? (
          <p className="text-xs text-ink-muted">
            Chưa có danh sách 11 cầu thủ đá chính dự kiến.
          </p>
        ) : (
          <div className="space-y-3">
            {groupedXi.map((group) => (
              <div key={group.key} className="space-y-1.5">
                <div className="text-xs font-semibold text-ink-muted">
                  {group.label} · {group.players.length}
                </div>
                <div className="space-y-1.5">
                  {group.players.map((player) => (
                    <PlayerStartRow
                      key={`${player.element}-${player.name}`}
                      player={player}
                      isExpert={isExpert}
                    />
                  ))}
                </div>
              </div>
            ))}

            {otherXi.length > 0 ? (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-ink-muted">
                  Vị trí khác · {otherXi.length}
                </div>
                <div className="space-y-1.5">
                  {otherXi.map((player) => (
                    <PlayerStartRow
                      key={`${player.element}-${player.name}`}
                      player={player}
                      isExpert={isExpert}
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* Khung TÁCH RIÊNG: Vắng mặt (Chấn thương / Treo giò) */}
        {!hideAbsences ? (
        <div className="rounded-xl border border-negative-border bg-negative-bg/40 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-negative-ink">
              <UserX size={14} />
              <span>Vắng mặt (Chấn thương / Treo giò)</span>
            </div>
            <Badge tone="negative" size="sm">
              {prep.absent_players.length > 0
                ? prep.absent_players.length
                : tacticsAbsentFallback.length}{" "}
              người
            </Badge>
          </div>

          {prep.absent_players.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {prep.absent_players.map((player) => (
                <span
                  key={`absent-${player.element}-${player.name}`}
                  className="inline-flex items-center gap-1.5 rounded-md border border-negative-border/70 bg-surface/80 px-2.5 py-1 text-xs text-ink"
                >
                  <ShieldAlert size={12} className="text-negative-ink shrink-0" />
                  <span className="font-medium">{player.name}</span>
                  {player.position ? (
                    <span className="font-mono text-xs text-ink-muted">
                      {player.position}
                    </span>
                  ) : null}
                  <span className="text-xs text-negative-ink">
                    ({player.availability !== "ok" ? player.availability : player.status || "vắng mặt"})
                  </span>
                </span>
              ))}
            </div>
          ) : tacticsAbsentFallback.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {tacticsAbsentFallback.map((entry, idx) => (
                <span
                  key={`tactics-absent-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-md border border-negative-border/70 bg-surface/80 px-2.5 py-1 text-xs text-ink"
                >
                  <ShieldAlert size={12} className="text-negative-ink shrink-0" />
                  <span>{entry}</span>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-ink-muted">
              Không ghi nhận cầu thủ vắng mặt do chấn thương hoặc treo giò.
            </p>
          )}
        </div>
        ) : null}

        {/* Danh sách dự bị */}
        {prep.bench.length > 0 ? (
          <div className="rounded-lg border border-hairline bg-subtle/30 px-3.5 py-2.5">
            <button
              type="button"
              aria-expanded={benchOpen}
              onClick={() => setBenchOpen((v) => !v)}
              className="flex min-h-[44px] md:min-h-[28px] w-full cursor-pointer items-center justify-between text-xs font-semibold text-ink-secondary hover:text-ink"
            >
              <span>Xem danh sách dự bị ({prep.bench.length} cầu thủ)</span>
              <ChevronDown
                size={15}
                className={cn(
                  "text-ink-muted transition-transform",
                  benchOpen && "rotate-180",
                )}
              />
            </button>
            {benchOpen ? (
              <div className="mt-3 space-y-1.5 border-t border-hairline pt-2.5">
                {prep.bench.map((player) => (
                  <div
                    key={`bench-${player.element}-${player.name}`}
                    className="flex items-center justify-between gap-2 text-xs py-1"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-xs text-ink-muted w-9 shrink-0">
                        {player.position || "—"}
                      </span>
                      <span className="truncate text-ink">{player.name}</span>
                      {player.availability && player.availability !== "ok" ? (
                        <Badge tone="warning" size="sm">
                          {player.availability}
                        </Badge>
                      ) : null}
                    </div>
                    <span className="font-mono text-xs tabular-nums text-ink-muted shrink-0">
                      {Math.round(player.p_start * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* 4c. Khuyến nghị chiến thuật */}
      {prep.tactics ? (
        <TacticsBlock tactics={prep.tactics} isExpert={isExpert} />
      ) : (
        <div className="rounded-xl border border-hairline bg-subtle/30 p-4 text-xs text-ink-muted">
          <div className="font-semibold text-ink-secondary mb-1">
            4c. Khuyến nghị chuyên môn (không phải dự đoán)
          </div>
          Chưa có dữ liệu khuyến nghị chiến thuật cho đội bóng này.
        </div>
      )}
    </div>
  );
}

export function LineupTacticsPanel({
  homeTeam,
  awayTeam,
  matchId,
  embedded = false,
  hideAbsences = false,
}: LineupTacticsPanelProps) {
  const audienceMode = useDashboardStore((s) => s.audienceMode);
  const isExpert = audienceMode === "expert";

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["system", "match-prep", homeTeam, awayTeam, matchId ?? null],
    queryFn: () =>
      forecastApi.getSystemMatchPrep({
        home: homeTeam,
        away: awayTeam,
        match_id: matchId ?? undefined,
      }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    enabled: Boolean(homeTeam && awayTeam) && homeTeam !== awayTeam,
  });

  if (isLoading && !data) {
    return <LoadingSkeleton variant="predictor" />;
  }

  if (isError) {
    return (
      <ErrorBanner
        title="Không thể tải đội hình & chiến thuật (4b/4c)"
        message={error instanceof Error ? error.message : "Lỗi kết nối máy chủ."}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!data?.available || (!data.home && !data.away)) {
    return (
      <EmptyState
        title="Chưa có dữ liệu đội hình & khuyến nghị chiến thuật"
        description={`Hiện chưa có dữ liệu chuẩn bị trận đấu (4b/4c) cho cặp ${homeTeam} vs ${awayTeam}.`}
      />
    );
  }

  const isMatchedFixture =
    (normTeam(data.home?.opponent) === normTeam(awayTeam) &&
      normTeam(data.away?.opponent) === normTeam(homeTeam)) ||
    Boolean(matchId);

  const fixtureParts = [
    data.home?.opponent ? `${data.home.team} vs ${data.home.opponent}` : null,
    data.away?.opponent ? `${data.away.team} vs ${data.away.opponent}` : null,
  ].filter((part): part is string => Boolean(part));

  const fixtureContextText =
    fixtureParts.length > 0 ? ` (${fixtureParts.join(" · ")})` : "";

  const columnsContent = (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
      <ClubPrepColumn
        prep={data.home}
        roleLabel="Đội nhà"
        fallbackTeamName={homeTeam}
        isExpert={isExpert}
        hideAbsences={hideAbsences}
      />
      <ClubPrepColumn
        prep={data.away}
        roleLabel="Đội khách"
        fallbackTeamName={awayTeam}
        isExpert={isExpert}
        hideAbsences={hideAbsences}
      />
    </div>
  );

  if (embedded) {
    return (
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Users size={15} className="text-positive-ink shrink-0" />
            <h3 className="text-sm font-semibold text-ink">
              {isExpert
                ? "Đội hình dự kiến (4b) & Khuyến nghị chiến thuật (4c)"
                : "Đội hình dự kiến & Khuyến nghị chiến thuật"}
            </h3>
            <Badge tone={isMatchedFixture ? "positive" : "neutral"} size="sm">
              {isMatchedFixture
                ? "Khớp lịch sắp đá"
                : "Tham khảo theo lịch riêng"}
            </Badge>
          </div>
        </div>

        {!isMatchedFixture ? (
          <div
            role="status"
            className="rounded-xl border border-warning-border bg-warning-bg/60 px-4 py-3 text-xs text-warning-ink flex items-start gap-2.5"
          >
            <Info size={15} className="mt-0.5 shrink-0" />
            <p className="leading-relaxed max-w-[68ch]">
              Đội hình &amp; khuyến nghị theo lịch sắp đá thật của từng đội
              {fixtureContextText} — mang tính tham khảo lực lượng hiện có.
            </p>
          </div>
        ) : null}

        {columnsContent}
      </section>
    );
  }

  return (
    <section className="space-y-3">
      {!isMatchedFixture ? (
        <div
          role="status"
          className="rounded-xl border border-warning-border bg-warning-bg/60 px-4 py-3 text-xs text-warning-ink flex items-start gap-2.5"
        >
          <Info size={15} className="mt-0.5 shrink-0" />
          <p className="leading-relaxed max-w-[68ch]">
            Đội hình &amp; khuyến nghị theo lịch sắp đá thật của từng đội
            {fixtureContextText} — mang tính tham khảo lực lượng hiện có.
          </p>
        </div>
      ) : null}

      <details
        key={`prep-${homeTeam}-${awayTeam}-${isMatchedFixture ? "1" : "0"}`}
        open={isMatchedFixture}
        className="group rounded-xl border border-hairline bg-surface"
      >
        <summary className="flex min-h-[44px] md:min-h-[32px] flex-wrap items-center justify-between gap-2 px-4 py-3.5 cursor-pointer list-none hover:bg-subtle/50 transition-colors rounded-xl">
          <div className="flex flex-wrap items-center gap-2">
            <Users size={15} className="text-positive-ink shrink-0" />
            <span className="text-sm font-semibold text-ink">
              {isExpert
                ? "Đội hình dự kiến (4b) & Khuyến nghị chiến thuật (4c)"
                : "Đội hình dự kiến & Khuyến nghị chiến thuật"}
            </span>
            <Badge tone={isMatchedFixture ? "positive" : "neutral"} size="sm">
              {isMatchedFixture
                ? "Khớp lịch sắp đá"
                : "Tham khảo theo lịch riêng"}
            </Badge>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted">
            <span className="group-open:hidden">Mở chi tiết</span>
            <span className="hidden group-open:inline">Thu gọn</span>
            <ChevronDown
              size={15}
              className="transition-transform group-open:rotate-180"
            />
          </span>
        </summary>

        <div className="border-t border-hairline p-4 sm:p-5">
          {columnsContent}
        </div>
      </details>
    </section>
  );
}
