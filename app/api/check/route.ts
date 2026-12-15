import { NextResponse } from "next/server";
import * as cheerio from "cheerio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

type CheckStatus = "available" | "upcoming" | "not_listed" | "unknown";

type SourceResult = {
  url: string;
  reachable: boolean;
  titleFound: boolean;
  status: CheckStatus;
  evidence: string;
  bookingUrl: string | null;
};

const TARGET_TITLE = /avengers\\s*[:\\-–]?\\s*doomsday/i;
const BOOKING_WORDS = /\\b(book\\s*now|buy\\s*tickets?|book\\s*tickets?|select\\s*show|choose\\s*show|available\\s*now|get\\s*tickets?)\\b/i;
const UPCOMING_WORDS = /\\b(coming\\s*soon|upcoming|not\\s*yet\\s*available|tickets?\\s*(will\\s*be|go)\\s*(on\\s*sale|available))\\b/i;
const SOURCES = ["https://starcineplex.com/", "https://ticket.cineplexbd.com/home"];

function cleanText(value: string) {
  return value.replace(/\\s+/g, " ").trim();
}

function findStructuredTitle($: cheerio.CheerioAPI) {
  let found = false;
  $('script[type="application/ld+json"]').each((_, node) => {
    const raw = $(node).contents().text();
    if (TARGET_TITLE.test(raw)) found = true;
  });
  return found;
}

async function inspectSource(url: string): Promise<SourceResult> {
  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(10_000),
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; DoomsdayWatch/1.0; +https://github.com/mdhzarif03/doomsday-ticket-tracker)",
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
    const structuredTitle = findStructuredTitle($);
    const titleTag = $("title").text();
    const metaText = [
      $('meta[property="og:title"]').attr("content") ?? "",
      $('meta[name="description"]').attr("content") ?? "",
    ].join(" ");
    const scriptText = $("script").map((_, node) => $(node).html() ?? "").get().join(" ");
    const rawHasTitle = TARGET_TITLE.test(html);
    const pageTitleHasMovie = TARGET_TITLE.test(titleTag) || TARGET_TITLE.test(metaText);
    const structuredBooking = /availability|offers|potentialAction/i.test(scriptText) && TARGET_TITLE.test(scriptText);

    const visible = $("body").clone();
    visible("script, style, noscript, svg, nav, footer").remove();
    const pageText = cleanText(visible.text());
    const titleNode = visible("a, h1, h2, h3, h4, article, li, [class*=movie], [class*=film], [class*=card]")
      .filter((_, element) => TARGET_TITLE.test(cleanText($(element).text())))
      .first();

    const titleFound = TARGET_TITLE.test(pageText) || structuredTitle || pageTitleHasMovie || rawHasTitle;
    let relevantText = "";
    let bookingUrl: string | null = null;
    let bookingActionFound = false;

    if (titleNode.length) {
      const card = titleNode.closest("article, li, [class*=movie], [class*=film], [class*=card]");
      const context = card.length ? card : titleNode.parent();
      relevantText = cleanText(context.text());
      const links = context.find("a[href], button").addBack("a[href], button");
      links.each((_, element) => {
        const label = cleanText($(element).text());
        const href = String($(element).attr("href") ?? "");
        if (!bookingActionFound && (BOOKING_WORDS.test(label) || /ticket|book|showtime/i.test(href))) {
          bookingActionFound = true;
          if (href) bookingUrl = new URL(href, response.url).toString();
        }
      });
    }

    if (!relevantText && titleFound) {
      const haystack = pageText || cleanText(html.replace(/<[^>]+>/g, " "));
      const index = haystack.search(TARGET_TITLE);
      relevantText = index >= 0 ? haystack.slice(Math.max(0, index - 140), index + 420) : cleanText(titleTag || metaText);
    }

    const contextText = relevantText || pageText;
    const hasUpcomingSignal = UPCOMING_WORDS.test(contextText);
    const hasBookingSignal = bookingActionFound || BOOKING_WORDS.test(contextText);
    const status: CheckStatus = hasUpcomingSignal
      ? "upcoming"
      : titleFound && hasBookingSignal
        ? "available"
        : titleFound
          ? "unknown"
          : pageText.length < 80 || (html.length > 8_000 && !pageText)
            ? "unknown"
            : "not_listed";

    return {
      url: response.url,
      reachable: true,
      titleFound,
      status,
      evidence: relevantText.slice(0, 360) || (titleFound
        ? "The title was found in page metadata or structured content, but no reliable booking state was visible."
        : status === "unknown"
          ? "The page loaded, but its rendered content could not be inspected reliably."
          : "The movie title was not found in the page content."),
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
  const sources = await Promise.all(SOURCES.map(inspectSource));
  const uniqueSources = sources.filter((source, index) =>
    sources.findIndex((candidate) => candidate.url === source.url) === index
  );

  const available = uniqueSources.find((source) => source.status === "available");
  const upcoming = uniqueSources.find((source) => source.status === "upcoming");
  const listed = uniqueSources.find((source) => source.titleFound);
  const uncertain = uniqueSources.some((source) => source.status === "unknown");
  const reachable = uniqueSources.some((source) => source.reachable);

  const status: CheckStatus = available
    ? "available"
    : upcoming
      ? "upcoming"
      : listed || uncertain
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
              ? "The movie was not found in the readable content of the checked pages."
              : "The pages loaded, but their content did not provide enough reliable evidence to confirm ticket status.",
      sources: uniqueSources,
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate",
        Pragma: "no-cache",
      },
    },
  );
}
