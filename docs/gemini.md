# Optional Gemini analysis

This feature is on `codex/gemini-integration`. The existing V1 analyzer stays
synchronous and local. The separate Gemini action accepts messages, ads,
pasted email headers/body, URLs as text, and optional images. It requests
English, Sinhala or Tamil explanations with a risk level, source quotes and
suggested next steps. It does not fetch submitted links, connect to mailboxes,
authenticate senders, inspect attachments, verify businesses or establish
real-world detection accuracy.

The implementation is ready to configure. No real Gemini key was available
during implementation, so a credentialed Google request and Vercel-hosted
end-to-end flow have **not been tested**. Automated integration checks use
explicitly simulated Google responses. They establish request/response and UI
behavior, not model quality or multilingual/OCR accuracy.

## Vercel setup

1. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/).
   Select a model available to your project that supports image inputs and
   JSON structured output. There is deliberately no hardcoded default model
   or automatic switch to a paid model. Check Google's current
   [pricing](https://ai.google.dev/gemini-api/docs/pricing),
   [quotas](https://ai.google.dev/gemini-api/docs/rate-limits) and
   [data-use terms](https://ai.google.dev/gemini-api/terms).
2. Import this repository into a Vercel project. Use the feature branch for
   initial review/testing, or merge the reviewed PR before a production
   release. The existing configuration builds `dist/` with `npm run build`;
   `api/gemini.js` is the separate Node serverless function. No install step
   or runtime dependencies are needed. Use Node.js 22 or newer.
3. Set the following Vercel environment variables for the deployment you are
   testing, then redeploy so both build-time and function settings take effect:

| Variable | Value |
| --- | --- |
| `GEMINI_API_KEY` | Your real key, as a server-side secret; never a public/frontend variable |
| `GEMINI_MODEL` | The exact available Gemini model ID chosen in AI Studio |
| `GEMINI_ALLOWED_ORIGINS` | Comma-separated exact frontend origins, for example `https://dinuka0987.github.io,https://YOUR-PROJECT.vercel.app` |
| `SCAMSHIELD_GEMINI_ENDPOINT` | `/api/gemini` when using the Vercel-hosted frontend |

An origin has no path or trailing slash. Add an intended preview origin
explicitly when testing it. The handler does not use wildcard CORS and does
not accept credential cookies. A GitHub Pages frontend needs a backend URL
that its users can access; Vercel preview/deployment protection may otherwise
return hosting authentication before the API handler runs.

The key is read only by the backend and sent to Google's fixed
`generativelanguage.googleapis.com` endpoint in the `x-goog-api-key` header.
The static build never copies `.env` files, `api/` or `src/server/`, and never
reads the API key into generated HTML/JavaScript. Keep populated `.env.local`
and Vercel settings out of Git and chat. `.env.example` contains no key.

## Keep GitHub Pages as the frontend

Once the Vercel backend is configured and reviewed, build the Pages frontend
with its public endpoint URL, from the source revision intended for release:

```sh
SCAMSHIELD_GEMINI_ENDPOINT=https://YOUR-PROJECT.vercel.app/api/gemini npm run build:pages
```

Publish the contents of `dist/` through the existing normal `gh-pages` branch
update. This build command does not publish anything. `/ScamShield/` asset and
navigation paths are preserved; the remote endpoint is not prefixed. A Pages
build rejects `/api/gemini` because Pages cannot run the backend. Without a
configured endpoint, the built frontend disables the AI action and preserves
local checks. No user-facing backend URL or key entry is required.

## Local use with a real key

```sh
cp .env.example .env.local
# Edit .env.local privately: set GEMINI_API_KEY and GEMINI_MODEL.
node --env-file=.env.local scripts/serve.js
```

Open `http://127.0.0.1:3000/`, choose Check for Fraud, open Optional Gemini
analysis and confirm consent. The development server supplies the same-origin
endpoint. The sample allowed origins include localhost/127.0.0.1 port 3000;
update them when selecting another port. This cloud environment also needs
network access to `generativelanguage.googleapis.com` for an actual call.

## Consent, images and result behavior

Nothing is sent for local checks or merely opening the AI panel. Each AI
submission needs consent. Text and links are sent as their current full values;
oversized or invalid fields are rejected without truncation or provider access.
Email checks send only the pasted headers/body, not mailbox access.

In Image mode, Include selected image is a separate choice. The browser
validates PNG/JPEG/WebP (8 MiB / 12 megapixels), normalizes it to a JPEG of at
most 1600 pixels per side / 2 MiB and removes file metadata through canvas
encoding. Gemini can read that image directly without local English OCR.
Turning image sharing off sends only reviewed text/links. Image transcription
in the result is model-reported and must be checked for mistakes; it is not an
independent verification of the image.

The server bounds request/response bytes, requests JSON output, checks the
schema and severity consistency, and requires exact source substrings for
findings. Image quotes must occur in Gemini's returned transcription. All
output is rendered as text, never HTML or clickable submitted links. A
separate AI result never replaces or downgrades the local rule result.

Editing input, changing mode/language/image sharing, clearing, withdrawing
consent or canceling aborts the pending browser request and suppresses late
results. Disconnecting also aborts the backend's provider request. Already
sent content cannot be recalled from Google. No input history or consent is
saved in browser storage. The application does not persist request bodies or
log content/keys; hosting and Google processing remain subject to their terms.

Missing configuration, quota exhaustion, refusals, invalid responses and
timeouts produce guidance without an AI verdict. The local checker remains
available. Provider timeout is 20 seconds; the browser cancels after 30 seconds.

## Usage controls

The proxy has per-instance limits: six requests per client per minute, sixty
requests per hour in total, and two concurrent provider calls. Optional
server settings `GEMINI_REQUESTS_PER_MINUTE` (1–60) and
`GEMINI_REQUESTS_PER_HOUR` (1–1000) adjust those limits. Client counters keep
only short-lived hashed IP identifiers in memory.

These counters reset on cold start and are not a distributed billing cap.
CORS is a browser restriction, not authentication; a non-browser client can
forge Origin. Use a dedicated Google project with deliberate provider quotas
and the intended free/billing settings; configure platform abuse controls for
a public production deployment. Neither this app nor model selection promises
unlimited/free usage. No model was selected or paid quota enabled here.

## Verification

```sh
npm test
npm run build
npm run build:pages
# With npm start in another terminal:
node tests/browser/verify.mjs
# Self-contained real HTTP/UI bridge with simulated Google responses:
node tests/browser/gemini.mjs
```

The separate fixture server binds loopback, uses a fictional key, and is never
imported by production code or copied into `dist/`. There is no simulation
flag/fallback in the application. A real Gemini/Vercel smoke test must still
be completed after your key, selected model and backend URL are configured.
