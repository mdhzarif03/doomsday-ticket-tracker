"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Bell,
  BellRing,
  Check,
  ChevronRight,
  CircleAlert,
  Clock3,
  ExternalLink,
  Eye,
  Film,
  LoaderCircle,
  Radio,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Wifi,
  WifiOff,
} from "lucide-react";

type CheckStatus = "available" | "upcoming" | "not_listed" | "unknown";

type SourceResult = {
  url: string;
  reachable: boolean;
  titleFound: boolean;
  status: CheckStatus;
  evidence: string;
  bookingUrl: string | null;
};

type CheckResult = {
  movie: string;
  status: CheckStatus;
  checkedAt: string;
  bookingUrl: string;
  summary: string;
  sources: SourceResult[];
};

const POLL_INTERVAL = 30_000;
const LAST_NOTIFIED_KEY = "doomsday-watch:last-notified";

function formatTime(value?: string) {
  if (!value) return "Waiting for first check";
  return new Intl.DateTimeFormat("en-BD", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(value));
}

function statusCopy(status: CheckStatus) {
  switch (status) {
    case "available":
      return { label: "Tickets may be available", detail: "A booking action was detected. Open the official site to confirm.", tone: "available" };
    case "upcoming":
      return { label: "Coming soon", detail: "The movie is listed, but ticket sales do not appear to be open.", tone: "upcoming" };
    case "not_listed":
      return { label: "Not listed yet", detail: "No matching movie listing was found on the checked pages.", tone: "quiet" };
    default:
      return { label: "Status unconfirmed", detail: "The site did not provide enough information to confirm availability.", tone: "unknown" };
  }
}

export default function Home() {
  const inFlight = useRef(false);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [monitoring, setMonitoring] = useState(true);
  const [notifications, setNotifications] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [error, setError] = useState("");
  const [lastChecked, setLastChecked] = useState<string | null>(null);
  const [nextCheck, setNextCheck] = useState<number>(POLL_INTERVAL);

  const checkNow = useCallback(async (manual = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setChecking(true);
    setError("");
    try {
      const response = await fetch("/api/check", { cache: "no-store" });
      if (!response.ok) throw new Error(`Check failed with HTTP ${response.status}`);
      const data = (await response.json()) as CheckResult;
      setResult(data);
      setLastChecked(data.checkedAt);

      if (data.status === "available" && notifications && permission === "granted") {
        const notifiedKey = localStorage.getItem(LAST_NOTIFIED_KEY);
        const fingerprint = data.status + ":" + data.bookingUrl;
        if (notifiedKey !== fingerprint) {
          new Notification("Avengers: Doomsday tickets may be available", {
            body: "Star Cineplex appears to show a booking option. Open the official page to verify.",
            icon: "/icon.svg",
            tag: "doomsday-ticket-availability",
          });
          localStorage.setItem(LAST_NOTIFIED_KEY, fingerprint);
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to check Star Cineplex right now.");
    } finally {
      inFlight.current = false;
      setChecking(false);
      setNextCheck(POLL_INTERVAL);
    }
  }, [notifications, permission]);

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPermission("unsupported");
      return;
    }
    setPermission(Notification.permission);
    setNotifications(Notification.permission === "granted");
  }, []);

  useEffect(() => {
    void checkNow(true);
  }, []); // Initial check only.

  useEffect(() => {
    if (!monitoring) return;
    const interval = window.setInterval(() => {
      void checkNow();
    }, POLL_INTERVAL);
    const countdown = window.setInterval(() => {
      setNextCheck((current) => Math.max(0, current - 1000));
    }, 1000);
    return () => {
      window.clearInterval(interval);
      window.clearInterval(countdown);
    };
  }, [monitoring, checkNow]);

  const current = result ? statusCopy(result.status) : null;
  const availableSources = useMemo(() => result?.sources.filter((source) => source.reachable).length ?? 0, [result]);

  async function enableNotifications() {
    if (!("Notification" in window)) {
      setPermission("unsupported");
      return;
    }
    const granted = await Notification.requestPermission();
    setPermission(granted);
    setNotifications(granted === "granted");
  }

  return (
    <main className="min-h-screen overflow-hidden">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <header className="topbar">
        <a className="brand" href="#" aria-label="Doomsday Watch home">
          <span className="brand-mark"><Radio size={17} /></span>
          <span>DOOMSDAY<span className="brand-muted">WATCH</span></span>
        </a>
        <div className="topbar-right">
          <span className="live-indicator"><i /> PERSONAL MONITOR</span>
          <a className="github-link" href="https://github.com/mdhzarif03/doomsday-ticket-tracker" target="_blank" rel="noreferrer">
            <span>Open source</span><ExternalLink size={13} />
          </a>
        </div>
      </header>

      <section className="hero page-width">
        <div className="eyebrow"><span className="eyebrow-line" /> THE WAIT IS ALMOST OVER <span className="eyebrow-line" /></div>
        <h1>THE NEXT BIG<br /><span>OPENING NIGHT.</span></h1>
        <p className="hero-copy">Tracking the moment Earth’s mightiest heroes hit the big screen.</p>

        <div className="movie-panel">
          <div className="movie-art">
            <div className="poster-backdrop" />
            <img
              className="movie-poster"
              src="https://lumiere-a.akamaihd.net/v1/images/p_disneymovies_avengers_doomsday_final_poster_6418ce17.jpeg"
              alt="Official Avengers: Doomsday movie poster featuring Doctor Doom"
            />
            <span className="art-corner">MARVEL STUDIOS · 2026</span>
          </div>

          <div className="movie-info">
            <div className="movie-overline"><Film size={14} /> FEATURED MONITOR</div>
            <h2>Avengers:<br /><em>Doomsday</em></h2>
            <p className="movie-description">Watching Star Cineplex for the moment tickets go on sale. Automatic checks every 30 seconds while this dashboard is open.</p>
            <div className="movie-meta">
              <span><span className="meta-dot" /> STAR CINEPLEX</span>
              <span>BD · ALL BRANCHES</span>
            </div>
            <a className="text-link" href="https://starcineplex.com/" target="_blank" rel="noreferrer">
              Visit official website <ChevronRight size={15} />
            </a>
          </div>
        </div>
      </section>

      <section className="page-width monitor-section">
        <div className="section-heading">
          <div>
            <div className="section-kicker">01 / LIVE MONITOR</div>
            <h3>Availability status</h3>
          </div>
          <div className="monitor-state"><span className={monitoring ? "pulse-dot" : "idle-dot"} /> {monitoring ? "MONITORING ON" : "MONITORING PAUSED"}</div>
        </div>

        <div className={`status-card status-${current?.tone ?? "unknown"}`}>
          <div className="status-main">
            <div className="status-icon">
              {checking ? <LoaderCircle className="spin" size={23} /> : result?.status === "available" ? <Ticket size={23} /> : result?.status === "upcoming" ? <Clock3 size={23} /> : <Eye size={23} />}
            </div>
            <div>
              <div className="status-label">CURRENT READ</div>
              <div className="status-title">{checking && !result ? "Checking Star Cineplex…" : current?.label ?? "Waiting for first check"}</div>
              <p>{current?.detail ?? "The first check will begin in a moment."}</p>
            </div>
          </div>
          <div className="status-actions">
            <button className="button button-primary" onClick={() => void checkNow(true)} disabled={checking}>
              <RefreshCw size={15} className={checking ? "spin" : ""} /> Check now
            </button>
            <button className="button button-quiet" onClick={() => setMonitoring((value) => !value)}>
              {monitoring ? "Pause monitor" : "Resume monitor"}
            </button>
          </div>
        </div>

        {result?.status === "available" && (
          <div className="availability-banner">
            <div><BellRing size={18} /><strong>Possible ticket availability detected.</strong> Confirm on Star Cineplex before making plans.</div>
            <a href={result.bookingUrl} target="_blank" rel="noreferrer">Open booking page <ExternalLink size={13} /></a>
          </div>
        )}

        <div className="metrics-grid">
          <div className="metric-card">
            <div className="metric-label"><Activity size={14} /> LAST CHECK</div>
            <div className="metric-value">{formatTime(lastChecked ?? undefined)}</div>
            <div className="metric-note">Local browser time</div>
          </div>
          <div className="metric-card">
            <div className="metric-label"><RefreshCw size={14} /> NEXT CHECK</div>
            <div className="metric-value">{monitoring ? (checking ? "Checking…" : `in ${Math.ceil(nextCheck / 1000)}s`) : "Paused"}</div>
            <div className="metric-note">Every 30 seconds while this page is open</div>
          </div>
          <div className="metric-card">
            <div className="metric-label"><Wifi size={14} /> SOURCES ONLINE</div>
            <div className="metric-value">{result ? `${availableSources} / ${result.sources.length}` : "— / 2"}</div>
            <div className="metric-note">Official site and ticket portal</div>
          </div>
        </div>
      </section>

      <section className="page-width lower-grid">
        <div className="panel">
          <div className="panel-heading">
            <div><div className="section-kicker">02 / ALERTS</div><h3>Never miss the drop.</h3></div>
            <div className="panel-icon"><Bell size={18} /></div>
          </div>
          <p className="panel-copy">Allow browser notifications to get an alert when a booking option is detected. Keep this dashboard open for automatic checks.</p>
          <div className="notification-row">
            <div className="notification-symbol"><BellRing size={17} /></div>
            <div className="notification-copy"><strong>Browser notifications</strong><span>{permission === "granted" ? "Permission granted" : permission === "denied" ? "Blocked in browser settings" : permission === "unsupported" ? "Not supported by this browser" : "Permission not granted yet"}</span></div>
            <button className="button button-outline" onClick={() => void enableNotifications()} disabled={permission === "granted" || permission === "unsupported" || permission === "denied"}>
              {permission === "granted" ? <><Check size={14} /> Enabled</> : "Enable"}
            </button>
          </div>
          <div className="small-note"><ShieldCheck size={14} /> Notifications are generated by this browser. No account required.</div>
        </div>

        <div className="panel source-panel">
          <div className="panel-heading">
            <div><div className="section-kicker">03 / DATA SOURCES</div><h3>Where we look.</h3></div>
            <div className="panel-icon"><Radio size={18} /></div>
          </div>
          <div className="source-row">
            <div className="source-icon"><Film size={16} /></div>
            <div className="source-copy"><strong>Star Cineplex</strong><span>Movie listings & announcements</span></div>
            {result?.sources[0]?.reachable ? <span className="source-status online">ONLINE</span> : result ? <span className="source-status offline">CHECK</span> : <span className="source-status waiting">WAITING</span>}
          </div>
          <div className="source-row">
            <div className="source-icon"><Ticket size={16} /></div>
            <div className="source-copy"><strong>Ticket portal</strong><span>Booking page & ticket actions</span></div>
            {result?.sources[1]?.reachable ? <span className="source-status online">ONLINE</span> : result ? <span className="source-status offline">CHECK</span> : <span className="source-status waiting">WAITING</span>}
          </div>
          <a className="source-link" href="https://ticket.cineplexbd.com/home" target="_blank" rel="noreferrer">Open official ticket portal <ExternalLink size={13} /></a>
        </div>
      </section>

      <section className="page-width activity-section">
        <div className="section-heading">
          <div><div className="section-kicker">04 / ACTIVITY</div><h3>Latest check details</h3></div>
          <span className="activity-caption">{lastChecked ? `UPDATED ${formatTime(lastChecked).toUpperCase()}` : "NO CHECKS YET"}</span>
        </div>
        {error && <div className="error-row"><CircleAlert size={16} /> {error}</div>}
        <div className="activity-list">
          {result?.sources.map((source, index) => (
            <div className="activity-row" key={source.url}>
              <div className={source.reachable ? "activity-check" : "activity-check warning"}>{source.reachable ? <Check size={14} /> : <WifiOff size={14} />}</div>
              <div className="activity-body">
                <strong>{index === 0 ? "Star Cineplex website checked" : "Ticket portal checked"}</strong>
                <span>{source.evidence}</span>
              </div>
              <span className="activity-time">{formatTime(result.checkedAt)}</span>
            </div>
          ))}
          {!result && <div className="empty-activity"><LoaderCircle className="spin" size={17} /> Waiting for the first source check…</div>}
        </div>
        <p className="disclaimer">Availability is inferred from publicly visible page content and may be imperfect. Always verify directly on the official Star Cineplex website. This project does not reserve or purchase tickets.</p>
      </section>

      <footer className="footer page-width">
        <div className="brand footer-brand"><span className="brand-mark"><Radio size={15} /></span><span>DOOMSDAY<span className="brand-muted">WATCH</span></span></div>
        <span>MADE FOR THE WAIT. NOT AFFILIATED WITH MARVEL OR STAR CINEPLEX.</span>
        <span>v1.0.0 · OPEN SOURCE</span>
      </footer>
    </main>
  );
}
