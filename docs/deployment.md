# Development and deployment

## Environment

Copy `.env.example` to `.env`; never commit it. The backend loads the root file. Next reads `BACKEND_URL` at runtime in its fixed-destination proxy. Other provider secrets belong exclusively in the backend. Local default SQLite is a documented convenience; use `postgresql+psycopg://...` in production.

Use the explicit virtual-environment interpreter commands in README. `npm start` migrates before launching; `npm run build` checks the production frontend. Native Tesseract installation is optional until image checks are used; `TESSERACT_CMD` can specify its executable and `OCR_LANGUAGES` installed packs. No OCR failure should produce a reassuring result.

## Compose

`docker compose up --build -d` builds Next.js and FastAPI, starts PostgreSQL, waits for database health, applies migrations and exposes only frontend port 3000 on loopback. Named volumes preserve database and development outbox. Seed content explicitly, then create an admin with the interactive CLI. No production passwords or demo accounts are built into images.

The Docker CLI was available but its engine was not reachable on this machine. Container builds, PostgreSQL execution and installed container OCR remain unverified. The local SQLite implementation, migration harness, API and browser tests were exercised separately. Do not interpret a syntactically valid Compose file as a successful deployment.

## Production

Set `APP_ENV=production`, PostgreSQL URL, `COOKIE_SECURE=true`, exact HTTPS `ALLOWED_ORIGINS`, HTTPS `FRONTEND_URL`, and SMTP configuration. Startup rejects insecure/incomplete production auth configuration. Generate a strong database password; URL-encode reserved characters in a connection URL. Do not use the example development password.

Run behind an HTTPS reverse proxy/load balancer, restricting direct backend/database access. Enforce a request-body ceiling around 8 MiB plus bounded multipart overhead and request timeouts at the ingress. The Next proxy also bounds input and the backend checks streamed input, formats and pixels. Public rate limiting must be enforced at trusted ingress or a shared store: the development limiter is per-process and the backend sees the proxy as its client. CORS is not authentication. Keep one backend replica until shared controls and provider quotas are implemented.

Do not enable paid AI without provider budgets. Free reputation eligibility is subject to provider terms. Run real credentialed smoke tests with harmless public example URLs and nonsensitive text before enabling. Confirm cookies, email delivery, recovery, admin isolation and history deletion over the actual HTTPS origin.

Containers run as unprivileged users. Restrict mounted volume permissions, encrypt database/backups at rest, configure secret storage, patch base images and monitor health/status codes without message-body logging. This implementation does not supply a production ingress, distributed quotas, intrusion monitoring or an external mail account.

## Retention and backups

Schedule `python -m backend.app.seed --cleanup` daily inside the backend environment. It deletes saved scans and sanitized report evidence older than `SCAN_RETENTION_DAYS` (default 30), and expired sessions/tokens. Set an organization-specific policy for report metadata, audit records and backups before launch; they are not automatically expired by this command. No guest scan history is stored.

Back up PostgreSQL with `pg_dump` using deployment-managed credentials and encrypted, restricted storage. Keep copies off the database host. Test restoration into a separate database using `pg_restore`, apply migrations there and run smoke checks before relying on the backup policy. Do not overwrite a live database as a restore test. Keep a migration snapshot before schema changes; apply immutable revisions with `python -m alembic -c backend/alembic.ini upgrade head`.

The default run command does not seed or alter user accounts. Never enable the E2E harness, fixture identities or demo seed in production. To stop local Compose, use `docker compose down`; deleting volumes is a separate destructive action.
