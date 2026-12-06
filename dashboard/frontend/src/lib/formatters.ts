/**
 * Shared UI/UX formatters for EPL Forecast Lab (`M1`–`M5`).
 * Enforces anti-betting terminology in BOTH modes and plain Vietnamese labels in `Phổ thông` (`!isExpert`).
 */

const MODEL_NAME_EXPERT: Record<string, string> = {
  "final_models.joblib": "final_models.joblib (Suy luận tương tác)",
  bookmaker: "Tỷ lệ tham chiếu thị trường",
  "bookmaker_baseline": "Tỷ lệ tham chiếu thị trường",
  "market_implied": "Tỷ lệ tham chiếu thị trường",
};

const MODEL_NAME_CASUAL: Record<string, string> = {
  "final_models.joblib": "Bộ mô hình tương tác",
  "4a_m3": "Dự báo chính thức (Hệ thống tổng hợp)",
  "4a · m3": "Dự báo chính thức (Hệ thống tổng hợp)",
  m3: "Mô hình chính (Tổng hợp)",
  m2: "Mô hình Poisson + Dixon-Coles",
  m1: "Mô hình thống kê mở rộng",
  m0: "Mốc cơ sở (Elo)",
  poisson_dixon_coles: "Mô hình tỷ số Poisson",
  catboost: "Mô hình cây tăng cường (CatBoost)",
  hgb: "Mô hình phân loại đa yếu tố",
  logistic_regression: "Mô hình hồi quy xác suất",
  bookmaker: "Tỷ lệ tham chiếu thị trường",
  "bookmaker_baseline": "Tỷ lệ tham chiếu thị trường",
  "market_implied": "Tỷ lệ tham chiếu thị trường",
};

export function formatModelDisplayName(
  rawName: string | null | undefined,
  isExpert: boolean,
): string {
  if (!rawName) return isExpert ? "N/A" : "Mô hình dự đoán";
  const trimmed = rawName.trim();
  const key = trimmed.toLowerCase();

  // Always neutralize betting terminology in both modes
  if (key.includes("bookmaker") || key.includes("nhà cái") || key.includes("kèo")) {
    return trimmed
      .replace(/bookmaker/gi, "Tỷ lệ tham chiếu thị trường")
      .replace(/nhà cái/gi, "thị trường tham chiếu")
      .replace(/kèo/gi, "tỷ lệ");
  }

  if (isExpert) {
    return MODEL_NAME_EXPERT[key] ?? trimmed;
  }

  if (MODEL_NAME_CASUAL[key]) return MODEL_NAME_CASUAL[key]!;
  if (key.includes("final_models.joblib")) return "Bộ mô hình tương tác";
  if (key.includes("4a") && key.includes("m3")) return "Dự báo chính thức (Hệ thống tổng hợp)";
  if (key.includes("catboost")) return "Mô hình tổng hợp nâng cao";
  if (key.includes("hgb")) return "Mô hình cây quyết định";
  if (key.includes("dixon")) return "Mô hình phân phối tỷ số";
  if (key.includes("elo")) return "Mốc sức mạnh Elo";
  return sanitizeAudienceText(trimmed, false);
}

export function formatVerdictLabel(
  verdict: string | null | undefined,
  isExpert: boolean,
): string {
  if (!verdict) return isExpert ? "N/A" : "Đang kiểm tra";
  const raw = verdict.trim();
  if (isExpert) return raw;

  const upper = raw.toUpperCase();
  if (upper === "PASS_WITH_WARNINGS" || upper.includes("WARN") || upper.includes("CONDITIONAL")) {
    return "Đạt chuẩn · Có lưu ý nhỏ";
  }
  if (upper === "PASS" || upper === "READY" || upper === "OK") {
    return "Đạt chuẩn";
  }
  if (upper.includes("FAIL") || upper.includes("BLOCK")) {
    return "Chưa đạt chuẩn";
  }
  return sanitizeAudienceText(raw, false);
}

const METRIC_CASUAL_MAP: Record<string, string> = {
  log_loss: "Độ chính xác xác suất (thấp = tốt)",
  logloss: "Độ chính xác xác suất (thấp = tốt)",
  ll: "Độ chính xác xác suất",
  rps: "Sai số xếp hạng kết quả (thấp = tốt)",
  brier: "Độ lệch xác suất (thấp = tốt)",
  ece: "Sai lệch độ tự tin",
  macro_f1: "Điểm cân bằng 3 kết quả",
  f1: "Cân bằng 3 kết quả",
  rmse: "Độ lệch bình phương bàn thắng",
  mae: "Sai số bàn thắng trung bình",
  draw_rec: "Tỷ lệ bắt đúng trận Hòa",
  draw_recall: "Tỷ lệ bắt đúng trận Hòa",
  "rec d": "Bắt đúng Hòa",
  out_of_sample_holdout: "Kiểm định ngoài mẫu",
  "out-of-sample holdout": "Kiểm định ngoài mẫu",
  paired_bootstrap: "Kiểm định ghép cặp",
  "paired bootstrap": "Kiểm định ghép cặp",
  lead_hold_pct: "Tỷ lệ giữ lợi thế",
  comeback_pct: "Tỷ lệ ngược dòng",
  w_draw: "Điều chỉnh trận Hòa",
  "w_draw*": "Tối ưu nhận diện trận Hòa",
  "t*": "Hiệu chỉnh độ tự tin xác suất",
  argmax: "Chọn kết quả cao nhất",
  coverage: "Tỷ lệ phủ",
  acc: "Tỷ lệ đoán đúng",
};

const METRIC_EXPERT_MAP: Record<string, string> = {
  log_loss: "Log Loss",
  logloss: "Log Loss",
  ll: "LL",
  rps: "RPS",
  brier: "Brier Score",
  ece: "ECE",
  macro_f1: "Macro-F1",
  rmse: "RMSE",
  mae: "MAE",
  draw_rec: "Draw Rec",
  draw_recall: "Draw Recall",
  out_of_sample_holdout: "Out-of-Sample Holdout",
  paired_bootstrap: "Paired Bootstrap",
  lead_hold_pct: "Tỷ lệ giữ lợi thế",
  comeback_pct: "Tỷ lệ ngược dòng",
};

export function formatMetricLabel(
  metricKey: string,
  isExpert: boolean,
): string {
  const trimmed = metricKey.trim();
  const key = trimmed.toLowerCase();
  if (isExpert) {
    return METRIC_EXPERT_MAP[key] ?? trimmed;
  }
  return METRIC_CASUAL_MAP[key] ?? sanitizeAudienceText(trimmed, false);
}

/**
 * Strips betting language in BOTH modes and replaces raw ML/code tokens in Phổ thông mode.
 */
export function sanitizeAudienceText(text: string, isExpert: boolean): string {
  let out = text
    .replace(/Phân bổ xác suất 3 cửa \(H \/ D \/ A\)/gi, "Xác suất 3 kết quả (Chủ thắng / Hòa / Khách thắng)")
    .replace(/3 cửa \(H \/ D \/ A\)/gi, "3 kết quả (Chủ thắng / Hòa / Khách thắng)")
    .replace(/3 cửa H \/ D \/ A/gi, "3 kết quả (Chủ thắng / Hòa / Khách thắng)")
    .replace(/chưa đạt ngưỡng chắc tay( của hệ thống)?/gi, "chưa có kết quả vượt trội rõ rệt")
    .replace(/chắc tay/gi, "vượt trội rõ rệt")
    .replace(/đội cửa trên/gi, "đội được đánh giá cao hơn")
    .replace(/cửa trên/gi, "đội được đánh giá cao hơn")
    .replace(/Bookmaker/gi, "Tỷ lệ tham chiếu thị trường")
    .replace(/\bnhà cái\b/gi, "thị trường tham chiếu")
    .replace(/\bcá cược\b/gi, "dự báo")
    .replace(/\bBookie\b/gi, "Thị trường tham chiếu")
    .replace(/\blead_hold_pct\b/g, "Tỷ lệ giữ lợi thế")
    .replace(/\bcomeback_pct\b/g, "Tỷ lệ ngược dòng");

  if (!isExpert) {
    out = out
      .replace(/\bfinal_models\.joblib\b/g, "Bộ mô hình tương tác")
      .replace(/\bOut-of-Sample Holdout\b/gi, "Kiểm định ngoài mẫu")
      .replace(/\bHoldout\b/gi, "Kiểm định ngoài mẫu")
      .replace(/\bPaired Bootstrap\b/gi, "Kiểm định ghép cặp")
      .replace(/\bMacro-F1\b/gi, "Điểm cân bằng 3 kết quả")
      .replace(/\bLog Loss\b/gi, "Độ chính xác xác suất (thấp = tốt)")
      .replace(/\bDraw Rec\b/gi, "Tỷ lệ bắt đúng trận Hòa")
      .replace(/\bAccuracy\b/gi, "Tỷ lệ đoán đúng")
      .replace(/\bAcc\s*=/gi, "Tỷ lệ đoán đúng =")
      .replace(/\bRMSE\b/g, "Độ lệch bình phương bàn thắng")
      .replace(/\bMAE\b/g, "Sai số bàn thắng trung bình")
      .replace(/\bECE\b/g, "Sai lệch độ tự tin")
      .replace(/\bRPS\b/g, "Sai số xếp hạng kết quả")
      .replace(/\bBrier Score\b/gi, "Độ lệch xác suất")
      .replace(/\bBrier\b/gi, "Độ lệch xác suất")
      .replace(/\bPASS_WITH_WARNINGS\b/g, "Đạt chuẩn · Có lưu ý nhỏ");
  }

  return out;
}

/**
 * Formats an ISO date ("YYYY-MM-DD" or ISO timestamp) to Vietnamese "DD/MM/YYYY".
 */
export function formatDateVi(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const match = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Computes integer day difference `(laterIso - earlierIso)` in UTC days.
 */
export function computeDateLagDays(
  earlierIso: string | null | undefined,
  laterIso: string | null | undefined,
): number {
  if (!earlierIso || !laterIso) return 0;
  const m1 = earlierIso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  const m2 = laterIso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m1 || !m2) return 0;
  const t1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const t2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  return Math.round((t2 - t1) / 86_400_000);
}

/**
 * Formats a percentage value (already on 0..100 scale) consistently to 1 decimal place.
 */
export function formatPct1(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  return `${val.toFixed(1)}%`;
}
