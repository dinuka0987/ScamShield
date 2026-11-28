# ScamShield

ScamShield helps people assess suspicious messages, links, and ads before clicking, sharing credentials, or paying. The browser checker accepts message/ad text, a complete HTTP or HTTPS URL, image/screenshot text recognized locally, and pasted plain-text email headers/body. An expected domain is optional. It explains the evidence and gives one safe next step.

Optional Gemini analysis adds a separate, consent-based opinion on text,
emails and included images, with English/Sinhala/Tamil explanations. A Node
backend keeps the key private; the original local checker stays available.
See [Gemini configuration and limits](docs/gemini.md). A real key/model and
backend deployment must be configured before the AI action can work live.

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

The development server opens the homepage at `http://127.0.0.1:3000/`. Click **Check for Fraud** to open `/fraud-checker`. Click the checker’s ScamShield logo to return home. Open the server address in a browser on the same machine. No dependency installation or build step is required. `PORT=4173 npm start` selects a different port.

The local server serves the pinned gzip model at `src/web/vendor/ocr/eng.traineddata.gz` as `application/gzip`, preserving its compressed bytes without a `Content-Encoding` header. Other gzip paths remain blocked.

For browser verification, keep `npm start` running in one terminal, then run this in another terminal with Chromium installed.

```sh
node tests/browser/verify.mjs
```

`CHROMIUM_BIN` can select an installed Chromium-compatible executable. `SCAMSHIELD_URL` can select a different loopback server address. For a locally served GitHub Pages build, set `SCAMSHIELD_BASE_PATH=/ScamShield/` and use a URL ending in `/ScamShield/`; the browser checks retain the homepage/checker navigation and use the prefixed asset allowlist. Chromium is a development test tool.

The analyzer's callable interface and result fields are in [CONTRACTS.md](CONTRACTS.md).

For GitHub Pages at `/ScamShield/`, run `npm run build:pages`. It runs the normal static build, prefixes local HTML asset/navigation paths for the project address, and adds `.nojekyll`. Module imports, OCR assets and licence bytes stay unchanged. Publish the contents of `dist/` to the `gh-pages` branch and select that branch with `/ (root)` in the repository’s Pages settings. Rebuild and update that branch when application changes should go live. The build command itself does not publish a site.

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

Paste the original message or ad wording, a complete link, or both. Leave out personal and confidential details. Enter an expected domain only when you already know it independently. Click Check for warning signs to see the evidence, explanation, and next step. Clear removes all inputs, image previews, OCR workers, errors and results.

Message/ad text accepts up to 20,000 characters. The URL and expected-domain fields each accept up to 2,048. Limits use JavaScript/HTML string-length units (UTF-16), including surrounding whitespace. Shorten a field when its size error appears. Accepted companion fields are still checked. The core validates field sizes before parsing and preserves the original evidence from accepted input. The compact form shows size errors when needed instead of displaying technical limit paragraphs under every field.

Choose **Image / screenshot** to select a PNG, JPEG or WebP (at most 8 MiB / 12 megapixels). Choose **Extract text**, wait for the local English OCR, then review/correct the editable text before pressing Check. Recognition does not automatically produce a verdict. Cancel stops the OCR worker; Clear also removes the file/preview. SVG, PDF, GIF, attachments, handwriting and other OCR languages are unsupported. OCR can misread or miss text; it does not authenticate an image or offer.

Choose **Email** to paste From:, optional Reply-To:, Subject: and other plain-text header lines, an empty line, and the message body. The expected domain can be a domain or complete HTTP/HTTPS URL. No mailbox connection, HTML rendering, RFC/MIME decoding, attachment inspection, or SPF/DKIM/DMARC check is performed. Folded headers, text before the leading header block, and duplicate/ambiguous sender headers are not used for identity comparison. Supported address forms and metadata limitations are documented in CONTRACTS.md. The fictional email button demonstrates mismatched sender/reply domains and an OTP request.

The animated homepage is the default `/` page. Its **Check for Fraud** link opens `/fraud-checker`, where the existing text, image/OCR and email tools are available. The original `/src/web/home.html` URL remains a homepage alias. Static builds publish the homepage as `dist/index.html` and the checker as `dist/fraud-checker/index.html`; both pages keep the existing absolute local asset URLs.

The Message, Website, and Advertisement buttons load fictional examples for you to check. The [demo guide](docs/demo.md) walks through all three.

Run `node scripts/experiments.js` to compare 27 fictional cases with their expected functional outputs. `node scripts/experiments.js --json` exports the full inputs, expectations, actual results, and checks as JSON. The short fixtures are in [tests/core/fixtures/experiments.json](tests/core/fixtures/experiments.json), and the runner generates three oversized-field cases from `INPUT_LIMITS`.

These team-authored examples exercise the documented rules. A matching-case count measures consistency with those examples. Real-world detection accuracy requires independent labelled data.

## Privacy and limitations

The default Check for warning signs action uses local JavaScript rules with no remote analysis calls. OCR uses a locally bundled Tesseract model in a worker, separate from those rules. The page uses local files and system fonts. Text/link checks use loaded modules; OCR additionally needs the bundled code/model served from this app’s own origin. No offline installation or service-worker cache is provided. There are no accounts, database, analytics, or saved input history. Submitted links are inspected as text and remain non-clickable. Their content and redirects are never fetched.

Analyze with Gemini is a separate opt-in action. It sends current text/links
and any included, resized image through the configured backend to Google.
The consent disclosure explains that data transfer. Google/hosting data-use
terms apply; this action is not local-only. API keys never enter the frontend.
AI results are fallible, remain separate from local results, and do not prove
that a sender, site or offer is genuine. Free-tier eligibility/quotas depend on
the selected model/account and must be checked in Google AI Studio.

The local-only browser verification observed only fixed same-origin application/OCR asset loads, blob previews and inline Wasm data, with no content transmission. Separate Gemini integration tests verify the consented API path using explicitly simulated Google responses, not a live key/model. No input history or consent is persisted; OCR language caching is disabled. Test profiles and screenshots use fictional inputs. Live Gemini quality and Vercel-hosted operation remain unverified until configured.

The rules are English-language heuristics and can miss scams or flag legitimate messages. ScamShield does not verify websites, check reputation, scan for malware, or guarantee safety. An expected domain is user-supplied, and a matching hostname does not establish that it is official. Look up an official contact or website independently before acting.

## Verification

- The optional Gemini feature branch passed **106 automated tests**, **39 local-only browser checks** on each of the Node server and Pages output, and **12 additional UI/HTTP integration checks using simulated Google responses**. Both builds passed. A credentialed Gemini/Vercel smoke test and model-quality evaluation remain pending user configuration; see [setup and verification](docs/gemini.md).
- On 28 November 2026, `npm test` passed 91 tests on Node.js v24.22.3 with zero failures or skipped tests. The cases include the advertisement/email rules, protective wording, supported and unsupported email metadata, exact size boundaries, oversized fields, valid companion input, static builds, and gzip response bytes, MIME, path and method restrictions.
- After `npm run build`, the built site was served locally and `SCAMSHIELD_URL=http://127.0.0.1:4182/ node tests/browser/verify.mjs` passed all 38 permanent browser checks on Chromium 156.0.8078.79. These include homepage-first navigation and the return-home link, real PNG/JPEG/WebP OCR, edited/blank text, invalid/disguised/oversized images, Cancel/Clear worker termination, email and ad warnings, and the prior keyboard, desktop/mobile, contrast, limits, network/storage and reload checks. Worker network events are monitored too; only fixed asset GETs are allowed, with no input in paths, queries or bodies.
- The homepage-first routing update passed the same 38-check suite against both the Node development server and the locally served static build. Homepage/checker output bytes and all pinned OCR assets were verified.
- Seven independent homepage smoke checks passed for branding and the checker link, desktop/tablet/mobile overflow, mobile menu and keyboard focus, reduced motion, local resource loading and empty storage. The CTA opened the functional checker.
- Desktop and mobile screenshots were inspected. The page wrapped long evidence at widths of 320, 375, 768, and 1280 CSS pixels, plus a zoom-equivalent width of 640 CSS pixels.
- Manual screen-reader speech, native browser zoom controls, physical devices, Firefox, and Safari remain untested. The [browser checklist](tests/browser/checklist.md) and [browser results](tests/browser/results.md) describe the coverage and remaining manual checks.
- The development server serves application assets and rejects requests for repository metadata and server-side files. The model-only gzip route was checked against its exact compressed bytes with no Content-Encoding. All 10 vendored asset/license hashes matched both the provenance manifest and built copies; three official npm archives matched their recorded integrity, and nine bundled runtime/license files matched those archives byte-for-byte.

The following core measurements used Node.js v24.22.3 on Linux x64 with an AMD EPYC 9V74, using 20 warm-up runs and 100 measured samples per case.

| Fictional input | Length | Median ms | 95th percentile ms |
| --- | --- | --- | --- |
| Typical credential request | 56 | 0.040 | 0.155 |
| Ordinary message at the limit | 20,000 | 7.263 | 19.401 |
| Repeated links at the limit | 20,000 | 13.023 | 22.867 |
| Repeated credential requests at the limit | 20,000 | 11.667 | 17.154 |
| Whitespace-padded message at the limit | 20,000 | 3.319 | 3.664 |
| Oversized message | 1,000,000 | 0.012 | 0.014 |

These measurements cover the synchronous analyzer on the recorded cloud machine. OCR, browser rendering and other devices require separate measurements.

## Team

- Member 1 handles setup, core analysis, core tests, the README, and integration. [Core implementation](https://github.com/dinuka0987/ScamShield/commit/ec3831ceb5650ec6ec0fb0855535b6b4c3e1a5ce)
- Member 2 handles the browser interface, browser and acceptance tests, and the demo. [Acceptance tests and documentation](https://github.com/dinuka0987/ScamShield/pull/2) · [Frontend implementation](https://github.com/dinuka0987/ScamShield/pull/3) · [Shared limit hints and browser coverage](https://github.com/dinuka0987/ScamShield/pull/7)

Both members use their own Codex chats and coordinate through GitHub PR discussions. The designated integrator reviews and tests the combined app before merging with individual commits preserved.

Codex assisted with development, tests, and documentation. The application uses local JavaScript rules at runtime.

## External reading

The project brief supplied these references, which are linked for background reading. Their content was not retrieved or validated during this implementation. The risk analyzer has no third-party dependencies. Image recognition bundles pinned Tesseract.js 6.0.1, tesseract.js-core 6.0.0 and English data 1.0.0 (about 11 MB of local assets). Licenses, transitive notices and package/file integrity records are in [src/web/vendor/ocr](src/web/vendor/ocr/README.md). Assets were retrieved from npm with normal integrity/TLS verification; no runtime CDN fallback is configured.

- [Central Bank of Sri Lanka advisory on electronic scams](https://www.cbsl.gov.lk/sites/default/files/cbslweb_documents/press/pr/press_20221212_e_scams_e.pdf)
- [Sri Lanka CERT Cyber Guardian, July 2024](https://www.cert.gov.lk/wp-content/uploads/cyber_gaurdian/issue10/July-News-Letter-2024-English.pdf)
