# Security and privacy design

## Trust boundaries

Inputs, reports, OCR and AI replies are untrusted data. React text rendering escapes them. Submitted URLs are parsed lexically, never resolved, connected to, followed or loaded in an iframe/browser. Only fixed provider hosts can receive consented lookups. Private IP literals, local hostnames, embedded credentials, unsafe schemes/ports, control characters and nonstandard numeric host spellings are rejected. DNS rebinding and redirect SSRF are avoided by not resolving/fetching user destinations at all.

Argon2id hashes passwords. Random session/recovery tokens are stored hashed. Login attempts are rate-limited with account lockout after five failures. Login requires verification. Recovery links are one-use and expire after an hour. Password reset revokes all sessions. Session rotation, absolute/idle limits, role-change revocation and bans are checked in the backend. Cookies are HttpOnly/SameSite=Lax; production requires Secure/HTTPS. Unsafe requests require an exact allowed Origin, including multipart actions. The proxy forwards no user-supplied backend destination.

All private reads/deletes use owner filters; administrators use a backend role dependency. Public registration cannot choose roles. Admin bootstrap is an explicit local command. Moderation, user management, content changes and scoring configuration append audit records. Server session state is authoritative on every request; hiding a link is never the authorization mechanism.

## Uploads and data

Request limits precede bounded reads. PNG/JPEG/WEBP signatures must agree with MIME; Pillow verifies decoded images, limits pixels, rejects animation and exposes decode errors. OCR has a 15-second limit and temporary files are managed by pytesseract. Scanner bytes are not persisted. Optional report evidence is re-encoded without metadata/source filenames, resized and stored privately; owner/admin checks protect retrieval. No report details/evidence become public automatically.

Saved scan content requires explicit save consent and can be deleted individually/all. Scores are reproducible sums of documented weights, never model guesses. AI evidence must be an exact source substring and output must match a bounded schema. Missing providers remain not checked/unavailable/rate-limited. No absent listing, HTTPS address or low score proves safety.

## Launch limitations

This is not a completed independent security audit. The in-process limiter and VirusTotal counters do not coordinate replicas or survive restarts. Use ingress/shared controls and service-side budgets. Account creation still exposes a duplicate-account conflict; recovery is generic. SQL queries use SQLAlchemy parameters; admin-authored free-form public summaries need human privacy review. Demo content is fictional and no automated threat feed importer is enabled.

No content security policy with nonces, MFA, self-service account deletion, full report/audit retention policy or distributed abuse controls has been shipped. Complete those according to deployment needs. Review the request-boundary/body-limit behavior at the actual ingress. No real AI/reputation credentials or SMTP delivery were available for live verification. Human review is required for Sinhala/Tamil security translations and model-quality evaluation. See `status.md` for the requirement gaps.
