import React from "react";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { Scanner } from "../components/scan";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("requires separate external consent and does not save guest content", async () => {
  const fetcher = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ detail: "Test boundary reached" }), {
      status: 503,
    }),
  );
  vi.stubGlobal("fetch", fetcher);
  render(<Scanner user={null} />);
  fireEvent.change(screen.getByLabelText("Paste a website address"), {
    target: { value: "https://example.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Check risk" }));
  await waitFor(() => expect(fetcher).toHaveBeenCalled());
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({
    consent_ai: false,
    consent_reputation: false,
    save: false,
  });
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "Test boundary reached",
  );
});
it("supports clearing the message form", () => {
  render(<Scanner initial="message" user={null} />);
  const text = screen.getByLabelText("Paste a suspicious message or email");
  fireEvent.change(text, { target: { value: "Suspicious message" } });
  fireEvent.click(screen.getByRole("button", { name: "Clear" }));
  expect((text as HTMLTextAreaElement).value).toBe("");
});
