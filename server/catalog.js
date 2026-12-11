import { fetchFeed, sgDate, REFRESH_MS } from './events.js';
import { discoverEvents } from './discovery.js';
import { fetchEsplanade } from './esplanade.js';
import { eventSources } from '../public/event-sources.js';
import { safeLiveEvents } from '../public/planner.js';

export async function fetchCatalog(
  previous = null,
  { fetcher = fetch, now = Date.now(), webKey = process.env.BRAVE_SEARCH_API_KEY, fetchPage } = {},
) {
  const ids = ['suntec', 'esplanade'];
  const tasks = [fetchFeed(fetcher, now), fetchEsplanade(fetcher, now)];
  if (webKey) {
    ids.push('web');
    const cached = previous?.sources?.web;
    tasks.push(
      cached?.updatedAt && now - Date.parse(cached.updatedAt) < REFRESH_MS
        ? Promise.resolve({
            updatedAt: cached.updatedAt,
            events: previous.events.filter((event) => event.sourceId === 'web'),
            stale: cached.stale,
          })
        : discoverEvents({ apiKey: webKey, fetcher, fetchPage, now }),
    );
  }
  const results = await Promise.allSettled(tasks);
  if (results.every((result) => result.status === 'rejected'))
    throw new Error('Event sources unavailable');
  const sources = {};
  const events = [];
  for (const [index, id] of ids.entries()) {
    const result = results[index];
    const oldSource = previous?.sources?.[id];
    if (result.status === 'fulfilled') {
      sources[id] = {
        name: id === 'web' ? 'Automatic web discovery' : eventSources[id].name,
        updatedAt: result.value.updatedAt,
        stale: Boolean(result.value.stale),
        ...(id === 'web' ? { configured: true } : {}),
      };
      events.push(...result.value.events);
      if (id === 'web' && result.value.stale) {
        const known = new Set(result.value.events.map((event) => event.id));
        events.push(
          ...(previous?.events ?? [])
            .filter((event) => event.sourceId === 'web' && !known.has(event.id))
            .slice(0, 120 - result.value.events.length),
        );
      }
    } else {
      sources[id] = {
        name: id === 'web' ? 'Automatic web discovery' : eventSources[id].name,
        updatedAt:
          oldSource?.updatedAt ??
          (id === 'suntec' && !previous?.sources ? previous?.updatedAt : null) ??
          null,
        stale: true,
      };
      events.push(
        ...(previous?.events ?? []).filter((event) => (event.sourceId ?? 'suntec') === id),
      );
    }
  }
  const unique = new Map();
  if (!webKey) {
    sources.web = {
      name: 'Automatic web discovery',
      configured: false,
      updatedAt: previous?.sources?.web?.updatedAt ?? null,
      stale: true,
    };
    events.push(...(previous?.events ?? []).filter((event) => event.sourceId === 'web'));
  }
  for (const event of safeLiveEvents(events)) {
    const key = `${event.url}|${event.date}|${event.end}`;
    if (event.end >= sgDate(now) && !unique.has(key)) unique.set(key, event);
  }
  return {
    updatedAt: new Date(now).toISOString(),
    stale: Object.values(sources).some((source) => source.configured !== false && source.stale),
    sources,
    events: [...unique.values()],
  };
}
