import { apiErrorDetailMessage } from "@/lib/apiErrors";
import type { Tv6FixturesResponse, Tv6PrematchResponse } from "@/types/tv6";

export class Tv6ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "Tv6ApiError";
    this.status = status;
  }
}

async function tv6Fetch<T>(path: string): Promise<T> {
  const res = await fetch(`/api/tv6/${path}`, { cache: "no-store" });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { detail?: unknown };
      detail = apiErrorDetailMessage(body?.detail) ?? detail;
    } catch {
      // giữ thông báo theo mã lỗi
    }
    throw new Tv6ApiError(detail, res.status);
  }
  return (await res.json()) as T;
}

export interface Tv6PrematchQuery {
  matchId?: string | null;
  home?: string | null;
  away?: string | null;
}

export const tv6Api = {
  getFixtures: () => tv6Fetch<Tv6FixturesResponse>("fixtures"),
  getPrematch: ({ matchId, home, away }: Tv6PrematchQuery) => {
    const q = new URLSearchParams();
    if (matchId) q.set("match_id", matchId);
    else {
      if (home) q.set("home", home);
      if (away) q.set("away", away);
    }
    return tv6Fetch<Tv6PrematchResponse>(`prematch?${q.toString()}`);
  },
};
