# Member 2 handoff

## Contribution

- `tests/acceptance/analyze.test.js`: 15 independent acceptance cases against
  the real `analyze` export, using Node's built-in runner and strict assertions.
  Covers all 12 requested scenarios plus the default call, exact fictional
  message example, and deterministic/deduplicated output. The helper checks
  result shape and exact evidence substrings without assuming finding IDs.
- `tests/browser/checklist.md`: reproducible functional, keyboard, responsive,
  injection, network, and persistence checks, explicitly marked **NOT RUN**.
- `docs/demo.md`: a concise fictional-example demonstration with 1–2 minutes
  reserved for Q&A within the 4–5 minute slot.
- No dependencies, shared scripts, core analysis, or Member 1 files changed.

The UI is **not implemented yet**. The assignment explicitly requires the
real core acceptance checks to pass before website implementation. Fetched
`origin/main` at `bc73c516b9987fd3406c5e469d1b5d5f4d15a638` contains only setup;
it has no `src/analysis/analyze.js`, `src/web`, `index.html`, or existing tests.
`CONTRACTS.md` agrees with the supplied shared contract V1.

## Actual validation (2026-11-28)

Working directory: repository root. Runtime: Node.js v24.22.3.

| Command/check | Actual result |
| --- | --- |
| `node --test tests/acceptance/*.test.js` | Exit 1: `ERR_MODULE_NOT_FOUND` for `src/analysis/analyze.js`; one failed test-file load, zero acceptance cases executed |
| `npm test` | Same missing-core failure; zero pass, one failed test-file load |
| `node --check tests/acceptance/analyze.test.js` | Pass (syntax only) |
| `git diff --check` | Pass |
| Browser checks | **NOT RUN**; website and analyzer absent |
| `git fetch origin` | Succeeded; latest baseline is setup only |
| GitHub identity API | Forbidden; current network policy does not allow `api.github.com` |

The missing module is an integration prerequisite, not an observed analyzer
logic failure. No cases have been skipped, mocked, or weakened to report green.

## Required next steps for Member 1

1. Publish the real core at `src/analysis/analyze.js` with the named synchronous
   `analyze` export, and the core tests. Keep the shared V1 contract.
2. Member 2 fetches `origin/main`, merges it normally into `codex/frontend`,
   and runs `npm test`. Any behavioural failure gets a minimal reproduction;
   Member 2 does not patch the core or conceal it behind UI logic.
3. After those checks pass, Member 2 builds the owned frontend, imports the
   real analyzer, runs browser checks, and replaces pending documentation with
   actual evidence. No backend, extra dependencies, remote assets, link
   fetching, or persisted input are needed.
4. Review the feature PR into `main`. Member 1 is the designated integrator.
   Do not merge this incomplete handoff as a finished website.

Only push `codex/frontend` to `dinuka0987/ScamShield`; never force-push or push
feature changes directly to `main`. The final chat handoff records the actual
push/PR outcome and commit SHA. A PR URL must not be inferred from a compare URL.

## README contribution notes for Member 1

After implementation and validation, incorporate the following information
into the shared README, adjusting it to actual results:

- Use Node.js 22 or newer. Run all tests with `npm test`; run only independent
  acceptance tests with `node --test tests/acceptance/*.test.js`.
- Run the local server with `npm start`. Its default port is 3000; `PORT`
  can override it. The frontend and analyzer must exist before it serves the app.
- The planned checker accepts a message/ad, website link, or both, with an
  optional expected domain. That expected domain is user-supplied, not verified.
- Results explain visible warning signs and a safe next step. No warning
  signs does not prove safety, and the website itself has not been verified.
- Fictional demonstration: `docs/demo.md`. Browser checklist and actual
  verification status: `tests/browser/checklist.md`.
- Do not claim the planned frontend or its privacy properties are verified
  until implementation and browser validation are complete.
