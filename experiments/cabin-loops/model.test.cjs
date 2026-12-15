const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  preset,
  sounds,
  grooves,
  progressions,
  suggestion,
  maxSteps,
  resizeLoop,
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
  assert.deepEqual(t.pattern, [2, 1, 0, 0, 0, 2, 1]);
  editRhythm(t, 'steps', 1);
  assert.equal(t.pulses, 1);
  editRhythm(t, 'pulses', 0);
  assert.deepEqual(t.pattern, [0]);
  assert.equal(t.manual, false);
});
test('Euclidean rhythms distribute the requested hits at every length', () => {
  for (let n = 1; n <= maxSteps; n++)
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
  assert.equal(t.pattern.length, maxSteps);
  assert.equal(t.pulses, 2);
  assert.equal(t.sound, 'kick');
});
test('swing preserves bar length and harmony follows elapsed bars', () => {
  const state = preset('broken');
  const h = { ...suggestion('dusk').harmony, barsPerChord: 2 };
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

test('length shortcuts extend one instrument to 32 beats without dropping accents', () => {
  const { tracks } = preset('orbit');
  const t = tracks[0];
  t.pattern[0] = 2;
  const first = t.pattern.slice();
  resizeLoop(t, 32);
  assert.deepEqual(t.pattern, [...first, ...first]);
  assert.equal(t.pulses, 8);
  assert.equal(tracks[1].steps, 16);
  resizeLoop(t, 128);
  assert.equal(t.pulses, 32);
  assert.equal(t.pattern[112], 2);
  editRhythm(t, 'rotation', 127);
  assert.equal(t.pattern[127], 2);
  resizeLoop(t, 7);
  assert.equal(t.pattern.length, 7);
  assert.ok(t.rotation < 7);
  assert.equal(t.pulses, t.pattern.filter(Boolean).length);
});

test('grooves include unique chord recommendations and restore all 22 sounds', () => {
  assert.equal(sounds.length, 22);
  for (const [sound] of sounds)
    assert.equal(project({ tracks: [track(sound, 16, 4)] }).state.tracks[0].sound, sound);
  const paired = new Set();
  const voices = new Set();
  for (const [id, [, idea]] of Object.entries(grooves)) {
    const state = preset(id);
    assert.deepEqual(project({ state }).state, state);
    assert.equal(state.harmony.enabled, !!idea);
    if (idea) {
      paired.add(idea);
      assert.deepEqual(state.harmony, suggestion(idea).harmony);
      assert.ok(state.tracks.some((t) => harmonyFrequencies(t, state.harmony, 0)));
      state.harmony.progression[0] = 7;
      assert.notEqual(preset(id).harmony.progression[0], 7);
    }
    for (const t of state.tracks) voices.add(t.sound);
  }
  assert.deepEqual(paired, new Set(Object.keys(progressions)));
  for (const id of ['tines', 'rubber', 'conga', 'marimba', 'strings', 'organ']) assert.ok(voices.has(id));
  const h = suggestion('lounge').harmony;
  assert.deepEqual(
    [0, 16, 32, 48].map((i) => currentChord(h, i).name),
    ['Gm', 'C', 'F', 'Dm'],
  );
  for (const sound of ['tines', 'organ', 'strings', 'marimba', 'rubber']) {
    const t = track(sound, 16, 4);
    const notes = harmonyFrequencies(t, h, 0);
    assert.equal(notes.length, ['tines', 'organ', 'strings'].includes(sound) ? 3 : 1);
    assert.ok(notes.every((x) => Number.isFinite(x) && x > 0));
    t.harmonicRole = 'fixed';
    assert.equal(harmonyFrequencies(t, h, 0), null);
  }
});
