"use client";

import { useState } from "react";
import { getClubVisual } from "@/lib/clubs";
import { cn } from "@/lib/cn";

export interface ClubCrestProps {
  teamName: string;
  shortCode?: string;
  logoSlug?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

const SIZE_MAP = {
  xs: "h-6 w-6 text-xs p-0.5 tracking-tighter",
  sm: "h-7 w-7 text-xs p-0.5 tracking-tight",
  md: "h-9 w-9 text-xs p-1",
  lg: "h-12 w-12 text-xs p-1.5",
};

export function ClubCrest({
  teamName,
  shortCode,
  logoSlug,
  size = "sm",
  className,
}: ClubCrestProps) {
  const [failedSlug, setFailedSlug] = useState<string | null>(null);
  const visual = getClubVisual(teamName);
  const resolvedSlug = logoSlug !== undefined ? logoSlug : visual.logoSlug;
  const code = shortCode || visual.clubId;

  if (!resolvedSlug || failedSlug === resolvedSlug) {
    return (
      <span
        style={{
          backgroundColor: visual.crestBg,
          color: visual.crestText,
          borderColor: visual.crestRing,
        }}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full border font-mono font-bold leading-none",
          SIZE_MAP[size],
          className,
        )}
      >
        {code.slice(0, 3)}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-hairline bg-white",
        SIZE_MAP[size],
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/club-logos/${resolvedSlug}.png`}
        alt={teamName}
        onError={() => setFailedSlug(resolvedSlug)}
        className="h-full w-full object-contain"
      />
    </span>
  );
}
