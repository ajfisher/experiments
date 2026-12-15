const el = (id) => document.getElementById(id);
const canvas = el('view');
const ctx = canvas.getContext('2d', { alpha: false });
const touchScreen = matchMedia('(any-pointer:coarse)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sound = createAudio();
const input = createInput((action) => {
  if (el('controls').open) return;
  if (action === 'pause' && mode === 'driving') pause();
  else if (mode === 'title') start();
  else if (mode === 'paused') resume();
  else if (mode === 'results') start();
});
let mode = 'title',
  light = 'sunset',
  muted = false;
let legIndex = 0,
  leg = legs[0],
  run;
let scene, drawRoad, portrait, w, h;
let prev = null,
  pendingTime = 0,
  countdown = 0,
  messageEnd = 0,
  lastTick;
const pad2 = (n) => String(n).padStart(2, '0');
function clock(seconds) {
  const ticks = Math.floor(seconds * 100);
  return pad2(Math.floor(ticks / 6000)) + ':' + pad2(Math.floor(ticks / 100) % 60) + '.' + pad2(ticks % 100);
}

function record(time) {
  const key = 'redshift-time-' + leg.id;
  let best = Infinity;
  try {
    const saved = Number(localStorage.getItem(key));
    if (saved > 0) best = saved;
    if (time < best) localStorage.setItem(key, String(time));
  } catch {
    /* Timed play works without local storage. */
  }
  const result = time < best;
  best = Math.min(time ?? Infinity, best);
  el('record').textContent = Number.isFinite(best) ? 'Best time  ' + clock(best) : '';
  return result;
}

function layout() {
  portrait = innerWidth <= innerHeight;
  const ratio = Math.min(1, 960 / innerWidth, 540 / innerHeight);
  w = canvas.width = Math.round(innerWidth * ratio);
  h = canvas.height = Math.round(innerHeight * ratio);
  ctx.imageSmoothingEnabled = false;
  if (mode === 'title') scene = cover(w, h, lights[light], portrait);
  else drawRoad = trackRenderer(w, h, lights[light], leg);
  draw(performance.now());
}
function show(next) {
  mode = next;
  document.body.dataset.screen = mode;
  const title = mode === 'title',
    racing = mode === 'driving';
  for (const id of ['brand', 'menu', 'shade']) el(id).hidden = !title;
  el('hud').hidden = el('pause').hidden = !racing;
  el('overlay').hidden = title || racing;
  el('utilities').hidden = !title && !racing;
  document.activeElement?.blur();
  if (!racing) {
    input.reset();
    sound.play(false);
  }
  prev = null;
}

function title() {
  show('title');
  run = drawRoad = null;
  leg = legs[legIndex];
  canvas.setAttribute('aria-label', 'Arcade road race from ' + leg.from + ' to ' + leg.to);
  el('leg').textContent = 'Leg ' + pad2(legIndex + 1);
  el('city').textContent = leg.city;
  el('length').textContent = (leg.length / 1000).toFixed(1) + ' km';
  el('from').textContent = leg.from;
  el('to').textContent = leg.to;
  record();
  layout();
}

function start() {
  sound.unlock();
  run = newRace(leg);
  countdown = 3;
  lastTick = 4;
  messageEnd = 0;
  pendingTime = 0;
  el('notice').textContent = '';
  scene = null;
  show('driving');
  layout();
  dashboard();
}

function pause() {
  if (mode !== 'driving') return;
  show('paused');
  el('marker').textContent = leg.sections[at(leg.sections, run.distance)][1];
  el('state').textContent = 'Paused';
  el('state').focus();
  el('continue').textContent = 'Resume';
  el('restart').hidden = false;
  stats([
    ['Time', clock(run.time)],
    ['Remaining', remaining()],
    ['Score', points()],
  ]);
}

function resume() {
  show('driving');
  sound.unlock();
  sound.play(countdown <= 0);
}

function stats(lines) {
  el('stats').replaceChildren();
  for (const [label, value] of lines) {
    const name = document.createElement('span'),
      number = document.createElement('b');
    name.textContent = label;
    number.textContent = value;
    el('stats').append(name, number);
  }
}
function remaining() {
  const left = leg.length - run.distance;
  return left < 1000 ? Math.ceil(left) + ' m' : (left / 1000).toFixed(1) + ' km';
}
function points() {
  return Math.floor(run.score).toLocaleString('en-AU');
}
function finish() {
  show('results');
  el('marker').textContent = record(run.time) ? 'New best time' : leg.to;
  el('state').textContent = 'Leg complete';
  el('state').focus();
  el('continue').textContent = 'Run again';
  el('restart').hidden = true;
  stats([
    ['Time', clock(run.time)],
    ['Score', points()],
    ['Top speed', Math.round(run.peak) + ' km/h'],
    ['Overtakes', run.passes],
    ['Near misses', run.near],
    ['Crashes', run.hits],
  ]);
}

function eventCue(name) {
  sound.event(name);
  if (name === 'finish') finish();
  if (name === 'near') {
    const quips = ['That was close!', 'Paint intact!', 'Threaded it!', 'By a whisker!', 'Mirrors optional!'];
    el('notice').textContent = quips[(run.near - 1) % quips.length] + ' +' + 500 * run.chain;
    messageEnd = run.time + 1.3;
  }
  if (name === 'crash' || name === 'scrape') {
    navigator.vibrate?.(name === 'crash' ? [70, 40, 115] : 18);
    if (name === 'crash') messageEnd = 0;
  }
}

function setText(id, text) {
  if (el(id).textContent !== text) el(id).textContent = text;
}
function dashboard(controls = {}) {
  setText('road', leg.sections[at(leg.sections, run.distance)][1]);
  setText('remaining', remaining() + ' to go');
  setText('timer', clock(run.time));
  setText('points', points() + ' pts');
  setText('speed', String(Math.round(run.speed)));
  el('rpm').style.setProperty('--off', 100 - (100 * run.speed) / topSpeed + '%');
  el('progress').firstElementChild.style.width = (100 * run.distance) / leg.length + '%';
  const cue = countdown > 0 ? String(Math.ceil(countdown)) : run.time < 0.8 ? 'Go!' : run.crash ? 'Wipeout!' : '';
  setText('cue', cue);
  if (run.time >= messageEnd) {
    const gas = controls.pad ? 'Hold RT / A' : touchScreen.matches ? 'Hold gas' : 'Hold W or ↑ to accelerate';
    setText('notice', run.speed < 5 && !cue && !controls.tilt ? gas : '');
  }
}

function draw(now) {
  if (mode === 'title') {
    ctx.drawImage(scene, 0, 0);
    flyPast(ctx, w, h, lights[light], portrait, reduced ? 0 : now / 1000);
  } else drawRoad(ctx, run, reduced);
}
function frame(now) {
  const dt = prev === null ? 0 : Math.min(0.12, (now - prev) / 1000);
  prev = now;
  const controls = input.read();
  if (mode === 'driving') {
    if (countdown > 0) {
      countdown = Math.max(0, countdown - dt);
      const tick = Math.ceil(countdown);
      if (tick !== lastTick) sound.event(tick ? 'tick' : 'go');
      lastTick = tick;
      if (!countdown) sound.play(true);
    } else {
      pendingTime += dt;
      while (pendingTime >= step && !run.finished) {
        advance(run, controls, eventCue);
        pendingTime -= step;
      }
      sound.update(run.speed, run.steer, run.braking);
    }
    dashboard(controls);
    draw(now);
  } else if (mode === 'title' && !reduced) draw(now);
  requestAnimationFrame(frame);
}

// Adding another entry to legs.js enables the selector automatically.
if (legs.length > 1) {
  const select = el('leg-picker');
  legs.forEach((l, i) => select.add(new Option(l.city + ' · ' + l.from + ' → ' + l.to, i)));
  select.hidden = false;
  select.onchange = () => {
    legIndex = Number(select.value);
    title();
  };
}
el('start').onclick = el('restart').onclick = start;
el('continue').onclick = () => (mode === 'paused' ? resume() : start());
el('home').onclick = title;
el('pause').onclick = pause;
for (const b of document.querySelectorAll('[data-time]'))
  b.onclick = () => {
    light = b.dataset.time;
    for (const other of document.querySelectorAll('[data-time]')) other.setAttribute('aria-pressed', String(b === other));
    layout();
  };
for (const b of document.querySelectorAll('.help')) b.onclick = () => el('controls').showModal();
el('dismiss').onclick = el('done').onclick = () => el('controls').close();
el('tilt').onclick = async () => {
  const btn = el('tilt');
  const on = input.read().tilt;
  btn.disabled = true;
  setText('sensor', on ? 'Tilt off.' : 'Hold steady to calibrate…');
  if (on) input.disableTilt();
  const enabled = !on && (await input.tilt());
  btn.disabled = false;
  btn.textContent = enabled ? 'Disable tilt' : 'Enable tilt';
  el('centre').hidden = !enabled;
  if (!on)
    setText(
      'sensor',
      enabled
        ? 'Tilt on. Automatic gas enabled.'
        : 'No motion reading. Try HTTPS and allow motion access, or use the buttons.',
    );
};
el('centre').onclick = () => {
  input.recenter();
  setText('sensor', 'Centred. Tilt either way to steer.');
};

function icon(id, symbol, label, key) {
  el(id)
    .querySelector('use')
    .setAttribute('href', '#' + symbol);
  el(id).setAttribute('aria-label', label);
  el(id).title = label + ' (' + key + ')';
}
el('audio').onclick = () => {
  muted = !muted;
  sound.unlock();
  sound.mute(muted);
  icon('audio', muted ? 'mute' : 'volume', muted ? 'Unmute' : 'Mute', 'M');
};
el('full').hidden = !document.fullscreenEnabled;
el('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    el('full').hidden = true;
  }
};
document.addEventListener('fullscreenchange', () => {
  const full = document.fullscreenElement;
  icon('full', full ? 'collapse' : 'expand', full ? 'Exit fullscreen' : 'Fullscreen', 'F');
});
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || el('controls').open) return;
  if (e.code === 'KeyM') el('audio').click();
  if (e.code === 'KeyF' && !el('full').hidden) el('full').click();
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (mode === 'paused') resume();
    else pause();
  }
  if (e.code === 'Enter' && e.target === document.body) {
    e.preventDefault();
    if (mode === 'paused') resume();
    else if (mode !== 'driving') start();
  }
});
window.addEventListener('resize', layout);
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
title();
requestAnimationFrame(frame);
