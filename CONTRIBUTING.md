# Contributing

Read AGENTS.md, CONTRACTS.md, docs/architecture.md and docs/status.md. Coordinate ownership and shared interfaces in GitHub. Do not merge V1 core/frontend branches without porting them to V2.

Use Node 22+, the Python virtual environment and lockfiles. Run `npm test`, `npm run build` and relevant Playwright flows. The browser harness uses isolated data, not development accounts. Update lockfiles for dependency changes; consult current official provider docs before modifying adapters.

Add immutable Alembic revisions for schema changes. Never edit released migrations or use `create_all` in application startup. Use UUIDs and UTC. Preserve backend ownership/role checks. Never visit submitted URLs, render untrusted HTML or invent provider results.

No secrets or real private reports in fixtures. Test identities belong only in the explicit E2E harness. Record configuration and verification limits in each PR. Use original educational content, label fictional simulations and have fluent speakers review safety translations.
