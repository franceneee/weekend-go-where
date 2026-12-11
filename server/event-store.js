import { REFRESH_MS } from './events.js';
import { fetchCatalog } from './catalog.js';

export function createEventStore({
  load = fetchCatalog,
  now = Date.now,
  initial = null,
  persist = async () => {},
  onError = console.error,
} = {}) {
  let snapshot = initial;
  let pending = null;
  let lastAttempt = -Infinity;
  let failed = Boolean(initial?.stale);
  const retryDelay = 5 * 60 * 1000;

  async function refresh() {
    if (pending) return pending;
    const time = now();
    const fresh = snapshot && time - Date.parse(snapshot.updatedAt) < REFRESH_MS;
    if ((!failed && fresh) || time - lastAttempt < retryDelay) return snapshot;

    lastAttempt = time;
    pending = (async () => {
      try {
        const next = await load(snapshot);
        if (!next || !Array.isArray(next.events) || !Number.isFinite(Date.parse(next.updatedAt))) {
          throw new Error('The event source returned invalid data.');
        }
        snapshot = next;
        failed = Boolean(next.stale);
        try {
          await persist(next);
        } catch {
          onError('Could not save the event cache; in-memory updates still work.');
        }
      } catch {
        failed = true;
        onError('Event refresh failed. Retaining the last successful listings.');
      }
      return snapshot;
    })().finally(() => {
      pending = null;
    });
    return pending;
  }

  async function get() {
    // Return a saved copy quickly while refreshing it in the background.
    if (snapshot) void refresh();
    else await refresh();
    if (!snapshot) return null;
    return {
      ...snapshot,
      stale:
        failed || Boolean(snapshot.stale) || now() - Date.parse(snapshot.updatedAt) >= REFRESH_MS,
      events: snapshot.events.filter((event) => event.end >= singaporeDate(now())),
    };
  }

  return { get, refresh };
}

function singaporeDate(time) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Singapore',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(time));
}
