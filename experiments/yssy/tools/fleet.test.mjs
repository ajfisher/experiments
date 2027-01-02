import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Use the same Three.js objects as the browser and observe their dispose events.
// Only the canvas drawing calls need to be stubbed for the offline test.
const hooks = registerHooks({
  resolve(name, context, next) {
    if (name === 'three') return next(new URL('../vendor/three.module.js', import.meta.url).href, context);
    if (name.startsWith('three/addons/'))
      return next(new URL('../vendor/' + name.slice(6), import.meta.url).href, context);
    return next(name, context);
  },
});
const { Fleet } = await import('../src/fleet.js');
const { airlineFor, liveryMats } = await import('../src/liveries.js');
const { Player } = await import('../src/player.js');
const { UI } = await import('../src/ui.js');
const { Group, PerspectiveCamera, Vector3 } = await import('three');
hooks.deregister();

const drawing = new Proxy(
  {
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText: () => ({ width: 1 }),
    getImageData: () => ({ data: [] }),
  },
  { get: (obj, key) => obj[key] ?? (() => {}) },
);
test.before(() => {
  globalThis.document = { createElement: () => ({ getContext: () => drawing }) };
  globalThis.Path2D = class {};
});
test.after(() => {
  delete globalThis.document;
  delete globalThis.Path2D;
});

function resources(group) {
  const all = new Set();
  group.traverse(({ geometry, material }) => {
    if (geometry) all.add(geometry);
    if (material) all.add(material);
    if (material?.map) all.add(material.map);
  });
  return all;
}

test('Australian liveries keep their tail and engine artwork across detail levels', () => {
  for (const [carrier, short] of [
    ['QFA', 'QF'],
    ['VOZ', 'VA'],
    ['JST', 'JQ'],
  ]) {
    assert.equal(airlineFor(short + '321'), carrier);
    assert.equal(airlineFor(carrier + '321'), carrier);
    const near = liveryMats('A320', carrier, 'A', true);
    const far = liveryMats('A320', carrier, 'B', false);
    assert.notEqual(near.body.map, far.body.map);
    for (const part of ['fin', 'nac']) {
      assert.ok(near[part].map);
      assert.equal(near[part], far[part]);
    }
  }
});

test('an approximate model does not become the reported aircraft type or operator', () => {
  const fleet = Object.create(Fleet.prototype);
  const a = { hex: '7c1234', cs: 'QFA123', type: '', reg: '' };
  const p = fleet.create(a);
  fleet.identify(p, a);
  assert.equal(p.name, 'Type unknown');
  assert.equal(p.airName, 'Qantas');
  fleet.identify(p, { ...a, parked: 1 });
  assert.equal(p.airName, 'Qantas');
  fleet.identify(p, { ...a, cs: 'VA321' });
  assert.equal(p.airName, 'Virgin Australia');
  fleet.identify(p, { ...a, cs: 'QLK123' });
  assert.equal(p.airName, '');
  fleet.identify(p, { ...a, cat: 'A7' });
  assert.equal(p.type, 'HELI');
  assert.equal(p.name, 'Helicopter');
  fleet.identify(p, { ...a, cs: '', type: 'ZZZZ', desc: 'Experimental aircraft' });
  assert.equal(p.name, 'Experimental aircraft');
  assert.equal(p.airName, '');
});

test('a registration arriving with a repeated position reaches the displayed record', () => {
  const fleet = Object.create(Fleet.prototype);
  const a = { hex: '7c1234', cs: '', type: 'B738', reg: '', gnd: 1, t: 2000 };
  const p = fleet.create(a);
  p.tr = { last: { a }, add: () => false };
  fleet.map = new Map([[a.hex, p]]);
  fleet.ingest({ ac: [{ ...a, reg: 'VH-ABC' }], parked: [] });
  assert.equal(p.a.reg, 'VH-ABC');
  assert.equal(p.a.t, 2000);
});

for (const type of ['DH8D', 'B738', 'HELI', 'VEH']) {
  test(type + ' releases only its own resources when replaced or removed', () => {
    const fleet = Object.assign(Object.create(Fleet.prototype), {
      group: new Group(),
      map: new Map(),
      scenery: [],
      L: {},
      pt: 30000,
      clock() {},
      flushLights() {},
      updPuffs() {},
    });
    const add = () => {
      const p = { type, hex: '7c0001', air: 'QFA', a: { reg: 'VH-ABC', cs: 'QFA123' } };
      fleet.addModel(p);
      for (const level of [1, 0, 1]) p.model.setLod(level); // leave the registration decal hidden
      return p;
    };
    const peer = add();
    const shared = resources(peer.model.g);
    for (const expired of [false, true]) {
      const p = add();
      const model = p.model;
      const all = resources(model.g);
      const owned = [...all].filter((r) => !shared.has(r));
      assert.ok(owned.length && owned.length < all.size);
      if (type === 'DH8D' || type === 'B738') {
        assert.equal(owned.filter((r) => r.isTexture).length, 1);
        assert.equal(owned.filter((r) => r.type === 'CircleGeometry').length, type === 'DH8D' ? 4 : 0);
      }
      const disposed = [];
      const record = (e) => disposed.push(e.target);
      for (const r of all) r.addEventListener('dispose', record);
      if (expired) {
        p.gone = true;
        p.tr = { last: { t2: 0 } };
        fleet.map.set(p.hex, p);
        fleet.update(0, {}, {}, 0);
        assert.equal(fleet.map.size, 0);
      } else {
        fleet.identify(p, { ...p.a, reg: 'VH-XYZ', type: 'B738' });
      }
      assert.equal(p.model, null);
      assert.equal(model.g.parent, null);
      assert.equal(peer.model.g.parent, fleet.group);
      model.dispose(); // repeated cleanup must be harmless
      assert.equal(disposed.length, owned.length);
      assert.deepEqual(new Set(disposed.map((r) => r.uuid)), new Set(owned.map((r) => r.uuid)));
      for (const r of all) r.removeEventListener('dispose', record);
    }
    peer.model.dispose();
  });
}

test('walking can show a placeholder before a live aircraft arrives', (t) => {
  Object.assign(globalThis, { devicePixelRatio: 1, innerWidth: 960, innerHeight: 540 });
  t.after(() => {
    delete globalThis.devicePixelRatio;
    delete globalThis.innerWidth;
    delete globalThis.innerHeight;
  });
  const text = [];
  const placeholder = { type: 'B738', pos: new Vector3(0, 0, -50), dist: 50 };
  const ui = Object.assign(Object.create(UI.prototype), {
    pl: { mode: 'walk', cam: new PerspectiveCamera() },
    fleet: { map: new Map(), showScenery: true, scenery: [placeholder] },
    app: { sky: { tun: 0 } }, labels: true, boxes: [], lc: {},
    lg: Object.assign(Object.create(drawing), { fillText: value => text.push(value) }),
  });
  ui.drawLabels();
  assert.equal(text.length, 1);
  assert.match(text[0], /Placeholder/);
});

test('the tower view follows flights from outside the cab, on every bearing', () => {
  const tower = new Vector3(-760, 48, 212);
  const cam = new PerspectiveCamera();
  const view = (watch) => {
    const player = Object.create(Player.prototype);
    Object.assign(player, { mode: 'watch', wview: 4, watch, tower, cam, fov: 62, zoom: 1, shake: 0, yaw: 0 });
    Object.assign(player, { look: { x: 0, y: 0, t: 0 }, eng: {}, snap: true });
    player.camera(1 / 60, 0);
    cam.updateMatrixWorld();
    return Math.hypot(cam.position.x - tower.x, cam.position.z - tower.z);
  };
  for (let bearing = 0; bearing < 360; bearing += 5) {
    const a = (bearing * Math.PI) / 180;
    for (const [distance, height] of [
      [400, 5],
      [8000, 520],
    ]) {
      const pos = new Vector3(tower.x + Math.sin(a) * distance, height, tower.z - Math.cos(a) * distance);
      assert.ok(view({ type: 'B738', pos }) > 7.4, 'Inside the roof at ' + bearing);
      const seen = pos.clone().project(cam);
      assert.ok(Math.abs(seen.x) < 0.5 && Math.abs(seen.y) < 0.5, 'Lost the flight at ' + bearing);
    }
  }
  assert.ok(view(null) < 5.6, 'Looking around starts inside the glass');
});
