"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ShieldCheck,
  Globe,
  MessageSquare,
  Image as ImageIcon,
  BookOpen,
  Gamepad2,
  Bell,
  Users,
  Flag,
  LayoutDashboard,
  History,
  Bookmark,
  Settings,
  Menu,
  X,
  Sun,
  Moon,
  LogOut,
  Search,
  LockKeyhole,
  CheckCircle2,
  Activity,
} from "lucide-react";
import { Brand, ShieldVisual } from "./brand";
import en from "@/locales/en.json";
import si from "@/locales/si.json";
import ta from "@/locales/ta.json";
import { api, mutate, User, Collection } from "@/lib/api";
import { Button, Notice } from "./ui";
import { Scanner } from "./scan";
import { Auth } from "./auth";
import { ResourceList, Article, Simulator, ReportForm } from "./resources";
import {
  Dashboard,
  History as ScanHistory,
  Settings as ProfileSettings,
} from "./dashboard";
import { Admin } from "./admin";

const navigation = [
  ["/", "home", LayoutDashboard],
  ["/check-url", "url", Globe],
  ["/analyze-message", "message", MessageSquare],
  ["/analyze-image", "image", ImageIcon],
  ["/learn", "learn", BookOpen],
  ["/simulator", "simulator", Gamepad2],
  ["/alerts", "alerts", Bell],
  ["/community", "community", Users],
  ["/report", "report", Flag],
] as const;
export function Application({ path }: { path: string }) {
  const [user, setUser] = useState<User | null>(null),
    [ready, setReady] = useState(false),
    [authError, setAuthError] = useState(""),
    [language, setLanguage] = useState<"en" | "si" | "ta">("en"),
    [theme, setTheme] = useState("dark"),
    [drawer, setDrawer] = useState(false),
    [toast, setToast] = useState(""),
    [search, setSearch] = useState("");
  const t = { en, si, ta }[language];
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    setDrawer(false);
    headerRef.current
      ?.querySelectorAll<HTMLDetailsElement>("details[open]")
      .forEach((menu) => {
        menu.open = false;
      });
  }, [path]);
  useEffect(() => {
    let live = true;
    const lang = localStorage.getItem("scamshield-language");
    if (lang === "si" || lang === "ta") setLanguage(lang);
    const selected = localStorage.getItem("scamshield-theme") || "dark";
    setTheme(selected);
    document.documentElement.dataset.theme = selected;
    api<User>("/auth/me")
      .then((value) => {
        if (live) setUser(value);
      })
      .catch((err) => {
        if (live && !err.message.includes("sign in")) setAuthError(err.message);
      })
      .finally(() => {
        if (live) setReady(true);
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
    localStorage.setItem("scamshield-language", language);
  }, [language]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(timer);
  }, [toast]);
  async function logout() {
    try {
      await mutate("/auth/logout", {});
      setUser(null);
      setToast("Signed out.");
      window.location.assign("/");
    } catch (err) {
      setToast((err as Error).message);
    }
  }
  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem("scamshield-theme", next);
  }
  function nav() {
    return (
      <>
        <Brand />
        <div className="nav-label">WORKSPACE</div>
        <nav aria-label="Main navigation">
          {navigation.map(([href, key, Icon]) => (
            <Link
              key={href}
              href={href}
              aria-current={path === href ? "page" : undefined}
              onClick={() => setDrawer(false)}
            >
              <Icon size={18} />
              {t[key]}
            </Link>
          ))}
        </nav>
        <div className="nav-label">YOUR ACCOUNT</div>
        <nav aria-label="Account navigation" onClick={() => setDrawer(false)}>
          <Link
            href="/dashboard"
            aria-current={path === "/dashboard" ? "page" : undefined}
          >
            <LayoutDashboard size={18} />
            {t.dashboard}
          </Link>
          <Link
            href="/dashboard/history"
            aria-current={
              path.startsWith("/dashboard/history") ? "page" : undefined
            }
          >
            <History size={18} />
            {t.history}
          </Link>
          <Link
            href="/dashboard/bookmarks"
            aria-current={path === "/dashboard/bookmarks" ? "page" : undefined}
          >
            <Bookmark size={18} />
            {t.bookmarks}
          </Link>
          <Link
            href="/dashboard/settings/profile"
            aria-current={
              path.startsWith("/dashboard/settings") ? "page" : undefined
            }
          >
            <Settings size={18} />
            {t.settings}
          </Link>
          {user?.role === "admin" && (
            <Link
              href="/admin"
              aria-current={path.startsWith("/admin") ? "page" : undefined}
            >
              <LockKeyhole size={18} />
              Administration
            </Link>
          )}
          {user && (
            <Button variant="ghost" onClick={logout}>
              <LogOut size={18} />
              Sign out
            </Button>
          )}
        </nav>
        <div className="sidebar-bottom">
          <ShieldCheck size={24} />
          <strong>PRIVATE BY CHOICE</strong>
          <p>You control what you share.</p>
          <Link href="/about">About GUARDIFY</Link>
        </div>
      </>
    );
  }
  const protectedPage =
    path.startsWith("/dashboard") || path.startsWith("/admin");
  let content;
  if (protectedPage && !ready)
    content = <Notice>Checking your session…</Notice>;
  else if (protectedPage && !user)
    content = (
      <div className="panel access">
        <LockKeyhole size={36} />
        <h1>Sign in to your workspace</h1>
        <p>Your history and settings are private to your account.</p>
        <Link href="/login" className="button primary">
          Sign in
        </Link>
        {authError && <Notice error>{authError}</Notice>}
      </div>
    );
  else if (path.startsWith("/admin") && user?.role !== "admin")
    content = (
      <div className="panel access">
        <h1>Administrator access required</h1>
        <p>Your account does not have permission to access this area.</p>
        <Link href="/dashboard">Go to your dashboard</Link>
      </div>
    );
  else if (path === "/") content = <Home user={user} language={language} />;
  else if (
    path === "/check-url" ||
    path === "/analyze-message" ||
    path === "/analyze-image"
  ) {
    const type =
      path === "/check-url"
        ? "url"
        : path === "/analyze-message"
          ? "message"
          : "image";
    content = (
      <>
        <div className="page-heading">
          <span className="eyebrow">PAUSE BEFORE YOU PROCEED</span>
          <h1>
            {type === "url"
              ? "Check a website"
              : type === "message"
                ? "Check a message"
                : "Check a screenshot"}
          </h1>
          <p>
            {type === "url"
              ? "Paste a link to check for common warning signs. We won’t open the website."
              : type === "message"
                ? "Paste an email, SMS or chat message to understand its warning signs."
                : "Extract text locally and check the claims it contains. OCR does not verify image authenticity."}
          </p>
        </div>
        <Scanner key={type} initial={type} user={user} language={language} />
      </>
    );
  } else if (
    [
      "/login",
      "/register",
      "/forgot-password",
      "/reset-password",
      "/verify-email",
    ].includes(path)
  )
    content = <Auth path={path} onUser={setUser} />;
  else if (path === "/learn" || path === "/dashboard/bookmarks")
    content = (
      <ResourceList kind="article" saved={path.includes("bookmarks")} />
    );
  else if (path.startsWith("/learn/"))
    content = <Article id={path.split("/")[2]} kind="article" user={user} />;
  else if (path === "/alerts") content = <ResourceList kind="alert" />;
  else if (path.startsWith("/alerts/"))
    content = <Article id={path.split("/")[2]} kind="alert" user={user} />;
  else if (path === "/community") content = <ResourceList kind="community" />;
  else if (path === "/simulator") content = <Simulator user={user} />;
  else if (path === "/report") content = <ReportForm />;
  else if (path === "/dashboard" && user) content = <Dashboard user={user} />;
  else if (path.startsWith("/dashboard/history"))
    content = <ScanHistory id={path.split("/")[3]} />;
  else if (path.startsWith("/dashboard/settings/") && user)
    content = <ProfileSettings user={user} onUser={setUser} path={path} />;
  else if (path.startsWith("/admin")) content = <Admin path={path} />;
  else if (["/about", "/privacy", "/terms"].includes(path))
    content = <Information path={path} />;
  else
    content = (
      <div className="panel access">
        <h1>Page not found</h1>
        <Link href="/">Return to overview</Link>
      </div>
    );
  return (
    <div
      className={
        "app-shell landing-shell" + (path === "/" ? "" : " inner-shell")
      }
    >
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <div className="workspace">
        <header className="topbar" ref={headerRef}>
          {
            <>
              <div className="landing-brand">
                <Brand />
              </div>
              <nav className="landing-nav" aria-label="Website navigation">
                <details className="nav-dropdown" name="guardify-navigation">
                  <summary>Scam detection</summary>
                  <div>
                    <Link
                      href="/check-url"
                      aria-current={path === "/check-url" ? "page" : undefined}
                    >
                      {t.url}
                    </Link>
                    <Link
                      href="/analyze-message"
                      aria-current={
                        path === "/analyze-message" ? "page" : undefined
                      }
                    >
                      {t.message}
                    </Link>
                    <Link
                      href="/analyze-image"
                      aria-current={
                        path === "/analyze-image" ? "page" : undefined
                      }
                    >
                      {t.image}
                    </Link>
                    <Link href="/report">{t.report}</Link>
                  </div>
                </details>
                <Link href="/#how-it-works">How it works</Link>
                <details className="nav-dropdown" name="guardify-navigation">
                  <summary>Resources</summary>
                  <div>
                    <Link href="/learn">{t.learn}</Link>
                    <Link href="/simulator">{t.simulator}</Link>
                    <Link href="/alerts">{t.alerts}</Link>
                    <Link href="/about">About GUARDIFY</Link>
                  </div>
                </details>
                <Link
                  href="/community"
                  aria-current={path === "/community" ? "page" : undefined}
                >
                  Community
                </Link>
              </nav>
            </>
          }
          <Dialog.Root open={drawer} onOpenChange={setDrawer}>
            <Dialog.Trigger asChild>
              <Button
                variant="ghost"
                className="mobile-menu"
                aria-label="Open navigation"
              >
                <Menu />
              </Button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="drawer-overlay" />
              <Dialog.Content className="drawer">
                <Dialog.Title className="sr-only">Navigation</Dialog.Title>
                <Dialog.Description className="sr-only">
                  Main and account links
                </Dialog.Description>
                <Dialog.Close asChild>
                  <button
                    className="drawer-close"
                    aria-label="Close navigation"
                  >
                    <X />
                  </button>
                </Dialog.Close>
                {nav()}
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <form
            className="global-search"
            onSubmit={(e) => {
              e.preventDefault();
              window.location.assign("/learn?q=" + encodeURIComponent(search));
            }}
          >
            <Search size={17} />
            <input
              aria-label="Search safety topics"
              list="safety-topics"
              placeholder="Search safety topics…"
              value={search}
              maxLength={100}
              onChange={(e) => setSearch(e.target.value)}
            />
            <datalist id="safety-topics">
              {[
                "Phishing",
                "Passwords",
                "Investment",
                "Shopping",
                "Privacy",
                "One-time codes",
              ].map((topic) => (
                <option key={topic} value={topic} />
              ))}
            </datalist>
          </form>
          <div className="topbar-right">
            <span className="local-status">
              <Activity size={15} />
              LOCAL ANALYSIS
            </span>
            <select
              aria-label="Interface language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as typeof language)}
            >
              <option value="en">English</option>
              <option value="si">සිංහල</option>
              <option value="ta">தமிழ்</option>
            </select>
            <Button
              variant="ghost"
              onClick={toggleTheme}
              aria-label={
                theme === "dark" ? "Use light theme" : "Use dark theme"
              }
            >
              {theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}
            </Button>
            {user ? (
              <>
                <Link
                  className="avatar"
                  href="/dashboard"
                  aria-label="Open my dashboard"
                >
                  {user.preferences.avatar === "shield" ? (
                    <ShieldCheck size={20} />
                  ) : user.preferences.avatar === "guardian" ? (
                    <LockKeyhole size={20} />
                  ) : (
                    user.name.slice(0, 1).toUpperCase()
                  )}
                </Link>
                <Button variant="ghost" aria-label="Sign out" onClick={logout}>
                  <LogOut size={18} />
                </Button>
              </>
            ) : (
              <Link href="/login" className="button outline signin">
                {t.signin}
              </Link>
            )}
            {!user && (
              <Link
                className="button primary nav-cta"
                href={user ? "/dashboard" : "/register"}
              >
                {user ? "My workspace" : "Get started"}
              </Link>
            )}
            {user && (
              <details
                className="nav-dropdown account-menu"
                name="guardify-navigation"
              >
                <summary className="button primary">My workspace</summary>
                <div>
                  <Link href="/dashboard">{t.dashboard}</Link>
                  <Link href="/dashboard/history">{t.history}</Link>
                  <Link href="/dashboard/bookmarks">{t.bookmarks}</Link>
                  <Link href="/dashboard/settings/profile">{t.settings}</Link>
                  {user.role === "admin" && (
                    <Link href="/admin">Administration</Link>
                  )}
                  <button className="menu-signout" onClick={logout}>
                    <LogOut size={16} />
                    Sign out
                  </button>
                </div>
              </details>
            )}
          </div>
        </header>
        <main id="main-content" className="main-content">
          <div className="breadcrumb">
            GUARDIFY <span>/</span>{" "}
            {navigation.find(([href]) => href === path)?.[1]
              ? t[navigation.find(([href]) => href === path)![1]]
              : path.startsWith("/dashboard")
                ? "My workspace"
                : path.startsWith("/admin")
                  ? "Administration"
                  : "Digital safety"}
          </div>
          {language !== "en" && <Notice>{t.languageNotice}</Notice>}
          {content}
          <footer>
            <span>© {new Date().getFullYear()} GUARDIFY</span>
            <span>Risk assessment. Always verify independently.</span>
            <div>
              <Link href="/privacy">Privacy</Link>
              <Link href="/terms">Terms & disclaimer</Link>
              <Link href="/about">About</Link>
            </div>
          </footer>
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

function Home({ user, language }: { user: User | null; language: string }) {
  const [articles, setArticles] = useState<Collection | null>(null),
    [alerts, setAlerts] = useState<Collection | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    Promise.all([
      api<Collection>("/learning/articles?page_size=3"),
      api<Collection>("/alerts?page_size=3"),
    ])
      .then(([a, b]) => {
        if (live) {
          setArticles(a);
          setAlerts(b);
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
      <section className="hero">
        <div className="hero-copy">
          <span className="hero-badge">
            <ShieldCheck size={14} />
            YOUR DIGITAL SECOND OPINION
          </span>
          <h1>
            Your next click.
            <br />
            Make it a<br />
            <span>smarter one.</span>
          </h1>
          <p>
            Stay one step ahead of scams. Understand suspicious links, messages
            and screenshots before you click, share or pay.
          </p>
          <div className="hero-actions">
            <a href="#quick-check" className="button primary">
              Check a website
            </a>
            <Link href="/analyze-message" className="button outline">
              Analyze a message
            </Link>
          </div>
          <div className="hero-points">
            <span>
              <CheckCircle2 size={16} />
              Explainable results
            </span>
            <span>
              <CheckCircle2 size={16} />
              Privacy-conscious checks
            </span>
            <span>
              <CheckCircle2 size={16} />
              No account needed
            </span>
          </div>
        </div>
        <ShieldVisual />
      </section>
      <div className="quick-check-heading" id="quick-check">
        <div>
          <span className="eyebrow">
            A MOMENT OF CAUTION. A CLEARER NEXT STEP.
          </span>
          <h2>Something feels off? Check it.</h2>
        </div>
        <span>
          <LockKeyhole size={15} />
          No account required
        </span>
      </div>
      <Scanner compact user={user} language={language} />
      <div className="trust-strip">
        <span>
          <LockKeyhole size={17} />
          Optional external checks
        </span>
        <span>
          <Globe size={17} />
          No suspicious websites opened
        </span>
        <span>
          <ShieldCheck size={17} />
          Transparent risk indicators
        </span>
      </div>
      <section className="section-block">
        <div className="section-title">
          <div>
            <span className="eyebrow">A LITTLE CAUTION GOES A LONG WAY</span>
            <h2>Your everyday safety toolkit</h2>
          </div>
          <p>More context. Less guesswork.</p>
        </div>
        <div className="feature-grid">
          {[
            {
              icon: Globe,
              title: "Look beyond the URL",
              text: "Check for misleading names, hidden destinations and known threat listings.",
              href: "/check-url",
              label: "Check a website",
            },
            {
              icon: MessageSquare,
              title: "Question the message",
              text: "Spot pressure tactics, suspicious payment requests and credential traps.",
              href: "/analyze-message",
              label: "Analyze a message",
            },
            {
              icon: ImageIcon,
              title: "Read the fine print",
              text: "Extract and inspect text from screenshots, offers and advertisements.",
              href: "/analyze-image",
              label: "Check an image",
            },
            {
              icon: Gamepad2,
              title: "Build better instincts",
              text: "Practice realistic scenarios and learn what to look for next time.",
              href: "/simulator",
              label: "Try the simulator",
            },
          ].map(({ icon: Icon, title, text, href, label }) => (
            <article className="feature panel" key={href}>
              <div className="feature-icon">
                <Icon size={24} />
              </div>
              <h3>{title}</h3>
              <p>{text}</p>
              <Link href={href}>{label}</Link>
            </article>
          ))}
        </div>
      </section>
      <section className="how panel" id="how-it-works">
        <div>
          <span className="eyebrow">FROM DOUBT TO A CLEARER NEXT STEP</span>
          <h2>Three steps to a better decision.</h2>
          <p>We explain the signals. You stay in control.</p>
        </div>
        <div>
          <strong>Paste or upload</strong>
          <p>Remove private details, then choose what to check.</p>
        </div>
        <div>
          <strong>Understand the signals</strong>
          <p>See evidence, scoring and which sources were checked.</p>
        </div>
        <div>
          <strong>Verify independently</strong>
          <p>Use a trusted official channel before taking action.</p>
        </div>
      </section>
      <section className="section-block">
        <div className="section-title">
          <div>
            <span className="eyebrow">
              STRENGTHEN YOUR FIRST LINE OF DEFENSE
            </span>
            <h2>A few minutes of learning. Lasting awareness.</h2>
          </div>
          <Link href="/learn">Explore the learning center</Link>
        </div>
        {articles && (
          <div className="card-grid">
            {articles.items.map((row) => (
              <article className="panel content-card" key={row.id}>
                <span className="tag">{row.category}</span>
                <BookOpen className="lesson-icon" />
                <h3>
                  <Link href={"/learn/" + row.slug}>{row.title}</Link>
                </h3>
                <p>{String(row.data.body).slice(0, 130)}…</p>
                <small>
                  {String(row.data.difficulty)} · {row.data.reading_minutes} min
                  read
                </small>
              </article>
            ))}
          </div>
        )}
        {error && <Notice error>{error}</Notice>}
      </section>
      <section className="community-banner">
        <div className="feature-icon">
          <Users size={30} />
        </div>
        <div>
          <h2>Shared awareness makes us stronger.</h2>
          <p>
            Report suspicious activity privately. Help build carefully reviewed
            community intelligence.
          </p>
        </div>
        <Link href="/report" className="button outline">
          Report a suspected scam
        </Link>
      </section>
      <section className="section-block">
        <div className="section-title">
          <h2>Latest scam alerts</h2>
          <Link href="/alerts">View all alerts</Link>
        </div>
        {alerts?.items.length ? (
          alerts.items.map((row) => (
            <Link
              key={row.id}
              href={"/alerts/" + row.slug}
              className="panel alert-row"
            >
              {row.title}
              <span className="badge">{row.category}</span>
            </Link>
          ))
        ) : (
          <p className="muted">
            No published alerts yet. Only curated, sourced alerts appear here.
          </p>
        )}
      </section>
    </>
  );
}

function Information({ path }: { path: string }) {
  return (
    <article className="reading">
      <span className="eyebrow">TRUST THROUGH TRANSPARENCY</span>
      <h1>
        {path === "/about"
          ? "A clearer picture of digital risk."
          : path === "/privacy"
            ? "Your privacy matters."
            : "Terms and risk disclaimer"}
      </h1>
      {path === "/about" ? (
        <>
          <p>
            GUARDIFY helps people recognize common scam signals and make
            informed decisions. It combines transparent lexical rules with
            optional reputation lookups and AI explanations.
          </p>
          <p>
            Our tools explain uncertainty, identify the evidence behind a
            warning and offer practical verification steps. The learning center
            and fictional simulator help build everyday digital safety habits.
          </p>
          <p>
            This application does not investigate people, authenticate senders
            or guarantee whether a message, person or website is legitimate.
          </p>
        </>
      ) : path === "/privacy" ? (
        <>
          <h2>What happens to a check?</h2>
          <p>
            Submitted websites are never visited. Guest inputs are processed for
            the check and are not saved as scan history. Registered users can
            explicitly save results, which can contain submitted URLs, OCR text
            and evidence excerpts.
          </p>
          <h2>External services</h2>
          <p>
            Reputation checks require your consent and send the first URL to
            configured Google Safe Browsing, VirusTotal and URLhaus services. AI
            explanation consent sends submitted text or OCR text to the
            configured OpenAI service. Provider privacy and retention policies
            apply. Remove tokens and personal information before submission.
          </p>
          <h2>Images, accounts and reports</h2>
          <p>
            Scanner images are decoded and processed with local OCR, then
            discarded. Optional report evidence images are sanitized and stored
            privately for authorized reviewers; the default cleanup policy
            removes evidence after 30 days. Account email, hashed passwords,
            settings and expiring hashed session tokens are stored. Reports
            remain private to authorized reviewers until a separate moderated
            summary is published. Anonymous reports are not linked to your
            account.
          </p>
          <h2>Retention and deletion</h2>
          <p>
            You can delete saved history individually or in full. The default
            deployment retention policy is 30 days for saved scans, enforced by
            the documented scheduled cleanup command. Session and recovery
            tokens expire. Reports and audit logs require an operator-managed
            retention policy; do not submit unnecessary private details.
          </p>
          <p>
            This app uses an essential session cookie and browser storage for
            theme and language. It does not add advertising trackers. Contact
            the deployment operator for account access, correction or deletion
            requests.
          </p>
        </>
      ) : (
        <>
          <p>
            Use this service for defensive, lawful digital safety checks. Do not
            submit secrets, other people’s unnecessary private information or
            malicious content intended to disrupt the service.
          </p>
          <h2>Assessments have limits</h2>
          <p>
            A low score means no obvious warning signs were found in the checks
            performed. It is not a guarantee of safety. A high score is a prompt
            for independent verification, not proof of fraud or an accusation
            against an identifiable person.
          </p>
          <p>
            Provider databases may be incomplete or outdated. Automated rules,
            OCR and AI can make mistakes. No result substitutes for advice from
            your bank, service provider or a qualified professional.
          </p>
          <h2>If something has happened</h2>
          <p>
            If you shared credentials or made a payment, contact the affected
            institution using independently obtained official contact details.
            Preserve relevant evidence and use your local reporting channels.
          </p>
        </>
      )}
      <Link href="/check-url" className="button primary">
        Check something suspicious
      </Link>
    </article>
  );
}
