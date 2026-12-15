const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  preset,
  project,
  editRhythm,
  track,
  euclidean,
  harmonyFrequencies,
  currentChord,
  stepDuration,
} = require('./src/model.js');

test('manual rotation preserves accents, spacing and hit count', () => {
  const t = track('bell', 5, 2, 0, { manual: true, pattern: [2, 1, 0, 0, 0] });
  editRhythm(t, 'rotation', 4);
  assert.deepEqual(t.pattern, [1, 0, 0, 0, 2]);
  editRhythm(t, 'rotation', 0);
  assert.deepEqual(t.pattern, [2, 1, 0, 0, 0]);
  editRhythm(t, 'steps', 7);
  assert.deepEqual(t.pattern, [2, 1, 0, 0, 0, 0, 0]);
  editRhythm(t, 'steps', 1);
  assert.equal(t.pulses, 1);
  editRhythm(t, 'pulses', 0);
  assert.deepEqual(t.pattern, [0]);
  assert.equal(t.manual, false);
});
test('Euclidean rhythms distribute the requested hits at every length', () => {
  for (let n = 1; n <= 32; n++)
    for (let k = 0; k <= n; k++) {
      const hits = euclidean(n, k, n - 1).flatMap((v, i) => (v ? [i] : []));
      assert.equal(hits.length, k);
      const gaps = hits.map((i, j) => (hits[j + 1] ?? hits[0] + n) - i);
      assert.ok(Math.max(...gaps) - Math.min(...gaps) <= 1);
    }
});
test('v2 projects round trip with four scenes and validate before import', () => {
  const state = preset('drift');
  const scenes = [null, preset('odd'), preset('broken'), preset('house')];
  assert.deepEqual(project({ version: 2, state, scenes }), { state, scenes });
  assert.throws(() => project({ state, scenes: [{ tracks: [] }] }));
  assert.throws(() => project(null));
  const bad = { sound: 'invalid', steps: 999, pattern: [3, -1, 1] };
  const safe = project({ tracks: Array(15).fill(bad) });
  assert.equal(safe.state.tracks.length, 12);
  const t = safe.state.tracks[0];
  assert.equal(t.pattern.length, 32);
  assert.equal(t.pulses, 2);
  assert.equal(t.sound, 'kick');
});
test('swing preserves bar length and harmony follows elapsed bars', () => {
  const state = preset('broken');
  const h = { ...state.harmony, enabled: true, barsPerChord: 2 };
  assert.ok(Math.abs(stepDuration(state, 0) + stepDuration(state, 1) - 30 / state.bpm) < 1e-12);
  assert.deepEqual(
    [0, 31, 32, 64, 96, 128].map((i) => currentChord(h, i).name),
    ['Am', 'Am', 'F', 'C', 'G', 'Am'],
  );
  const t = track('bell', 5, 2);
  assert.equal(harmonyFrequencies(t, h, 0)[0], 440);
  assert.notEqual(harmonyFrequencies(t, h, 3)[0], 440);
  t.harmonicRole = 'fixed';
  assert.equal(harmonyFrequencies(t, h, 0), null);
});
