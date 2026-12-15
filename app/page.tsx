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
  label: string;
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
      return { label: "Bookable showtime detected", detail: "A seat-selection link appeared beside the movie. Open Star Cineplex to confirm current seats.", tone: "available" };
    case "upcoming":
      return { label: "Coming soon", detail: "The movie is listed, but ticket sales do not appear to be open.", tone: "upcoming" };
    case "not_listed":
      return { label: "Not listed yet", detail: "No matching movie listing was found on the checked pages.", tone: "quiet" };
    default:
      return { label: "Status unconfirmed", detail: "The monitor could not obtain enough reliable evidence. This is not proof that tickets are unavailable.", tone: "unknown" };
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

  const checkNow = useCallback(async () => {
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
          new Notification("Avengers: Doomsday showtime detected", {
            body: "Star Cineplex shows a seat-selection link. Open the official page to verify current availability.",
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
    void checkNow();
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
        <p className="hero-copy">Tracking Star Cineplex’s public movie listings and showtimes.</p>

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
            <p className="movie-description">A dedicated browser monitor checks Star Cineplex every 30 seconds, even when this dashboard is closed.</p>
            <div className="movie-meta">
              <span><span className="meta-dot" /> STAR CINEPLEX</span>
              <span>BD · ALL BRANCHES</span>
            </div>
            <a className="text-link" href="https://starcineplex.com/showtimes" target="_blank" rel="noreferrer">
              View official showtimes <ChevronRight size={15} />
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
          <div className="monitor-state"><span className={monitoring ? "pulse-dot" : "idle-dot"} /> {monitoring ? "DASHBOARD LIVE" : "DASHBOARD PAUSED"}</div>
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
            <button className="button button-primary" onClick={() => void checkNow()} disabled={checking}>
              <RefreshCw size={15} className={checking ? "spin" : ""} /> Check now
            </button>
            <button className="button button-quiet" onClick={() => setMonitoring((value) => !value)}>
              {monitoring ? "Pause monitor" : "Resume monitor"}
            </button>
          </div>
        </div>

        {result?.status === "available" && (
          <div className="availability-banner">
            <div><BellRing size={18} /><strong>Bookable showtime detected.</strong> Confirm that seats are still available before making plans.</div>
            <a href={result.bookingUrl} target="_blank" rel="noreferrer">Open seat selection <ExternalLink size={13} /></a>
          </div>
        )}

        <div className="metrics-grid">
          <div className="metric-card">
            <div className="metric-label"><Activity size={14} /> LAST CHECK</div>
            <div className="metric-value">{formatTime(lastChecked ?? undefined)}</div>
            <div className="metric-note">VPS monitor time · Bangladesh</div>
          </div>
          <div className="metric-card">
            <div className="metric-label"><RefreshCw size={14} /> NEXT CHECK</div>
            <div className="metric-value">{monitoring ? (checking ? "Checking…" : `in ${Math.ceil(nextCheck / 1000)}s`) : "Paused"}</div>
            <div className="metric-note">Monitor itself checks every 30 seconds</div>
          </div>
          <div className="metric-card">
            <div className="metric-label"><Wifi size={14} /> SOURCES ONLINE</div>
            <div className="metric-value">{result ? `${availableSources} / ${result.sources.length}` : "— / 3"}</div>
            <div className="metric-note">Official showtimes and movie listings</div>
          </div>
        </div>
      </section>

      <section className="page-width lower-grid">
        <div className="panel">
          <div className="panel-heading">
            <div><div className="section-kicker">02 / ALERTS</div><h3>Never miss the drop.</h3></div>
            <div className="panel-icon"><Bell size={18} /></div>
          </div>
          <p className="panel-copy">The VPS monitor keeps checking in the background. Browser notifications appear when this dashboard is open and a bookable showtime is detected.</p>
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
          {result?.sources.map((source) => (
            <div className="source-row" key={source.url}>
              <div className="source-icon"><Film size={16} /></div>
              <div className="source-copy"><strong>{source.label}</strong><span>{source.url.replace("https://starcineplex.com", "starcineplex.com")}</span></div>
              {source.reachable ? <span className="source-status online">ONLINE</span> : <span className="source-status offline">CHECK</span>}
            </div>
          ))}
          <a className="source-link" href="https://starcineplex.com/showtimes" target="_blank" rel="noreferrer">Open official showtimes <ExternalLink size={13} /></a>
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
                <strong>{source.label} checked</strong>
                <span>{source.evidence}</span>
              </div>
              <span className="activity-time">{formatTime(result.checkedAt)}</span>
            </div>
          ))}
          {!result && <div className="empty-activity"><LoaderCircle className="spin" size={17} /> Waiting for the first monitor result…</div>}
        </div>
        <p className="disclaimer">A detected seat-selection link means a showtime is listed, not that seats are guaranteed to remain available. Always verify directly with Star Cineplex. This project does not reserve or purchase tickets.</p>
      </section>

      <footer className="footer page-width">
        <div className="brand footer-brand"><span className="brand-mark"><Radio size={15} /></span><span>DOOMSDAY<span className="brand-muted">WATCH</span></span></div>
        <span>MADE FOR THE WAIT. NOT AFFILIATED WITH MARVEL OR STAR CINEPLEX.</span>
        <span>v1.1.0 · OPEN SOURCE</span>
      </footer>
    </main>
  );
}
