const root = document.documentElement;
const theme = document.querySelector('.theme');
theme.hidden = false;
theme.setAttribute('aria-pressed', root.dataset.theme === 'light');
theme.onclick = () => {
  const light = root.dataset.theme !== 'light';
  root.dataset.theme = light ? 'light' : 'dark';
  theme.setAttribute('aria-pressed', light);
  try { localStorage.setItem('ajf-theme', root.dataset.theme); } catch {}
};

const work = document.querySelector('.works');
const filters = [...document.querySelectorAll('[data-topic]')];
const views = [...document.querySelectorAll('[data-view]')];
const projects = [...work.querySelectorAll('article')];
function display() {
  const query = new URLSearchParams(location.search);
  const topic = filters.find(b => b.dataset.topic === query.get('topic'))?.dataset.topic || '';
  const list = query.get('view') === 'list';
  for (const button of filters) button.setAttribute('aria-pressed', button.dataset.topic === topic);
  for (const button of views) button.setAttribute('aria-pressed', button.dataset.view === (list ? 'list' : 'grid'));
  work.classList.toggle('list', list);
  for (const project of projects) {
    project.hidden = Boolean(topic && !project.dataset.topics.split(' ').includes(topic));
  }
  const count = projects.filter(project => !project.hidden).length;
  document.querySelector('[role=status]').textContent = count + (count === 1 ? ' experiment' : ' experiments');
}
function update(key, value) {
  const url = new URL(location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  history.replaceState(null, '', url);
  display();
}
for (const button of filters) button.onclick = () => update('topic', button.dataset.topic);
for (const button of views) button.onclick = () => update('view', button.dataset.view === 'list' ? 'list' : '');
document.querySelector('.tools').hidden = !projects.length;
display();

// Draw a bundle of phase-shifted oscillators. Each click retunes the envelope.
const signal = document.querySelector('.signal');
const motion = document.querySelector('.motion');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const waves = signal.querySelector('.waves');
const paths = Array.from({length: 38}, () =>
  waves.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path')));
const presets = [[1.75, 2.3, .06], [2.5, 1.2, .4], [1.2, 3, .8], [3, 1.8, .25]];
const {sin, cos, PI} = Math;
const samples = Array.from({length: 65}, (_, j) => {
  const t = j / 64;
  return {t, envelope: sin(PI*t) ** .75};
});

let preset = 0;
let current = presets[0];
let remix = null;
let seconds = 0;
function draw() {
  // Offset the oscillators at different rates so the bundle gently folds over itself.
  const frequency = current[0] + .12*sin(seconds * .19);
  const twist = current[1] + .32*sin(seconds * .27);
  const phase = current[2] + .09*sin(seconds * .32);
  paths.forEach((path, i) => {
    const p = i / (paths.length - 1) - .5;
    let d = '';
    // Quadratic curves through adjacent midpoints keep the strands smooth.
    let u, v;
    for (const {t, envelope} of samples) {
      const a = 2*PI*(frequency*t + phase + .54*p);
      const b = PI*(twist*t - p*.85);
      const x = 8 + t*484 + envelope * 21*cos(a);
      const y = 125 + envelope * (91*sin(a) + 37*cos(b)) - 35*(t-.5);
      if (t === 0) d = 'M' + x + ' ' + y;
      else d += 'Q' + u.toFixed(1) + ' ' + v.toFixed(1) + ' ' +
        ((u+x)/2).toFixed(1) + ' ' + ((v+y)/2).toFixed(1);
      u = x;
      v = y;
    }
    path.setAttribute('d', d + 'L492 107.5');
  });
}

let playing = !reduced.matches;
let visible = true;
let frame, last;
function tick(now) {
  frame = requestAnimationFrame(tick);
  if (last === undefined) last = now;
  if (now - last < 1000 / 24) return;
  seconds += Math.min(now - last, 100) / 1000;
  last = now;
  if (remix) {
    const t = Math.min(1, (seconds - remix.start) / .95);
    const ease = (1 - cos(t * PI)) / 2;
    current = remix.from.map((v, i) => v + (presets[preset][i] - v) * ease);
    if (t === 1) remix = null;
  }
  draw();
}

function syncMotion() {
  cancelAnimationFrame(frame);
  last = undefined;
  if (playing && visible && !document.hidden) frame = requestAnimationFrame(tick);
  motion.classList.toggle('playing', playing);
  motion.title = playing ? 'Stop waveform' : 'Play waveform';
  motion.setAttribute('aria-label', motion.title);
}

signal.onclick = () => {
  preset = (preset + 1) % presets.length;
  if (playing && !reduced.matches) {
    remix = {from: current, start: seconds};
  } else {
    remix = null;
    current = presets[preset];
    draw();
  }
};
motion.onclick = () => {
  playing = !playing;
  syncMotion();
};
reduced.addEventListener('change', () => {
  if (reduced.matches) {
    playing = false;
    remix = null;
    syncMotion();
  }
});
document.addEventListener('visibilitychange', syncMotion);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  syncMotion();
}).observe(signal);
document.querySelector('.waveform').hidden = false;
draw();
syncMotion();
