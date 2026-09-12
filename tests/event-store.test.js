import test from 'node:test';
import assert from 'node:assert/strict';
import { createEventStore } from '../server/event-store.js';
import { REFRESH_MS } from '../server/events.js';

const start = Date.parse('2026-09-12T00:00:00Z');
const snapshot = (time) => ({
  updatedAt: new Date(time).toISOString(),
  events: [{ id: 'event', end: '2026-09-30' }],
});

test('refreshes after six hours and persists only successful updates', async () => {
  let time = start,
    calls = 0;
  const saved = [];
  const store = createEventStore({
    now: () => time,
    load: async () => {
      calls++;
      return snapshot(time);
    },
    persist: async (data) => saved.push(data),
  });
  await store.refresh();
  assert.equal(calls, 1);
  time += REFRESH_MS - 1;
  await store.refresh();
  assert.equal(calls, 1);
  time += 1;
  await store.refresh();
  assert.equal(calls, 2);
  assert.equal(saved.length, 2);
  assert.equal((await store.get()).stale, false);
});

test('retains previous data on failure and retries after five minutes', async () => {
  let time = start + REFRESH_MS,
    calls = 0,
    fail = true;
  const store = createEventStore({
    initial: snapshot(start),
    now: () => time,
    onError: () => {},
    load: async () => {
      calls++;
      if (fail) throw new Error('offline');
      return snapshot(time);
    },
  });
  await store.refresh();
  const stale = await store.get();
  assert.equal(stale.stale, true);
  assert.equal(stale.events.length, 1);
  await store.refresh();
  assert.equal(calls, 1);
  time += 5 * 60 * 1000;
  fail = false;
  await store.refresh();
  assert.equal(calls, 2);
  assert.equal((await store.get()).stale, false);
});

test('deduplicates simultaneous refreshes and reports an unavailable first feed', async () => {
  let calls = 0;
  const store = createEventStore({
    now: () => start,
    onError: () => {},
    load: async () => {
      calls++;
      throw new Error('offline');
    },
  });
  await Promise.all([store.refresh(), store.refresh(), store.get()]);
  assert.equal(calls, 1);
  assert.equal(await store.get(), null);
});

test('hides expired events even when a saved cache is used', async () => {
  const store = createEventStore({
    now: () => start,
    initial: {
      ...snapshot(start),
      events: [
        { id: 'expired', end: '2026-09-11' },
        { id: 'today', end: '2026-09-12' },
      ],
    },
  });
  assert.deepEqual(
    (await store.get()).events.map((event) => event.id),
    ['today'],
  );
});
