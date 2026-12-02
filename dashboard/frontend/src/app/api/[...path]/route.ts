import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

const ALLOWED_API_PATHS = new Set<string>([
  "v1/healthz",
  "v1/meta",
  "v1/predict",
  "v1/league/overview",
  "v1/league/eda",
  "v1/club/detail",
  "v1/clubs/compare",
  "v1/evaluation/summary",
  "v1/evaluation/predictions",
  "v1/network/graph",
  "v1/qa/report",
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
  if (!ALLOWED_API_PATHS.has(normalizedPath)) {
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

  try {
    const body =
      request.method === "POST" ? await request.text() : undefined;

    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      signal: request.signal,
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
    console.error("[api-proxy] Upstream request failed:", err);
    return Response.json(
      { detail: "Không thể kết nối Backend FastAPI (:8005). Hãy khởi động backend trước." },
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
