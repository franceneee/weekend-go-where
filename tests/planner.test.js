import test from 'node:test';
import assert from 'node:assert/strict';
import { evergreen } from '../public/data.js';
import {
  rankMeetingAreas,
  filterActivities,
  isDate,
  safeLiveEvents,
  escapeHTML,
} from '../public/planner.js';

test('meeting point changes with origins and uses zero distance for a shared origin', () => {
  assert.notEqual(
    rankMeetingAreas(['Jurong East', 'Tampines'])[0].name,
    rankMeetingAreas(['Woodlands', 'Punggol'])[0].name,
  );
  const same = rankMeetingAreas(['City Hall', 'City Hall'])[0];
  assert.equal(same.name, 'City Hall');
  assert.equal(same.max, 0);
  assert.throws(() => rankMeetingAreas(['Unknown']));
});

test('date, indoor and free-entry filters reject nonmatching events', () => {
  const options = {
    date: '2026-09-12',
    vibe: 'all',
    budget: 100,
    indoor: true,
    meetingArea: 'City Hall',
  };
  assert.equal(filterActivities(evergreen, options).length, 1);
  assert.equal(filterActivities(evergreen, { ...options, budget: 0 }).length, 0);
  assert.equal(
    filterActivities([{ ...evergreen[0], date: '2026-09-19', end: '2026-09-20' }], {
      ...options,
      indoor: false,
    }).length,
    0,
  );
  assert.equal(isDate('2026-02-30'), false);
  assert.equal(isDate('2026-09-12'), true);
});

test('ignoring the meeting area preserves listing order and still applies filters', () => {
  const options = {
    date: '2026-09-12',
    vibe: 'all',
    budget: 100,
    indoor: false,
    meetingArea: null,
  };
  assert.deepEqual(filterActivities(evergreen, options), evergreen);
  assert.equal(
    filterActivities(evergreen, { ...options, meetingArea: 'City Hall' })[0].id,
    'gallery',
  );
  assert.deepEqual(
    filterActivities(evergreen, { ...options, budget: 0 }).map((item) => item.id),
    ['gardens'],
  );
  assert.deepEqual(
    filterActivities(evergreen, { ...options, indoor: true }).map((item) => item.id),
    ['gallery'],
  );
  assert.equal(filterActivities(evergreen, { ...options, vibe: 'market' }).length, 0);
  assert.equal(
    filterActivities([{ ...evergreen[0], date: '2026-09-19', end: '2026-09-20' }], options).length,
    0,
  );
});

test('external event links are restricted and text is escaped for display', () => {
  const valid = {
    id: '1',
    title: '<img src=x>',
    detail: 'Details',
    area: 'Promenade',
    kind: 'market',
    indoor: true,
    price: 0,
    date: '2026-09-12',
    end: '2026-09-13',
    url: 'https://www.suntecsingapore.com/visit-events/market',
  };
  assert.equal(
    safeLiveEvents([
      valid,
      { ...valid, url: 'javascript:alert(1)' },
      { ...valid, date: '2026-02-30' },
    ]).length,
    1,
  );
  assert.equal(escapeHTML(valid.title), '&lt;img src=x&gt;');
});
