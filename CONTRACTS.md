SHARED CONTRACT V1
Module: src/analysis/analyze.js
Named synchronous export:
  analyze({ text = "", url = "", expectedDomain = "" } = {})

Always returns:
{
  level: "strong" | "review" | "low",
  findings: [
    {
      id: string,
      kind: "credential" | "urgency" | "url" | "offer",
      severity: "strong" | "review" | "info",
      evidence: string,
      explanation: string
    }
  ],
  nextStep: string,
  inputIssues: [
    {
      field: "text" | "url" | "expectedDomain" | "input",
      message: string
    }
  ],
  urls: [
    {
      original: string,
      hostname: string,
      expectedDomainMatch: boolean | null
    }
  ]
}

Evidence is an exact substring of submitted text/URL where applicable.
Findings must be deterministic and deduplicated.
No timestamps, network access, DOM access, or storage in the core.
Do not throw for ordinary invalid input.

UI labels:
strong -> "Strong warning signs"
review -> "Review recommended"
low -> "No obvious warning signs found. Verify independently."

An empty/entirely invalid submission returns inputIssues; the UI must
not present a reassuring low-level verdict when nothing was analyzable.
A malformed URL must not prevent valid accompanying text being checked.

Input size handling

The module additionally exports this frozen INPUT_LIMITS object.
  { text: 20000, url: 2048, expectedDomain: 2048 }

Limits use JavaScript String.length, matching HTML maxlength units (UTF-16).
An oversized field produces an inputIssues entry for that field and is skipped
before parsing or matching. Accepted fields are checked in full. Valid companion
fields are still checked. When no accepted input is analyzable, an input-level
issue suppresses a verdict in the UI as specified above.

These bounds also apply to whitespace around a submitted field. Extracted
links are covered by the text-field limit.

Advertisement and pasted-email checks (V1-compatible)

OCR is a browser input step, not part of analyze. Pass the reviewed/edited
recognized string through text; it receives the same 20,000-unit bound and
exact-evidence guarantees as manually pasted text. No image bytes reach core.

Additional offer signals are conservative English-language rules:
- Integer 90–100% off/discount or save/get percentage claims: review.
- Explicit prize/lottery/winner claims: review; a combined affirmative claim
  fee raises strong. Routine selection/game notifications are not prize claims.
- Guaranteed/risk-free return or rapid money-multiplication promises: review,
  unless an existing strong offer finding already explains the risk.
- Payment directions or restricted contact via WhatsApp/Telegram/private
  messaging: review. Bare phone numbers and email addresses are not risk signals.
- Protective/negated wording is excluded using the existing contextual helper.

Pasted plain-text email may begin with From:, optional Reply-To: and other
headers followed by an empty line and message text. One unambiguous ASCII email
address is required in a single From line for sender checks. From-domain
mismatch with a valid user-supplied expectedDomain and unrelated Reply-To
domains create review findings of kind url, with the exact address as evidence.
Expected domains retain normal hostname/subdomain handling and may be complete
HTTP/HTTPS URLs. Headers after the first empty line are body text, not identity
metadata. Plain addresses and display names with angle-bracket addresses are supported.
The leading block must contain only single-line header fields. Folded headers,
body text before From, trailing address text and ambiguous/duplicate sender
headers are not used to infer sender identity. An ambiguous Reply-To is skipped
while an unambiguous sender can still be compared.

This is not RFC email/MIME parsing, inbox access, SPF/DKIM/DMARC authentication,
attachment inspection, reputation lookup, image-authenticity verification,
or financial advice. Findings can be wrong; no signal proves an offer/sender
genuine or fake. The input and output shapes and severity values stay V1.

Optional Gemini HTTP contract (separate from analyze/V1)

POST /api/gemini, JSON content type, explicit consent:true and an allowed Origin.
Body: { consent:true, mode:"text"|"image"|"email", language:"en"|"si"|"ta",
  text:string, url:string, expectedDomain:string,
  image?:{ mimeType:"image/jpeg", data:canonicalBase64 } }
Text/URL/expected-domain bounds reuse INPUT_LIMITS. An invalid/oversized AI
request is rejected in full before provider access; V1 companion-field behavior
is unchanged for the independent local action. Normalized images are at most
2 MiB and 1600 pixels per side; the whole JSON body is at most 3,000,000 bytes.

Success: { assessment:{ level:"strong"|"review"|"low", summary:string,
  extractedText:string, findings:[{category, severity, source, evidence,
  explanation}], nextSteps:[string] }, language, model }
category: credential|pressure|offer|identity|link|other.
severity: strong|review|info. source: text|url|image.
Summary <=1200 units; at most 12 findings; evidence 1..500 units; explanation
1..1200 units; 1..5 next steps each 1..600 units. Evidence must be an exact
substring of its source. Image evidence is checked against the returned
model-reported extractedText (<=20000), not independently verified OCR.
Without an image, extractedText is empty. Level follows the strongest finding.

Failure: non-2xx { error:{code,message} }; no assessment or fallback AI verdict.
Responses are no-store. Quota/availability/configuration/validation errors and
timeouts leave the independent local checker available. No provider data or
timestamps are added to V1. Gemini must not fetch URLs or claim authentication.
Configuration, CORS/rate-limit scope and live-test limits: docs/gemini.md.
