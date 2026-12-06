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

export type GraphLayout = "force" | "circular" | "focus";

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
  const OUTER_PAD = 24;
  const padX = Math.max(OUTER_PAD + 24, Math.min(82, width * 0.11));
  const padY = Math.max(OUTER_PAD + 24, 48);

  if (layout === "circular") {
    const sorted = [...activeNodes].sort(
      (a, b) => a.community - b.community || b.pagerank_alltime - a.pagerank_alltime,
    );
    const radius = Math.max(72, Math.min(width - padX * 2, height - padY * 2) * 0.45);
    sorted.forEach((n, idx) => {
      const ang = -Math.PI / 2 + (idx / Math.max(1, sorted.length)) * Math.PI * 2;
      const r = clamp(8.5 + n.pagerank_alltime * 3.2, 9.5, 16.5);
      targets.set(n.club_id, {
        x: clamp(cx + Math.cos(ang) * radius, OUTER_PAD + r, width - OUTER_PAD - r),
        y: clamp(cy + Math.sin(ang) * radius, OUTER_PAD + r, height - OUTER_PAD - r),
        ang,
        r,
      });
    });
    return targets;
  }

  if (layout === "focus") {
    const centerNode = nodeById.get(focusCenterId) ?? activeNodes[0];
    if (!centerNode) return targets;
    targets.set(centerNode.club_id, {
      x: clamp(cx, OUTER_PAD + 22, width - OUTER_PAD - 22),
      y: clamp(cy, OUTER_PAD + 22, height - OUTER_PAD - 22),
      ang: 0,
      r: 22,
    });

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
      const r = clamp(8.5 + item.node.pagerank_alltime * 3.1, 9.5, 16);
      targets.set(item.node.club_id, {
        x: clamp(cx + Math.cos(ang) * rx, Math.max(padX, OUTER_PAD + r), width - Math.max(padX, OUTER_PAD + r)),
        y: clamp(cy + Math.sin(ang) * ry, Math.max(padY, OUTER_PAD + r), height - Math.max(padY, OUTER_PAD + r)),
        ang,
        r,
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
    const finalX = clamp(p.x, OUTER_PAD + p.r, width - OUTER_PAD - p.r);
    const finalY = clamp(p.y, OUTER_PAD + p.r, height - OUTER_PAD - p.r);
    targets.set(id, {
      x: finalX,
      y: finalY,
      ang: Math.atan2(finalY - cy, finalX - cx),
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
  selectedClubId,
  onSelectClubId,
  layout: controlledLayout,
  onChangeLayout,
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
  selectedClubId?: string | null;
  onSelectClubId?: (clubId: string) => void;
  layout?: GraphLayout;
  onChangeLayout?: (layout: GraphLayout) => void;
  onInspectClubHistory: (team: string) => void;
}) {
  const palette = useMemo(() => getLabPalette(theme), [theme]);
  const isExpert = audienceMode === "expert";
  const [internalLayout, setInternalLayout] = useState<GraphLayout>("force");
  const [internalSelectedNodeId, setInternalSelectedNodeId] = useState<string>("ARS");
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoverAnchor, setHoverAnchor] = useState<{
    id: string;
    x: number;
    y: number;
    r: number;
  } | null>(null);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 680,
    height: 460,
  });

  const layout = controlledLayout ?? internalLayout;
  const setLayout = useCallback(
    (next: GraphLayout) => {
      setInternalLayout(next);
      onChangeLayout?.(next);
    },
    [onChangeLayout],
  );

  const selectedNodeId = selectedClubId ?? internalSelectedNodeId;
  const handleSelectNode = useCallback(
    (clubId: string) => {
      setInternalSelectedNodeId(clubId);
      onSelectClubId?.(clubId);
    },
    [onSelectClubId],
  );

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

  const activeTooltipId = hoveredNodeId ?? focusedNodeId;

  const infoNode = useMemo(
    () => (activeTooltipId ? nodeById.get(activeTooltipId) : undefined) ?? selectedNode,
    [activeTooltipId, nodeById, selectedNode],
  );

  const totalWinsByClub = useMemo(() => {
    const wins = new Map<string, number>();
    for (const e of edges) {
      wins.set(e.source, (wins.get(e.source) ?? 0) + e.wins_source);
      wins.set(e.target, (wins.get(e.target) ?? 0) + e.wins_target);
    }
    return wins;
  }, [edges]);

  const communityById = useMemo(
    () => new Map(communities.map((c) => [c.id, c])),
    [communities],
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
    const activeFocusId = hoveredNodeId ?? focusedNodeId;
    const focusId = activeFocusId ?? effectiveSelectedId;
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
      const isHover = n.club_id === activeFocusId;
      const isNbr = focusNeighbors.has(n.club_id);
      const dimmed = activeFocusId !== null && !isHover && !isNbr;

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
        a.club_id === activeFocusId
          ? 100
          : a.club_id === effectiveSelectedId
            ? 50
            : a.pagerank_alltime;
      const bScore =
        b.club_id === activeFocusId
          ? 100
          : b.club_id === effectiveSelectedId
            ? 50
            : b.pagerank_alltime;
      return bScore - aScore;
    });

    for (const n of labelPriority) {
      const p = posMap.get(n.club_id);
      if (!p || p.alpha < 0.55) continue;
      const isFocus = n.club_id === effectiveSelectedId || n.club_id === activeFocusId;

      const labelText =
        layout === "circular"
          ? isFocus
            ? n.team
            : n.short_code
          : isFocus || layout === "focus" || n.pagerank_alltime >= 1.75
            ? n.team
            : n.short_code;

      ctx.font = isFocus
        ? '700 12px "Inter", -apple-system, BlinkMacSystemFont, sans-serif'
        : '600 12px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
      const tw = ctx.measureText(labelText).width;
      const th = 14;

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
    focusedNodeId,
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
  // Selected club's record against the hovered/focused club (from the selected club's point of view)
  const hoverVsSelected = useMemo(() => {
    if (!activeTooltipId || activeTooltipId === effectiveSelectedId) return null;
    return adj.get(effectiveSelectedId)?.find((x) => x.id === activeTooltipId) ?? false;
  }, [activeTooltipId, effectiveSelectedId, adj]);

  // Edges are coloured from the point of view of the hovered/focused club, else the selected one
  const focusClubId = activeTooltipId ?? effectiveSelectedId;
  const focusBalance = useMemo(() => {
    const counts = { dominant: 0, even: 0, weak: 0 };
    for (const nb of adj.get(focusClubId) ?? []) counts[balanceOf(nb.pointsShare)] += 1;
    return counts;
  }, [adj, focusClubId]);

  const orderedFocusNodes = useMemo(
    () =>
      [...activeNodes].sort(
        (a, b) => b.pagerank_alltime - a.pagerank_alltime || a.team.localeCompare(b.team),
      ),
    [activeNodes],
  );

  const tooltipNode = useMemo(
    () => (activeTooltipId ? nodeById.get(activeTooltipId) ?? null : null),
    [activeTooltipId, nodeById],
  );

  const tooltipPosition = useMemo(() => {
    if (!tooltipNode) return null;
    const tgt =
      hoverAnchor && hoverAnchor.id === tooltipNode.club_id
        ? hoverAnchor
        : targetPositions.get(tooltipNode.club_id);
    if (!tgt) return null;

    const tw = Math.min(256, Math.max(180, stageSize.width - 24));
    const th = 148;
    const gap = tgt.r + 16;
    const margin = 12;

    let left = tgt.x + gap;
    if (left + tw > stageSize.width - margin) {
      left = tgt.x - gap - tw;
    }
    let top = tgt.y - th / 2;

    if (left < margin || left + tw > stageSize.width - margin) {
      left = clamp(tgt.x - tw / 2, margin, Math.max(margin, stageSize.width - tw - margin));
      const aboveTop = tgt.y - gap - th;
      const belowTop = tgt.y + gap;
      if (aboveTop >= margin) {
        top = aboveTop;
      } else if (belowTop + th <= stageSize.height - margin) {
        top = belowTop;
      } else {
        top = clamp(aboveTop, margin, Math.max(margin, stageSize.height - th - margin));
      }
    } else {
      top = clamp(top, margin, Math.max(margin, stageSize.height - th - margin));
    }

    return { left: Math.round(left), top: Math.round(top), width: tw };
  }, [tooltipNode, hoverAnchor, targetPositions, stageSize.width, stageSize.height]);

  const tooltipCommunity = tooltipNode ? communityById.get(tooltipNode.community) : undefined;
  const tooltipWins = tooltipNode ? (totalWinsByClub.get(tooltipNode.club_id) ?? 0) : 0;
  const tooltipActiveRivals = tooltipNode ? (adj.get(tooltipNode.club_id)?.length ?? 0) : 0;

  const canvasAriaLabel = useMemo(() => {
    const activeNode = tooltipNode ?? selectedNode;
    if (!activeNode) return `Mạng lưới đối đầu ${nodes.length} CLB`;
    const scoreLabel = isExpert ? "PageRank" : "Chỉ số vị thế mạng lưới";
    return `Mạng lưới đối đầu ${nodes.length} CLB. Đang hiển thị ${activeNode.team}, ${scoreLabel} ${activeNode.pagerank_alltime.toFixed(2)}, ${activeNode.degree_opponents} đối thủ. Dùng phím mũi tên trái/phải để chuyển CLB, Enter để chọn.`;
  }, [tooltipNode, selectedNode, nodes.length, isExpert]);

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
            onChange={(e) => handleSelectNode(e.target.value)}
            className="min-h-[44px] min-w-[44px] md:min-h-[30px] rounded-lg border border-hairline bg-subtle px-2.5 py-1.5 text-xs text-ink outline-none cursor-pointer"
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
              aria-label="Số trận gặp nhau tối thiểu"
              min={2}
              max={maxMeetingsBound}
              step={2}
              value={Math.min(minMeetings, maxMeetingsBound)}
              onChange={(e) => onChangeMinMeetings(Number(e.target.value))}
              className="lab-range w-24 sm:w-28"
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
          <span className="font-mono text-xs tabular-nums">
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
              · {isExpert ? "PR" : "Chỉ số vị thế mạng lưới"} {infoNode.pagerank_alltime.toFixed(2)} ·{" "}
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
            tabIndex={0}
            role="img"
            aria-roledescription="Đồ thị mạng lưới đối đầu tương tác"
            aria-label={canvasAriaLabel}
            className="w-full h-full block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-positive-mark"
            style={{ cursor: hoveredNodeId ? "pointer" : "default" }}
            onMouseMove={(e) => {
              const hit = hitTest(e.clientX, e.clientY);
              if (hit !== hoveredNodeId) setHoveredNodeId(hit);
              if (hit) {
                const animPos = animMapRef.current.get(hit);
                if (animPos) {
                  setHoverAnchor({ id: hit, x: animPos.x, y: animPos.y, r: animPos.r });
                }
              } else if (hoverAnchor !== null) {
                setHoverAnchor(null);
              }
            }}
            onMouseLeave={() => {
              if (hoveredNodeId !== null) setHoveredNodeId(null);
              if (hoverAnchor !== null) setHoverAnchor(null);
            }}
            onClick={(e) => {
              const hit = hitTest(e.clientX, e.clientY);
              if (hit) {
                handleSelectNode(hit);
                setFocusedNodeId(hit);
              }
            }}
            onFocus={() => {
              setFocusedNodeId((prev) => prev ?? effectiveSelectedId);
            }}
            onBlur={() => {
              setFocusedNodeId(null);
            }}
            onKeyDown={(e) => {
              if (orderedFocusNodes.length === 0) return;
              if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                e.preventDefault();
                const currentId = focusedNodeId ?? effectiveSelectedId;
                const idx = orderedFocusNodes.findIndex((n) => n.club_id === currentId);
                const next = orderedFocusNodes[(idx + 1) % orderedFocusNodes.length];
                if (next) setFocusedNodeId(next.club_id);
              } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                e.preventDefault();
                const currentId = focusedNodeId ?? effectiveSelectedId;
                const idx = orderedFocusNodes.findIndex((n) => n.club_id === currentId);
                const prevIdx = idx <= 0 ? orderedFocusNodes.length - 1 : idx - 1;
                const prev = orderedFocusNodes[prevIdx];
                if (prev) setFocusedNodeId(prev.club_id);
              } else if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                const targetId = focusedNodeId ?? effectiveSelectedId;
                if (targetId) handleSelectNode(targetId);
              } else if (e.key === "Escape") {
                setFocusedNodeId(null);
                setHoveredNodeId(null);
                setHoverAnchor(null);
              }
            }}
          />

          {tooltipNode && tooltipPosition ? (
            <div
              role="tooltip"
              style={{
                left: `${tooltipPosition.left}px`,
                top: `${tooltipPosition.top}px`,
                width: `${tooltipPosition.width}px`,
              }}
              className="pointer-events-none absolute z-30 rounded-xl border border-hairline-strong bg-elevated p-3 text-xs text-ink shadow-xl space-y-1.5"
            >
              <div className="flex items-center gap-2">
                <ClubCrest
                  teamName={tooltipNode.team}
                  shortCode={tooltipNode.short_code}
                  logoSlug={tooltipNode.logo_slug}
                  size="xs"
                />
                <div className="min-w-0">
                  <div className="font-bold text-ink truncate">{tooltipNode.team}</div>
                  {tooltipCommunity ? (
                    <div className="flex items-center gap-1.5 text-xs text-ink-muted">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: commColors[tooltipNode.community] ?? palette.neutral }}
                      />
                      <span className="truncate">{tooltipCommunity.label}</span>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-2 gap-y-1 border-t border-hairline pt-1.5 text-xs">
                <span className="text-ink-muted">
                  {isExpert ? "PageRank" : "Chỉ số vị thế"}
                </span>
                <span className="text-right font-mono font-semibold text-positive-ink tabular-nums">
                  {tooltipNode.pagerank_alltime.toFixed(3)}
                </span>
                <span className="text-ink-muted">Thắng / Tổng trận</span>
                <span className="text-right font-mono text-ink tabular-nums">
                  {tooltipWins} / {tooltipNode.strength_matches}
                </span>
                <span className="text-ink-muted">Đối thủ (bậc)</span>
                <span className="text-right font-mono text-ink tabular-nums">
                  {tooltipNode.degree_opponents} ({tooltipActiveRivals} hiện)
                </span>
              </div>

              {hoverVsSelected !== null && selectedNode ? (
                <div className="border-t border-hairline pt-1.5 text-xs text-ink-secondary">
                  {hoverVsSelected
                    ? `Với ${selectedNode.short_code}: ${hoverVsSelected.wins}T – ${hoverVsSelected.draws}H – ${hoverVsSelected.losses}B (${hoverVsSelected.meetings} trận)`
                    : `Chưa đủ ${minMeetings} trận gặp ${selectedNode.short_code}`}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
        <p className="text-xs text-ink-muted">
          Mẹo bàn phím: nhấn Tab vào khung đồ thị, dùng phím mũi tên ← / → để duyệt từng CLB và nhấn Enter để chọn.
        </p>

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
                {isExpert ? "PageRank" : "Chỉ số vị thế mạng lưới"} {selectedNode.pagerank_alltime.toFixed(3)}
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
                className="inline-flex min-h-[44px] min-w-[44px] md:min-h-[28px] items-center justify-center gap-1 rounded-md border border-positive-border bg-positive-bg px-3 py-1.5 text-xs font-sans font-semibold text-positive-ink hover:opacity-90 cursor-pointer"
              >
                Xem lịch sử {totalSeasons ? `${totalSeasons} mùa` : "nhiều mùa"} <ArrowUpRight size={12} />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
