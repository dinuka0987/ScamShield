import { test, expect, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
async function login(page: Page, role = "user") {
  await page.goto("/login");
  await page
    .getByLabel("Email", { exact: true })
    .fill(`${role}@e2e.example.com`);
  await page
    .getByLabel("Password", { exact: true })
    .fill("e2e-only-password-123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, E2E." }),
  ).toBeVisible();
}
test("homepage, URL check, unavailable coverage and report download", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("scamshield-language", "si");
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("combobox", { name: "Interface language" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: /Your next click/ }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "GUARDIFY home" })).toBeVisible();
  await expect(
    page.getByRole("tablist", { name: "Analysis type" }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page
    .getByLabel("Paste a website address")
    .fill("https://paypal-account-verify.example/login");
  await page.getByRole("button", { name: "Check risk" }).click();
  await expect(
    page.getByRole("region", { name: "Analysis result" }),
  ).toBeVisible();
  await expect(
    page.getByText("Google Safe Browsing", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("not checked", { exact: true })).toHaveCount(3);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download report" }).click();
  expect((await download).suggestedFilename()).toMatch(/^scamshield-/);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: "test-results/home-desktop.png",
    fullPage: true,
  });
});
test("message analysis displays exact evidence and independent score", async ({
  page,
}) => {
  await page.goto("/analyze-message");
  await page
    .getByLabel("Paste a suspicious message or email")
    .fill("Urgent! Send your OTP immediately. Buy gift cards to pay a fee.");
  await page
    .getByRole("button", { name: "Analyze message", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "High risk" })).toBeVisible();
  await expect(
    page.locator(".indicator mark").filter({ hasText: /^Send your OTP$/ }),
  ).toBeVisible();
  await expect(
    page.getByText(/score above comes from deterministic/),
  ).toBeVisible();
});
test("authenticated history saves and deletes only explicit saves", async ({
  page,
}) => {
  await login(page);
  await page.screenshot({
    path: "test-results/guardify-dashboard.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.getByText("Scam detection", { exact: true }).click();
  await page
    .getByRole("navigation", { name: "Website navigation" })
    .getByRole("link", { name: "Website checker", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Check a website", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".sidebar")).toHaveCount(0);
  const checkerAccessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(checkerAccessibility.violations).toEqual([]);
  await page.screenshot({
    path: "test-results/guardify-checker-desktop.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.getByLabel("Paste a website address").fill("https://example.com");
  await page.getByLabel("Save this analysis", { exact: false }).check();
  await page.getByRole("button", { name: "Check risk" }).click();
  await expect(page.getByText(/Saved to your history/)).toBeVisible();
  await page.locator(".account-menu summary").click();
  await page
    .locator(".account-menu")
    .getByRole("link", { name: "Scan history", exact: true })
    .click();
  await page.getByRole("link").filter({ hasText: "example.com" }).click();
  await expect(
    page.getByRole("heading", { name: "Analysis details" }),
  ).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete analysis" }).click();
  await expect(page.getByText(/No saved scans yet/)).toBeVisible();
});
test("private report becomes a moderated privacy-safe community summary", async ({
  page,
}) => {
  await login(page, "admin");
  await page.goto("/report");
  await page.getByLabel("Report type").selectOption("message");
  await page.getByLabel("Category", { exact: true }).fill("phishing");
  await page.getByLabel("Title", { exact: true }).fill("E2E private report");
  await page
    .getByLabel("What happened?")
    .fill(
      "A suspicious message asked for an OTP. Private account detail 12345.",
    );
  await page
    .getByLabel("I consent to storing this report", { exact: false })
    .check();
  await page.getByRole("button", { name: "Submit private report" }).click();
  await expect(page.getByText(/Report submitted privately/)).toBeVisible();
  await page.goto("/admin/reports");
  await page.getByRole("link", { name: "Review report" }).first().click();
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("verified");
  await page
    .getByLabel("Privacy-safe public summary")
    .fill("A reviewed OTP-sharing campaign. Do not relay one-time codes.");
  await page.getByRole("button", { name: "Save moderation" }).click();
  await expect(page.getByText(/Moderation saved/)).toBeVisible();
  await page.goto("/community");
  await expect(page.getByText(/A reviewed OTP-sharing campaign/)).toBeVisible();
  await expect(page.getByText(/Private account detail/)).toHaveCount(0);
});
test("simulator feedback and learning bookmark are functional", async ({
  page,
}) => {
  await login(page);
  await page.goto("/simulator");
  await page.getByRole("button", { name: "Likely scam", exact: true }).click();
  await expect(page.getByText("Safety tip:", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Next scenario" }).click();
  await expect(page.getByText("Scenario 2 of", { exact: false })).toBeVisible();
  await page.goto("/learn");
  await page
    .getByRole("link", { name: "Recognize a phishing message", exact: true })
    .click();
  await page.getByRole("button", { name: "Save article" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Article saved." }),
  ).toBeVisible();
  await page.goto("/dashboard/bookmarks");
  await expect(
    page.getByRole("link", {
      name: "Recognize a phishing message",
      exact: true,
    }),
  ).toBeVisible();
});
test("invalid image produces an error rather than a verdict", async ({
  page,
}) => {
  await page.goto("/analyze-image");
  await page.getByLabel("Upload a screenshot or advertisement").setInputFiles({
    name: "invalid.png",
    mimeType: "image/png",
    buffer: Buffer.from("not a valid image"),
  });
  await page
    .getByRole("button", { name: "Analyze image", exact: true })
    .click();
  await expect(
    page.getByRole("alert").filter({ hasText: "decoded" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Analysis result" }),
  ).toHaveCount(0);
});
test("guest protected routes and responsive navigation", async ({ page }) => {
  await page.goto("/admin");
  await expect(
    page.getByRole("heading", { name: "Sign in to your workspace" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".content-card").first()).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/guardify-home-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Message analyzer", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Check a message" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/message-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
});
test("registration and password recovery give actionable feedback", async ({
  page,
}) => {
  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill("New Test");
  await page
    .getByLabel("Email", { exact: true })
    .fill(`new-${Date.now()}@example.com`);
  await page
    .getByLabel("Password", { exact: true })
    .fill("brand-new-password-123!");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Verify your email");
  await page.goto("/forgot-password");
  await page.getByLabel("Email", { exact: true }).fill("unknown@example.com");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toContainText("If the account exists");
});

test("home and message screens meet automated WCAG A/AA checks", async ({
  page,
}) => {
  for (const path of ["/", "/analyze-message"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  }
  await page.goto("/");
  await expect(page.locator(".content-card").first()).toBeVisible();
  await page.screenshot({
    path: "test-results/guardify-home-dark.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Use light theme" }).click();
  await page.screenshot({
    path: "test-results/home-light.png",
    fullPage: true,
    animations: "disabled",
  });
});
