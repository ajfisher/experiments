const sounds = [
  ['kick', 'Deep kick', 'Drums'],
  ['snare', 'Snare', 'Drums'],
  ['clap', 'Clap', 'Drums'],
  ['closedhat', 'Closed hat', 'Drums'],
  ['openhat', 'Open hat', 'Drums'],
  ['tom', 'Low tom', 'Drums'],
  ['rim', 'Rimshot', 'Percussion'],
  ['cowbell', 'Cowbell', 'Percussion'],
  ['shaker', 'Shaker', 'Percussion'],
  ['wood', 'Woodblock', 'Percussion'],
  ['bass', 'Sub bass', 'Melodic'],
  ['pluck', 'Pluck', 'Melodic'],
  ['bell', 'Glass bell', 'Melodic'],
  ['pad', 'Soft chord', 'Melodic'],
  ['acid', 'Acid bass', 'Melodic'],
  ['click', 'Click', 'Percussion'],
];
const clamp = (v, a, b) => Math.max(a, Math.min(b, Number(v) || 0));
const noteNames = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const scaleIntervals = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
const melodicSounds = new Set(['bass', 'pluck', 'bell', 'pad', 'acid']);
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
    slot = Math.floor(Math.max(0, Number(tick) || 0) / (h.barsPerChord * 16)) % 4;
  return { slot, ...describeChord(h, h.progression[slot]) };
}
function harmonyFrequencies(track, harmony, tick) {
  if (!harmony || !harmony.enabled || !melodicSounds.has(track.sound) || track.harmonicRole === 'fixed')
    return null;
  let role = track.harmonicRole || 'auto';
  if (role === 'auto')
    role = track.sound === 'pad' ? 'chord' : ['bass', 'acid'].includes(track.sound) ? 'root' : 'arp';
  const chord = currentChord(harmony, tick),
    shift = track.sound === 'bass' ? -24 : track.sound === 'acid' ? -12 : track.sound === 'bell' ? 12 : 0;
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
  steps = Math.round(clamp(steps, 1, 32));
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
function groove(name) {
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
        track('acid', 16, 5, 1, { volume: 0.45, pitch: -12 }),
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
        track('bass', 16, 2, 0, { volume: 0.6, pitch: -12, decay: 1.5 }),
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
      const steps = Math.round(clamp(t.steps || 16, 1, 32)),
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

function preset(name, harmony = harmonySettings()) {
  const state = groove(name);
  state.harmony = harmony;
  if (harmony.enabled) state.tracks.forEach(alignPitch);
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
  if (key === 'steps') {
    t.steps = value;
    t.rotation = Math.min(t.rotation, value - 1);
    if (t.manual) {
      t.pattern = Array.from({ length: value }, (_, i) => t.pattern[i] || 0);
      t.pulses = t.pattern.filter(Boolean).length;
      return;
    }
    t.pulses = Math.min(t.pulses, t.steps);
  }
  if (key === 'pulses') t.pulses = value;
  t.pattern = euclidean(t.steps, t.pulses, t.rotation);
  t.manual = false;
}

function project(raw) {
  const state = sanitise(raw?.state ?? raw);
  const scenes = Array.from({ length: 4 }, (_, i) => (raw.scenes?.[i] ? sanitise(raw.scenes[i]) : null));
  return { state, scenes };
}

if (typeof module !== 'undefined')
  module.exports = {
    preset,
    project,
    editRhythm,
    track,
    euclidean,
    harmonyFrequencies,
    currentChord,
    stepDuration,
  };
