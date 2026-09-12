import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeFeed, fetchFeed } from '../server/events.js';
const now = Date.parse('2026-09-12T00:00:00Z');
const event = {
  id: 'one',
  title: 'Weekend Market',
  body: '<p>Admission: Free</p>',
  startDate: now,
  endDate: now + 86400000,
  fullUrl: '/visit-events/weekend-market',
};
test('normalises dates in Singapore and extracts only explicit free admission', () => {
  const [actual] = normalizeFeed({ upcoming: [{ ...event, startDate: now - 8 * 3600000 }] }, now);
  assert.equal(actual.date, '2026-09-12');
  assert.equal(actual.price, 0);
  assert.equal(actual.kind, 'market');
  assert.equal(actual.url, 'https://www.suntecsingapore.com/visit-events/weekend-market');
  assert.equal(
    normalizeFeed({ upcoming: [{ ...event, body: 'Tickets available' }] }, now)[0].price,
    null,
  );
});
test('removes duplicates, past events, invalid dates and untrusted destinations', () => {
  const source = {
    upcoming: [
      event,
      event,
      { ...event, id: 'old', endDate: now - 1, startDate: now - 86400000 },
      { ...event, id: 'bad', startDate: NaN },
      { ...event, id: 'link', fullUrl: 'https://example.org/' },
      { ...event, id: 'reversed', startDate: now + 86400000, endDate: now },
    ],
  };
  assert.equal(normalizeFeed(source, now).length, 1);
});
test('fails visibly on changed feed schema or upstream failure', async () => {
  assert.throws(() => normalizeFeed({ items: [] }, now), /format changed/);
  await assert.rejects(
    fetchFeed(async () => new Response('', { status: 503 }), now),
    /503/,
  );
});
test('fetches valid feed and returns a verifiable refresh timestamp', async () => {
  const result = await fetchFeed(async () => Response.json({ upcoming: [event] }), now);
  assert.equal(result.events.length, 1);
  assert.equal(result.updatedAt, '2026-09-12T00:00:00.000Z');
  assert.equal(result.stale, false);
});
