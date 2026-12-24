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
const { Group } = await import('three');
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
});
test.after(() => {
  delete globalThis.document;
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
