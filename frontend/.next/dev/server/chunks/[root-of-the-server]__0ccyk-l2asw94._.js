module.exports = [
"[externals]/crypto [external] (crypto, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("crypto", () => require("crypto"));

module.exports = mod;
}),
"[externals]/next/dist/compiled/@opentelemetry/api [external] (next/dist/compiled/@opentelemetry/api, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/compiled/@opentelemetry/api", () => require("next/dist/compiled/@opentelemetry/api"));

module.exports = mod;
}),
"[externals]/next/dist/compiled/next-server/app-page-turbo.runtime.dev.js [external] (next/dist/compiled/next-server/app-page-turbo.runtime.dev.js, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/compiled/next-server/app-page-turbo.runtime.dev.js", () => require("next/dist/compiled/next-server/app-page-turbo.runtime.dev.js"));

module.exports = mod;
}),
"[externals]/next/dist/compiled/next-server/app-route-turbo.runtime.dev.js [external] (next/dist/compiled/next-server/app-route-turbo.runtime.dev.js, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/compiled/next-server/app-route-turbo.runtime.dev.js", () => require("next/dist/compiled/next-server/app-route-turbo.runtime.dev.js"));

module.exports = mod;
}),
"[externals]/next/dist/server/app-render/work-async-storage.external.js [external] (next/dist/server/app-render/work-async-storage.external.js, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/app-render/work-async-storage.external.js", () => require("next/dist/server/app-render/work-async-storage.external.js"));

module.exports = mod;
}),
"[externals]/next/dist/server/app-render/work-unit-async-storage.external.js [external] (next/dist/server/app-render/work-unit-async-storage.external.js, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/app-render/work-unit-async-storage.external.js", () => require("next/dist/server/app-render/work-unit-async-storage.external.js"));

module.exports = mod;
}),
"[externals]/next/dist/server/runtime-reacts.external.js [external] (next/dist/server/runtime-reacts.external.js, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/server/runtime-reacts.external.js", () => require("next/dist/server/runtime-reacts.external.js"));

module.exports = mod;
}),
"[externals]/next/dist/shared/lib/no-fallback-error.external.js [external] (next/dist/shared/lib/no-fallback-error.external.js, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("next/dist/shared/lib/no-fallback-error.external.js", () => require("next/dist/shared/lib/no-fallback-error.external.js"));

module.exports = mod;
}),
"[externals]/node:stream [external] (node:stream, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("node:stream", () => require("node:stream"));

module.exports = mod;
}),
"[externals]/path [external] (path, cjs)", ((__turbopack_context__, module, exports) => {

var mod = __turbopack_context__.x("path", () => require("path"));

module.exports = mod;
}),
"[project]/frontend/app/api/[...path]/route.ts [app-route] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "DELETE",
    ()=>proxy,
    "GET",
    ()=>proxy,
    "PATCH",
    ()=>proxy,
    "POST",
    ()=>proxy,
    "PUT",
    ()=>proxy,
    "dynamic",
    ()=>dynamic,
    "runtime",
    ()=>runtime
]);
const runtime = "nodejs";
const dynamic = "force-dynamic";
async function proxy(request, { params }) {
    const { path } = await params;
    if (path[0] !== "v1") return Response.json({
        detail: "API route not found."
    }, {
        status: 404
    });
    const destination = new URL("/api/" + path.map(encodeURIComponent).join("/"), process.env.BACKEND_URL || "http://127.0.0.1:8000");
    destination.search = request.nextUrl.search;
    const headers = new Headers();
    for (const key of [
        "content-type",
        "cookie",
        "origin"
    ]){
        const value = request.headers.get(key);
        if (value) headers.set(key, value);
    }
    try {
        const body = request.method === "GET" || request.method === "HEAD" ? undefined : await request.arrayBuffer();
        if (body && body.byteLength > 8 * 1024 * 1024 + 65536) return Response.json({
            detail: "Request exceeds upload limit."
        }, {
            status: 413
        });
        const response = await fetch(destination, {
            method: request.method,
            headers,
            body,
            redirect: "manual",
            cache: "no-store",
            signal: AbortSignal.timeout(60000)
        });
        const responseHeaders = new Headers({
            "Content-Type": response.headers.get("content-type") || "application/json",
            "Cache-Control": "no-store"
        });
        for (const cookie of response.headers.getSetCookie())responseHeaders.append("Set-Cookie", cookie);
        const retry = response.headers.get("retry-after");
        if (retry) responseHeaders.set("Retry-After", retry);
        return new Response(response.body, {
            status: response.status,
            headers: responseHeaders
        });
    } catch  {
        return Response.json({
            detail: "Analysis service unavailable. Please try again."
        }, {
            status: 503
        });
    }
}
;
}),
];

//# sourceMappingURL=%5Broot-of-the-server%5D__0ccyk-l2asw94._.js.map