function drawChords() {
  const h = state.harmony;
  $('key').innerHTML = options(
    noteNames.map((name, i) => [i, name]),
    h.key,
  );
  $('mode').value = h.mode;
  $('rate').value = h.barsPerChord;
  $('toggle-chords').setAttribute('aria-pressed', h.enabled);
  $('toggle-chords').textContent = h.enabled ? 'Chords on' : 'Chords off';
  $('harmony').setAttribute('aria-pressed', h.enabled);
  const degrees = Array.from({ length: 7 }, (_, i) => {
    const { roman, name } = describeChord(h, i + 1);
    return [i + 1, roman + ' · ' + name];
  });
  $('progression').innerHTML = h.progression
    .map((d, i) => `<label>Chord ${i + 1}<select data-slot="${i}">${options(degrees, d)}</select></label>`)
    .join('');
  $('audition').hidden = playing;
  let tip = 'Pick a starting point or make your own with the four chord slots.';
  $('ideas').innerHTML = Object.keys(progressions)
    .map((id) => {
      const { name, harmony, tip: idea } = suggestion(id);
      const chords = harmony.progression.map((degree) => describeChord(harmony, degree).name).join(' · ');
      const matches =
        h.enabled &&
        h.mode === harmony.mode &&
        h.key === harmony.key &&
        h.barsPerChord === harmony.barsPerChord &&
        h.progression.every((degree, i) => degree === harmony.progression[i]);
      if (matches) tip = idea;
      return `<button data-prog="${id}" aria-pressed="${matches}">
       <b>${name}</b><span>${noteNames[harmony.key]} ${harmony.mode}</span>
       <small>${chords}</small></button>`;
    })
    .join('');
  $('chord-tip').textContent = tip;
  markChord();
}
function markChord() {
  const h = state.harmony;
  const chord = currentChord(h, Math.max(tick, 0));
  $('harmony').querySelector('span').textContent = h.enabled ? chord.name : 'Chords';
  $('harmony').title = h.enabled ? 'Chords · ' + chord.name : 'Chords off';
  Array.from($('progression').children).forEach((label, i) =>
    label.classList.toggle('lit', h.enabled && chord.slot === i),
  );
}
$('chords').onchange = ({ target }) => {
  if (!playing) engine.stop();
  checkpoint();
  const h = state.harmony;
  if (target.dataset.slot !== undefined) h.progression[target.dataset.slot] = +target.value;
  else if (target.id === 'rate') h.barsPerChord = +target.value;
  else if (target.id === 'key') h.key = +target.value;
  else h.mode = target.value;
  changed();
  drawChords();
  const slot = target.dataset.slot;
  if (slot !== undefined) $('progression').querySelector(`[data-slot="${slot}"]`).focus();
};
$('chords').onclick = (e) => {
  const button = e.target.closest('button');
  if (!button || !(button.id === 'toggle-chords' || button.dataset.prog)) return;
  checkpoint();
  const h = state.harmony;
  if (!h.enabled) state.tracks.forEach(alignPitch);
  if (button.dataset.prog) state.harmony = suggestion(button.dataset.prog).harmony;
  else h.enabled = !h.enabled;
  changed();
  render();
  if (button.dataset.prog) {
    $('ideas').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
    audition();
  } else if (!playing) engine.stop();
};
function audition() {
  if (!playing)
    engine.audition({ ...state.harmony, enabled: true }, state.master).catch((err) => toast(err.message));
}
$('audition').onclick = audition;
$('chords').onclose = () => {
  if (!playing) engine.stop();
};
function drawScenes() {
  $('slots').innerHTML = scenes
    .map(
      (s, i) => `<div class="actions"><b>${'ABCD'[i]}</b>
 ${s ? `<button data-recall="${i}">Recall · ${s.bpm} BPM</button>` : ''}
 <button data-store="${i}">${s ? 'Replace' : 'Save here'}</button></div>`,
    )
    .join('');
}
$('slots').onclick = (e) => {
  const { store, recall } = e.target.dataset;
  if (store === undefined && recall === undefined) return;
  checkpoint();
  if (store !== undefined) {
    scenes[store] = clone(state);
    toast('Saved scene ' + 'ABCD'[store]);
  } else {
    state = clone(scenes[recall]);
    selected = 0;
    grooveName = '';
    toast('Recalled scene ' + 'ABCD'[recall]);
  }
  render();
  save();
};
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  globalThis.experimentAction?.('download');
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
$('save').onclick = () =>
  download(
    new Blob([JSON.stringify({ app: 'Cabin Loops', version: 3, state, scenes }, null, 2)], {
      type: 'application/json',
    }),
    'cabin-loops-project.json',
  );
$('load').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 1024 * 1024) throw new Error('Choose a project under 1 MB.');
    const imported = project(JSON.parse(await file.text()));
    checkpoint();
    ({ state, scenes } = imported);
    selected = 0;
    changed();
    render();
    $('project').close();
    toast('Project loaded');
  } catch {
    toast('Could not open that project. Choose a Cabin Loops JSON under 1 MB.');
  }
  e.target.value = '';
};
$('wav').onclick = async () => {
  const button = $('wav'),
    title = button.innerHTML;
  button.disabled = true;
  button.textContent = 'Rendering…';
  try {
    const bars = +$('bars').value,
      mix = clone(state);
    const blob = await engine.exportWav(mix, bars);
    download(blob, `cabin-loops-${mix.bpm}bpm-${bars}bars.wav`);
  } catch (e) {
    toast(e.message);
  } finally {
    button.disabled = false;
    button.innerHTML = title;
  }
};

function markTick() {
  document.querySelectorAll('.current').forEach((el) => el.classList.remove('current'));
  if (tick >= 0) {
    $('lights').children[Math.floor((tick % 16) / 4)].classList.add('current');
    document.querySelectorAll('.row').forEach((row, i) => {
      const step = tick % state.tracks[i].steps;
      row
        .querySelectorAll(`[data-step="${step}"],[data-dot="${step}"]`)
        .forEach((el) => el.classList.add('current'));
    });
    const step = tick % active().steps;
    $('pads').querySelector(`[data-step="${step}"]`)?.classList.add('current');
    document.querySelectorAll('[data-page]').forEach((button) => {
      const index = Number(button.closest('[data-row]')?.dataset.row ?? selected);
      const page = Math.floor((tick % state.tracks[index].steps) / pageSize);
      if (page === Number(button.dataset.page)) button.classList.add('current');
    });
  }
  $('bar').textContent = String(Math.floor(Math.max(tick, 0) / 16) + 1).padStart(2, '0');
  markChord();
}
let lock;
async function keepAwake() {
  if (!navigator.wakeLock || !playing || document.hidden) return;
  try {
    const token = await navigator.wakeLock.request('screen');
    if (!playing || (lock && !lock.released)) await token.release();
    else lock = token;
  } catch {
    /* Playback still works without a wake lock. */
  }
}
const timers = new Set();
function stop() {
  playing = false;
  engine.stop();
  timers.forEach(clearTimeout);
  timers.clear();
  tick = -1;
  markTick();
  $('play').classList.remove('running');
  $('play').innerHTML = icon('play') + 'Play';
  lock?.release();
  lock = null;
}
$('play').onclick = async () => {
  if (playing) return stop();
  playing = true;
  $('play').classList.add('running');
  $('play').innerHTML = icon('stop') + 'Stop';
  try {
    await engine.play(
      () => state,
      (i, time) => {
        const timer = setTimeout(
          () => {
            timers.delete(timer);
            tick = i;
            markTick();
          },
          Math.max(0, (time - engine.ctx.currentTime) * 1000),
        );
        timers.add(timer);
      },
    );
    globalThis.experimentAction?.('start');
    keepAwake();
  } catch (e) {
    stop();
    toast(e.message);
  }
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) save();
  else if (playing) {
    if (engine.ctx?.state !== 'running') stop();
    else keepAwake();
  }
});
window.addEventListener('pagehide', stop);
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !e.repeat && !e.target.closest('select,input,button,a,dialog')) {
    e.preventDefault();
    $('play').click();
  }
});
function tempo(v) {
  checkpoint();
  state.bpm = Math.round(clamp(v, 40, 240));
  changed();
  syncRanges();
}
$('bpm').onchange = (e) => (e.target.value ? tempo(e.target.value) : syncRanges());
$('bpm').onkeydown = (e) => {
  if (e.key === 'Enter') e.target.blur();
};
let taps = [];
$('tap').onclick = () => {
  const now = performance.now();
  if (now - taps.at(-1) > 2000) taps = [];
  taps.push(now);
  taps = taps.slice(-6);
  if (taps.length > 1) tempo((60000 * (taps.length - 1)) / (now - taps[0]));
  else toast('Keep tapping the beat');
};
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.insertAdjacentHTML(
    'afterbegin',
    `<button class="close" aria-label="Close">${icon('close')}</button>`,
  );
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog.close();
  });
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.open === 'chords') drawChords();
  if (b.dataset.open) $(b.dataset.open).showModal();
  if (b.dataset.mode) {
    mode = b.dataset.mode;
    drawEditor();
  }
  if (b.dataset.tempo) tempo(state.bpm + Number(b.dataset.tempo));
  if (b.dataset.action || b.dataset.step !== undefined) edit(b);
});
const small = matchMedia('(max-width: 839px), (max-width: 1000px) and (max-height: 500px)');
function arrangeMix() {
  // Move the same controls so there is only one source of values after rotation.
  const parent = small.matches ? $('mix-controls') : $('levels');
  for (const key of mixerKeys) parent.append($('range-' + key).closest('.control'));
  if (!small.matches) $('mix').close();
}
$('levels').innerHTML = mixerKeys.map(slider).join('');
small.addEventListener('change', arrangeMix);
arrangeMix();
render();
save();
