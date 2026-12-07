import type { NextRequest } from "next/server";

// Proxy riêng cho trang /phan-tich-truoc-tran (TV6). Tách khỏi proxy chung app/api/[...path]
// để không phải sửa danh sách cho phép dùng chung. Chỉ cho phép GET tới 2 endpoint dưới đây.
export const dynamic = "force-dynamic";

const ALLOWED = new Set<string>(["fixtures", "prematch"]);

function backendBaseUrl(): string {
  return (process.env.API_INTERNAL_URL || "http://127.0.0.1:8005").replace(/\/+$/, "");
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path } = await context.params;
  const name = path.join("/");
  if (!ALLOWED.has(name)) {
    return Response.json({ detail: "Yêu cầu API không hợp lệ." }, { status: 404 });
  }
  const target = `${backendBaseUrl()}/api/v1/tv6/${name}${request.nextUrl.search}`;
  try {
    const signal =
      typeof AbortSignal.any === "function"
        ? AbortSignal.any([request.signal, AbortSignal.timeout(45_000)])
        : request.signal;
    const upstream = await fetch(target, {
      headers: { accept: "application/json" },
      cache: "no-store",
      signal,
    });
    const headers = new Headers();
    const contentType = upstream.headers.get("content-type");
    if (contentType) headers.set("content-type", contentType);
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch (err) {
    if (err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError")) {
      return Response.json(
        {
          detail:
            err.name === "TimeoutError"
              ? "Backend phản hồi quá lâu."
              : "Yêu cầu đã bị hủy.",
        },
        { status: err.name === "TimeoutError" ? 504 : 499 },
      );
    }
    return Response.json(
      { detail: "Không thể kết nối Backend FastAPI. Hãy khởi động backend trước." },
      { status: 502 },
    );
  }
}
