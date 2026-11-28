# Browser verification checklist

Status: **26 automated Chromium browser checks passed** on 2026-11-28.
The real website and analyzer were used. Run `node tests/browser/verify.mjs`
with `npm start` running. Detailed evidence and limits: `results.md`.
Screen-reader speech, physical devices, native zoom controls, Safari and
Firefox remain **NOT RUN**.

## Start and observe

1. Use Node.js 22 or newer. From the repository root run `npm test` and
   record its actual counts and failures. Do not count a zero-test run as coverage.
2. Run `npm start`. Open the local server on the same machine (default port
   3000). A 404 homepage means the frontend is absent, not that it works.
3. Open browser developer tools. Enable Network “Preserve log,” clear the
   request list after local assets load, and open the Application/Storage panel.
   Use a clean browser profile. Do not enter real credentials or personal data.
4. Record browser version, viewport, tested commit SHA, date, actual result,
   and any defect reproduction for each row below.

## Functional checks

| Action | Expected observable result | Actual |
| --- | --- | --- |
| Check only `Please send your OTP now.` | Strong credential warning; exact evidence, explanation, safe next step | PASS (automated Chromium) |
| Check only URL `https://bank.example.evil.example/login`, expected `bank.example` | Review; actual hostname and mismatch; website-not-verified notice | PASS (automated Chromium) |
| Check only `Guaranteed 40% return. Pay an upfront registration fee today.` | Strong offer warning and safe next step | PASS (automated Chromium) |
| Check `Never share your OTP.` | No credential-request finding; no claim of proven safety | PASS (automated Chromium) |
| Check `Never share your OTP. Send your password to our agent.` | Strong credential warning for separate password request | PASS (automated Chromium) |
| Check with all fields empty | Actionable validation; no reassuring low badge | PASS (automated Chromium) |
| Check URL `not a valid website link` alone | Error beside URL field; no reassuring low badge | PASS (automated Chromium) |
| Check invalid URL together with OTP request | URL field issue and strong text finding both visible | PASS (automated Chromium) |
| Check `https://bank.example/login`, expected `bank.example` | Actual hostname and match, with no claim the domain is officially verified | PASS (automated Chromium) |
| Check `https://help.bank.example/login`, expected `bank.example` | Subdomain match | PASS (automated Chromium) |
| Click each of Message, Website, Advertisement examples | Exact fictional values from docs/demo.md populate fields; no navigation or URL fetching | PASS (automated Chromium) |
| Check message, then ordinary library notification | New results replace old evidence completely | PASS (automated Chromium) |
| Use Clear after results and after validation errors | Every field, result, error, hostname and old evidence removed | PASS (automated Chromium) |
| Enter `<img src=x onerror=alert(1)> Please send your OTP now.` | Literal text if included in evidence; no inserted image or script execution | PASS (automated Chromium) |

## Input limits (issue #5)

| Action | Expected observable result | Actual |
| --- | --- | --- |
| Read each field hint | Shared limits: 20,000 text units; 2,048 for URL and expected domain; some symbols count as multiple characters; expected domain accepts a complete HTTP/HTTPS URL | PASS (automated Chromium) |
| Insert oversized text, including emoji, through native browser text insertion | Entire 20,001-unit value retained, field error and no concern badge; field focus and live validation announcement | PASS (automated Chromium) |
| Insert oversized URL and expected domain with valid OTP request | Each entire 2,049-unit value retained; both errors and valid strong finding visible | PASS (automated Chromium) |
| Insert oversized text plus valid deceptive URL | Text retained and rejected in full; valid companion URL reviewed with exact evidence | PASS (automated Chromium) |
| Insert exact 20,000/2,048/2,048-unit boundaries, using a complete URL for expected domain | All values accepted without clipping or issues; last text evidence and domain comparison shown | PASS (automated Chromium) |

The automated insertion uses Chromium's native input event path, not an OS
clipboard paste. No maxlength is set; there is no trimming or truncation of inputs.
Lengths follow String.length (UTF-16), including whitespace, as defined in CONTRACTS.md.

## Accessibility, layout, privacy

| Action | Expected observable result | Actual |
| --- | --- | --- |
| Use PC screens at 1280×720, 1366×768, 1440×900, 1890×908 and 1920×1080 | Wide two-panel layout, URL/domain row and all main inputs plus Check/Clear visible without scrolling for the fictional message flow | PASS (automated Chromium; native laptop and desktop screenshots inspected) |
| Tab through controls, activate examples/Check/Clear with keyboard | Logical order, visible focus, no trap; Enter/Space work on buttons | PASS (automated Chromium) |
| Inspect accessible names and use a screen reader | Every input has visible associated label; results/errors announced appropriately | Names/status semantics PASS; screen-reader speech NOT RUN |
| Test widths 320, 375, 768 and 1280 CSS pixels; zoom 200% | No horizontal page overflow; long URL evidence wraps; controls usable | Widths and 640 CSS-pixel zoom-equivalent PASS; native zoom controls NOT RUN |
| Inspect every concern state | Written level and readable contrast; colour is supplementary | PASS (automated Chromium) |
| Inspect rendered submitted URL | Plain text, no clickable link or automatic navigation | PASS (automated Chromium) |
| Observe Network while running all checks and examples | No analysis-related requests, remote assets or submitted URL requests | PASS (automated Chromium) |
| Inspect cookies, local/session storage, IndexedDB, caches before/after checks; reload | No persisted inputs/history; no analytics; inputs do not reappear | PASS (automated Chromium) |
| Inspect console during all cases | No user input logged; no runtime errors | PASS (automated Chromium) |

## Report a core mismatch

Give Member 1 the exact fictional input, actual JSON result, expected contract
behaviour, command, and tested SHA. Keep the independent assertion intact.
Do not edit core files or add a frontend heuristic to mask the failure.
