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
const waves = signal.querySelector('.waves');
const paths = Array.from({length: 38}, () =>
  waves.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'path')));
const presets = [[1.75, 2.3, .06], [2.5, 1.2, .4], [1.2, 3, .8], [3, 1.8, .25]];
let preset = 0;
let current = presets[0];
function draw(settings) {
  current = settings;
  const [frequency, twist, phase] = settings;
  const {sin, cos, PI} = Math;
  paths.forEach((path, i) => {
    const p = i / (paths.length - 1) - .5;
    let d = '';
    // Quadratic curves through adjacent midpoints keep the strands smooth.
    let previous;
    for (let j = 0; j <= 64; j++) {
      const t = j / 64;
      const envelope = sin(PI*t) ** .75;
      const a = 2*PI*(frequency*t + phase + .54*p);
      const b = PI*(twist*t - p*.85);
      const x = 8 + t*484 + envelope * 21*cos(a);
      const y = 125 + envelope * (91*sin(a) + 37*cos(b)) - 35*(t-.5);
      if (!previous) d = 'M' + x + ' ' + y;
      else {
        const [u, v] = previous;
        d += 'Q' + [u,v,(u+x)/2,(v+y)/2].map(n => n.toFixed(1)).join(' ');
      }
      previous = [x, y];
    }
    path.setAttribute('d', d + 'L492 107.5');
  });
}
let frame;
signal.onclick = () => {
  cancelAnimationFrame(frame);
  const from = current;
  preset = (preset + 1) % presets.length;
  const to = presets[preset];
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return draw(to);
  const start = performance.now();
  function step(now) {
    const t = Math.max(0, Math.min(1, (now - start) / 550));
    const ease = (1 - Math.cos(t * Math.PI)) / 2;
    draw(from.map((v, i) => v + (to[i] - v) * ease));
    if (t < 1) frame = requestAnimationFrame(step);
  }
  frame = requestAnimationFrame(step);
};
signal.hidden = false;
draw(presets[0]);
