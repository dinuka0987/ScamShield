# Providers and free services

Public documentation checked 2026-11-29. No credentialed live calls were made in this workspace.

Each reputation adapter has an independent enable flag/key, fixed HTTPS destination, eight-second timeout and no redirects. URLs are data, never destinations. Messages check at most their first extracted URL externally, with a coverage notice. No private result caching is implemented.

* [Google lookup API](https://developers.google.com/safe-browsing/v4/lookup-api): POST `v4/threatMatches:find`; empty matches mean no known listing, not safety. [Usage limits](https://developers.google.com/safe-browsing/v4/usage-limits) restrict noncommercial use.
* [VirusTotal report](https://docs.virustotal.com/reference/url-info): GET URL-safe base64 identifier, no padding. Unknown records remain unknown; report age can limit relevance. [Public limits](https://docs.virustotal.com/reference/public-vs-premium-api) are enforced per process, but reset on restart; production needs project-wide quota controls.
* [URLhaus query API](https://urlhaus-api.abuse.ch/): POST `/v1/url/`, `Auth-Key` header and form `url`; `ok` is a listing, `no_results` no known listing. Free account key required; review [fair-use/commercial conditions](https://urlhaus.abuse.ch/api/). Covers malware distribution, not all phishing.
* PhishTank is optional and unimplemented, with no misleading fake status result.

OpenAI uses a configured model, strict JSON schema, 2,200 completion-token bound and 20-second timeout. [Official structured-output documentation](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=chat) describes compatible models/refusals. Evidence must match supplied text. Invalid JSON/refusals/timeouts discard AI output while preserving deterministic analysis. No tools, URL fetches or execution hooks. Automatic retries are deliberately omitted to avoid repeated disclosures/charges; users can explicitly retry. This differs from the requested retry policy.

`OPENAI_VISION_MODEL` is reserved for a future raw-image adapter. Current images use local OCR followed by text analysis, and raw bytes never reach OpenAI. No free OpenAI access is assumed. Configure provider-side budgets and abuse controls before activation.

Tesseract is free/local. Native development needs the executable and configured packs; Docker installs eng/sin/tam. MIME/signature/pixel/size bounds precede OCR. Output is untrusted and editable through Message Analyzer. OCR does not authenticate an image.

SMTP uses STARTTLS with a ten-second socket timeout. Verification/requested recovery work; in-app moderation notifications honor preferences. Email alert preference is stored, but alert distribution remains unimplemented. Development email goes to an ignored local outbox. Production refuses to start without SMTP configuration.
