import { readFile, writeFile, rename } from 'node:fs/promises';
import { fetchCatalog } from '../server/catalog.js';

const target = new URL('../public/events.json', import.meta.url);
const temporary = new URL('../public/events.json.tmp', import.meta.url);
let previous = null;
try {
  previous = JSON.parse(await readFile(target, 'utf8'));
} catch {
  /* First export. */
}
// On total failure, exit without overwriting the last successful public index.
const catalog = await fetchCatalog(previous);
if (catalog.sources.web?.configured === false) {
  console.warn(
    'Automatic web discovery is not enabled: configure BRAVE_SEARCH_API_KEY. Venue listings still update.',
  );
}
await writeFile(temporary, JSON.stringify(catalog, null, 2) + '\n', 'utf8');
await rename(temporary, target);
console.log(
  `Saved ${catalog.events.length} events. ${catalog.stale ? 'Some sources are unavailable; their saved listings were retained.' : 'All sources refreshed.'}`,
);
