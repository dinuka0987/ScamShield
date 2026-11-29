export type User = {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
  verified: boolean;
  preferences: Record<string, string | boolean>;
};
export type Indicator = {
  type: string;
  evidence: string;
  explanation: string;
  weight: number;
};
export type ScanResult = {
  id: string;
  content_type: string;
  score: number;
  risk_level: string;
  summary: string;
  url: string;
  domain: string;
  timestamp: string;
  saved: boolean;
  indicators: Indicator[];
  positive_indicators: string[];
  recommendations: string[];
  limitations: string[];
  confidence: string;
  providers: {
    name: string;
    status: string;
    detections: number | null;
    note?: string;
  }[];
  ai: {
    status: string;
    model?: string;
    assessment?: { summary: string; recommended_actions: string[] };
  };
  extracted_text: string;
  source_text?: string;
  entities?: Record<string, string[]>;
  thresholds?: { caution: number; suspicious: number; high: number };
};
export type ContentData = {
  body?: string;
  difficulty?: string;
  reading_minutes?: number;
  question?: string;
  options?: string[];
  threat_level?: string;
  source?: string;
  recommended_actions?: string[];
  [key: string]: unknown;
};
export type Resource = {
  id: string;
  title: string;
  slug: string;
  kind: string;
  category: string;
  created_at: string;
  status: string;
  description: string;
  summary: string;
  public_summary: string;
  published: boolean;
  data: ContentData;
  result: ScanResult;
  email: string;
  name: string;
  role: "user" | "admin";
  banned: boolean;
  details: Record<string, string>;
  message: string;
  read: boolean;
};
export type Collection = {
  items: Resource[];
  total: number;
  page: number;
  page_size: number;
};
export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  const response = await fetch("/api/v1" + path, {
    ...options,
    headers,
    credentials: "same-origin",
    cache: "no-store",
  });
  const body = await response
    .json()
    .catch(() => ({ detail: "The server returned an unreadable response." }));
  if (!response.ok) {
    const detail = body.detail;
    throw new Error(
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail
              .map(
                (e: { loc: string[]; msg: string }) =>
                  `${e.loc.slice(1).join(".")}: ${e.msg}`,
              )
              .join("; ")
          : "Request failed. Please try again.",
    );
  }
  return body as T;
}
export function mutate<T>(path: string, data: unknown, method = "POST") {
  return api<T>(path, { method, body: JSON.stringify(data) });
}
export function riskLabel(level: string) {
  return (
    (
      {
        low: "Low risk · no obvious threats detected",
        caution: "Caution",
        suspicious: "Suspicious",
        high: "High risk",
      } as Record<string, string>
    )[level] || level
  );
}
