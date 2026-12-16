const { test } = require('node:test');
const assert = require('node:assert/strict');
const legs = require('./src/legs.js');
const {
  newRace,
  advance,
  elevation,
  bend,
  station,
  topSpeed,
  step,
  connections,
  section,
  laneCentre,
  trafficX,
  turnAdvice,
} = require('./src/race.js');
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
    const road = section(leg, r.distance);
    const j = turnAdvice(leg, r.distance, r.x);
    const target = j?.shift && j.metres < 160 ? j.shift : road.centre;
    const steer = bend(leg, r.distance) * 0.366 + (target - r.x) * 0.18 - r.yaw * 0.9;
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
  assert.equal(elevation(leg, 5516), 34.5);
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
  assert.ok(point(5516).dx > 0 && point(5516).dz > 0.92);
});

// Use the same geometry builders as the browser, without allocating GPU buffers.
function highway() {
  const read = (name) => require('node:fs').readFileSync(require.resolve('./src/' + name + '.js'), 'utf8');
  return require('node:vm').runInNewContext(
    'const lights={};\n' +
      ['race', 'melbourne', 'skyline', 'westgate', 'architecture', 'essendon', 'junctions', 'highway'].map(read).join('\n') +
      '\n({cityscape,passingTraffic,southMelbourne,signStations,architecture,essendon,junctions})',
  );
}

test('the opening forks give eight seconds of lane guidance and one chime per turn', () => {
  const { signStations } = highway();
  const r = newRace(leg);
  r.traffic = [];
  const calls = [];
  const nodes = connections(leg);
  const early = nodes.filter((j) => j.lead);
  assert.deepEqual(
    early.map((j) => j.d),
    [992, 2864, 3864],
  );
  for (const j of early) {
    const start = j.d - j.lead;
    assert.ok((j.lead * 3.6) / topSpeed >= 7.8);
    assert.equal(turnAdvice(leg, start - 1, 0), null);
    assert.deepEqual(Array.from(signStations(j)), [j.d - 500, j.d - 200]);
    for (const d of [start, start + 48, j.d - 1]) {
      const s = section(leg, d);
      for (let i = 0; i < s.lanes; i++) {
        const info = turnAdvice(leg, d, laneCentre(s, i));
        assert.equal(info.d, j.d);
        assert.equal(info.safe, i < j.after);
        assert.ok(Math.abs(info.position - (i + 0.5) / s.lanes) < 0.001);
      }
    }
    r.distance = start;
    r.x = section(leg, start).centre;
    r.speed = topSpeed;
    for (let i = 0; i < 20; i++) advance(r, pedal, (name) => calls.push(name));
  }
  assert.deepEqual(calls, ['turn', 'turn', 'turn']);
  assert.equal(turnAdvice(leg, 6088 - 391, 0), null);
  assert.equal(turnAdvice(leg, 6088 - 390, 0).metres, 390);
});

test('Montague joins on the left and the freeway passes above the Calder and below Bulla Road', () => {
  const before = section(leg, 3167.99),
    after = section(leg, 3168);
  assert.equal(before.lanes, 1);
  assert.equal(after.lanes, 3);
  assert.equal(laneCentre(before, 0), laneCentre(after, 2));
  assert.equal(turnAdvice(leg, 3174, laneCentre(before, 0)).safe, false);
  assert.equal(leg.flyovers.find((b) => b.name === 'Bulla Rd').d, 17417);
  assert.equal(leg.underpasses.find((b) => b.name === 'Calder Fwy').d, 18483);
  assert.equal(leg.landmarks.find(([, kind]) => kind === 'bolte')[0], 5516);
  assert.deepEqual(
    leg.signals.map(([d]) => d),
    [2, 328, 688, 880],
  );
});

test('traffic on adjacent decks moves independently of the race', () => {
  const { cityscape, passingTraffic } = highway();
  const express = [];
  cityscape({ box: noop, quad: noop }, leg, { asphalt: [] }, express);
  assert.deepEqual(
    express.filter((path) => path.node).map((path) => path.node.d),
    [992, 2864, 3168, 3864, 4864, 6088, 7272, 7648],
  );
  for (const distance of [1900, 4420, 5320, 6700, 7600, 17600]) {
    const vehicles = (flow) => {
      const vertices = [];
      const mesh = {
        quad(a, b, c, d) {
          vertices.push(...a, ...b, ...c, ...d);
        },
      };
      passingTraffic(
        mesh,
        leg,
        express,
        Object.freeze({ distance, flow, first: 0, traffic: [] }),
        station(leg, distance),
        {},
      );
      assert.ok(vertices.length > 0 && vertices.every(Number.isFinite));
      return vertices;
    };
    assert.notDeepEqual(vehicles(340.2), vehicles(341.7));
  }
});

test('the West Gate, CityLink, Flemington and Essendon structures clear the playable lanes', () => {
  const { cityscape, southMelbourne, architecture, essendon, junctions } = highway();
  const route = new Map();
  const cell = (x, z) => Math.floor(x / 32) * 65536 + Math.floor(z / 32);
  // Bin the centreline so the grade-separation check includes the entire
  // northern interchange as well as both passes through the loop.
  for (let d = 0; d < 21100; d += 2) {
    const pt = station(leg, d);
    // The touching end faces are shared pavement at a merge or split.
    if (connections(leg).some((j) => Math.abs(j.d - d) <= 3)) continue;
    const s = section(leg, d);
    const x = pt.x + s.centre * pt.dz,
      z = pt.z - s.centre * pt.dx;
    const key = cell(x, z);
    if (!route.has(key)) route.set(key, []);
    route.get(key).push({ x, z, y: pt.y, d, r: s.half - 0.8, dx: pt.dx, dz: pt.dz });
  }
  const clear = (x, y, z, w = 0, h = 0, l = 0) => {
    const a = 10 + w / 2,
      b = 10 + l / 2;
    for (let u = x - a; u <= x + a + 32; u += 32)
      for (let v = z - b; v <= z + b + 32; v += 32) {
        const candidates = route.get(cell(u, v));
        if (!candidates) continue;
        for (const pt of candidates) {
          if (y + h < pt.y - 0.05 || y > pt.y + 4.25) continue;
          const dx = x - pt.x,
            dz = z - pt.z;
          const along = Math.abs(dx * pt.dx + dz * pt.dz);
          if (along > 1.05 + (w * Math.abs(pt.dx) + l * Math.abs(pt.dz)) / 2) continue;
          const across = Math.abs(dx * pt.dz - dz * pt.dx) - (w * Math.abs(pt.dz) + l * Math.abs(pt.dx)) / 2;
          assert.ok(across >= pt.r, 'Obstruction at ' + pt.d + ' m, ' + [x, y, z, w, h, l].join(','));
        }
      }
  };

  southMelbourne({ box: clear, tower: clear, quad: noop }, leg, {});
  // Sample each road slab and both parapets along and across.
  function checkQuad(a, b, c, d) {
    for (let i = 0; i <= 5; i++) {
      const v = a.map((e, n) => e + ((d[n] - e) * i) / 5);
      const t = b.map((e, n) => e + ((c[n] - e) * i) / 5);
      for (let j = 0; j <= 4; j++) clear(...v.map((e, n) => e + ((t[n] - e) * j) / 4));
    }
  }
  const palette = { asphalt: [] };
  cityscape(
    {
      box: clear,
      quad(a, b, c, d, ink, type) {
        if (type === 4 || type === 6) checkQuad(a, b, c, d);
      },
    },
    leg,
    palette,
  );
  const mesh = { box: clear, card: noop, tower: clear, quad: checkQuad };
  architecture(mesh, leg, palette, 8950, 9910);
  junctions(mesh, leg, palette, {}, 9250, 10200);
  essendon(mesh, leg, palette, {}, 16100, 21100);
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
  assert.ok(r.x <= section(leg, r.distance).right - 1.2 && r.scrape > 0);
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
    const rd = section(leg, r.distance);
    const turn = turnAdvice(leg, r.distance, r.x);
    const position = r.distance - r.flow;
    const pack = r.traffic.filter((car) => !car.wrecked && car.d >= position - 4 && car.d <= position + 90);
    const occupied = pack.map((car) => trafficX(leg, car, car.d + r.flow)).filter((x) => x !== null);
    const lanes = Array.from({ length: rd.lanes }, (_, i) => laneCentre(rd, i));
    const allowed = lanes.filter((x) => !turn || turn.metres > 150 || (x - turn.boundary) * turn.side < -0.7);
    const choices = allowed.filter((x) => occupied.every((y) => Math.abs(x - y) > 2));
    const options = choices.length ? choices : allowed;
    target = options.sort((a, b) => Math.abs(a - r.x) - Math.abs(b - r.x))[0] ?? rd.centre;
    const delta = target - (r.x + r.steer * 0.95 + (r.yaw * r.speed) / 27);
    const steer = Math.abs(delta) < 0.6 ? 0 : Math.sign(delta);

    for (let i = 0; i < 12; i++) advance(r, { ...pedal, steer }, noop);
  }
  console.log('Traffic:', r.time.toFixed(2), 'seconds,', r.passes, 'passes,', r.hits, 'crashes');
  assert.ok(r.finished && r.time >= 300 && r.time <= 420);
  assert.ok(r.passes >= 90);
});

test('every exit has a usable lane and a wrong side that costs one crash', () => {
  for (const j of connections(leg)) {
    assert.equal(j.d % 8, 0);
    const before = section(leg, j.d - 0.001),
      after = section(leg, j.d);
    if (j.entry) {
      assert.ok(after.left <= before.left + 0.01 && after.right >= before.right - 0.01);
      continue;
    }
    assert.ok(before.left <= after.left + 0.01 && before.right >= after.right - 0.01);
    for (const wrong of [true, false]) {
      const r = newRace(leg);
      r.distance = j.d - 0.1;
      r.speed = topSpeed;
      r.traffic = [];
      r.x = wrong ? j.branchX : after.centre;
      const turn = turnAdvice(leg, r.distance, r.x);
      assert.equal(turn.safe, !wrong, j.road);
      advance(r, pedal, noop);
      assert.equal(r.misses, +wrong, j.road);
      assert.equal(r.missed, wrong ? j.road : null);
      if (!wrong) continue;
      for (let i = 0; i < 2 / step; i++) advance(r, pedal, noop);
      assert.equal(r.hits, 1);
      assert.equal(r.missed, null);
      const road = section(leg, r.distance);
      assert.ok(r.x > road.left && r.x < road.right);
    }
  }
});

test('traffic stays in bounds and meets the same lanes on both sides of a join', () => {
  const r = newRace(leg);
  for (const car of r.traffic.slice(0, 20)) {
    for (const j of connections(leg)) {
      for (const m of [-144, -48, 0, 48, 144]) {
        const d = j.d + m,
          s = section(leg, d),
          x = trafficX(leg, car, d);
        if (x !== null) assert.ok(x >= s.left + 1 && x <= s.right - 1, j.road + ' ' + d + ' ' + x);
      }
      const a = trafficX(leg, car, j.d - 0.01),
        b = trafficX(leg, car, j.d);
      if (a !== null && b !== null) assert.ok(Math.abs(a - b) < 0.02);
    }
  }
});
