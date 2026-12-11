import http from 'node:http';
import { readFile, mkdir, writeFile, rename } from 'node:fs/promises';
import { createEventStore } from './server/event-store.js';

const root = new URL('./', import.meta.url);
const cacheDirectory = new URL('./data/', root);
const cacheFile = new URL('events.json', cacheDirectory);
const temporaryCache = new URL('events.tmp', cacheDirectory);
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '127.0.0.1';

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a number between 1 and 65535.');
}

let initial = null;
try {
  const saved = JSON.parse(await readFile(cacheFile, 'utf8'));
  if (Array.isArray(saved.events) && Number.isFinite(Date.parse(saved.updatedAt))) initial = saved;
} catch {
  // The public export also seeds local development when no private cache exists.
  try {
    const saved = JSON.parse(await readFile(new URL('./public/events.json', root), 'utf8'));
    if (Array.isArray(saved.events) && Number.isFinite(Date.parse(saved.updatedAt)))
      initial = saved;
  } catch {
    /* The first run has no saved feed yet. */
  }
}

const events = createEventStore({
  initial,
  async persist(snapshot) {
    await mkdir(cacheDirectory, { recursive: true });
    await writeFile(temporaryCache, JSON.stringify(snapshot), 'utf8');
    await rename(temporaryCache, cacheFile);
  },
});

const assets = new Map([
  ['/', ['public/index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['public/index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['public/style.css', 'text/css; charset=utf-8']],
  ['/app.js', ['public/app.js', 'text/javascript; charset=utf-8']],
  ['/data.js', ['public/data.js', 'text/javascript; charset=utf-8']],
  ['/planner.js', ['public/planner.js', 'text/javascript; charset=utf-8']],
  ['/event-sources.js', ['public/event-sources.js', 'text/javascript; charset=utf-8']],
]);

function send(request, response, status, body, type = 'application/json; charset=utf-8') {
  response.writeHead(status, {
    'Content-Type': type,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cache-Control': 'no-cache',
  });
  response.end(request.method === 'HEAD' ? undefined : body);
}

const server = http.createServer(async (request, response) => {
  try {
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.setHeader('Allow', 'GET, HEAD');
      return send(request, response, 405, JSON.stringify({ error: 'Method not allowed' }));
    }
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (pathname === '/health') return send(request, response, 200, '{"ok":true}');
    if (pathname === '/api/events' || pathname === '/events.json') {
      const data = await events.get();
      return send(
        request,
        response,
        data ? 200 : 503,
        JSON.stringify(
          data || {
            error: 'Live events are temporarily unavailable. Everyday outing ideas still work.',
          },
        ),
      );
    }
    const asset = assets.get(pathname);
    if (!asset) return send(request, response, 404, 'Not found', 'text/plain; charset=utf-8');
    return send(request, response, 200, await readFile(new URL(asset[0], root)), asset[1]);
  } catch (error) {
    console.error('Request failed:', error.message);
    if (!response.headersSent) send(request, response, 500, '{"error":"Something went wrong"}');
    else response.end();
  }
});

server.listen(port, host, () => {
  console.log(`Weekend Go Where: http://${host}:${port}`);
  console.log('Automatic event updates are enabled. Keep this server running.');
  void events.refresh();
});

// Fresh data is fetched every six hours. A failed request is retried after five minutes.
// A short heartbeat also refreshes an expired cache while nobody is viewing the page.
const timer = setInterval(
  () => {
    void events.refresh();
  },
  5 * 60 * 1000,
);
timer.unref();
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    clearInterval(timer);
    server.close(() => process.exit(0));
  });
}
