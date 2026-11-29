const pages = new Set([
  "/check-url",
  "/analyze-message",
  "/analyze-image",
  "/simulator",
  "/learn",
  "/alerts",
  "/report",
  "/community",
  "/about",
  "/privacy",
  "/terms",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/dashboard",
  "/dashboard/history",
  "/dashboard/bookmarks",
  "/dashboard/settings/profile",
  "/dashboard/settings/security",
  "/dashboard/settings/notifications",
  "/admin",
  "/admin/users",
  "/admin/reports",
  "/admin/content",
  "/admin/alerts",
  "/admin/categories",
  "/admin/analytics",
  "/admin/settings",
]);
export function isKnownRoute(path: string) {
  return (
    pages.has(path) ||
    /^\/(?:learn|alerts)\/[^/]+$/.test(path) ||
    /^\/dashboard\/history\/[^/]+$/.test(path) ||
    /^\/admin\/reports\/[^/]+$/.test(path)
  );
}
