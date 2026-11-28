# ScamShield

ScamShield helps people assess suspicious messages, links, and ads before clicking, sharing credentials, or paying. Enter a message or ad, a complete HTTP or HTTPS URL, or both. You can also enter the domain you expect to see. ScamShield explains the evidence and gives one next step.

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

The development server listens at `http://127.0.0.1:3000/`. It serves the analyzer modules now and serves the browser interface once `index.html` is integrated. No dependency installation is required.

The analyzer's callable interface and result fields are in [CONTRACTS.md](CONTRACTS.md).

## Privacy and limitations

Analysis runs locally in the browser. Given the local application files, it works offline. ScamShield has no accounts, database, analytics, saved input history, or external API calls. It treats submitted links as text and does not open them or fetch their content.

The rules are English-language heuristics and can miss scams or flag legitimate messages. ScamShield does not verify websites, check reputation, scan for malware, or guarantee safety. Look up an official contact or website independently before acting.

## Verification

- Core tests passed on Node.js 24 with `npm test` (20 passed, 0 failed).
- The local server returned the analyzer module and refused requests for repository metadata, the README, and the server script.
- Browser and acceptance test results are pending frontend integration.

## Team

- Member 1 handles setup, core analysis, core tests, documentation, and integration. [Baseline commit](https://github.com/dinuka0987/ScamShield/commit/bc73c516b9987fd3406c5e469d1b5d5f4d15a638) · [Core branch commits](https://github.com/dinuka0987/ScamShield/commits/codex/core/)
- Member 2 handles the browser interface, browser and acceptance tests, and the demo. A verified contribution link is pending the frontend submission.

Codex assisted with development, tests, and documentation. The application uses local JavaScript rules at runtime.

## External reading

The project brief supplied these references. The analyzer uses no external code, and these materials are linked for background reading.

- [Central Bank of Sri Lanka advisory on electronic scams](https://www.cbsl.gov.lk/sites/default/files/cbslweb_documents/press/pr/press_20221212_e_scams_e.pdf)
- [Sri Lanka CERT Cyber Guardian, July 2024](https://www.cert.gov.lk/wp-content/uploads/cyber_gaurdian/issue10/July-News-Letter-2024-English.pdf)
