const { test } = require('node:test');
const assert = require('node:assert/strict');
const legs = require('./src/legs.js');
const { newRace, advance, elevation, bend, station, topSpeed, step } = require('./src/race.js');
const leg = legs[0];
const pedal = { gas: 1, brake: 0, steer: 0 };
const noop = () => {};

test('a clean flat-out leg takes five to seven minutes', () => {
  const r = newRace(leg);
  r.traffic = [];
  let finishes = 0;
  const onEvent = (name) => {
    if (name === 'finish') finishes++;
  };
  while (!r.finished && r.time < 421) {
    const steer = (bend(leg, r.distance) * 2.75) / 8.9 - r.x * 0.2;
    advance(r, { ...pedal, steer }, onEvent);
  }
  assert.equal(r.distance, leg.length);
  assert.equal(r.hits, 0);
  assert.ok(r.time >= 300 && r.time < 420);
  assert.equal(r.peak, topSpeed);
  const time = r.time;
  advance(r, pedal, onEvent);
  assert.equal(finishes, 1);
  assert.equal(r.time, time);
  console.log('Flat out in', time.toFixed(2), 'seconds');
});

test('leg sections, elevation and bends join continuously', () => {
  for (const l of legs) {
    for (const points of [l.sections, l.elevations, l.points]) {
      for (let i = 1; i < points.length; i++) assert.ok(points[i][0] > points[i - 1][0]);
    }
    for (let z = -10; z < l.length + 600; z++) {
      assert.ok(Math.abs(elevation(l, z) - elevation(l, z + 1)) < 0.12);
      assert.ok(Math.abs(bend(l, z) - bend(l, z + 1)) < 0.02);
    }
  }
  assert.equal(elevation(leg, 5495), 35);
});

test('the Kings Way entry and Bolte loop follow the mapped alignment', () => {
  const point = (d) => station(leg, d);
  const turn = (a, b) => (Math.atan2(b.dx * a.dz - b.dz * a.dx, b.dx * a.dx + b.dz * a.dz) * 180) / Math.PI;
  assert.ok(turn(point(950), point(1220)) < -60);
  assert.ok(point(1300).y > point(990).y + 9);
  assert.ok(point(2300).y > point(3300).y + 6);
  let sweep = 0;
  for (let d = 4000; d < 4660; d += 10) sweep += turn(point(d), point(d + 10));
  assert.ok(sweep < -245 && sweep > -285);
  const low = point(3908),
    high = point(4674);
  assert.ok(Math.hypot(high.x - low.x, high.z - low.z) < 2);
  assert.ok(high.y - low.y > 9);
  assert.ok(point(5350).y - point(4950).y > 14);
  assert.ok(point(5495).dx > 0 && point(5495).dz > 0.92);
});

// Use the same geometry builders as the browser, without allocating GPU buffers.
function highway() {
  const read = (name) => require('node:fs').readFileSync(require.resolve('./src/' + name + '.js'), 'utf8');
  return require('node:vm').runInNewContext(read('race') + '\n' + read('highway') + '\n({cityscape,passingTraffic})');
}

test('traffic on adjacent decks moves independently of the race', () => {
  const { cityscape, passingTraffic } = highway();
  const express = [];
  cityscape({ box: noop, quad: noop }, leg, { asphalt: [] }, express);
  assert.equal(express.length, 2);
  for (const distance of [1900, 4420, 5320, 17600]) {
    const vehicles = (flow) => {
      const vertices = [];
      const mesh = {
        quad(a, b, c, d) {
          vertices.push(...a, ...b, ...c, ...d);
        },
      };
      passingTraffic(mesh, leg, express, Object.freeze({ distance, flow }), station(leg, distance), {});
      assert.ok(vertices.length > 0 && vertices.every(Number.isFinite));
      return vertices;
    };
    assert.notDeepEqual(vehicles(340.2), vehicles(341.7));
  }
});

test('the West Gate and CityLink side roads and piers clear the playable lanes', () => {
  const { cityscape } = highway();
  const route = Array.from({ length: 2900 }, (_, i) => station(leg, 2 * i));
  const clear = (x, y, z, w = 0, h = 0, l = 0) => {
    for (let i = 0; i < route.length; i++) {
      const pt = route[i];
      if (y + h < pt.y - 0.05 || y > pt.y + 4.25) continue;
      const dx = Math.abs(pt.x - x) - w / 2,
        dz = Math.abs(pt.z - z) - l / 2;
      if (dx > 6.2 || dz > 6.2) continue;
      assert.ok(Math.hypot(Math.max(0, dx), Math.max(0, dz)) > 6.2, 'Obstruction at ' + i * 2 + ' m');
    }
  };
  cityscape(
    {
      box: clear,
      quad(a, b, c, d, ink, type) {
        if (type !== 4 && type !== 6) return;
        // Sample each road slab and both parapets along and across.
        for (let i = 0; i <= 5; i++) {
          const v = a.map((e, n) => e + ((d[n] - e) * i) / 5);
          const t = b.map((e, n) => e + ((c[n] - e) * i) / 5);
          for (let j = 0; j <= 4; j++) clear(...v.map((e, n) => e + ((t[n] - e) * j) / 4));
        }
      },
    },
    leg,
    { asphalt: [] },
  );
});

test('traffic never forms a three-wide row', () => {
  const r = newRace(leg);
  assert.ok(r.traffic.length > 80);
  for (let i = 2; i < r.traffic.length; i++) assert.ok(r.traffic[i].d - r.traffic[i - 2].d > 100);
});

test('near misses chain, ordinary passes and reversing relative motion cannot farm points', () => {
  const r = newRace(leg);
  r.speed = topSpeed;
  r.traffic = [
    { d: 5, x: 2.2 },
    { d: 24, x: -2.3 },
    { d: 42, x: 3.85 },
  ];
  const events = [];
  for (let i = 0; i < 120; i++) advance(r, pedal, (name) => events.push(name));
  assert.deepEqual(events, ['near', 'near', 'pass']);
  assert.equal(r.near, 2);
  assert.equal(r.chain, 2);
  assert.equal(Math.floor(r.score), 1688);
  r.flow = r.distance;
  for (let i = 0; i < 120; i++) advance(r, pedal, (name) => events.push(name));
  assert.equal(r.passes, 3);
});

test('impact, invulnerability, then return to racing', () => {
  const r = newRace(leg);
  r.speed = topSpeed;
  r.traffic = [{ d: 3, x: 0 }];
  advance(r, pedal, noop);
  assert.equal(r.hits, 1);
  assert.ok(r.crash && r.speed < topSpeed / 2);
  for (let i = 0; i < 2 / step; i++) advance(r, pedal, noop);
  assert.ok(!r.crash && r.grace);
  for (let i = 0; i < 2 / step; i++) advance(r, pedal, noop);
  assert.equal(r.grace, 0);
  assert.ok(r.speed > 100);
});

test('braking wins and the car stays on the road', () => {
  const r = newRace(leg);
  r.traffic = [];
  for (let i = 0; i < 300; i++) advance(r, { ...pedal, steer: 1 }, noop);
  assert.ok(r.x <= 5.12 && r.scrape > 0);
  for (let i = 0; i < 300; i++) advance(r, { gas: 0, steer: 0, brake: 1 }, noop);
  assert.equal(r.speed, 0);
});

test('a full run with traffic, recovery and no steering reaches the finish', () => {
  const r = newRace(leg);
  while (!r.finished && r.time < 600) advance(r, pedal, noop);
  assert.ok(r.hits && r.passes && r.finished, JSON.stringify([r.distance, r.hits, r.passes, r.speed]));
  console.log('No steering:', r.time.toFixed(2), 'seconds,', r.hits, 'crashes,', r.near, 'near misses');
});

// Sample the same digital left/right controls a keyboard player has, looking
// only at the next pack within roughly 1.4 seconds of closing distance.
test('steering through live traffic fits the target leg time', () => {
  const r = newRace(leg);
  let target = 0;
  while (!r.finished && r.time < 420) {
    const position = r.distance - r.flow;
    const pack = r.traffic.filter((car) => !car.wrecked && car.d >= position - 4 && car.d <= position + 90);
    if (pack.length) {
      const open = [-3.85, 0, 3.85].filter((x) => pack.every((car) => Math.abs(car.x - x) > 2));
      target = open.sort((a, b) => Math.abs(a - r.x) - Math.abs(b - r.x))[0];
    }
    const delta = target - (r.x + r.steer * 0.76);
    const steer = Math.abs(delta) < 0.47 ? 0 : Math.sign(delta);
    for (let i = 0; i < 12; i++) advance(r, { ...pedal, steer }, noop);
  }
  console.log('Traffic:', r.time.toFixed(2), 'seconds,', r.passes, 'passes,', r.hits, 'crashes');
  assert.ok(r.finished && r.time >= 300 && r.time <= 420);
  assert.ok(r.passes >= 90);
});
