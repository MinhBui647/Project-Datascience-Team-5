"use client";

import type { ReactNode } from "react";
import { Info, Lock } from "lucide-react";
import { getLabPalette } from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import type { Tv6PanelStatus, Tv6Result } from "@/types/tv6";

export type Tv6Theme = "dark" | "light";

// Màu nhận diện 2 đội (đã kiểm tra tách biệt cho người mù màu ở cả nền tối và nền sáng).
// Đội khách dùng nhất quán hệ Violet với S01.
export function teamColors(theme: Tv6Theme) {
  return theme === "dark"
    ? { home: "#0EA5E9", away: "#8B5CF6", homeText: "#38BDF8", awayText: "#A78BFA" }
    : { home: "#0284C7", away: "#7C3AED", homeText: "#0369A1", awayText: "#6D28D9" };
}

export function resultColors(theme: Tv6Theme): Record<Tv6Result, string> {
  const p = getLabPalette(theme);
  return { W: p.emerald, D: p.neutral, L: p.rose };
}

export const RESULT_VI: Record<Tv6Result, string> = { W: "Thắng", D: "Hòa", L: "Thua" };

function fmtVi(v: number, digits: number): string {
  return v.toLocaleString("vi-VN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function pct(v: number | null | undefined, digits = 0): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return `${fmtVi(v * 100, digits)}%`;
}

export function num(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return fmtVi(v, digits);
}

export function signed(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return `${v > 0 ? "+" : v < 0 ? "−" : "±"}${fmtVi(Math.abs(v), digits)}`;
}

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return d && m && y ? `${d}/${m}/${y.slice(2)}` : iso;
}

export function TeamDot({ color, className }: { color: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block h-2.5 w-2.5 shrink-0 rounded-full", className)}
      style={{ backgroundColor: color }}
    />
  );
}

export function ResultPill({ result }: { result: Tv6Result }) {
  const tone = result === "W" ? "positive" : result === "L" ? "negative" : "neutral";
  return (
    <Badge tone={tone} size="sm" className="w-6 justify-center font-mono">
      {result === "W" ? "T" : result === "L" ? "B" : "H"}
    </Badge>
  );
}

export interface Tv6CardProps {
  index: string;
  title: string;
  question: string;
  status: Tv6PanelStatus;
  icon?: ReactNode;
  children?: ReactNode;
  className?: string;
  aside?: ReactNode;
}

/** Khung chung cho mỗi bảng: số thứ tự, câu hỏi của nhà phân tích, nguồn dữ liệu, trạng thái. */
export function Tv6Card({ index, title, question, status, icon, children, className, aside }: Tv6CardProps) {
  return (
    <section className={cn("dash-card", className)} aria-label={`Bảng ${index}: ${title}`}>
      <div className="dash-card-header">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-hairline bg-subtle px-1.5 font-mono text-xs font-bold text-ink-secondary">
              {index}
            </span>
            {icon}
            <h2 className="dash-card-title">{title}</h2>
            {!status.available ? (
              <Badge tone="neutral" size="sm">
                <Lock size={10} /> Chưa đủ dữ liệu
              </Badge>
            ) : null}
          </div>
          <p className="dash-card-subtitle">{question}</p>
        </div>
        {aside ? <div className="shrink-0">{aside}</div> : null}
      </div>
      <div className="dash-card-body space-y-4">
        {status.available ? (
          <>
            {status.reason ? <Note>{status.reason}</Note> : null}
            {children}
          </>
        ) : (
          <div className="rounded-lg border border-dashed border-hairline-strong bg-subtle/60 px-4 py-5 text-sm text-ink-secondary">
            {status.reason ?? "Chưa có dữ liệu cho bảng này."}
          </div>
        )}
        {status.source ? (
          <div className="text-xs text-ink-muted">
            Nguồn: <span className="font-mono">{status.source}</span> · chỉ dùng các trận đá trước ngày thi đấu
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function Note({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "info" }) {
  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-lg border px-3 py-2 text-xs",
        tone === "info"
          ? "border-info-border bg-info-bg text-info-ink"
          : "border-hairline bg-subtle text-ink-secondary",
      )}
    >
      <Info size={13} className="mt-0.5 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-lg border border-hairline bg-subtle px-3 py-2", className)}>
      <div className="text-xs font-medium text-ink-muted">{label}</div>
      <div className="mt-0.5 font-mono text-lg font-bold text-ink tabular-nums">{value}</div>
      {hint ? <div className="text-xs text-ink-muted">{hint}</div> : null}
    </div>
  );
}

export function TeamHeading({ team, color, children }: { team: string; color: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <TeamDot color={color} />
      <h3 className="text-sm font-semibold text-ink">{team}</h3>
      {children}
    </div>
  );
}
