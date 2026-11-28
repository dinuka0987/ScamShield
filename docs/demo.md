# ScamShield demonstration

This script demonstrates the **local checker**. The optional Gemini action is
separate and sends approved content to Google; see `gemini.md` for setup.
Do not present simulated integration-test replies as live Gemini output.

## The decision

Before clicking, sending credentials, or paying, ask: “What warning signs
are visible, and what is a safe next step?” ScamShield offers local,
explainable checks. It cannot certify that a person, offer, or website is safe.
All examples below are fictional; `.example` domains are reserved examples.

## Readiness

The website imports Member 1's real `src/analysis/analyze.js`. The core and
independent acceptance tests passed before frontend implementation. The final
feature branch passed 106 automated tests, 39 local-only Chromium checks and
12 additional Gemini UI/HTTP checks with simulated Google responses. Results and
remaining manual checks are recorded in `tests/browser/results.md`.
Run `npm test`, `npm start`, and `node tests/browser/verify.mjs` before rehearsal.
Keep the local server running while using the page. No mock results are used.

## Presentation and Q&A (4–5 minutes total)

Aim for about 3 minutes of presentation and leave 1–2 minutes for questions.
No official competition cutoff was supplied. If one is supplied, stop at it
and reserve the final 30 minutes for integration, tests, rehearsal, and submission.

1. **0:00–0:25 — Problem and privacy.** Explain the decision above. Analysis
   for this local action stays in the browser, with no account, runtime AI, submitted-link fetching,
   or saved history. Browser verification observed no requests during analysis,
   no persisted input, and only local application files loaded.
2. **0:25–1:10 — Message.** Use the Message example:
   `Your account will be blocked. Send your OTP to our agent immediately.`
   Expect a strong credential warning with exact input evidence, an
   explanation, and the real core's next step. Explain that the user should
   not send an OTP and should contact the institution independently.
3. **1:10–1:55 — Standalone website.** Clear the text and use
   `https://bank.example.evil.example/login`, expected domain `bank.example`.
   Show actual hostname `bank.example.evil.example` and a mismatch requiring
   review. The familiar name is only a prefix of another domain. The expected
   domain was supplied by the user; it has not been independently authenticated.
   Say: “The website itself has not been verified.” Do not open the link.
4. **1:55–2:35 — Advertisement.** Use the Advertisement example:
   `Guaranteed 40% return. Pay an upfront registration fee today.`
   Expect a strong offer warning. Explain the evidence and the core's safe
   next step; avoid paying or sharing details before independent verification.
5. **2:35–3:00 — Comparison, if time permits.** Check `Never share your OTP.`
   It must not be treated as a request for credentials. Explain that no
   obvious warning signs does not prove safety. Clear all inputs and results.
6. **Remaining time — Q&A.** Be candid about rule coverage, missed scams,
   false positives, and the absence of reputation lookup or website verification.

## Rehearsal checklist

- Run `npm test`, then `npm start` from the repository root.
- Complete `tests/browser/checklist.md` against the actual website.
- Check a narrow viewport and keyboard use; keep links non-clickable.
- Use the three exact fictional examples above consistently.
- Rehearse the exact sequence and keep network/storage panels available if
  asked about privacy. Automated browser checks verified no analysis-related
  requests or stored input; do not claim offline installation or a service worker.
- Member 1 integrates the PR after checking the latest `main` and running tests.
