import { describe, it, expect, vi, afterEach } from "vitest";
import { api, riskLabel } from "../lib/api";
import { isKnownRoute } from "../lib/routes";
afterEach(() => vi.unstubAllGlobals());
describe("API boundary", () => {
  it("recognizes product routes without swallowing unknown URLs", () => {
    expect(isKnownRoute("/admin/settings")).toBe(true);
    expect(isKnownRoute("/dashboard/history/uuid")).toBe(true);
    expect(isKnownRoute("/admin/unknown")).toBe(false);
  });
  it("preserves unavailable statuses", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ providers: [{ status: "unavailable" }] }),
          ),
        ),
    );
    const result = await api<{ providers: { status: string }[] }>("/scans/url");
    expect(result.providers[0].status).toBe("unavailable");
  });
  it("reports server validation errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            detail: [{ loc: ["body", "url"], msg: "Invalid URL" }],
          }),
          { status: 422 },
        ),
      ),
    );
    await expect(api("/scans/url")).rejects.toThrow("url: Invalid URL");
  });
  it("handles malformed server responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("not json", { status: 502 })),
    );
    await expect(api("/health")).rejects.toThrow("unreadable");
  });
  it("sends same-origin credentials and no-store", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetcher);
    await api("/auth/me");
    expect(fetcher.mock.calls[0][1]).toMatchObject({
      credentials: "same-origin",
      cache: "no-store",
    });
  });
  it("does not claim low risk is safe", () => {
    expect(riskLabel("low")).toContain("no obvious threats");
    expect(riskLabel("high")).toBe("High risk");
  });
});
