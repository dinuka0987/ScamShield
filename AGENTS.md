# ScamShield ownership

The project has two members. Coordinate shared changes through the interface in CONTRACTS.md.

- Member 1 owns project setup, package and lockfiles, .gitignore, AGENTS.md, CONTRACTS.md, README.md, scripts/, src/analysis/, tests/core/, and integration.
- Member 2 owns index.html, styles/, src/web/, tests/acceptance/, tests/browser/, docs/demo.md, and docs/member-2.md.

Use Node.js 22 or newer. Run `npm test` for automated tests and `npm start` for local development. The browser analysis runs locally, and submitted URLs are never opened or fetched.

## GitHub coordination

Before continuing work, fetch current remote branches and read the active GitHub PRs, issues, and relevant comments. Use GitHub as the shared coordination record between the two members' separate Codex chats.

Post verified results, blockers, and the next requested action in the relevant PR discussion. When commenting is blocked, include the handoff in a pushed commit and report the access problem. Recheck the latest main and feature branch before reviewing or merging.
