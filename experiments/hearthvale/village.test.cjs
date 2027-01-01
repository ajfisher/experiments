const { test, afterEach } = require('node:test');

// Let the runner flush each completed result before starting the next
// synchronous simulation. Otherwise the guard only sees progress at the
// next asynchronous share round trip, which can be dozens of tests later.
afterEach(()=>new Promise(resolve=>setImmediate(resolve)));
const assert = require('node:assert/strict');
const V = require('./src/village');
const Land = require('./src/land');
test('generations turn over within the capacity of the land and homes', () => {
  for (let kind = 0; kind < 3; kind++) {
    for (const seed of [1729, 0, 840065]) {
      const v = V.create(seed, kind);
      const start = v.built.length, firstGeneration=v.people.length;
      let births = 0,
        deaths = 0,
        min = 100,
        max = 0,
        working = false,
        clash = false;
      for (let i = 0; i < V.yearLength * 200; i++) {
        V.step(v);
        for (const [time,note] of v.news) {
          if (time!==v.tick) break;
          if (note.includes('born')) births++;
          if (note.includes('passed')) deaths++;
        }
        const n = v.people.length;
        min = Math.min(n, min);
        max = Math.max(n, max);
        working ||= v.people.some((p) => p.withId && p.meeting === 1);
        clash ||= v.people.some((p) => p.withId && p.meeting === 2);
        assert.ok(n > 0 && n <= V.capacity(v));
        if (v.tick % V.yearLength) continue;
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
      assert.ok(v.people.every((p) => p.id > firstGeneration));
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
    assert.ok(code.length < (v.people.length<=48 ? 4000 : 7600));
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
test('Go to work schedules one ordinary trip after delivering a market basket',()=>{
  const v=V.create(1729,0);
  assert.equal(V.wishes[2],'Lend a hand');
  assert.equal(V.wishes[V.workWish],'Go to work');
  const worker=v.people.find(p=>p.job && p.age<50);
  Object.assign(worker,{to:0,from:worker.home,depart:0,arrive:0,until:2,withId:0,wish:V.workWish});
  v.baskets.push([worker.id,0]);
  const next=Share.unpack(Share.pack(v));
  const p=V.person(next,worker.id);
  assert.equal(p.wish,V.workWish);
  V.step(next);
  assert.equal(p.to,0);
  V.step(next);
  assert.equal(p.to,p.home);
  assert.equal(p.wish,V.workWish);
  const free=p.until;
  while(next.tick<free) V.step(next);
  assert.equal(p.to,p.job);
  assert.equal(p.from,p.home);
  assert.ok(p.arrive>next.tick);
  assert.equal(p.wish,0);
  assert.equal(next.baskets.some(([id])=>id===p.id),false);
});
test('encouragement lets neighbours fish or lead a dance without changing their trade', () => {
  for (let kind = 0; kind < 3; kind++) {
    const v = V.create(1729, kind);
    const [angler, host] = v.people.filter((p) => p.age >= 16 && p.age < 35 && !V.hasRod(v, p));
    angler.wish = V.wishes.indexOf('Go fishing');
    host.wish = V.wishes.indexOf('Start an impromptu celebration');
    let cast = false, danced = false;
    for (let i = 0; i < 600 && !(cast && danced); i++) {
      V.step(v);
      if (V.action(v, angler) === 'Casting a line') {
        assert.equal(angler.to, v.map.fishing);
        assert.notEqual(angler.job, v.map.fishing);
        cast = true;
      }
      if (V.action(v, host) !== 'Leading a dance on the green') continue;
      if (!v.people.some((p) => p !== host && V.attending(v, p))) continue;
      assert.equal(host.to, 0);
      assert.equal(Share.pack(Share.unpack(Share.pack(v))), Share.pack(v));
      danced = true;
    }
    assert.ok(cast && danced, 'Fishing and dancing in ' + Land.kinds[kind]);
  }
});
test('geography determines capacity and the local trade', () => {
  const worlds = [0, 1, 2].map((kind) => V.create(872, kind));
  for (const v of worlds) assert.equal(V.capacity(v),Math.min(4*V.homes(v).length,[35,29,32][v.map.kind]));
  for (const v of worlds) {
    v.built = v.map.sites.map((s) => s.id);
    v.project = null;
  }
  assert.deepEqual(worlds.map(V.capacity), [100, 87, 96]);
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

test('families, infants, gatherings and graves survive a shared snapshot', () => {
  const v = V.create();
  assert.equal(V.person(v, 1).partner, 8);
  assert.deepEqual(V.person(v, 15).parents, [1, 8]);
  const events = new Set();
  let visits = 0,
    infants = 0;
  for (let t = 0; t < 30000; t++) {
    V.step(v);
    for (const p of v.people) {
      if (p.age < 3) {
        infants++;
        assert.equal(p.to, p.home);
        assert.equal(p.from, p.home);
        assert.equal(p.withId, 0);
        assert.equal(p.job, 0);
      }
      if (p.partner) assert.equal(V.person(v, p.partner).partner, p.id);
      if (V.action(v, p).startsWith('Paying respects')) visits++;
    }
    if (v.gathering && v.people.filter((p) => V.attending(v, p)).length >= 3) {
      const event = v.gathering[0];
      if (!events.has(event)) {
        assert.equal(Share.pack(Share.unpack(Share.pack(v))), Share.pack(v));
        events.add(event);
      }
    }
  }
  assert.equal(v.graves.length, 24);
  assert.equal(new Set(v.graves.map((g) => g.id)).size, 24);
  assert.ok(v.built.includes(v.map.annex));
  for (const g of v.graves) assert.equal(V.graveAt(v,V.stone(v,g)),g);
  assert.ok(v.graves.filter(g=>V.epitaph(v,g).includes('good listener')).length<=2);
  assert.ok(visits && infants);
  for (const kind of ['Celebrating the wedding of', 'Welcoming', 'Remembering', 'Feasting with'])
    assert.ok(events.has(kind), kind);
});
test('the family view includes recorded relatives once across generations', () => {
  const v = V.create();
  const tree = V.familyTree(v, V.relative(v, 22));
  assert.ok(tree.length >= 3);
  const ids = tree.flat().map((n) => n.p.id);
  assert.equal(ids.length, new Set(ids).size);
  assert.ok(ids.includes(10));
});
test('large family trees group siblings and keep partners alongside their own branch',()=>{
  const v=V.create();
  const person=(id,parents=[],partner=0)=>({id,parents,partner});
  v.people=[person(1),person(2,[1],3),person(3,[],2),person(4,[1],5),person(5,[],4)];
  for(let i=0;i<48;i++) v.people.push(person(100+i,i%2?[3,2]:[4,5]));
  const rows=V.familyTree(v,v.people[0]);
  assert.deepEqual(rows.map(row=>row.length),[1,4,48]);
  const parents=rows[1].map(n=>n.p.id);
  assert.equal(Math.abs(parents.indexOf(2)-parents.indexOf(3)),1);
  assert.equal(Math.abs(parents.indexOf(4)-parents.indexOf(5)),1);
  const families=rows[2].map(n=>n.p.parents.join());
  assert.notEqual(families[0],families[24]);
  assert.equal(new Set(families.slice(0,24)).size,1);
  assert.equal(new Set(families.slice(24)).size,1);
});
test('personal wardrobes stay stable across roles, names and saved villages', () => {
  const v = V.create();
  const looks = v.people.map(V.wardrobe);
  assert.deepEqual(Share.unpack(Share.pack(v)).people.map(V.wardrobe), looks);
  for (const p of v.people) {
    assert.deepEqual(V.wardrobe({ ...p, first: 1, job: 0 }), V.wardrobe(p));
    assert.notEqual(V.wardrobe({ ...p, age: 17 }).collar, 3);
  }
  assert.equal(new Set(looks.map((l) => l.cut)).size, 6);
  assert.ok(new Set(looks.map((l) => l.swatch)).size > 8);
});

test('cottages weather independently and pass improvements to the next household', () => {
  const v = V.create();
  const homes = V.homes(v);
  assert.equal(new Set(homes.slice(0, 5).map((s) => s.style)).size, 5);
  const h = homes[0];
  const house = v.houses[h.id];
  const former = V.person(v, house.keeper);
  const first = house.improved;
  assert.equal(first, 1 << former.trait);
  assert.equal(V.weathering(v, h), 0);
  v.tick = 3000;
  assert.ok(new Set(homes.map((s) => V.weathering(v, s))).size > 1);
  former.home = homes[1].id;
  V.tendHouses(v);
  assert.notEqual(former.id, house.keeper);
  assert.equal(house.changed, 3000);
  assert.ok(house.improved & first);
  assert.notEqual(house.improved, first);
  const improved = house.improved;
  V.tendHouses(v);
  assert.equal(house.improved, improved);
  const world = V.create(3);
  for (let t = 0; t < 18000; t++) V.step(world);
  const record = JSON.parse(Share.pack(world));
  assert.ok(Object.values(world.houses).some((s) => s.built > 0));
  assert.deepEqual(Share.unpack(JSON.stringify(record)).houses, world.houses);
  // Pre-history saves cannot describe an election without its ballots.
  while (world.poll) V.step(world);
  const prior = Share.unpack(JSON.stringify(JSON.parse(Share.pack(world)).slice(0, 13)));
  assert.equal(prior.map.revision, world.map.revision);
  assert.equal(Object.keys(prior.houses).length, V.homes(prior).length);
  record[13][0][2] = 1<<V.additions.length;
  assert.throws(() => Share.unpack(JSON.stringify(record)));
});

test('successive keepers choose distinct improvements and preserve signed deeds',()=>{
  const features=new Set(), collections=new Set();
  for (let seed=10;seed<18;seed++) {
    const v=V.create(seed,0);
    const houses=V.homes(v);
    for (let i=0;i<7;i++) {
      for(const p of v.people) p.home=houses[(houses.findIndex(h=>h.id===p.home)+1)%houses.length].id;
      V.tendHouses(v);
    }
    for(const h of Object.values(v.houses)) {
      collections.add(h.improved);
      assert.equal(h.deeds.length,5);
      assert.equal(h.deeds.reduce((mask,d)=>mask|(1<<d[0]),0),h.improved);
      h.deeds.forEach(d=>features.add(d[0]));
    }
    assert.deepEqual(Share.unpack(Share.pack(v)).houses,v.houses);
  }
  assert.equal(features.size,V.additions.length);
  assert.ok(collections.size>10);
});

test('original saves restore founder families, keep infants indoors and preserve plot IDs', () => {
  const v = V.create();
  const a = JSON.parse(Share.pack(v)).slice(0, 10);
  a[6] = a[6].filter((id) => id < v.map.yard);
  a[8] = a[8].map((e) => e.slice(0, 3));
  a[9] = a[9].map((row) => row.slice(0, 17));
  a[9][14][3] = 0;
  const copy = Share.unpack(JSON.stringify(a));
  const baby = V.person(copy, 15);
  assert.equal(baby.home, baby.to);
  assert.deepEqual(baby.parents, [1, 8]);
  assert.equal(copy.map.sites[copy.map.wild].type, 'Woodland');
  assert.ok(copy.built.includes(copy.map.yard));
});

test('different street plans keep homes, workplaces and all routes above water', () => {
  const patterns = new Set();
  const shores = [new Set(), new Set(), new Set()];
  const layouts = [new Set(), new Set(), new Set()];
  for (let seed = 0; seed < 100; seed++)
    for (let kind = 0; kind <= 2; kind++) {
      const map = Land.make(seed, kind);
      const styles = map.sites.filter((s) => s.type === 'Cottage').map((s) => s.style);
      assert.equal(new Set(styles).size, 18);
      assert.ok(styles.slice(0,18).every((style, i) => style !== styles[i - 1]));
      patterns.add(map.pattern);
      shores[kind].add(map.waterside);
      layouts[kind].add(map.pattern);
      if (kind === 1) assert.equal(map.sites[map.wild].type, 'Quarry');
      for (const s of map.sites) {
        if (s.id !== map.wild && s.id !== map.fishing)
          assert.ok(map.level(s.x, s.z) > 0, 'submerged ' + s.label + ' seed ' + seed + ' kind ' + kind);
        const route = map.routes[0][s.id];
        assert.ok(Number.isFinite(route.length));
        for (let i = 1; i < route.path.length; i++) {
          const a = route.path[i - 1],
            b = route.path[i];
          for (let j = 0; j <= 20; j++) {
            const x = a.x + ((b.x - a.x) * j) / 20,
              z = a.z + ((b.z - a.z) * j) / 20;
            assert.ok(
              map.ground(x, z) > 0.01,
              'submerged path to ' + s.label + ' seed ' + seed + ' kind ' + kind,
            );
          }
        }
      }
    }
  assert.equal(patterns.size, 8);
  assert.deepEqual(shores.map((s) => s.size), [4, 4, 4]);
  assert.deepEqual(layouts.map((s) => s.size), [8, 8, 8]);
  // A legacy household must originate from the legacy plot arrangement.
  const old = JSON.parse(Share.pack(V.create(19, 1, 0))).slice(0, 12);
  const prior = V.create(19, 1, 1);
  assert.deepEqual(Share.unpack(Share.pack(prior)).map.sites, prior.map.sites);
  const village = Share.unpack(JSON.stringify(old));
  assert.equal(village.map.sites[village.map.wild].type, 'Woodland');
  assert.equal(village.map.revision, 0);
  assert.equal(Share.unpack(Share.pack(village)).map.revision, 0);
});

test('funeral guests stand clear of the graves and the neighbouring row', () => {
  const v = V.create();
  // Exercise a full row even when relatives live too far apart to
  // arrive together within a randomly generated funeral.
  const guests=v.people.slice(0,6);
  v.tick=30;
  for (const grave of v.graves) {
    const dest=V.stone(v,grave);
    v.gathering=['Remembering',grave.id,dest,40,guests.map(p=>p.id)];
    for(const p of guests) Object.assign(p,{from:0,to:dest,depart:0,arrive:28,until:40});
    const crowd=v.people.filter(p=>V.attending(v,p));
    assert.equal(crowd.length,6);
    const positions = crowd.map((p) => V.position(v, p, v.tick));
    for (const a of positions) {
      for (const g of v.graves) {
        const s = v.map.sites[V.stone(v, g)];
        assert.ok(Math.hypot(a.x - s.x, a.z - s.z) > 0.48);
      }
      for (const b of positions) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.4);
    }
  }
});

test('new births have two recorded parents of similar ages', () => {
  for (let kind = 0; kind < 3; kind++) {
    const v = V.create(1729, kind);
    let count = 0;
    for (let i = 0; i < 60000; i++) {
      V.step(v);
      const baby = v.people.at(-1);
      if (baby.age !== 0 || baby.depart !== v.tick || baby.until !== v.tick + 4) continue;
      count++;
      assert.equal(baby.parents.length, 2);
      const [a, b] = baby.parents.map((id) => V.person(v, id));
      assert.equal(a.partner, b.id);
      assert.ok(Math.abs(a.age - b.age) <= 10 && [a, b].every((p) => p.age >= 20 && p.age <= 43));
    }
    console.log('Births with two parents', kind, count);
    assert.ok(count > 0);
  }
});

test('fishers take their lines to a dry platform over water in every landscape', () => {
  for (let kind = 0; kind < 3; kind++) {
    const v = V.create(1729, kind);
    const worker = v.people.find((p) => p.job === v.map.fishing);
    assert.equal(V.role(v, worker), 'Fisher');
    // A visit can also be a net trip or a conversation on the pier.
    let trips = 0;
    for (let i = 0; i < 4*V.yearLength; i++) {
      V.step(v);
      if (V.action(v, worker) === 'Casting a line') {
        const { x, y, z } = V.position(v, worker, v.tick);
        assert.ok(y > 0.65 && v.map.river(x, z) < 0);
        trips++;
      }
    }
    assert.ok(trips);
  }
});

test('seasonal fieldwork goes through the gate and a catch feeds the village once', () => {
  const v = V.create();
  const farmer = v.people.find(p => V.role(v, p) === 'Farmer');
  const field = v.map.sites[farmer.job];
  Object.assign(farmer, { to: field.id, arrive: 0, until: 6 });
  const gate = v.map.points[field.door];
  const row = V.position(v, farmer, 3);
  assert.ok(Math.hypot(row.x - field.x, row.z - field.z) < 2);
  const out = V.position(v, farmer, 6);
  assert.ok(Math.hypot(out.x - gate.x, out.z - gate.z) < 0.4);
  const tasks = new Set();
  for (v.tick = 0; v.tick < V.yearLength; v.tick += V.quarter) {
    farmer.arrive = v.tick;
    farmer.until = v.tick + 8;
    assert.ok(V.position(v, farmer, v.tick + 0.5).moving);
    const task = V.position(v, farmer, v.tick + 4);
    assert.equal(task.work, V.seasonAt(v.tick));
    assert.equal(task.moving, false);
    assert.ok(V.position(v, farmer, v.tick + 7.5).moving);
    tasks.add(V.action(v, farmer));
  }
  assert.equal(tasks.size, 4);
  const a = V.create(), b = V.create();
  for (const world of [a,b]) {
    const p = world.people[0];
    Object.assign(p, { to: world.map.fishing, wish: 4, arrive: 0, until: 3, withId: 0 });
    if ((world.map.seed + p.id) % 3 === 0) p.until = 4, p.arrive = 1;
    if (world === b) p.until++;
  }
  while (a.tick < a.people[0].until - 1) { V.step(a); V.step(b); }
  assert.equal(V.action(a, a.people[0]), 'Landing a fish');
  assert.ok(Math.abs(a.food - b.food - 0.3) < 1e-6);
});

test('rest opens the cottage at both crossings and closes it while inside', () => {
  const v = V.create(), p = v.people[0];
  Object.assign(p, { to: p.home, arrive: 3, until: 8, withId: 0 });
  assert.equal(V.threshold(v, p, 2), null);
  assert.equal(V.threshold(v, p, 3.4).open, 1);
  assert.ok(V.threshold(v, p, 3.4).entering);
  assert.ok(V.threshold(v, p, 5).inside);
  assert.equal(V.threshold(v, p, 5).open, 0);
  assert.equal(V.threshold(v, p, 7.6).open, 1);
  assert.equal(V.threshold(v, p, 7.6).entering, false);
  p.withId = 2;
  assert.equal(V.threshold(v, p, 5), null);
});

test('a traveller calls at the inn without taking a cottage or a place on the roll', () => {
  const v = V.create();
  assert.equal(V.visitor(v), null);
  for (let i = 0; i < 14; i++) V.step(v);
  assert.equal(v.people.length, 21);
  const p = V.visitor(v);
  assert.equal(p.inn.type, 'The Stag Inn');
  assert.equal(V.visitor(Share.unpack(Share.pack(v))).id, p.id);
  assert.ok(v.news.some(e => e[3] === p.inn.id && e[1].includes(V.name(p))));
  while (v.tick < 35) V.step(v);
  assert.equal(V.visitor(v), null);
});

test('specialists move into the new workshops as the town grows', () => {
  const v = V.create();
  const jobs = new Set();
  for (let i = 0; i < 18000; i++) {
    V.step(v);
    for (const p of v.people) if (p.job && p.to === p.job && p.arrive <= v.tick) jobs.add(V.action(v, p));
  }
  assert.ok(jobs.has('Stirring the malt'));
  assert.ok(jobs.has('Watching the flock'));
  assert.equal(Share.pack(Share.unpack(Share.pack(v))), Share.pack(v));
});

test('both partners face each other for vows before the wedding dance', () => {
  const v = V.create();
  for (let i = 0; i < 15000; i++) {
    V.step(v);
    if (!V.vows(v)) continue;
    const couple = v.people.filter(p => V.newlywed(v, p) && V.attending(v, p) && v.tick > p.arrive);
    if (couple.length !== 2) continue;
    const [a, b] = couple.map(p => V.position(v, p, v.tick));
    assert.ok(a.x * b.x < 0 && Math.abs(a.z - b.z) < 0.001);
    assert.equal(V.action(v, couple[0]), 'Exchanging vows');
    while (V.vows(v)) V.step(v);
    assert.ok(couple.every(p => V.newlywed(v, p) && V.attending(v, p)));
    return;
  }
  assert.fail('Expected a wedding');
});

test('the chronicle turns recorded harvests and visits into linked history', () => {
  const v = V.create();
  while (v.tick < 2*V.quarter) V.step(v);
  const harvest = v.news.find(e => e[1].includes('harvest brought'));
  const guest = v.news.find(e => e[1].includes('took a room'));
  assert.match(V.story(harvest)[1], /measures of food/);
  assert.ok(V.story(harvest)[1].includes(harvest[1].match(/\d+/)[0]));
  assert.deepEqual(V.story(guest).slice(2), guest.slice(2));
  assert.ok(V.story(guest)[1].includes('The Stag Inn'));
});

test('50 villagers pave a lasting town square and move the existing traders north',()=>{
  for (const kind of [0,1,2]) {
    const v=V.create(1729,kind);
    const product=v.map.stalls[2].product;
    while (v.people.length<50 && v.tick<30000) {
      assert.equal(v.map.sites[0].label,'Market green');
      V.step(v);
    }
    const opening=v.tick;
    assert.equal(v.map.square,opening);
    assert.equal(v.map.sites[0].label,'Town square');
    assert.equal(v.news[0][3],0);
    assert.match(v.news[0][1],/paved the Town square/);
    assert.equal(v.map.stalls[2].product,product);
    assert.ok(v.map.stalls.slice(0,2).every(s=>s.z<-2.5 && Math.abs(s.x)>1.6));
    const data=Share.pack(v), copy=Share.unpack(data);
    assert.equal(Share.pack(copy),data);
    assert.deepEqual(copy.map.stalls,v.map.stalls);
    V.step(copy);
    assert.equal(copy.map.square,opening);
    assert.equal(copy.news.filter(n=>n[1].includes('paved')).length,1);
    const old=JSON.parse(data);
    old[15][4]=opening+1;
    assert.throws(()=>Share.unpack(JSON.stringify(old)),/Invalid village/);
    old[15].pop();
    const legacy=Share.unpack(JSON.stringify(old));
    V.step(legacy);
    assert.equal(legacy.map.square,opening+1);
  }
});

test('market deliveries replenish the stalls and neighbours bring purchases home', () => {
  const v = V.create();
  let replenished = false, delivered = false, saved = false;
  for (let i = 0; i < 360; i++) {
    const stock = [...v.stock], orders = [...v.baskets];
    V.step(v);
    if (v.stock.some((n, i) => n > stock[i])) replenished = true;
    assert.ok(v.stock.every(n => n >= 0 && n <= 12));
    if (orders.some(([id]) => {
      const p = V.person(v, id);
      return p && p.to === p.home && p.arrive === v.tick && !v.baskets.some(([q]) => q === id);
    })) delivered = true;
    if (!saved && v.baskets.length) {
      assert.equal(Share.pack(Share.unpack(Share.pack(v))), Share.pack(v));
      saved = true;
    }
  }
  assert.ok(replenished && delivered && saved);
  const data = JSON.parse(Share.pack(v));
  data[14][0][0] = -1;
  assert.throws(() => Share.unpack(JSON.stringify(data)));
});

test('conversation pairs a seller and a shopper and follows the seasons in the fields', () => {
  const v = V.create(), [a, b] = v.people;
  const field = V.fields(v)[0].id;
  Object.assign(a, { to: 0, from: field, withId: b.id, meeting: 0 });
  Object.assign(b, { to: 0, from: b.home, withId: a.id, meeting: 0 });
  assert.match(V.words(v, a), /Field/);
  assert.match(V.words(v, b), /basket/);
  const lines = new Set();
  for (const tick of [0, V.quarter, 2*V.quarter, 3*V.quarter]) {
    for (const p of [a,b]) Object.assign(p, { to: field, arrive: tick, meeting: 1 });
    lines.add(V.words(v, a));
    assert.notEqual(V.words(v, a), V.words(v, b));
  }
  assert.equal(lines.size, 4);
});

test('cottage catalogue deals eighteen designs across the landscapes', () => {
  const seen = new Set();
  for (let seed = 0; seed < 60; seed++) {
    const village = V.create(seed, seed % 3);
    V.homes(village).forEach(s => seen.add(s.style));
    assert.equal(new Set(V.homes(village).map(s => s.style)).size, V.homes(village).length);
  }
  assert.equal(seen.size, 18);
});

test('siblings share one family branch regardless of parent order', () => {
  const rows = [[{p:{id:1,partner:2,parents:[]}},{p:{id:2,partner:1,parents:[]}}],
    [{p:{id:3,parents:[1,2]}},{p:{id:4,parents:[2,1]}},{p:{id:5,parents:[2,9]}}]];
  assert.deepEqual(V.branchesOf(rows), { couples:[[1,2]], families:[
    {parents:[1,2],children:[3,4]}, {parents:[2],children:[5]},
  ] });
});

test('a late partner delays the whole procession, including after a reload',()=>{
  const v=V.create();
  // Keep the fixture clear of the new-year mortality roll.
  while(v.tick<20000 && !(V.weddingPhase(v)==='Gathering' && V.green(v).age===0 && v.tick%V.yearLength<V.yearLength-75)) V.step(v);
  assert.ok(v.tick<20000);
  const couple=v.people.filter(p=>V.newlywed(v,p));
  assert.equal(couple.length,2);
  const [late]=couple;
  const spectator=v.people.find(p=>v.gathering[4].includes(p.id) && !V.newlywed(v,p));
  spectator.arrive=v.tick+42;
  spectator.until=spectator.arrive+10;
  while(late.to!==0 && V.green(v).left>35) V.step(v);
  late.arrive=v.gathering[3]-28;
  while(v.tick<late.arrive) {
    assert.equal(V.weddingPhase(v),'Gathering');
    assert.equal(V.danceStep(v,late,v.tick),null);
    V.step(v);
  }
  const copy=Share.unpack(Share.pack(v));
  for (let i=0;i<60 && V.weddingPhase(copy)==='Gathering';i++) V.step(copy);
  assert.equal(V.weddingPhase(copy),'Procession');
  const start=V.position(copy,V.person(copy,late.id),copy.tick);
  assert.ok(!V.attending(copy,V.person(copy,spectator.id)));
  assert.ok(copy.people.filter(p=>V.newlywed(copy,p)).every(p=>V.attending(copy,p)));
  for(let i=0;i<5;i++) V.step(copy);
  assert.equal(V.weddingPhase(copy),'Wedding vows');
  assert.ok(V.position(copy,V.person(copy,late.id),copy.tick).z<start.z-1.8);
});
test('the market clears for a procession, wedding vows, dancing and supper', () => {
  const v = V.create(), phases = new Set();
  for (let i=0; i<20000; i++) {
    V.step(v);
    const phase = V.weddingPhase(v);
    if (!phase) continue;
    assert.ok(v.gathering[4].length > 6);
    if (!phases.has(phase)) {
      phases.add(phase);
      assert.equal(Share.pack(Share.unpack(Share.pack(v))), Share.pack(v));
    }
    if (phase === 'Wedding supper') break;
  }
  assert.deepEqual([...phases],['Gathering','Procession','Wedding vows','Wedding dance','Wedding supper']);
});

test('specialist market stalls have local produce and associated errands', () => {
  const types = new Set();
  for (const [seed, kind] of [[0,0],[1,0],[2,0],[4,1],[5,2]]) {
    const v = V.create(seed, kind);
    types.add(v.map.stalls[2].product);
    const p = v.people[0];
    Object.assign(p, {to:0, arrive:-p.id, withId:0});
    assert.ok(V.marketTask(v,p));
  }
  assert.equal(types.size, 5);
});

test('a farrier works the paddock and riders return the saddle horse after a shared trip', () => {
  const v = V.create();
  let shod = false, returned = false, rider;
  for (let i=0; i<32000; i++) {
    V.step(v);
    shod ||= v.people.some(p => V.smithing(v,p));
    if (v.ride && !rider) {
      rider = V.person(v,v.ride[0]);
      assert.ok(V.mounted(v,rider));
      assert.deepEqual([rider.depart,rider.depart+1,rider.depart+2,rider.arrive-1,rider.arrive].map(t=>V.saddle(v,rider,t)),[0,0.5,1,0.5,0]);
      const a=V.position(v,rider,rider.depart), b=V.position(v,rider,rider.depart+2);
      assert.ok(V.mountPose(0.3).plant>0.8 && V.mountPose(0.3).rise===0);
      assert.ok(V.mountPose(0.68).rise===1 && V.mountPose(0.68).swing>0.8);
      assert.ok(Math.abs(V.mountPose(1).side)<1e-9);
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<0.01);
      assert.equal(Share.pack(Share.unpack(Share.pack(v))),Share.pack(v));
    }
    if (rider && !v.ride && rider.to === v.map.stables) returned = true;
    if (returned && shod) break;
  }
  assert.ok(returned && shod);
});

test('two landmarks host picnics and country walks in each landscape', () => {
  for (let kind=0;kind<3;kind++) {
    const v=V.create(17,kind), p=v.people[0];
    assert.equal(new Set(v.map.walks.map(i=>v.map.sites[i].label)).size,2);
    p.wish=6;
    for(let i=0;i<600 && !V.action(v,p).includes('Picnicking');i++) V.step(v);
    assert.ok(v.map.walks.includes(p.to));
    assert.ok(V.meal(v,p));
    assert.equal(Share.pack(Share.unpack(Share.pack(v))),Share.pack(v));
  }
});

test('the chapel grows with the village and keeps its tower on restoration', () => {
  const v=V.create(), stages=new Set([V.parish(v)]);
  for(let i=0;i<27000 && stages.size<3;i++) { V.step(v); stages.add(V.parish(v)); }
  assert.deepEqual([...stages],[0,1,2]);
  assert.equal(V.parish(Share.unpack(Share.pack(v))),2);
});

test('fishers set nets on open water, haul them and come back to the pier', () => {
  for (let kind=0; kind<3; kind++) {
    const v=V.create(1729,kind), p=v.people.find(p=>p.job===v.map.fishing);
    const actions=new Set();
    for (let i=0;i<600;i++) {
      V.step(v);
      const trip=V.afloat(v,p,v.tick);
      if (!trip) continue;
      assert.ok(v.map.river(trip.x,trip.z)<0);
      actions.add(trip.action);
      if (actions.size===4) break;
    }
    assert.equal(actions.size,4);
  }
});

test('walkers keep to opposite sides and clustered arrivals give each other room', () => {
  const v = V.create();
  const crowd = Array.from({length: 6}, (_,i) => ({x: 1, z: 1, moving: i%2 === 1}));
  V.separate(crowd);
  for (const a of crowd) for (const b of crowd)
    if (a !== b) assert.ok(Math.hypot(a.x-b.x,a.z-b.z) > 0.42);
  const p = {...v.people[0], depart:0, arrive:10, from:0, to:v.map.yard};
  const a = V.position(v,p,5), b = V.position(v,{...p, from:p.to,to:p.from},5);
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z) > 0.48);
});

test('memorials have distinct inscriptions that survive sharing', () => {
  const v = V.create();
  for (let i=0; i<21000; i++) V.step(v);
  const lines = v.graves.map(g=>V.epitaph(v,g));
  assert.ok(new Set(lines).size >= 6);
  const copy = Share.unpack(Share.pack(v));
  assert.deepEqual(copy.graves.map(g=>V.epitaph(copy,g)),lines);
});

test('the inn table and every stool rest on their terrace in all landscapes', () => {
  for (let seed=0;seed<36;seed++) for (let kind=0;kind<3;kind++) {
    const m=Land.make(seed,kind), s=m.sites.find(s=>s.type==='The Stag Inn');
    for (const [x,z] of [[1.02,2],[1.58,2],[0.46,2],[1.02,2.56],[1.02,1.44]]) {
      const a = s.x+x*Math.cos(s.angle)+z*Math.sin(s.angle);
      const b = s.z-x*Math.sin(s.angle)+z*Math.cos(s.angle);
      assert.equal(m.level(a,b),m.ground(s.x,s.z));
    }
  }
});

test('fitted plots leave lanes and bridge landings clear and keep walkers outside walls', () => {
  for (let seed=0;seed<100;seed++) for (let kind=0;kind<3;kind++) {
    const m=Land.make(seed,kind);
    for (const s of m.sites.filter(s=>s.type==='Field')) {
      const rails=m.rails.filter(b=>b.id===s.id);
      assert.equal(rails.length,5);
      for (const [a,b] of m.edges) {
        const road=Land.strip(m.points[a],m.points[b],0.22);
        assert.ok(rails.every(f=>!Land.overlaps(f,road)),[seed,kind,s.id,a,b].join('/'));
      }
      const gate=Land.strip(m.points[s.door],s,0.4);
      assert.ok(rails.every(f=>!Land.overlaps(f,gate)));
    }
    for (const id of [m.yard,m.annex]) {
      const yard=Land.box(m.sites[id],2.52,2.35);
      for (const wall of m.footprints) {
        const s=m.sites[wall.id];
        const roof=s.terrace ? wall : Land.box(s,Math.max(wall.rx+0.33,1.61),Math.max(wall.rz+0.42,1.76));
        assert.ok(!Land.overlaps(roof,yard),[seed,kind,id,s.id].join('/'));
      }
      for (const s of m.sites.filter(s=>s.type==='Field'))
        assert.ok(!Land.overlaps(Land.box(s,2.91,2.64),yard),[seed,kind,id,s.id].join('/'));
    }
    const lanes=m.edges.map(([a,b])=>Land.strip(m.points[a],m.points[b],0.14));
    for (const wall of m.footprints) {
      for (const b of [...m.footprints,...m.bridgeLandings,...lanes])
        if (wall!==b) assert.ok(!Land.overlaps(wall,b), [seed,kind,wall.id,b.id].join('/'));
      const p={x:wall.x,z:wall.z};
      Land.keepClear(p,[wall]);
      assert.ok(!Land.overlaps(wall, Land.box(p,0.1,0.1)));
    }
  }
});

test('weather varies the harvest and cost of winter without altering the save stream', () => {
  const v=V.create(33,1), years=Array.from({length:60},(_,i)=>V.weather(v,i*V.yearLength));
  for (const season of ['summer','winter']) assert.equal(new Set(years.map(w=>w[season])).size,3);
  const delta=[];
  for (const tick of [V.quarter,2*V.quarter,3*V.quarter]) {
    const a=V.create(4), b=V.create(4);
    a.tick=b.tick=tick-1;
    b.map.seed=12345678;
    V.step(a); V.step(b);
    delta.push(Math.sign(a.food-b.food));
    assert.deepEqual(V.weather(a),V.weather(Share.unpack(Share.pack(a))));
  }
  assert.equal(delta[0],delta[1]);
  assert.ok(delta.every(Boolean));
});

test('children meet for a game on the green, run in pairs and go home again', () => {
  const v=V.create();
  for(let i=0;i<1800;i++){
    V.step(v);
    const child=v.people.find(p=>V.playmate(v,p));
    if (!child) continue;
    const friend=V.playmate(v,child);
    assert.match(V.action(v,child),/Playing chase/);
    const [a,b]=[child,friend].map(p=>V.position(v,p,v.tick+2));
    assert.ok(a.moving && b.moving && Math.hypot(a.x-b.x,a.z-b.z)>1);
    assert.ok([child,friend].some(p=>V.words(v,p).includes('Catch')));
    const id=child.id, copy=Share.unpack(Share.pack(v));
    assert.equal(V.playmate(copy,V.person(copy,id)).id,friend.id);
    for(let j=0;j<8;j++) V.step(v);
    assert.ok(!V.playmate(v,child));
    return;
  }
  assert.fail('No playmates met');
});

test('prosperity opens a shared row and lost households leave reusable grain stores', () => {
  const v=V.create(), seen=new Set();
  let arrivals=0, departures=0, peak=0;
  for (let i=0;i<60000;i++) {
    V.step(v);
    if(v.tick%V.quarter) continue;
    peak=Math.max(peak,v.people.length);
    for(const s of V.homes(v)) {
      if (s.earliest) assert.ok(s.earliest<=V.yearAt(v.tick));
      const state=V.vacancy(v,s);
      if (state && !seen.has(state)) {
        seen.add(state);
        const copy=Share.unpack(Share.pack(v));
        assert.equal(V.vacancy(copy,s),state);
      }
      if(state) assert.ok(!v.people.some(p=>p.home===s.id));
    }
    for (const [t,text] of v.news) if(t===v.tick) {
      arrivals+=Number(text.includes('settled at'));
      departures+=Number(text.includes('left to find work'));
    }
  }
  assert.ok(arrivals && departures && peak>40);
  assert.deepEqual([...seen],['Vacant','Boarded up','Grain store']);
  const [a,b]=v.map.terracePlots.map(id=>v.map.sites[id]);
  assert.notEqual(a.door,b.door);
  assert.equal(v.map.level(a.x,a.z),v.map.level(b.x,b.z));
  assert.ok(v.built.includes(b.id));
});

test('harvest feasts seat the village with space for aisles and staged market changes',()=>{
  const v=V.create();
  while(v.tick<9000 && !(v.gathering?.[0]==='Feasting with' && v.gathering[4].length>15)) V.step(v);
  const ids=v.gathering[4], end=v.gathering[3];
  assert.ok(ids.length>15);
  const spaces=[];
  for (let left=34;left>0;left-=0.25) {
    const layout=V.green(v,end-left);
    assert.ok(!layout.cover || !layout.market);
    spaces.push(layout);
  }
  assert.ok(spaces.some(s=>s.market>0 && s.market<1));
  assert.ok(spaces.some(s=>s.cover>0 && s.cover<1));
  const layout=V.green(v,end-10);
  assert.ok(layout.dining);
  const seats=ids.map((_,i)=>V.chairAt(layout,i));
  for(const a of seats){
    for(const z of layout.tables) assert.ok(Math.abs(z-a.z)>0.59);
    for(const b of seats) if(a!==b) assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>0.5);
  }
  assert.equal(Share.pack(Share.unpack(Share.pack(v))),Share.pack(v));
});

test('the walk from the eastern landmark reaches the aisle past the pasture fence',()=>{
  for(const kind of [0,1,2]) {
    const v=V.create(33,kind), {map}=v;
    const [a,b]=v.people.filter(p=>p.partner).slice(0,2);
    a.partner=b.id; b.partner=a.id;
    const from=map.walks[1], route=map.routes[from][0];
    const rails=map.rails.filter(r=>['Field','Pasture'].includes(map.sites[r.id].type));
    for(let i=1;i<route.path.length;i++)
      assert.ok(rails.every(r=>!Land.crosses(route.path[i-1],route.path[i],r,0.25)));
    Object.assign(a,{from,to:0,depart:0,arrive:11,until:50});
    Object.assign(b,{from:b.home,to:0,depart:0,arrive:5,until:50});
    v.gathering=['Celebrating the wedding of',a.id,0,50,[a.id,b.id]];
    const tracks=new Map(), avoid=q=>Land.keepClear(q,rails);
    for(let frame=0;frame<27*12;frame++) {
      const t=frame/12;
      v.tick=Math.floor(t);
      const pair=[a,b].map(p=>({...V.position(v,p,t),p,radius:0.25,previous:tracks.get(p.id)}));
      pair.forEach(avoid);
      V.steer(pair,avoid,rails,t);
      for(const q of pair) {
        const prev=q.previous;
        if (!q.walk && prev) Land.detour(q,prev,rails);
        const next=q.walk || V.advanceWalk(q,prev,t);
        if (prev) assert.ok(Math.hypot(next.x-prev.x,next.z-prev.z)<0.22,'continuous approach');
        tracks.set(q.p.id,next);
        if (t>=15 && t<16) assert.ok(Math.hypot(next.x,next.z-2.35)<0.4);
        if (V.vows(v)) assert.ok(Math.hypot(next.x,next.z-0.22)<0.35);
      }
      if (V.vows(v)) assert.ok(pair[0].x*pair[1].x<0);
    }
  }
});

test('spectators give way on the actual step and keep their new position',()=>{
  const mover={x:1,z:0,previous:{x:-0.55,z:0,t:0},moving:true,priority:true};
  const guest={x:0,z:0,previous:{x:0,z:0,t:0},spectator:true};
  V.steer([mover,guest],()=>{},[],0.08);
  assert.ok(guest.x>0.1 && guest.x-mover.x>=0.49);
  const room=guest.x;
  const settled={x:0,z:0,previous:guest.walk,spectator:true};
  V.steer([settled],()=>{},[],0.16);
  assert.equal(settled.x,room);
});

test('uninvited traffic stays outside weddings and elections even on a change of road',()=>{
  const v=V.create(), m=v.map;
  const p=v.people.find(p=>p.age>=18);
  const trips=m.sites.filter(s=>s.id && s.door && m.routes[0][s.id].length>6);
  const from=trips[0].id, to=trips.find(s=>m.routes[from][s.id].path.includes(m.points[0])).id;
  for(const election of [false,true]) {
    v.poll=election ? {papers:[],candidates:[]} : null;
    v.gathering=[election ? 'Mayoral election' : 'Celebrating the wedding of',0,0,50,[]];
    let prev, passing=0, depart=5;
    for(const [start,end] of [[from,to],[to,0],[0,from]]) {
      Object.assign(p,{from:start,to:end,depart,arrive:depart+12,until:depart+13});
      for(let i=0;i<144;i++) {
        const t=depart+i/12;
        v.tick=Math.floor(t);
        const q=V.position(v,p,t);
        q.previous=prev;
        V.steer([q],()=>{},[],t);
        prev=q.walk || V.advanceWalk(q,prev,t);
        const radius=Math.hypot(q.x,q.z);
        assert.ok(radius>=(election ? 3.8 : 3.6));
        if (radius<4) passing++;
      }
      depart+=12;
    }
    assert.ok(passing>10);
  }
});

test('wedding guests approach around the outside without crossing the couple', () => {
  const v=V.create();
  let arrivals=0;
  for (let i=0;i<17500;i++) {
    V.step(v);
    // Guests already on the green when the wedding starts step out
    // with the market crowd before the procession reaches them.
    if (!['Gathering','Procession','Wedding vows'].includes(V.weddingPhase(v)) || V.green(v).age===0) continue;
    for (const p of v.people) {
      if (p.to!==0 || V.newlywed(v,p) || !v.gathering[4].includes(p.id) || p.arrive!==v.tick) continue;
      for(const elapsed of [0,0.25,0.5,0.75]) {
        const a=V.position(v,p,v.tick+elapsed);
        assert.ok(Math.hypot(a.x,a.z)>=1.08);
      }
      arrivals++;
    }
  }
  assert.ok(arrivals>6);
});

test('a thriving town opens a second staffed inn and bakery and remains shareable', async()=>{
  const v=V.create();
  for (let i=0;i<50000;i++) V.step(v);
  assert.ok(v.people.length>=80 && v.people.length<=100);
  assert.equal(V.capacity(v),100);
  for (const role of ['Baker','Innkeeper']) {
    const workers=v.people.filter(p=>V.role(v,p)===role);
    assert.equal(new Set(workers.map(p=>p.job)).size,2);
  }
  const houses=V.homes(v);
  assert.equal(new Set(houses.map(s=>s.label)).size,25);
  for(const s of houses) assert.ok(!s.label.includes('undefined'));
  const copy=await Share.decode(await Share.encode(v));
  assert.equal(Share.pack(copy),Share.pack(v));
});

test('large groups leave by different lanes in waves and keep those paths on reload',()=>{
  const v=V.create();
  for (let i=0;i<32500;i++) {
    V.step(v);
    const guests=v.people.filter(p=>p.exit!=null && p.to===0 && V.attending(v,p));
    if(guests.length<30) continue;
    assert.ok(new Set(guests.map(p=>p.until)).size>=4);
    assert.ok(new Set(guests.map(p=>Math.floor(p.exit/4))).size>=7);
    const copy=Share.unpack(Share.pack(v));
    const end=v.gathering[3];
    let n=0;
    const last=new Map();
    while(v.tick<end+7) {
      for(let j=0;j<30;j++){
        const t=v.tick+j/30;
        const crowd=guests.map(p=>V.position(v,p,t));
        V.separate(crowd);
        for (const [i,pos] of crowd.entries()) {
          const before=last.get(i);
          last.set(i,V.advanceWalk(pos,before,t));
          if (before) assert.ok(Math.hypot(pos.x-before.x,pos.z-before.z)<0.086);
        }
      }
      V.step(v); V.step(copy);
      for(const p of guests) if(p.depart===v.tick && p.from===0 && p.exit!=null) {
        n++;
        assert.ok(!V.journey(v,p).path.includes(v.map.points[0]));
      }
    }
    assert.equal(Share.pack(copy),Share.pack(v));
    assert.ok(n>=guests.length-2);
    return;
  }
  assert.fail('Expected a large gathering');
});

test('motion in repeated weddings and feasts faces forward without two post-supper queues', () => {
  const v=V.create();
  while(v.tick<50000) V.step(v);
  let weddings=0, feasts=0, steps=0, mostInLine=0;
  for(let i=0;i<25000 && (weddings<2 || feasts<2);i++) {
    V.step(v);
    const stage=V.green(v);
    if (!stage.tables.length || stage.age!==0) continue;
    if (V.weddingPhase(v)) weddings++;
    else feasts++;
    // Late arrivals can push supper back after invitations go out.
    const tracks=new Map(), gathering=v.gathering, ids=gathering[4];
    for(;v.tick<gathering[3]+5;V.step(v)) for(let f=0;f<12;f++) {
      const t=v.tick+f/12, layout=V.green(v,t);
      const tables=layout.cover>0.1 ? layout.tables.map(z=>Land.box({x:0,z},1.66,0.35)) : [];
      const crowd=v.people.filter(p=>ids.includes(p.id)).map(p=>({...V.position(v,p,t),p}));
      const avoid=a=>Land.keepClear(a,tables);
      crowd.forEach(avoid);
      V.separate(crowd,avoid);
      let inLine=0;
      for(const a of crowd) {
        const prev=tracks.get(a.p.id), next=V.advanceWalk(a,prev,t);
        const target=layout.dining ? (ids.indexOf(a.p.id)%2 ? Math.PI : 0) : a.angle;
        next.yaw=V.walkFacing(a,prev?.yaw??target,target,0.596);
        tracks.set(a.p.id,next);
        if (!prev || Math.hypot(a.x,a.z)>4.5) continue;
        if (gathering[3]-t<6 && Math.abs(Math.abs(a.x)-2.19)<0.08) inLine++;
        const dx=a.x-prev.x, dz=a.z-prev.z;
        if (Math.hypot(dx,dz)<0.04) continue;
        assert.ok(dx*Math.sin(next.yaw)+dz*Math.cos(next.yaw)>0);
        steps++;
      }
      mostInLine=Math.max(mostInLine,inLine);
    }
  }
  assert.ok(steps>1000 && weddings>=2 && feasts>=2 && mostInLine<10);
});

test('bridleways clear fences, yards, crowds and water on both legs of a ride', () => {
  for (const kind of [0,1,2]) for (const seed of [0,33,1729,Land.firstSeed]) {
    const v=V.create(seed,kind), map=v.map;
    const {routes,park,obstacles}=Land.bridleways(map);
    assert.ok(routes.size>=2);
    const rider=v.people[0];
    for (const [id,{out,back}] of routes) {
      assert.deepEqual(out.path[0],park);
      assert.deepEqual(back.path,[...out.path].reverse());
      const gate=map.points[map.sites[id].door], end=out.path.at(-1);
      assert.ok(Math.hypot(end.x-gate.x,end.z-gate.z)<2.75);
      v.ride=[rider.id,id];
      for (const route of [out,back]) {
        const forward=route===out;
        Object.assign(rider,{from:forward?map.stables:id,to:forward?id:map.stables,
          depart:0,arrive:2+Math.ceil(route.length/2.15)});
        assert.equal(V.journey(v,rider),route);
        for (let i=0;i<=rider.arrive*10;i++) {
          const pos=V.position(v,rider,i/10);
          assert.ok(map.river(pos.x,pos.z)>0.33);
          const body=Land.box(pos,0.27,0.75,0,0.08);
          assert.ok(!obstacles.some(b=>Land.overlaps(b,body)),[kind,seed,id,i].join('/'));
        }
      }
    }
  }
  for (const index of [0,1,2]) {
    const horse={horse:true,radius:0.97,x:2,z:3,moving:true};
    const crowd=[{x:2,z:3},{x:2.1,z:3}];
    crowd.splice(index,0,horse);
    V.separate(crowd);
    assert.deepEqual([horse.x,horse.z],[2,3]);
    for (const p of crowd) if (p!==horse) assert.ok(Math.hypot(p.x-2,p.z-3)>1.20);
  }
});

test('seasonal tailoring retains each outfit and keeps adult cuts age appropriate',()=>{
  const v=V.create(), sleeves=new Set(), necks=new Set();
  for (const p of v.people) {
    const summer=V.outfit({...p,age:20},1), winter=V.outfit(p,3);
    assert.equal(summer.swatch,winter.swatch);
    assert.ok(winter.coat && winter.sleeve===0);
    sleeves.add(summer.sleeve);
    necks.add(summer.collar);
    assert.ok(V.outfit({...p,age:17},1).collar<3);
    assert.equal(V.clothingSeason(p,3*V.quarter+4),3);
    assert.equal(V.clothingSeason(p,V.quarter+5),1);
  }
  assert.equal(sleeves.size,3);
  assert.equal(necks.size,5);
});

test('settled households still include three generations in a mature village',()=>{
  const v=V.create();
  let generations=0;
  while(v.tick<60000) {
    V.step(v);
    if(v.tick>=30000 && v.tick%3000===0 && v.people.some(p=>
      p.parents.some(id=>V.relative(v,id)?.parents.some(grand=>V.relative(v,grand))))) generations++;
  }
  assert.ok(generations>=5);
});

test('moving wedding guests keep the dance beat between vows and supper',()=>{
  const v=V.create();
  for(let i=0;i<15000;i++){
    V.step(v);
    if(V.weddingPhase(v)!=='Wedding dance' || v.gathering[3]-v.tick!==20) continue;
    const dancers=v.people.filter(p=>V.danceStep(v,p,v.tick)!=null);
    assert.ok(dancers.length>3);
    for(const p of dancers){
      const now=V.position(v,p,v.tick), next=V.position(v,p,v.tick+0.2);
      V.advanceWalk(next,{...now,t:v.tick},v.tick+0.2);
      assert.ok(next.moving);
      assert.ok(Number.isFinite(V.danceStep(v,p,v.tick+0.2)));
      assert.equal(V.danceStep(v,p,v.tick+5),null);
    }
    return;
  }
  assert.fail('No dancing guests');
});

test('footfalls start at rest and advance by distance even on a fast frame',()=>{
  const start=V.advanceWalk({x:2,z:3},undefined,4);
  assert.equal(start.travel,0);
  const next=V.advanceWalk({x:2,z:4},start,4.8);
  assert.equal(next.travel,1);
  assert.equal(V.advanceWalk({x:2,z:4},next,4.8).travel,1);
});

test('walkers anticipate a passing horse and keep the same flank',()=>{
  let prev=null;
  for (let i=0;i<=40;i++){
    const p={x:(i%2?1:-1)*0.002,z:0,radius:0.25};
    V.yieldToHorse(p,prev,{x:0,z:-2.72+i/10,angle:0});
    if (prev) assert.ok(Math.abs(p.x-prev.x)<0.17);
    if(i>15 && i<32) assert.ok(Math.abs(p.x)>0.66);
    prev=p;
  }
});

test('inn guests walk around the table, turn and keep their seats through a reload',()=>{
  const v=V.create();
  for(let i=0;i<600;i++) {
    V.step(v);
    const p=v.people.find(q=>q.stool!=null && q.until-v.tick>=3);
    if (!p) continue;
    const inn=v.map.sites[p.to], seat=V.innSeat(v,p);
    const saved=Share.unpack(Share.pack(v));
    assert.equal(V.innSeat(saved,V.person(saved,p.id)),seat);
    for(const index of [0,1,2,3]) {
      const {x,z,seat,r,stool}=Land.innTable;
      const table=Land.box(inn,0,0,x,z);
      const stools=Array.from({length:4},(_,i)=>Land.box(inn,0,0,x+Math.sin(i*Math.PI/2)*seat,z+Math.cos(i*Math.PI/2)*seat));
      for(let f=0;f<=30;f++) {
        const pose={...v.map.points[inn.door]};
        const phase=V.interaction(p,p.arrive+f*0.05);
        V.sitAt(pose,inn,index,phase);
        const distance=Math.hypot(pose.x-table.x,pose.z-table.z);
        assert.ok(distance>=r+0.1);
        const forward=(seat-0.426)*phase.settle;
        const foot={x:pose.x+Math.sin(pose.angle)*forward,z:pose.z+Math.cos(pose.angle)*forward};
        for(const s of stools) assert.ok(Math.hypot(foot.x-s.x,foot.z-s.z)>stool+0.068,[index,f].join('/'));
        if(f<=20) assert.equal(phase.settle,0);
        if(f===30) assert.ok(Math.abs(distance-seat)<1e-6 && phase.settle===1);
      }
    }
    return;
  }
  assert.fail('No seated visitor');
});

test('market walkers go round both cart shafts and the barrel beside the stall',()=>{
  const cart=Land.marketBox({x:0,z:0},true);
  const counter=Land.marketBox({x:0,z:0},false);
  for(const [b,axis] of [[cart,1.28],[counter,0]]) {
    let prev={x:-2,z:axis,t:0};
    for(let i=1;i<=120;i++) {
      const p={x:2,z:axis,radius:0.24};
      Land.detour(p,prev,[b]);
      const next=V.advanceWalk(p,prev,i/20);
      assert.ok(!Land.crosses(prev,next,b,0.2));
      assert.ok(!Land.overlaps(b,Land.box(next,0.19,0.19)));
      prev=next;
    }
    assert.ok(prev.x>1.96);
  }
});

test('public lanes are wider than door paths and ease over hills without levelling the fields',()=>{
  const m=Land.make(1729,0);
  const doors=new Set(m.sites.map(s=>s.door));
  assert.ok(m.edges.some(([,b,w])=>doors.has(b) && w<=0.56));
  assert.ok(m.edges.every(([,b,w])=>doors.has(b) || w>=0.75));
  const grade=Land.roadGrade([{x:-4,z:0},{x:4,z:0}],[[0,1,0.76]],x=>1+x/10);
  assert.ok(grade(0,0,1.6)>1 && grade(0,0,1.6)<1.3);
  assert.ok(grade(0,1,1.6)>grade(0,0,1.6));
  assert.equal(grade(0,2,1.6),1.6);
  assert.equal(grade(0,0,-0.3),-0.3);
  assert.equal(grade(2,0,1.2),1.2);
});

test('crossing walkers step aside early and resume their lanes without a skip',()=>{
  for (const angle of [Math.PI/2,Math.PI]) for (const reverse of [true,false]) {
    let prev=[];
    for (let frame=-60;frame<=60;frame++) {
      const t=frame/30;
      const pair=[0,angle].map(angle=>({
        x:1.55*t*Math.sin(angle),z:1.55*t*Math.cos(angle),moving:true,angle,pace:1.55,radius:0.25,
      }));
      V.separate(reverse ? [...pair].reverse() : pair);
      const next=pair.map((p,i)=>V.advanceWalk(p,prev[i],t));
      assert.ok(Math.hypot(pair[0].x-pair[1].x,pair[0].z-pair[1].z)>0.5);
      if(frame===-12) assert.ok(pair[0].x>0.12);
      if(frame===60) assert.ok(Math.abs(pair[0].x)<0.001);
      if(prev.length) for(const [i,p] of pair.entries()){
        const dx=p.x-prev[i].x, dz=p.z-prev[i].z;
        assert.ok(dx*Math.sin(p.angle)+dz*Math.cos(p.angle)>0);
        assert.ok(Math.hypot(dx,dz)<0.071);
      }
      prev=next;
    }
  }
});

test('dance figures share a beat but vary gestures, footwork and effort by resident',()=>{
  const v=V.create(), beat=Math.PI/2;
  const figures=v.people.map(p=>V.danceFigure(p,beat));
  assert.equal(new Set(figures.map(f=>f.style)).size,5);
  assert.ok(new Set(figures.map(f=>f.step.toFixed(2))).size>=5);
  assert.ok(figures.every(f=>f.sway>0 && f.bounce>0));
  const copy=Share.unpack(Share.pack(v));
  assert.deepEqual(copy.people.map(p=>V.danceFigure(p,beat)),figures);
  assert.ok(v.people.every(p=>V.danceFigure(p,beat+Math.PI).sway<0));
});

test('through traffic clears every stool at both inns while the doorway stays accessible',()=>{
  const m=Land.make(1729,0), {x,z,stool,seat}=Land.innTable;
  const inns=m.sites.filter(s=>s.type==='The Stag Inn');
  assert.equal(inns.length,2);
  for(const s of inns){
    const furniture=Land.innBox(s);
    assert.ok(!Land.overlaps(furniture,Land.box({...m.points[s.door],angle:s.angle},0.22,0.22)));
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2;
      const at=d=>Land.box(s,0,0,x+Math.sin(a)*seat+d*Math.cos(a),z+Math.cos(a)*seat-d*Math.sin(a));
      const target=at(1.8);
      let prev={...at(-1.8),t:0};
      for(let frame=1;frame<=150;frame++){
        const p={x:target.x,z:target.z,radius:0.24};
        Land.detour(p,prev,[furniture]);
        V.advanceWalk(p,prev,frame/30);
        Land.keepClear(p,[furniture]);
        assert.ok(!Land.crosses(prev,p,furniture,0.2));
        assert.ok(Math.hypot(p.x-at(0).x,p.z-at(0).z)>stool+0.2);
        prev={...p,t:frame/30};
      }
      assert.ok(Math.hypot(prev.x-target.x,prev.z-target.z)<0.02);
    }
  }
});

test('every burial row has a clear route past the gate, walls, headstones and yews',()=>{
  const v=V.create(), m=v.map;
  v.graves=m.gravePlots.map((_,i)=>({id:1000+i}));
  for (const to of m.gravePlots) {
    const p=v.people[0];
    for (const q of v.people.slice(0,6)) Object.assign(q,{from:0,to,arrive:20,depart:0});
    for (let i=0;i<=240;i++) {
      const pos=V.position(v,p,i/12);
      assert.ok(m.memorials.every(b=>!Land.overlaps(b,Land.box(pos,0.25,0.25))),[to,i,pos.x,pos.z].join('/'));
    }
    for(const q of v.people.slice(0,6)){
      const pos=V.position(v,q,20);
      assert.ok(m.memorials.every(b=>!Land.overlaps(b,Land.box(pos,0.25,0.25))));
    }
  }
  for(const dest of [m.church,m.annex]){
    const path=m.routes[0][dest].path;
    for(let i=1;i<path.length;i++)
      assert.ok(m.memorials.every(b=>!Land.overlaps(b,Land.strip(path[i-1],path[i],0.3))));
  }
});

test('Founding Day invites the whole village once every 50 years and survives sharing',()=>{
  const v=V.create(), years=[];
  let largest=0;
  for(let i=0;i<60045;i++){
    V.step(v);
    if(!V.founding(v)) continue;
    const stage=V.green(v);
    if(stage.age===0){
      years.push(V.yearAt(v.tick));
      assert.ok(v.news.some(([t,line,,site])=>t===v.tick && line.includes('Founding Day') && site===0));
      assert.ok(v.gathering[4].every(id=>!V.person(v,id) || V.person(v,id).age>=3));
    }
    if(stage.age===28){
      assert.equal(stage.market,0);
      const guests=v.people.filter(p=>V.attending(v,p));
      largest=Math.max(largest,guests.length);
      assert.ok(guests.some(p=>V.danceStep(v,p,v.tick)!=null));
      const copy=Share.unpack(Share.pack(v));
      for(let j=0;j<17;j++){V.step(copy);V.step(v);i++;}
      assert.equal(Share.pack(copy),Share.pack(v));
    }
  }
  assert.deepEqual(years,[50,100,150,200]);
  assert.ok(largest>48);
});

test('Founding Day waits for an earlier gathering across a reload',()=>{
  const v=V.create();
  while(v.tick<14699) V.step(v);
  v.gathering=['Remembering',v.graves[0].id,v.map.gravePlots[0],14706,[]];
  V.step(v);
  assert.equal(v.gathering[0],'Remembering');
  const copy=Share.unpack(Share.pack(v));
  while(copy.tick<14706) V.step(copy);
  assert.ok(V.founding(copy));
  assert.equal(V.green(copy).age,0);
});

test('villagers elect a mayor every six years with one vote per adult and a ceremony',()=>{
  const v=V.create(), results=[];
  let restored=false;
  while(v.tick<16500){
    V.step(v);
    if(!v.poll) continue;
    const {left,age,ceremony}=V.green(v);
    if(age===0) {
      assert.ok(v.gathering[4].every(id=>!V.person(v,id) || V.person(v,id).age>=18));
      assert.equal(v.poll.candidates.length,3);
    }
    if(age===18 && !restored){
      const copy=Share.unpack(Share.pack(v));
      while(V.green(copy).left>14){V.step(copy);V.step(v);}
      assert.equal(Share.pack(copy),Share.pack(v));
      restored=true;
    }
    if(left===13) {
      assert.ok(ceremony);
      const papers=v.poll.papers, tally=V.tally(v);
      assert.equal(new Set(papers.map(row=>row[0])).size,papers.length);
      const winner=tally.find(row=>row.eligible);
      assert.ok(winner.votes>0 && v.mayor===winner.p.id);
      assert.equal(V.action(v,winner.p),'Taking the mayor’s oath');
      assert.equal(Share.unpack(Share.pack(v)).mayor,v.mayor);
      assert.ok(v.news.some(([,text,id,site])=>text.includes('elected mayor') && id===v.mayor && site===0));
      results.push(V.yearAt(v.gathering[3]-V.pollLength));
    }
  }
  assert.deepEqual(results,[6,12,18,24,30,36,42,48,54]);
});

test('small gardens fit each home, with varied boundaries, tending, rest and fishing over water',()=>{
  const fences=new Set(),crops=new Set(),visits=new Set();
  for(const kind of [0,1,2]){
    const v=V.create(1729,kind);
    for(const s of v.map.sites.filter(s=>s.type==='Cottage')){
      const g=v.map.gardens[s.id];
      assert.ok(g.back>g.rear && g.front>g.rear);
      fences.add(g.fence); crops.add(g.crop);
      if(g.dock) {
        const end=Land.box(s,0,0,0,-g.dock);
        assert.ok(v.map.river(end.x,end.z)<0 && g.surface>0);
      }
    }
    for(let i=0;i<440;i++){
      V.step(v);
      for(const p of v.people){
        const activity=V.gardenVisit(v,p,v.tick);
        if(!activity || activity.moving)continue;
        assert.equal(p.home,p.to);
        assert.ok(activity.y>0);
        visits.add(activity.label);
        if(activity.fish)assert.ok(v.map.river(activity.x,activity.z)<0);
      }
    }
  }
  assert.equal(fences.size,4);
  assert.equal(crops.size,6);
  assert.equal(visits.size,3);
});

test('town hall opens at 75 and seasonal business brings the mayor and neighbours together',()=>{
  const v=V.create(), {hall}=v.map;
  for (let i=0;i<45000 && v.project?.id!==hall;i++) V.step(v);
  assert.equal(v.project?.id,hall);
  assert.ok(v.people.length>=75);
  const site=Share.unpack(Share.pack(v));
  assert.equal(site.project.id,hall);
  for(let i=0;i<1200 && !site.built.includes(hall);i++) V.step(site);
  assert.ok(site.built.includes(hall));
  const sessions=new Set();
  let recorded=false, elsewhere=false;
  for(let i=0;i<V.yearLength*10;i++) {
    V.step(site);
    const mayor=V.person(site,site.mayor);
    if(!mayor) continue;
    assert.notEqual(mayor.job,hall);
    if(!V.atHall(site,mayor)) { elsewhere=true;continue; }
    sessions.add(V.hallSession(site)[0]);
    if (!recorded && mayor.withId && site.news[0][3]===hall && site.news[0][4]===mayor.withId) {
      assert.equal(V.action(site,mayor),V.hallSession(site)[1]);
      assert.equal(V.words(site,mayor),V.hallSession(site)[4]);
      assert.equal(Share.pack(Share.unpack(Share.pack(site))),Share.pack(site));
      recorded=true;
    }
  }
  assert.ok(recorded && elsewhere && sessions.size>=2);
});

test('school opens for shared lessons with a teacher and school-age children',()=>{
  const v=V.create(), id=v.map.school;
  assert.ok(!v.built.includes(id));
  while(v.tick<45000) {
    V.step(v);
    if (!v.built.includes(id)) continue;
    const students=v.people.filter(p=>V.lesson(v,p)?.startsWith('Learning'));
    if (students.length<2) continue;
    assert.ok(students.every(p=>p.age>=6 && p.age<16));
    const teacher=v.people.find(p=>p.job===id);
    assert.equal(V.role(v,teacher),'Teacher');
    assert.match(V.action(v,teacher),/Teaching/);
    const copy=Share.unpack(Share.pack(v));
    for (const p of students) assert.equal(V.action(copy,V.person(copy,p.id)),V.action(v,p));
    return;
  }
  assert.fail('No shared lessons');
});

test('the new mill takes over grinding and the old tower becomes a staffed granary',()=>{
  const v=V.create(), {oldMill,newMill}=v.map;
  assert.equal(v.map.sites[oldMill].type,'Windmill');
  while (v.tick<45000 && !v.built.includes(newMill)) V.step(v);
  assert.ok(v.built.includes(newMill));
  const copy=Share.unpack(Share.pack(v));
  for (const town of [v,copy]) {
    assert.equal(V.buildings(town).filter(s=>s.type==='Windmill').length,1);
    assert.equal(town.map.sites[oldMill].type,'Granary');
    assert.equal(V.role(town,town.people.find(p=>p.job===newMill)),'Miller');
    assert.equal(V.role(town,town.people.find(p=>p.job===oldMill)),'Grain keeper');
  }
});

test('older towns above 60 prioritise relocation on resuming without a new population milestone',()=>{
  const v=V.create(),{school,newMill,oldMill}=v.map;
  // Generate a town with the earlier list of available sites.
  v.map.sites[newMill].required=999;
  v.map.sites[school].required=999;
  while (v.tick<55000 && (v.people.length<71 || v.project)) V.step(v);
  assert.ok(v.people.length>=71 && !v.project);
  const copy=Share.unpack(Share.pack(v));
  copy.food=9;
  V.step(copy);
  assert.equal(copy.project.id,newMill);
  for (let i=0;i<1200 && !copy.built.includes(newMill);i++) V.step(copy);
  assert.equal(copy.map.sites[oldMill].type,'Granary');
});

test('mature households retain extended family through parish records and share links',async()=>{
  const v=V.create();
  while(v.tick<60000) V.step(v);
  assert.ok(v.register.length>0 && v.register.length<=V.registerLimit);
  const copy=await Share.decode(await Share.encode(v));
  assert.deepEqual(copy.register,v.register);
  const trees=copy.people.map(p=>V.familyTree(copy,p));
  assert.ok(trees.filter(t=>t.length>=3).length>copy.people.length/2);
  assert.ok(trees.some(t=>t.length>=4 && t.flat().some(n=>copy.register.includes(n.p))));
  for (const g of copy.register) assert.equal(V.stone(copy,g),undefined);
  for (const tree of trees) assert.equal(new Set(tree.flat().map(n=>n.p.id)).size,tree.flat().length);
});

test('idle saddle horse waits inside the stable clear of the public road',()=>{
  const map=V.create().map,{park,routes}=Land.bridleways(map);
  const stable=map.sites[map.stables];
  const horse=Land.box({...park,angle:Math.PI},0.33,0.87,0,0.13);
  assert.ok(Math.abs(park.x-stable.x)<1.65 && Math.abs(park.z-stable.z)<0.65);
  for (const [a,b,width] of map.edges)
    assert.ok(!Land.overlaps(horse,Land.strip(map.points[a],map.points[b],width)));
  for (const {out,back} of routes.values()) {
    assert.deepEqual(out.path[0],park);
    assert.deepEqual(back.path.at(-1),park);
  }
});

test('pupils run together on level ground inside the fenced schoolyard',()=>{
  const v=V.create(), s=v.map.sites[v.map.school];
  while (v.tick<50000) {
    V.step(v);
    const playing=v.people.filter(p=>V.recess(v,p)?.f===1);
    if(playing.length<2) continue;
    for (const p of playing) {
      assert.match(V.action(v,p),/Playing chase/);
      const pos=V.position(v,p,v.tick);
      assert.ok(pos.moving && pos.x>s.x+1.54 && pos.x<s.x+4.86 && pos.z>s.z && pos.z<s.z+3.4);
      assert.equal(pos.y,v.map.ground(s.x,s.z));
    }
    return;
  }
  assert.fail('Missing schoolyard game');
});

test('woodland sightings keep clear of buildings and water and repeat after sharing',()=>{
  const W=require('./src/wildlife');
  for (let kind=0;kind<3;kind++) for (const seed of [0,11,33,1729]) {
    const v=V.create(seed,kind), map=v.map, glades=W.clearings(map);
    assert.ok(glades.length>0);
    const seen=new Map();
    let birds=0;
    for (let t=0;t<372;t++) {
      const q=W.visit(map,glades,t);
      const f=W.flight(map,t);
      if (f) {
        assert.ok(f.count>=3 && f.count<=6 && f.y>10);
        birds++;
      }
      if (!q) continue;
      assert.ok(q.opacity>=0 && q.opacity<=1 && map.river(q.x,q.z)>1);
      assert.equal(q.y,map.level(q.x,q.z));
      assert.ok([...map.rails,...map.footprints].every(b=>!Land.overlaps(b,Land.box(q,0.6,0.6))));
      seen.set(q.kind,(seen.get(q.kind)||0)+1);
    }
    assert.equal(seen.size,4);
    assert.ok(seen.get('bear')<seen.get('deer') && birds>0 && birds<240);
    while(v.tick<50) V.step(v);
    const copy=Share.unpack(Share.pack(v));
    assert.deepEqual(W.clearings(copy.map),glades);
    assert.deepEqual(W.visit(copy.map,glades,copy.tick),W.visit(map,glades,v.tick));
    assert.deepEqual(W.flight(copy.map,copy.tick),W.flight(map,v.tick));
    assert.equal(Share.pack(copy),Share.pack(v));
  }
});

const Chronicle = require('./src/chronicle');
test('the local chronicle keeps every decade and family branch without changing a share link', async () => {
  const v = V.create();
  v.archive = new Chronicle(v);
  const expected = v.news.slice().reverse();
  while (v.tick < 214 * V.yearLength) {
    V.step(v);
    expected.push(...v.news.filter(e => e[0] === v.tick).reverse());
  }
  const entries = book => book.years().flatMap(y => book.chapters.get(y).rows);
  assert.equal(v.archive.years().length, 22);
  assert.deepEqual(entries(v.archive), expected);
  assert.ok(expected.length > 1000);
  const shared = await Share.decode(await Share.encode(v));
  assert.equal(shared.news.length, 24);
  assert.equal(shared.archive, undefined);
  const copy = Share.unpack(Share.pack(v));
  const pages = structuredClone(Array.from(v.archive.chapters.values()));
  copy.archive = new Chronicle(copy, pages);
  assert.deepEqual(entries(copy.archive), expected);
  assert.equal(copy.archive.residents.size, v.archive.residents.size);
  const trees = copy.people.map(p => V.familyTree(copy, p).flat());
  const deep = trees.find(t => t.some(n => n.level <= -4 && !V.relative(copy,n.p.id)));
  assert.ok(deep);
  assert.equal(new Set(deep.map(n=>n.p.id)).size,deep.length);
  const ancestor = deep.find(n=>n.level <= -4 && !V.relative(copy,n.p.id)).p;
  assert.equal(V.recorded(copy,ancestor.id),ancestor);
  assert.ok(V.familyTree(copy,ancestor).flat().some(n=>n.p.id===deep.find(n=>n.tie==='Selected').p.id));
  assert.ok([...copy.archive.residents.values()].some(p=>p.left && p.died==null));
  for (let i=0;i<900;i++) {
    V.step(copy);
    V.step(shared);
  }
  assert.equal(Share.pack(copy),Share.pack(shared));
  assert.deepEqual(entries(new Chronicle(copy,Array.from(copy.archive.chapters.values()))),entries(copy.archive));
});

test('older villages recover dated records only, then resume the local chronicle exactly once', () => {
  const v=V.create();
  while(v.tick<30000) V.step(v);
  const first=v.news.at(-1)[0];
  const book = new Chronicle(v);
  const rows = book.years().flatMap(year=>book.chapters.get(year).rows);
  assert.deepEqual(rows.slice(-24).reverse(),v.news);
  const old=rows.slice(0,-24);
  assert.ok(old.some(e=>e[5]==='register') && old.some(e=>e[5]==='deed'));
  for(const [tick,,id,site,,source] of old) {
    assert.ok(tick>=0 && tick<first);
    const p=V.relative(v,id);
    if (source==='birth') {
      assert.ok(p.parents.length);
      assert.equal(V.yearAt(tick),V.yearAt(p.died ?? v.tick)-p.age);
    } else if (source==='register') assert.equal(tick,p.died);
    else assert.equal(tick,v.houses[site][{deed:'built',keeper:'changed',vacant:'vacant'}[source]]);
  }
  v.archive = book;
  const saved=structuredClone([...book.chapters.values()]);
  while(v.tick<30040) V.step(v);
  const resumed = new Chronicle(v,saved);
  for(const y of book.years()) assert.deepEqual(resumed.chapters.get(y),book.chapters.get(y));
  const other = V.create(2718);
  assert.deepEqual(new Chronicle(other,saved).chapters,new Chronicle(other).chapters);
});

test('a gap in the local chronicle has a labelled span between surviving decades', () => {
  const v=V.create();
  const book=new Chronicle(v);
  book.record([11*V.yearLength,'A dated deed.',0,null,0,'deed']);
  book.record([145*V.yearLength,'A second deed.',0,null,0,'deed']);
  book.record([214*V.yearLength,'Market day.',0,null,0]);
  assert.deepEqual(book.ranges(),[
    {start:1,end:10}, {start:11,end:20},
    {start:21,end:140,gap:true}, {start:141,end:150},
    {start:151,end:210,gap:true}, {start:211,end:220},
  ]);
});

test('the village breeze turns gently, with quiet spells across different landscapes', () => {
  for (const seed of [1729,0,999,4294967295]) {
    let calm = 0, windy = 0;
    let prev = Land.breeze(seed,0);
    const quadrants = new Set();
    for (let i=1; i<=3000; ++i) {
      const wind = Land.breeze(seed,i/10);
      const speed = Math.hypot(wind.x,wind.z);
      if (speed===0) calm++;
      if (speed>0.6) {
        windy++;
        quadrants.add([Math.sign(wind.x),Math.sign(wind.z)].join());
      }
      assert.ok(Math.hypot(wind.x-prev.x,wind.z-prev.z)<0.023);
      assert.deepEqual(wind, Land.breeze(seed,i/10));
      prev=wind;
    }
    assert.ok(calm>250 && windy>1100);
    assert.equal(quadrants.size,4);
  }
});

test('highland houses sit on level foundations with walkable approaches past the wishing well', () => {
  let wells=0;
  for(let seed=0;seed<48;seed++) {
    const map=Land.make(seed,1);
    for(const b of map.footprints) {
      const s=map.sites[b.id], base=map.ground(s.x,s.z);
      for(const u of [-b.rx,0,b.rx]) for(const w of [-b.rz,0,b.rz]) {
        const p=Land.box(s,0,0,u,w);
        assert.ok(Math.abs(base-map.level(p.x,p.z))<0.01, [seed,s.label,u,w].join('/'));
      }
    }
    const landmark=map.sites[map.walks[0]];
    if(landmark.label==='The wishing well') wells++;
    const path=map.points[landmark.door];
    assert.equal(map.ground(landmark.x,landmark.z),map.level(path.x,path.z));
    // Sample the lane and both sides of its walking surface at the
    // resolution of the terrain mesh. Include the school and churchyard.
    for(const [i,j] of map.edges) {
      const a=map.points[i], b=map.points[j];
      if (Math.min(a.x,b.x)<5 || Math.min(a.z,b.z)<10) continue;
      const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
      if (d<0.01) continue;
      const steps=Math.ceil(d*6);
      for (const side of [-0.38,0,0.38]) {
        const x=a.x+side*dz/d,z=a.z-side*dx/d;
        let last=map.level(x,z);
        for(let k=1;k<=steps;k++) {
          const y=map.level(x+dx*k/steps,z+dz*k/steps);
          assert.ok(Math.abs(y-last)<=0.34*d/steps,[seed,i,j,k,side,y,last].join('/'));
          last=y;
        }
      }
    }
  }
  assert.ok(wells>=10);
});

test('windmill sails sweep clear of current and future roofs on both mill plots', () => {
  const check = m => {
    for (const id of [m.oldMill,m.newMill]) {
      const s = m.sites[id], { turn, reach, height, scale, axle, sweep } = s.rotor;
      const where = [m.seed,m.kind,m.revision,id].join('/');
      const hub = Land.box({ ...s, angle:s.angle+turn },0,0,0,reach);
      assert.ok(Math.hypot(hub.x-sweep.x,hub.z-sweep.z)<1e-8,where);
      assert.ok(scale>=0.7 && sweep.rx>=3.09*scale && sweep.rz>=0.22,where);
      assert.ok(height-sweep.rx>1 && height<5,where);
      for (const wall of m.footprints) {
        if (wall.id===id) continue;
        const other = m.sites[wall.id];
        const roof = Land.box(other,wall.rx+0.45,wall.rz+0.49);
        assert.ok(!Land.overlaps(sweep,roof) && !Land.overlaps(axle,roof),where+' '+other.label);
      }
    }
  };
  // The old door-aligned rotor cut directly through the Stag Inn.
  for (const seed of [10907,18657,36782]) {
    const v=V.create(seed,1), m=v.map, mill=m.sites[m.oldMill];
    const inn=m.footprints.find(b=>m.sites[b.id].type==='The Stag Inn');
    assert.ok(Land.overlaps(Land.box(mill,3.1,0.06,0,1.47),inn));
    check(m);
    const copy=Share.unpack(Share.pack(v));
    assert.deepEqual(copy.map.sites[m.oldMill].rotor,mill.rotor);
    assert.deepEqual(copy.map.points[mill.door],m.points[mill.door]);
  }
  for (const kind of [0,1,2]) {
    for (const revision of [0,1,2,3,4,5]) {
      for (const seed of [Land.firstSeed,0,3,7,19,43,46,92,156,290]) check(Land.make(seed,kind,revision));
    }
  }
});

test('five-minute years give speakers a full exchange and guests keep their occasion clothes',()=>{
  assert.equal(V.yearLength,300);
  assert.equal(V.quarter,75);
  assert.equal(V.yearLength*60/50,360);
  const v=V.create(1729,0);
  let p;
  while(!p && v.tick<300) {
    V.step(v);
    p=v.people.find(a=>V.speaking(v,a) && V.talkWindow(a,V.person(v,a.withId)).start===v.tick);
  }
  assert.ok(p);
  const q=V.person(v,p.withId), at=p.to;
  const {start,end}=V.talkWindow(p,q);
  assert.ok(end-start>=6 && end-start<=8);
  v.electionDue=true;
  for (;v.tick<end;V.step(v)) {
    assert.ok(V.speaking(v,p) && V.speaking(v,q));
    assert.equal(p.to,at);
    assert.equal(q.to,at);
  }
  assert.ok(!V.speaking(v,p));
  const world=V.create(9);
  while(world.tick<70) V.step(world);
  world.gathering=['Feasting with',1,0,104,[1,2]];
  world.occasionStart=70;
  while(world.tick<82) V.step(world);
  const copy=Share.unpack(Share.pack(world));
  assert.equal(V.occasionSeason(copy,V.person(copy,1)),0);
  assert.equal(V.occasionSeason(copy,V.person(copy,3)),1);
});

test('a deceased candidate keeps all their votes in the count, reload and chronicle',()=>{
  const v=V.create(1729,0);
  while(v.tick<280) V.step(v);
  v.gathering=null;
  v.electionDue=true;
  V.step(v);
  const [id,b,c]=v.poll.candidates;
  const p=V.person(v,id);
  p.span=p.age+1;
  v.poll.papers=v.gathering[4].map((voter,i)=>[voter,v.tick,i%6,i===0?b:i===1?c:id]);
  const n=v.poll.papers.length;
  while(v.tick<300) V.step(v);
  assert.equal(V.person(v,id),undefined);
  const copy=Share.unpack(Share.pack(v));
  const rows=V.tally(copy);
  assert.equal(rows[0].p.died,300);
  assert.equal(rows[0].eligible,false);
  assert.equal(rows[0].votes,n-2);
  assert.equal(rows.reduce((sum,r)=>sum+r.votes,0),n);
  while(copy.gathering[3]-copy.tick>13) V.step(copy);
  assert.equal(copy.mayor,b);
  const history=copy.news.filter(e=>e[1].includes(' in the election on '));
  assert.deepEqual(history.map(e=>e[2]).sort(),[id,b,c].sort());
  assert.ok(history.every(e=>e[3]===0));
});

test('a dance can be handed down by an actual guest after encouragement ends',()=>{
  // An heir free to visit the square when the dance comes round again.
  const v=V.create(10,0,2);
  v.archive=new Chronicle(v);
  v.people[0].wish=5;
  while(!v.tradition && v.tick<1000) V.step(v);
  assert.ok(v.tradition);
  v.people[0].wish=0;
  const [season,year,origin,heir]=v.tradition;
  const memories=v.archive.entriesFor({life:origin});
  assert.ok(memories.some(e=>e[2]===heir && e[4]===origin && e[1].includes('joined')));
  const copy=Share.unpack(Share.pack(v));
  while(!v.revival && v.tick<year*V.yearLength) {V.step(v);V.step(copy);}
  assert.ok(v.revival && v.gathering[1]===heir);
  assert.equal(V.seasonAt(v.tick),season);
  assert.equal(Share.pack(v),Share.pack(copy));
  assert.equal(Share.pack(Share.unpack(Share.pack(v))),Share.pack(v));
  assert.ok(v.archive.entriesFor({life:heir}).some(e=>e[1].includes('revived') && e[4]===origin));
});

test('personal and cottage chronicles follow identities through ownership, vacant years and handovers',()=>{
  const v=V.create(1729,0);
  const book=v.archive=new Chronicle(v);
  const [a,b]=v.people;
  const cottage=a.home;
  const deed=book.entriesFor({cottage}).find(e=>e[1].includes(' added a '));
  assert.equal(deed[2],a.id);
  book.record([0,'A birthday.',b.id,cottage,a.id]);
  book.record([0,'An unrelated entry.',b.id,null]);
  const lines=book.entriesFor({life:a.id});
  assert.equal(lines.at(-1)[1],'A birthday.');
  // A quarrel may take another generation to settle.
  while (v.tick<80*V.yearLength) V.step(v);
  for (const site of V.homes(v)) {
    const rows=book.entriesFor({cottage:site.id});
    const improvements=rows.filter(e=>e[1].includes(' added a '));
    assert.ok(improvements.length<=5);
    assert.equal(improvements.length,v.houses[site.id].deeds?.length??0);
    for (const entry of improvements) assert.ok(book.entriesFor({life:entry[2]}).includes(entry));
  }
  assert.ok(book.entriesFor({cottage}).includes(deed));
  assert.ok([...book.chapters.values()].some(page=>page.rows.some(e=>e[1].includes('long quarrel'))));
});

test('old saves and individual archive pages change calendars without lengthening a journey',()=>{
  const v=V.create(1);
  for(let i=0;i<12;i++) V.step(v);
  const state=JSON.parse(Share.pack(v)).slice(0,17);
  const copy=Share.unpack(JSON.stringify(state));
  assert.equal(copy.tick,60);
  assert.equal(copy.people[0].arrive-copy.tick,v.people[0].arrive-v.tick);
  const saved={village:new Chronicle(v).village,year:1,people:[],rows:[[5,'An early visit.',1,null,0]]};
  const book=new Chronicle(copy,[saved]);
  assert.equal(book.entriesFor({life:1})[0][0],25);
  assert.equal(new Chronicle(copy,[...book.chapters.values()]).entriesFor({life:1})[0][0],25);
});

test('trees leave room for the full canopy beside the sail arc and axle on both plots',()=>{
  for (const kind of [0,1,2]) {
    const map=Land.make(1729,kind);
    for (const id of [map.oldMill,map.newMill]) {
      const {sweep,axle}=map.sites[id].rotor;
      for (const b of [sweep,axle]) {
        assert.equal(Land.treeHeight(map,b.x,b.z,5.7),0);
        const h=Land.treeHeight(map,b.x+b.a*(b.rz+2),b.z+b.c*(b.rz+2),5.7);
        assert.ok(h<=1.751);
      }
    }
  }
});

test('lanes unfold with foundations, including infill across different founding settlements',()=>{
  const layouts=new Set(), bends=new Set(), sizes=new Set(), entrances=new Set();
  let infill=false;
  for(let seed=0;seed<30;seed++) {
    const v=V.create(seed,0), m=v.map;
    assert.equal(m.revision,5);
    sizes.add(V.homes(v).length);
    for (const site of V.homes(v)) assert.equal(v.people.filter(p=>p.home===site.id).length,3);
    assert.ok(v.people.every(p=>p.parents.every(id=>V.relative(v,id).home===p.home)));
    assert.equal(V.fields(v).length,3);
    layouts.add(V.homes(v).map(s=>s.id).join());
    bends.add(m.points[m.sites[m.outskirts+8].door].z.toFixed(1));
    infill ||= m.sites.some(s=>s.type==='Cottage' && s.required && s.id<9);
    const now=Land.openRoads(m,v.built);
    // Compare the paths actually visible at founding, independent of
    // the name of the plan or the position of each cottage.
    entrances.add(m.edges.filter(([a],i)=>a===0 && now[i]).map(([,b])=>b).join());
    const next=Land.openRoads(m,[...v.built,v.project.id]);
    const grown=Land.openRoads(m,m.sites.map(s=>s.id));
    assert.ok(next.every((open,i)=>open||!now[i]));
    assert.ok(next.some((open,i)=>open&&!now[i]));
    assert.ok(grown.filter(Boolean).length>next.filter(Boolean).length+20);
    const copy=Share.unpack(Share.pack(v));
    assert.deepEqual(next,Land.openRoads(copy.map,[...copy.built,copy.project.id]));
  }
  assert.deepEqual([...sizes].sort(),[4,5,6,7,8]);
  assert.ok(infill && layouts.size>=12 && bends.size>=4);
  assert.equal(entrances.size,8);
  for (const revision of [2,3,4]) {
    const old=V.create(4,2,revision);
    assert.deepEqual(Share.unpack(Share.pack(old)).map.points,old.map.points);
  }
});

test('house history joins deeds, last addresses and marriage moves without inventing old makers',()=>{
  const v=V.create();
  const book=v.archive=new Chronicle(v), first=v.people[0], home=first.home;
  assert.ok(book.houseHistory(v,home).rows.some(e=>e[0]===0 && e[1].includes('founding cottages')));
  const legacy=JSON.parse(Share.pack(v));
  legacy[8]=[];
  for(const row of legacy[13]) row.length=4;
  const old=Share.unpack(JSON.stringify(legacy));
  const unknown=new Chronicle(old).houseHistory(old,home);
  assert.ok(unknown.features.length && unknown.features.every(f=>!f.name && f.tick==null));
  assert.ok(unknown.rows.some(e=>e[0]===null && e[5]==='undated' && e[1].includes('gained a')));
  let move;
  while(v.tick<60*V.yearLength) {
    V.step(v);
    if(!move) move=v.news.find(e=>e[1].includes(' moved into ') && e[1].includes(' after marrying '));
    if(move?.[0]===v.tick) {
      assert.equal(V.person(v,move[2]).home,move[3]);
      assert.equal(V.person(v,move[4]).home,move[3]);
      assert.ok(v.news.some(e=>e[2]===move[2] && e[3]!==move[3] && e[1].includes(' left ')));
    }
  }
  assert.ok(move && book.houseHistory(v,move[3]).rows.includes(move));
  const former=[...book.residents.values()].filter(p=>p.died);
  assert.ok(former.length>3);
  for (const p of former) {
    const history=book.houseHistory(v,p.home);
    const death=history.rows.filter(e=>e[2]===p.id && e[0]===p.died && e[5]==='register');
    assert.equal(death.length,1);
    assert.ok(death[0][1].includes(V.name(p)));
  }
  const copy=Share.unpack(Share.pack(v)), short=new Chronicle(copy);
  const signed=short.houseHistory(copy,home);
  assert.ok(signed.features.some(f=>f.name===V.name(first) && f.tick===0));
  assert.equal(signed.rows.filter(e=>e[1].includes(' added a ')).length,signed.features.length);
  const newHome=V.homes(v).find(s=>v.houses[s.id].built>0);
  const deeds=book.houseHistory(v,newHome.id);
  assert.ok(deeds.rows.some(e=>e[0]===v.houses[newHome.id].built && e[1].includes(' finished ')));
});
