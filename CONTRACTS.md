# Shared contract V2

This replaces `src/analysis/analyze.js` V1 and `/api/gemini`. There is no compatibility wrapper for deleted V1 interfaces.

The browser calls same-origin `/api/v1/*`. A Next.js Route Handler forwards only to the server-configured `BACKEND_URL`, forwarding cookies and Origin, stripping unrelated headers, refusing redirects and imposing upload/timeout bounds. FastAPI owns validation, sessions, roles and ownership. Backend `/openapi.json` and `/docs` describe the implemented API. Update Pydantic contracts, `frontend/lib/api.ts` and integration tests together.

## Scanner

POST `/scans/url` or `/scans/message`: `{url?,text?,language:'en',consent_reputation:false,consent_ai:false,save:false}`. URL <=2048 characters; text <=20,000. Unknown properties are rejected. Saving requires authentication. Invalid/empty input returns 422, never a low verdict. External consent does not imply saving consent.

POST `/scans/image`: multipart `file`, `language`, consent fields and `save`. PNG/JPEG/WEBP <=8 MiB, matching decoded format, single frame, <=16 megapixels. OCR timeout 15 seconds. Missing OCR/text returns an error. Scanner image bytes are discarded.

Result: id, content_type, score (0–100), risk_level (`low|caution|suspicious|high`), thresholds, UTC timestamp, saved, summary, indicators (`type,evidence,explanation,weight`), positive_indicators, recommendations, confidence, limitations, providers, ai, URL/domain and optional source/extracted text/entities. Render all untrusted values as text. Text-pattern evidence is exact; URL normalization can alter URL spelling.

English is the only supported interface, preference and scan-output language. Non-English language codes return 422; omitted language defaults to English.

Provider states: `not_checked|checked|unknown|unavailable|rate_limited`. Only checked results have meaningful detections. Zero detections means no known listing, not proof of safety. AI is supplemental; it never sets the authoritative score. Missing/malformed AI never creates a fallback assessment.

Weights add once per class, capped at 100. Default bands: 0–24 low, 25–49 caution, 50–74 suspicious, 75–100 high. Admins configure weights and ascending thresholds. Results persist thresholds so old reports keep their meaning. All wording must preserve uncertainty.

## Accounts and privacy

Registration assigns user role; login requires email verification. Passwords use Argon2id. Cookie `scamshield_session` is HttpOnly/SameSite=Lax and Secure in production. Random tokens are hashed in the database. Unsafe requests require an exact allowed Origin. Normal sessions: 7-day absolute/24-hour idle limits. Admins: 12-hour absolute/30-minute idle limits. Password reset, role changes and bans revoke sessions.

History, reports, bookmarks and notifications enforce backend ownership. Admin endpoints enforce backend roles. Public community results contain only separately authored verified summaries, never report descriptions/contacts/evidence.

Reports accept JSON or multipart `/reports/with-evidence` with JSON `payload` and image `file`. Evidence is decoded, metadata-stripped, resized to <=2400px and re-encoded as PNG. Only owner/admin can GET `/reports/{id}/evidence`; anonymous evidence is admin-only. Source filenames never become paths. Default cleanup removes evidence after 30 days.

Public scenarios omit answer/explanation; public article details/list omit answer. Quiz/scenario answers are checked server-side. Unique user/content constraints allow only one first attempt; replays show feedback without adding saved progress.

## Coordination

Describe request/response examples, error cases, migration impact, accessibility impact and verified tests in PR discussions. Keep credentials/models in the environment. No real private messages, credentials or API keys in fixtures, screenshots or logs.
