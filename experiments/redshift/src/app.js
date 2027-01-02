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
  practice,
  run;
let scene, drawRoad, portrait, w, h, guideBottom;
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
  if (practice) {
    const full = document.createElement('a');
    full.href = '#full';
    full.textContent = 'Run from Kings Way';
    el('record').replaceChildren(full);
    return false;
  }
  const key = 'redshift-junctions-time-' + leg.id + '-' + leg.length;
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

function positionGuide() {
  const pedals = el('pedals').getBoundingClientRect();
  guideBottom = pedals.width ? ((pedals.top - 12) / innerHeight) * h : 0.94 * h;
}
function layout() {
  portrait = innerWidth <= innerHeight;
  const ratio = Math.min(1, 960 / innerWidth, 540 / innerHeight);
  w = canvas.width = Math.round(innerWidth * ratio);
  h = canvas.height = Math.round(innerHeight * ratio);
  ctx.imageSmoothingEnabled = false;
  if (mode === 'title') scene = cover(w, h, lights[light], portrait);
  else {
    positionGuide();
    drawRoad?.dispose?.();
    drawRoad = trackRenderer(w, h, lights[light], leg);
  }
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
  if (racing) positionGuide();
  document.activeElement?.blur();
  if (!racing) {
    input.reset();
    sound.play(false);
  }
  prev = null;
}

function title() {
  show('title');
  drawRoad?.dispose?.();
  run = drawRoad = null;
  leg = legs[legIndex];
  practice = leg.practice?.find(([slug]) => location.hash === '#' + slug);
  const from = practice?.[2] || leg.from;
  canvas.setAttribute('aria-label', 'Arcade road race from ' + from + ' to ' + leg.to);
  el('leg').textContent = practice ? 'Practice' : 'Leg ' + pad2(legIndex + 1);
  el('city').textContent = leg.city;
  el('length').textContent = ((leg.length - (practice?.[1] || 0)) / 1000).toFixed(2) + ' km';
  el('from').textContent = from;
  el('to').textContent = leg.to;
  record();
  layout();
}

function start() {
  sound.unlock();
  sound.reset();
  run = newRace(leg);
  globalThis.experimentAction?.('start');
  if (practice) {
    run.distance = practice[1];
    run.x = section(leg, run.distance).centre;
    run.traffic = run.traffic.filter((v) => v.d >= run.distance + 60);
  }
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
  document.querySelector('#elapsed strong').textContent = clock(run.time);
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
  return left < 1000 ? Math.ceil(left) + ' m' : (Math.round(left / 100) / 10).toFixed(1) + ' km';
}
function points() {
  return Math.floor(run.score).toLocaleString('en-AU');
}
function finish() {
  globalThis.experimentAction?.('complete');
  show('results');
  el('marker').textContent = record(run.time) ? 'New best time' : leg.to;
  el('state').textContent = practice ? 'Practice complete' : 'Leg complete';
  el('state').focus();
  el('continue').textContent = 'Run again';
  el('restart').hidden = true;
  stats([
    ['Score', points()],
    ['Top speed', Math.round(run.peak) + ' km/h'],
    ['Overtakes', run.passes],
    ['Near misses', run.near],
    ['Crashes', run.hits],
    ['Missed exits', run.misses],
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
function laneGuide(turn) {
  const guide = el('lanes');
  guide.hidden = !turn?.lead;
  if (guide.hidden) return;
  if (guide.dataset.fork !== String(turn.d)) {
    guide.dataset.fork = turn.d;
    guide.replaceChildren();
    for (let i = 0; i < turn.before; i++) {
      const arrow = document.createElement('i');
      const take = turn.side > 0 ? i < turn.after : i >= turn.before - turn.after;
      if (take) arrow.className = turn.side > 0 ? 'left' : 'right';
      guide.append(arrow);
    }
  }
  guide.style.setProperty('--position', turn.position * 100 + '%');
}

function dashboard(controls = {}) {
  const turn = turnAdvice(leg, run.distance, run.x);
  laneGuide(turn);
  const direction = turn?.side === 1 ? 'left' : 'right';
  el('location').classList.toggle('turn', !!turn);
  el('location').classList.toggle('warning', !!turn && !turn.safe);
  setText(
    'road',
    turn
      ? (turn.safe ? 'Keep ' : 'Move ') + direction + ' · ' + turn.metres + ' m'
      : leg.sections[at(leg.sections, run.distance)][1],
  );
  const lanes = turn?.lead ? ' · ' + turn.after + (turn.after === 1 ? ' lane' : ' lanes') : '';
  setText('remaining', turn ? (turn.target || 'M2  Airport') + lanes : remaining() + ' to go');
  setText('timer', clock(run.time));
  setText('points', points() + ' pts');
  setText('speed', String(Math.round(run.speed)));
  el('rpm').style.setProperty('--off', 100 - (100 * run.speed) / topSpeed + '%');
  el('progress').firstElementChild.style.width = (100 * run.distance) / leg.length + '%';
  const cue =
    countdown > 0
      ? String(Math.ceil(countdown))
      : run.time < 0.8
        ? 'Go!'
        : run.crash
          ? run.missed
            ? 'Missed turn!'
            : 'Wipeout!'
          : '';
  setText('cue', cue);
  if (run.time >= messageEnd) {
    const gas = controls.pad && !controls.tilt ? 'Hold RT / A' : touchScreen.matches ? 'Hold Gas' : 'Hold W or ↑ to accelerate';
    setText('notice', run.speed < 5 && !cue && !controls.gas && !controls.brake ? gas : '');
  }
}

// Show the shape of an approaching tight turn. Draw from the same metre
// grid as the road, with the car pointing up and the travelled line in red.
function cornerGuide(c) {
  const path = alignment(leg),
    i = Math.round(run.distance / grid) + 12;
  let peak = 0;
  for (let j = i - 12; j <= i + 96; j += 4) peak = Math.max(peak, Math.abs(path[j].curve));
  const fork = turnAdvice(leg, run.distance, run.x);
  const opacity = Math.max(
    fork?.lead ? 1 : fork ? clamp((390 - fork.metres) / 90, 0, 1) : 0,
    ease(clamp((peak - 0.58) / 0.38, 0, 1)),
  );
  if (!opacity) return;
  const pt = path[i],
    size = Math.min(w * 0.115, h * 0.109);
  c.save();
  c.translate(w - size - w * 0.036, guideBottom - size);
  c.scale(size / 55, size / 55);
  c.globalAlpha = opacity;
  c.beginPath();
  c.arc(0, 0, 55, 0, 2 * Math.PI);
  c.fillStyle = 'rgba(15,12,40,.67)';
  c.fill();
  c.clip();
  c.lineJoin = 'round';
  // Show the fork inside the map as soon as the early warning appears.
  const scale = fork?.lead ? Math.min(0.172, 48 / (fork.d - run.distance + 210)) : 0.172;
  if (fork) {
    // Grey indicates the road that continues away from the race.
    const exit = station(leg, fork.d);
    c.beginPath();
    for (const [ahead, away] of [
      [0, 0],
      [50, 8],
      [130, 58],
      [350, 210],
    ]) {
      const [u, , v] = relative(exit, away * fork.side, 0, ahead);
      const x = u - pt.x,
        z = v - pt.z;
      c.lineTo((x * pt.dz - z * pt.dx) * scale, -(x * pt.dx + z * pt.dz) * scale);
    }
    c.strokeStyle = '#aaa1bd';
    c.lineWidth = 4;
    c.stroke();
  }
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(0, 0);
    for (let k = 4; k <= 300; k += 4) {
      const j = i + side * k;
      if (j < 12 || j > leg.length / grid + 12) break;
      const x = path[j].x - pt.x,
        z = path[j].z - pt.z;
      c.lineTo((x * pt.dz - z * pt.dx) * scale, -(x * pt.dx + z * pt.dz) * scale);
    }
    c.strokeStyle = '#19132f';
    c.lineWidth = 10;
    c.stroke();
    c.strokeStyle = side < 0 ? '#ff365a' : '#fff7e7';
    c.lineWidth = 5;
    c.stroke();
  }
  poly(c, '#19132f', 0, -13, 10, 10, 0, 7, -10, 10);
  poly(c, '#ffd451', 0, -9, 7, 7, 0, 4, -7, 7);
  c.restore();
}

function draw(now) {
  if (mode === 'title') {
    ctx.drawImage(scene, 0, 0);
    flyPast(ctx, w, h, lights[light], portrait, reduced ? 0 : now / 1000);
  } else {
    drawRoad(ctx, run, reduced);
    cornerGuide(ctx);
  }
}
function frame(now) {
  const dt = prev === null ? 0 : Math.min(0.12, (now - prev) / 1000);
  prev = now;
  const controls = input.read();
  if (el('controls').open && !el('tilt').disabled) {
    if (controls.tilt) updateTiltPreview(controls);
    else if (!el('tilt-preview').hidden) showTiltState(controls);
  }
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
      sound.update(run.speed, run.steer, run.crash ? 0 : controls.gas, run.crash ? 0 : controls.brake);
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
const helpTabs = Array.from(document.querySelectorAll('#drive-help [role=tab]'));
function showHelpTab(tab) {
  for (const button of helpTabs) {
    const active = tab === button;
    button.tabIndex = active ? 0 : -1;
    button.setAttribute('aria-selected', String(active));
    const panel = el(button.getAttribute('aria-controls'));
    panel.inert = !active;
    if (active) panel.scrollTop = 0;
  }
}
helpTabs.forEach((button, i) => {
  button.onclick = () => showHelpTab(button);
  button.onkeydown = (event) => {
    const count = helpTabs.length;
    const next = { ArrowLeft: (i + count - 1) % count, ArrowRight: (i + 1) % count, Home: 0, End: count - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    showHelpTab(helpTabs[next]);
    helpTabs[next].focus();
  };
});
for (const b of document.querySelectorAll('.help'))
  b.onclick = () => {
    showHelpTab(helpTabs[0]);
    el('controls').showModal();
  };
el('dismiss').onclick = el('done').onclick = () => el('controls').close();
const tiltHint = el('sensor').textContent;
const motionSettings = 'In Chrome, check Settings → Site settings → Motion sensors.';
const tiltErrors = {
  insecure: 'No motion access over this connection. Open Redshift using HTTPS.',
  denied: 'No motion permission. Allow sensor access and try again. ' + motionSettings,
  policy: 'No motion access on this page. Open the game directly in your browser.',
  unsupported: 'This browser has no motion controls. Use the touch buttons instead.',
  timeout: 'No motion readings. Tilt your phone slightly and try again. ' + motionSettings,
};

function updateTiltPreview({ tiltSteer, tiltSource }) {
  setText('tilt-source', tiltSource === 'orientation' ? 'Orientation' : 'Accelerometer');
  const value = Math.round(tiltSteer * 100);
  const meter = el('tilt-meter');
  if (meter.getAttribute('aria-valuenow') === String(value) && meter.hasAttribute('aria-valuetext')) return;
  const label = value ? (value < 0 ? 'Left ' : 'Right ') + Math.abs(value) + '%' : 'Centred';
  meter.setAttribute('aria-valuenow', value);
  meter.setAttribute('aria-valuetext', label);
  meter.style.setProperty('--steering', 50 + value / 2 + '%');
  setText('tilt-value', label);
}

el('controls').addEventListener('close', () => {
  if (el('tilt').disabled) input.disableTilt();
});
el('tilt').onclick = async () => {
  const btn = el('tilt');
  const on = input.read().tilt;
  btn.disabled = true;
  setText('sensor', 'Hold steady to calibrate…');
  if (on) input.disableTilt();
  else await input.tilt();
  btn.disabled = false;
  showTiltState(input.read());
};
function showTiltState(controls) {
  const enabled = controls.tilt;
  el('tilt').textContent = enabled ? 'Disable tilt' : 'Enable tilt';
  el('centre').hidden = el('tilt-preview').hidden = !enabled;
  if (enabled) updateTiltPreview(controls);
  setText('sensor', enabled ? 'Tilt to steer. Hold Gas to accelerate.' : tiltErrors[controls.tiltError] || tiltHint);
}
el('centre').onclick = () => {
  input.recenter();
  updateTiltPreview(input.read());
  setText('sensor', 'Centred. Tilt to steer. Hold Gas to go.');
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
window.addEventListener('hashchange', () => {
  if (mode === 'title') title();
});
window.addEventListener('resize', layout);
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
title();
requestAnimationFrame(frame);
