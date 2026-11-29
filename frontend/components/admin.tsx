"use client";
import { useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { api, mutate, Collection, Resource } from "@/lib/api";
import { Button, Notice, Empty } from "./ui";
import { MetricsChart } from "./dashboard";

type Analytics = {
  total_users: number;
  active_users: number;
  total_scans: number;
  high_risk: number;
  reports: number;
  verified_reports: number;
  by_type: Record<string, number>;
  risk_distribution: Record<string, number>;
  scans_per_day: Record<string, number>;
};
export function Admin({ path }: { path: string }) {
  const section = path.split("/")[2] || "analytics",
    identifier = path.split("/")[3];
  const [error, setError] = useState(""),
    [status, setStatus] = useState(""),
    [stats, setStats] = useState<Analytics | null>(null),
    [rows, setRows] = useState<Resource[]>([]),
    [total, setTotal] = useState(0),
    [page, setPage] = useState(1),
    [version, setVersion] = useState(0),
    [loading, setLoading] = useState(true),
    [editor, setEditor] = useState<Resource | null>(null),
    [weights, setWeights] = useState(""),
    [thresholds, setThresholds] = useState(""),
    [providers, setProviders] = useState<{ name: string; status: string }[]>(
      [],
    ),
    [audit, setAudit] = useState<
      { id: string; action: string; target: string; created_at: string }[]
    >([]);
  const contentKind =
    section === "alerts" ? "alert" : section === "categories" ? "category" : "";
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    let task: Promise<unknown>;
    if (section === "analytics")
      task = api<Analytics>("/admin/analytics").then((data) => {
        if (live) setStats(data);
      });
    else if (section === "settings")
      task = Promise.all([
        api<{
          weights: Record<string, number>;
          thresholds: Record<string, number>;
        }>("/admin/settings"),
        api<{ items: { name: string; status: string }[] }>("/admin/providers"),
        api<{
          items: {
            id: string;
            action: string;
            target: string;
            created_at: string;
          }[];
        }>("/admin/audit-logs"),
      ]).then(([settings, providers, logs]) => {
        if (live) {
          setWeights(JSON.stringify(settings.weights, null, 2));
          setThresholds(JSON.stringify(settings.thresholds, null, 2));
          setProviders(providers.items);
          setAudit(logs.items);
        }
      });
    else if (identifier && section === "reports")
      task = api<Resource>("/reports/" + identifier).then((row) => {
        if (live) setEditor(row);
      });
    else
      task = api<Collection>(
        "/admin/" +
          (["users", "reports"].includes(section) ? section : "content") +
          "?" +
          new URLSearchParams({ kind: contentKind, page: String(page) }),
      ).then((data) => {
        if (live) {
          setRows(data.items);
          setTotal(data.total);
        }
      });
    task
      .catch((err) => {
        if (live) setError(err.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [section, identifier, version, contentKind, page]);
  async function saveReport(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editor) return;
    const form = new FormData(e.currentTarget);
    try {
      await mutate(
        "/admin/reports/" + editor.id,
        {
          status: form.get("status"),
          public_summary: form.get("public_summary"),
        },
        "PATCH",
      );
      setStatus("Moderation saved and recorded in the audit log.");
      setVersion((n) => n + 1);
    } catch (err) {
      setError((err as Error).message);
    }
  }
  async function saveContent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    try {
      const data = {
        kind: form.get("kind"),
        slug: form.get("slug"),
        title: form.get("title"),
        category: form.get("category"),
        published: form.get("published") === "on",
        data: JSON.parse(String(form.get("data"))),
      };
      await mutate(
        "/admin/content" + (editor ? "/" + editor.id : ""),
        data,
        editor ? "PUT" : "POST",
      );
      setEditor(null);
      setStatus("Content saved.");
      setVersion((n) => n + 1);
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">
          ADMINISTRATION · ALL CHANGES ARE AUDITED
        </span>
        <h1>
          {section === "analytics"
            ? "Platform overview"
            : section === "users"
              ? "User management"
              : section === "reports"
                ? "Report moderation"
                : section === "settings"
                  ? "System configuration"
                  : section === "alerts"
                    ? "Scam alerts"
                    : section === "categories"
                      ? "Scam categories"
                      : "Learning content and scenarios"}
        </h1>
      </div>
      <nav className="admin-nav">
        {[
          ["analytics", "Overview"],
          ["users", "Users"],
          ["reports", "Reports"],
          ["content", "Content"],
          ["alerts", "Alerts"],
          ["categories", "Categories"],
          ["settings", "Settings"],
        ].map(([href, label]) => (
          <Link key={href} href={"/admin/" + href}>
            {label}
          </Link>
        ))}
      </nav>
      {error && <Notice error>{error}</Notice>}
      {status && <Notice>{status}</Notice>}
      {loading && <Notice>Loading administrator data…</Notice>}
      {section === "analytics" && stats && (
        <>
          <div className="stat-grid">
            {Object.entries({
              Users: stats.total_users,
              "Active sessions": stats.active_users,
              Scans: stats.total_scans,
              "High-risk scans": stats.high_risk,
              Reports: stats.reports,
              "Verified reports": stats.verified_reports,
            }).map(([label, count]) => (
              <div className="panel stat" key={label}>
                <span>{label}</span>
                <strong>{count}</strong>
              </div>
            ))}
          </div>
          <div className="two-col">
            <section className="panel">
              <h2>Scans by type</h2>
              <MetricsChart data={stats.by_type} />
            </section>
            <section className="panel">
              <h2>Risk distribution</h2>
              <MetricsChart data={stats.risk_distribution} />
            </section>
          </div>
          <section className="panel">
            <h2>Scans per day</h2>
            <MetricsChart data={stats.scans_per_day} />
          </section>
          <p className="muted">
            Metrics are calculated from stored records. Unsaved guest checks are
            not retained or counted. Active users means distinct accounts with
            an unexpired session.
          </p>
        </>
      )}
      {section === "users" && !loading && (
        <div className="panel table-wrap">
          <table>
            <caption>Registered users</caption>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td>{row.email}</td>
                  <td>{row.role}</td>
                  <td>{row.banned ? "Banned" : "Active"}</td>
                  <td>
                    <Button
                      variant="outline"
                      onClick={async () => {
                        if (
                          !confirm(
                            `${row.banned ? "Unban" : "Ban"} this account?`,
                          )
                        )
                          return;
                        try {
                          await mutate(
                            "/admin/users/" + row.id,
                            { banned: !row.banned, role: row.role },
                            "PATCH",
                          );
                          setVersion((n) => n + 1);
                        } catch (err) {
                          setError((err as Error).message);
                        }
                      }}
                    >
                      {row.banned ? "Unban" : "Ban"}
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={async () => {
                        const role = row.role === "admin" ? "user" : "admin";
                        if (!confirm(`Change this account role to ${role}?`))
                          return;
                        try {
                          await mutate(
                            "/admin/users/" + row.id,
                            { banned: row.banned, role },
                            "PATCH",
                          );
                          setVersion((n) => n + 1);
                        } catch (err) {
                          setError((err as Error).message);
                        }
                      }}
                    >
                      Change role
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {section === "reports" && !identifier && !loading && (
        <div className="panel">
          {rows.length ? (
            rows.map((row) => (
              <div className="history-row" key={row.id}>
                <div>
                  <Link href={"/admin/reports/" + row.id}>{row.title}</Link>
                  <small>
                    {row.category} · {row.status}
                  </small>
                </div>
                <Link href={"/admin/reports/" + row.id}>Review report</Link>
              </div>
            ))
          ) : (
            <Empty>No reports to review.</Empty>
          )}
        </div>
      )}
      {section === "reports" && identifier && editor && (
        <div className="two-col">
          <section className="panel">
            <h2>{editor.title}</h2>
            <p className="pre-wrap">{editor.description}</p>
            <h3>Private details</h3>
            <dl>
              {Object.entries(editor.details || {})
                .filter(([key, value]) => key !== "has_evidence" && value)
                .map(([key, value]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd className="break-word">{value}</dd>
                  </div>
                ))}
            </dl>
            {editor.details?.has_evidence && (
              <div className="image-preview">
                <h3>Private screenshot evidence</h3>
                <img
                  src={"/api/v1/reports/" + editor.id + "/evidence"}
                  alt="Privately submitted report evidence"
                />
              </div>
            )}
          </section>
          <form className="panel form-panel" onSubmit={saveReport}>
            <h2>Review decision</h2>
            <label>
              Status
              <select name="status" defaultValue={editor.status}>
                {[
                  "submitted",
                  "under_review",
                  "verified",
                  "rejected",
                  "resolved",
                ].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              Privacy-safe public summary
              <textarea
                name="public_summary"
                defaultValue={editor.public_summary}
                maxLength={2000}
                rows={7}
              />
            </label>
            <p className="muted">
              Only this summary and category become public when verified. Remove
              names, phone numbers, email addresses and sensitive details.
              Verify claims independently before publication.
            </p>
            <Button>Save moderation</Button>
          </form>
        </div>
      )}
      {["content", "alerts", "categories"].includes(section) && (
        <>
          <div className="two-col">
            <section className="panel">
              <h2>Published and draft content</h2>
              {rows.map((row) => (
                <div className="content-admin" key={row.id}>
                  <div>
                    <strong>{row.title}</strong>
                    <small>
                      {row.kind} · {row.published ? "Published" : "Draft"}
                    </small>
                  </div>
                  <div className="actions">
                    <Button variant="outline" onClick={() => setEditor(row)}>
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={async () => {
                        if (!confirm("Unpublish this item?")) return;
                        try {
                          await api("/admin/content/" + row.id, {
                            method: "DELETE",
                          });
                          setVersion((n) => n + 1);
                        } catch (err) {
                          setError((err as Error).message);
                        }
                      }}
                    >
                      Unpublish
                    </Button>
                  </div>
                </div>
              ))}
            </section>
            <form
              className="panel form-panel"
              onSubmit={saveContent}
              key={editor?.id || "new"}
            >
              <h2>{editor ? "Edit item" : "Create item"}</h2>
              <label>
                Type
                <select
                  name="kind"
                  defaultValue={editor?.kind || contentKind || "article"}
                >
                  {["article", "alert", "scenario", "category", "brand"].map(
                    (value) => (
                      <option key={value}>{value}</option>
                    ),
                  )}
                </select>
              </label>
              <label>
                Title
                <input
                  name="title"
                  required
                  defaultValue={editor?.title}
                  maxLength={180}
                />
              </label>
              <label>
                Slug
                <input
                  name="slug"
                  required
                  pattern="[a-z0-9-]+"
                  defaultValue={editor?.slug}
                  maxLength={180}
                />
              </label>
              <label>
                Category
                <input
                  name="category"
                  required
                  defaultValue={editor?.category}
                  maxLength={80}
                />
              </label>
              <label>
                Content details (JSON)
                <textarea
                  name="data"
                  rows={12}
                  required
                  defaultValue={JSON.stringify(
                    editor?.data || {
                      body: "",
                      difficulty: "beginner",
                      reading_minutes: 3,
                    },
                    null,
                    2,
                  )}
                />
              </label>
              <details>
                <summary>Content format guide</summary>
                <p>
                  Articles use body, question, options and answer. Scenarios use
                  body, difficulty, answer (scam or legitimate), explanation and
                  tip. Alerts use body, source and threat_level. Brands use
                  domains (array of official hostnames).
                </p>
              </details>
              <label className="checkline">
                <input
                  name="published"
                  type="checkbox"
                  defaultChecked={editor?.published}
                />
                Published
              </label>
              <div className="actions">
                <Button>Save content</Button>
                {editor && (
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() => setEditor(null)}
                  >
                    Cancel edit
                  </Button>
                )}
              </div>
            </form>
          </div>
        </>
      )}
      {section === "settings" && !loading && (
        <>
          <div className="two-col">
            <form
              className="panel form-panel"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const result = await mutate<{
                    weights: Record<string, number>;
                  }>("/admin/settings", JSON.parse(weights), "PATCH");
                  setWeights(JSON.stringify(result.weights, null, 2));
                  setStatus(
                    "Scoring weights updated. Existing saved scans are unchanged.",
                  );
                } catch (err) {
                  setError((err as Error).message);
                }
              }}
            >
              <h2>Risk weights</h2>
              <label>
                Each signal weight (0–100)
                <textarea
                  rows={17}
                  value={weights}
                  onChange={(e) => setWeights(e.target.value)}
                />
              </label>
              <p className="muted">
                One weight per signal class; sum capped at 100. Changing weights
                affects future scans.
              </p>
              <Button>Save weights</Button>
            </form>
            <section className="panel">
              <h2>Provider configuration status</h2>
              {providers.map((provider) => (
                <div className="provider" key={provider.name}>
                  <span>{provider.name}</span>
                  <span className="badge">
                    {provider.status.replaceAll("_", " ")}
                  </span>
                </div>
              ))}
              <p className="muted">
                This is configuration status, not a live availability test.
                Configure credentials and enable each provider in the server
                environment. No secrets are displayed here.
              </p>
            </section>
          </div>
          <section className="panel">
            <form
              className="form-panel"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await mutate(
                    "/admin/thresholds",
                    JSON.parse(thresholds),
                    "PATCH",
                  );
                  setStatus("Risk thresholds saved for future scans.");
                } catch (err) {
                  setError((err as Error).message);
                }
              }}
            >
              <h2>Risk thresholds</h2>
              <label>
                Ascending minimum scores for caution, suspicious and high
                <textarea
                  rows={5}
                  value={thresholds}
                  onChange={(e) => setThresholds(e.target.value)}
                />
              </label>
              <Button>Save thresholds</Button>
            </form>
            <h2>Audit log</h2>
            {audit.length ? (
              audit.map((row) => (
                <p key={row.id}>
                  {new Date(row.created_at).toLocaleString()} · {row.action} ·{" "}
                  {row.target}
                </p>
              ))
            ) : (
              <Empty>No administrator actions recorded yet.</Empty>
            )}
          </section>
        </>
      )}
      {!identifier && !["analytics", "settings"].includes(section) && (
        <div className="pagination">
          <Button
            variant="outline"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <span>
            Page {page} · {total} items
          </span>
          <Button
            variant="outline"
            disabled={page * 20 >= total}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </>
  );
}
