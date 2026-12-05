import type { BadgeTone } from "@/components/ui/Badge";
import type { PredictResponse } from "@/types/forecast";

export interface MatchReason {
  title: string;
  detail: string;
  favors: "home" | "away" | "even";
}

export interface FantasyTip {
  label: string;
  verdict: string;
  detail: string;
  tone: "positive" | "warning" | "negative" | "info";
}

export interface BriefingBadge {
  label: string;
  tone: BadgeTone;
}

export interface MatchBriefing {
  headline: string;
  favoriteLabel: string;
  reasons: MatchReason[];
  fantasyTips: FantasyTip[];
  over25Badge: BriefingBadge;
  bttsBadge: BriefingBadge;
  homeCsBadge: BriefingBadge;
  awayCsBadge: BriefingBadge;
  riskBadge: BriefingBadge;
  shareText: string;
}

export function buildMatchBriefing(
  data: PredictResponse,
  isExpert: boolean,
): MatchBriefing {
  const hName = data.home_club.team_name;
  const aName = data.away_club.team_name;
  const pH = data.primary_probs.p_home * 100;
  const pD = data.primary_probs.p_draw * 100;
  const pA = data.primary_probs.p_away * 100;
  const top1 = data.top_scores[0]?.score ?? "1-1";
  const top2 = data.top_scores[1]?.score ?? "1-0";

  const margin = Math.abs(pH - pA);
  let favoriteLabel = "Thế trận cân bằng";
  let headline = "";

  if (pD > pH && pD > pA) {
    favoriteLabel = "Dễ chia điểm (Hòa)";
    headline = `Cặp đấu ${hName} vs ${aName} cực kỳ cân tài cân sức — kịch bản Hòa đang nhỉnh hơn (${pD.toFixed(1)}%, Thắng/Thua ${pH.toFixed(0)}%/${pA.toFixed(0)}%). Hai tỷ số khả dĩ nhất là ${top1} hoặc ${top2}.`;
  } else if (margin < 6) {
    favoriteLabel = "Thế trận giằng co";
    headline = `Cặp đấu ${hName} vs ${aName} rất khó lường (${pH.toFixed(0)}% – ${pD.toFixed(0)}% – ${pA.toFixed(0)}%). Hai kịch bản tỷ số khả dĩ nhất là ${top1} hoặc ${top2}.`;
  } else if (pH > pA) {
    const gapText = pH >= 55 ? "vượt trội rõ rệt" : "nhỉnh hơn";
    favoriteLabel = `${hName} nhỉnh hơn`;
    headline = `${hName} ${gapText} với lợi thế sân nhà (${pH.toFixed(1)}% thắng) với khoảng ${data.lam_home.toFixed(2)} bàn dự kiến. Tỷ số khả dĩ nhất là ${top1} hoặc ${top2}.`;
  } else {
    const gapText = pA >= 55 ? "áp đảo dù đá khách" : "nhỉnh hơn dù làm khách";
    favoriteLabel = `${aName} nhỉnh hơn`;
    headline = `${aName} ${gapText} (${pA.toFixed(1)}% thắng, ${data.lam_away.toFixed(2)} bàn dự kiến). Tỷ số khả dĩ nhất là ${top1} hoặc ${top2}.`;
  }

  // Extract Top 3 drivers from pre-match features + EPL home-field advantage
  const byKey = new Map(data.feature_comparison.map((f) => [f.key, f]));
  const statReasons: MatchReason[] = [];

  const elo = byKey.get("elo");
  if (elo && elo.diff !== null) {
    const favors = Math.abs(elo.diff) < 20 ? "even" : elo.diff > 0 ? "home" : "away";
    const leadTeam = elo.diff >= 0 ? hName : aName;
    statReasons.push({
      title: favors === "even" ? "Sức mạnh tổng thể ngang ngửa" : `${leadTeam} trội hơn về sức mạnh nền`,
      detail: isExpert
        ? `Elo ${hName} ${elo.home_value?.toFixed(0) ?? "—"} vs ${aName} ${elo.away_value?.toFixed(0) ?? "—"} (Δ = ${elo.diff > 0 ? "+" : ""}${elo.diff.toFixed(0)}).`
        : `Chỉ số sức mạnh tích lũy: ${hName} ${elo.home_value?.toFixed(0) ?? "—"} điểm so với ${aName} ${elo.away_value?.toFixed(0) ?? "—"} điểm.`,
      favors,
    });
  }

  const pts5 = byKey.get("points5");
  if (pts5 && pts5.diff !== null) {
    const favors = Math.abs(pts5.diff) < 0.25 ? "even" : pts5.diff > 0 ? "home" : "away";
    const leadTeam = pts5.diff >= 0 ? hName : aName;
    statReasons.push({
      title: favors === "even" ? "Phong độ 5 trận gần nhất tương đồng" : `${leadTeam} đạt phong độ 5 trận tốt hơn`,
      detail: `Trung bình 5 trận gần đây: ${hName} kiếm ${pts5.home_value?.toFixed(2) ?? "—"} đ/trận, ${aName} kiếm ${pts5.away_value?.toFixed(2) ?? "—"} đ/trận.`,
      favors,
    });
  }

  const xg5 = byKey.get("xg5");
  const goals5 = byKey.get("goals_for5");
  if (xg5 && xg5.diff !== null) {
    const favors = Math.abs(xg5.diff) < 0.15 ? "even" : xg5.diff > 0 ? "home" : "away";
    const leadTeam = xg5.diff >= 0 ? hName : aName;
    statReasons.push({
      title: favors === "even" ? "Khả năng tạo cơ hội tương đương" : `${leadTeam} tạo cơ hội nguy hiểm hơn`,
      detail: isExpert
        ? `xG trung bình 5 trận: ${hName} ${xg5.home_value?.toFixed(2) ?? "—"} vs ${aName} ${xg5.away_value?.toFixed(2) ?? "—"}.`
        : `Chất lượng cơ hội dứt điểm (5 trận): ${hName} ${xg5.home_value?.toFixed(2) ?? "—"} bàn kỳ vọng vs ${aName} ${xg5.away_value?.toFixed(2) ?? "—"}.`,
      favors,
    });
  } else if (goals5 && goals5.diff !== null) {
    const favors = Math.abs(goals5.diff) < 0.25 ? "even" : goals5.diff > 0 ? "home" : "away";
    const leadTeam = goals5.diff >= 0 ? hName : aName;
    statReasons.push({
      title: favors === "even" ? "Hiệu suất ghi bàn gần đây ngang nhau" : `${leadTeam} ghi bàn ổn định hơn`,
      detail: `Trung bình bàn thắng 5 trận: ${hName} ${goals5.home_value?.toFixed(2) ?? "—"} vs ${aName} ${goals5.away_value?.toFixed(2) ?? "—"} bàn/trận.`,
      favors,
    });
  }

  const homeAdvantageReason: MatchReason = {
    title:
      pH >= pA
        ? `Lợi thế sân nhà của ${hName}`
        : `Yếu tố sân nhà cho ${hName}`,
    detail: isExpert
      ? `Tham số lợi thế sân nhà mặc định (+65 Elo trong mô hình) được cộng thêm cho ${hName} khi tính xác suất thắng và kỳ vọng ghi bàn.`
      : `Thi đấu tại sân nhà mang lại tham số lợi thế sân nhà mặc định (+65 Elo trong mô hình) cho ${hName}.`,
    favors: "home",
  };

  const homeStatCount = statReasons.filter((r) => r.favors === "home").length;
  let reasons: MatchReason[];
  if (pH >= pA && homeStatCount < 2) {
    reasons = [homeAdvantageReason, ...statReasons].slice(0, 3);
  } else if (statReasons.length < 3) {
    reasons = [...statReasons, homeAdvantageReason].slice(0, 3);
  } else {
    reasons = statReasons.slice(0, 3);
  }

  // Fantasy & Fan Practical Tips + Compact Badges
  const over25 = data.derived_markets.over_2_5 * 100;
  const btts = data.derived_markets.btts * 100;
  const homeCs = data.derived_markets.home_clean_sheet * 100;
  const awayCs = data.derived_markets.away_clean_sheet * 100;
  const bestCsTeam = homeCs >= awayCs ? hName : aName;
  const bestCsPct = Math.max(homeCs, awayCs);

  const sortedProbs = [pH, pD, pA].sort((a, b) => b - a);
  const topGap = (sortedProbs[0] ?? 0) - (sortedProbs[1] ?? 0);

  const over25Badge: BriefingBadge =
    over25 >= 55
      ? { label: "Dễ ≥ 3 bàn", tone: "positive" }
      : over25 <= 42
        ? { label: "Ít bàn", tone: "warning" }
        : { label: "Mức vừa", tone: "info" };

  const bttsBadge: BriefingBadge =
    btts >= 55
      ? { label: "Dễ cùng ghi", tone: "positive" }
      : btts <= 42
        ? { label: "Khó cùng ghi", tone: "warning" }
        : { label: "Cân bằng", tone: "info" };

  const homeCsBadge: BriefingBadge =
    homeCs >= 38
      ? { label: "FPL sáng", tone: "positive" }
      : homeCs >= 25
        ? { label: "Khá ổn", tone: "neutral" }
        : { label: "Dễ thủng", tone: "warning" };

  const awayCsBadge: BriefingBadge =
    awayCs >= 38
      ? { label: "FPL sáng", tone: "positive" }
      : awayCs >= 25
        ? { label: "Khá ổn", tone: "neutral" }
        : { label: "Dễ thủng", tone: "warning" };

  const riskBadge: BriefingBadge =
    topGap >= 20
      ? { label: "Ưu thế rõ rệt", tone: "positive" }
      : topGap >= 8
        ? { label: "Có rủi ro hòa/lật", tone: "warning" }
        : { label: "Biến động rất cao", tone: "negative" };

  const fantasyTips: FantasyTip[] = [
    {
      label: "Kịch bản bàn thắng",
      verdict: over25 >= 55 ? "Dễ có nhiều bàn (≥ 3 bàn)" : over25 <= 42 ? "Thiên về chặt chẽ" : "Mức trung bình",
      detail: `${over25.toFixed(0)}% khả năng có từ 3 bàn trở lên (tổng bàn dự kiến ${(data.lam_home + data.lam_away).toFixed(2)}).`,
      tone: over25 >= 55 ? "positive" : over25 <= 42 ? "warning" : "info",
    },
    {
      label: "Sạch lưới (Clean Sheet)",
      verdict: `${bestCsTeam} sáng hơn (${bestCsPct.toFixed(0)}%)`,
      detail: `Cơ hội giữ sạch lưới: ${hName} ${homeCs.toFixed(0)}% · ${aName} ${awayCs.toFixed(0)}%.`,
      tone: bestCsPct >= 38 ? "positive" : "warning",
    },
    {
      label: "Độ an toàn / Rủi ro",
      verdict: riskBadge.label,
      detail: topGap >= 20
        ? "Chênh lệch xác suất rõ rệt, phù hợp tin tưởng đội mạnh."
        : "Khoảng cách giữa các kịch bản hẹp — dễ xuất hiện tỷ số hòa hoặc bất ngờ.",
      tone: topGap >= 20 ? "positive" : topGap >= 8 ? "warning" : "negative",
    },
  ];

  const modeTag = data.what_if_active
    ? "[Giả lập What-If]"
    : data.prediction_mode === "pre_match_replay"
      ? `[Replay ${data.snapshot_date ?? ""}]`
      : `[Live · ${data.snapshot_date ?? "mới nhất"}]`;

  const shareText = [
    `[Nhận định EPL · ${data.season}] ${modeTag} ${hName} vs ${aName}`,
    `• Xác suất Thắng / Hòa / Thua: ${pH.toFixed(1)}% / ${pD.toFixed(1)}% / ${pA.toFixed(1)}%`,
    `• Bàn thắng dự kiến: ${hName} ${data.lam_home.toFixed(2)} – ${data.lam_away.toFixed(2)} ${aName} | Tỷ số khả dĩ: ${top1}, ${top2}`,
    `• Kết luận: ${headline}`,
    `• Điểm nhấn: ${reasons.map((r) => r.title).join("; ")}`,
    `• Gợi ý Fan/FPL: ${fantasyTips[0]?.verdict} (${over25.toFixed(0)}% ≥ 3 bàn) · CS sáng nhất: ${bestCsTeam} (${bestCsPct.toFixed(0)}%)`,
  ].join("\n");

  return {
    headline,
    favoriteLabel,
    reasons,
    fantasyTips,
    over25Badge,
    bttsBadge,
    homeCsBadge,
    awayCsBadge,
    riskBadge,
    shareText,
  };
}

const QA_LABEL_MAP: Record<string, string> = {
  "match_id unique": "Mã trận đấu (match_id) là duy nhất",
  "(season, home, away) unique": "Không trùng cặp đấu trong cùng một mùa giải",
  "home team != away team": "Đội chủ nhà luôn khác đội khách",
  "club_id known in club mappings": "100% mã CLB nằm trong danh mục chuẩn 46 đội",
  "team names filled": "Đầy đủ tên đội bóng ở mọi trận đấu",
  "league = Premier League": "Đúng giải đấu Ngoại Hạng Anh",
  "date is YYYY-MM-DD": "Định dạng ngày thi đấu chuẩn YYYY-MM-DD",
  "kickoff_time is HH:MM": "Định dạng giờ bóng lăn chuẩn HH:MM",
  "status in {played, upcoming}": "Trạng thái trận đấu hợp lệ (đã đá / sắp đá)",
  "played matches have a score": "Mọi trận đã đá đều có tỷ số hợp lệ",
};

export interface FormattedQaCheck {
  title: string;
  summary: string;
  rawDetail: string | null;
}

export function formatQaCheck(name: string, detail: string): FormattedQaCheck {
  const title = QA_LABEL_MAP[name] ?? name;
  const trimmed = detail.trim();

  if (!trimmed || trimmed === "[]" || trimmed === "{}" || trimmed === "0") {
    return {
      title,
      summary: "Hợp lệ — không ghi nhận ngoại lệ",
      rawDetail: null,
    };
  }

  if (/^0\s+/.test(trimmed)) {
    return {
      title,
      summary: "Hợp lệ — 0 bản ghi lỗi",
      rawDetail: trimmed,
    };
  }

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    const countMatches = trimmed.match(/:/g)?.length ?? (trimmed.match(/,/g)?.length ?? 0) + 1;
    return {
      title,
      summary: `Đã ghi nhận ${countMatches} mốc ngoại lệ được kiểm soát`,
      rawDetail: trimmed,
    };
  }

  return {
    title,
    summary: trimmed,
    rawDetail: null,
  };
}
