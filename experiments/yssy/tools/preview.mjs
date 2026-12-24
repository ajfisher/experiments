// Loopback preview of the hosted build. Use the same public edge routes as
// production so a local tab cannot bypass the shared aircraft cache.
import { hash, randomUUID } from 'node:crypto';
import { mkdir, readFile, realpath, rename, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { AIRCRAFT_URL, callsignOk } from '../src/feed.js';
import { detailUrl } from '../src/imagery.js';

const root = path.resolve(import.meta.dirname, '..');
const dist = await realpath(path.resolve(root, process.env.EXPERIMENT_OUTPUT || 'dist'));
const local = path.resolve(root, '../../.local/yssy');
const { version, files } = JSON.parse(await readFile(path.join(root, 'assets.json'), 'utf8'));
if (!/^[a-f0-9]{16}$/.test(version)) throw new Error('Invalid YSSY asset version');
const prefix = '/static/yssy/' + version + '/';
const site = 'https://experiments.ajf.io';
const csp =
  "default-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'";
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.json': 'application/json',
};

async function bytes(response, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) throw new Error('Response exceeds size limit');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

async function asset(name) {
  const { size, sha256 } = files[name];
  const valid = (data) => data.length === size && hash('sha256', data) === sha256;
  const cache = path.join(local, 'cache', version, name);
  for (const file of [path.join(local, 'input', name), cache]) {
    try {
      const data = await readFile(file);
      if (valid(data)) return data;
      console.warn('Ignoring mismatched YSSY asset', name);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  const response = await fetch(site + prefix + name, {
    redirect: 'error',
    signal: AbortSignal.timeout(45000),
    headers: { 'accept-encoding': 'identity' },
  });
  if (response.status !== 200) {
    await response.body?.cancel();
    throw new Error(`Missing asset ${name} (HTTP ${response.status})`);
  }
  const data = await bytes(response, size);
  if (!valid(data)) throw new Error('Incorrect size or SHA-256 for ' + name);
  await mkdir(path.dirname(cache), { recursive: true });
  const temp = cache + '.' + randomUUID();
  await writeFile(temp, data, { flag: 'wx' });
  await rename(temp, cache);
  return data;
}

// The app already probes capabilities and skips the optional feeds when
// unavailable. Do not substitute direct provider requests on a miss.
function allowedFeed(uri) {
  if ([AIRCRAFT_URL, '/yssy/api/capabilities', '/yssy/api/weather'].includes(uri)) return true;
  if (/^\/yssy\/api\/type\/[a-fA-F0-9]{6}$/.test(uri)) return true;
  if (uri.startsWith('/yssy/api/callsign/')) return callsignOk(uri.slice('/yssy/api/callsign/'.length));
  const tile = /^\/yssy\/api\/tile\/(\d+)\/(\d+)\/(\d+)$/.exec(uri);
  return tile && detailUrl(+tile[1], +tile[3], +tile[2]) === uri;
}

const pending = new Map();
const server = createServer(async (req, res) => {
  const uri = req.url.split('?')[0];
  const send = (code, type = 'text/plain', data = '') => {
    res.writeHead(code, {
      'Content-Type': type,
      'Content-Security-Policy': csp,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  };
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host)) return send(403);
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405);
  if (uri === '/') {
    res.setHeader('Location', '/yssy/');
    return send(302);
  }
  try {
    if (uri.startsWith('/yssy/api/')) {
      if (!allowedFeed(uri) || req.headers['sec-fetch-site'] === 'cross-site') return send(404);
      const response = await fetch(site + uri, {
        method: req.method,
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      });
      const retry = response.headers.get('retry-after');
      if (retry) res.setHeader('Retry-After', retry);
      if (!response.ok) {
        await response.body?.cancel();
        return send(response.status);
      }
      const type = uri.startsWith('/yssy/api/tile/') ? 'image/jpeg' : 'application/json';
      return send(response.status, type, response.body ? await bytes(response, 2 * 1024 * 1024) : '');
    }

    if (uri.startsWith(prefix)) {
      const name = uri.slice(prefix.length);
      if (!/^(world|base)\/[\w-]+\.(bin|json)(\.gz)?$/.test(name) || !Object.hasOwn(files, name)) return send(404);
      if (!pending.has(name))
        pending.set(
          name,
          asset(name).finally(() => pending.delete(name)),
        );
      return send(200, 'application/octet-stream', await pending.get(name));
    }

    const file = uri === '/yssy' || uri === '/yssy/' ? '/yssy/index.html' : uri;
    if (!/^\/yssy\/(?:[\w-]+\/)*[\w-][\w.-]*$/.test(file)) return send(404);
    const target = await realpath(path.join(dist, file.slice('/yssy/'.length)));
    if (!target.startsWith(dist + path.sep)) return send(404);
    return send(200, mime[path.extname(target)] || 'application/octet-stream', await readFile(target));
  } catch (error) {
    if (['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code)) return send(404);
    console.warn('YSSY preview failed', error.message);
    return send(502);
  }
});

server.listen(Number(process.env.PORT || 5180), '127.0.0.1', () => {
  console.log(`YSSY preview at http://127.0.0.1:${server.address().port}/yssy/ (Ctrl-C stops it)`);
});
