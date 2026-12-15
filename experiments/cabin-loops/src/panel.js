const $ = (id) => document.getElementById(id);
const colours = [
  '#ff8456',
  '#fb819f',
  '#ffc968',
  '#60d7ba',
  '#7bb9ff',
  '#bd96ff',
  '#fbaf86',
  '#f797d1',
  '#dfec82',
  '#88dbed',
  '#969cff',
  '#d989f3',
];
const engine = new LoopAudio();
const storageKey = 'cabin-loops-session-v1';
let state = preset('orbit'),
  scenes = Array(4).fill(null),
  grooveName = 'orbit';
let selected = 0,
  mode = 'rhythm',
  tick = -1,
  playing = false;
const undo = [],
  clone = (value) => JSON.parse(JSON.stringify(value));
let toastTimer;
function toast(message) {
  const box = $('toast');
  (document.querySelector('dialog[open]') || document.body).append(box);
  box.textContent = message;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (box.hidden = true), 2400);
}
try {
  const saved = localStorage.getItem(storageKey);
  if (saved) {
    const data = JSON.parse(saved);
    ({ state, scenes } = project(data));
    grooveName = data.grooveName || '';
  }
} catch {
  toast('Could not restore the last session. Load a saved project to recover it.');
}
function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ state, scenes, grooveName }));
    $('saved').textContent = 'Saved locally';
  } catch {
    $('saved').textContent = 'Save a copy via Project';
  }
}
function checkpoint() {
  undo.push(
    clone({
      state,
      scenes,
      selected,
      grooveName,
      pageNumbers: state.tracks.map((t) => offset(t) / pageSize),
    }),
  );
  if (undo.length > 40) undo.shift();
  $('undo').disabled = $('undo-scene').disabled = false;
}
function restore() {
  if (!undo.length) return;
  const snapshot = undo.pop();
  ({ state, scenes, selected, grooveName } = snapshot);
  state.tracks.forEach((t, i) => pages.set(t, snapshot.pageNumbers[i]));
  render();
  save();
}
const active = () => state.tracks[selected];
const nameOf = (t) => sounds.find(([id]) => id === t.sound)[1];
const list = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const options = (items, value) =>
  items
    .map(([v, label]) => `<option value="${v}" ${v === value ? 'selected' : ''}>${label}</option>`)
    .join('');
const action = (key, label, body = icon(key), attrs = '') =>
  `<button data-action="${key}" title="${label}" aria-label="${label}" ${attrs}>${body}</button>`;
function switches(t) {
  return ['mute', 'solo']
    .map((key) =>
      action(
        key,
        (key === 'mute' ? 'Mute ' : 'Solo ') + nameOf(t),
        key === 'mute' ? 'M' : 'S',
        `aria-pressed="${t[key]}"`,
      ),
    )
    .join('');
}
const pages = new WeakMap();
function offset(t) {
  return Math.min(pages.get(t) || 0, Math.floor((t.steps - 1) / pageSize)) * pageSize;
}
function pagesFor(t) {
  if (t.steps <= pageSize) return '';
  return (
    '<div class="pages">' +
    list(Math.ceil(t.steps / pageSize), (i) => {
      const start = i * pageSize;
      const label = start + 1 + '–' + Math.min(start + pageSize, t.steps);
      return `<button data-page="${i}" aria-label="Edit steps ${label}" aria-pressed="${offset(t) === start}">${label}</button>`;
    }) +
    '</div>'
  );
}
function pads(t) {
  const start = offset(t);
  return t.pattern
    .slice(start, start + pageSize)
    .map((v, j) => {
      const i = j + start;
      const label = ['off', 'hit', 'accent · louder hit'][v];
      return `<button data-step="${i}" class="pad v${v}" title="Step ${i + 1} · ${label}" aria-label="${nameOf(t)} step ${i + 1}, ${label}" aria-pressed="${!!v}"><span>${i + 1}</span></button>`;
    })
    .join('');
}
function duration(steps) {
  const beats = steps / 4,
    bars = steps / stepsPerBar;
  return (
    beats +
    (beats === 1 ? ' beat' : ' beats') +
    (Number.isInteger(bars) ? ' · ' + bars + (bars === 1 ? ' bar' : ' bars') : '')
  );
}
function showLength() {
  const t = active();
  $('length-title').textContent = nameOf(t) + ' length';
  $('length-now').textContent = t.steps + ' steps · ' + duration(t.steps);
  $('step-count').value = t.steps;
  $('lengths').innerHTML = [4, 8, 12, 16, 24, 32, 64, 128]
    .map(
      (n) =>
        `<button data-size="${n}" aria-pressed="${n === t.steps}">${n} steps<small>${duration(n)}</small></button>`,
    )
    .join('');
  $('length').showModal();
}
function setLength(n) {
  $('length').close();
  if (n === active().steps) return;
  checkpoint();
  resizeLoop(active(), n);
  pages.delete(active());
  changed();
  render();
}
$('lengths').onclick = (e) => {
  const button = e.target.closest('[data-size]');
  if (button) setLength(+button.dataset.size);
};
$('custom-length').onsubmit = (e) => {
  e.preventDefault();
  setLength(+$('step-count').value);
};
document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-page]');
  if (!button) return;
  selected = Number(button.closest('[data-row]')?.dataset.row ?? selected);
  pages.set(active(), Number(button.dataset.page));
  render();
});
function scope(t) {
  const points = t.pattern.map((v, i) => {
    const angle = (2 * Math.PI * i) / t.steps;
    return { x: 32 + 25 * Math.sin(angle), y: 32 - 25 * Math.cos(angle), v };
  });
  return `<svg class="scope" viewBox="0 0 64 64" aria-hidden="true">
 <circle cx="32" cy="32" r="25" stroke="#565663" fill="none"/>
 <polygon points="${points
   .filter((p) => p.v)
   .map((p) => p.x + ',' + p.y)
   .join(' ')}" stroke="currentColor" fill="currentColor" fill-opacity=".1"/>
 ${points.map(({ x, y, v }, i) => `<circle data-dot="${i}" cx="${x}" cy="${y}" fill="${v ? 'currentColor' : '#686873'}" r="${v === 2 ? 4 : v ? 3 : 1.6}"/>`).join('')}</svg>`;
}
function row(t, i) {
  const glyph =
    {
      openhat: 'closedhat',
      tom: 'kick',
      clap: 'snare',
      rim: 'snare',
      pad: 'keys',
      tines: 'keys',
      organ: 'keys',
      marimba: 'wood',
      conga: 'kick',
      rubber: 'bass',
      acid: 'bass',
      cowbell: 'bell',
    }[t.sound] || t.sound;
  const muted = t.mute || (!t.solo && state.tracks.some((tr) => tr.solo));
  return `<div class="row ${muted ? 'quiet' : ''}" data-row="${i}" style="--c:${colours[i]}">
 <button class="voice" data-action="select" aria-pressed="${selected === i}" aria-label="Edit ${nameOf(t)}${t.mute ? ', muted' : ''}${t.solo ? ', solo' : ''}">
 ${icon(glyph)}<b>${nameOf(t)}</b><em>${t.mute ? 'M' : t.solo ? 'S' : ''}</em>
 <span class="mini">${t.pattern
   .slice(offset(t), offset(t) + pageSize)
   .map((v, j) => `<i data-dot="${j + offset(t)}" class="v${v}"></i>`)
   .join('')}</span>
 </button>
 ${switches(t)}
 <div class="grid ${t.steps > 16 ? 'long' : ''}">${pads(t)}</div>
 ${action('length', 'Length of ' + nameOf(t) + ' · ' + t.steps + ' steps · ' + duration(t.steps), scope(t) + '<span>' + t.steps + ' steps ▾</span>', 'class="dial"')}
 ${pagesFor(t)}
 </div>`;
}
function drawTracks() {
  $('tracks').innerHTML =
    `<div class="ruler"><strong>Loops</strong><div class="grid">${list(16, (i) => `<span>${i + 1}</span>`)}</div><strong>Length</strong></div>` +
    state.tracks.map(row).join('');
  document.querySelectorAll('[data-action=add]').forEach((b) => (b.disabled = state.tracks.length >= 12));
  const t = active();
  $('length-strip').innerHTML =
    action('length', 'Set ' + nameOf(t) + ' length', 'Length · ' + t.steps + ' steps ▾') +
    '<span>' +
    duration(t.steps) +
    '</span>' +
    pagesFor(t);
  $('pads').innerHTML = pads(t);
  markTick();
}
const sliders = {
  steps: ['Length', 1, maxSteps, ' steps'],
  pulses: ['Hits', 0, maxSteps],
  rotation: ['Rotate', 0, maxSteps - 1],
  volume: ['Level', 0, 100, '%'],
  pitch: ['Tune', -24, 24, ' st'],
  decay: ['Decay', 0.2, 2, '×', 0.1],
  pan: ['Pan', -100, 100],
  bpm: ['Tempo', 40, 240, ' BPM'],
  swing: ['Swing', 0, 65, '%'],
  master: ['Volume', 0, 100, '%'],
};
const rhythmKeys = ['steps', 'pulses', 'rotation'];
const mixerKeys = ['bpm', 'swing', 'master'];
const percentKeys = ['volume', 'pan', 'swing', 'master'];
function slider(key) {
  const [label, min, max, , step = 1] = sliders[key];
  return `<div class="control ${key}"><label for="range-${key}">${label} <output id="out-${key}"></output></label>
 <div>${action('minus', 'Decrease ' + label, '−')}<input type="range" id="range-${key}" data-range="${key}" min="${min}" max="${max}" step="${step}">${action('plus', 'Increase ' + label, '+')}</div></div>`;
}
function syncRanges() {
  const t = active();
  document.querySelectorAll('[data-range]').forEach((el) => {
    const key = el.dataset.range;
    const value = (mixerKeys.includes(key) ? state : t)[key];
    if (key === 'pulses') el.max = t.steps;
    if (key === 'rotation') el.max = t.steps - 1;
    el.value = percentKeys.includes(key) ? Math.round(value * 100) : value;
    el.style.setProperty('--fill', ((el.value - el.min) / Math.max(1, el.max - el.min)) * 100 + '%');
    $('out-' + key).textContent = el.value + (sliders[key][3] || '');
  });
  $('bpm').value = state.bpm;
  engine.setMaster(state.master);
}
function drawEditor() {
  const t = active();
  $('editor').style.setProperty('--c', colours[selected]);
  const voices = ['Drums', 'Percussion', 'Melodic']
    .map(
      (group) =>
        `<optgroup label="${group}">${options(
          sounds.filter((s) => s[2] === group),
          t.sound,
        )}</optgroup>`,
    )
    .join('');
  const tools =
    action('duplicate', 'Duplicate loop', icon('duplicate'), state.tracks.length >= 12 ? 'disabled' : '') +
    action('remove', 'Remove loop', icon('remove'), state.tracks.length === 1 ? 'disabled' : '');
  $('channel').innerHTML =
    action('preview', 'Preview ' + nameOf(t)) +
    `<select id="sound" aria-label="Loop sound">${voices}</select>` +
    `<div class="compact">${switches(t)}</div>` +
    tools;
  document
    .querySelectorAll('[data-mode]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  const keys = mode === 'rhythm' ? [...rhythmKeys, 'volume'] : ['pitch', 'decay', 'pan', 'volume'];
  $('controls').innerHTML = keys.map(slider).join('');
  if (mode === 'sound' && melodicSounds.has(t.sound)) {
    $('controls').insertAdjacentHTML(
      'beforeend',
      `<label>Chord role <select id="role">${options(
        [
          ['auto', 'Auto'],
          ['root', 'Root note'],
          ['arp', 'Arpeggio'],
          ['chord', 'Full chord'],
          ['fixed', 'Fixed pitch'],
        ],
        t.harmonicRole,
      )}</select></label>`,
    );
  }
  if (mode === 'sound') {
    $('controls').insertAdjacentHTML('beforeend', '<div class="loop-tools">' + tools + '</div>');
  }
  syncRanges();
}
function render() {
  const focus = document.activeElement;
  const key = focus.dataset.action;
  const step = focus.dataset.step;
  const parent = focus.closest('[data-row], #channel, #pads, #length-strip');
  $('undo').disabled = $('undo-scene').disabled = !undo.length;
  $('groove').value = grooveName;
  drawTracks();
  drawEditor();
  drawChords();
  drawScenes();
  if (parent) {
    if (focus.id) {
      $(focus.id)?.focus({ preventScroll: true });
      return;
    }
    const target = parent.id ? $(parent.id) : document.querySelector(`[data-row="${parent.dataset.row}"]`);
    target
      ?.querySelector(
        focus.dataset.page !== undefined
          ? `[data-page="${focus.dataset.page}"]`
          : step !== undefined
            ? `[data-step="${step}"]`
            : `[data-action="${key}"]`,
      )
      ?.focus({ preventScroll: true });
  } else if (focus.id && !focus.isConnected) $(focus.id)?.focus({ preventScroll: true });
}
function changed() {
  grooveName = '';
  $('groove').value = '';
  save();
}
function preview(accent = 2) {
  engine.preview(active(), state, Math.max(tick, 0), accent).catch((err) => toast(err.message));
}
function edit(button) {
  const index = Number(button.closest('[data-row]')?.dataset.row ?? selected);
  const key = button.dataset.action;
  if (key === 'length') {
    if (selected !== index) {
      selected = index;
      render();
    }
    showLength();
    return;
  }
  if (key === 'select') {
    selected = index;
    render();
    return;
  }
  if (key === 'preview') {
    preview();
    return;
  }
  if (key === 'minus' || key === 'plus') {
    const input = button.parentNode.querySelector('input');
    const value = input.value;
    if (key === 'minus') input.stepDown();
    else input.stepUp();
    if (input.value !== value) {
      adjust(input);
      lastSlider = null;
    }
    return;
  }
  checkpoint();
  const t = state.tracks[index];
  if (button.dataset.step !== undefined) {
    selected = index;
    const i = +button.dataset.step;
    t.pattern[i] = (t.pattern[i] + 1) % 3;
    t.pulses = t.pattern.filter(Boolean).length;
    t.manual = true;
    if (!playing && t.pattern[i]) preview(t.pattern[i]);
  } else if (key === 'mute' || key === 'solo') t[key] = !t[key];
  else if (key === 'add') {
    state.tracks.push(track('bell', 16, 3, 0, { volume: 0.4 }));
    selected = state.tracks.length - 1;
  } else if (key === 'duplicate') {
    state.tracks.splice(selected + 1, 0, clone(t));
    selected++;
  } else if (key === 'remove') {
    state.tracks.splice(selected, 1);
    selected = Math.min(selected, state.tracks.length - 1);
  } else {
    if (key === 'random') {
      t.pulses = 1 + Math.floor(Math.random() * t.steps * 0.65);
      t.rotation = Math.floor(Math.random() * t.steps);
    }
    if (key === 'clear') t.pulses = 0;
    editRhythm(t, 'euclid');
  }
  changed();
  render();
}
let lastSlider = null;
function adjust(el) {
  if (lastSlider !== el) checkpoint();
  lastSlider = el;
  const key = el.dataset.range;
  const v = +el.value / (percentKeys.includes(key) ? 100 : 1);
  if (rhythmKeys.includes(key)) {
    if (key === 'steps') {
      // Every point of a drag starts from the same phrase. A temporary
      // shorter length must not discard notes when the slider moves back.
      Object.assign(active(), clone(undo.at(-1).state.tracks[selected]));
    }
    editRhythm(active(), key, v);
    drawTracks();
  } else if (mixerKeys.includes(key)) state[key] = v;
  else active()[key] = v;
  syncRanges();
  changed();
}
document.addEventListener('input', (e) => {
  if (e.target.dataset.range) adjust(e.target);
});
document.addEventListener('change', (e) => {
  lastSlider = null;
  if (['role', 'sound'].includes(e.target.id)) {
    checkpoint();
    const t = active();
    if (e.target.id === 'role') t.harmonicRole = e.target.value;
    else t.sound = e.target.value;
    if (state.harmony.enabled) alignPitch(t);
    preview();
    changed();
    render();
  }
});
for (const [label, withChords] of [
  ['With chords', true],
  ['Straight rhythm', false],
]) {
  const items = Object.entries(grooves)
    .filter(([, g]) => Boolean(g[1]) === withChords)
    .map(([id, [name]]) => [id, name]);
  $('groove').insertAdjacentHTML(
    'beforeend',
    `<optgroup label="${label}">${options(items, grooveName)}</optgroup>`,
  );
}
$('groove').onchange = (e) => {
  checkpoint();
  grooveName = e.target.value;
  const master = state.master;
  state = preset(grooveName);
  state.master = master;
  selected = 0;
  render();
  save();
};
$('shuffle').onclick = () => {
  checkpoint();
  for (const t of state.tracks) {
    if (t.mute) continue;
    t.pulses = clamp(t.pulses + Math.floor(Math.random() * 5) - 2, 1, t.steps);
    t.rotation = Math.floor(Math.random() * t.steps);
    editRhythm(t, 'euclid');
  }
  changed();
  render();
};
$('undo').onclick = $('undo-scene').onclick = restore;

// A horizontal sweep previews the whole range. Commit once on release so a
// scroll cannot edit notes, and Undo always removes a whole gesture.
let stroke;
document.addEventListener('pointerdown', (e) => {
  const pad = e.target.closest('.pad');
  if (!pad || !e.isPrimary || e.button !== 0) return;
  const grid = pad.parentElement;
  const index = Number(pad.closest('[data-row]')?.dataset.row ?? selected);
  const start = Number(pad.dataset.step);
  stroke = {
    grid,
    index,
    start,
    end: start,
    y: pad.getBoundingClientRect().top + pad.offsetHeight / 2,
    id: e.pointerId,
    track: state.tracks[index],
  };
  pad.setPointerCapture(e.pointerId);
});
document.addEventListener('pointermove', (e) => {
  if (!stroke || stroke.id !== e.pointerId) return;
  const { grid, y, start, track } = stroke;
  const pad = document.elementFromPoint(e.clientX, y)?.closest('.pad');
  if (pad?.parentElement !== grid || Math.abs(e.clientY - y) > pad.offsetHeight) return;
  const end = Number(pad.dataset.step);
  if (end === stroke.end) return;
  stroke.end = end;
  stroke.pattern = track.pattern.slice();
  if (end !== start)
    stroke.pattern.fill(track.pattern[start] ? 0 : 1, Math.min(start, end), Math.max(start, end) + 1);
  for (const cell of grid.children) {
    const v = stroke.pattern[Number(cell.dataset.step)];
    cell.classList.remove('v0', 'v1', 'v2');
    cell.classList.add('v' + v);
  }
});
function endStroke(e) {
  if (!stroke || stroke.id !== e.pointerId) return;
  const { grid, index, track, pattern } = stroke;
  stroke = null;
  if (!pattern || !grid.isConnected) return;
  if (e.type === 'pointerup' && state.tracks[index] === track) {
    checkpoint();
    selected = index;
    track.pattern = pattern;
    track.pulses = pattern.filter(Boolean).length;
    track.manual = true;
    changed();
  }
  // Replacing the captured pad prevents the follow-up click from toggling it.
  render();
}
document.addEventListener('pointerup', endStroke);
document.addEventListener('pointercancel', endStroke);
