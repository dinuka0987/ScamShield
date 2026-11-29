# ScamShield AI architecture — Phase 1

## Scope and decisions

The approved product specification is `docs/specification.txt`. This rebuild supersedes the browser-only V1 application and its optional Gemini endpoint. Git history and an external ZIP preserve the previous source. Work stays on `codex/scamshield-ai-rebuild` until reviewed. This is a repository application; it is not deployed to Sites because the requested Python/PostgreSQL containers require a different runtime.

Use Next.js App Router, React, TypeScript, Tailwind, accessible UI primitives, Lucide, React Hook Form/Zod and Recharts. FastAPI/Pydantic owns validation and authorization; SQLAlchemy and Alembic own PostgreSQL persistence. Redis is optional and omitted initially: an in-process development limiter must be replaced by a shared edge/Redis limiter before multiple replicas. Node 22+ and Python 3.12+ are required. SQLite is an explicitly documented local/test convenience; Compose uses PostgreSQL.

```mermaid
flowchart LR
  Browser[Next.js browser UI] -->|same origin /api/v1| Web[Next.js proxy]
  Web --> API[FastAPI]
  API --> DB[(PostgreSQL)]
  API --> OCR[Local Tesseract]
  API --> Rules[Deterministic scoring]
  API -->|explicit consent| Reputation[Fixed reputation API endpoints]
  API -->|explicit consent| AI[OpenAI structured analysis]
  API --> SMTP[Configured SMTP]
```

The frontend owns presentation, input editing, consent, accessible feedback and navigation. The backend owns sessions, roles, history ownership, scoring, moderation, storage, upload limits and provider calls. Submitted URLs are data: neither browser nor backend opens, resolves or fetches them. Redirect/TLS/domain-age checks are consequently reported as not checked. No untrusted URL becomes an active link in results.

## Data model

Use UUID keys, UTC timestamps, bounded fields, unique email, foreign keys and ownership filters. The initial schema groups scan variants into one table with a typed result JSON document; this avoids redundant identity/history tables. Content types share a moderated content table. Expand via migrations as the product grows.

```mermaid
erDiagram
  USER ||--o{ SESSION : owns
  USER ||--o{ TOKEN : verifies
  USER ||--o{ SCAN : owns
  USER ||--o{ REPORT : submits
  USER ||--o{ BOOKMARK : saves
  CONTENT ||--o{ BOOKMARK : bookmarked
  USER ||--o{ ATTEMPT : completes
  CONTENT ||--o{ ATTEMPT : trains
  USER ||--o{ AUDIT : performs
  USER ||--o{ NOTIFICATION : receives
  REPORT ||--o{ REPORT_EVENT : changes
  USER {
    uuid id PK
    string email UK
    string password_hash
    string role
    boolean verified
    boolean banned
    json preferences
    datetime created_at
  }
  SESSION {
    string token_hash PK
    uuid user_id FK
    datetime expires_at
  }
  SCAN {
    uuid id PK
    uuid user_id FK
    string kind
    json result
    datetime created_at
  }
  REPORT {
    uuid id PK
    uuid user_id FK
    string status
    string title
    string description
    string fingerprint UK
  }
  CONTENT {
    uuid id PK
    string kind
    string slug UK
    json data
    boolean published
  }
```

## API contract

Prefix `/api/v1`; JSON errors contain `detail`; validation errors use FastAPI 422 details. Collections have `items`, `total`, `page`, `page_size`; page size <=100. IDs are UUID strings. OpenAPI `/docs` is authoritative for implemented endpoints. Credentials use HttpOnly SameSite=Lax cookies; unsafe browser requests require an exact allowed Origin. Roles are checked in the backend.

| Area | Endpoint | Contract |
|---|---|---|
| Auth | POST /auth/register, /login, /logout | email/password registration, session creation/revocation |
| Auth | GET /auth/me; PATCH /auth/me | current profile and bounded preferences |
| Auth | POST /auth/forgot-password, /reset-password, /verify-email | single-use hashed expiring tokens; generic recovery response |
| Scans | POST /scans/url, /scans/message, /scans/image | URL/text/validated multipart image; separate provider consent; optional save |
| History | GET/DELETE /scans/history; GET/DELETE /scans/history/{id} | owner only; guests never persist |
| Reports | POST /reports; GET /reports/my, /reports/{id} | consent required; private pending submission |
| Community | GET /community/search | only moderated, privacy-safe public summaries |
| Content | GET /learning/articles, /learning/articles/{slug}, /alerts, /alerts/{id} | published content only |
| Learning | GET/POST /learning/bookmarks; DELETE /learning/bookmarks/{id}; POST /learning/progress | authenticated ownership |
| Simulator | GET /simulator/scenarios; POST /simulator/attempts | answers checked server-side; progress from attempts |
| Dashboard | GET /dashboard; GET /notifications; POST /notifications/{id}/read | actual owned data |
| Admin | GET /admin/analytics, /users, /reports, /providers, /audit-logs | admin only |
| Admin | PATCH /admin/users/{id}, /admin/reports/{id} | ban/role or moderation with audit trail |
| Admin | CRUD /admin/content; GET/PATCH /admin/settings | article/alert/scenario/category and bounded scoring configuration |

## Workflows

URL: validate HTTP(S), normalize IDNA host, reject credentials/control characters/internal literal hosts, inspect lexical signals and brand similarity, optionally query reputation, calculate weighted risk, optionally request AI explanation, return coverage/limitations. Never claim HTTPS proves authenticity. Reputation detections raise score with a documented weight; AI cannot assign the authoritative score.

Message: enforce 20,000 characters, match contextual credential/pressure/payment/offer indicators with exact evidence spans, extract up to five URLs without visiting them, run lexical URL checks, optionally request schema-validated AI interpretation. Unsupported-language heuristic coverage is stated. No grammar-only verdict.

Image: bound request to 8 MB plus multipart overhead; verify PNG/JPEG/WEBP signature and decoded format, <=16 megapixels, no animation, local Tesseract with a 15-second timeout; discard bytes after processing, analyze extracted text, expose OCR error instead of a reassuring verdict. Preview/remove in browser. No permanent image storage in the initial implementation.

AI: an abstract provider and OpenAI adapter, model/key from environment, fixed HTTPS API origin, timeout, output token limit, strict JSON schema and Pydantic validation. Treat content as data, no tools or URL fetches, validate evidence against submitted text, discard malformed output, report unavailable honestly. AI content is supplemental and never executes as HTML or instructions. OpenAI is optional and is not assumed free.

## Provider plan and costs

* Google Safe Browsing: free noncommercial usage subject to quota, server key, explicit URL disclosure consent. No matches means only no known listing.
* VirusTotal: optional existing-report GET only (never submit/rescan); public API is noncommercial, 4/minute and 500/day. Global quota awareness; unknown report is not clean.
* URLhaus: community fair use, free Auth-Key required. Query endpoint and Auth-Key header verified against https://urlhaus-api.abuse.ch/ . Covers malware distribution, not all phishing.
* PhishTank: optional future provider, disabled until supported credentials/terms are established.
* Tesseract: free local OCR, no API credential. Install language packs for Sinhala/Tamil; accuracy still requires user review.
* SMTP: deployment-supplied delivery, no email sent without an account action or preference. Development outbox is local, untracked and clearly identified.

Verified references (2026-11-29): https://developers.google.com/safe-browsing/ ; https://developers.google.com/safe-browsing/v4/usage-limits ; https://docs.virustotal.com/reference/public-vs-premium-api ; https://docs.virustotal.com/reference/url-info ; https://urlhaus.abuse.ch/api/ . Eligibility can change; review before production.

## Security, privacy and operations

Argon2id passwords, random session tokens stored hashed, expiry/revocation, generic login/recovery errors, per-IP rate limits and account lockout. No tokens in URLs logged by the API. Production secure cookies and exact CORS/Origin allowlist. Secrets stay in environment. Admin bootstrap is an explicit CLI command, never public registration. Ban revokes access. User data is filtered by owner on every lookup.

No raw guest persistence. Registered scans save only on explicit choice; sensitive excerpts are then part of history and removable. Delete records individually/all; retention cleanup is a scheduled deployment command. Never publish report descriptions, contacts or evidence automatically. Only a separate admin-authored public summary is exposed. Report volume is not proof. Log IDs/status codes, not message bodies, passwords, credentials or URLs. Audit admin changes without secrets.

Docker production runs migrations before API; frontend proxies same origin. Terminate HTTPS at the ingress, restrict database/network access, set credentials, configure shared abuse control, backups, restore tests, monitoring and provider budgets before launch. Never use demo credentials in production. No external hosting or paid services are provisioned by this reset.

## UI sitemap

Public: `/`, `/check-url`, `/analyze-message`, `/analyze-image`, `/simulator`, `/learn`, `/learn/[slug]`, `/alerts`, `/alerts/[id]`, `/report`, `/community`, `/about`, `/privacy`, `/terms`.

Auth: `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`.

User: `/dashboard`, `/dashboard/history`, `/dashboard/history/[id]`, `/dashboard/settings/profile`, `/dashboard/settings/security`, `/dashboard/settings/notifications`, `/dashboard/bookmarks`.

Admin: `/admin`, `/admin/users`, `/admin/reports`, `/admin/reports/[id]`, `/admin/content`, `/admin/alerts`, `/admin/categories`, `/admin/analytics`, `/admin/settings`.

Dark navy/teal tokens, red/amber/green risk bands with text, light theme, responsive sidebar/drawer, visible focus, associated labels, live loading/error feedback. English is complete first; Sinhala/Tamil navigation can be introduced with an explicit translation coverage notice and human review of safety content. No fabricated translations or claims of complete coverage.

## Incremental roadmap and directory structure

1. Architecture and approved requirement capture (this document).
2. Monorepo, environment, Compose, migration, health and test harness.
3. Design system, navigation and functional page surfaces.
4. Authentication, profiles, backend roles and database.
5. Deterministic URL analysis and optional reputation adapters.
6. Message patterns and optional structured AI.
7. Validated image upload and local OCR.
8. Scenario gameplay, stored attempts and progress.
9. Private reports, audit-backed moderation and public summaries.
10. Fifteen original learning articles, bookmarks and quizzes.
11. Owned history, settings, notifications and real admin metrics.
12. Translation dictionaries with explicit coverage limits and review.
13. Security/regression/API/frontend/e2e verification.
14. Container/deployment/backup documentation and operational gates.

```
frontend/{app,components,lib,locales,tests}
backend/{app,alembic/versions,tests}
infrastructure/scripts
docs/{architecture.md,specification.txt,testing.md,deployment.md}
docker-compose.yml
.env.example
```

Each delivered phase must record actual validation and outstanding limitations in `docs/status.md`. Scaffolding is not equivalent to verified functionality.
