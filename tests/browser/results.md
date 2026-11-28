# Browser verification results

On 2026-11-28, Chromium **156.0.8078.79** on Linux completed **20 checks, all
passed** against the actual local server and Member 1's analyzer. Tested UI and
verification source: `3a84717129376eb48f5681e6fbda20bc63d3fed7`, based on main
`c91900c`. Node.js: v24.22.3. No project dependencies were installed or added.

## Reproduce

From the repository root:

```sh
npm test
# In a separate terminal, keep the documented server running:
npm start
# With the server running and Chromium installed:
node tests/browser/verify.mjs
```

`npm test`: **35 passed, 0 failed, 0 skipped**. Acceptance-only command:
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
11. Exact Message, Website and Advertisement examples replace fields without auto-checking.
12. Repeated checks and input edits remove stale evidence.
13. Clear removes all fields, errors, hostnames and results, and returns input focus.
14. Literal HTML-like input and URL evidence render as text, without injected images,
    script, navigation or dialogs.
15. Actual Tab/Enter/Space events operate Check, Clear and an example; visible focus.
16. Accessibility tree exposes the three labelled textboxes and status live region.
17. Hints, placeholders, buttons and three concern states meet 4.5:1 text contrast;
    text-field boundaries meet 3:1 against their background.
18. No horizontal page overflow at 320, 375, 768 and 1280 CSS pixels, including a
    long deceptive link; also checked 640 CSS pixels as a 200%-zoom-equivalent width.
19. No requests during analysis; no storage writes, cookies, local/session storage,
    IndexedDB databases, caches, console calls or runtime errors in the exercised flow.
20. Reload shows no saved inputs or previous results.

The network trace contained only the document, local CSS, the frontend module,
and the three analyzer modules on initial load and reload. No submitted domain
was contacted. Network observation covers this tested sequence, not every
possible browser action or extension.

## Visual evidence and limits

The successful run wrote `desktop-empty.png`, `desktop-result.png`,
`mobile-result.png` and `results.json` into `/tmp/scamshield-evidence-dDbHbd`.
Desktop and mobile captures were inspected. Re-running prints a new artifact
directory; these temporary files are not committed or guaranteed to persist.

The initial browser-script keyboard simulation omitted Enter's text event;
that test-harness issue was corrected to send the complete key event. A startup
target-discovery race was also fixed with a bounded readiness wait. The final
run above passed without application workarounds or weakened assertions.

Manual screen-reader speech, native browser zoom controls, physical devices,
Firefox and Safari: **NOT RUN**. Accessibility-tree/status assertions do not
establish screen-reader speech quality. See `checklist.md` for the remaining checks.
