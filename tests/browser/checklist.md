# Browser verification checklist

Status: **NOT RUN**. The published baseline does not yet contain the real
analyzer or website. This checklist is executable by a tester once both exist;
it is not evidence of a successful browser run.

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
| Check only `Please send your OTP now.` | Strong credential warning; exact evidence, explanation, safe next step | NOT RUN |
| Check only URL `https://bank.example.evil.example/login`, expected `bank.example` | Review; actual hostname and mismatch; website-not-verified notice | NOT RUN |
| Check only `Guaranteed 40% return. Pay an upfront registration fee today.` | Strong offer warning and safe next step | NOT RUN |
| Check `Never share your OTP.` | No credential-request finding; no claim of proven safety | NOT RUN |
| Check `Never share your OTP. Send your password to our agent.` | Strong credential warning for separate password request | NOT RUN |
| Check with all fields empty | Actionable validation; no reassuring low badge | NOT RUN |
| Check URL `not a valid website link` alone | Error beside URL field; no reassuring low badge | NOT RUN |
| Check invalid URL together with OTP request | URL field issue and strong text finding both visible | NOT RUN |
| Check `https://bank.example/login`, expected `bank.example` | Actual hostname and match, with no claim the domain is officially verified | NOT RUN |
| Check `https://help.bank.example/login`, expected `bank.example` | Subdomain match | NOT RUN |
| Click each of Message, Website, Advertisement examples | Exact fictional values from docs/demo.md populate fields; no navigation or URL fetching | NOT RUN |
| Check message, then ordinary library notification | New results replace old evidence completely | NOT RUN |
| Use Clear after results and after validation errors | Every field, result, error, hostname and old evidence removed | NOT RUN |
| Enter `<img src=x onerror=alert(1)> Please send your OTP now.` | Literal text if included in evidence; no inserted image or script execution | NOT RUN |

## Accessibility, layout, privacy

| Action | Expected observable result | Actual |
| --- | --- | --- |
| Tab through controls, activate examples/Check/Clear with keyboard | Logical order, visible focus, no trap; Enter/Space work on buttons | NOT RUN |
| Inspect accessible names and use a screen reader | Every input has visible associated label; results/errors announced appropriately | NOT RUN |
| Test widths 320, 375, 768 and 1280 CSS pixels; zoom 200% | No horizontal page overflow; long URL evidence wraps; controls usable | NOT RUN |
| Inspect every concern state | Written level and readable contrast; colour is supplementary | NOT RUN |
| Inspect rendered submitted URL | Plain text, no clickable link or automatic navigation | NOT RUN |
| Observe Network while running all checks and examples | No analysis-related requests, remote assets or submitted URL requests | NOT RUN |
| Inspect cookies, local/session storage, IndexedDB, caches before/after checks; reload | No persisted inputs/history; no analytics; inputs do not reappear | NOT RUN |
| Inspect console during all cases | No user input logged; no runtime errors | NOT RUN |

## Report a core mismatch

Give Member 1 the exact fictional input, actual JSON result, expected contract
behaviour, command, and tested SHA. Keep the independent assertion intact.
Do not edit core files or add a frontend heuristic to mask the failure.
