const assert = require('node:assert/strict');
const test = require('node:test');
const { bake, packLighting, width, height, cell } = require('./bake.cjs');
const decodeBakes = require('./src/bounce.js');

function at(data, x, y, z) {
  const col = (v) => Math.floor((6 + v) / cell);
  const i = 4 * (col(x) + width * (Math.floor(y / cell) + height * col(z)));
  return Array.from(data.subarray(i, i + 4));
}

test('light bake separates the windows, reading lamps, hearth and occlusion in both rooms', async () => {
  const { pixels } = await decodeBakes({ width, height, rooms: [0, 1].map(packLighting) });
  for (const data of pixels) {
    const [sky, lamps, fire, space] = at(data, 0, 1, 0);
    assert.ok(at(data, -2, 1.4, -4.9)[0] > sky * 1.5);
    assert.ok(at(data, -4.93, 1.15, -4.9)[1] > lamps * 2);
    assert.ok(at(data, 2.42, 0.72, -4.65)[2] > fire * 4);
    assert.ok(at(data, -5.95, 0.05, -5.95)[3] < space * 0.4);
  }
  assert.notDeepEqual(at(pixels[0], 0, 1, 0), at(pixels[1], 0, 1, 0));
  assert.ok(bake(0).equals(pixels[0]), 'Baking is repeatable and compression is lossless');
});
test('diffuse bounces bring firelight to the far side of the room', () => {
  const direct = at(bake(0, 0), 0, 1, 3.4);
  const indirect = at(bake(0), 0, 1, 3.4);
  assert.ok(indirect[2] > direct[2]);
  assert.equal(indirect[3], direct[3]);
});
