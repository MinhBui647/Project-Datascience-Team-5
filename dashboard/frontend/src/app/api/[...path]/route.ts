import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

const ALLOWED_GET_PATHS = new Set<string>([
  "v1/healthz",
  "v1/meta",
  "v1/data/version",
  "v1/league/overview",
  "v1/league/eda",
  "v1/eda/explorer",
  "v1/eda/diagnostics",
  "v1/eda/features",
  "v1/club/detail",
  "v1/clubs/compare",
  "v1/evaluation/summary",
  "v1/evaluation/deep",
  "v1/evaluation/predictions",
  "v1/tactical/matchup",
  "v1/tactical/league-map",
  "v1/network/graph",
  "v1/network/elo-overlap",
  "v1/qa/report",
  "v1/readiness/summary",
  "v1/readiness/issues",
  "v1/readiness/evidence",
  "v1/system/predictions",
  "v1/system/match-prep",
  "v1/system/season-simulation",
  "v1/system/club-intel",
  "v1/system/track-record",
]);

const ALLOWED_POST_PATHS = new Set<string>([
  "v1/predict",
  "v1/data/refresh",
]);

function resolveBackendBaseUrl(): string {
  return (process.env.API_INTERNAL_URL || "http://127.0.0.1:8005").replace(
    /\/+$/,
    "",
  );
}

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path } = await context.params;
  const normalizedPath = path.join("/");
  const isAllowed =
    request.method === "GET"
      ? ALLOWED_GET_PATHS.has(normalizedPath)
      : request.method === "POST"
        ? ALLOWED_POST_PATHS.has(normalizedPath)
        : false;
  if (!isAllowed) {
    return Response.json(
      { detail: "Yêu cầu API không hợp lệ." },
      { status: 404 },
    );
  }

  const search = request.nextUrl.search;
  const targetUrl = `${resolveBackendBaseUrl()}/api/${normalizedPath}${search}`;

  const headers = new Headers();
  const accept = request.headers.get("accept");
  if (accept) headers.set("accept", accept);
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  const refreshToken = request.headers.get("x-refresh-token");
  if (refreshToken) headers.set("x-refresh-token", refreshToken);

  try {
    let body: string | undefined;
    if (request.method === "POST") {
      const lenHeader = Number(request.headers.get("content-length") ?? "0");
      if (Number.isFinite(lenHeader) && lenHeader > 65_536) {
        return Response.json({ detail: "Payload vượt quá giới hạn 64 KB." }, { status: 413 });
      }
      body = await request.text();
      if (body.length > 65_536) {
        return Response.json({ detail: "Payload vượt quá giới hạn 64 KB." }, { status: 413 });
      }
    }
    const timeoutMs = normalizedPath === "v1/data/refresh" ? 90_000 : 45_000;
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal =
      typeof AbortSignal.any === "function"
        ? AbortSignal.any([request.signal, timeoutSignal])
        : request.signal;

    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      signal,
    });

    const responseHeaders = new Headers();
    for (const key of ["content-type", "cache-control"]) {
      const value = upstream.headers.get(key);
      if (value) responseHeaders.set(key, value);
    }

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch (err) {
    if (err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError")) {
      return Response.json(
        { detail: "Yêu cầu bị hủy hoặc vượt quá thời gian chờ." },
        { status: err.name === "TimeoutError" ? 504 : 499 },
      );
    }
    console.error("[api-proxy] Upstream request failed:", err);
    return Response.json(
      { detail: "Không thể kết nối Backend FastAPI. Hãy khởi động backend trước." },
      { status: 502 },
    );
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, context);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, context);
}
