"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { getLabPalette } from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { TermHelp } from "@/components/ui/TermHelp";
import { getClubVisual } from "@/lib/clubs";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { NetworkCommunity, NetworkEdge, NetworkNode } from "@/types/forecast";

type GraphLayout = "force" | "circular" | "focus";

interface NodeAnimState {
  x: number;
  y: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  alpha: number;
  sAlpha: number;
  tAlpha: number;
  r: number;
  sr: number;
  tr: number;
  ang: number;
}

interface TargetPos {
  x: number;
  y: number;
  ang: number;
  r: number;
}

interface NeighborLink {
  id: string;
  meetings: number;
  /** Record seen from the club that owns this adjacency list. */
  wins: number;
  losses: number;
  draws: number;
  pointsShare: number | null;
}

interface RectBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Head-to-head balance thresholds on the share of points won (0–1). */
const DOMINANT_SHARE = 0.6;
const WEAK_SHARE = 0.4;

type Balance = "dominant" | "even" | "weak";

function balanceOf(share: number | null): Balance {
  if (share === null) return "even";
  if (share >= DOMINANT_SHARE) return "dominant";
  if (share <= WEAK_SHARE) return "weak";
  return "even";
}

/** Points share of `clubId` in edge `e` (edges store it from the source's point of view). */
function shareFor(e: NetworkEdge, clubId: string): number | null {
  if (e.points_share_source === null || e.points_share_source === undefined) return null;
  return e.source === clubId ? e.points_share_source : 1 - e.points_share_source;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function nodeRadius(pr: number): number {
  return clamp(9.5 + pr * 4.2, 10, 20);
}

function boxesOverlap(a: RectBox, b: RectBox): boolean {
  return !(a.x2 < b.x1 || a.x1 > b.x2 || a.y2 < b.y1 || a.y1 > b.y2);
}

function boxHitsAnyNode(
  box: RectBox,
  selfId: string,
  activeNodes: NetworkNode[],
  posMap: Map<string, NodeAnimState>,
): boolean {
  for (const n of activeNodes) {
    if (n.club_id === selfId) continue;
    const p = posMap.get(n.club_id);
    if (!p || p.alpha < 0.3) continue;
    const nr = p.r + 3;
    const nBox: RectBox = { x1: p.x - nr, y1: p.y - nr, x2: p.x + nr, y2: p.y + nr };
    if (boxesOverlap(box, nBox)) return true;
  }
  return false;
}

function computeNetworkTargets({
  layout,
  width,
  height,
  activeNodes,
  activeEdges,
  adj,
  focusCenterId,
  nodeById,
}: {
  layout: GraphLayout;
  width: number;
  height: number;
  activeNodes: NetworkNode[];
  activeEdges: NetworkEdge[];
  adj: Map<string, NeighborLink[]>;
  focusCenterId: string;
  nodeById: Map<string, NetworkNode>;
}): Map<string, TargetPos> {
  const targets = new Map<string, TargetPos>();
  if (activeNodes.length === 0 || width <= 0 || height <= 0) return targets;

  const cx = width / 2;
  const cy = height / 2;
  const padX = Math.min(82, Math.max(54, width * 0.11));
  const padY = 48;

  if (layout === "circular") {
    const sorted = [...activeNodes].sort(
      (a, b) => a.community - b.community || b.pagerank_alltime - a.pagerank_alltime,
    );
    const radius = Math.max(84, Math.min(width - padX * 2, height - padY * 2) * 0.45);
    sorted.forEach((n, idx) => {
      const ang = -Math.PI / 2 + (idx / Math.max(1, sorted.length)) * Math.PI * 2;
      targets.set(n.club_id, {
        x: cx + Math.cos(ang) * radius,
        y: cy + Math.sin(ang) * radius,
        ang,
        r: clamp(8.5 + n.pagerank_alltime * 3.2, 9.5, 16.5),
      });
    });
    return targets;
  }

  if (layout === "focus") {
    const centerNode = nodeById.get(focusCenterId) ?? activeNodes[0];
    if (!centerNode) return targets;
    targets.set(centerNode.club_id, { x: cx, y: cy, ang: 0, r: 22 });

    const rivals = [...(adj.get(centerNode.club_id) ?? [])]
      .sort((a, b) => b.meetings - a.meetings)
      .map((item) => ({ node: nodeById.get(item.id), meetings: item.meetings }))
      .filter((item): item is { node: NetworkNode; meetings: number } => Boolean(item.node));

    const innerCount = Math.min(rivals.length, 10);
    const maxRy = Math.max(66, height / 2 - padY - 6);
    const innerRy = maxRy * 0.54;
    const outerRy = maxRy * 0.94;
    const aspectX = width > 560 ? 1.25 : 1.04;

    rivals.forEach((item, idx) => {
      const isInner = idx < innerCount;
      const ringIdx = isInner ? idx : idx - innerCount;
      const ringTotal = isInner ? innerCount : Math.max(1, rivals.length - innerCount);
      const ang =
        -Math.PI / 2 +
        (ringIdx / ringTotal) * Math.PI * 2 +
        (isInner ? 0 : Math.PI / ringTotal);
      const ry = isInner ? innerRy : outerRy;
      const rx = Math.min(width / 2 - padX, ry * aspectX);
      targets.set(item.node.club_id, {
        x: clamp(cx + Math.cos(ang) * rx, padX, width - padX),
        y: clamp(cy + Math.sin(ang) * ry, padY, height - padY),
        ang,
        r: clamp(8.5 + item.node.pagerank_alltime * 3.1, 9.5, 16),
      });
    });
    return targets;
  }

  // Deterministic, collision-free Force layout
  const pos = new Map<string, { x: number; y: number; r: number }>();
  const sorted = [...activeNodes].sort((a, b) => b.pagerank_alltime - a.pagerank_alltime);
  sorted.forEach((n, idx) => {
    const ang = idx * 2.39996;
    const dist = 24 + Math.sqrt(idx + 1) * 28;
    pos.set(n.club_id, {
      x: clamp(cx + Math.cos(ang) * dist, padX, width - padX),
      y: clamp(cy + Math.sin(ang) * dist, padY, height - padY),
      r: nodeRadius(n.pagerank_alltime),
    });
  });

  const disp = new Map<string, { dx: number; dy: number }>();
  for (let iter = 0; iter < 150; iter++) {
    for (const n of sorted) disp.set(n.club_id, { dx: 0, dy: 0 });

    for (let i = 0; i < sorted.length; i++) {
      const ni = sorted[i];
      if (!ni) continue;
      const pi = pos.get(ni.club_id);
      if (!pi) continue;
      for (let j = i + 1; j < sorted.length; j++) {
        const nj = sorted[j];
        if (!nj) continue;
        const pj = pos.get(nj.club_id);
        if (!pj) continue;
        const dx = pi.x - pj.x;
        const dy = pi.y - pj.y;
        const d = Math.hypot(dx, dy) || 0.1;
        const minSep = pi.r + pj.r + 30;
        let force = 1800 / (d * d);
        if (d < minSep) force += (minSep - d) * 0.6;
        const ux = dx / d;
        const uy = dy / d;
        const di = disp.get(ni.club_id);
        const dj = disp.get(nj.club_id);
        if (di && dj) {
          di.dx += ux * force;
          di.dy += uy * force;
          dj.dx -= ux * force;
          dj.dy -= uy * force;
        }
      }
    }

    for (const e of activeEdges) {
      const pa = pos.get(e.source);
      const pb = pos.get(e.target);
      if (!pa || !pb) continue;
      const dx = pb.x - pa.x;
      const dy = pb.y - pa.y;
      const d = Math.hypot(dx, dy) || 0.1;
      const ideal = Math.max(72, 148 - e.meetings * 1.1);
      const pull = (d - ideal) * 0.012;
      const ux = dx / d;
      const uy = dy / d;
      const da = disp.get(e.source);
      const db = disp.get(e.target);
      if (da && db) {
        da.dx += ux * pull;
        da.dy += uy * pull;
        db.dx -= ux * pull;
        db.dy -= uy * pull;
      }
    }

    const cool = Math.max(0.18, 1 - iter / 160);
    for (const n of sorted) {
      const p = pos.get(n.club_id);
      const d = disp.get(n.club_id);
      if (!p || !d) continue;
      d.dx += (cx - p.x) * 0.038;
      d.dy += (cy - p.y) * 0.048;
      p.x = clamp(p.x + clamp(d.dx, -14, 14) * cool, padX, width - padX);
      p.y = clamp(p.y + clamp(d.dy, -14, 14) * cool, padY, height - padY);
    }
  }

  for (let pass = 0; pass < 28; pass++) {
    for (let i = 0; i < sorted.length; i++) {
      const ni = sorted[i];
      if (!ni) continue;
      const pi = pos.get(ni.club_id);
      if (!pi) continue;
      for (let j = i + 1; j < sorted.length; j++) {
        const nj = sorted[j];
        if (!nj) continue;
        const pj = pos.get(nj.club_id);
        if (!pj) continue;
        const dx = pi.x - pj.x;
        const dy = pi.y - pj.y;
        const d = Math.hypot(dx, dy) || 0.1;
        const minSep = pi.r + pj.r + 30;
        if (d < minSep) {
          const push = (minSep - d) * 0.5;
          const ux = dx / d;
          const uy = dy / d;
          pi.x = clamp(pi.x + ux * push, padX, width - padX);
          pi.y = clamp(pi.y + uy * push, padY, height - padY);
          pj.x = clamp(pj.x - ux * push, padX, width - padX);
          pj.y = clamp(pj.y - uy * push, padY, height - padY);
        }
      }
    }
  }

  for (const [id, p] of pos.entries()) {
    targets.set(id, {
      x: p.x,
      y: p.y,
      ang: Math.atan2(p.y - cy, p.x - cx),
      r: p.r,
    });
  }
  return targets;
}

export function ClubNetworkGraph({
  nodes,
  edges,
  communities,
  minMeetings,
  onChangeMinMeetings,
  totalSeasons,
  theme,
  audienceMode,
  onInspectClubHistory,
}: {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  communities: NetworkCommunity[];
  minMeetings: number;
  onChangeMinMeetings: (v: number) => void;
  totalSeasons?: number;
  theme: "dark" | "light";
  audienceMode: AudienceMode;
  onInspectClubHistory: (team: string) => void;
}) {
  const palette = useMemo(() => getLabPalette(theme), [theme]);
  const isExpert = audienceMode === "expert";
  const [layout, setLayout] = useState<GraphLayout>("force");
  const [selectedNodeId, setSelectedNodeId] = useState<string>("ARS");
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 680,
    height: 460,
  });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animMapRef = useRef<Map<string, NodeAnimState>>(new Map());
  const animFrameRef = useRef<number | null>(null);
  const logoCacheRef = useRef<Map<string, HTMLImageElement | "failed">>(new Map());

  const commColors = useMemo(
    () => [palette.emerald, palette.violet, palette.amber] as const,
    [palette],
  );

  const balanceColor = useMemo(
    () => ({ dominant: palette.emerald, even: palette.amber, weak: palette.rose }) as const,
    [palette],
  );

  const nodeById = useMemo(
    () => new Map(nodes.map((n) => [n.club_id, n])),
    [nodes],
  );

  const sortedNodesForSelect = useMemo(
    () => [...nodes].sort((a, b) => a.team.localeCompare(b.team)),
    [nodes],
  );

  const activeEdges = useMemo(
    () => edges.filter((e) => e.meetings >= minMeetings),
    [edges, minMeetings],
  );

  const adj = useMemo(() => {
    const map = new Map<string, NeighborLink[]>();
    for (const e of activeEdges) {
      const listA = map.get(e.source) ?? [];
      listA.push({
        id: e.target,
        meetings: e.meetings,
        wins: e.wins_source,
        losses: e.wins_target,
        draws: e.draws,
        pointsShare: shareFor(e, e.source),
      });
      map.set(e.source, listA);

      const listB = map.get(e.target) ?? [];
      listB.push({
        id: e.source,
        meetings: e.meetings,
        wins: e.wins_target,
        losses: e.wins_source,
        draws: e.draws,
        pointsShare: shareFor(e, e.target),
      });
      map.set(e.target, listB);
    }
    return map;
  }, [activeEdges]);

  const connectedNodes = useMemo(
    () => nodes.filter((n) => (adj.get(n.club_id)?.length ?? 0) > 0),
    [nodes, adj],
  );

  const effectiveSelectedId = useMemo(() => {
    if (connectedNodes.some((n) => n.club_id === selectedNodeId)) {
      return selectedNodeId;
    }
    return connectedNodes[0]?.club_id ?? selectedNodeId;
  }, [connectedNodes, selectedNodeId]);

  const activeNodes = useMemo(() => {
    if (layout !== "focus") return connectedNodes;
    const nbrIds = new Set([
      effectiveSelectedId,
      ...(adj.get(effectiveSelectedId) ?? []).map((x) => x.id),
    ]);
    return connectedNodes.filter((n) => nbrIds.has(n.club_id));
  }, [layout, connectedNodes, effectiveSelectedId, adj]);

  const selectedNode = useMemo(
    () => nodeById.get(effectiveSelectedId) ?? nodes[0],
    [nodeById, effectiveSelectedId, nodes],
  );

  const infoNode = useMemo(
    () => (hoveredNodeId ? nodeById.get(hoveredNodeId) : undefined) ?? selectedNode,
    [hoveredNodeId, nodeById, selectedNode],
  );

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = stageSize.width;
    const h = stageSize.height;
    if (w <= 0 || h <= 0) return;

    const dpr = Math.max(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, w, h);

    const posMap = animMapRef.current;
    const focusId = hoveredNodeId ?? effectiveSelectedId;
    const focusNeighbors = new Set((adj.get(focusId) ?? []).map((x) => x.id));

    // 1. Draw edges
    for (const e of activeEdges) {
      const pa = posMap.get(e.source);
      const pb = posMap.get(e.target);
      if (!pa || !pb || pa.alpha < 0.05 || pb.alpha < 0.05) continue;
      if (layout === "focus" && e.source !== effectiveSelectedId && e.target !== effectiveSelectedId) {
        continue;
      }

      const isHighlighted = e.source === focusId || e.target === focusId;
      const baseOpacity = theme === "dark" ? 0.14 : 0.2;
      ctx.save();
      ctx.globalAlpha = Math.min(pa.alpha, pb.alpha) * (isHighlighted ? 0.68 : baseOpacity);
      ctx.strokeStyle = isHighlighted
        ? balanceColor[balanceOf(shareFor(e, focusId))]
        : theme === "dark"
          ? palette.borderStrong
          : "#94A3B8";
      ctx.lineWidth = isHighlighted ? clamp(e.meetings / 15, 1.2, 3.0) : 0.85;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Draw club logo badges
    const ordered = [...nodes].sort((a, b) => {
      const aRank = a.club_id === focusId ? 2 : focusNeighbors.has(a.club_id) ? 1 : 0;
      const bRank = b.club_id === focusId ? 2 : focusNeighbors.has(b.club_id) ? 1 : 0;
      return aRank - bRank || a.pagerank_alltime - b.pagerank_alltime;
    });

    for (const n of ordered) {
      const p = posMap.get(n.club_id);
      if (!p || p.alpha < 0.05) continue;

      const isSel = n.club_id === effectiveSelectedId;
      const isHover = n.club_id === hoveredNodeId;
      const isNbr = focusNeighbors.has(n.club_id);
      const dimmed = hoveredNodeId !== null && !isHover && !isNbr;

      const visual = getClubVisual(n.team);
      const slug = n.logo_slug ?? visual.logoSlug;
      const imgEntry = slug ? logoCacheRef.current.get(slug) : undefined;
      const hasReadyImg =
        imgEntry !== undefined &&
        imgEntry !== "failed" &&
        imgEntry.complete &&
        imgEntry.naturalWidth > 0;

      const ringColor = commColors[n.community] ?? palette.emerald;

      ctx.save();
      ctx.globalAlpha = p.alpha * (dimmed ? 0.25 : 1);

      // White crest disc (matches ClubCrest) or colored fallback disc
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = hasReadyImg ? "#FFFFFF" : visual.crestBg;
      ctx.fill();

      if (hasReadyImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(2, p.r - 1.5), 0, Math.PI * 2);
        ctx.clip();
        const imgPad = Math.max(1.5, p.r * 0.16);
        const box = (p.r - imgPad) * 2;
        ctx.drawImage(imgEntry, p.x - (p.r - imgPad), p.y - (p.r - imgPad), box, box);
        ctx.restore();
      } else {
        ctx.fillStyle = visual.crestText;
        ctx.font = `700 ${Math.max(8, Math.round(p.r * 0.68))}px "JetBrains Mono", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(n.short_code.slice(0, 3), p.x, p.y + 0.5);
      }

      // Community border ring + selection highlight
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.lineWidth = isSel || isHover ? 2.8 : 2.0;
      ctx.strokeStyle = isSel || isHover ? palette.textPrimary : ringColor;
      ctx.stroke();

      if (isSel || isHover) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r + 3.2, 0, Math.PI * 2);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = ringColor;
        ctx.stroke();
      }

      ctx.restore();
    }

    // 3. Draw strictly non-overlapping labels (checks both labelBoxes AND node discs)
    const labelBoxes: RectBox[] = [];
    const labelPriority = [...nodes].sort((a, b) => {
      const aScore =
        a.club_id === hoveredNodeId
          ? 100
          : a.club_id === effectiveSelectedId
            ? 50
            : a.pagerank_alltime;
      const bScore =
        b.club_id === hoveredNodeId
          ? 100
          : b.club_id === effectiveSelectedId
            ? 50
            : b.pagerank_alltime;
      return bScore - aScore;
    });

    for (const n of labelPriority) {
      const p = posMap.get(n.club_id);
      if (!p || p.alpha < 0.55) continue;
      const isFocus = n.club_id === effectiveSelectedId || n.club_id === hoveredNodeId;

      const labelText =
        layout === "circular"
          ? isFocus
            ? n.team
            : n.short_code
          : isFocus || layout === "focus" || n.pagerank_alltime >= 1.75
            ? n.team
            : n.short_code;

      ctx.font = isFocus
        ? '700 11.5px "Inter", -apple-system, BlinkMacSystemFont, sans-serif'
        : '600 10.5px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
      const tw = ctx.measureText(labelText).width;
      const th = 13;

      const candidates: Array<{ lx: number; ly: number; align: CanvasTextAlign }> = [];

      if (layout === "circular") {
        const cos = Math.cos(p.ang);
        const sin = Math.sin(p.ang);
        const align: CanvasTextAlign =
          cos > 0.25 ? "left" : cos < -0.25 ? "right" : "center";
        const dist = p.r + 9;
        candidates.push({
          lx: p.x + cos * dist,
          ly: p.y + sin * dist + (sin < -0.35 ? -2 : sin > 0.35 ? 10 : 4),
          align,
        });
      } else {
        candidates.push(
          { lx: p.x, ly: p.y - p.r - 7, align: "center" }, // top
          { lx: p.x, ly: p.y + p.r + 14, align: "center" }, // bottom
          { lx: p.x + p.r + 7, ly: p.y + 4, align: "left" }, // right
          { lx: p.x - p.r - 7, ly: p.y + 4, align: "right" }, // left
        );
      }

      let chosen: { lx: number; ly: number; align: CanvasTextAlign; box: RectBox } | null = null;
      for (const cand of candidates) {
        const boxX =
          cand.align === "center"
            ? cand.lx - tw / 2
            : cand.align === "left"
              ? cand.lx
              : cand.lx - tw;
        const box: RectBox = {
          x1: boxX - 4,
          y1: cand.ly - th + 1,
          x2: boxX + tw + 4,
          y2: cand.ly + 4,
        };
        if (box.x1 < 6 || box.x2 > w - 6 || box.y1 < 6 || box.y2 > h - 6) continue;
        if (labelBoxes.some((b) => boxesOverlap(box, b))) continue;
        if (boxHitsAnyNode(box, n.club_id, activeNodes, posMap)) continue;
        chosen = { ...cand, box };
        break;
      }

      // If full name couldn't fit for focused node in tight space, try short_code fallback
      if (!chosen && isFocus && labelText !== n.short_code) {
        const shortW = ctx.measureText(n.short_code).width;
        for (const cand of candidates) {
          const boxX =
            cand.align === "center"
              ? cand.lx - shortW / 2
              : cand.align === "left"
                ? cand.lx
                : cand.lx - shortW;
          const box: RectBox = {
            x1: boxX - 4,
            y1: cand.ly - th + 1,
            x2: boxX + shortW + 4,
            y2: cand.ly + 4,
          };
          if (box.x1 < 6 || box.x2 > w - 6 || box.y1 < 6 || box.y2 > h - 6) continue;
          if (labelBoxes.some((b) => boxesOverlap(box, b))) continue;
          if (boxHitsAnyNode(box, n.club_id, activeNodes, posMap)) continue;
          chosen = { ...cand, box };
          labelBoxes.push(box);
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.textAlign = cand.align;
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = palette.surface;
          ctx.strokeText(n.short_code, cand.lx, cand.ly);
          ctx.fillStyle = palette.textPrimary;
          ctx.fillText(n.short_code, cand.lx, cand.ly);
          ctx.restore();
          break;
        }
        continue;
      }

      if (!chosen) continue;
      labelBoxes.push(chosen.box);

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.textAlign = chosen.align;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = palette.surface;
      ctx.strokeText(labelText, chosen.lx, chosen.ly);
      ctx.fillStyle = isFocus ? palette.textPrimary : palette.textSecondary;
      ctx.fillText(labelText, chosen.lx, chosen.ly);
      ctx.restore();
    }
  }, [
    nodes,
    activeNodes,
    activeEdges,
    adj,
    layout,
    effectiveSelectedId,
    hoveredNodeId,
    palette,
    commColors,
    balanceColor,
    theme,
    stageSize.width,
    stageSize.height,
  ]);

  const drawCanvasRef = useRef(drawCanvas);
  useEffect(() => {
    drawCanvasRef.current = drawCanvas;
  }, [drawCanvas]);

  // Preload all club logo PNGs once and trigger canvas redraw as they arrive
  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;
    for (const n of nodes) {
      const slug = n.logo_slug ?? getClubVisual(n.team).logoSlug;
      if (!slug || logoCacheRef.current.has(slug)) continue;
      const img = new window.Image();
      logoCacheRef.current.set(slug, img);
      img.onload = () => {
        if (active) drawCanvasRef.current();
      };
      img.onerror = () => {
        logoCacheRef.current.set(slug, "failed");
        if (active) drawCanvasRef.current();
      };
      img.src = `/club-logos/${slug}.png`;
    }
    return () => {
      active = false;
    };
  }, [nodes]);

  // Measure canvas stage container responsively
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      setStageSize((prev) =>
        Math.abs(prev.width - rect.width) < 1 && Math.abs(prev.height - rect.height) < 1
          ? prev
          : { width: rect.width, height: rect.height },
      );
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const focusKey = layout === "focus" ? effectiveSelectedId : "";

  const targetPositions = useMemo(
    () =>
      computeNetworkTargets({
        layout,
        width: stageSize.width,
        height: stageSize.height,
        activeNodes,
        activeEdges,
        adj,
        focusCenterId: focusKey,
        nodeById,
      }),
    [
      layout,
      stageSize.width,
      stageSize.height,
      activeNodes,
      activeEdges,
      adj,
      focusKey,
      nodeById,
    ],
  );

  // Smoothly interpolate from current (x, y, alpha, r) to targetPositions over 480ms
  useEffect(() => {
    const posMap = animMapRef.current;
    const cx = stageSize.width / 2;
    const cy = stageSize.height / 2;
    const firstInit = posMap.size === 0;

    for (const n of nodes) {
      const cur = posMap.get(n.club_id);
      const tgt = targetPositions.get(n.club_id);
      const startX = cur ? cur.x : (tgt?.x ?? cx);
      const startY = cur ? cur.y : (tgt?.y ?? cy);
      const startAlpha = cur ? cur.alpha : 0;
      const startR = cur ? cur.r : (tgt?.r ?? 10);

      posMap.set(n.club_id, {
        x: firstInit && tgt ? tgt.x : startX,
        y: firstInit && tgt ? tgt.y : startY,
        sx: startX,
        sy: startY,
        tx: tgt ? tgt.x : startX,
        ty: tgt ? tgt.y : startY,
        alpha: firstInit && tgt ? 1 : startAlpha,
        sAlpha: startAlpha,
        tAlpha: tgt ? 1 : 0,
        r: firstInit && tgt ? tgt.r : startR,
        sr: startR,
        tr: tgt ? tgt.r : 8,
        ang: tgt ? tgt.ang : cur?.ang ?? 0,
      });
    }

    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (firstInit || reducedMotion) {
      drawCanvasRef.current();
      return;
    }

    const start = performance.now();
    const duration = 480;
    const step = (now: number) => {
      const t = clamp((now - start) / duration, 0, 1);
      const k = easeInOutCubic(t);
      for (const p of posMap.values()) {
        p.x = p.sx + (p.tx - p.sx) * k;
        p.y = p.sy + (p.ty - p.sy) * k;
        p.alpha = p.sAlpha + (p.tAlpha - p.sAlpha) * k;
        p.r = p.sr + (p.tr - p.sr) * k;
      }
      drawCanvasRef.current();
      if (t < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        animFrameRef.current = null;
      }
    };

    animFrameRef.current = requestAnimationFrame(step);
    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [nodes, targetPositions, stageSize.width, stageSize.height]);

  // Redraw instantaneously (zero position jump) when hover, selection, or theme changes
  useEffect(() => {
    drawCanvas();
  }, [drawCanvas]);

  const hitTest = useCallback((clientX: number, clientY: number): string | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let bestId: string | null = null;
    let bestDist = Infinity;

    for (const [id, p] of animMapRef.current.entries()) {
      if (p.alpha < 0.5) continue;
      const d = Math.hypot(x - p.x, y - p.y);
      if (d <= p.r + 7 && d < bestDist) {
        bestId = id;
        bestDist = d;
      }
    }
    return bestId;
  }, []);

  const observedMaxMeetings = useMemo(
    () => (edges.length > 0 ? Math.max(...edges.map((e) => e.meetings)) : 52),
    [edges],
  );
  const maxMeetingsBound = Math.max(46, Math.min(200, Math.ceil(observedMaxMeetings / 2) * 2));

  const hiddenCount = nodes.length - activeNodes.length;
  const shownEdgesCount =
    layout === "focus"
      ? (adj.get(effectiveSelectedId)?.length ?? 0)
      : activeEdges.length;

  const infoRivalsCount = infoNode ? (adj.get(infoNode.club_id)?.length ?? 0) : 0;
  // Selected club's record against the hovered club (from the selected club's point of view)
  const hoverVsSelected = useMemo(() => {
    if (!hoveredNodeId || hoveredNodeId === effectiveSelectedId) return null;
    return adj.get(effectiveSelectedId)?.find((x) => x.id === hoveredNodeId) ?? false;
  }, [hoveredNodeId, effectiveSelectedId, adj]);

  // Edges are coloured from the point of view of the hovered club, else the selected one
  const focusClubId = hoveredNodeId ?? effectiveSelectedId;
  const focusBalance = useMemo(() => {
    const counts = { dominant: 0, even: 0, weak: 0 };
    for (const nb of adj.get(focusClubId) ?? []) counts[balanceOf(nb.pointsShare)] += 1;
    return counts;
  }, [adj, focusClubId]);

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title flex items-center gap-1.5">
            <span>
              {isExpert
                ? `Đồ thị đối đầu ${nodes.length} CLB (Louvain & PageRank)`
                : `Mạng lưới đối đầu ${nodes.length} CLB (${totalSeasons ? `${totalSeasons} mùa` : "nhiều mùa"})`}
            </span>
            <TermHelp term="network" />
          </h3>
          <p className="dash-card-subtitle">
            {isExpert
              ? `Kích thước logo theo PageRank toàn giai đoạn · Cạnh: cặp gặp nhau ≥ ${minMeetings} trận, tô màu theo tỷ lệ điểm đối đầu của CLB đang chọn`
              : `Đường nối: hai đội gặp nhau từ ${minMeetings} trận trở lên · Chọn một đội để xem các đối thủ mà đội đó chiếm ưu thế hoặc gặp bất lợi`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Chọn nhanh CLB trên bản đồ"
            value={effectiveSelectedId}
            onChange={(e) => setSelectedNodeId(e.target.value)}
            className="rounded-lg border border-hairline bg-subtle px-2.5 py-1.5 text-xs text-ink outline-none cursor-pointer"
          >
            {sortedNodesForSelect.map((n) => (
              <option key={n.club_id} value={n.club_id}>
                {n.team}
              </option>
            ))}
          </select>

          <label className="flex items-center gap-2 text-xs text-ink-secondary">
            <span className="font-mono tabular-nums whitespace-nowrap">≥ {minMeetings} trận</span>
            <input
              type="range"
              min={2}
              max={maxMeetingsBound}
              step={2}
              value={Math.min(minMeetings, maxMeetingsBound)}
              onChange={(e) => onChangeMinMeetings(Number(e.target.value))}
              className="lab-range w-20"
            />
          </label>

          <SegmentedControl
            ariaLabel="Chế độ xem mạng lưới"
            value={layout}
            onChange={setLayout}
            options={[
              { value: "force", label: "Theo cụm" },
              { value: "circular", label: "Toàn cảnh" },
              { value: "focus", label: "Theo từng CLB" },
            ]}
          />
        </div>
      </div>

      <div className="dash-card-body space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="text-ink-secondary">Viền logo:</span>
            {communities.map((c) => (
              <span
                key={c.id}
                className="inline-flex items-center gap-1.5"
                title={c.members.join(", ")}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: commColors[c.id] ?? palette.neutral }}
                />
                <span>
                  {isExpert ? `Cụm ${c.id} · ${c.label} · ${c.size} CLB` : c.label}
                </span>
              </span>
            ))}
          </div>
          <span className="font-mono text-[11px] tabular-nums">
            {activeNodes.length}/{nodes.length} CLB · {shownEdgesCount} cặp
            {hiddenCount > 0 && layout !== "focus"
              ? ` (đã ẩn ${hiddenCount} CLB < ${minMeetings} trận)`
              : ""}
          </span>
        </div>

        {/* Dedicated status strip above canvas so it never overlaps top club labels */}
        {infoNode ? (
          <div className="rounded-lg border border-hairline bg-subtle/60 px-3 py-1.5 text-xs flex flex-wrap items-center gap-2">
            <ClubCrest
              teamName={infoNode.team}
              shortCode={infoNode.short_code}
              logoSlug={infoNode.logo_slug}
              size="xs"
            />
            <span className="font-bold text-ink">{infoNode.team}</span>
            <span className="font-mono text-ink-muted">
              · {isExpert ? "PR" : "Điểm đối đầu"} {infoNode.pagerank_alltime.toFixed(2)} ·{" "}
              {infoNode.seasons_in_league} mùa · {infoRivalsCount} đối thủ
              {hoverVsSelected !== null && selectedNode
                ? hoverVsSelected
                  ? ` · ${selectedNode.short_code} gặp đội này ${hoverVsSelected.meetings} trận: thắng ${hoverVsSelected.wins}, hòa ${hoverVsSelected.draws}, thua ${hoverVsSelected.losses}`
                  : ` · Chưa đủ ${minMeetings} trận với ${selectedNode.short_code}`
                : ""}
            </span>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-muted">
          <span className="text-ink-secondary">
            Đường nối của {infoNode?.short_code ?? "CLB đang chọn"}:
          </span>
          {(
            [
              ["dominant", `Chiếm ưu thế (giành ≥ ${DOMINANT_SHARE * 100}% số điểm)`],
              ["even", "Cân bằng"],
              ["weak", `Gặp bất lợi (≤ ${WEAK_SHARE * 100}%)`],
            ] as const
          ).map(([key, label]) => (
            <span key={key} className="inline-flex items-center gap-1.5">
              <span
                className="h-0.5 w-4 rounded-full shrink-0"
                style={{ backgroundColor: balanceColor[key] }}
              />
              <span>
                {label} · <span className="font-mono tabular-nums">{focusBalance[key]}</span>
              </span>
            </span>
          ))}
        </div>
        <div
          ref={stageRef}
          className="relative w-full h-[460px] rounded-xl border border-hairline bg-subtle/25 overflow-hidden"
        >
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="Mạng lưới đối đầu 46 CLB"
            className="w-full h-full block"
            style={{ cursor: hoveredNodeId ? "pointer" : "default" }}
            onMouseMove={(e) => {
              const hit = hitTest(e.clientX, e.clientY);
              if (hit !== hoveredNodeId) setHoveredNodeId(hit);
            }}
            onMouseLeave={() => {
              if (hoveredNodeId !== null) setHoveredNodeId(null);
            }}
            onClick={(e) => {
              const hit = hitTest(e.clientX, e.clientY);
              if (hit) setSelectedNodeId(hit);
            }}
          />
        </div>

        {selectedNode ? (
          <div className="rounded-xl border border-hairline bg-subtle/70 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ClubCrest
                teamName={selectedNode.team}
                shortCode={selectedNode.short_code}
                logoSlug={selectedNode.logo_slug}
                size="md"
              />
              <div>
                <div className="text-sm font-bold text-ink">{selectedNode.team}</div>
                <div className="text-xs text-ink-muted">
                  {selectedNode.seasons_in_league} mùa ở Ngoại hạng Anh · {selectedNode.first_season} →{" "}
                  {selectedNode.last_season}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <Badge tone="positive" size="sm">
                {isExpert ? "PageRank" : "Điểm đối đầu"} {selectedNode.pagerank_alltime.toFixed(3)}
              </Badge>
              <Badge tone="info" size="sm">
                {selectedNode.degree_opponents} đối thủ
              </Badge>
              <Badge tone="neutral" size="sm">
                {selectedNode.strength_matches} trận
              </Badge>
              <button
                type="button"
                onClick={() => onInspectClubHistory(selectedNode.team)}
                className="inline-flex items-center gap-1 rounded-md border border-positive-border bg-positive-bg px-2.5 py-1 text-[11px] font-sans font-semibold text-positive-ink hover:opacity-90 cursor-pointer"
              >
                Xem lịch sử {totalSeasons ? `${totalSeasons} mùa` : "nhiều mùa"} <ArrowUpRight size={11} />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
