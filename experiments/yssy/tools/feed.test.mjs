import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AIRCRAFT_URL,
  INTERVAL,
  Feed,
  callsignOk,
  retryDelay,
  routeOf,
  snapshotTime,
  weatherOf,
} from '../src/feed.js';

const now = 1780000000000;
const plane = {
  hex: '7C1234',
  flight: 'QFA123  ',
  r: 'VH-ABC',
  lat: -33.94,
  lon: 151.17,
  t: 'A320',
  alt_baro: 'ground',
  gs: 0,
  true_heading: 90,
};

test('a fresh snapshot may contain no reports and use seconds or milliseconds', () => {
  assert.equal(AIRCRAFT_URL, '/yssy/api/aircraft');
  assert.equal(snapshotTime({ ac: [], now: now / 1000 }, now), now);
  assert.equal(snapshotTime({ aircraft: [], now }, now + 3000), now);
  for (const bad of [null, {}, { now, ac: {} }, { ac: [] }, { now: 'bad', ac: [] }]) {
    assert.throws(() => snapshotTime(bad, now), /Invalid/);
  }
  assert.throws(() => snapshotTime({ ac: [], now }, now + 31000), /Stale/);
  assert.throws(() => snapshotTime({ ac: [], now }, now - 11000), /Stale/);
});

test('only positioned Sydney aircraft with usable identifiers enter playback', () => {
  const feed = new Feed();
  feed.take(
    {
      ac: [
        plane,
        null,
        { ...plane, hex: '../bad' },
        { ...plane, hex: 'abc123', lon: null },
        { ...plane, hex: 'abc124', lat: 12 },
        { ...plane, hex: 'abc125', seen_pos: 95 },
      ],
    },
    now,
    'test',
  );
  const { ac } = feed.snapshot(true, now, now, []);
  assert.equal(ac.length, 1);
  assert.equal(ac[0].hex, '7c1234');
  assert.equal(ac[0].cs, 'QFA123');
  assert.equal(ac[0].gnd, 1);
});

test('startup history preserves fixes and identity, skipping old and repeated broadcasts', () => {
  const feed = new Feed();
  const take = (at, fields) => feed.take({ ac: [{ ...plane, ...fields }] }, at, 'test');
  take(now, {});
  take(now + 3000, { seen_pos: 3 });
  take(now + 5000, { seen_pos: 8 });
  take(now + 6000, { t: '', r: '', true_heading: null });
  const start = feed.snapshot(true, now + 6000, now, []);
  assert.deepEqual(
    start.hist.map((a) => a.t),
    [now],
  );
  assert.equal(start.ac[0].type, 'A320');
  assert.equal(start.ac[0].hdg, 90);
  assert.equal(start.ac[0].reg, 'VH-ABC');
  assert.equal(feed.snapshot(false, now + 6000, now, []).hist, undefined);
});

test('parked reports survive a reload, expire after ten hours and yield to newer data', () => {
  const feed = new Feed();
  feed.take({ ac: [plane, { ...plane, hex: 'abc123', alt_baro: 2500, gs: 145 }] }, now, 'test');
  feed.sweep(now + 91000);
  assert.equal(feed.fleet.size, 0);
  assert.equal(feed.hist.size, 0);
  assert.equal(feed.parked.size, 1);
  const saved = [...feed.parked];
  const reloaded = new Feed([null, [], ['bad', {}], ...saved]);
  reloaded.sweep(now + 120000);
  assert.equal(reloaded.parked.get('7c1234').parked, 1);
  reloaded.take({ ac: [plane] }, now + 130000, 'test');
  reloaded.sweep(now + 130000);
  assert.equal(reloaded.parked.size, 0);
  feed.sweep(now + 36000001);
  assert.equal(feed.parked.size, 0);
  assert.equal(new Feed({}).parked.size, 0);
});

test('backoff respects a server retry interval or date and caps network error retries', () => {
  assert.equal(INTERVAL, 3000);
  assert.equal(retryDelay(INTERVAL, null, now), 6000);
  assert.equal(retryDelay(48000, undefined, now), 60000);
  assert.equal(retryDelay(INTERVAL, '120', now), 120000);
  assert.equal(retryDelay(INTERVAL, new Date(now + 90000).toUTCString(), now), 90000);
});

test('type lookups update the latest position once, without discarding a known registration', async () => {
  const feed = new Feed();
  const take = (time) => feed.take({ ac: [{ ...plane, t: '' }] }, time, 'test');
  take(now);
  const pending = feed.fill(async (hex) => {
    assert.equal(hex, '7c1234');
    return { response: { aircraft: { icao_type: 'B738', registration: 'OTHER' } } };
  });
  take(now + 3000);
  await pending;
  assert.equal(feed.fleet.get('7c1234').type, 'B738');
  assert.equal(feed.fleet.get('7c1234').reg, 'VH-ABC');
  await feed.fill(() => assert.fail('duplicate lookup'));
});

test('route and weather helpers reject missing, irrelevant and stale metadata', () => {
  assert.equal(callsignOk('QFA123'), true);
  assert.equal(callsignOk('QFA1/../'), false);
  assert.equal(routeOf({ response: { flightroute: {} } }), null);
  const route = routeOf({
    response: {
      flightroute: {
        origin: { iata_code: 'SYD' },
        destination: { iata_code: 'MEL' },
      },
    },
  });
  assert.equal(route.from.c, 'SYD');
  assert.equal(route.to.c, 'MEL');
  const report = { icaoId: 'YSSY', obsTime: now / 1000, temp: 26, rawOb: 'YSSY TEST' };
  assert.equal(weatherOf([report], now).rawOb, 'YSSY TEST');
  assert.equal(weatherOf([{ ...report, icaoId: 'YMML' }], now), null);
  assert.equal(weatherOf([report], now + 7200001), null);
  assert.equal(weatherOf([], now), null);
});

test('a hidden worker pauses, buffers until ready and backs off after a failed poll', async () => {
  const { startWorker } = await import('../src/live.js');
  const sent = [];
  let next,
    delay,
    requests = 0;
  const port = {
    setTimeout(f, ms) {
      next = f;
      delay = ms;
      return 1;
    },
    clearTimeout() {
      next = undefined;
    },
    postMessage(d) {
      sent.push(d);
    },
    async fetch(url) {
      assert.equal(url, AIRCRAFT_URL);
      if (++requests === 1) return Response.json({ now: Date.now(), ac: [plane] });
      return new Response(null, { status: 429, headers: { 'Retry-After': '80' } });
    },
  };
  startWorker(port);
  const send = (data) => port.onmessage({ data });
  send({ hidden: true, parked: [] });
  assert.equal(next, undefined);
  send({ hidden: false });
  await next();
  assert.equal(sent.length, 0);
  send({ ready: true });
  assert.equal(sent[0].ac[0].hex, '7c1234');
  assert.equal(sent[0].sources[0].err, '');
  send({ hidden: true });
  assert.equal(next, undefined);
  send({ hidden: false });
  await next();
  assert.equal(requests, 2);
  assert.equal(sent.at(-1).sources[0].err, 'HTTP 429');
  assert.ok(delay >= 79000 && delay <= 80000);
});
