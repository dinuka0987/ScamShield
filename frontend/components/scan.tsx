"use client";
import { useEffect, useState, useRef, FormEvent } from "react";
import Link from "next/link";
import {
  Globe,
  MessageSquare,
  Image as ImageIcon,
  ShieldCheck,
  Copy,
  Download,
  AlertTriangle,
  Check,
  Search,
} from "lucide-react";
import { api, mutate, riskLabel, ScanResult, User } from "@/lib/api";
import { Button, Notice } from "./ui";

export function HighlightedText({
  text,
  indicators,
}: {
  text: string;
  indicators: ScanResult["indicators"];
}) {
  const spans = indicators
    .map((item) => ({
      start: text.indexOf(item.evidence),
      text: item.evidence,
    }))
    .filter((item) => item.start >= 0)
    .sort((a, b) => a.start - b.start);
  let cursor = 0;
  const output: React.ReactNode[] = [];
  for (const [index, span] of spans.entries()) {
    if (span.start < cursor) continue;
    output.push(
      text.slice(cursor, span.start),
      <mark key={index}>{span.text}</mark>,
    );
    cursor = span.start + span.text.length;
  }
  output.push(text.slice(cursor));
  return <p className="pre-wrap">{output}</p>;
}

export function Result({ result }: { result: ScanResult }) {
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(result, null, 2));
      setStatus(
        "Copied. Results may contain private excerpts; share carefully.",
      );
    } catch {
      setStatus("Clipboard unavailable. Use Download report instead.");
    }
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(result, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `scamshield-${result.id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }
  return (
    <section
      className={"result " + result.risk_level}
      aria-label="Analysis result"
    >
      <div className="result-head">
        <div
          className="gauge"
          style={{ "--score": `${result.score}%` } as React.CSSProperties}
        >
          <div>
            <strong>{result.score}</strong>
            <span>/ 100 risk</span>
          </div>
        </div>
        <div>
          <span className="eyebrow">RISK ASSESSMENT</span>
          <h2>{riskLabel(result.risk_level)}</h2>
          <p>{result.summary}</p>
          <p className="muted">
            Confidence: {result.confidence} ·{" "}
            {new Date(result.timestamp).toLocaleString()} ·{" "}
            {result.saved ? "Saved to your history" : "Not saved"}
          </p>
        </div>
      </div>
      {result.url && (
        <p className="url-display">
          <Globe size={18} />
          <code>{result.url}</code>
        </p>
      )}
      {result.source_text && (
        <details>
          <summary>Original text with warning signs highlighted</summary>
          <HighlightedText
            text={result.source_text}
            indicators={result.indicators}
          />
        </details>
      )}
      {result.entities &&
        Object.values(result.entities).some((values) => values.length > 0) && (
          <details>
            <summary>Extracted contact details, links and amounts</summary>
            <p>
              Extraction does not verify ownership or fraud. Bare contact
              details do not increase the score.
            </p>
            <dl>
              {Object.entries(result.entities)
                .filter(([, values]) => values.length > 0)
                .map(([key, values]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{values.join(" · ")}</dd>
                  </div>
                ))}
            </dl>
          </details>
        )}
      <div className="two-col">
        <div>
          <h3>Warning signs</h3>
          {result.indicators.length ? (
            result.indicators.map((signal, i) => (
              <div className="indicator" key={i}>
                <strong>
                  <AlertTriangle size={16} />
                  {signal.type.replaceAll("_", " ")}{" "}
                  <span className="muted">+{signal.weight}</span>
                </strong>
                <mark>{signal.evidence}</mark>
                <p>{signal.explanation}</p>
              </div>
            ))
          ) : (
            <p>
              No matches in the available rules. This does not establish safety.
            </p>
          )}
          {result.positive_indicators.map((signal, i) => (
            <p key={i}>
              <Check size={16} /> {signal}
            </p>
          ))}
        </div>
        <div>
          <h3>Threat intelligence coverage</h3>
          {result.providers.map((p) => (
            <div className="provider" key={p.name}>
              <span>{p.name}</span>
              <span
                className={"badge " + (p.status === "checked" ? "teal" : "")}
              >
                {p.status.replaceAll("_", " ")}
              </span>
              {p.status === "checked" && (
                <small>
                  {p.detections} detections{p.note ? " · " + p.note : ""}
                </small>
              )}
            </div>
          ))}
          <h3>AI explanation</h3>
          {result.ai.status === "checked" ? (
            <p>{result.ai.assessment?.summary}</p>
          ) : (
            <p className="muted">
              {result.ai.status.replaceAll("_", " ")}. The score above comes
              from deterministic rules and available reputation evidence.
            </p>
          )}
        </div>
      </div>
      {result.extracted_text && (
        <details open>
          <summary>OCR extracted text — review for mistakes</summary>
          <pre>{result.extracted_text}</pre>
          <Link href="/analyze-message">
            Edit and analyze text in Message Analyzer
          </Link>
        </details>
      )}
      <h3>Recommended next steps</h3>
      <ul>
        {result.recommendations.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
      <details>
        <summary>Scoring and limitations</summary>
        <p>
          Weights are added once per signal class, capped at 100. Bands begin at{" "}
          {result.thresholds?.caution || 25} for caution,{" "}
          {result.thresholds?.suspicious || 50} for suspicious and{" "}
          {result.thresholds?.high || 75} for high risk. AI does not determine
          this score.
        </p>
        <ul>
          {result.limitations.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
        <p>Analysis ID: {result.id}</p>
      </details>
      <div className="actions">
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(
                `ScamShield risk assessment: ${result.score}/100 (${riskLabel(result.risk_level)}). Risk assessment is not a safety guarantee. Coverage: ${result.providers.map((p) => p.name + ": " + p.status).join("; ")}.`,
              );
              setStatus(
                "Copied a summary without submitted content, addresses or account details.",
              );
            } catch {
              setStatus("Clipboard unavailable.");
            }
          }}
        >
          Copy private-data-free summary
        </Button>
        <Button variant="outline" onClick={copy}>
          <Copy size={16} />
          Copy results
        </Button>
        <Button variant="outline" onClick={download}>
          <Download size={16} />
          Download report
        </Button>
        <Link className="button outline" href="/report">
          Report suspicious content
        </Link>
      </div>
      {status && <Notice>{status}</Notice>}
    </section>
  );
}

export function Scanner({
  initial = "url",
  user,
  compact = false,
  language = "en",
}: {
  initial?: "url" | "message" | "image";
  user: User | null;
  compact?: boolean;
  language?: string;
}) {
  const [kind, setKind] = useState(initial),
    [value, setValue] = useState(""),
    [file, setFile] = useState<File | null>(null),
    [preview, setPreview] = useState(""),
    [consentAI, setConsentAI] = useState(false),
    [consentReputation, setConsentReputation] = useState(false),
    [save, setSave] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [result, setResult] = useState<ScanResult | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setResult(null);
    try {
      let next: ScanResult;
      if (kind === "image") {
        if (!file) throw new Error("Choose an image first.");
        if (file.size > 8 * 1024 * 1024)
          throw new Error("The image must be at most 8 MB.");
        const data = new FormData();
        data.set("file", file);
        data.set("consent_ai", String(consentAI));
        data.set("consent_reputation", String(consentReputation));
        data.set("save", String(save));
        data.set("language", language);
        next = await api<ScanResult>("/scans/image", {
          method: "POST",
          body: data,
        });
      } else
        next = await mutate<ScanResult>("/scans/" + kind, {
          [kind === "url" ? "url" : "text"]: value,
          consent_ai: consentAI,
          consent_reputation: consentReputation,
          save,
          language,
        });
      setResult(next);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <section className="scanner panel">
        <div className="tabs" role="tablist" aria-label="Analysis type">
          {(
            [
              ["url", "Website URL", Globe],
              ["message", "Message", MessageSquare],
              ["image", "Screenshot", ImageIcon],
            ] as const
          ).map(([type, label, Icon]) => (
            <button
              key={type}
              role="tab"
              aria-selected={kind === type}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                  event.preventDefault();
                  const tabs = Array.from(
                    event.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>(
                      "[role=tab]",
                    ),
                  );
                  const index = tabs.indexOf(event.currentTarget);
                  const next =
                    tabs[
                      (index +
                        (event.key === "ArrowRight" ? 1 : tabs.length - 1)) %
                        tabs.length
                    ];
                  next.click();
                  next.focus();
                }
              }}
              onClick={() => {
                setKind(type);
                setValue("");
                setFile(null);
                setResult(null);
                setError("");
              }}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
        </div>
        <form onSubmit={submit}>
          <label htmlFor="scan-input">
            {kind === "url"
              ? "Paste a website address"
              : kind === "message"
                ? "Paste a suspicious message or email"
                : "Upload a screenshot or advertisement"}
          </label>
          {kind === "url" ? (
            <div className="scan-input">
              <Globe size={20} />
              <input
                id="scan-input"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                required
                maxLength={2048}
                placeholder="https://example.com/suspicious-link"
                autoComplete="off"
              />
              <Button disabled={busy}>
                <Search size={17} />
                {busy ? "Analyzing…" : "Check risk"}
              </Button>
            </div>
          ) : kind === "message" ? (
            <>
              <textarea
                id="scan-input"
                rows={compact ? 5 : 8}
                required
                maxLength={20000}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="Paste the message here. Remove private information first."
              />
              <span className="muted">
                {value.length.toLocaleString()} / 20,000 characters · English
                local rules
              </span>
            </>
          ) : (
            <>
              <input
                id="scan-input"
                type="file"
                ref={fileInput}
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  setFile(e.target.files?.[0] || null);
                  setResult(null);
                }}
                required
              />
              <p className="muted">
                PNG, JPEG or WEBP · up to 8 MB and 16 megapixels · local
                Tesseract OCR
              </p>
              {preview && (
                <div className="image-preview">
                  <img src={preview} alt="Selected screenshot preview" />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setFile(null);
                      if (fileInput.current) fileInput.current.value = "";
                    }}
                  >
                    Remove image
                  </Button>
                </div>
              )}
            </>
          )}
          <div className="consents">
            <label>
              <input
                type="checkbox"
                checked={consentReputation}
                onChange={(e) => setConsentReputation(e.target.checked)}
              />
              Allow the first URL to be sent to configured Google Safe Browsing,
              VirusTotal and URLhaus reputation services.
            </label>
            <label>
              <input
                type="checkbox"
                checked={consentAI}
                onChange={(e) => setConsentAI(e.target.checked)}
              />
              Allow submitted text or OCR text to be sent to the configured
              OpenAI service for an optional explanation.
            </label>
            {user && (
              <label>
                <input
                  type="checkbox"
                  checked={save}
                  onChange={(e) => setSave(e.target.checked)}
                />
                Save this analysis and its excerpts in my private history.
              </label>
            )}
          </div>
          <div className="actions">
            {kind !== "url" && (
              <Button disabled={busy}>
                {busy
                  ? "Analyzing…"
                  : "Analyze " + (kind === "image" ? "image" : "message")}
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setValue("");
                setFile(null);
                if (fileInput.current) fileInput.current.value = "";
                setResult(null);
                setError("");
              }}
            >
              Clear
            </Button>
            {kind !== "image" && (
              <button
                type="button"
                className="example"
                onClick={() =>
                  setValue(
                    kind === "url"
                      ? "https://paypal-account-verify.example/login"
                      : "Urgent! Your account is suspended. Send your OTP immediately and pay a gift card fee to restore access.",
                  )
                }
              >
                Try a fictional example
              </button>
            )}
          </div>
          <p className="privacy-line">
            <ShieldCheck size={15} />
            Submitted websites are never opened. External checks are optional.
            No result guarantees safety.
          </p>
          {busy && (
            <Notice>
              Checking local indicators
              {consentAI || consentReputation ? " and enabled providers" : ""}…
            </Notice>
          )}
          {error && <Notice error>{error}</Notice>}
        </form>
      </section>
      {result && <Result result={result} />}
    </>
  );
}
