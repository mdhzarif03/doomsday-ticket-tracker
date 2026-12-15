import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 10;

const SOURCE_URLS = [
  "https://starcineplex.com/showtimes",
  "https://starcineplex.com/movies?status=now-showing",
  "https://starcineplex.com/movies?status=coming-soon",
];

function unavailableResponse(message: string) {
  const sources = SOURCE_URLS.map((url, index) => ({
    label: ["Public showtimes", "Now showing", "Coming soon"][index],
    url,
    reachable: false,
    titleFound: false,
    status: "unknown" as const,
    evidence: message,
    bookingUrl: null,
  }));

  return {
    movie: "Avengers: Doomsday",
    status: "unknown" as const,
    checkedAt: new Date().toISOString(),
    bookingUrl: "https://starcineplex.com/showtimes",
    summary: message,
    sources,
  };
}

export async function GET() {
  const workerUrl = process.env.MONITOR_WORKER_URL?.replace(/\/+$/, "");
  const workerSecret = process.env.MONITOR_WORKER_SECRET;

  if (!workerUrl || !workerSecret) {
    return NextResponse.json(
      unavailableResponse(
        "The VPS browser monitor is not connected yet. Configure MONITOR_WORKER_URL and MONITOR_WORKER_SECRET in the web app environment.",
      ),
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  }

  try {
    const response = await fetch(`${workerUrl}/status`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
      headers: { Authorization: `Bearer ${workerSecret}`, Accept: "application/json" },
    });

    if (!response.ok) throw new Error(`The VPS monitor returned HTTP ${response.status}.`);

    const data = await response.json();
    if (
      data?.movie !== "Avengers: Doomsday" ||
      !Array.isArray(data?.sources) ||
      typeof data?.checkedAt !== "string"
    ) {
      throw new Error("The VPS monitor returned an unexpected response.");
    }

    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store, no-cache, max-age=0, must-revalidate", Pragma: "no-cache" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The VPS monitor could not be reached.";
    return NextResponse.json(unavailableResponse(message), {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  }
}
