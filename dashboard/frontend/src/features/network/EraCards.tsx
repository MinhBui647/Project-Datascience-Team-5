"use client";

import { getLabPalette } from "@/components/charts/chartTheme";
import { ClubCrest } from "@/components/ui/ClubCrest";
import type { AudienceMode } from "@/stores/useDashboardStore";
import type { NetworkCommunity, NetworkNode } from "@/types/forecast";

const MAX_CRESTS = 14;

export function EraCards({
  communities,
  nodes,
  modularity,
  theme,
  audienceMode,
}: {
  communities: NetworkCommunity[];
  nodes: NetworkNode[];
  modularity: number;
  theme: "dark" | "light";
  audienceMode: AudienceMode;
}) {
  const palette = getLabPalette(theme);
  // Same colour order as the network graph's community rings
  const colors = [palette.emerald, palette.violet, palette.amber];
  const isExpert = audienceMode === "expert";
  if (communities.length === 0) return null;

  return (
    <div className="dash-card">
      <div className="dash-card-header">
        <div>
          <h3 className="dash-card-title">Các giai đoạn trong mạng lưới</h3>
          <p className="dash-card-subtitle">
            {isExpert
              ? `${communities.length} cộng đồng Louvain · modularity ${modularity.toFixed(3)}`
              : `${communities.length} nhóm CLB có tần suất đối đầu với nhau cao hơn mức thông thường`}{" "}
            · màu tương ứng với viền biểu tượng trên đồ thị
          </p>
        </div>
      </div>
      <div className="dash-card-body space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {communities.map((c) => {
            const members = nodes
              .filter((n) => n.community === c.id)
              .sort((a, b) => b.seasons_in_league - a.seasons_in_league);
            const color = colors[c.id] ?? palette.neutral;
            return (
              <div
                key={c.id}
                className="rounded-xl border border-hairline bg-subtle/60 p-3 space-y-2"
                style={{ borderTopColor: color, borderTopWidth: 3 }}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <div className="text-xs font-semibold text-ink">{c.label}</div>
                  <div className="font-mono text-xs text-ink-muted">{c.size} CLB</div>
                </div>
                <div className="text-xs text-ink-muted">
                  Trung vị số mùa tham dự: {c.median_seasons} mùa
                </div>
                <div className="flex flex-wrap gap-1">
                  {members.slice(0, MAX_CRESTS).map((n) => (
                    <span key={n.club_id} title={`${n.team} · ${n.seasons_in_league} mùa`}>
                      <ClubCrest teamName={n.team} size="xs" />
                    </span>
                  ))}
                  {members.length > MAX_CRESTS ? (
                    <span className="text-xs text-ink-muted self-center">+{members.length - MAX_CRESTS}</span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
        <p className="text-sm text-ink-secondary leading-relaxed max-w-[68ch]">
          Các nhóm không được phân theo lối chơi hay khu vực địa lý mà theo{" "}
          <strong className="text-ink">thời gian tham dự</strong>: hai đội chỉ đối đầu khi cùng thi đấu ở Ngoại hạng Anh,
          nên các đội cùng giai đoạn có xu hướng liên kết chặt với nhau.
          {modularity < 0.3 ? " Ranh giới giữa các nhóm cũng không rõ nét, do phần lớn các cặp CLB đã từng đối đầu." : ""}
        </p>
      </div>
    </div>
  );
}
