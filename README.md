# Weekend Go Where

A fresh project using plain **HTML, CSS and JavaScript**, with a small Node.js server. No framework, build step or paid API key is required. Prettier is the only development dependency; the app has no runtime dependencies.

## Run it

Install Node.js 22 or newer, open a terminal in this folder, and run:

```sh
npm ci
npm start
```

Open **http://127.0.0.1:4173**. Use `npm run dev` to restart the server automatically when editing files, and `npm test` to run the checks.

Both `npm start` and `npm run dev` automatically run Prettier before launching the server. Run `npm run format` to format manually or `npm run format:check` to check without changing files. Formatting uses two spaces, single quotes in JavaScript, semicolons and a 100-character target line width. Generated event data, dependencies and the lockfile are excluded. Watch-mode restarts do not rerun formatting; each new `npm run dev` invocation does. Running `node server.js` directly bypasses the npm formatting hook.

## Automatic updates

- The server fetches Suntec Singapore’s public event feed on startup and refreshes it every six hours while running.
- If a refresh fails, it retries after five minutes and keeps the last successful feed.
- Successful results are saved in `data/events.json`, so they survive restarts when the hosting service retains local files.
- The page checks for new results every ten minutes and when you return to an old tab. It shows the source timestamp and warns when saved results are stale.
- This is automatic event content, not automatic deployment of code changes.

Live events currently cover **Suntec Singapore**, plus a few evergreen outings. The feed is not a full Singapore events catalogue. Confirm opening hours, ticket availability and entry restrictions on the linked organiser pages.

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

The intended hosting target is **GitHub Pages**, with a **public repository** named `weekend-go-where`. The repository and public deployment have not been created yet.

The current app still uses a Node.js server for `/api/events`; GitHub Pages serves static files and cannot run that server. Before publishing, the event feed needs to be exported as a static JSON file by a scheduled GitHub Actions workflow, and the browser needs to load it using a repository-relative URL. Failed refreshes should retain the last successful feed. This conversion is not implemented yet.

Automatic event-content updates will use the scheduled workflow. Automatic code deployment will publish changes pushed to `main`. These are separate triggers; neither is connected yet. The existing Actions workflow only runs tests.

Local development continues to use `npm start` or `npm run dev`. For optional Node.js hosting, use `npm start`, `HOST=0.0.0.0`, and the host-provided `PORT`; `/health` is available for health checks.

Do not commit `data/`, credentials or `.env` files. The included `.gitignore` excludes these.

## Meeting-point limitations

Meeting suggestions use approximate MRT area centres and minimise the longest straight-line distance. They are **not** actual MRT travel-time calculations. Each person gets a Google Maps transit link to check their journey. Group choices stay in page memory and are not saved to the server.

Photograph: Nana on Unsplash, linked in the page footer. Google Fonts and the photo require internet access.
