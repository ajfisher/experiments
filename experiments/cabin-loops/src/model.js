const sounds = [
  ['kick', 'Deep kick', 'Drums'],
  ['snare', 'Snare', 'Drums'],
  ['clap', 'Clap', 'Drums'],
  ['closedhat', 'Closed hat', 'Drums'],
  ['openhat', 'Open hat', 'Drums'],
  ['tom', 'Low tom', 'Drums'],
  ['conga', 'Conga', 'Percussion'],
  ['rim', 'Rimshot', 'Percussion'],
  ['cowbell', 'Cowbell', 'Percussion'],
  ['shaker', 'Shaker', 'Percussion'],
  ['wood', 'Woodblock', 'Percussion'],
  ['bass', 'Sub bass', 'Melodic'],
  ['pluck', 'Pluck', 'Melodic'],
  ['bell', 'Glass bell', 'Melodic'],
  ['pad', 'Soft chord', 'Melodic'],
  ['acid', 'Acid bass', 'Melodic'],
  ['tines', 'E-piano', 'Melodic'],
  ['organ', 'Organ', 'Melodic'],
  ['marimba', 'Marimba', 'Melodic'],
  ['strings', 'Strings', 'Melodic'],
  ['rubber', 'Reed bass', 'Melodic'],
  ['click', 'Click', 'Percussion'],
];
const clamp = (v, a, b) => Math.max(a, Math.min(b, Number(v) || 0));
const noteNames = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const scaleIntervals = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
const melodicSounds = new Set(sounds.filter((s) => s[2] === 'Melodic').map((s) => s[0]));
const maxSteps = 128;
const pageSize = 32;
const stepsPerBar = 16;

// Keep the key, chord degrees and pacing together so the suggestions and
// the matching grooves always play the same progression.
const progressions = {
  dusk: [
    'Dusk',
    9,
    'minor',
    [1, 6, 3, 7],
    1,
    'Let a pluck pick out the chord tones over a slow bass pulse.',
  ],
  lift: ['Lift', 0, 'major', [1, 5, 6, 4], 1, 'Try bright piano stabs over a steady house kick.'],
  lounge: [
    'Lounge',
    5,
    'major',
    [2, 5, 1, 6],
    1,
    'Let the electric piano answer the bass on the offbeats.',
  ],
  tide: ['Tide', 2, 'minor', [1, 4, 7, 3], 2, 'Give the strings time to swell over the slower changes.'],
  island: ['Island', 7, 'major', [1, 4, 1, 5], 1, 'Leave space between organ chops for the bass.'],
  neon: ['Neon', 4, 'minor', [1, 7, 6, 7], 1, 'Repeat a short bass riff under a rising arpeggio.'],
  dawn: ['Dawn', 2, 'major', [1, 3, 4, 1], 2, 'Try a sparse marimba line over sustained chords.'],
  chase: ['Chase', 11, 'minor', [1, 6, 4, 5], 1, 'Pair the minor turnaround with a syncopated kick.'],
};
function suggestion(id) {
  const [name, key, mode, progression, barsPerChord, tip] = progressions[id];
  const harmony = { enabled: true, key, mode, progression: [...progression], barsPerChord };
  return { name, harmony, tip };
}
const grooves = {
  orbit: ['Orbit'],
  house: ['House', 'lift'],
  broken: ['Broken', 'chase'],
  drift: ['Drift', 'tide'],
  odd: ['Odd time'],
  lofi: ['Lo-fi', 'lounge'],
  dub: ['Dub', 'island'],
  lagoon: ['Lagoon', 'dawn'],
  neon: ['Neon', 'neon'],
  cloud: ['Clouds', 'dusk'],
};
const defaults = { enabled: false, key: 9, mode: 'minor', progression: [1, 6, 3, 7], barsPerChord: 1 };
function harmonySettings(h = {}) {
  const mode = h.mode === 'major' ? 'major' : 'minor';
  const key = Number.isFinite(Number(h.key)) ? ((Math.round(Number(h.key)) % 12) + 12) % 12 : 9;
  const progression = Array.from({ length: 4 }, (_, i) =>
    Math.round(clamp((h.progression || defaults.progression)[i] || defaults.progression[i], 1, 7)),
  );
  return {
    enabled: !!h.enabled,
    key,
    mode,
    progression,
    barsPerChord: [1, 2, 4].includes(Number(h.barsPerChord)) ? Number(h.barsPerChord) : 1,
  };
}
function describeChord(harmony, degree) {
  const h = harmonySettings(harmony),
    d = Math.round(clamp(degree || 1, 1, 7)) - 1,
    scale = scaleIntervals[h.mode];
  const interval = (n) => scale[n % 7] + Math.floor(n / 7) * 12;
  const third = interval(d + 2) - interval(d),
    fifth = interval(d + 4) - interval(d);
  const quality = third === 3 ? (fifth === 6 ? 'diminished' : 'minor') : 'major';
  let roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][d];
  if (quality !== 'major') roman = roman.toLowerCase();
  if (quality === 'diminished') roman += '°';
  const pitchClass = (h.key + scale[d]) % 12,
    root = 48 + pitchClass;
  return {
    degree: d + 1,
    roman,
    name: noteNames[pitchClass] + (quality === 'minor' ? 'm' : quality === 'diminished' ? 'dim' : ''),
    notes: [root, root + third, root + fifth],
    root,
  };
}
function currentChord(harmony, tick = 0) {
  const h = harmonySettings(harmony),
    slot = Math.floor(Math.max(0, Number(tick) || 0) / (h.barsPerChord * stepsPerBar)) % 4;
  return { slot, ...describeChord(h, h.progression[slot]) };
}
function harmonyFrequencies(track, harmony, tick) {
  if (!harmony || !harmony.enabled || !melodicSounds.has(track.sound) || track.harmonicRole === 'fixed')
    return null;
  let role = track.harmonicRole || 'auto';
  if (role === 'auto')
    role = ['pad', 'tines', 'organ', 'strings'].includes(track.sound)
      ? 'chord'
      : ['bass', 'acid', 'rubber'].includes(track.sound)
        ? 'root'
        : 'arp';
  const chord = currentChord(harmony, tick),
    shift =
      track.sound === 'bass'
        ? -24
        : ['acid', 'rubber'].includes(track.sound)
          ? -12
          : track.sound === 'bell'
            ? 12
            : 0;
  let notes = [chord.root];
  if (role === 'chord') notes = chord.notes;
  if (role === 'arp') {
    const steps = Math.max(1, Math.round(track.steps || 16)),
      pattern = track.pattern || [],
      position = tick % steps;
    let hits = 0,
      previous = 0;
    for (let i = 0; i < steps; i++) {
      if (pattern[i]) {
        hits++;
        if (i < position) previous++;
      }
    }
    const index = (Math.floor(tick / steps) * hits + previous) % 3;
    notes = [chord.notes[index]];
  }
  return notes.map((n) => 440 * Math.pow(2, (n + shift - 69) / 12));
}
function swingValue(s) {
  const v = Number(s) || 0;
  return clamp(v > 1 ? v / 100 : v, 0, 0.65);
}
function stepDuration(state, tick) {
  return (
    (60 / clamp(state.bpm || 110, 30, 300) / 4) * (1 + (tick % 2 === 0 ? 1 : -1) * swingValue(state.swing))
  );
}
function euclidean(steps, hits, rotation = 0) {
  steps = Math.round(clamp(steps, 1, maxSteps));
  hits = Math.round(clamp(hits, 0, steps));
  rotation = ((Math.round(rotation) % steps) + steps) % steps;
  const base = Array.from({ length: steps }, (_, i) => (hits > 0 && (i * hits) % steps < hits ? 1 : 0));
  return base.map((_, i) => base[(i - rotation + steps) % steps]);
}
function track(sound, steps, pulses, rotation = 0, extra = {}) {
  return {
    sound,
    steps,
    pulses,
    rotation,
    pattern: euclidean(steps, pulses, rotation),
    volume: 0.68,
    pan: 0,
    pitch: 0,
    decay: 1,
    mute: false,
    solo: false,
    manual: false,
    harmonicRole: 'auto',
    ...extra,
  };
}
// One character per sixteenth. X is an accent and x is an ordinary hit.
function phrase(sound, score, volume, extra = {}) {
  const pattern = Array.from(score.replaceAll(' ', ''), (c) => (c === 'X' ? 2 : c === 'x' ? 1 : 0));
  return track(sound, pattern.length, pattern.filter(Boolean).length, 0, {
    volume,
    manual: true,
    pattern,
    ...extra,
  });
}
function groove(name) {
  if (name === 'lofi')
    return {
      bpm: 82,
      swing: 0.26,
      tracks: [
        phrase('kick', 'X... ..x. .x.. ..x.', 0.74),
        phrase('snare', '.... X... ...x X...', 0.44, { pitch: -3, decay: 0.8 }),
        phrase('closedhat', 'x.x. x.xx x.x. X.x.', 0.3, { pan: 0.18, pitch: -4 }),
        phrase('rubber', 'x... ..x. x... .x..', 0.56),
        phrase('tines', 'X... ...x ..x. ....', 0.52, { decay: 1.5 }),
        phrase('bell', '.... .... ..x. .... .... ...x .... .x..', 0.22, { pan: -0.34 }),
      ],
    };
  if (name === 'dub')
    return {
      bpm: 92,
      swing: 0.12,
      tracks: [
        phrase('kick', '.... .... X... ..x.', 0.81),
        phrase('rim', '.... .... X... ....', 0.5),
        phrase('openhat', '.... ..x. .... ..x.', 0.24, { decay: 0.7 }),
        phrase('bass', 'X..x .... ..x. .x..', 0.72, { decay: 1.5 }),
        phrase('organ', '..x. ..x. ..x. ..x.', 0.45, { decay: 0.55 }),
        phrase('conga', '.... .x.. ...x ...X', 0.41, { pan: 0.22 }),
      ],
    };
  if (name === 'lagoon')
    return {
      bpm: 106,
      swing: 0.08,
      tracks: [
        phrase('kick', 'X... ..x. ..x. ....', 0.69),
        phrase('conga', '...x .... x..x ..X.', 0.42, { pitch: 3 }),
        track('shaker', 12, 7, 2, { volume: 0.34, pan: -0.3 }),
        phrase('rubber', 'x... ..x. .... x...', 0.52, { decay: 1.25 }),
        phrase('marimba', 'X..x ..x. ..x. x..x', 0.58, { pan: 0.25 }),
        phrase('strings', 'x... .... x... ....', 0.36, { decay: 1.65 }),
      ],
    };
  if (name === 'neon')
    return {
      bpm: 128,
      swing: 0,
      tracks: [
        track('kick', 16, 4, 0, { volume: 0.76 }),
        track('clap', 16, 2, 4, { volume: 0.5 }),
        phrase('closedhat', '..X. ..X. ..X. .xXx', 0.45),
        phrase('rubber', '..x. ..x. ..x. ..xx', 0.55, { decay: 0.65 }),
        phrase('pluck', 'X.x. x.x. X.x. xx.x', 0.39, { pitch: 12, decay: 0.6, pan: -0.24 }),
        phrase('strings', 'X... .... ..x. ....', 0.37, { decay: 1.35 }),
      ],
    };
  if (name === 'cloud')
    return {
      bpm: 68,
      swing: 0,
      tracks: [
        track('shaker', 13, 3, 0, { volume: 0.21, pan: 0.4 }),
        phrase('bass', 'x... .... .... ....', 0.55, { decay: 2 }),
        phrase('strings', 'X... .... x... ....', 0.52, { decay: 2 }),
        track('bell', 15, 2, 1, { volume: 0.33, pan: -0.4, decay: 2 }),
        track('marimba', 7, 2, 0, { volume: 0.38, pan: 0.28, decay: 1.6 }),
        phrase('tines', '.... x... .... .... ..x. .... .... x...', 0.33, { decay: 1.8 }),
      ],
    };

  if (name === 'house')
    return {
      bpm: 124,
      swing: 0,
      master: 0.7,
      tracks: [
        track('kick', 16, 4, 0, { volume: 0.82 }),
        track('clap', 16, 2, 4),
        track('closedhat', 16, 8, 0, { volume: 0.45 }),
        track('openhat', 16, 4, 2, { volume: 0.35 }),
        track('bass', 16, 3, 2, { pitch: 0, decay: 0.6 }),
        track('pluck', 16, 5, 1, { pitch: 7, volume: 0.35 }),
      ],
    };
  if (name === 'broken')
    return {
      bpm: 138,
      swing: 0.18,
      master: 0.7,
      tracks: [
        track('kick', 16, 5, 0),
        track('snare', 16, 2, 4, { volume: 0.7 }),
        track('closedhat', 16, 11, 0, { volume: 0.42 }),
        track('rim', 16, 3, 3, { volume: 0.44, pan: -0.3 }),
        track('acid', 16, 5, 1, { volume: 0.45 }),
        track('bell', 16, 2, 5, { volume: 0.28, pitch: 7 }),
      ],
    };
  if (name === 'drift')
    return {
      bpm: 74,
      swing: 0,
      master: 0.65,
      tracks: [
        track('kick', 16, 2, 0, { volume: 0.58 }),
        track('shaker', 12, 5, 0, { volume: 0.28, pan: 0.25 }),
        track('pad', 32, 2, 0, { volume: 0.5, decay: 2 }),
        track('bell', 15, 3, 0, { volume: 0.33, pitch: 7, decay: 2, pan: -0.3 }),
        track('pluck', 16, 3, 4, { volume: 0.4, pitch: 12, decay: 1.7 }),
        track('bass', 16, 2, 0, { volume: 0.6, decay: 1.5 }),
      ],
    };
  if (name === 'odd')
    return {
      bpm: 108,
      swing: 0,
      master: 0.7,
      tracks: [
        track('kick', 16, 4),
        track('wood', 7, 3, 0, { volume: 0.5, pan: -0.3 }),
        track('rim', 11, 4, 1, { volume: 0.45, pan: 0.3 }),
        track('cowbell', 13, 5, 0, { volume: 0.25 }),
        track('tom', 9, 2, 0, { volume: 0.5 }),
        track('pluck', 15, 4, 1, { volume: 0.35, pitch: 7 }),
      ],
    };
  return {
    bpm: 112,
    swing: 0,
    master: 0.7,
    tracks: [
      track('kick', 16, 4, 0, { volume: 0.8 }),
      track('snare', 16, 2, 4, { volume: 0.58 }),
      track('closedhat', 16, 9, 0, { volume: 0.42, pan: 0.12 }),
      track('wood', 12, 5, 0, { volume: 0.43, pan: -0.3 }),
      track('bass', 16, 3, 0, { volume: 0.57, decay: 0.7 }),
      track('pluck', 16, 5, 2, { volume: 0.38, pitch: 7, pan: 0.25 }),
    ],
  };
}
function sanitise(raw) {
  if (!raw || !Array.isArray(raw.tracks) || !raw.tracks.length)
    throw new Error('This file does not contain a Cabin Loops project.');
  const soundIds = sounds.map(([id]) => id);
  return {
    bpm: Math.round(clamp(raw.bpm || 112, 40, 240)),
    swing: clamp(raw.swing, 0, 0.65),
    master: clamp(raw.master === undefined ? 0.7 : raw.master, 0, 1),
    harmony: harmonySettings(raw.harmony || {}),
    tracks: raw.tracks.slice(0, 12).map((t) => {
      const steps = Math.round(clamp(t.steps || 16, 1, maxSteps)),
        pulses = Math.round(clamp(t.pulses, 0, steps)),
        rotation = Math.round(clamp(t.rotation, 0, steps - 1));
      const loop = track(soundIds.includes(t.sound) ? t.sound : 'kick', steps, pulses, rotation, {
        volume: clamp(t.volume === undefined ? 0.68 : t.volume, 0, 1),
        pan: clamp(t.pan, -1, 1),
        pitch: Math.round(clamp(t.pitch, -24, 24)),
        decay: clamp(t.decay || 1, 0.2, 2),
        mute: !!t.mute,
        solo: !!t.solo,
        manual: !!t.manual,
        harmonicRole: ['auto', 'root', 'arp', 'chord', 'fixed'].includes(t.harmonicRole)
          ? t.harmonicRole
          : 'auto',
        pattern: Array.isArray(t.pattern)
          ? Array.from({ length: steps }, (_, i) => Math.round(clamp(t.pattern[i], 0, 2)))
          : euclidean(steps, pulses, rotation),
      });
      loop.pulses = loop.pattern.filter(Boolean).length;
      return loop;
    }),
  };
}

function alignPitch(t) {
  if (melodicSounds.has(t.sound) && t.harmonicRole !== 'fixed') t.pitch = Math.round(t.pitch / 12) * 12;
}

function preset(name) {
  const state = groove(name);
  const id = grooves[name][1];
  state.master ??= 0.7;
  state.harmony = id ? suggestion(id).harmony : harmonySettings();
  if (state.harmony.enabled) state.tracks.forEach(alignPitch);
  return state;
}

// Keep accents and custom spacing when turning a pattern or extending its length.
function editRhythm(t, key, value) {
  if (key === 'rotation') {
    const offset = t.rotation - value;
    t.pattern = t.pattern.map((_, i) => t.pattern[(i + offset + t.steps) % t.steps]);
    t.rotation = value;
    return;
  }
  if (key === 'steps') return resizeLoop(t, value);
  if (key === 'pulses') t.pulses = value;
  t.pattern = euclidean(t.steps, t.pulses, t.rotation);
  t.manual = false;
}

// Length shortcuts repeat the existing phrase so doubling a bar keeps its groove.
function resizeLoop(t, steps) {
  const old = t.pattern;
  t.steps = Math.round(clamp(steps, 1, maxSteps));
  t.pattern = Array.from({ length: t.steps }, (_, i) => old[i % old.length]);
  t.pulses = t.pattern.filter(Boolean).length;
  t.rotation %= t.steps;
  t.manual = true;
}

function project(raw) {
  const state = sanitise(raw?.state ?? raw);
  const scenes = Array.from({ length: 4 }, (_, i) => (raw.scenes?.[i] ? sanitise(raw.scenes[i]) : null));
  return { state, scenes };
}

if (typeof module !== 'undefined')
  module.exports = {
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
  };
