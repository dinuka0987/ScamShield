# ScamShield

ScamShield helps people assess suspicious messages, links, and ads before clicking, sharing credentials, or paying. The browser checker accepts a message or ad, a complete HTTP or HTTPS URL, or both, with an optional expected domain. It explains the evidence and gives one safe next step.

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

The development server serves the website at `http://127.0.0.1:3000/`. Open that address in a browser on the same machine. No dependency installation or build step is required. `PORT=4173 npm start` selects a different port.

For browser verification, keep `npm start` running in one terminal, then run this in another terminal with Chromium installed.

```sh
node tests/browser/verify.mjs
```

`CHROMIUM_BIN` can select an installed Chromium-compatible executable. `SCAMSHIELD_URL` can select a different loopback server address. Chromium is a development test tool.

The analyzer's callable interface and result fields are in [CONTRACTS.md](CONTRACTS.md).

## Using the checker

Paste the original message or ad wording, a complete link, or both. Leave out personal and confidential details. Enter an expected domain only when you already know it independently. Click Check for warning signs to see the evidence, explanation, and next step. Clear removes the inputs and results.

The Message, Website, and Advertisement buttons load fictional examples for you to check. The [demo guide](docs/demo.md) walks through all three.

## Privacy and limitations

Analysis runs locally in the browser with no runtime AI or API calls. The page uses local files and system fonts, and the loaded checker works offline. There are no accounts, database, analytics, or saved input history. Submitted links are inspected as text and remain non-clickable. Their content and redirects are never fetched.

Browser verification observed no analysis-related requests, storage writes, cookies, console errors, or restored inputs after reload in the exercised workflow. The temporary browser profile and screenshots created by the development test script use fictional test inputs.

The rules are English-language heuristics and can miss scams or flag legitimate messages. ScamShield does not verify websites, check reputation, scan for malware, or guarantee safety. An expected domain is user-supplied, and a matching hostname does not establish that it is official. Look up an official contact or website independently before acting.

## Verification

- On 28 November 2026, Member 1 independently verified frontend candidate `cef8f7c3e23cc33f2f4d87906fac48de0fc5e3c7`, now merged through PR #3. `npm test` passed 35 tests on Node.js v24.22.3, including 20 core and 15 independent acceptance tests, with zero failures or skipped tests.
- With `npm start` running, `node tests/browser/verify.mjs` passed all 20 browser checks on Chromium 156.0.8078.79. These exercised the real interface, examples, field errors, Clear, keyboard actions, accessibility names, contrast, responsive layout, literal markup, network activity, storage, and reload.
- Desktop and mobile screenshots were inspected. The page wrapped long evidence at widths of 320, 375, 768, and 1280 CSS pixels, plus a zoom-equivalent width of 640 CSS pixels.
- Manual screen-reader speech, native browser zoom controls, physical devices, Firefox, and Safari remain untested. The [browser checklist](tests/browser/checklist.md) and [browser results](tests/browser/results.md) describe the coverage and remaining manual checks.
- The development server serves application assets and rejects requests for repository metadata and server-side files.

## Team

- Member 1 handles setup, core analysis, core tests, the README, and integration. [Core implementation](https://github.com/dinuka0987/ScamShield/commit/ec3831ceb5650ec6ec0fb0855535b6b4c3e1a5ce)
- Member 2 handles the browser interface, browser and acceptance tests, and the demo. [Acceptance tests and documentation](https://github.com/dinuka0987/ScamShield/pull/2) · [Frontend implementation](https://github.com/dinuka0987/ScamShield/pull/3)

Both members use their own Codex chats and coordinate through GitHub PR discussions. The designated integrator reviews and tests the combined app before merging with individual commits preserved.

Codex assisted with development, tests, and documentation. The application uses local JavaScript rules at runtime.

## External reading

The project brief supplied these references, which are linked for background reading. Their content was not retrieved or validated during this implementation. The application has no third-party runtime dependencies or bundled third-party assets.

- [Central Bank of Sri Lanka advisory on electronic scams](https://www.cbsl.gov.lk/sites/default/files/cbslweb_documents/press/pr/press_20221212_e_scams_e.pdf)
- [Sri Lanka CERT Cyber Guardian, July 2024](https://www.cert.gov.lk/wp-content/uploads/cyber_gaurdian/issue10/July-News-Letter-2024-English.pdf)
