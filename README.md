# Doomsday Watch

A small availability-monitoring dashboard that checks Star Cineplex's public movie listing and ticket portal for **Avengers: Doomsday**.

> This project is an independent fan-made monitor. It is not affiliated with Marvel Studios or Star Cineplex, and it does not reserve or purchase tickets.

## What it does

- Checks the public Star Cineplex website and its ticket portal.
- Looks for the Avengers: Doomsday listing and visible booking actions.
- Refreshes automatically every two minutes while the dashboard is open.
- Can show browser notifications while the dashboard is open and the browser grants notification permission.
- Shows source reachability, the latest check, and the evidence used for the status.
- Links back to the official site for confirmation and booking.

## Stack

- Next.js 15 / React 19
- TypeScript
- Tailwind CSS 4
- Cheerio for server-side HTML parsing
- Vercel Functions

## Run locally

Requires Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Deploy to Vercel

1. Import this repository into Vercel.
2. Keep the framework preset as Next.js.
3. Deploy. No database or API key is required for the current version.

The optional `CRON_SECRET` variable is documented in `.env.example`. The included Vercel cron entry performs a daily server-side check. On the free Hobby plan, Vercel Cron is limited to daily schedules; the two-minute automatic refresh is performed by the open dashboard in the browser. A closed browser will not run that browser timer.

## Notifications and limitations

Browser notifications require permission. In this version, the dashboard must remain open in a browser for the two-minute checks and immediate browser notification flow to work. Closing the tab or browser stops client-side polling.

A future background-notification version can use Web Push subscriptions plus persistent storage and a more frequent scheduled worker. That requires additional infrastructure and configuration.

The checker uses public page HTML and conservative text heuristics. If Star Cineplex changes its page structure, blocks automated requests, or renders listings only after client-side scripts run, the result may be `unknown` or inaccurate. A detected booking action is a signal, not a guarantee that seats remain available. Always verify directly on the official Star Cineplex website before purchasing.

## Project structure

```
app/
  api/check/route.ts   # Server-side source checker
  globals.css          # Dashboard styling
  layout.tsx           # App metadata and root layout
  page.tsx             # Monitoring dashboard
```

## Sources checked

- https://starcineplex.com/
- https://ticket.cineplexbd.com/home

Please keep checks respectful. Do not attempt to bypass access controls, bot challenges, authentication, or other restrictions on either website.
