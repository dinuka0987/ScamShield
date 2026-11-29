# ScamShield AI

A Next.js + FastAPI digital safety application rebuilt from the supplied [specification](docs/specification.txt): explainable URL/message checks, optional reputation and AI adapters, local screenshot OCR, accounts, private history, reporting/moderation, learning quizzes, simulator and administrator dashboards.

**Development implementation; not production certification.** [Status and remaining requirements](docs/status.md) distinguish verified features from configuration and launch work. No scan guarantees safety. Submitted websites are never opened or fetched.

## Start locally (Windows PowerShell)

Prerequisites: Node.js 22+ and Python 3.12+. Tested here with Node 24.11/Python 3.14. SQLite is the zero-service development database; Docker uses PostgreSQL.

```powershell
Copy-Item .env.example .env
New-Item -ItemType Directory -Force .venv | Out-Null
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.lock
npm ci
.\.venv\Scripts\python.exe -m alembic -c backend/alembic.ini upgrade head
.\.venv\Scripts\python.exe -m backend.app.seed
npm start
```

Open http://127.0.0.1:3000. API docs: http://127.0.0.1:8000/docs. Health: http://127.0.0.1:8000/api/v1/health. `npm start` applies migrations; stop with Ctrl+C. On Linux/macOS use `python3 -m venv .venv` and `.venv/bin/python` for Python commands.

`npm seed` and `npm migrate` use the active Python interpreter; activate the virtual environment or use the explicit commands above. No account is created automatically. Register through the UI. Development verification/recovery emails are written to ignored `backend/outbox/`; open the link inside the file. Production requires SMTP and never uses the outbox. Email-link tokens use fragments to avoid request logs.

Create an administrator explicitly:

```powershell
.\.venv\Scripts\python.exe -m backend.app.seed --admin you@example.com
```

This prompts securely for a new password and never overwrites/promotes existing accounts. `--demo` creates an explicit demo account with an operator-selected password and is forbidden in production. Default seed: 15 original English articles, 13 fictional scenarios, categories and brand-domain rules. It invents no public alerts or statistics.

## Optional integrations

Lexical analysis needs no API keys and performs no requests to submitted addresses.

| Integration | Configuration | Cost/limitation |
|---|---|---|
| Tesseract | Install executable/language packs; set `TESSERACT_CMD` if needed | Free local OCR. Docker installs English/Sinhala/Tamil packs. |
| Google Safe Browsing | `GOOGLE_SAFE_BROWSING_API_KEY`, `GOOGLE_SAFE_BROWSING_ENABLED=true` | [Noncommercial API with quotas](https://developers.google.com/safe-browsing/v4/usage-limits). |
| URLhaus | Free Auth-Key from [abuse.ch](https://auth.abuse.ch/); `URLHAUS_AUTH_KEY`, `URLHAUS_ENABLED=true` | [Community fair use](https://urlhaus.abuse.ch/api/); commercial use may require subscription. Malware listings, not all phishing. |
| VirusTotal | `VIRUSTOTAL_API_KEY`, `VIRUSTOTAL_ENABLED=true` | [Noncommercial public limits](https://docs.virustotal.com/reference/public-vs-premium-api): 4/minute, 500/day. Existing reports only. |
| OpenAI | `OPENAI_API_KEY`, `OPENAI_MODEL` with strict structured outputs | Optional billed service; no free allowance assumed. OCR text only, no raw images. |
| SMTP | `SMTP_HOST/PORT/USER/PASSWORD/FROM` | Your provider's limits; STARTTLS required. |

Keys stay server-side. Reputation and AI require separate consent. Unavailable sources are labeled honestly. No credentialed live calls were made here. See [provider details](docs/providers.md).

## Docker

Start Docker Desktop, copy `.env.example` to `.env`, set a PostgreSQL password:

```powershell
docker compose up --build -d
docker compose exec backend python -m backend.app.seed
```

Open http://127.0.0.1:3000. Database/backend ports stay private; data persists in named volumes. Development outbox is inside the backend container. `docker compose down` preserves volumes; adding `--volumes` destroys persisted data. Container execution could not be tested here because Docker's engine was unavailable. See [deployment](docs/deployment.md).

## Validate

```powershell
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Browser tests use temporary SQLite databases and explicit test-only identities on ports 3011/8011. Mock provider responses exist only in tests. See [verification](docs/testing.md).

## Project map

* `frontend/`: App Router, accessible Radix controls, Tailwind/design tokens, Lucide, React Hook Form/Zod and Recharts.
* `backend/app/`: FastAPI, Pydantic, SQLAlchemy, auth/scoring/provider interfaces.
* `backend/alembic/`: immutable migrations.
* `infrastructure/`: development/test runners.
* `docs/`: architecture/ER, requirements, security, deployment and status.

The previous browser-only app and Gemini endpoint were removed; Git history preserves them. An additional pre-rebuild ZIP is outside the checkout. New shared interface: [CONTRACTS.md](CONTRACTS.md).
