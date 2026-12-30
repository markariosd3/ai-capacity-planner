# Putting the capacity planner online

The website goes on Render as a free static site and the HTTP API as a free
web service, both from `render.yaml`. A free UptimeRobot check keeps the API
awake and emails you when it stops answering.

## 1. Put the code on GitHub

1. Connect GitHub to Claude: <https://claude.ai/connect-github>.
2. Create a repository, for example `ai-capacity-planner`. A **private**
   repository works with Render and keeps the code to you and anyone you
   invite. A **public** one lets anyone on the internet read the code.
3. Push this folder to it (`render.yaml` must be at the top level).

## 2. Launch on Render

1. Sign in at <https://render.com> (signing in with GitHub is easiest).
2. Choose **New > Blueprint**, let Render see the repository, pick it, and
   choose **Apply**. Render reads `render.yaml` and makes two services:
   - `capacity-planner-api`: the API, free web service, health check
     `/v1/health`.
   - `capacity-planner-site`: the website, free static site, built from
     `dist/`.
3. Wait for both to show **Live**, then open the API's address with
   `/v1/health` on the end, for example
   `https://capacity-planner-api-uamx.onrender.com/v1/health` (the live one). It should show
   `{"status":"ok"}`. Render may add letters to the name if it is taken, so
   copy the address Render shows.

Free web services sleep after 15 minutes with no visits and take about a
minute to wake. Each Render workspace gets 750 free hours a month; one API
kept awake all month uses about 744, so keep only one free web service awake.
The static site does not use those hours.

## 3. Keep it awake and get alerts with UptimeRobot

1. Sign up at <https://uptimerobot.com> (free plan: 50 monitors, a check
   every 5 minutes, email alerts).
2. **Add New Monitor**: type **HTTP(s)**, name `Capacity planner API`, URL
   the health address from step 2.3, interval **5 minutes**.
3. Tick your email as the alert contact and save.

UptimeRobot then visits every 5 minutes, which stops the API sleeping, and
emails you when the API stops answering and again when it is back. The API
answers both GET and HEAD at `/v1/health`.

## 4. Keep the prices current

Every price source in `data/assumptions.json` has a `checked` date. When any
source is older than `maxAgeDays` (30), the site shows an "out of date"
badge and warning, and the API's plans carry `data.freshness.stale: true`.

- **Automatic:** `.github/workflows/refresh-prices.yml` runs on the 1st of each
  month (and from **Actions > Refresh prices > Run workflow**). It runs
  `npm run refresh-prices`, which reads the Claude API price list itself, with
  no AI and no API keys. If a price changed, it opens a pull request; merge it
  and Render redeploys. If a source is stale, it opens an issue named "Price
  sources need a check". For the pull request, turn on **Settings > Actions >
  General > Workflow permissions > Allow GitHub Actions to create and approve
  pull requests**.
- **By hand:** the GPU hourly rate (Lambda, with RunPod and AWS noted beside
  it) and the context windows have no public price feed, so the script lists
  them for a person. Open each source's `url`, update the figures, set its
  `checked` to today, then run `npm test`.
- **Run it yourself:** `npm run refresh-prices` prints what it changed and
  what is stale.

## If the API's address changes

Update it in `docs/openapi.json` (`servers`), `public/llms.txt`, `api.html`,
`README.md` and the UptimeRobot monitor.
