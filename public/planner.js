import { areas } from './data.js';
import { eventSource } from './event-sources.js';

export function distance(a, b) {
  const radians = Math.PI / 180;
  const latitude = (b[0] - a[0]) * radians;
  const longitude = (b[1] - a[1]) * radians;
  const h =
    Math.sin(latitude / 2) ** 2 +
    Math.cos(a[0] * radians) * Math.cos(b[0] * radians) * Math.sin(longitude / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function rankMeetingAreas(origins) {
  if (
    !Array.isArray(origins) ||
    origins.length < 1 ||
    origins.length > 6 ||
    !origins.every((origin) => Object.hasOwn(areas, origin))
  ) {
    throw new Error('Choose between one and six valid MRT areas.');
  }
  return Object.entries(areas)
    .map(([name, coordinates]) => {
      const distances = origins.map((origin) => distance(areas[origin], coordinates));
      return {
        name,
        distances,
        max: Math.max(...distances),
        sum: distances.reduce((a, b) => a + b, 0),
      };
    })
    .sort((a, b) => a.max - b.max || a.sum - b.sum);
}

export function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T12:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function filterActivities(
  activities,
  { date, vibe, budget, indoor, meetingArea, keywords = '' },
) {
  if (!isDate(date) || (meetingArea !== null && !Object.hasOwn(areas, meetingArea))) return [];
  const words = keywords.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return activities
    .filter(
      (activity) =>
        words.every((word) =>
          `${activity.title} ${activity.detail} ${activity.area}`
            .toLocaleLowerCase()
            .includes(word),
        ) &&
        (!activity.date || (date >= activity.date && date <= activity.end)) &&
        (vibe === 'all' || activity.kind === vibe) &&
        (!indoor || activity.indoor) &&
        (budget === 100 || (activity.price !== null && activity.price <= budget)),
    )
    .sort((a, b) =>
      meetingArea === null
        ? 0
        : (a.area === null ? Number.MAX_VALUE : distance(areas[a.area], areas[meetingArea])) -
          (b.area === null ? Number.MAX_VALUE : distance(areas[b.area], areas[meetingArea])),
    );
}

export function safeLiveEvents(events) {
  if (!Array.isArray(events) || events.length > 360) throw new Error('Unexpected event data.');
  return events
    .filter(
      (event) =>
        event &&
        typeof event.id === 'string' &&
        typeof event.title === 'string' &&
        typeof event.detail === 'string' &&
        eventSource(event)?.area === event.area &&
        ['market', 'art', 'other'].includes(event.kind) &&
        (typeof event.indoor === 'boolean' || event.indoor === null) &&
        (event.price === null || (Number.isFinite(event.price) && event.price >= 0)) &&
        isDate(event.date) &&
        isDate(event.end) &&
        event.end >= event.date &&
        typeof event.url === 'string' &&
        Boolean(eventSource(event)),
    )
    .map((event) => ({
      ...event,
      title: event.title.slice(0, 160),
      detail: event.detail.slice(0, 400),
      image: undefined,
    }));
}

export function escapeHTML(value) {
  return String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character],
  );
}
