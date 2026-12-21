const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./src/design.js');

const points = [
  [255, 36],
  [0, 255],
];
const bulbs = { ...D.strand(5), style: 3, pattern: 5, speed: 10, power: 37, points };
const trim = { type: 'tinsel', style: 5, points };
const star = { type: 'top', item: 3 };
const ball = { type: 'ornament', item: 0, at: [33, 175] };
const restore = (...pieces) => D.decode(D.encode({ ...D.defaults(), pieces }));

test('share hash restores the room, tree and ordered pieces, including independent light settings', () => {
  const design = {
    room: 1,
    size: 2,
    theme: 6,
    day: 2,
    fire: false,
    brightness: 0,
    pieces: [ball, bulbs, trim, { ...D.strand(0), points }, star],
  };
  const hash = D.encode(design);
  assert.match(hash, /^#fir1-[\w-]+$/);
  assert.deepEqual(D.decode(hash), design);
  assert.deepEqual(restore(), D.defaults());
});

test('unknown, truncated, oversized and checksum-damaged links fail closed', () => {
  const hash = D.encode(D.defaults());
  const bytes = Buffer.from(hash.slice(6), 'base64url');
  bytes[0] ^= 1; // A different, still valid room with the old checksum.
  for (const bad of [
    '',
    hash.replace('fir1', 'fir2'),
    hash.slice(0, -1),
    '#fir1-' + 'A'.repeat(4097),
    '#fir1-' + bytes.toString('base64url'),
  ]) {
    assert.equal(D.decode(bad), null);
  }
});

test('even a valid checksum cannot admit bad indices, duplicate toppers or incomplete coordinates', () => {
  for (const settings of [
    { room: 2 },
    { size: 3 },
    { theme: 255 },
    { day: 3 },
    { fire: 2 },
    { brightness: 101 },
  ]) {
    assert.equal(D.decode(D.encode({ ...D.defaults(), ...settings })), null);
  }
  for (const piece of [
    { ...ball, item: D.ornaments.length },
    { ...ball, at: [0, 35] },
    { ...star, item: D.toppers.length },
    { ...trim, style: D.tinsel.length },
    { ...bulbs, pattern: D.patterns.length },
    { ...bulbs, palette: D.lights.length },
    { ...bulbs, style: D.styles.length },
    { ...bulbs, speed: 0 },
    { ...bulbs, power: 101 },
    { ...trim, points: [[8, 120], [9]] },
  ])
    assert.equal(restore(piece), null, JSON.stringify(piece));
  assert.equal(restore(star, star), null);
});

test('attachment budget counts every anchor and also limits each strand', () => {
  const strand = (n) => ({ ...trim, points: Array(n).fill([12, 201]) });
  for (const n of [0, 1, 81]) assert.equal(restore(strand(n)), null);
  const full = Array(5).fill(strand(80));
  assert.equal(D.count(full), D.limit);
  assert.deepEqual(restore(...full).pieces, full);
  assert.equal(restore(...full, ball), null);
});

test('each preview is repeatable, shareable and draws from the right collection', () => {
  for (const [theme, [, items, palette, trimStyle]] of D.themes.entries()) {
    const pieces = D.example(theme);
    assert.deepEqual(D.example(theme), pieces);
    const design = { ...D.defaults(), theme, pieces };
    assert.deepEqual(D.decode(D.encode(design)), design);
    assert.equal(pieces.find((p) => p.type === 'light').palette, palette);
    assert.equal(pieces.find((p) => p.type === 'tinsel').style, trimStyle);
    assert.ok(pieces.some((p) => p.type === 'top'));
    const used = new Set(pieces.filter((p) => p.type === 'ornament').map((p) => p.item));
    assert.ok(used.size > 1);
    if (items.length) for (const item of used) assert.ok(items.includes(item));
    else assert.ok(used.size > 6);
  }
});

test('draping takes the short arc across zero, sagging only between the endpoints', () => {
  assert.deepEqual(D.anchor(-D.turn / 256, 0), [255, 36]);
  assert.deepEqual(D.anchor(D.turn, 2), [0, 255]);
  const a = [248, 204],
    b = [8, 102];
  assert.deepEqual(D.drape(a, b, 0), [D.angle(a), 0.8]);
  assert.equal(D.drape(a, b, 1)[1], 0.4);
  const [angle, height] = D.drape(a, b, 0.5);
  assert.ok(Math.abs(angle - D.turn) < 1e-12);
  assert.ok(height < 0.6 && height > 0.5);
  assert.deepEqual(D.drape(b, a, 0.5), [0, height]);
});

test('patterns respect power and speed, with distinct spatial and temporal rhythms', () => {
  const rhythms = D.patterns.map((name, pattern) => {
    const level = (i, t, speed = 5) => D.lightLevel({ pattern, power: 50, speed }, i, t);
    const samples = [level(0, 0), level(1, 0), level(0, 0.5), level(1, 0.5)];
    assert.ok(
      samples.every((n) => n >= 0 && n <= 0.5),
      name,
    );
    assert.equal(level(0, 0.5), level(0, 0.25, 10));
    if (name === 'Steady') assert.deepEqual(samples, [0.5, 0.5, 0.5, 0.5]);
    else assert.notEqual(samples[0], samples[2], name);
    if (name === 'Alternate') assert.ok(samples[0] > samples[1] && samples[2] < samples[3]);
    if (name === 'Breathing') assert.equal(samples[2], samples[3]);
    return samples.join(',');
  });
  assert.equal(new Set(rhythms).size, D.patterns.length);
});

test('circle the tree continuously through the seam at every height', () => {
  for (const height of D.sizes) {
    let pos = { x: 0, z: 3 };
    const pitch = -0.31;
    for (let i = 1; i <= 256; i++) {
      const next = D.circle(pos, pitch, height, D.turn / 256, 0);
      assert.equal(D.anchor(next.angle, 0.5)[0], i % 256);
      assert.ok(Math.abs(Math.hypot(next.x, next.z) - 3) < 1e-10);
      assert.ok(Math.abs(next.pitch - pitch) < 1e-10);
      pos = next;
    }
    const back = D.circle(pos, pitch, height, -D.turn / 256, 0);
    assert.equal(D.anchor(back.angle, 0.5)[0], 255);
  }
});

test('circle keeps radial movement clear of branches and walls and holds aim height', () => {
  for (const height of D.sizes) {
    const near = D.circle({ x: 4, z: 0 }, 0.32, height, 0, -10);
    assert.ok(near.x > height * 0.46);
    const far = D.circle(near, near.pitch, height, 0, 10);
    assert.equal(far.x, 4.48);
    assert.ok(Math.abs(Math.tan(far.pitch) * far.x - 4 * Math.tan(0.32)) < 1e-10);
  }
});

const lightGrid = require('./src/illumination.js');
test('branch light tracks bulb colours and power without losing contact shadows', () => {
  const grid = lightGrid();
  const at = { x: 0.025, y: 1.025, z: 0.225 };
  const warm = { at, power: 1, color: { r: 1, g: 0.25, b: 0 } };
  const blue = { at, power: 0, color: { r: 0, g: 0, b: 1 } };
  const centre = 4 * (22 + grid.width * (20 + grid.height * 26));
  const rgba = () => Array.from(grid.pixels.slice(centre, centre + 4));
  grid.arrange({ lamps: [warm, blue], reflectors: [{ centre: at, radius: 0.065 }] });
  assert.ok(grid.update());
  const [r, g, b, a] = rgba();
  assert.deepEqual([r, g, b], [255, 64, 0]);
  assert.ok(a > 245);
  assert.ok(grid.pixels[centre + 4] < r && grid.pixels[centre + 4] > 0);
  assert.equal(grid.pixels[centre + 20], 0);
  assert.equal(grid.update(), false);
  warm.power = 0;
  blue.power = 0.5;
  grid.update();
  assert.deepEqual(rgba(), [0, 0, 128, a]);
  grid.arrange({ lamps: [], reflectors: [] });
  grid.update();
  assert.ok(grid.pixels.every((x) => !x));
});
