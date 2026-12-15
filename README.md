# Doomsday Watch

An independent monitor for **Avengers: Doomsday** listings and showtimes on Star Cineplex Bangladesh.

> Not affiliated with Marvel Studios or Star Cineplex. This project does not reserve or purchase tickets.

## How monitoring works

- A dedicated Playwright browser worker runs continuously on a VPS.
- Every 30 seconds it reads Star Cineplex's public showtimes, now-showing, and coming-soon pages as a normal browser would.
- A showtime is only marked as potentially bookable when a seat-selection link appears in the same movie listing.
- The dashboard reads the worker's latest result. It can be closed without stopping the VPS monitor.
- Browser notifications appear while the dashboard is open. They are not push notifications when the browser is closed.
- If Star Cineplex blocks the browser or shows a bot check, the worker reports an unconfirmed result. It does not attempt to bypass the restriction.

## Architecture

- Dashboard: Next.js 15 / React 19 / TypeScript / Tailwind CSS 4, deployable on Vercel.
- Monitor: Node.js + Playwright Chromium, intended to run continuously on a VPS.
- Private worker endpoint: HTTP bearer-secret authentication between the dashboard server and monitor worker.
- No unofficial API, user login, personal account token, or ticket-purchase action is used.

## 1. Deploy the dashboard

Deploy the repository to Vercel as a standard Next.js project.

Set these environment variables in the Vercel project:

- `MONITOR_WORKER_URL`: the HTTPS base URL of the monitor worker, without a trailing slash.
- `MONITOR_WORKER_SECRET`: a long random secret shared only with the worker.

The dashboard's `/api/check` route reads the worker's authenticated `/status` endpoint.

## 2. Run the monitor on a VPS

The worker is in the `worker/` directory. Requirements: Node.js 20.9+ and a Linux VPS.

```bash
cd worker
npm install
npx playwright install --with-deps chromium
cp .env.example .env
```

Set `WORKER_SECRET` in `worker/.env` to the exact same secret as `MONITOR_WORKER_SECRET` in Vercel. Set `PORT=8787` unless you choose another port.

Start it:

```bash
npm start
```

The worker starts checking immediately and repeats every 30 seconds. Keep it running with systemd or another process manager. Put it behind HTTPS using a reverse proxy, and expose only the monitor service's HTTPS endpoint. Do not expose the secret in frontend code or commit it to Git.

### Keep it running with systemd (Ubuntu)

After cloning the repository into `~/doomsday-ticket-tracker` and creating `worker/.env`:

```bash
mkdir -p ~/.config/systemd/user
cp worker/doomsday-watch.service.example ~/.config/systemd/user/doomsday-watch.service
systemctl --user daemon-reload
systemctl --user enable --now doomsday-watch
systemctl --user status doomsday-watch
```

If the repository is in a different directory, edit `WorkingDirectory` and `EnvironmentFile` in the copied service file first. Keep the service running with your normal user account. Configure an HTTPS reverse proxy and DNS name for the worker, then set that HTTPS URL as `MONITOR_WORKER_URL` in Vercel.


Endpoints:
- `GET /health`: basic health status.
- `GET /status`: latest monitor result; requires `Authorization: Bearer <WORKER_SECRET>`.

## 3. Verify

1. Open `https://your-monitor-host/health` and confirm it returns `ok: true`.
2. Add the two environment variables to Vercel and redeploy the dashboard.
3. Open the dashboard and check that all three source rows show actual reachability and evidence.
4. Compare the result with the official [Star Cineplex showtimes page](https://starcineplex.com/showtimes).

A status of `unknown` is intentional when the site cannot be read reliably. `not_listed` is only returned when all three public pages load and the movie title is absent. `available` means a seat-selection link was found, not that a seat is guaranteed to remain available.

## Local development

Dashboard:

```bash
npm install
npm run dev
```

Worker:

```bash
cd worker
npm install
npx playwright install chromium
WORKER_SECRET=replace-with-a-long-random-secret npm start
```

## Project structure

```
app/
  api/check/route.ts   # Authenticated proxy to the VPS monitor
  page.tsx             # Dashboard
worker/
  monitor.mjs          # Persistent public-page browser monitor
  package.json
  .env.example
```
