// Quick checks that need no network, browser or packages.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { detailUrl, unpack, tileBlob } from '../src/imagery.js';
import { worldToTile, tileToWorld } from '../src/geo.js';
import { EngineSound, engineOf } from '../src/engines.js';
const ROOT = fileURLToPath(new URL('..', import.meta.url)),
  at = (...p) => path.join(ROOT, ...p),
  text = (f) => fs.readFileSync(at(f), 'utf8'),
  src = fs.readdirSync(at('src')).filter((f) => f.endsWith('.js'));

test('the turbofan follows thrust and Doppler, then fades out when its slot changes to a propeller', () => {
  const engine = Object.create(EngineSound.prototype);
  engine.assign = () => {};
  const param = () => ({
    setTargetAtTime(value) {
      this.value = value;
    },
  });
  const gain = param(),
    rate = param(),
    detune = param();
  const voice = new Proxy(
    { fl: 0, fan: { mix: { gain }, source: { playbackRate: rate, detune } } },
    {
      get: (v, key) =>
        v[key] ?? { gain: param(), frequency: param(), playbackRate: param(), pan: param(), delayTime: param() },
    },
  );
  const state = { level: 1, eng: 0.42, th: 2, d: 120, dop: 1, pan: 0, hs: 4, hl: 2, v: 0, dirty: 0 };
  engine.set(voice, engineOf('B738'), state, 0);
  const idle = [gain.value, rate.value];
  assert.ok(idle.every((v) => v > 0));
  assert.equal(detune.value, 0);
  engine.set(voice, engineOf('B738'), { ...state, eng: 1, dop: 1.2 }, 1);
  assert.ok(gain.value > idle[0] && rate.value > idle[1] && detune.value > 0);
  engine.set(voice, engineOf('DH8D'), state, 2);
  assert.equal(gain.value, 0);
});

test('failed turbofan decoding leaves the existing procedural voices in service', async (t) => {
  const engine = Object.create(EngineSound.prototype);
  engine.x = {
    decodeAudioData: async () => {
      throw new Error('Unsupported');
    },
  };
  const voices = [{}, {}];
  t.mock.method(globalThis, 'fetch', async () => new Response('broken'));
  await engine.loadTurbofan(voices);
  assert.deepEqual(voices, [{}, {}]);
});

test('every script parses, and everything it imports is here', () => {
  const html = text('src/index.html'),
    map = JSON.parse(/<script type="importmap">(.*?)<\/script>/s.exec(html)[1]).imports;
  for (const f of src) {
    const r = spawnSync(process.execPath, ['--check', at('src', f)], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    for (const [, m] of text('src/' + f).matchAll(/(?:^|[;\s])import\s[^'"]*?from\s*['"]([^'"]+)['"]/g)) {
      const key = Object.keys(map).find((k) => m === k || (k.endsWith('/') && m.startsWith(k)));
      assert.ok(
        fs.existsSync(m.startsWith('.') ? at('src', m) : at(map[key] + m.slice(key.length))),
        `${f} imports ${m}`,
      );
    }
  }
});

test('the release pins exactly the world files and the four base layers', () => {
  const { version, files } = JSON.parse(text('assets.json'));
  const wanted = [...text('src/world.js').matchAll(/get\(\s*['"]([\w-]+\.(?:bin|json))['"]/g)].map(
    (m) => 'world/' + m[1] + '.gz',
  );
  assert.equal(wanted.length, 12);
  const names = [...wanted, ...[11, 12, 13, 14].map((z) => 'base/' + z + '.bin')].sort();
  assert.deepEqual(Object.keys(files).sort(), names);
  const canonical = {};
  for (const name of names) {
    const { sha256, size } = files[name];
    assert.match(sha256, /^[a-f0-9]{64}$/);
    assert.ok(Number.isSafeInteger(size) && size > 0, name);
    canonical[name] = { sha256, size };
  }
  assert.equal(version, createHash('sha256').update(JSON.stringify(canonical)).digest('hex').slice(0, 16));
});

test('the satellite index selects an exact JPEG slice, handles edges and rejects corrupt offsets', async () => {
  const bytes = new ArrayBuffer(33);
  const view = new DataView(bytes);
  [20, 30, 2, 1, 28, 30, 33].forEach((n, i) => view.setUint32(4 * i, n, true));
  new Uint8Array(bytes, 28).set([1, 2, 3, 4, 5]);
  const tile = unpack(bytes, 21, 30);
  assert.equal(tile.type, 'image/jpeg');
  assert.deepEqual([...new Uint8Array(await tile.arrayBuffer())], [3, 4, 5]);
  assert.equal(unpack(bytes, 22, 30), null);
  assert.equal(unpack(bytes, 20, 29), null);
  view.setUint32(24, 34, true);
  assert.throws(() => unpack(bytes, 21, 30), /Invalid/);
  view.setUint32(16, 1, true);
  assert.throws(() => unpack(bytes, 20, 30), /Invalid/);
});

test('detail requests stay inside the Sydney extent and preserve the edge z/y/x order', () => {
  for (let z = 15; z <= 19; z++) {
    const t = worldToTile(0, 0, z);
    const [x, y] = t.map(Math.floor);
    assert.ok(tileToWorld(...t, z).every((c) => Math.abs(c) < 1e-6));
    assert.equal(detailUrl(z, x, y), '/yssy/api/tile/' + z + '/' + y + '/' + x);
    assert.equal(detailUrl(z, y, x), null);
    assert.equal(detailUrl(z, x + 0.1, y), null);
  }
  assert.equal(detailUrl(14, 15072, 9834), null);
  assert.equal(detailUrl(15, 30133, 19661), null);
  assert.equal(detailUrl(19, 482352, 314798), null);
});

test('the default scene fits the laptop budget, with distinct lower and higher settings', async () => {
  const budget = async (quality) => {
    globalThis.location = { search: '?quality=' + quality };
    return import('../src/graphics.js?' + quality);
  };
  try {
    const low = await budget('low'),
      normal = await budget(''),
      high = await budget('high');
    assert.equal(normal.profile, 'laptop');
    assert.equal((await budget('constructor')).profile, 'laptop');
    for (const key of ['pixels', 'traffic', 'treeRange', 'samples']) {
      assert.ok(low.graphics[key] < normal.graphics[key] && normal.graphics[key] < high.graphics[key], key);
    }
  } finally {
    delete globalThis.location;
  }
});

test('one request per satellite layer and a failed download can be retried', async (t) => {
  const bytes = new ArrayBuffer(25);
  const view = new DataView(bytes);
  [20, 30, 1, 1, 24, 25].forEach((n, i) => view.setUint32(4 * i, n, true));
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () =>
    ++calls === 1 ? new Response(null, { status: 503 }) : new Response(bytes),
  );
  await assert.rejects(tileBlob(11, 20, 30), /unavailable/);
  const pair = await Promise.all([tileBlob(11, 20, 30), tileBlob(11, 20, 30)]);
  assert.equal(calls, 2);
  assert.deepEqual(
    pair.map((b) => b.size),
    [1, 1],
  );
});

test('scene construction yields between batches without losing road or building cells', async () => {
  const { sceneCells } = await import('../src/graphics.js');
  const cells = Array.from({ length: 25 }, (_, i) => i);
  let frames = 0;
  globalThis.requestAnimationFrame = (callback) => {
    frames++;
    queueMicrotask(callback);
  };
  try {
    const seen = [];
    for await (const value of sceneCells(cells.values())) seen.push(value);
    assert.deepEqual(seen, cells);
    assert.ok(frames >= 2);
  } finally {
    delete globalThis.requestAnimationFrame;
  }
});
