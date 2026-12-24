// Dedicated worker. Accumulate reports while the renderer loads. Transfer the
// buffered history once the taxiway graph is ready, then just send the latest fixes.
import { AIRCRAFT_URL, Feed, INTERVAL, retryDelay, snapshotTime } from './feed.js';

export function startWorker(port) {
  let feed,
    ready = false,
    extraFeeds = false,
    hidden = false,
    first = true,
    busy = false;
  let timer,
    next = 0,
    wait = INTERVAL,
    offset = 0,
    since = 0,
    last = 0,
    error = '',
    saved;
  const now = () => Date.now() - offset;

  function publish() {
    if (!ready || hidden || (!last && !error)) return;
    const time = now();
    feed.sweep(time);
    const source = { id: 'adsb.fi', age: last ? Math.max(0, time - last) : null, err: error };
    port.postMessage(feed.snapshot(first, time, since, [source]));
    first = false;
    const parked = JSON.stringify([...feed.parked]);
    if (parked !== saved) {
      saved = parked;
      port.postMessage({ save: parked });
    }
  }

  function schedule() {
    port.clearTimeout(timer);
    if (!hidden && !busy) timer = port.setTimeout(poll, Math.max(0, next - Date.now()));
  }

  async function getType(hex) {
    const response = await port.fetch('/yssy/api/type/' + hex, {
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    return response.ok ? response.json() : null;
  }

  async function poll() {
    busy = true;
    let retryAfter;
    try {
      const response = await port.fetch(AIRCRAFT_URL, {
        priority: 'high',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        retryAfter = response.headers.get('Retry-After');
        throw new Error('HTTP ' + response.status);
      }
      const data = await response.json();
      // Compare timestamps against the edge clock where available, including
      // time already spent in cache. Never let a stale response mark itself fresh.
      const date = Date.parse(response.headers.get('Date'));
      const age = Number(response.headers.get('Age')) || 0;
      const edge = Number.isFinite(date) ? date + age * 1000 : Date.now();
      const clock = last ? Math.max(now(), edge) : edge;
      const time = snapshotTime(data, clock);
      if (time < last) throw new Error('Out of order snapshot');
      offset = Date.now() - clock;
      if (!last || time - last > 30000) since = time;
      feed.take(data, time, 'adsb.fi');
      feed.sweep(clock);
      last = time;
      wait = INTERVAL;
      error = '';
      if (extraFeeds && !hidden) feed.fill(getType).catch(() => {});
    } catch (e) {
      error = /^HTTP \d+$/.test(e.message) ? e.message : 'Flight data unavailable';
      wait = retryDelay(wait, retryAfter, Date.now());
    }
    busy = false;
    next = Date.now() + wait;
    publish();
    schedule();
  }

  port.onmessage = ({ data }) => {
    if (data.extraFeeds) {
      extraFeeds = true;
      return;
    }
    if (data.ready) {
      ready = true;
      publish();
      return;
    }
    if (!feed) feed = new Feed(data.parked);
    hidden = data.hidden;
    schedule();
  };
}

if (typeof self !== 'undefined') startWorker(self);
