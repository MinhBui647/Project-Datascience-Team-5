"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { getLabPalette } from "@/components/charts/chartTheme";
import { Badge } from "@/components/ui/Badge";
import { ClubCrest } from "@/components/ui/ClubCrest";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { TermHelp } from "@/components/ui/TermHelp";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { NetworkEdge, NetworkNode } from "@/types/forecast";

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
}

const COMM_LABELS: Record<number, string> = {
  0: "Đá lâu năm",
  1: "Hay lên xuống hạng",
  2: "Ít mùa giải",
};

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function nodeRadius(pr: number): number {
  return clamp(5.5 + pr * 4.5, 6.5, 17);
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
  const padX = Math.min(72, Math.max(46, width * 0.1));
  const padY = 38;

  if (layout === "circular") {
    const sorted = [...activeNodes].sort(
      (a, b) => a.community - b.community || b.pagerank_alltime - a.pagerank_alltime,
    );
    const radius = Math.max(84, Math.min(width - padX * 2, height - padY * 2) * 0.42);
    sorted.forEach((n, idx) => {
      const ang = -Math.PI / 2 + (idx / Math.max(1, sorted.length)) * Math.PI * 2;
      targets.set(n.club_id, {
        x: cx + Math.cos(ang) * radius,
        y: cy + Math.sin(ang) * radius,
        ang,
        r: nodeRadius(n.pagerank_alltime),
      });
    });
    return targets;
  }

  if (layout === "focus") {
    const centerNode = nodeById.get(focusCenterId) ?? activeNodes[0];
    if (!centerNode) return targets;
    targets.set(centerNode.club_id, { x: cx, y: cy, ang: 0, r: 19 });

    const rivals = [...(adj.get(centerNode.club_id) ?? [])]
      .sort((a, b) => b.meetings - a.meetings)
      .map((item) => ({ node: nodeById.get(item.id), meetings: item.meetings }))
      .filter((item): item is { node: NetworkNode; meetings: number } => Boolean(item.node));

    const innerCount = Math.min(rivals.length, 10);
    const maxRy = Math.max(60, height / 2 - padY - 12);
    const innerRy = maxRy * 0.56;
    const outerRy = maxRy * 0.94;
    const aspectX = width > 560 ? 1.24 : 1.04;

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
        r: clamp(5 + item.node.pagerank_alltime * 3.4, 6.5, 14),
      });
    });
    return targets;
  }

  // Deterministic, collision-free Force layout
  const pos = new Map<string, { x: number; y: number; r: number }>();
  const sorted = [...activeNodes].sort((a, b) => b.pagerank_alltime - a.pagerank_alltime);
  sorted.forEach((n, idx) => {
    const ang = idx * 2.39996;
    const dist = 18 + Math.sqrt(idx + 1) * 26;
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
        let force = 1650 / (d * d);
        if (d < minSep) force += (minSep - d) * 0.58;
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
      const ideal = Math.max(66, 140 - e.meetings * 1.15);
      const pull = (d - ideal) * 0.013;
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
      d.dx += (cx - p.x) * 0.04;
      d.dy += (cy - p.y) * 0.05;
      p.x = clamp(p.x + clamp(d.dx, -14, 14) * cool, padX, width - padX);
      p.y = clamp(p.y + clamp(d.dy, -14, 14) * cool, padY, height - padY);
    }
  }

  for (let pass = 0; pass < 26; pass++) {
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
  minMeetings,
  onChangeMinMeetings,
  theme,
  audienceMode,
  onInspectClubHistory,
}: {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  minMeetings: number;
  onChangeMinMeetings: (v: number) => void;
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
    height: 440,
  });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animMapRef = useRef<Map<string, NodeAnimState>>(new Map());
  const animFrameRef = useRef<number | null>(null);

  const commColors = useMemo(
    () => [palette.emerald, palette.violet, palette.amber] as const,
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
      listA.push({ id: e.target, meetings: e.meetings });
      map.set(e.source, listA);

      const listB = map.get(e.target) ?? [];
      listB.push({ id: e.source, meetings: e.meetings });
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

    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const posMap = animMapRef.current;
    const focusId = hoveredNodeId ?? effectiveSelectedId;
    const focusNeighbors = new Set((adj.get(focusId) ?? []).map((x) => x.id));

    // Draw edges
    for (const e of activeEdges) {
      const pa = posMap.get(e.source);
      const pb = posMap.get(e.target);
      if (!pa || !pb || pa.alpha < 0.05 || pb.alpha < 0.05) continue;
      if (layout === "focus" && e.source !== effectiveSelectedId && e.target !== effectiveSelectedId) continue;

      const isHighlighted = e.source === focusId || e.target === focusId;
      const baseOpacity = theme === "dark" ? 0.16 : 0.22;
      ctx.save();
      ctx.globalAlpha = Math.min(pa.alpha, pb.alpha) * (isHighlighted ? 0.72 : baseOpacity);
      ctx.strokeStyle = isHighlighted
        ? palette.emerald
        : theme === "dark"
          ? palette.borderStrong
          : "#94A3B8";
      ctx.lineWidth = isHighlighted ? clamp(e.meetings / 14, 1.3, 3.2) : 0.9;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
      ctx.restore();
    }

    // Draw nodes sorted by highlight priority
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

      ctx.save();
      ctx.globalAlpha = p.alpha * (dimmed ? 0.25 : 1);
      ctx.fillStyle = commColors[n.community] ?? palette.emerald;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = isSel || isHover ? 2.6 : 1.25;
      ctx.strokeStyle = isSel || isHover ? palette.textPrimary : palette.surface;
      ctx.stroke();
      ctx.restore();
    }

    // Draw collision-free labels
    const labelBoxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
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
      const shouldLabel =
        isFocus ||
        layout === "circular" ||
        layout === "focus" ||
        n.pagerank_alltime >= 1.3;
      if (!shouldLabel) continue;

      const labelText =
        isFocus ||
        layout === "focus" ||
        n.pagerank_alltime >= 1.75
          ? n.team
          : n.short_code;

      ctx.font = isFocus
        ? '700 12px "Inter", -apple-system, BlinkMacSystemFont, sans-serif'
        : '600 11.5px "Inter", -apple-system, BlinkMacSystemFont, sans-serif';
      const tw = ctx.measureText(labelText).width;
      const th = 14;

      let lx = p.x;
      let ly = p.y - p.r - 6;
      let align: CanvasTextAlign = "center";

      if (layout === "circular") {
        const cos = Math.cos(p.ang);
        const sin = Math.sin(p.ang);
        lx = p.x + cos * (p.r + 6);
        ly = p.y + sin * (p.r + 8) + 4;
        align = cos > 0.2 ? "left" : cos < -0.2 ? "right" : "center";
      }

      const boxX = align === "center" ? lx - tw / 2 : align === "left" ? lx : lx - tw;
      const box = { x1: boxX - 4, y1: ly - th + 2, x2: boxX + tw + 4, y2: ly + 4 };
      if (!isFocus && (box.x1 < 6 || box.x2 > w - 6 || box.y1 < 6 || box.y2 > h - 6)) {
        continue;
      }
      const overlaps =
        !isFocus &&
        labelBoxes.some(
          (b) => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2),
        );
      if (overlaps) continue;
      labelBoxes.push(box);

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.textAlign = align;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = palette.surface;
      ctx.strokeText(labelText, lx, ly);
      ctx.fillStyle = isFocus ? palette.textPrimary : palette.textSecondary;
      ctx.fillText(labelText, lx, ly);
      ctx.restore();
    }
  }, [
    nodes,
    activeEdges,
    adj,
    layout,
    effectiveSelectedId,
    hoveredNodeId,
    palette,
    commColors,
    theme,
    stageSize.width,
    stageSize.height,
  ]);

  const drawCanvasRef = useRef(drawCanvas);
  useEffect(() => {
    drawCanvasRef.current = drawCanvas;
  }, [drawCanvas]);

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

  // Compute target positions whenever graph topology, layout, focus center, or container size changes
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
      const startAlpha = cur ? cur.alpha : (tgt ? 0 : 0);
      const startR = cur ? cur.r : (tgt?.r ?? 8);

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
        tr: tgt ? tgt.r : 6,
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
      if (d <= p.r + 8 && d < bestDist) {
        bestId = id;
        bestDist = d;
      }
    }
    return bestId;
  }, []);

  const hiddenCount = nodes.length - activeNodes.length;
  const shownEdgesCount =
    layout === "focus"
      ? (adj.get(effectiveSelectedId)?.length ?? 0)
      : activeEdges.length;

  const infoRivalsCount = infoNode ? (adj.get(infoNode.club_id)?.length ?? 0) : 0;
  const hoverVsSelectedMeetings = useMemo(() => {
    if (!hoveredNodeId || hoveredNodeId === effectiveSelectedId) return null;
    return (
      adj.get(hoveredNodeId)?.find((x) => x.id === effectiveSelectedId)?.meetings ?? 0
    );
  }, [hoveredNodeId, effectiveSelectedId, adj]);

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title flex items-center gap-1.5">
            <span>
              {isExpert
                ? "Đồ thị đối đầu 46 CLB (Louvain & PageRank)"
                : "Mạng lưới đối đầu 46 CLB (27 mùa)"}
            </span>
            <TermHelp term="network" />
          </h3>
          <p className="dash-card-subtitle">
            {isExpert
              ? `Kích thước nút theo PageRank · Tự ẩn các đội có ít hơn ${minMeetings} trận đối đầu`
              : `Hiển thị các cặp gặp nhau từ ${minMeetings} trận trở lên · Bấm vào một đội để xem đối thủ`}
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
              max={46}
              step={2}
              value={minMeetings}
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

      <div className="dash-card-body space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <div className="flex flex-wrap items-center gap-4">
            {[0, 1, 2].map((cid) => (
              <span key={cid} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: commColors[cid] }}
                />
                <span>
                  {isExpert ? `Cụm Louvain ${cid}` : (COMM_LABELS[cid] ?? `Nhóm ${cid}`)}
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

        <div
          ref={stageRef}
          className="relative w-full h-[440px] rounded-xl border border-hairline bg-subtle/25 overflow-hidden"
        >
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="Đồ thị mạng lưới đối đầu 46 CLB"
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

          {infoNode ? (
            <div className="pointer-events-none absolute top-3 left-3 rounded-lg border border-hairline bg-surface/90 backdrop-blur-sm px-3 py-1.5 text-xs shadow-sm max-w-[calc(100%-24px)]">
              <span className="font-bold text-ink">{infoNode.team}</span>{" "}
              <span className="font-mono text-ink-muted">
                · {isExpert ? "PR" : "Điểm đối đầu"} {infoNode.pagerank_alltime.toFixed(2)} ·{" "}
                {infoNode.seasons_in_league} mùa · {infoRivalsCount} đối thủ
                {hoverVsSelectedMeetings !== null && selectedNode
                  ? hoverVsSelectedMeetings > 0
                    ? ` · Gặp ${selectedNode.short_code}: ${hoverVsSelectedMeetings} trận`
                    : ` · Chưa đạt ${minMeetings} trận với ${selectedNode.short_code}`
                  : ""}
              </span>
            </div>
          ) : null}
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
                  {COMM_LABELS[selectedNode.community]} · {selectedNode.first_season} →{" "}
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
                Xem lịch sử 27 mùa <ArrowUpRight size={11} />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
