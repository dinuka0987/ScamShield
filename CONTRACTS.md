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
