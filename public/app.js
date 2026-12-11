import { areas, evergreen, verifiedEvents } from './data.js';
import {
  distance,
  rankMeetingAreas,
  filterActivities,
  isDate,
  safeLiveEvents,
  escapeHTML as escape,
} from './planner.js';

const element = (id) => document.getElementById(id);
const POLL_MS = 10 * 60 * 1000;
let origins = ['Jurong East', 'Tampines'];
let activities = [...evergreen, ...verifiedEvents];
let lastCheck = 0;
let refreshing = false;

function nextWeekend() {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Singapore',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const date = new Date(today + 'T12:00:00Z');
  const day = date.getUTCDay();
  if (day !== 0 && day !== 6) date.setUTCDate(date.getUTCDate() + 6 - day);
  return date.toISOString().slice(0, 10);
}

function routeURL(origin, destination) {
  const query = new URLSearchParams({
    api: '1',
    origin: origin + ' MRT Singapore',
    destination: destination + ' MRT Singapore',
    travelmode: 'transit',
  });
  return 'https://www.google.com/maps/dir/?' + query;
}

function searchURL(keywords = '') {
  return (
    'https://www.google.com/search?q=' +
    encodeURIComponent('Singapore events ' + element('day').value + ' ' + keywords)
  );
}

function renderPeople() {
  element('people').replaceChildren();
  origins.forEach((origin, index) => {
    const row = document.createElement('div');
    row.className = 'person';
    const label = document.createElement('label');
    label.className = 'avatar';
    label.htmlFor = 'person-' + index;
    label.textContent = index + 1;
    label.style.margin = '0';

    const select = document.createElement('select');
    select.id = label.htmlFor;
    select.setAttribute(
      'aria-label',
      index === 0 ? 'Your starting MRT area' : 'Friend ' + index + ' starting MRT area',
    );
    Object.keys(areas)
      .sort()
      .forEach((name) => select.add(new Option(name, name, false, name === origin)));
    select.addEventListener('change', () => {
      origins[index] = select.value;
      renderResults();
    });
    row.append(label, select);

    if (origins.length > 1) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove';
      remove.textContent = '×';
      remove.setAttribute('aria-label', 'Remove person ' + (index + 1));
      remove.addEventListener('click', () => {
        origins.splice(index, 1);
        renderPeople();
        renderResults();
      });
      row.append(remove);
    }
    element('people').append(row);
  });
  element('add-person').disabled = origins.length >= 6;
  element('add-person').textContent = origins.length >= 6 ? 'Six people added' : '+ Add a friend';
}

function activityCard(activity, meetingArea) {
  const artwork = activity.image
    ? `<img src="${escape(activity.image)}" alt="Aerial view of Gardens by the Bay beside Marina Bay" loading="lazy">`
    : `<div class="tile ${escape(activity.kind)}"><strong>${escape(activity.tile || 'SG')}</strong><span>${escape(activity.subtitle || 'WHAT’S ON')}</span></div>`;
  return `<article class="activity">
    ${artwork}
    <div class="activity-content">
      <div class="activity-top"><span class="badge">${escape(activity.tag || 'SUNTEC EVENT')}</span><span class="price">${escape(activity.cost)}</span></div>
      <h3>${escape(activity.title)}</h3>
      <p>${escape(activity.detail)}</p>
      <div class="activity-bottom">
        <small>${escape(activity.area ?? 'Singapore · MRT area unverified')}${meetingArea === null || activity.area === null ? '' : ` · ${distance(areas[activity.area], areas[meetingArea]).toFixed(1)} km from meeting area`}</small>
        <a href="${escape(activity.url)}" target="_blank" rel="noopener noreferrer">See details ↗</a>
      </div>
    </div>
  </article>`;
}

function renderResults() {
  const date = element('day').value;
  if (!isDate(date)) return;
  const ignoreLocation = element('ignore-location').checked;
  element('people').hidden = ignoreLocation;
  element('add-person').hidden = ignoreLocation;
  element('location-help').textContent = ignoreLocation
    ? 'Explore all matching outings, wherever your group is starting.'
    : 'Choose everyone’s nearest MRT area.';
  const ranked = ignoreLocation ? [] : rankMeetingAreas(origins);
  const best = ranked[0];
  const meetingArea = best?.name ?? null;
  const matches = filterActivities(activities, {
    date,
    vibe: element('vibe').value,
    budget: Number(element('budget').value),
    indoor: element('indoor').checked,
    meetingArea,
    keywords: element('keywords').value,
  });
  element('result-date').textContent = new Date(date + 'T12:00:00').toLocaleDateString('en-SG', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  element('meeting').innerHTML = ignoreLocation
    ? '<p class="alternatives">Exploring anywhere. Outings match your filters and are not ranked by distance.</p>'
    : `<div class="meeting-card">
    <div><div class="tag">YOUR GEOGRAPHIC MEETING PICK</div><h3>${escape(best.name)}</h3>
      <p>A starting point for your group. Check each person’s MRT journey below.</p>
      <p class="method">Minimises the longest straight-line distance across ${ranked.length} MRT areas. This is an estimate, not a journey-time comparison.</p>
    </div>
    <div class="routes">${origins
      .map(
        (origin, index) => `<div class="route">
      <span>${index + 1}. ${escape(origin)}</span><small>${best.distances[index].toFixed(1)} km direct</small>
      <a href="${escape(routeURL(origin, best.name))}" target="_blank" rel="noopener noreferrer">Check MRT route ↗</a>
    </div>`,
      )
      .join('')}</div>
  </div><p class="alternatives">Also worth comparing: ${escape(ranked[1].name)} · ${escape(ranked[2].name)}</p>`;
  element('count').textContent = matches.length + (matches.length === 1 ? ' idea' : ' ideas');
  element('activities').innerHTML = matches.length
    ? matches.map((activity) => activityCard(activity, meetingArea)).join('')
    : '<div class="empty"><strong>No matches for this combination.</strong><br>Try another mood or budget, or search for events below. Dated events appear only on their event dates.</div>';
  element('all-events').href = searchURL('things to do');
}

async function refreshEvents() {
  if (refreshing) return;
  refreshing = true;
  try {
    const response = await fetch('./events.json', {
      cache: 'no-cache',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error('Feed unavailable');
    const data = await response.json();
    if (!Number.isFinite(Date.parse(data.updatedAt))) throw new Error('Missing refresh date');
    const verifiedURLs = new Set(verifiedEvents.map((event) => event.url));
    activities = [
      ...evergreen,
      ...verifiedEvents,
      ...safeLiveEvents(data.events).filter((event) => !verifiedURLs.has(event.url)),
    ];
    renderResults();
    const updated = new Date(data.updatedAt).toLocaleString('en-SG', {
      timeZone: 'Asia/Singapore',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    });
    const sourceSummary = Object.values(data.sources ?? {})
      .map((source) => {
        if (source.configured === false) return 'Broader web discovery is not enabled yet';
        const old =
          source.stale ||
          !source.updatedAt ||
          Date.now() - Date.parse(source.updatedAt) >= 6 * 60 * 60 * 1000;
        const sourceDate = source.updatedAt
          ? new Date(source.updatedAt).toLocaleString('en-SG', {
              timeZone: 'Asia/Singapore',
              day: 'numeric',
              month: 'short',
              hour: 'numeric',
              minute: '2-digit',
            }) + ' SGT'
          : 'no saved listings';
        return `${source.name}: ${old ? 'saved / unavailable' : 'updated'} (${sourceDate})`;
      })
      .join(' · ');
    element('feed-status').textContent =
      (sourceSummary || `Listings refreshed ${updated} SGT`) +
      '. Check organiser dates, tickets and opening hours.';
  } catch {
    element('feed-status').textContent =
      'Live event listings are temporarily unavailable. Showing everyday ideas' +
      (activities.some((activity) => activity.date) ? ' and previously loaded events' : '') +
      '. We’ll try again automatically.';
  } finally {
    lastCheck = Date.now();
    refreshing = false;
  }
}

element('day').value = nextWeekend();
element('add-person').addEventListener('click', () => {
  if (origins.length < 6) {
    origins.push('Bishan');
    renderPeople();
    renderResults();
  }
});
element('planner').addEventListener('submit', (event) => {
  event.preventDefault();
  renderResults();
  if (innerWidth < 721)
    element('meeting').scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      block: 'start',
    });
});
['day', 'vibe', 'budget', 'indoor', 'ignore-location'].forEach((id) =>
  element(id).addEventListener('change', renderResults),
);
element('search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  renderResults();
  void refreshEvents();
  element('activities').scrollIntoView({ block: 'start' });
});
element('keywords').addEventListener('input', renderResults);
renderPeople();
renderResults();
refreshEvents();
setInterval(refreshEvents, POLL_MS);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - lastCheck >= POLL_MS) refreshEvents();
});
