# Delivery status

The original project has been replaced on `codex/scamshield-ai-rebuild`, preserving Git history and a ZIP outside the checkout. The attached prompt is retained as `specification.txt`. This is a working development rebuild, **not the entire production-ready specification**.

| Phase | Implemented | Verification/remaining scope |
|---|---|---|
| 1 Architecture | Architecture, diagrams, schema, API contract, workflows, sitemap, provider/security plan | Written before app implementation |
| 2 Foundation | Next/FastAPI monorepo, lockfiles, health, Alembic, Compose/PostgreSQL configuration | Native start and SQLite migrations exercised; Docker engine unavailable |
| 3 UI | Responsive dark/light workspace, navigation/drawer, forms, loading/error/empty states, results and downloads | Production build and desktop/mobile browser flows |
| 4 Accounts | Registration, verification, login/logout, recovery, roles, secure hashes/cookies, session rotation/expiry | Real API tests, browser login/registration/recovery; live SMTP pending |
| 5 URL scanner | Lexical validation, IP/private-address rejection, brand similarity/Levenshtein, weights/thresholds, three real reputation adapters | Pure/API tests; credentialed provider checks pending |
| 6 Messages/AI | Contextual patterns, exact evidence/highlighting, extraction, optional schema-validated OpenAI adapter | Invalid-AI/provider mocks; no live credentials or model-quality evaluation |
| 7 Images | Preview/removal, bounded decoded uploads, local Tesseract interface, OCR text checks | Real decode tests, mocked OCR, browser invalid-image case; native executable absent |
| 8 Simulator | 13 fictional scenarios, difficulty, server-checked answers, first-attempt progress and achievements | API/browser flows; no replay point farming |
| 9 Reporting/community | Private/anonymous submissions, duplicate fingerprints, sanitized evidence, moderation/events/audit, reviewed public summaries/search | Ownership/privacy/API tests and moderation browser story |
| 10 Learning | 15 original English articles, search/categories, bookmarks, quizzes and stored first attempts | API/browser stories |
| 11 Dashboards/admin | Actual stored metrics/charts, scan history/filter/delete, preferences, notifications, users/roles/ban, content/scenario/brand/category/alert management, provider config/audit | Backend role checks; API/browser stories |
| 12 Localization | Structured en/si/ta dictionaries, navigation switcher and coverage notice | Full forms/results/content translations and fluent-speaker safety review remain outstanding |
| 13 Verification | pytest, Vitest, TypeScript, production build, isolated Playwright flows | Current counts below; independent audit and broader assistive-tech/device checks pending |
| 14 Deployment | Unprivileged Dockerfiles, Compose, health checks, environment checks, retention/backup/deployment guides | Not deployed; PostgreSQL/container smoke, HTTPS ingress, quotas, mail and restore test pending |

## Explicit requirement gaps

The main experiences are functional, but the large master prompt still includes work beyond this delivery:

* Full Sinhala/Tamil forms, errors, explanations and translated learning content, with human review. The switcher currently translates navigation only.
* Raw-image vision adapter, automatic AI retries and comprehensive AI usage/cost telemetry. Current images use local OCR plus optional text analysis; retries are explicit.
* Automated sourced threat-feed ingestion, privacy-safe aggregation/report counts, related-content recommendations and broader scam-pattern coverage. Public alerts are deliberately empty until an administrator creates sourced entries.
* User-uploaded avatars, OAuth, optional push notifications and email-alert distribution. Profiles currently use an initial avatar; preferences and provider architecture exist. OAuth/push were optional in the prompt.
* Full production operations: shared rate limiting/quotas, deployment-specific CSP, full report/audit/account retention/deletion procedures, monitoring and independent security/model-quality review.
* Design-system controls use customized Radix/CVA primitives following the shadcn pattern rather than a full registry-generated component suite. Admin content editing is functional JSON-based editing, not a rich-text studio.

No missing feature is represented by a fake result or inert action. Configuration status is not a live provider health check. Guest scans are not retained or counted in stored-data charts. No arbitrary URL is visited, including for redirect/TLS/domain-age checks.

## Verification snapshot

* Backend: 46 pytest cases passed.
* Frontend: 8 Vitest checks and TypeScript passed.
* Production build: passed.
* Playwright: 9 integrated browser checks passed, including automated WCAG A/AA on homepage/message screens. Desktop light/dark and mobile screenshots were inspected.
* Compose configuration and Python dependency consistency checks passed.
* `npm audit`: zero reported vulnerabilities at dependency installation.
* Docker engine: unavailable; no container/PostgreSQL test claimed.
* External credentials/native OCR: absent; no live success claimed.

Total: 63 automated tests passed. These results do not establish complete specification coverage or production readiness.
