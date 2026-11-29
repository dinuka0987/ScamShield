# ScamShield AI ownership

The user authorized replacing V1 with `docs/specification.txt`. Coordinate shared changes through CONTRACTS.md and GitHub.

- Member 1 owns setup, package/lockfiles, .gitignore, AGENTS.md, CONTRACTS.md, README.md, backend/, infrastructure/, Compose, architecture/security/deployment documentation and integration.
- Member 2 owns frontend/app/, frontend/components/, frontend/lib/, frontend/locales/ and frontend/tests/. Coordinate frontend dependency changes with Member 1.

Use Node.js 22+ and Python 3.12+. Run `npm test` for automated tests and `npm start` for local development. Build before `npm run test:e2e`, which uses isolated data. Submitted URLs are never opened, fetched, DNS-resolved or rendered as active links. Fixed-endpoint reputation/AI lookups require explicit consent. No fake provider results or automatic demo accounts. Backend role and ownership checks are mandatory.

## GitHub coordination

Before continuing work, fetch current remote branches and read the active GitHub PRs, issues, and relevant comments. Use GitHub as the shared coordination record between the two members' separate Codex chats.

Post verified results, blockers, and the next requested action in the relevant PR discussion. When commenting is blocked, include the handoff in a pushed commit and report the access problem. Recheck the latest main and feature branch before reviewing or merging.
