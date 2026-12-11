import { eventSources } from '../public/event-sources.js';
import { isDate } from '../public/planner.js';
import { plain, sgDate, readResponse } from './events.js';

// Read only public, server-rendered listings. No private search service or credentials.
export function normalizeEsplanade(html, now = Date.now()) {
  const script = html.match(/<script\b[^>]*\bid=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!script) throw new Error('Esplanade listing format changed');
  const data = JSON.parse(script[1]);
  const records = [];
  function visit(value, depth = 0) {
    if (!value || typeof value !== 'object' || depth > 60) return;
    if (value.fields?.['Production Start Date']) records.push(value);
    else for (const child of Object.values(value)) visit(child, depth + 1);
  }
  visit(data.props?.pageProps?.page);
  if (!records.length) throw new Error('No structured Esplanade listings found');
  const seen = new Set();
  const today = sgDate(now);
  return records
    .flatMap((record) => {
      const fields = record.fields;
      const field = (name) => fields[name]?.value;
      const startTime = Date.parse(field('Production Start Date'));
      const endTime = Date.parse(field('Production End Date'));
      if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime < startTime)
        return [];
      const date = sgDate(startTime),
        end = sgDate(endTime);
      if (!isDate(date) || !isDate(end) || end < today || startTime > now + 180 * 86400000)
        return [];
      const path = record.url;
      if (typeof path !== 'string' || !/^\/whats-on\/[a-z0-9/-]+$/i.test(path)) return [];
      const url = new URL(path, eventSources.esplanade.origin).href;
      if (seen.has(url)) return [];
      const title = plain(field('Page Title') || record.displayName).slice(0, 160);
      if (!title) return [];
      const status = plain(fields['Production Status']?.fields?.['Production Status Title']?.value);
      if (/cancelled|canceled|postponed/i.test(status)) return [];
      const venues = fields['Default Venue Name Display Tag'] ?? [];
      const venue = venues
        .map((item) => plain(item.fields?.['Default Venue Name Title']?.value))
        .filter(Boolean)
        .join(', ');
      if (!venue || !venue.includes('Esplanade') || /online/i.test(venue)) return [];
      const indoorVenues = new Set([
        'Esplanade Theatre',
        'Esplanade Concert Hall',
        'Esplanade Recital Studio',
        'Esplanade Theatre Studio',
        'Esplanade Annexe Studio',
      ]);
      const indoor = venues.every((item) =>
        indoorVenues.has(item.fields?.['Default Venue Name Title']?.value),
      )
        ? true
        : null;
      const free = fields.Ticketed?.fields?.['Ticketed Status']?.value === 'Free';
      seen.add(url);
      return [
        {
          id: 'esplanade-' + record.id,
          sourceId: 'esplanade',
          title,
          area: 'City Hall',
          kind: 'art',
          indoor,
          price: free ? 0 : null,
          cost: free ? 'Free entry' : 'Check admission',
          date,
          end,
          url,
          tile: 'ART',
          subtitle: 'WHAT’S ON',
          tag: 'ESPLANADE EVENT',
          detail: `${date === end ? date : date + ' to ' + end} · ${venue}. Check performance dates, times and tickets with Esplanade; a run may not have a show every day.`,
        },
      ];
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 120);
}

export async function fetchEsplanade(fetcher = fetch, now = Date.now()) {
  const response = await fetcher(eventSources.esplanade.url, {
    headers: { Accept: 'text/html' },
    signal: AbortSignal.timeout(12000),
    redirect: 'error',
  });
  const html = await readResponse(response);
  return {
    source: eventSources.esplanade.url,
    updatedAt: new Date(now).toISOString(),
    events: normalizeEsplanade(html, now),
  };
}
