import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeEsplanade } from '../server/esplanade.js';
import { fetchCatalog } from '../server/catalog.js';
import { filterActivities, safeLiveEvents } from '../public/planner.js';

const now = Date.parse('2026-09-13T00:00:00Z');
const record = {
  id: 'music',
  url: '/whats-on/2026/weekend-music',
  displayName: 'Weekend Music',
  fields: {
    'Page Title': { value: 'Weekend Music' },
    'Production Start Date': { value: '2026-09-12T16:00:00Z' },
    'Production End Date': { value: '2026-09-13T16:00:00Z' },
    'Default Venue Name Display Tag': [
      { fields: { 'Default Venue Name Title': { value: 'Esplanade Theatre' } } },
    ],
    Ticketed: { fields: { 'Ticketed Status': { value: 'Free' } } },
  },
};
const html = (records) =>
  `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { page: { records } } } })}</script>`;
const suntec = {
  id: 'market',
  title: 'Weekend market',
  body: 'Free admission',
  startDate: now,
  endDate: now + 86400000,
  fullUrl: '/visit-events/weekend-market',
};
const fetcher = async (url) =>
  url.includes('suntec') ? Response.json({ upcoming: [suntec] }) : new Response(html([record]));

test('Esplanade dates use Singapore time and deduplicate public listings', () => {
  const events = normalizeEsplanade(html([record, record]), now);
  assert.equal(events.length, 1);
  assert.equal(events[0].date, '2026-09-13');
  assert.equal(events[0].end, '2026-09-14');
  assert.equal(events[0].price, 0);
  assert.equal(events[0].indoor, true);
  assert.equal(safeLiveEvents(events).length, 1);
});

test('Esplanade rejects expired, invalid and external records and does not infer free entry', () => {
  const expired = {
    ...record,
    fields: { ...record.fields, 'Production End Date': { value: '2026-09-12T00:00:00Z' } },
  };
  assert.equal(
    normalizeEsplanade(html([expired, { ...record, url: '//evil.example/event' }]), now).length,
    0,
  );
  const unknown = {
    ...record,
    fields: {
      ...record.fields,
      Ticketed: {},
      'Default Venue Name Display Tag': [
        { fields: { 'Default Venue Name Title': { value: 'Esplanade Outdoor Theatre' } } },
      ],
    },
  };
  const [event] = normalizeEsplanade(html([unknown]), now);
  assert.equal(event.price, null);
  assert.equal(event.indoor, null);
  assert.throws(() => normalizeEsplanade('<html>No data</html>', now), /format changed/);
});

test('catalog combines sources and retains only the failed source with its original timestamp', async () => {
  const first = await fetchCatalog(null, { fetcher, now });
  assert.equal(first.events.length, 2);
  assert.equal(first.stale, false);
  const next = await fetchCatalog(first, {
    now: now + 6 * 3600000,
    fetcher: async (url) => {
      if (url.includes('esplanade')) throw new Error('offline');
      return Response.json({ upcoming: [] });
    },
  });
  assert.equal(next.events.length, 1);
  assert.equal(next.events[0].sourceId, 'esplanade');
  assert.equal(next.sources.esplanade.updatedAt, first.sources.esplanade.updatedAt);
  assert.equal(next.sources.esplanade.stale, true);
  assert.equal(next.stale, true);
  await assert.rejects(
    fetchCatalog(first, {
      now,
      fetcher: async () => {
        throw new Error('offline');
      },
    }),
    /unavailable/,
  );
});

test('keyword search filters combined cards while preserving admission and date filters', async () => {
  const { events } = await fetchCatalog(null, { fetcher, now });
  const options = {
    date: '2026-09-13',
    vibe: 'all',
    indoor: false,
    budget: 100,
    meetingArea: null,
    keywords: ' MUSIC ',
  };
  assert.deepEqual(
    filterActivities(events, options).map((event) => event.title),
    ['Weekend Music'],
  );
  assert.equal(filterActivities(events, { ...options, keywords: '<script>' }).length, 0);
  assert.equal(filterActivities(events, { ...options, date: '2026-09-20' }).length, 0);
  assert.equal(
    safeLiveEvents([{ ...events[1], url: 'https://www.esplanade.com.evil.example/whats-on/test' }])
      .length,
    0,
  );
});
