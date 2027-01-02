function setupUI() {
  const modes = document.querySelectorAll('[data-mode]');
  const scrub = $('scrub');
  const split = $('split');
  const pointers = new Map();
  const descriptions = [
    'Canvas adds the sky, car and speed effects. The dashboard is hidden.',
    'Shaders add lane paint, windows and haze. Sprites add signs and traffic.',
    'The original surface colours, before lane paint or dithering.',
    'Pink marks the route. Choose Orbit to see the roads from above.',
    'Drag the divider to compare the same frame. Try Orbit for a bird’s-eye view.',
    'Pause or scrub through the five stages, from mapped points to the finished drive.',
  ];
  const count = new Intl.NumberFormat('en-AU');
  let index = scrub.valueAsNumber,
    position = index,
    rate = 1,
    start = 0,
    animation;
  let playing = false,
    mode = 4,
    orbit = false,
    spin = 0.62,
    angle = 0.41,
    scale = 1;
  let fraction = split.valueAsNumber / 1000;

  function camera(r) {
    // Hold the loop in shot until the driver is heading back north.
    const k = ramp(r.distance, 4300, 4850);
    const p = station(route, r.distance);
    const focus = { x: mix(-3611, p.x, k), y: mix(8, p.y + 15, k), z: mix(789, p.z + 24, k) };
    return aerial(focus, spin, angle, mix(413, 248, k) * scale);
  }

  let lastPhase = -1;
  function showFrame() {
    const cam = orbit ? camera(states[index]) : null;
    const r = states[index];
    if (mode === 5) {
      const phase = tour(index);
      if (phase !== lastPhase) {
        lastPhase = phase;
        const heading = $('phase').firstElementChild;
        heading.textContent = '0' + (phase + 1) + '  /  ' + tourTitles[phase];
        heading.style.color = tourColours[phase];
        $('phase').lastElementChild.textContent = tourNotes[phase];
      }
    } else if (mode === 4) display(index, 3, 0, fraction);
    else display(index, mode, mode, 1, cam);
    $('clock').textContent = '00:' + String(Math.floor(index / 60)).padStart(2, '0');
    scrub.value = index;
    scrub.style.setProperty('--val', (index / (total - 1)) * 100 + '%');
    scrub.setAttribute('aria-valuetext', (index / 60).toFixed(2) + ' seconds');
    const triangles = mode >= 4 ? '' : ' · ' + count.format(submitted) + ' TRIANGLES';
    $('stats').textContent = km(r) + ' · ' + heightLabel(r) + ' HIGH' + triangles;
  }

  function select(next, rotate) {
    mode = next;
    orbit = rotate;
    pointers.clear();
    $('stage').classList.toggle('orbit', orbit);
    frame.tabIndex = orbit ? 0 : -1;
    $('orbit').setAttribute('aria-pressed', orbit);
    $('chase').setAttribute('aria-pressed', !orbit && mode !== 5);
    $('phase').hidden = mode !== 5;
    $('compare').hidden = mode !== 4;
    for (const button of modes) button.setAttribute('aria-pressed', Number(button.dataset.mode) === mode);
    $('description').textContent = orbit
      ? 'Drag to rotate. Scroll or pinch to zoom.' + (mode === 3 ? ' Pink marks the route.' : '')
      : descriptions[mode];
    showFrame();
  }

  function tick(now) {
    position = (position + Math.max(0, now - start) * 0.06 * rate) % total;
    start = now;
    const next = Math.floor(position);
    if (next !== index) {
      index = next;
      showFrame();
    }
    animation = requestAnimationFrame(tick);
  }

  function play(value) {
    cancelAnimationFrame(animation);
    playing = value;
    $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
    $('play')
      .querySelector('path')
      .setAttribute('d', playing ? 'M5 3H10V21H5ZM14 3H19V21H14Z' : 'M6 3L21 12 6 21Z');
    if (playing) {
      start = performance.now();
      animation = requestAnimationFrame(tick);
    }
  }

  function seek(i) {
    play(false);
    index = clamp(i, 0, total - 1);
    position = index;
    showFrame();
  }

  function divider() {
    fraction = split.valueAsNumber / 1000;
    split.setAttribute('aria-valuetext', Math.round(fraction * 100) + '% wireframe');
    $('handle').style.left = 'clamp(20px, ' + fraction * 100 + '%, 100% - 20px)';
    $('compare').firstElementChild.style.visibility = fraction < 0.19 ? 'hidden' : 'visible';
    $('compare').children[1].style.visibility = fraction > 0.85 ? 'hidden' : 'visible';
  }

  for (const button of modes) {
    button.onclick = () => {
      const next = Number(button.dataset.mode);
      if (next === 5) {
        position = index = 0;
        select(5, false);
        play(true);
      } else select(next, orbit && (next === 2 || next === 3));
    };
  }
  $('orbit').onclick = () => select(mode === 2 ? 2 : 3, true);
  $('chase').onclick = () => select(mode === 5 ? 0 : mode, false);
  $('play').onclick = () => play(!playing);
  $('speed').onclick = () => {
    rate = rate === 1 ? 0.5 : rate === 0.5 ? 0.25 : 1;
    $('speed').textContent = rate + '×';
    $('speed').setAttribute('aria-label', 'Playback speed, ' + rate + '×');
  };
  scrub.oninput = () => seek(scrub.valueAsNumber);
  split.oninput = () => {
    divider();
    showFrame();
  };
  for (const button of document.querySelectorAll('[data-frame]')) {
    button.onclick = () => {
      const i = Number(button.dataset.frame);
      spin = i < 600 ? 0.62 : i < 1000 ? 0.36 : 0.98;
      angle = i < 600 ? 0.71 : i < 1000 ? 0.36 : 0.24;
      scale = i < 600 ? 1 : i < 1000 ? 1.35 : 1.2;
      seek(i);
    };
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) play(false);
  });
  frame.addEventListener('lostframe', () => play(false));
  frame.addEventListener('restoreframe', showFrame);
  $('info').onclick = () => {
    play(false);
    $('about').showModal();
  };
  $('close').onclick = () => $('about').close();
  $('full').hidden = !document.fullscreenEnabled;
  $('full').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      $('full').hidden = true;
    }
  };
  document.addEventListener('fullscreenchange', () => {
    $('full').title = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
    $('full').setAttribute('aria-label', $('full').title);
  });

  function zoom(factor) {
    interact();
    scale = clamp(scale * factor, 0.18, 3.8);
    showFrame();
  }
  function rotate(x, y) {
    interact();
    spin += x;
    angle = clamp(angle + y, 0.04, 1.56);
    showFrame();
  }
  document.addEventListener('keydown', e => {
    if (e.metaKey || e.altKey || e.ctrlKey || $('about').open) return;
    const horizontal = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
    const vertical = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
    if (e.key.toLowerCase() === 'k' || e.key === ' ') {
      if (e.key === ' ' && e.target.closest('button')) return;
      if (!e.repeat) play(!playing);
    } else if (orbit && e.target === frame && (horizontal || vertical)) {
      rotate(horizontal * 0.08, vertical * 0.06);
    } else if (orbit && e.target === frame && ['+', '=', '-'].includes(e.key)) {
      zoom(e.key === '-' ? 1.12 : 1 / 1.12);
    } else if (horizontal && e.target !== split) {
      seek(index + horizontal * (e.shiftKey ? 60 : 1));
    } else return;
    interact();
    e.preventDefault();
  });

  function distance() {
    const [a, b] = pointers.values();
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  }
  frame.onpointerdown = e => {
    if (!orbit || pointers.size === 2 || e.button !== 0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    frame.setPointerCapture(e.pointerId);
  };
  frame.onlostpointercapture = e => pointers.delete(e.pointerId);
  frame.onpointermove = e => {
    const old = pointers.get(e.pointerId);
    if (!orbit || !old) return;
    const before = pointers.size === 2 ? distance() : 0;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (before) zoom(before / distance());
    else rotate(((old.x - e.clientX) * 5) / frame.clientWidth, ((e.clientY - old.y) * 2.8) / frame.clientHeight);
  };
  frame.addEventListener(
    'wheel',
    e => {
      if (!orbit || e.ctrlKey) return;
      e.preventDefault();
      zoom(Math.exp(clamp(e.deltaY * 0.0017, -0.38, 0.38)));
    },
    { passive: false },
  );
  divider();
  // The opening animation runs automatically. Count a viewer taking control.
  const interact = () => globalThis.experimentAction?.('start');
  for (const button of document.querySelectorAll('[data-mode], [data-frame], #orbit, #chase, #play, #speed')) {
    button.addEventListener('click', interact);
  }
  scrub.addEventListener('input', interact);
  split.addEventListener('input', interact);
  select(mode, orbit);
}

try {
  prepare();
  setupUI();
} catch (error) {
  $('error').hidden = false;
  $('error').textContent = 'This viewer needs WebGL 2. Try a browser with hardware acceleration enabled.';
  for (const group of ['modes', 'camera', 'controls', 'compare']) $(group).inert = true;
  $('info').onclick = () => $('about').showModal();
  $('close').onclick = () => $('about').close();
  console.error(error);
}
