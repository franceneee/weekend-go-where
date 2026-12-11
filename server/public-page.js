import https from 'node:https';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export function isPublicAddress(address) {
  if (isIP(address) === 4) {
    const [a, b, c] = address.split('.').map(Number);
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113)
    );
  }
  // Only global unicast IPv6; exclude transition and documentation ranges.
  return isIP(address) === 6 && /^[23]/i.test(address) && !/^(?:2001:|2002:|3fff:)/i.test(address);
}

export async function fetchPublicPage(input, redirects = 0) {
  const url = new URL(input);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(url.hostname)
  )
    throw new Error('Unsupported page URL');
  const addresses = await lookup(url.hostname, { all: true });
  if (!addresses.length || addresses.some((item) => !isPublicAddress(item.address)))
    throw new Error('Non-public page address');
  // Pin the validated DNS answer to this connection, including after each redirect.
  const result = await new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        agent: false,
        headers: { Accept: 'text/html', 'User-Agent': 'WeekendGoWhere/1.0 (event discovery)' },
        lookup: (_hostname, options, callback) => {
          if (options.all) callback(null, addresses);
          else callback(null, addresses[0].address, addresses[0].family);
        },
        signal: AbortSignal.timeout(8000),
      },
      (response) => {
        if ([301, 302, 303, 307, 308].includes(response.statusCode)) {
          response.resume();
          resolve({ redirect: response.headers.location });
          return;
        }
        if (
          response.statusCode !== 200 ||
          !/text\/html/i.test(response.headers['content-type'] ?? '')
        ) {
          response.resume();
          reject(new Error('Event page unavailable'));
          return;
        }
        const chunks = [];
        let size = 0;
        response.on('data', (chunk) => {
          size += chunk.length;
          if (size > 2 * 1024 * 1024) request.destroy(new Error('Event page too large'));
          else chunks.push(chunk);
        });
        response.on('error', reject);
        response.on('end', () =>
          resolve({ html: Buffer.concat(chunks).toString('utf8'), url: url.href }),
        );
      },
    );
    request.on('error', reject);
  });
  if ('redirect' in result) {
    if (!result.redirect || redirects >= 3) throw new Error('Too many redirects');
    return fetchPublicPage(new URL(result.redirect, url).href, redirects + 1);
  }
  return result;
}
