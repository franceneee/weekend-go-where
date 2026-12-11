import test from 'node:test';
import assert from 'node:assert/strict';
import { extractEvents, discoverEvents } from '../server/discovery.js';
import { isPublicAddress } from '../server/public-page.js';
import { safeLiveEvents, filterActivities } from '../public/planner.js';
import { fetchCatalog } from '../server/catalog.js';

const now = Date.parse('2026-09-13T00:00:00Z');
const url = 'https://events.example.org/weekend';
const event = {
  '@type': 'MusicEvent',
  name: 'Weekend Jazz',
  startDate: '2026-09-12',
  endDate: '2026-09-15',
  location: { '@type': 'Place', name: 'Music Room', address: { addressCountry: 'SG' } },
  offers: { price: '15', priceCurrency: 'SGD' },
};
const html = (values) => `<script type="application/ld+json">${JSON.stringify(values)}</script>`;

test('web discovery requires published dates and a Singapore physical venue', () => {
  const results = extractEvents(
    html([
      event,
      { ...event, name: 'Expired', endDate: '2026-09-10' },
      { ...event, endDate: undefined },
      { ...event, location: { ...event.location, address: { addressCountry: 'US' } } },
      { ...event, eventStatus: 'https://schema.org/EventCancelled' },
    ]),
    url,
    now,
  );
  assert.equal(results.length, 1);
  assert.equal(results[0].title, 'Weekend Jazz');
  assert.equal(results[0].price, 15);
  assert.equal(results[0].area, null);
  assert.equal(results[0].indoor, null);
  assert.equal(safeLiveEvents(results).length, 1);
  const filters = {
    date: '2026-09-13',
    vibe: 'all',
    budget: 20,
    indoor: false,
    meetingArea: 'City Hall',
  };
  assert.equal(filterActivities(results, filters).length, 1);
  assert.equal(filterActivities(results, { ...filters, budget: 0 }).length, 0);
  assert.equal(filterActivities(results, { ...filters, indoor: true }).length, 0);
  assert.equal(extractEvents('<p>Ongoing free jazz today!</p>', url, now).length, 0);
});

test('web extraction keeps separate performances and validates dates, links and admission', () => {
  const results = extractEvents(
    html([event, event, { ...event, startDate: '2026-09-19', endDate: '2026-09-19' }]),
    url,
    now,
  );
  assert.equal(results.length, 2);
  assert.equal(extractEvents(html({ ...event, startDate: '2026-02-30' }), url, now).length, 0);
  assert.equal(extractEvents(html({ ...event, url: 'javascript:alert(1)' }), url, now).length, 0);
  assert.equal(
    extractEvents(html({ ...event, offers: { price: '0', priceCurrency: 'USD' } }), url, now)[0]
      .price,
    null,
  );
});

test('automatic search issues dated queries and deduplicates pages without leaking API key', async () => {
  const requests = [],
    pages = [];
  const result = await discoverEvents({
    apiKey: 'test-key',
    now,
    fetcher: async (endpoint, options) => {
      requests.push({ endpoint, options });
      return Response.json({ web: { results: [{ url }, { url }] } });
    },
    fetchPage: async (page) => {
      pages.push(page);
      return { url: page, html: html(event) };
    },
  });
  assert.equal(requests.length, 2);
  assert.match(new URL(requests[1].endpoint).searchParams.get('q'), /2026-09-13/);
  assert.equal(pages.length, 1);
  assert.equal(result.events.length, 1);
  assert.equal(JSON.stringify(result).includes('test-key'), false);
  await assert.rejects(discoverEvents({}), /not configured/);
});

test('private and reserved addresses are rejected for search-result fetching', () => {
  for (const address of [
    '127.0.0.1',
    '10.0.0.1',
    '169.254.169.254',
    '192.168.1.1',
    '172.16.0.1',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    'fc00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '2001:db8::1',
  ])
    assert.equal(isPublicAddress(address), false, address);
  assert.equal(isPublicAddress('8.8.8.8'), true);
  assert.equal(isPublicAddress('2606:4700:4700::1111'), true);
});

test('catalog caches web discovery for six hours even if venue refreshes fail', async () => {
  let calls = 0;
  const fetcher = async (endpoint) => {
    if (!endpoint.includes('api.search.brave.com')) throw new Error('venue unavailable');
    calls++;
    return Response.json({ web: { results: [{ url }] } });
  };
  const options = {
    fetcher,
    webKey: 'test-key',
    now,
    fetchPage: async () => ({ url, html: html(event) }),
  };
  const first = await fetchCatalog(null, options);
  const second = await fetchCatalog(first, { ...options, now: now + 300000 });
  assert.equal(calls, 2);
  assert.equal(second.events.length, 1);
  assert.equal(second.sources.web.updatedAt, first.sources.web.updatedAt);
});
