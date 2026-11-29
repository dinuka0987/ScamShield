# Verification

## Automated checks

`npm test` uses the checkout virtual environment when available, runs pytest, Vitest component/API checks and TypeScript. Provider mocks are scoped to tests. No paid credentials are required. Backend tests use independent in-memory databases and a temporary working directory, not development history/outbox.

Coverage includes URL validation/internal-address rejection; deterministic weights and thresholds; brand boundaries; protective text; registration, verification, login, lockout, reset and token replay; cookie/session rotation and idle expiry; history ownership/deletion; guest no-persistence; report moderation and public privacy; private sanitized evidence; backend roles; bookmarks and first-attempt progress; configured/unavailable/rate-limited providers; malformed AI output; invalid file formats; and mocked OCR success/unavailability.

`npm run build` compiles Next and verifies frontend types. `npm run test:e2e` then starts a production frontend and FastAPI on 3011/8011 with a fresh temporary database, original seed content and explicit test-only accounts. It exercises real browser→proxy→API→database→UI flows. Test setup requires `SCAMSHIELD_E2E=1`; it never runs in application startup. Browser errors retain Playwright traces; screenshots are ignored local QA artifacts.

Browser stories cover URL and message scanning, coverage labels, download, account login, explicit history save/delete, report submission and admin verification with privacy-safe public output, simulator, bookmarks, malformed images, guest protection, responsive navigation, registration and password recovery. Verification emails in this environment use the development outbox; the API tests consume verification/reset tokens and prove single-use behavior.

Final result: 46 pytest cases, 8 Vitest checks, 9 Playwright checks, TypeScript, production build, Compose configuration and Python dependency consistency passed. Automated axe WCAG A/AA checks found no violations on the homepage/message screens; this does not replace assistive-technology review.

## Limits

The implementation was tested on Windows with Node 24.11/Python 3.14 and SQLite. No actual threat/AI query, SMTP delivery, native Tesseract recognition, PostgreSQL runtime or Docker container execution was available. OCR success is mocked after real image validation; it is not evidence of native OCR quality. Browser tests do not measure model accuracy or false-positive rates. A successful build is not a production security assessment. Test the HTTPS deployment, shared quotas, backup restore, translated safety instructions and accessibility with assistive technology before launch.

See `status.md` for final counts and precise current readiness. Rerun only relevant checks after new changes; update results rather than assuming previous passes cover later edits.
