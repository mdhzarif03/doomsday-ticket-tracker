import { NextResponse } from "next/server";
import * as cheerio from "cheerio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CheckStatus = "available" | "upcoming" | "not_listed" | "unknown";

type SourceResult = {
  url: string;
  reachable: boolean;
  titleFound: boolean;
  status: CheckStatus;
  evidence: string;
  bookingUrl: string | null;
};

const TARGET_TITLE = /avengers\s*[:\-–]?\s*doomsday/i;
const BOOKING_WORDS = /\b(book\s*now|buy\s*tickets?|book\s*tickets?|select\s*show|choose\s*show|available\s*now|get\s*tickets?)\b/i;
const UPCOMING_WORDS = /\b(coming\s*soon|upcoming|not\s*yet\s*available|tickets?\s*(will\s*be|go)\s*(on\s*sale|available))\b/i;

async function inspectSource(url: string): Promise<SourceResult> {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(12_000),
      headers: {
        "User-Agent": "DoomsdayWatch/1.0 (availability monitor; respectful periodic checks)",
        Accept: "text/html,application/xhtml+xml",
      },
    });

    if (!response.ok) {
      return {
        url,
        reachable: false,
        titleFound: false,
        status: "unknown",
        evidence: `The source returned HTTP ${response.status}.`,
        bookingUrl: null,
      };
    }

    const html = await response.text();
    const $ = cheerio.load(html);
    $("script, style, noscript, svg").remove();

    const pageText = $("body").text().replace(/\s+/g, " ").trim();
    const titleNode = $("a, h1, h2, h3, h4, article, li, [class*=movie], [class*=film]")
      .filter((_, element) => TARGET_TITLE.test($(element).text()))
      .first();

    const titleFound = TARGET_TITLE.test(pageText);
    let relevantText = "";
    let bookingUrl: string | null = null;

    if (titleNode.length) {
      const ancestors = titleNode.parents().toArray();
      const card = ancestors.find((element) => {
        const tag = element.tagName?.toLowerCase() ?? "";
        const className = String($(element).attr("class") ?? "");
        return ["article", "li"].includes(tag) || /movie|film|card|listing/i.test(className);
      });
      const context = card ? $(card) : titleNode.parent();
      relevantText = context.text().replace(/\s+/g, " ").trim();

      const link = context.find("a[href]").addBack("a[href]").filter((_, element) => {
        const label = $(element).text();
        const href = String($(element).attr("href") ?? "");
        return BOOKING_WORDS.test(label) || /ticket|book|showtime/i.test(href);
      }).first();

      const href = link.attr("href");
      if (href) bookingUrl = new URL(href, response.url).toString();
    }

    if (!relevantText) {
      const index = pageText.search(TARGET_TITLE);
      relevantText = index >= 0 ? pageText.slice(Math.max(0, index - 100), index + 260) : "";
    }

    const status: CheckStatus = !titleFound
      ? "not_listed"
      : BOOKING_WORDS.test(relevantText)
        ? "available"
        : UPCOMING_WORDS.test(relevantText) || UPCOMING_WORDS.test(pageText.slice(Math.max(0, pageText.search(TARGET_TITLE) - 80), pageText.search(TARGET_TITLE) + 300))
          ? "upcoming"
          : "unknown";

    return {
      url: response.url,
      reachable: true,
      titleFound,
      status,
      evidence: relevantText.slice(0, 320) || (titleFound ? "The movie title appears on the page, but its booking status could not be confirmed." : "The movie title was not found in the page content."),
      bookingUrl,
    };
  } catch (error) {
    return {
      url,
      reachable: false,
      titleFound: false,
      status: "unknown",
      evidence: error instanceof Error ? error.message : "The source could not be checked.",
      bookingUrl: null,
    };
  }
}

export async function GET() {
  const sources = await Promise.all([
    inspectSource("https://starcineplex.com/"),
    inspectSource("https://ticket.cineplexbd.com/home"),
  ]);

  const available = sources.find((source) => source.status === "available");
  const upcoming = sources.find((source) => source.status === "upcoming");
  const listed = sources.find((source) => source.titleFound);
  const reachable = sources.some((source) => source.reachable);

  const status: CheckStatus = available
    ? "available"
    : upcoming
      ? "upcoming"
      : listed
        ? "unknown"
        : reachable
          ? "not_listed"
          : "unknown";

  const bookingUrl =
    available?.bookingUrl ??
    upcoming?.bookingUrl ??
    listed?.bookingUrl ??
    "https://starcineplex.com/";

  return NextResponse.json(
    {
      movie: "Avengers: Doomsday",
      status,
      checkedAt: new Date().toISOString(),
      bookingUrl,
      summary:
        status === "available"
          ? "A booking action appears alongside the movie listing. Verify the official booking page before purchasing."
          : status === "upcoming"
            ? "The movie is listed, but the page indicates that tickets are not on sale yet."
            : status === "not_listed"
              ? "The movie was not found in the checked page content."
              : "The site could not confirm the movie's ticket status. Check the source manually.",
      sources,
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    },
  );
}
