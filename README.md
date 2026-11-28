# ScamShield

ScamShield helps people assess suspicious messages, links, and ads before clicking, sharing credentials, or paying. The browser checker accepts a message or ad, a complete HTTP or HTTPS URL, or both, with an optional expected domain. It explains the evidence and gives one safe next step.

## What it checks

- Requests for an OTP, PIN, password, or card security code are strong warning signs. The analyzer distinguishes common protective reminders from requests in separate clauses.
- Urgency is informational on its own. Payment requests with immediate pressure, and guaranteed returns with an upfront fee, raise strong warnings.
- Extreme 90–100% discount claims, standalone prize claims, guaranteed/risk-free investment promises, and explicit messaging-service payment/restricted-contact instructions warrant review. An affirmative prize claim with a claim fee raises a strong warning. These rules do not establish whether an offer is genuine.
- A leading plain-text email header block can be checked for a From domain outside an expected domain and an unrelated Reply-To domain. These are review findings from unverified pasted text. Supported single-line header formats are documented in [CONTRACTS.md](CONTRACTS.md).
- The analyzer extracts HTTP and HTTPS links, shows parsed hostnames, and recommends review for IP hosts or hostnames outside the expected domain and its subdomains.
- The strongest finding sets the level. A low result means the checker found no obvious warning signs. Verify the sender, link, or offer independently.

## Development

Use Node.js 22 or newer. Run these commands from the repository root.

```sh
npm test
npm start
```

Run just the independent acceptance tests with `node --test tests/acceptance/*.test.js`.

Run the core performance measurements with `node scripts/benchmark.js`. This uses fictional inputs and prints the runtime, CPU model, median, and 95th-percentile times.

The development server serves the website at `http://127.0.0.1:3000/`. Open that address in a browser on the same machine. No dependency installation or build step is required. `PORT=4173 npm start` selects a different port.

The local server serves gzip model assets only under `src/web/` as `application/gzip`, preserving their compressed bytes without a `Content-Encoding` header. Browser OCR integration is tracked in [issue #12](https://github.com/dinuka0987/ScamShield/issues/12).

For browser verification, keep `npm start` running in one terminal, then run this in another terminal with Chromium installed.

```sh
node tests/browser/verify.mjs
```

`CHROMIUM_BIN` can select an installed Chromium-compatible executable. `SCAMSHIELD_URL` can select a different loopback server address. Chromium is a development test tool.

The analyzer's callable interface and result fields are in [CONTRACTS.md](CONTRACTS.md).

Vercel can serve the static output produced by `npm run build`. Import `dinuka0987/ScamShield` into your Vercel account using the production branch `main`. The committed `vercel.json` supplies these settings.

| Vercel setting | Value |
| --- | --- |
| Framework preset | Other |
| Root directory | Repository root |
| Build command | `npm run build` |
| Output directory | `dist` |
| Install command | Empty |
| Application environment variables | None required |

The build publishes `index.html`, `styles/`, `src/analysis/`, and `src/web/`, including local web assets and their licence files. It excludes dotfiles and rejects symbolic links. The browser continues to process submitted content locally. A successful local build prepares the files for hosting. The live deployment is established when Vercel finishes publishing and supplies its URL.

## Using the checker

Paste the original message or ad wording, a complete link, or both. Leave out personal and confidential details. Enter an expected domain only when you already know it independently. Click Check for warning signs to see the evidence, explanation, and next step. Clear removes the inputs and results.

Message/ad text accepts up to 20,000 characters. The URL and expected-domain fields each accept up to 2,048. Limits use JavaScript/HTML string-length units (UTF-16), including surrounding whitespace. Shorten a field when its size error appears. Accepted companion fields are still checked. The core validates field sizes before parsing and preserves the original evidence from accepted input.

The Message, Website, and Advertisement buttons load fictional examples for you to check. The [demo guide](docs/demo.md) walks through all three.

Run `node scripts/experiments.js` to compare 27 fictional cases with their expected functional outputs. `node scripts/experiments.js --json` exports the full inputs, expectations, actual results, and checks as JSON. The short fixtures are in [tests/core/fixtures/experiments.json](tests/core/fixtures/experiments.json), and the runner generates three oversized-field cases from `INPUT_LIMITS`.

These team-authored examples exercise the documented rules. A matching-case count measures consistency with those examples. Real-world detection accuracy requires independent labelled data.

## Privacy and limitations

Analysis runs locally in the browser with no runtime AI or API calls. The page uses local files and system fonts, and the loaded checker works offline. There are no accounts, database, analytics, or saved input history. Submitted links are inspected as text and remain non-clickable. Their content and redirects are never fetched.

Browser verification observed no analysis-related requests, storage writes, cookies, console errors, or restored inputs after reload in the exercised workflow. The temporary browser profile and screenshots created by the development test script use fictional test inputs.

The rules are English-language heuristics and can miss scams or flag legitimate messages. ScamShield does not verify websites, check reputation, scan for malware, or guarantee safety. An expected domain is user-supplied, and a matching hostname does not establish that it is official. Look up an official contact or website independently before acting.

## Verification

- On 28 November 2026, `npm test` passed 91 tests on Node.js v24.22.3 with zero failures or skipped tests. The cases include the advertisement/email rules, protective wording, supported and unsupported email metadata, exact size boundaries, oversized fields, valid companion input, static builds, and gzip response bytes, MIME, path and method restrictions.
- After `npm run build`, the built site was served locally and `SCAMSHIELD_URL=http://127.0.0.1:4178/ node tests/browser/verify.mjs` passed all 26 permanent browser checks on Chromium 156.0.8078.79. These exercised the real interface, shared limit hints, oversized input, accepted boundaries, valid companion fields, examples, Clear, keyboard actions, accessibility names, contrast, desktop viewport layout, responsive layout, literal markup, network activity, storage, and reload.
- Desktop and mobile screenshots were inspected. The page wrapped long evidence at widths of 320, 375, 768, and 1280 CSS pixels, plus a zoom-equivalent width of 640 CSS pixels.
- Manual screen-reader speech, native browser zoom controls, physical devices, Firefox, and Safari remain untested. The [browser checklist](tests/browser/checklist.md) and [browser results](tests/browser/results.md) describe the coverage and remaining manual checks.
- The development server serves application assets and rejects requests for repository metadata and server-side files.

The following core measurements used Node.js v24.22.3 on Linux x64 with an AMD EPYC 9V74, using 20 warm-up runs and 100 measured samples per case.

| Fictional input | Length | Median ms | 95th percentile ms |
| --- | --- | --- | --- |
| Typical credential request | 56 | 0.034 | 0.151 |
| Ordinary message at the limit | 20,000 | 6.022 | 9.878 |
| Repeated links at the limit | 20,000 | 12.264 | 16.054 |
| Repeated credential requests at the limit | 20,000 | 11.212 | 17.915 |
| Whitespace-padded message at the limit | 20,000 | 3.180 | 3.446 |
| Oversized message | 1,000,000 | 0.011 | 0.013 |

These measurements cover the synchronous analyzer on the recorded cloud machine. Browser rendering and other devices require their own measurements.

## Team

- Member 1 handles setup, core analysis, core tests, the README, and integration. [Core implementation](https://github.com/dinuka0987/ScamShield/commit/ec3831ceb5650ec6ec0fb0855535b6b4c3e1a5ce)
- Member 2 handles the browser interface, browser and acceptance tests, and the demo. [Acceptance tests and documentation](https://github.com/dinuka0987/ScamShield/pull/2) · [Frontend implementation](https://github.com/dinuka0987/ScamShield/pull/3) · [Shared limit hints and browser coverage](https://github.com/dinuka0987/ScamShield/pull/7)

Both members use their own Codex chats and coordinate through GitHub PR discussions. The designated integrator reviews and tests the combined app before merging with individual commits preserved.

Codex assisted with development, tests, and documentation. The application uses local JavaScript rules at runtime.

## External reading

The project brief supplied these references, which are linked for background reading. Their content was not retrieved or validated during this implementation. The application has no third-party runtime dependencies or bundled third-party assets.

- [Central Bank of Sri Lanka advisory on electronic scams](https://www.cbsl.gov.lk/sites/default/files/cbslweb_documents/press/pr/press_20221212_e_scams_e.pdf)
- [Sri Lanka CERT Cyber Guardian, July 2024](https://www.cert.gov.lk/wp-content/uploads/cyber_gaurdian/issue10/July-News-Letter-2024-English.pdf)
