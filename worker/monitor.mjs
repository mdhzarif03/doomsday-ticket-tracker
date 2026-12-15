import { createServer } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { chromium } from "playwright";

const PORT = Number(process.env.PORT || 8787);
const SECRET = process.env.WORKER_SECRET;
const INTERVAL_MS = 30_000;
const TARGET = /avengers\s*[:\-–]?\s*doomsday/i;

const SOURCES = [
  { label: "Public showtimes", url: "https://starcineplex.com/showtimes", kind: "showtimes" },
  { label: "Now showing", url: "https://starcineplex.com/movies?status=now-showing", kind: "now" },
  { label: "Coming soon", url: "https://starcineplex.com/movies?status=coming-soon", kind: "coming" },
];

let browser;
let latest = initialStatus();
let checking = false;

function initialStatus() {
  return {
    movie: "Avengers: Doomsday",
    status: "unknown",
    checkedAt: new Date().toISOString(),
    bookingUrl: "https://starcineplex.com/showtimes",
    summary: "The VPS browser monitor is starting its first check.",
    sources: SOURCES.map((source) => ({
      label: source.label,
      url: source.url,
      reachable: false,
      titleFound: false,
      status: "unknown",
      evidence: "Waiting for the first browser check.",
      bookingUrl: null,
    })),
  };
}

function blockedText(text) {
  return /access denied|verify you are human|checking your browser|captcha|unusual traffic|temporarily blocked|cloudflare ray id/i.test(text);
}

async function inspect(source, context) {
  const page = await context.newPage();
  try {
    const response = await page.goto(source.url, {
      waitUntil: "domcontentloaded",
      timeout: 20_000,
    });

    await page.waitForTimeout(2_500);

    const result = await page.evaluate((patternSource) => {
      const pattern = new RegExp(patternSource, "i");
      const bodyText = document.body?.innerText?.replace(/\s+/g, " ").trim() ?? "";
      const title = document.title ?? "";
      const titleLink = [...document.querySelectorAll("a[href]")].find((anchor) =>
        pattern.test(anchor.textContent ?? "")
      );

      let matchingContainer = null;
      let bookingUrl = null;

      if (titleLink) {
        let node = titleLink;
        for (let depth = 0; node && depth < 8; depth += 1, node = node.parentElement) {
          const containerText = node.innerText ?? "";
          const showLink = [...node.querySelectorAll("a[href]")].find((anchor) =>
            /\/shows\/[^/]+\/seats/i.test(anchor.getAttribute("href") ?? "")
          );
          if (pattern.test(containerText) && showLink) {
            matchingContainer = containerText.replace(/\s+/g, " ").trim().slice(0, 500);
            bookingUrl = new URL(showLink.getAttribute("href"), location.href).toString();
            break;
          }
          if (!matchingContainer && pattern.test(containerText) && containerText.length < 2500) {
            matchingContainer = containerText.replace(/\s+/g, " ").trim().slice(0, 500);
          }
        }
      }

      return {
        bodyText,
        title,
        titleFound: pattern.test(bodyText) || pattern.test(title),
        matchingContainer,
        bookingUrl,
      };
    }, TARGET.source);

    const statusCode = response?.status() ?? 0;
    const bodyText = result.bodyText;
    const isBlocked = statusCode === 403 || statusCode === 429 || blockedText(bodyText);

    if (!response || !response.ok() || isBlocked) {
      const statusText = statusCode ? `HTTP ${statusCode}` : "No HTTP response";
      return {
        label: source.label,
        url: source.url,
        reachable: false,
        titleFound: false,
        status: "unknown",
        evidence: isBlocked
          ? `${statusText}. The site is showing an access restriction or bot check; the monitor will not attempt to bypass it.`
          : `${statusText}. The public page could not be read.`,
        bookingUrl: null,
      };
    }

    if (bodyText.length < 120 || blockedText(bodyText)) {
      return {
        label: source.label,
        url: source.url,
        reachable: false,
        titleFound: false,
        status: "unknown",
        evidence: "The page loaded without enough readable content to verify its movie listings.",
        bookingUrl: null,
      };
    }

    let sourceStatus = "not_listed";
    let evidence = "The public page loaded and the movie title was not present.";
    if (result.titleFound) {
      if (source.kind === "showtimes" && result.bookingUrl) {
        sourceStatus = "available";
        evidence = result.matchingContainer || "A showtime seat-selection link was found alongside the movie listing.";
      } else if (source.kind === "coming") {
        sourceStatus = "upcoming";
        evidence = result.matchingContainer || "The movie appears in the official coming-soon listing.";
      } else {
        sourceStatus = "unknown";
        evidence = result.matchingContainer || "The movie title is listed, but no confirmed showtime booking link was found.";
      }
    }

    return {
      label: source.label,
      url: source.url,
      reachable: true,
      titleFound: result.titleFound,
      status: sourceStatus,
      evidence,
      bookingUrl: result.bookingUrl,
    };
  } catch (error) {
    return {
      label: source.label,
      url: source.url,
      reachable: false,
      titleFound: false,
      status: "unknown",
      evidence: error instanceof Error ? error.message : "The browser could not read this page.",
      bookingUrl: null,
    };
  } finally {
    await page.close().catch(() => {});
  }
}

async function runCheck() {
  if (checking) return;
  checking = true;
  try {
    if (!browser || !browser.isConnected()) {
      browser = await chromium.launch({ headless: true });
    }

    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      locale: "en-BD",
      timezoneId: "Asia/Dhaka",
    });

    try {
      const sources = await Promise.all(SOURCES.map((source) => inspect(source, context)));
      const showtimes = sources.find((source) => source.label === "Public showtimes");
      const nowShowing = sources.find((source) => source.label === "Now showing");
      const comingSoon = sources.find((source) => source.label === "Coming soon");

      const available = showtimes?.status === "available" ? showtimes : null;
      const upcoming = comingSoon?.status === "upcoming" ? comingSoon : null;
      const anyTitle = sources.some((source) => source.titleFound);
      const allReadable = sources.every((source) => source.reachable);
      const status = available
        ? "available"
        : upcoming
          ? "upcoming"
          : anyTitle
            ? "unknown"
            : allReadable
              ? "not_listed"
              : "unknown";

      latest = {
        movie: "Avengers: Doomsday",
        status,
        checkedAt: new Date().toISOString(),
        bookingUrl: available?.bookingUrl || "https://starcineplex.com/showtimes",
        summary: status === "available"
          ? "A seat-selection link was found in the official showtimes listing. Open Star Cineplex to confirm the current seats."
          : status === "upcoming"
            ? "The movie appears in Star Cineplex's coming-soon listing. No bookable showtime was detected."
            : status === "not_listed"
              ? "All three public listings loaded successfully, but Avengers: Doomsday was not listed."
              : "The public pages did not provide enough reliable evidence to confirm availability.",
        sources,
      };
    } finally {
      await context.close().catch(() => {});
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "The browser monitor failed.";
    latest = {
      ...initialStatus(),
      checkedAt: new Date().toISOString(),
      summary: message,
      sources: SOURCES.map((source) => ({
        label: source.label,
        url: source.url,
        reachable: false,
        titleFound: false,
        status: "unknown",
        evidence: message,
        bookingUrl: null,
      })),
    };
  } finally {
    checking = false;
  }
}

function authorized(request) {
  if (!SECRET) return false;
  const supplied = request.headers.authorization || "";
  const expected = `Bearer ${SECRET}`;
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

const server = createServer((request, response) => {
  if (request.url === "/health" && request.method === "GET") {
    response.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    response.end(JSON.stringify({ ok: true, checking, checkedAt: latest.checkedAt }));
    return;
  }

  if (request.url === "/status" && request.method === "GET") {
    if (!authorized(request)) {
      response.writeHead(401, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: "Unauthorized" }));
      return;
    }
    response.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    response.end(JSON.stringify(latest));
    return;
  }

  response.writeHead(404, { "content-type": "application/json" });
  response.end(JSON.stringify({ error: "Not found" }));
});

if (!SECRET) {
  console.error("WORKER_SECRET is required. Refusing to start an unauthenticated status endpoint.");
  process.exit(1);
}

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Doomsday Watch browser monitor listening on :${PORT}`);
  void runCheck();
  setInterval(() => void runCheck(), INTERVAL_MS);
});

async function shutdown() {
  server.close();
  if (browser) await browser.close().catch(() => {});
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
