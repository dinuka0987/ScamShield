"use client";
import { useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  api,
  mutate,
  Collection,
  Resource,
  User,
  ScanResult,
  riskLabel,
} from "@/lib/api";
import { Button, Notice, Empty } from "./ui";
import { Result } from "./scan";
type DashboardData = {
  total_scans: number;
  high_risk: number;
  by_type: Record<string, number>;
  recent: Resource[];
  attempts: number;
  correct: number;
  awareness_accuracy: number | null;
  achievement: string | null;
};

export function MetricsChart({ data }: { data: Record<string, number> }) {
  const rows = Object.entries(data).map(([name, count]) => ({ name, count }));
  return rows.length ? (
    <div
      className="chart"
      role="img"
      aria-label={rows.map((row) => `${row.name}: ${row.count}`).join(", ")}
    >
      <ResponsiveContainer width="100%" height={230}>
        <BarChart data={rows}>
          <XAxis dataKey="name" tick={{ fill: "var(--muted)" }} />
          <YAxis allowDecimals={false} tick={{ fill: "var(--muted)" }} />
          <Tooltip
            contentStyle={{
              background: "var(--surface)",
              borderColor: "var(--border)",
              color: "var(--text)",
            }}
          />
          <defs>
            <linearGradient id="guardify-chart" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#1be4e8" />
              <stop offset="1" stopColor="#247eff" />
            </linearGradient>
          </defs>
          <Bar
            dataKey="count"
            fill="url(#guardify-chart)"
            radius={[5, 5, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  ) : (
    <Empty>No data to chart yet.</Empty>
  );
}
export function Dashboard({ user }: { user: User }) {
  const [data, setData] = useState<DashboardData | null>(null),
    [reports, setReports] = useState<Resource[]>([]),
    [notifications, setNotifications] = useState<Resource[]>([]),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    Promise.all([
      api<DashboardData>("/dashboard"),
      api<Collection>("/reports/my"),
      api<Collection>("/notifications"),
    ])
      .then(([stats, r, n]) => {
        if (live) {
          setData(stats);
          setReports(r.items);
          setNotifications(n.items);
        }
      })
      .catch((err) => {
        if (live) setError(err.message);
      });
    return () => {
      live = false;
    };
  }, []);
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">YOUR DIGITAL SAFETY WORKSPACE</span>
        <h1>Welcome back, {user.name.split(" ")[0]}.</h1>
        <p>Make your next click an informed one.</p>
      </div>
      <div className="quick-grid">
        {[
          ["/check-url", "Check a website"],
          ["/analyze-message", "Analyze a message"],
          ["/analyze-image", "Inspect a screenshot"],
        ].map(([href, label]) => (
          <Link key={href} href={href} className="panel quick">
            {label}
          </Link>
        ))}
      </div>
      {error && <Notice error>{error}</Notice>}
      {!data && !error && <Notice>Loading your dashboard…</Notice>}
      {data && (
        <>
          <div className="stat-grid">
            <div className="stat panel">
              <span>Saved scans</span>
              <strong>{data.total_scans}</strong>
            </div>
            <div className="stat panel">
              <span>High-risk detections</span>
              <strong>{data.high_risk}</strong>
            </div>
            <div className="stat panel">
              <span>Awareness accuracy</span>
              <strong>
                {data.awareness_accuracy === null
                  ? "—"
                  : `${data.awareness_accuracy}%`}
              </strong>
              <small>
                First answers: {data.correct}/{data.attempts}
              </small>
            </div>
            <div className="stat panel">
              <span>Achievement</span>
              <strong className="small-value">
                {data.achievement || "Start practicing"}
              </strong>
            </div>
          </div>
          <div className="two-col">
            <section className="panel">
              <h2>Checks by type</h2>
              <MetricsChart data={data.by_type} />
            </section>
            <section className="panel">
              <h2>Recent checks</h2>
              <HistoryRows rows={data.recent} />
              <Link href="/dashboard/history">View all history</Link>
            </section>
          </div>
          <div className="two-col">
            <section className="panel">
              <h2>My reports</h2>
              {reports.length ? (
                reports.map((row) => (
                  <p key={row.id}>
                    {row.title}{" "}
                    <span className="badge">
                      {row.status.replaceAll("_", " ")}
                    </span>
                  </p>
                ))
              ) : (
                <Empty>No linked reports yet.</Empty>
              )}
              <Link href="/report">Submit a report</Link>
            </section>
            <section className="panel">
              <h2>Notifications</h2>
              {notifications.length ? (
                notifications.map((row) => (
                  <div className="notification" key={row.id}>
                    <p>{row.message}</p>
                    {!row.read && (
                      <Button
                        variant="ghost"
                        onClick={async () => {
                          try {
                            await mutate(
                              "/notifications/" + row.id + "/read",
                              {},
                            );
                            setNotifications((items) =>
                              items.map((item) =>
                                item.id === row.id
                                  ? { ...item, read: true }
                                  : item,
                              ),
                            );
                          } catch (err) {
                            setError((err as Error).message);
                          }
                        }}
                      >
                        Mark read
                      </Button>
                    )}
                  </div>
                ))
              ) : (
                <Empty>You are all caught up.</Empty>
              )}
            </section>
          </div>
          <p className="muted">
            Awareness accuracy measures correct first answers across quizzes and
            scenarios. It does not measure device security. Achievements require
            1, 3, 6 and 10 correct answers.
          </p>
          <div className="actions">
            <Link className="button outline" href="/learn">
              Explore learning center
            </Link>
            <Link className="button outline" href="/simulator">
              Practice a scenario
            </Link>
            <Link className="button outline" href="/alerts">
              Read latest alerts
            </Link>
          </div>
        </>
      )}
    </>
  );
}

function HistoryRows({ rows }: { rows: Resource[] }) {
  return rows.length ? (
    <div className="history-list">
      {rows.map((row) => (
        <Link
          className="history-row"
          href={"/dashboard/history/" + row.id}
          key={row.id}
        >
          <div>
            <strong>
              {row.kind === "url"
                ? row.result.domain
                : row.kind === "image"
                  ? "Screenshot analysis"
                  : "Message analysis"}
            </strong>
            <small>{new Date(row.created_at).toLocaleString()}</small>
          </div>
          <span className={"badge " + row.result.risk_level}>
            {row.result.score} · {riskLabel(row.result.risk_level)}
          </span>
        </Link>
      ))}
    </div>
  ) : (
    <Empty>
      No saved scans yet. Choose “Save this analysis” when running a check.
    </Empty>
  );
}

export function History({ id }: { id?: string }) {
  const [data, setData] = useState<Collection | null>(null),
    [detail, setDetail] = useState<Resource | null>(null),
    [q, setQ] = useState(""),
    [query, setQuery] = useState(""),
    [kind, setKind] = useState(""),
    [risk, setRisk] = useState(""),
    [page, setPage] = useState(1),
    [version, setVersion] = useState(0),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    setError("");
    if (id) {
      api<Resource>("/scans/history/" + id)
        .then((row) => {
          if (live) setDetail(row);
        })
        .catch((err) => {
          if (live) setError(err.message);
        });
    } else {
      setData(null);
      api<Collection>(
        "/scans/history?" +
          new URLSearchParams({ q: query, kind, risk, page: String(page) }),
      )
        .then((rows) => {
          if (live) setData(rows);
        })
        .catch((err) => {
          if (live) setError(err.message);
        });
    }
    return () => {
      live = false;
    };
  }, [id, query, kind, risk, page, version]);
  async function remove() {
    if (
      !window.confirm(
        id
          ? "Delete this saved analysis?"
          : "Delete all saved scan history? This cannot be undone.",
      )
    )
      return;
    try {
      await api("/scans/history" + (id ? "/" + id : ""), { method: "DELETE" });
      if (id) window.location.assign("/dashboard/history");
      else setVersion((n) => n + 1);
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow">PRIVATE TO YOUR ACCOUNT</span>
        <h1>{id ? "Analysis details" : "Your scan history"}</h1>
        <p>
          Saved results can contain sensitive excerpts. Delete them when they
          are no longer useful.
        </p>
      </div>
      {!id && (
        <form
          className="filterbar"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(q);
            setPage(1);
          }}
        >
          <label>
            Search summary
            <input
              value={q}
              maxLength={100}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <label>
            Type
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All types</option>
              <option>url</option>
              <option>message</option>
              <option>image</option>
            </select>
          </label>
          <label>
            Risk
            <select
              value={risk}
              onChange={(e) => {
                setRisk(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All risks</option>
              {["low", "caution", "suspicious", "high"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <Button>Search</Button>
        </form>
      )}
      {error && <Notice error>{error}</Notice>}
      {id ? (
        detail ? (
          <Result result={detail.result} />
        ) : (
          !error && <Notice>Loading analysis…</Notice>
        )
      ) : data ? (
        <>
          <div className="panel">
            <HistoryRows rows={data.items} />
          </div>
          <div className="pagination">
            <Button
              variant="outline"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <span>
              {data.total} saved · page {page}
            </span>
            <Button
              variant="outline"
              disabled={page * data.page_size >= data.total}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        </>
      ) : (
        !error && <Notice>Loading history…</Notice>
      )}
      <Button variant="danger" onClick={remove}>
        {id ? "Delete analysis" : "Clear all history"}
      </Button>
    </>
  );
}

export function Settings({
  user,
  onUser,
  path,
}: {
  user: User;
  onUser: (user: User | null) => void;
  path: string;
}) {
  const [status, setStatus] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const security = path.endsWith("/security"),
    notifications = path.endsWith("/notifications");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setStatus("");
    setBusy(true);
    const form = new FormData(e.currentTarget);
    try {
      if (security) {
        const response = await mutate<{ message: string }>(
          "/auth/forgot-password",
          { email: user.email },
        );
        setStatus(response.message);
      } else {
        const response = await mutate<User>(
          "/auth/me",
          {
            name: form.get("name") || user.name,
            avatar: form.get("avatar") || user.preferences.avatar || "initials",
            language: form.get("language") || user.preferences.language || "en",
            timezone:
              form.get("timezone") || user.preferences.timezone || "UTC",
            email_notifications: notifications
              ? form.get("email_notifications") === "on"
              : Boolean(user.preferences.email_notifications),
            in_app_notifications: notifications
              ? form.get("in_app_notifications") === "on"
              : user.preferences.in_app_notifications !== false,
          },
          "PATCH",
        );
        onUser(response);
        setStatus("Settings saved.");
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <h1>
          {security
            ? "Account security"
            : notifications
              ? "Notification preferences"
              : "Profile settings"}
        </h1>
      </div>
      <nav className="settings-nav">
        <Link href="/dashboard/settings/profile">Profile</Link>
        <Link href="/dashboard/settings/security">Security</Link>
        <Link href="/dashboard/settings/notifications">Notifications</Link>
      </nav>
      <form className="panel form-panel" onSubmit={submit}>
        {security ? (
          <>
            <h2>Password and sessions</h2>
            <p>
              Request an email link to change your password. Completing a reset
              revokes all active sessions.
            </p>
            <p>
              Account: {user.email} ·{" "}
              {user.verified ? "Email verified" : "Verification pending"}
            </p>
          </>
        ) : notifications ? (
          <>
            <label className="checkline">
              <input
                type="checkbox"
                name="in_app_notifications"
                defaultChecked={user.preferences.in_app_notifications !== false}
              />
              In-app report status notifications
            </label>
            <label className="checkline">
              <input
                type="checkbox"
                name="email_notifications"
                defaultChecked={Boolean(user.preferences.email_notifications)}
              />
              Save preference for future email safety alerts
            </label>
            <p className="muted">
              Alert emails are not currently sent. Account verification and
              requested password recovery remain available.
            </p>
          </>
        ) : (
          <>
            <label>
              Name
              <input
                name="name"
                defaultValue={user.name}
                required
                maxLength={100}
              />
            </label>
            <label>
              Email
              <input value={user.email} readOnly />
            </label>
            <label>
              Preferred language
              <select
                name="language"
                defaultValue={String(user.preferences.language || "en")}
              >
                <option value="en">English</option>
                <option value="si">සිංහල</option>
                <option value="ta">தமிழ்</option>
              </select>
            </label>
            <label>
              Avatar
              <select
                name="avatar"
                defaultValue={String(user.preferences.avatar || "initials")}
              >
                <option value="initials">My initial</option>
                <option value="shield">Shield</option>
                <option value="guardian">Guardian lock</option>
              </select>
            </label>
            <label>
              Timezone
              <input
                name="timezone"
                defaultValue={String(user.preferences.timezone || "UTC")}
                required
                maxLength={60}
                placeholder="Asia/Colombo"
              />
            </label>
          </>
        )}
        <Button disabled={busy}>
          {busy
            ? "Saving…"
            : security
              ? "Send password reset link"
              : "Save preferences"}
        </Button>
        {status && <Notice>{status}</Notice>}
        {error && <Notice error>{error}</Notice>}
      </form>
    </>
  );
}
