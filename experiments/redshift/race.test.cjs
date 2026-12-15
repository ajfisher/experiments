const { test } = require('node:test');
const assert = require('node:assert/strict');
const legs = require('./src/legs.js');
const { newRace, advance, elevation, bend, topSpeed, step } = require('./src/race.js');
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
    for (const points of [l.sections, l.elevations, l.bends]) {
      for (let i = 1; i < points.length; i++) assert.ok(points[i][0] > points[i - 1][0]);
    }
    for (let z = -10; z < l.length + 600; z++) {
      assert.ok(Math.abs(elevation(l, z) - elevation(l, z + 1)) < 0.12);
      assert.ok(Math.abs(bend(l, z) - bend(l, z + 1)) < 0.02);
    }
  }
  assert.equal(elevation(leg, 4750), 42);
  assert.ok(bend(leg, 3900) < -1);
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
