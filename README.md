# Weekend Go Where

A fresh project using plain **HTML, CSS and JavaScript**, with a small Node.js server. No framework or build step is required. Prettier is the only development dependency; the app has no runtime dependencies. Venue feeds work without a key; automatic wider web discovery requires a Brave Search API key.

## Run it

Install Node.js 22 or newer, open a terminal in this folder, and run:

```sh
npm ci
npm start
```

Open **http://127.0.0.1:4173**. Use `npm run dev` to restart the server automatically when editing files, and `npm test` to run the checks.

Both `npm start` and `npm run dev` automatically run Prettier before launching the server. Run `npm run format` to format manually or `npm run format:check` to check without changing files. Formatting uses two spaces, single quotes in JavaScript, semicolons and a 100-character target line width. Generated event data, dependencies and the lockfile are excluded. Watch-mode restarts do not rerun formatting; each new `npm run dev` invocation does. Running `node server.js` directly bypasses the npm formatting hook.

## Automatic updates

- The server fetches Suntec Singapore’s public feed and Esplanade’s public server-rendered featured listings on startup and refreshes them every six hours while running.
- If a refresh fails, it retries after five minutes and keeps the last successful feed.
- Successful results are saved in `data/events.json`, so they survive restarts when the hosting service retains local files.
- The page checks for new results every ten minutes and when you return to an old tab. It shows the source timestamp and warns when saved results are stale.
- Automatic event discovery needs no visitor input. The optional search box only filters already loaded results.

Live events appear **in the same list as the evergreen outings**. Use the search box to filter titles, details and areas without leaving the page. Date, interest, admission and indoor filters still apply. Clearing the search restores all matching ideas. The Google link remains an optional broader web search.

Without a search key, coverage is **Suntec Singapore and Esplanade’s featured listings**. Esplanade's public HTML currently exposes a small featured selection, not every event loaded by its interactive search. Each source shows its own refresh timestamp; a failed source retains its saved events while the other can update. Expired events are removed. Unknown prices are excluded from limited budgets; unknown indoor status is excluded from indoor-only results. Esplanade uses City Hall as its approximate MRT area. A production date range may include days without performances: confirm dates, opening hours, tickets and entry restrictions with the organiser.

## Automatic internet discovery

With `BRAVE_SEARCH_API_KEY` configured, every refresh searches the web for ongoing Singapore events and upcoming weekend events. It makes two date-aware searches, examines up to 12 unique result pages, and adds events with published JSON-LD dates and a physical Singapore venue. This is automatic discovery, not a visitor-entered query or a Google redirect. It covers current events and events starting within 30 days; selected-date filters determine which cards appear.

Search snippets are never treated as verified event dates. Pages without valid start/end dates or Singapore location metadata are skipped, as are cancelled, postponed, expired and online-only events. Coverage depends on the search index and accessible structured data, so some real events will be missed. Search-discovered events use unknown MRT area/indoor status rather than guessed values. Cards link to their source and appear without typing. Two searches are made per six-hour refresh; successful discovery is cached for six hours even if a venue source needs retries.

To enable it:

1. Obtain a [Brave Search API key](https://api-dashboard.search.brave.com/).
2. Add a repository Actions secret named **`BRAVE_SEARCH_API_KEY`** under GitHub **Settings → Secrets and variables → Actions**. Do not put it in `public/`, Git, or browser code.
3. Push these workflow and app changes to the default branch. In **Settings → Pages**, choose **GitHub Actions** as the source.
4. Run **Discover events and publish** from the Actions tab once. Subsequent runs are scheduled every six hours, and the website checks the published index every ten minutes.

For local discovery, set the same environment variable in the shell before `npm start` or `npm run events:update`. This project does not automatically load `.env` files. Until the secret is configured, the website says broader web discovery is not enabled and continues to show venue feeds.

## Files

```text
public/
  index.html          Page structure
  style.css           Styling
  app.js              Filters, meeting suggestions and event display
  data.js             MRT locations and everyday outing ideas
  planner.js          Distance ranking and filtering functions
server/
  events.js           Fetch and normalise the event feed
  event-store.js      Refresh schedule, cache and failure handling
server.js             Web server and API
tests/                Automated checks
package.json          Run commands
```

## Hosting and GitHub

The intended hosting target is **GitHub Pages**, with the repository `franceneee/weekend-go-where`. Public deployment is a separate setup step.

Run `npm run events:update` to fetch the internet sources and generate `public/events.json`. This public index is intentionally committed so static hosting can serve it. The browser loads `./events.json`, which works under a GitHub Pages repository path. The local Node server serves the same URL from its live cache; `/api/events` remains available.

The `Discover events and publish` Actions workflow refreshes and commits the index every six hours or on manual dispatch once this workflow reaches the default branch, then publishes `public/` to GitHub Pages. On a total source failure it leaves the previous index and deployment untouched and fails visibly. Partial failures preserve that source's last successful listings. Schedules can be delayed, and GitHub disables schedules in inactive public repositories after 60 days. Repository rules must allow the workflow's commit.

**Event-content refresh and code deployment are distinct steps in the workflow.** The schedule refreshes event data and publishes the current `public/` files so visitors see it. Code edits reach Pages on the next scheduled or manual run; automatic deployment on every push is not configured. The explicit deployment job is necessary because commits made with `GITHUB_TOKEN` do not trigger another Actions workflow or a Pages branch build. The workflow and Pages settings have not been activated remotely by this task.

Local development continues to use `npm start` or `npm run dev`. For optional Node.js hosting, use `npm start`, `HOST=0.0.0.0`, and the host-provided `PORT`; `/health` is available for health checks.

Do not commit `data/`, credentials or `.env` files. The included `.gitignore` excludes these.

## Meeting-point limitations

Meeting suggestions use approximate MRT area centres and minimise the longest straight-line distance. They are **not** actual MRT travel-time calculations. Each person gets a Google Maps transit link to check their journey. Group choices stay in page memory and are not saved to the server.

Photograph: Nana on Unsplash, linked in the page footer. Google Fonts and the photo require internet access.
