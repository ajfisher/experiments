const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { engine, page } = require('./build.cjs');

test('the drive follows the Bolte loop, both crossings and the crest at 60 fps', () => {
  const context = vm.createContext({});
  for (const file of [
    '../redshift/src/centreline.js',
    '../redshift/src/legs.js',
    '../redshift/src/race.js',
    'src/replay.js',
  ])
    vm.runInContext(readFileSync(file, 'utf8'), context);
  const frames = vm.runInContext('replay(legs[0])', context);
  assert.equal(frames.length, 1380);
  const first = frames[0],
    last = frames.at(-1);
  assert.equal(first.distance.toFixed(1), '3721.7');
  assert.equal(last.distance.toFixed(1), '5697.4');
  assert.equal(last.hits + last.misses, 0);
  assert.equal(last.near - first.near, 2);
  assert.equal(last.passes - first.passes, 9);
  for (let i = 1; i < frames.length; i++) {
    assert.ok(frames[i].distance > frames[i - 1].distance);
    assert.ok(Math.abs(frames[i].time - frames[i - 1].time - 1 / 60) < 1e-10);
  }
  const [under, over, crest] = [3910, 4670, 5516].map(d => vm.runInContext('station(legs[0],' + d + ')', context));
  assert.ok(Math.hypot(under.x - over.x, under.z - over.z) < 15);
  assert.ok(over.y - under.y > 8);
  assert.ok(crest.y > over.y + 20);
});

test('the viewer uses the game renderer without the game loop or a recording dependency', () => {
  const script = engine();
  new vm.Script(script);
  assert.match(script, /gl_VertexID%3/);
  assert.match(script, /gl.drawArrays\(gl.TRIANGLES/);
  assert.doesNotMatch(script, /requestAnimationFrame\(frame\)|replayInputs|teaser-tape/);
  const instrument = require('./renderer.cjs');
  assert.throws(() => instrument('', ''), /renderer integration/);
});

test('portable page includes its assets, attribution and share metadata', () => {
  const html = page(null);
  assert.ok(!html.includes('@@'));
  assert.equal((html.match(/data:font\/woff2;base64/g) || []).length, 2);
  for (const credit of ['OpenStreetMap', 'Vicmap Transport', 'City of Melbourne', 'OFL', 'opendatacommons.org'])
    assert.ok(html.includes(credit), credit);
  assert.ok(html.includes('https://experiments.ajf.io/redshift-3d/share.png'));
  assert.ok(html.includes('https://experiments.ajf.io/redshift/'));
  assert.ok(!html.includes('<script src='));
  const share = readFileSync('src/share.png');
  assert.deepEqual([share.readUInt32BE(16), share.readUInt32BE(20)], [1200, 630]);
});
