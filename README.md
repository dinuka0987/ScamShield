# ScamShield

ScamShield helps people assess suspicious messages, links, and ads before clicking, sharing credentials, or paying. The analyzer accepts a message or ad, a complete HTTP or HTTPS URL, or both, with an optional expected domain. It explains the evidence and gives one next step. The browser interface is pending Member 2's implementation.

## What it checks

- Requests for an OTP, PIN, password, or card security code are strong warning signs. The analyzer distinguishes common protective reminders from requests in separate clauses.
- Urgency is informational on its own. Payment requests with immediate pressure, and guaranteed returns with an upfront fee, raise strong warnings.
- The analyzer extracts HTTP and HTTPS links, shows parsed hostnames, and recommends review for IP hosts or hostnames outside the expected domain and its subdomains.
- The strongest finding sets the level. A low result means the checker found no obvious warning signs. Verify the sender, link, or offer independently.

## Development

Use Node.js 22 or newer. Run these commands from the repository root.

```sh
npm test
npm start
```

Run just the independent acceptance tests with `node --test tests/acceptance/*.test.js`.

The development server listens at `http://127.0.0.1:3000/`. It serves the analyzer modules now and serves the browser interface once `index.html` is integrated. No dependency installation is required.

The analyzer's callable interface and result fields are in [CONTRACTS.md](CONTRACTS.md).

## Privacy and limitations

The analyzer runs locally, uses no network or storage, and treats submitted links as text. It is designed to run in the browser without accounts, a database, analytics, saved input history, or external API calls. Offline operation and privacy checks for the complete website are pending frontend implementation.

The rules are English-language heuristics and can miss scams or flag legitimate messages. ScamShield does not verify websites, check reputation, scan for malware, or guarantee safety. Look up an official contact or website independently before acting.

## Verification

- On 28 November 2026, `npm test` passed all 35 tests on Node.js v24.22.3 against merged `main` at `c91900cf06d83f9e4003241bc11dd6d3aa63b73a`. The run included 20 core tests and 15 independent acceptance tests, with zero failures or skipped tests.
- `npm start`, using `PORT=4173` for validation, served the analyzer module correctly and returned 404 for repository metadata, the README, the server script, and traversal requests.
- The homepage returned 404 because `index.html`, `styles/`, and `src/web/` have yet to be implemented. Browser checks remain unrun. See the [browser checklist](tests/browser/checklist.md).
- Member 2 can update `codex/frontend` with the latest `origin/main`, implement the website against the real analyzer, and open a follow-up PR. The integrator will review and test the combined app before merging it.

## Team

- Member 1 handles setup, core analysis, core tests, documentation, and integration. [Baseline commit](https://github.com/dinuka0987/ScamShield/commit/bc73c516b9987fd3406c5e469d1b5d5f4d15a638) · [Core branch commits](https://github.com/dinuka0987/ScamShield/commits/codex/core/)
- Member 2 handles the browser interface, browser and acceptance tests, and the demo. Their merged work adds acceptance tests, a browser checklist, and demo/handoff documentation. The interface is pending. [Merged PR #2](https://github.com/dinuka0987/ScamShield/pull/2)

Codex assisted with development, tests, and documentation. The application uses local JavaScript rules at runtime.

## External reading

The project brief supplied these references. The analyzer uses no external code, and these materials are linked for background reading.

- [Central Bank of Sri Lanka advisory on electronic scams](https://www.cbsl.gov.lk/sites/default/files/cbslweb_documents/press/pr/press_20221212_e_scams_e.pdf)
- [Sri Lanka CERT Cyber Guardian, July 2024](https://www.cert.gov.lk/wp-content/uploads/cyber_gaurdian/issue10/July-News-Letter-2024-English.pdf)
