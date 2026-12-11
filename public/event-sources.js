export const eventSources = {
  suntec: {
    name: 'Suntec Singapore',
    url: 'https://www.suntecsingapore.com/visit-events?format=json',
    origin: 'https://www.suntecsingapore.com',
    path: '/visit-events/',
    area: 'Promenade',
  },
  esplanade: {
    name: 'Esplanade',
    url: 'https://www.esplanade.com/whats-on/all-events',
    origin: 'https://www.esplanade.com',
    path: '/whats-on/',
    area: 'City Hall',
  },
};

export function eventSource(event) {
  if (event.sourceId === 'web') {
    try {
      const url = new URL(event.url);
      if (
        event.area !== null ||
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        url.port ||
        !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(url.hostname)
      )
        return null;
      return { name: url.hostname, area: null };
    } catch {
      return null;
    }
  }
  // Support Suntec snapshots saved before multiple sources were introduced.
  const id = event.sourceId ?? (event.id?.startsWith('suntec-') ? 'suntec' : null);
  if (!Object.hasOwn(eventSources, id)) return null;
  const source = eventSources[id];
  try {
    const url = new URL(event.url);
    if (
      url.origin !== source.origin ||
      !url.pathname.startsWith(source.path) ||
      url.pathname.length <= source.path.length ||
      url.username ||
      url.password
    )
      return null;
    return source;
  } catch {
    return null;
  }
}
