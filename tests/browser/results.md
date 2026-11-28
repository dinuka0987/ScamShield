# Browser verification results

## Optional Gemini integration — current run

The user authorized branch `codex/gemini-integration` from main `0163b65`
and selected a Vercel serverless backend. The synchronous local V1 analyzer
and its existing behavior are unchanged. AI analysis is a separate explicit
consent action, with text/email/URL inputs, optional normalized images and
English/Sinhala/Tamil explanation choices. Endpoint configuration is public;
the actual Google key remains in the server environment.

Validation on Node.js v24.22.3 / Chromium 156.0.8078.79:

- `npm test`: **106 passed, 0 failed, 0 skipped**. Fourteen new backend
  scenarios cover the real HTTP handler with a simulated upstream: consent,
  origins/method/JSON/body/image limits, exact evidence, language instructions,
  malformed/refused output, missing configuration, quota/timeouts, rate and
  concurrency bounds, disconnect cancellation, fixed provider destination and
  server-only key transport. Build/server regressions also check endpoint
  configuration and exclusion of backend/secrets from public files.
- `npm run build` and `npm run build:pages`: passed. The Pages build refuses
  an unusable same-origin API setting and preserves an explicit HTTPS backend
  URL. All ten pinned OCR asset/license hashes matched generated copies.
- Existing local-only real OCR/browser suite plus the new consent/disabled
  endpoint check: **39 passed** on the Node server and **39 passed** on
  generated `/ScamShield/` output. No content was transmitted for those local
  flows, including merely opening the optional AI panel.
- Separate full UI → HTTP bridge → simulated Google → UI flow: **12 passed**.
  It exercises consent gating, independent local/AI results, Sinhala/Tamil
  rendering, pasted email, real PNG-to-JPEG normalization without local OCR,
  text-only image mode, quota/errors, oversized input, cancel/edit/mode/Clear
  races, literal HTML evidence, responsive layout, keyboard focus, private key
  exclusion, storage and reload behavior. The production app has no simulated
  response switch or fabricated fallback verdict.

Local-only Node artifacts: `/tmp/scamshield-evidence-EAxJe3`.
Local-only Pages artifacts: `/tmp/scamshield-evidence-kdDE5f`.
AI fixture artifacts: `/tmp/scamshield-gemini-evidence-EDnfCw`, including a
`results.json` explicitly labeling Google replies as simulated.
Desktop/mobile captures were inspected. UI privacy copy and setup instructions
now distinguish local analysis from consented Google processing.

**Not run:** a real credentialed Gemini call or Vercel-hosted end-to-end test.
No Gemini key/model/backend URL was available; the user is configuring them.
Model quality, multilingual/image accuracy, current free-tier eligibility and
provider data-use terms were not verified. Manual screen-reader speech,
physical devices, native zoom, Firefox and Safari remain untested. No source
merge or production deployment was performed for this feature branch.
Configuration and remaining live-test steps: `docs/gemini.md`.

## Homepage-matched checker theme baseline

On 28 November 2026, the user requested only visual changes to make the
checker match the homepage: font treatment, colors, animation and buttons.
Starting from main `f00755455e16cd24ca5b4f440cdb5bef8142db6e`, the checker
now uses the homepage's navy background, blue/cyan/violet tokens, system font,
ring wordmark and gradient pill CTA. The input modes, example buttons,
OCR controls, fields, evidence and next-step cards use the same visual family.
Strong/review/low labels retain their distinct semantic colors.

Decorative grid/particles, entry reveals and the empty-state shield animate
only transform/opacity. Reduced motion disables animations and transitions;
forced colors hides decoration and preserves visible controls. No application
JavaScript, analyzer, copy, contract, routes, dependencies or homepage source
was changed. The screenshot helper now waits for finite page-entry/hover
effects while ignoring ambient loops, so captures show the completed UI.

Validation on Node.js v24.22.3 / Chromium 156.0.8078.79:

- `npm test`: **92 passed, 0 failed, 0 skipped**.
- `npm run build` and `npm run build:pages`: passed.
- Complete Chromium suite on the Node server: **38 passed**, including
  text/email results, validation, keyboard access, contrast, five PC sizes,
  mobile overflow, real PNG/JPEG/WebP OCR, cancellation and privacy checks.
- The same suite on generated output under `/ScamShield/`: **38 passed**.
- Eight targeted visual checks passed: exact homepage/checker palette and
  font-family comparison; heading/ring/pill styling; transform/opacity-only
  running animations; both CTA endpoint contrast ratios (**7.74:1, 6.46:1**);
  hover lift/glow without overflow; distinct concern colors; reduced motion;
  forced-color control visibility.

Node artifacts: `/tmp/scamshield-evidence-vQQl0c`.
Pages-prefix artifacts: `/tmp/scamshield-evidence-9r3sYK`.
Inspected desktop empty/result, homepage reference and mobile result captures:
`/workspace/scamshield-ui-preview/`. Targeted observations are recorded in
`theme-audit.json` in that directory. These are local, temporary artifacts.
No deployment was performed for this visual follow-up. Manual screen-reader
speech, native zoom, physical devices, Firefox and Safari remain untested.
Earlier runs below are historical.

## Homepage-first navigation baseline

The user requested opening the homepage first, then navigating to the checker.
The development server now serves home at `/` (and `/index.html`) and the
checker at `/fraud-checker`, including its trailing-slash/index aliases. The
homepage CTA points to that checker route; its brand link returns to `/`.
Static builds publish home as `dist/index.html` and the checker as
`dist/fraud-checker/index.html`, preserving one source for each page.

The routing work from `67cec38` was integrated with Member 1's compact-copy
cleanup from main `521d555`. All **91 automated tests** passed, including
updated development-server page fixtures and static page-output checks.
The complete **38-check Chromium suite** passed against both the Node server
(port 4176) and static output (port 4182). Its new initial test actually opens
home, clicks to the checker, returns home through the logo, and opens the
checker again before running all existing text/email/OCR/privacy checks.

Cancel may close a worker while DevTools monitoring attaches. The harness now
ignores a closed-session protocol error only when the exact target is confirmed
gone; application exceptions and all privacy assertions remain enforced. The
static suite passed after this harness correction. Seven separate homepage
layout/menu/contrast/reduced-motion checks also passed with the new CTA path.
Node.js v24.22.3 / Chromium 156.0.8078.79; no deployment was performed.

Node artifacts: `/tmp/scamshield-evidence-aH1AS3`.
Static artifacts: `/tmp/scamshield-evidence-EkT9Lm`.
The earlier evidence below is historical; remaining manual checks still apply.

## Compact checker copy baseline

On 28 November 2026, the user requested removing repeated instructions and
technical helper text from the checker. The text/URL/domain hint paragraphs,
character-limit notes, extra introductory copy and lower principles text were
removed. Image/email directions and routine recognition messages were shortened.
Field labels, accessible error associations, conditional validation, exact
result evidence, explanations and explicit OCR review/check remain available.

`npm test` passed **91 tests** on Node.js v24.22.3. After `npm run build`,
`SCAMSHIELD_URL=http://127.0.0.1:4184/ node tests/browser/verify.mjs` passed
**37 checks** on Chromium 156.0.8078.79. Existing expectations were updated for
the requested copy change. Input bounds, full-value preservation, conditional
errors, keyboard access, contrast, mobile layout, real PNG/JPEG/WebP recognition,
Cancel/Clear, network/storage monitoring and reload checks passed.

Desktop and mobile captures in `/tmp/scamshield-evidence-mJRcIK` were inspected.
These temporary artifacts may not persist. Earlier sections below record the
previous interface and its baseline measurements; persistent size hints are no
longer part of the current layout. The remaining manual coverage limits apply.

## Integrated OCR/email and conflict resolution baseline

On 2026-11-28, the candidate merging frontend `c63b3b8` with reviewed main
`bbb4b3a` passed **91 automated tests, 37 checker/OCR browser checks and
7 separate homepage checks** on Node.js v24.22.3 / Chromium 156.0.8078.79.
The README/server conflicts were resolved without modifying the homepage,
checker frontend or vendored assets. All independent core and server regression
tests from Member 1 are retained. The server fixture now exercises the real
model route and verifies that an unrelated existing gzip file remains blocked.

`npm run build` passed. The browser suites used the built `dist/` served on
local port 4182. Real PNG, JPEG and WebP recognition, editable and blank OCR
text, image-type/size/signature/pixel checks, Cancel/Clear worker termination,
email warnings, desktop/mobile layout and the original accessibility/privacy
assertions passed. Worker-level request monitoring allowed only fixed local
asset GETs, blob previews and bundled inline Wasm: no input in request paths,
queries or bodies, external requests, browser storage, console calls/errors,
or restored input was observed in the exercised flows.

Pinned vendor hashes and built copies were verified; the standalone homepage's
built bytes match its source. `node scripts/experiments.js` passed all 27
existing synthetic cases. The six core benchmark scenarios completed separately;
README records current measured timings and machine context, not OCR latency.

Checker/OCR artifacts: `/tmp/scamshield-evidence-hvqoe6`.
Homepage artifacts: `/tmp/scamshield-evidence-pEYtd7`.
These are temporary local test artifacts. Existing manual browser/device
limitations below remain; no Vercel deployment was performed.


## PC layout baseline

The desktop layout follow-up was tested on 2026-11-28 at source
`ad32ecaa5e4901d0740f01de76eafb165238551f`, based on main
`bc601c6961dbaf8feda20c1181bf946349b00b6e`. `npm test` passed **44 tests**;
the real Chromium harness passed **26 checks**, including one new desktop
regression scenario across five viewport sizes. Runtime: Node.js v24.22.3 and
Chromium 156.0.8078.79 on Linux.

At **1280×720, 1366×768, 1440×900, 1890×908 and 1920×1080** CSS pixels,
the input/results panels sit side by side, the URL/domain controls share a
row, and every primary input plus Check/Clear is inside the initial viewport
for the fictional message flow. The page uses at least 82% of screen width
and has no horizontal overflow in these checks. Long findings, validation,
resized textareas and text zoom can still grow the page naturally; content
is never cropped to force a fixed-height screen.

The existing mobile, keyboard, contrast, size-boundary, input-preservation,
network, storage, console and reload checks also passed. Native-viewport
captures `pc-1366x768.png` and `pc-1920x1080.png` in
`/tmp/scamshield-evidence-oYkLrh` were inspected. Unlike full-page captures,
these show exactly what fits on a laptop/monitor screen, without image resizing
or editing. Mobile capture is in the same run. Remaining manual checks below
are unchanged.

## Dark glass theme baseline

The user-requested dark theme was verified on 2026-11-28 at UI source
`668722b821fd2d156dd4b7e9ca35a83812f3a260`, based on integrated main
`db724a93498c1643ba594532e82d8bb66f26357c`. On Node.js v24.22.3 and Chromium
156.0.8078.79, `npm test` passed **44 tests** with zero failures or skipped
tests; `npm start` followed by `node tests/browser/verify.mjs` passed all
**25 browser checks**, including the existing readable-contrast, visible-focus,
input-boundary, mobile-overflow, input-preservation and privacy checks.

Desktop and mobile results were visually inspected. Actual screenshots and
the browser trace were produced in `/tmp/scamshield-evidence-zzPAyM`.
The theme uses local CSS gradients, translucent panels, backdrop blur, system
fonts and dark native controls. No new remote assets, scripts or dependencies.
Core source and behaviour are unchanged. The benchmark table below is the
earlier core measurement, not a new browser-rendering measurement for this theme.
Manual browser/device limitations at the end of this document still apply.

## Input-limit baseline evidence

On 2026-11-28, the issue #5 frontend follow-up completed **25 Chromium checks,
all passed** against the actual local server and Member 1's bounded analyzer.
Tested UI and verification source: `a0b278dc49d168b81261b4adde1df8649e54ad2e`,
based on merged main `d20f15c82317de74499a2bb0245b52be063a7168`.
Runtime: Chromium **156.0.8078.79**, Node.js v24.22.3, Linux x64. No project
dependencies were installed or added. This supersedes the original 20-check run.

## Reproduce

From the repository root:

```sh
npm test
# In a separate terminal, keep the documented server running:
npm start
# With the server running and Chromium installed:
node tests/browser/verify.mjs
```

`npm test`: **44 passed, 0 failed, 0 skipped** (29 core + 15 acceptance). Acceptance-only command:
`node --test tests/acceptance/*.test.js` (**15 passed**).

The browser script requires Node >=22 and an installed `chromium`, overridable
with `CHROMIUM_BIN`. `SCAMSHIELD_URL` can select a different local port; only
loopback hosts are accepted. It launches a fresh temporary browser profile,
uses an automatically assigned DevTools port, and cleans up its own browser.
It does not alter the application server or install packages.

## Actual passed checks

1. Message-only strong credential evidence, section order and live announcement.
2. Standalone deceptive URL, actual hostname, mismatch and non-clickable output.
3. Advertisement-only strong offer result and safe next step.
4. Protective OTP reminder, no credential warning and no proof-of-safety claim.
5. Protective reminder followed by a separate password request.
6. Empty input: actionable validation without any concern badge.
7. Invalid standalone URL: field error, focus and no reassuring verdict.
8. Invalid URL alongside valid text: both error and strong finding visible.
9. Exact and legitimate subdomain matches with explicit limitations.
10. Invalid expected domain alongside text: field issue and valid finding.
11. Visible hints use the shared INPUT_LIMITS values, are associated with their
    fields, clarify character counting, and do not clip content using maxlength.
12. Native browser insertion of 20,001 UTF-16 text units (including emoji) keeps
    the whole value, shows a field error and suppresses the verdict without evidence.
13. Oversized URL and expected-domain values each retain their full 2,049 units
    and their errors while a valid companion OTP request produces a strong result.
14. Oversized text keeps its complete value while a valid deceptive companion
    URL is analyzed; no evidence is manufactured from the rejected text.
15. Exact boundaries of 20,000 text units, 2,048 URL units and a 2,048-unit
    expected-domain HTTP/HTTPS URL are accepted in full, with exact final evidence.
16. Exact Message, Website and Advertisement examples replace fields without auto-checking.
17. Repeated checks and input edits remove stale evidence.
18. Clear removes all fields, errors, hostnames and results, and returns input focus.
19. Literal HTML-like input and URL evidence render as text, without injected images,
    script, navigation or dialogs.
20. Actual Tab/Enter/Space events operate Check, Clear and an example; visible focus.
21. Accessibility tree exposes the three labelled textboxes and status live region.
22. Hints, placeholders, buttons and three concern states meet 4.5:1 text contrast;
    text-field boundaries meet 3:1 against their background.
23. No horizontal page overflow at 320, 375, 768 and 1280 CSS pixels, including a
    long deceptive link; also checked 640 CSS pixels as a 200%-zoom-equivalent width.
24. No requests during analysis; no storage writes, cookies, local/session storage,
    IndexedDB databases, caches, console calls or runtime errors in the exercised flow.
25. Reload shows no saved inputs or previous results.

The network trace contained only the document, local CSS, the frontend module,
and the three analyzer modules on initial load and reload. No submitted domain
was contacted. Network observation covers this tested sequence, not every
possible browser action or extension.

## Visual evidence and limits

The successful run wrote `desktop-empty.png`, `desktop-result.png`,
`mobile-result.png`, `limit-errors-desktop.png` and `results.json` into
`/tmp/scamshield-evidence-Vip0GL`.
Desktop size-error and mobile result captures were inspected. Re-running prints a new artifact
directory; these temporary files are not committed or guaranteed to persist.

## Performance reproduction

`node scripts/benchmark.js` completed all six fictional scenarios on the same
merged core used above: Node.js v24.22.3, Linux x64, AMD EPYC 9V74 80-Core Processor.
The script uses 20 warm-up runs and 100 measured samples per scenario.

| Scenario | UTF-16 units | Median ms | Warm p95 ms |
| --- | --- | --- | --- |
| Typical credential request | 56 | 0.019 | 0.102 |
| Ordinary message at limit | 20,000 | 2.564 | 3.442 |
| Repeated links at limit | 20,000 | 4.566 | 5.050 |
| Repeated credentials at limit | 20,000 | 5.058 | 5.565 |
| Whitespace-padded message at limit | 20,000 | 0.329 | 0.407 |
| Rejected oversized message | 1,000,000 | 0.006 | 0.006 |

These are analyzer-only measurements from this run, not browser rendering times,
universal latency guarantees or measures of detection accuracy. Member 1's
benchmark and core source were not modified for this frontend follow-up.

## Remaining manual checks

Manual screen-reader speech, native browser zoom controls, physical devices,
Firefox and Safari: **NOT RUN**. Accessibility-tree/status assertions do not
establish screen-reader speech quality. See `checklist.md` for the remaining checks.
