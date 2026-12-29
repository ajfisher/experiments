const { test } = require('node:test');
const assert = require('node:assert/strict');
const V = require('./src/village');
const Land = require('./src/land');
test('generations turn over within the capacity of the land and homes', () => {
  for (let kind = 0; kind < 3; kind++) {
    for (const seed of [1729, 0, 840065]) {
      const v = V.create(seed, kind);
      const start = v.built.length;
      let births = 0,
        deaths = 0,
        min = 100,
        max = 0,
        working = false,
        clash = false,
        previous;
      for (let i = 0; i < 60 * 200; i++) {
        V.step(v);
        const [time, note] = v.news[0];
        if (time === v.tick && note !== previous) {
          previous = note;
          if (note.includes('born')) births++;
          if (note.includes('passed')) deaths++;
        }
        const n = v.people.length;
        min = Math.min(n, min);
        max = Math.max(n, max);
        working ||= v.people.some((p) => p.withId && p.meeting === 1);
        clash ||= v.people.some((p) => p.withId && p.meeting === 2);
        assert.ok(n > 0 && n <= V.capacity(v));
        if (v.tick % 60) continue;
        assert.ok(v.food >= 0 && v.food <= 150);
        assert.equal(new Set(v.people.map((p) => p.first)).size, n);
        for (const p of v.people) {
          assert.ok(V.homes(v).some((h) => h.id === p.home));
          assert.ok(p.links.length <= 5 && p.links.every(([id]) => V.person(v, id)));
          assert.ok(v.built.includes(p.to) || p.to === v.project?.id);
          assert.ok(!p.withId || V.person(v, p.withId)?.withId === p.id);
        }
      }
      console.log(Land.kinds[kind], seed, { min, max, births, deaths, added: v.built.length - start });
      assert.ok(births > 12 && deaths > 12 && working && clash);
      assert.ok(v.built.length > start + 3 && V.fields(v).length > 3);
      assert.ok(v.people.every((p) => p.id > 21));
    }
  }
});

const Share = require('./src/share');
test('links preserve the next generation as well as the moment shared', async () => {
  const v = V.create();
  for (const steps of [0, 3, 15, 3600, 25000]) {
    for (let i = 0; i < steps; i++) V.step(v);
    v.people[0].wish = 2;
    const code = await Share.encode(v);
    console.log('Year', V.yearAt(v.tick), 'fragment characters', code.length);
    assert.match(code, /^#v1\.[\w-]+$/);
    assert.ok(code.length < 4000);
    const copy = await Share.decode(code);
    assert.equal(Share.pack(copy), Share.pack(v));
    for (let i = 0; i < 120; i++) {
      V.step(v);
      V.step(copy);
    }
    assert.equal(Share.pack(copy), Share.pack(v));
  }
});
test('reject damaged links and impossible destinations', async () => {
  await assert.rejects(Share.decode('#v1.X'));
  await assert.rejects(Share.decode('#v99.hello'));
  const v = V.create();
  v.people[0].to = 1000;
  assert.throws(() => Share.unpack(Share.pack(v)));
});
test('a preference changes choices and walking follows connected paths', () => {
  const a = V.create(25, 2),
    b = V.create(25, 2);
  const id = a.people[1].id;
  a.people[1].wish = 2;
  b.people[1].wish = 3;
  let changed = false;
  for (let i = 0; i < 120; i++) {
    V.step(a);
    V.step(b);
    const p = V.person(a, id);
    if (p.to !== V.person(b, id).to) changed = true;
    for (const q of a.people) {
      const start = V.position(a, q, a.tick),
        end = V.position(a, q, a.tick + 1);
      assert.ok(Math.hypot(end.x - start.x, end.z - start.z) < 2.5);
      assert.ok(Number.isFinite(start.y));
    }
  }
  assert.ok(changed);
});
test('geography determines capacity and the local trade', () => {
  const worlds = [0, 1, 2].map((kind) => V.create(872, kind));
  assert.deepEqual(worlds.map(V.capacity), [28, 28, 28]);
  for (const v of worlds) {
    v.built = v.map.sites.map((s) => s.id);
    v.project = null;
  }
  assert.deepEqual(worlds.map(V.capacity), [40, 35, 40]);
  assert.ok(worlds[2].people.some((p) => V.role(worlds[2], p) === 'Fisher'));
  assert.ok(worlds[0].people.some((p) => V.role(worlds[0], p) === 'Forester'));
});
test('conversation reflects an actual encounter and has no effect on later decisions', () => {
  const v = V.create();
  let meetings = 0;
  for (let i = 0; i < 120; i++) {
    V.step(v);
    for (const p of v.people) {
      if (!p.withId) {
        assert.equal(V.words(v, p), '');
        continue;
      }
      const state = v.rng;
      const partner = V.person(v, p.withId);
      assert.equal(p.to, partner.to);
      assert.ok(V.action(v, p).includes(V.first[partner.first]));
      assert.ok(V.words(v, p).length > 8);
      assert.equal(state, v.rng);
      meetings++;
    }
  }
  assert.ok(meetings > 0);
});
