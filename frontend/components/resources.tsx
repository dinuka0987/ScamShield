"use client";
import { useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import {
  BookOpen,
  Bookmark as BookmarkIcon,
  CheckCircle,
  GraduationCap,
  AlertTriangle,
} from "lucide-react";
import { api, mutate, Collection, Resource, User } from "@/lib/api";
import { Button, Notice, Empty } from "./ui";

export function ResourceList({
  kind,
  saved = false,
}: {
  kind: "article" | "alert" | "community";
  saved?: boolean;
}) {
  const [data, setData] = useState<Collection | null>(null),
    [error, setError] = useState(""),
    [q, setQ] = useState(""),
    [category, setCategory] = useState(""),
    [page, setPage] = useState(1),
    [query, setQuery] = useState("");
  const endpoint = saved
    ? "/learning/bookmarks"
    : kind === "article"
      ? "/learning/articles"
      : kind === "alert"
        ? "/alerts"
        : "/community/search";
  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get("q") || "";
    setQ(initial.slice(0, 100));
    setQuery(initial.slice(0, 100));
  }, []);
  useEffect(() => {
    let live = true;
    setData(null);
    setError("");
    api<Collection>(
      endpoint +
        "?" +
        new URLSearchParams({ q: query, category, page: String(page) }),
    )
      .then((value) => {
        if (live) setData(value);
      })
      .catch((err) => {
        if (live) setError(err.message);
      });
    return () => {
      live = false;
    };
  }, [endpoint, query, category, page]);
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">
          {kind === "article"
            ? "KNOWLEDGE IS YOUR FIRST DEFENSE"
            : kind === "alert"
              ? "STAY INFORMED"
              : "MODERATED COMMUNITY INTELLIGENCE"}
        </span>
        <h1>
          {saved
            ? "Your saved articles"
            : kind === "article"
              ? "Small lessons. Stronger instincts."
              : kind === "alert"
                ? "Scam alerts"
                : "Recognize the patterns together."}
        </h1>
        <p>
          {kind === "community"
            ? "Only administrator-reviewed summaries are public. Report counts are not proof, and no listing does not establish safety."
            : kind === "article"
              ? "Practical, beginner-friendly guidance for everyday digital life."
              : "Curated warnings with clear sources and practical actions. No alerts are invented."}
        </p>
      </div>
      <form
        className="filterbar"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(q);
          setPage(1);
        }}
      >
        <label>
          Search
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            maxLength={100}
            placeholder="Search topics…"
          />
        </label>
        <label>
          Category
          <input
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            maxLength={80}
            placeholder="All categories"
          />
        </label>
        <Button>Search</Button>
      </form>
      {error && <Notice error>{error}</Notice>}
      {!data && !error && <Notice>Loading…</Notice>}
      {data && (
        <>
          <p className="muted">
            {data.total} {data.total === 1 ? "result" : "results"}
          </p>
          <div className="card-grid">
            {data.items.map((row) => (
              <article className="content-card panel" key={row.id}>
                <span className="tag">{row.category}</span>
                {kind === "community" ? (
                  <>
                    <h2>Reviewed community warning</h2>
                    <p>{row.summary}</p>
                    <span className="muted">
                      Verified by administrator ·{" "}
                      {new Date(row.created_at).toLocaleDateString()}
                    </span>
                  </>
                ) : (
                  <>
                    <div className="card-icon">
                      {kind === "article" ? <BookOpen /> : <AlertTriangle />}
                    </div>
                    <h2>
                      <Link
                        href={
                          (kind === "article" ? "/learn/" : "/alerts/") +
                          row.slug
                        }
                      >
                        {row.title}
                      </Link>
                    </h2>
                    <p>{String(row.data.body || "").slice(0, 180)}…</p>
                    <div className="card-foot">
                      <span>
                        {row.data.difficulty ||
                          row.data.threat_level ||
                          "Awareness"}
                      </span>
                      <span>
                        {row.data.reading_minutes
                          ? `${row.data.reading_minutes} min read`
                          : "Read alert"}
                      </span>
                    </div>
                    {saved && (
                      <Button
                        variant="ghost"
                        onClick={async () => {
                          try {
                            await api("/learning/bookmarks/" + row.id, {
                              method: "DELETE",
                            });
                            setData({
                              ...data,
                              items: data.items.filter(
                                (item) => item.id !== row.id,
                              ),
                              total: data.total - 1,
                            });
                          } catch (err) {
                            setError((err as Error).message);
                          }
                        }}
                      >
                        Remove bookmark
                      </Button>
                    )}
                  </>
                )}
              </article>
            ))}
          </div>
          {!data.items.length && (
            <Empty>
              {saved
                ? "You have no saved articles. Open a lesson and select Save article."
                : kind === "community"
                  ? "No reviewed summaries match this search. Submit a private report if you have information."
                  : "No content matches. Try another search or run the documented seed command for original learning content."}
            </Empty>
          )}
          {!saved && (
            <div className="pagination">
              <Button
                variant="outline"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <span>Page {page}</span>
              <Button
                variant="outline"
                disabled={page * data.page_size >= data.total}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}

export function Article({
  id,
  kind,
  user,
}: {
  id: string;
  kind: "article" | "alert";
  user: User | null;
}) {
  const [row, setRow] = useState<Resource | null>(null),
    [error, setError] = useState(""),
    [status, setStatus] = useState(""),
    [answer, setAnswer] = useState(""),
    [feedback, setFeedback] = useState<{
      correct: boolean;
      explanation: string;
    } | null>(null);
  useEffect(() => {
    let live = true;
    api<Resource>(
      (kind === "article" ? "/learning/articles/" : "/alerts/") + id,
    )
      .then((data) => {
        if (live) setRow(data);
      })
      .catch((err) => {
        if (live) setError(err.message);
      });
    return () => {
      live = false;
    };
  }, [id, kind]);
  if (!row)
    return error ? (
      <Notice error>{error}</Notice>
    ) : (
      <Notice>Loading content…</Notice>
    );
  async function bookmark() {
    try {
      await mutate("/learning/bookmarks", { content_id: row!.id });
      setStatus("Article saved.");
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function quiz(e: FormEvent) {
    e.preventDefault();
    try {
      setFeedback(
        await mutate("/learning/progress", { content_id: row!.id, answer }),
      );
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <article className="reading">
      <Link href={kind === "article" ? "/learn" : "/alerts"}>
        Back to {kind === "article" ? "learning center" : "alerts"}
      </Link>
      <span className="eyebrow">
        {row.category} · {row.data.difficulty || "AWARENESS"}
      </span>
      <h1>{row.title}</h1>
      <p className="muted">
        {kind === "article"
          ? `${row.data.reading_minutes || 3} min read · Original ScamShield educational content`
          : `Published ${new Date(row.created_at).toLocaleDateString()}`}
      </p>
      <div className="article-body">
        {String(row.data.body || "")
          .split("\n\n")
          .map((paragraph, i) => (
            <p key={i}>{paragraph}</p>
          ))}
      </div>
      {row.data.source && <p>Source: {row.data.source}</p>}
      {kind === "article" && (
        <>
          <Button variant="outline" onClick={bookmark}>
            <BookmarkIcon size={17} />
            Save article
          </Button>
          {!user && (
            <p className="muted">
              Sign in to save articles and lesson progress.
            </p>
          )}
          {row.data.question && (
            <form className="panel quiz" onSubmit={quiz}>
              <GraduationCap />
              <h2>Check your understanding</h2>
              <p>{row.data.question}</p>
              {(row.data.options || []).map((option) => (
                <label className="choice" key={option}>
                  <input
                    type="radio"
                    name="answer"
                    value={option}
                    required
                    onChange={() => setAnswer(option)}
                  />
                  {option}
                </label>
              ))}
              <Button disabled={!answer || !user}>Check answer</Button>
              {feedback && (
                <Notice>
                  {feedback.correct ? "Correct." : "Review this lesson."}{" "}
                  {feedback.explanation}
                </Notice>
              )}
            </form>
          )}
        </>
      )}
      {error && <Notice error>{error}</Notice>}
      {status && <Notice>{status}</Notice>}
    </article>
  );
}

export function Simulator({ user }: { user: User | null }) {
  const [rows, setRows] = useState<Resource[]>([]),
    [index, setIndex] = useState(0),
    [difficulty, setDifficulty] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [feedback, setFeedback] = useState<{
      correct: boolean;
      answer: string;
      explanation: string;
      tip: string;
      points: number;
    } | null>(null),
    [busy, setBusy] = useState(false),
    [score, setScore] = useState(0),
    [answered, setAnswered] = useState(0);
  useEffect(() => {
    let live = true;
    setLoading(true);
    api<Collection>(
      "/simulator/scenarios?" + new URLSearchParams({ difficulty }),
    )
      .then((data) => {
        if (live) {
          setRows(data.items);
          setIndex(0);
          setFeedback(null);
        }
      })
      .catch((err) => {
        if (live) setError(err.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [difficulty]);
  async function choose(answer: string) {
    setBusy(true);
    setError("");
    try {
      const result = await mutate<{
        correct: boolean;
        answer: string;
        explanation: string;
        tip: string;
        points: number;
      }>("/simulator/attempts", { content_id: rows[index].id, answer });
      setFeedback(result);
      setScore((s) => s + (result.correct ? 1 : 0));
      setAnswered((n) => n + 1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">PRACTICE IN A SAFE SPACE</span>
        <h1>Would you spot the warning signs?</h1>
        <p>
          Fictional scenarios. Real skills. Nothing here links to a real scam.
        </p>
      </div>
      <div className="simulator panel">
        <div className="sim-toolbar">
          <label>
            Difficulty
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
            >
              <option value="">All levels</option>
              <option>beginner</option>
              <option>intermediate</option>
              <option>advanced</option>
            </select>
          </label>
          <span>
            {score} / {answered} correct this session
          </span>
        </div>
        {loading ? (
          <Notice>Loading scenarios…</Notice>
        ) : rows.length ? (
          <>
            <div className="scenario-meta">
              <span className="tag">{rows[index].category}</span>
              <span>
                Scenario {index + 1} of {rows.length} ·{" "}
                {String(rows[index].data.difficulty)}
              </span>
            </div>
            <h2>{rows[index].title}</h2>
            <blockquote>{String(rows[index].data.body)}</blockquote>
            {!feedback ? (
              <div className="actions">
                <Button disabled={busy} onClick={() => choose("scam")}>
                  <AlertTriangle size={18} />
                  Likely scam
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => choose("legitimate")}
                >
                  <CheckCircle size={18} />
                  Likely legitimate
                </Button>
              </div>
            ) : (
              <>
                <Notice>
                  {feedback.correct
                    ? "You spotted it."
                    : "Let’s look more closely."}{" "}
                  {feedback.explanation}
                </Notice>
                <p>
                  <strong>Safety tip:</strong> {feedback.tip}
                </p>
                <Button
                  onClick={() => {
                    setIndex((index + 1) % rows.length);
                    setFeedback(null);
                  }}
                >
                  {index === rows.length - 1
                    ? "Replay scenarios"
                    : "Next scenario"}
                </Button>
              </>
            )}
            <p className="muted">
              {user
                ? "Your first answer to each scenario counts toward your saved awareness accuracy. Replays do not earn more progress."
                : "Guest practice is not saved. Sign in to track your first attempts and achievements."}
            </p>
          </>
        ) : (
          <Empty>No scenarios are published yet. Run the seed command.</Empty>
        )}
        {error && <Notice error>{error}</Notice>}
      </div>
    </>
  );
}

export function ReportForm() {
  const [status, setStatus] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      data = new FormData(form);
    setError("");
    setStatus("");
    setBusy(true);
    try {
      const attachment = data.get("evidence");
      data.delete("evidence");
      const body = Object.fromEntries(data.entries());
      const payload = {
        ...body,
        consent: data.get("consent") === "on",
        anonymous: data.get("anonymous") === "on",
      };
      let result: { message: string };
      if (attachment instanceof File && attachment.size) {
        if (attachment.size > 8 * 1024 * 1024)
          throw new Error("Evidence image exceeds 8 MB.");
        const upload = new FormData();
        upload.set("payload", JSON.stringify(payload));
        upload.set("file", attachment);
        result = await api("/reports/with-evidence", {
          method: "POST",
          body: upload,
        });
      } else result = await mutate("/reports", payload);
      setStatus(result.message);
      form.reset();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">HELP OTHERS STAY ONE STEP AHEAD</span>
        <h1>Report a suspected scam</h1>
        <p>
          Submissions are private until reviewed. Remove unnecessary personal
          information and never include passwords or one-time codes.
        </p>
      </div>
      <form className="panel form-panel" onSubmit={submit}>
        <div className="two-col">
          <label>
            Report type
            <select name="kind" required>
              {[
                "url",
                "phone",
                "email",
                "social",
                "message",
                "advertisement",
                "other",
              ].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            Category
            <input
              name="category"
              required
              maxLength={80}
              placeholder="For example: phishing"
            />
          </label>
        </div>
        <label>
          Title
          <input name="title" required minLength={5} maxLength={180} />
        </label>
        <label>
          What happened?
          <textarea
            name="description"
            required
            minLength={20}
            maxLength={10000}
            rows={6}
          />
        </label>
        <div className="two-col">
          <label>
            Suspicious URL (optional)
            <input name="url" maxLength={2048} />
          </label>
          <label>
            Phone (optional)
            <input name="phone" maxLength={50} />
          </label>
          <label>
            Email (optional)
            <input name="email" maxLength={254} />
          </label>
          <label>
            Social platform (optional)
            <input name="platform" maxLength={80} />
          </label>
          <label>
            Account identifier (optional)
            <input name="account" maxLength={180} />
          </label>
          <label>
            Incident date (optional)
            <input name="incident_date" type="date" />
          </label>
        </div>
        <label>
          Evidence screenshot (optional)
          <input
            name="evidence"
            type="file"
            accept="image/png,image/jpeg,image/webp"
          />
          <small>
            Up to 8 MB. Remove personal information first. Evidence is stored
            privately for reviewers.
          </small>
        </label>
        <label className="checkline">
          <input name="anonymous" type="checkbox" />
          Submit anonymously (not linked to my account; no private status
          tracking)
        </label>
        <label className="checkline">
          <input name="consent" type="checkbox" required />I consent to storing
          this report for review and have removed unnecessary private
          information.
        </label>
        <Button disabled={busy}>
          {busy ? "Submitting…" : "Submit private report"}
        </Button>
        {status && <Notice>{status}</Notice>}
        {error && <Notice error>{error}</Notice>}
      </form>
    </>
  );
}
