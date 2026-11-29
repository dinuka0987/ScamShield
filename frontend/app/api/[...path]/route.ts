import { NextRequest } from "next/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function proxy(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  if (path[0] !== "v1")
    return Response.json({ detail: "API route not found." }, { status: 404 });
  const destination = new URL(
    "/api/" + path.map(encodeURIComponent).join("/"),
    process.env.BACKEND_URL || "http://127.0.0.1:8000",
  );
  destination.search = request.nextUrl.search;
  const headers = new Headers();
  for (const key of ["content-type", "cookie", "origin"]) {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  }
  try {
    const body =
      request.method === "GET" || request.method === "HEAD"
        ? undefined
        : await request.arrayBuffer();
    if (body && body.byteLength > 8 * 1024 * 1024 + 65536)
      return Response.json(
        { detail: "Request exceeds upload limit." },
        { status: 413 },
      );
    const response = await fetch(destination, {
      method: request.method,
      headers,
      body,
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(60000),
    });
    const responseHeaders = new Headers({
      "Content-Type":
        response.headers.get("content-type") || "application/json",
      "Cache-Control": "no-store",
    });
    for (const cookie of response.headers.getSetCookie())
      responseHeaders.append("Set-Cookie", cookie);
    const retry = response.headers.get("retry-after");
    if (retry) responseHeaders.set("Retry-After", retry);
    return new Response(response.body, {
      status: response.status,
      headers: responseHeaders,
    });
  } catch {
    return Response.json(
      { detail: "Analysis service unavailable. Please try again." },
      { status: 503 },
    );
  }
}
export {
  proxy as GET,
  proxy as POST,
  proxy as PATCH,
  proxy as PUT,
  proxy as DELETE,
};
