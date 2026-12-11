export const FEED_URL = 'https://www.suntecsingapore.com/visit-events?format=json';
export const REFRESH_MS = 6 * 60 * 60 * 1000;
export const sgDate = (value) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Singapore',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(value));
export function plain(value) {
  return String(value ?? '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}
export function normalizeFeed(feed, now = Date.now()) {
  if (!feed || !Array.isArray(feed.upcoming)) throw new Error('Event feed format changed');
  const seen = new Set();
  return feed.upcoming
    .filter((item) => {
      if (
        !item ||
        !Number.isFinite(item.startDate) ||
        !Number.isFinite(item.endDate) ||
        item.endDate < item.startDate ||
        item.endDate < now ||
        item.startDate > now + 180 * 86400000
      )
        return false;
      if (
        typeof item.id !== 'string' ||
        seen.has(item.id) ||
        typeof item.fullUrl !== 'string' ||
        !/^\/visit-events\/[a-z0-9-]+\/?$/i.test(item.fullUrl)
      )
        return false;
      seen.add(item.id);
      return true;
    })
    .map((item) => {
      const title = plain(item.title).slice(0, 160);
      const description = plain(item.body);
      const market = /market|flea|public garden|bazaar|food|feast|fair/i.test(title);
      const art = /art\b|concert|music|orchestra|dance|theatre|theater|comi[cx]|anime/i.test(title);
      // Only mark entry free when the source explicitly says so; never infer a ticket price.
      const free = /(?:admission\s*:?\s*free\b|free\s+(?:admission|entry)\b)/i.test(description);
      const date = sgDate(item.startDate),
        end = sgDate(item.endDate);
      return {
        id: 'suntec-' + item.id,
        sourceId: 'suntec',
        title,
        area: 'Promenade',
        kind: market ? 'market' : art ? 'art' : 'other',
        indoor: true,
        price: free ? 0 : null,
        cost: free ? 'Free entry' : 'Check admission',
        date,
        end,
        detail: `${date === end ? date : date + ' to ' + end} · Suntec Singapore. Check the organiser’s page for times, tickets and entry requirements.`,
        url: new URL(item.fullUrl, 'https://www.suntecsingapore.com').href,
        tile: 'SG',
        subtitle: 'WHAT’S ON',
        tag: 'SUNTEC EVENT',
      };
    })
    .filter((item) => item.title)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 120);
}
export async function fetchFeed(fetcher = fetch, now = Date.now()) {
  const response = await fetcher(FEED_URL, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });
  return {
    source: FEED_URL,
    updatedAt: new Date(now).toISOString(),
    stale: false,
    events: normalizeFeed(JSON.parse(await readResponse(response)), now),
  };
}

export async function readResponse(response) {
  if (!response.ok) throw new Error('Event source returned ' + response.status);
  const limit = 5 * 1024 * 1024;
  if (Number(response.headers.get('content-length')) > limit)
    throw new Error('Event feed too large');
  const reader = response.body.getReader();
  let size = 0;
  const chunks = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new Error('Event feed too large');
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel();
    throw error;
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(bytes);
}
