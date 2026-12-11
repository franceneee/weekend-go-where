import { plain, readResponse, sgDate } from './events.js';
import { isDate } from '../public/planner.js';
import { fetchPublicPage } from './public-page.js';
import { setTimeout as pause } from 'node:timers/promises';

function eventDate(value) {
  if (typeof value !== 'string' || !isDate(value.slice(0, 10))) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?$/.test(value))
    return null;
  // Singapore local time when a Singapore event omits its offset.
  const time = Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : value + '+08:00');
  return Number.isFinite(time) ? sgDate(time) : null;
}

export function extractEvents(html, pageURL, now = Date.now()) {
  const candidates = [];
  function visit(value, depth = 0) {
    if (!value || typeof value !== 'object' || depth > 30) return;
    const types = [].concat(value['@type'] ?? []);
    if (types.some((type) => typeof type === 'string' && /(?:^|\/)\w*Event$/.test(type)))
      candidates.push(value);
    for (const child of Object.values(value)) visit(child, depth + 1);
  }
  for (const match of html.matchAll(
    /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      visit(JSON.parse(match[1]));
    } catch {
      /* Ignore malformed metadata; never infer from snippets. */
    }
  }
  const today = sgDate(now),
    horizon = sgDate(now + 30 * 86400000);
  const found = new Map();
  for (const event of candidates) {
    const date = eventDate(event.startDate),
      end = eventDate(event.endDate);
    if (!date || !end || end < date || end < today || date > horizon) continue;
    if (
      /EventCancelled|EventPostponed|OnlineEventAttendanceMode/.test(
        `${event.eventStatus} ${event.eventAttendanceMode}`,
      )
    )
      continue;
    const location = event.location;
    if (!location || Array.isArray(location) || location['@type'] === 'VirtualLocation') continue;
    const country =
      typeof location.address?.addressCountry === 'object'
        ? location.address.addressCountry.name
        : location.address?.addressCountry;
    if (!/^(?:SG|Singapore)$/i.test(country ?? '')) continue;
    const title = plain(event.name).slice(0, 160),
      venue = plain(location.name).slice(0, 120);
    if (!title || !venue) continue;
    let url;
    try {
      url = new URL(event.url || pageURL, pageURL);
    } catch {
      continue;
    }
    // A result may describe other sites; link only to its own verified public page.
    if (
      url.origin !== new URL(pageURL).origin ||
      url.protocol !== 'https:' ||
      url.username ||
      url.password
    )
      continue;
    url.hash = '';
    const offers = [].concat(event.offers ?? []);
    const prices = offers.map((offer) =>
      offer.priceCurrency === 'SGD' && /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(String(offer.price))
        ? Number(offer.price)
        : null,
    );
    const price =
      prices.length && prices.every((value) => value !== null && value === prices[0])
        ? prices[0]
        : null;
    const kind = /Music|Theater|Dance|VisualArts|Exhibition|Comedy|Literary/.test(
      [].concat(event['@type']).join(' '),
    )
      ? 'art'
      : /market|bazaar|flea/i.test(title)
        ? 'market'
        : 'other';
    const key = `${url.href}|${date}|${end}`;
    found.set(key, {
      id: 'web-' + key,
      sourceId: 'web',
      title,
      venue,
      area: null,
      kind,
      indoor: null,
      price,
      cost: price === null ? 'Check admission' : price === 0 ? 'Free entry' : `S$${price}`,
      date,
      end,
      url: url.href,
      tile: 'SG',
      subtitle: 'DISCOVERED ONLINE',
      tag: 'WEB EVENT',
      detail: `${date === end ? date : date + ' to ' + end} · ${venue}. Source: ${url.hostname}. Confirm sessions, tickets and availability with the organiser.`,
    });
  }
  return [...found.values()];
}

export async function discoverEvents({
  apiKey,
  fetcher = fetch,
  fetchPage = fetchPublicPage,
  now = Date.now(),
} = {}) {
  if (!apiKey) throw new Error('Web search is not configured');
  const month = new Intl.DateTimeFormat('en-SG', {
    timeZone: 'Asia/Singapore',
    month: 'long',
    year: 'numeric',
  }).format(now);
  const queries = [
    `Singapore ongoing events exhibitions ${month}`,
    `Singapore concerts festivals markets this weekend ${sgDate(now)}`,
  ];
  const links = new Set();
  for (const q of queries) {
    if (q !== queries[0]) await pause(1100);
    const endpoint = new URL('https://api.search.brave.com/res/v1/web/search');
    endpoint.search = new URLSearchParams({
      q,
      country: 'SG',
      search_lang: 'en',
      count: '10',
      result_filter: 'web',
      text_decorations: 'false',
    });
    const response = await fetcher(endpoint.href, {
      headers: { Accept: 'application/json', 'X-Subscription-Token': apiKey },
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
    const data = JSON.parse(await readResponse(response));
    if (!Array.isArray(data.web?.results)) throw new Error('Web search response changed');
    for (const result of data.web.results) {
      try {
        const url = new URL(result.url);
        if (url.protocol === 'https:' && !url.username && !url.password) {
          url.hash = '';
          links.add(url.href);
        }
      } catch {
        /* Invalid result URL. */
      }
    }
  }
  const urls = [...links].slice(0, 12),
    events = [];
  let pagesRead = 0,
    pagesFailed = 0;
  for (let offset = 0; offset < urls.length; offset += 3) {
    const results = await Promise.allSettled(
      urls.slice(offset, offset + 3).map(async (url) => {
        const page = await fetchPage(url);
        return extractEvents(page.html, page.url, now);
      }),
    );
    for (const result of results) {
      if (result.status === 'fulfilled') {
        pagesRead++;
        events.push(...result.value);
      } else pagesFailed++;
    }
  }
  if (urls.length && !pagesRead) throw new Error('Search result pages unavailable');
  if (pagesFailed && !events.length) throw new Error('Event discovery incomplete');
  return {
    updatedAt: new Date(now).toISOString(),
    events: events.slice(0, 120),
    stale: pagesFailed > 0,
    pagesRead,
    pagesFailed,
  };
}
