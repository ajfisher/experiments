const D = Design,
  $ = (id) => document.getElementById(id);
const paths = {
  tree: 'M12 2 5 11h3L3 19h18l-5-8h3ZM12 19v3',
  lodge: 'M2 20 10 5l8 15ZM13 11l3-5 6 14h-4M7 11l3 2 2-3',
  house: 'M2 11 12 3l10 8M5 9v12h14V9M10 21v-7h4v7M16 6V3h3v6',
  sparkle: 'M11 3Q11 12 2 13Q11 14 11 23Q12 14 21 13Q12 12 11 3ZM19 2v6m-3-3h6',
  gear: 'M9 3l.7-1h4.6l.7 3 2 .9 2.6-1 2.2 4-2 2.1v2l2 2.1-2.2 4-2.6-1-2 .9-.7 3H9.7L9 19l-2-.9-2.6 1-2.2-4 2-2.1v-2l-2-2.1 2.2-4 2.6 1 2-.9ZM16 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0',
  help: 'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M9 9a3 3 0 1 1 4.8 2.4Q12 12.5 12 14M12 17h.01',
  mute: 'M3 9h4l5-4v14l-5-4H3ZM16 10l5 5m0-5-5 5',
  sound: 'M3 9h4l5-4v14l-5-4H3ZM16 9q3 3 0 6m3-9q6 6 0 12',
  right: 'M3 12h17m-7-7 7 7-7 7',
  down: 'M6 9l6 6 6-6',
  check: 'm4 12 5 5 11-11',
  ornament: 'M20 14a8 8 0 1 0-16 0 8 8 0 1 0 16 0M10 6V3h4v3M12 3V1M8 12q1-2 3-2',
  light: 'M9 18h6M10 21h4M8 15C8 13 5 12 5 8a7 7 0 1 1 14 0c0 4-3 5-3 7ZM12 15v-5l-2-2m2 2 2-2',
  tinsel: 'M2 5q10 20 20 0M4 8l-2 5m4-2-1 6m4-3-1 5m4-4v5m3-6 1 5m2-8 1 6m1-9 2 5',
  top: 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
  share: 'M12 15V2m-5 5 5-5 5 5M6 10H3v11h18V10h-3',
  download: 'M12 2v13m-5-5 5 5 5-5M3 15v6h18v-6',
  rotate: 'M10 7C4 7 2 10 2 12c0 3 4 5 10 5s10-2 10-5c0-2-2-4-5-4M7 4l4 3-4 4',
  walk: 'M16 4a2 2 0 1 0-4 0 2 2 0 1 0 4 0M5 12l2-4 5-1 3 4 4 1M12 7l-2 7 5 3 1 5M10 14l-2 5-4 2',
  close: 'M5 5l14 14M5 19 19 5',
  centre: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5M15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
  undo: 'M3 11h11c6 0 7 3 7 8M9 5l-6 6 6 6',
  redo: 'M21 11H10c-6 0-7 3-7 8M15 5l6 6-6 6',
  erase: 'M15 3 3 15l6 6h4l9-11ZM8 10l9 7M4 21h17',
  ladder: 'M4 22 8 2m4 20 4-20 5 20M7 7h8M6 12h8M5 17h8',
  pause: 'M8 5v14M16 5v14',
  play: 'M6 3v18l14-9Z',
  camera: 'M3 7h5l2-3h4l2 3h5v13H3ZM16 13a4 4 0 1 0-8 0 4 4 0 1 0 8 0',
  sliders: 'M2 7h5m4 0h11M2 17h11m4 0h5M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  bag: 'M8 8 6 2l6 1 6-1-2 6q13 14-4 14T8 8ZM7 8h10m-7 5q2-3 4 0 0 1-2 2m0 3h.01',
};
function icon(id, size = 21) {
  return (
    '<svg class="icon" style="width:' +
    size +
    'px;height:' +
    size +
    'px" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="' +
    paths[id] +
    '"/></svg>'
  );
}
document.querySelectorAll('[data-icon]').forEach((el) => (el.outerHTML = icon(el.dataset.icon)));
const canvas = $('view'),
  dialog = $('panel'),
  content = $('content'),
  audio = createAudio();
let state = D.decode(location.hash);
let mode = state ? 'play' : 'setup',
  draft = D.defaults(),
  active = state || draft,
  scene;
let undo = [],
  redo = [],
  tab = 'ornament',
  selection = 0,
  erase = false,
  pending = null,
  bulbs = D.strand(0);
let grab = [],
  circleEnabled = true,
  ambience = false,
  music = false,
  quality = 'auto',
  low,
  timer,
  hintTimer,
  drag,
  hover;
const names = ['Ornaments', 'Lights', 'Tinsel', 'Toppers'];
const kinds = ['ornament', 'light', 'tinsel', 'top'];
const pressed = (el, value) => el.setAttribute('aria-pressed', value);
function notice(text) {
  clearTimeout(timer);
  $('toast').textContent = text;
  $('toast').hidden = false;
  timer = setTimeout(() => ($('toast').hidden = true), 2900);
}
function button(parent, label, fn, cls = '', title = '') {
  const el = document.createElement('button');
  el.className = cls;
  el.innerHTML = label;
  if (title) {
    el.title = title;
    el.setAttribute('aria-label', title);
  }
  el.onclick = fn;
  parent.append(el);
  return el;
}
function panel(title) {
  release();
  $('title').textContent = title;
  content.replaceChildren();
  dialog.showModal();
}
$('close').onclick = () => dialog.close();
dialog.onclick = (e) => {
  const b = dialog.getBoundingClientRect();
  if (
    e.target === dialog &&
    (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
  )
    dialog.close();
};
function field(label, values, value, change) {
  const row = document.createElement('label');
  row.textContent = label;
  const input = document.createElement(Array.isArray(values) ? 'select' : 'input');
  if (Array.isArray(values)) values.forEach((v, i) => input.add(new Option(v, i, false, i === value)));
  else if (values === 'switch') {
    input.type = 'checkbox';
    input.checked = value;
  } else Object.assign(input, { type: 'range', min: values === 10 ? 1 : 0, max: values, value });
  input.oninput = () => change(values === 'switch' ? input.checked : Number(input.value));
  row.append(input);
  content.append(row);
  return input;
}
function syncSound() {
  audio.set(ambience, music, active.fire);
  $('sound').innerHTML = icon(ambience || music ? 'sound' : 'mute');
  pressed($('sound'), ambience || music);
}
$('sound').onclick = () => {
  panel('Sound');
  field('Fire, wind & decorations', 'switch', ambience, (v) => {
    ambience = v;
    syncSound();
  });
  field('Piano & bells', 'switch', music, (v) => {
    music = v;
    syncSound();
  });
};
$('settings').onclick = () => {
  panel('Room & graphics');
  field('Room', D.rooms, active.room, (v) => {
    active.room = v;
    scene.refreshRoom();
    setupFields();
    save();
  });
  field('Time of day', ['Dusk', 'Night', 'Day'], active.day, (v) => {
    active.day = v;
    scene.refreshRoom();
    save();
  });
  if (mode !== 'setup')
    field('Tree height', ['4 ft', '8 ft', '12 ft'], state.size, (v) => {
      state.size = v;
      scene.changeHeight();
      if (mode === 'play') tray();
      save();
    });
  field('Room lights', 100, active.brightness, (v) => {
    active.brightness = v;
  }).onchange = () => {
    scene.refreshRoom();
    save();
  };
  field('Fireplace', 'switch', active.fire, (v) => {
    active.fire = v;
    scene.refreshRoom();
    syncSound();
    save();
  });
  field('Graphics', ['Automatic', 'High', 'Low'], ['auto', 'high', 'low'].indexOf(quality), (v) => {
    quality = ['auto', 'high', 'low'][v];
    scene.setQuality(quality);
  });
  if (mode === 'play') {
    field('Circle tree while decorating', 'switch', circleEnabled, setMovement);
    button(
      content,
      icon('ladder') + (scene.stowed ? ' Bring ladder back' : ' Put ladder away'),
      () => {
        dialog.close();
        toggleLadder();
      },
      'wide',
    ).id = 'stow';
  }
  content.insertAdjacentHTML(
    'beforeend',
    '<p id="detail">Rendering in ' + (low ? 'low' : 'high') + ' detail.</p>',
  );
};
$('help').onclick = () => {
  panel('How to play');
  content.innerHTML =
    '<p>Choose a room, height and collection. Start with a bare fir or edit the preview.</p>' +
    '<p><strong>Orbit</strong> keeps the tree in view while you decorate. Swipe or drag sideways, use A/D, the left and right arrows or the stick. Drag vertically to tilt. W/S moves in or out. Scroll to zoom and press C to centre.</p>' +
    '<p>Choose <strong>Walk</strong> to explore the room with WASD, the arrows or the stick. A/D steps sideways. Drag to look around. Switch between Orbit and Walk with M, even while hanging a strand.</p>' +
    '<p><strong>Hang</strong> an ornament by clicking or tapping a branch. For lights and tinsel, pick two or more branches, then finish the strand. Open Light settings to change any strand.</p>' +
    '<p><strong>Climb</strong> with L or the ladder button to reach high branches. The ladder follows you as you circle. Use L again to descend. Press H or use Settings to put the ladder away or bring it back. Select a topper and click the treetop.</p>' +
    '<p><strong>Edit</strong> with Z to undo, Y to redo or E to erase. Use the camera button or P for a ladder-free photograph from this exact spot. Showcase (O) slowly tours the tree.</p>' +
    '<p><strong>Share</strong> a link or code to keep decorating, or download the tree as a 3D model for another app.</p>';
};
function swatches(index) {
  const colors = [
    ['#d8192e', '#efbd51', '#217454'],
    ['#efe8cd', '#bd8650', '#7a4832'],
    ['#86c8fa', '#f3fafc', '#9cadd1'],
    ['#e75977', '#2cc1bd', '#efb537'],
    ['#88183c', '#f8d598', '#e0a247'],
    ['#ef4ac8', '#ceff28', '#6864ff'],
    ['#df4164', '#f4b84e', '#4f9afe'],
  ];
  return (
    '<span class="swatches">' + colors[index].map((c) => '<b style="--c:' + c + '"></b>').join('') + '</span>'
  );
}
function setupFields() {
  for (const [id, list, key] of [
    ['rooms', D.rooms, 'room'],
    ['sizes', ['4 ft', '8 ft', '12 ft'], 'size'],
  ]) {
    const container = $(id);
    container.replaceChildren();
    list.forEach((name, i) => {
      const glyph = id === 'rooms' ? icon(i ? 'house' : 'lodge', 22) : icon('tree', 17 + i * 5);
      const el = button(container, glyph + name, () => {
        draft[key] = i;
        setupFields();
        scene.load(draft, 'setup');
      });
      pressed(el, draft[key] === i);
    });
  }
  $('collection').innerHTML = swatches(draft.theme) + D.themes[draft.theme][0] + icon('down');
}
function collection(select) {
  panel('Collection');
  D.themes.forEach(([name], i) => {
    const el = button(
      content,
      swatches(i) + name + (active.theme === i ? icon('check') : ''),
      () => {
        select(i);
        dialog.close();
      },
      'collection wide',
    );
    pressed(el, active.theme === i);
  });
}
$('collection').onclick = () =>
  collection((i) => {
    draft.theme = i;
    draft.pieces = D.example(i);
    setupFields();
    scene.decorate(draft.pieces);
  });

function save(newEntry = false) {
  if (mode === 'setup') return;
  // Editing replaces this history entry. Sharing always encodes the current
  // committed pieces, even where file: history or the clipboard is restricted.
  try {
    if (newEntry) history.pushState(null, '', D.encode(state));
    else history.replaceState(null, '', D.encode(state));
  } catch {
    notice('Bookmark unavailable · Use Share to keep this tree');
  }
}
function refreshDecor(swing = false) {
  const pieces = pending?.points.length >= 2 ? [...state.pieces, pending] : active.pieces;
  scene.decorate(pieces, swing);
}
function commit(pieces, sound) {
  if (D.count(pieces) > D.limit) {
    notice('Tree full · Remove a few decorations first');
    return;
  }
  globalThis.experimentAction?.('start');
  undo.push(state.pieces);
  if (undo.length > 80) undo.shift();
  redo = [];
  state.pieces = pieces;
  refreshDecor(sound === 'glass');
  save();
  audio.play(sound);
  tray();
}
function travel(from, to) {
  if (!from.length) return;
  to.push(state.pieces);
  state.pieces = from.pop();
  audio.play('undo');
  refreshDecor();
  save();
  tray();
}
$('undo').onclick = () => {
  if (pending) {
    pending.points.pop();
    if (!pending.points.length) pending = null;
    refreshDecor();
    tray();
  } else travel(undo, redo);
};
$('redo').onclick = () => travel(redo, undo);
$('erase').onclick = () => {
  finish();
  erase = !erase;
  tray();
};
function finish() {
  const p = pending;
  pending = null;
  if (p?.points.length >= 2) commit([...state.pieces, p], p.type);
  else tray();
}
$('finish').onclick = finish;
$('cancel').onclick = () => {
  pending = null;
  refreshDecor();
  tray();
};
function randomItem() {
  const pool = D.ornaments.map((_, i) => i).filter((i) => !grab.includes(i));
  return pool[Math.floor(Math.random() * pool.length)];
}
function resetItems() {
  const [, items, palette, trim] = D.themes[state.theme];
  grab = [];
  while (grab.length < 6) grab.push(randomItem());
  bulbs = D.strand(palette);
  selection = items[0] ?? grab[0];
  tab = 'ornament';
  erase = false;
  pending = null;
  state.trim = trim;
}
function chooseTab(type) {
  finish();
  tab = type;
  erase = false;
  selection =
    type === 'ornament'
      ? (D.themes[state.theme][1][0] ?? grab[0])
      : type === 'light'
        ? bulbs.style
        : type === 'tinsel'
          ? state.trim
          : 0;
  tray();
}

function miniature(kind, color, idx) {
  const id = 'coat' + idx;
  const shapes = {
    ball: '<circle cx="24" cy="28" r="15"/>',
    band: '<circle cx="24" cy="28" r="15"/><path d="M9 27q15 7 30 0" fill="none" stroke="#ffe9b0" stroke-width="5"/>',
    disco: '<circle cx="24" cy="28" r="15" stroke="white" stroke-width="2" stroke-dasharray="2 3"/>',
    bell: '<path d="M9 37Q15 29 15 22a9 9 0 0 1 18 0q0 7 6 15Z"/><circle cx="24" cy="39" r="4"/>',
    bow: '<path d="M24 21Q3 1 5 25Q5 35 24 26L14 41l9 1 2-13 4 14 8-3-11-15Q46 35 43 19Q42 8 24 21"/><circle cx="24" cy="23" r="5" fill="#fcce80"/>',
    star: '<path d="M24 5 29 18 44 19 32 28 36 43 24 34 12 43 16 28 4 19 19 18Z"/>',
    heart: '<path d="M24 43C-17 12 17 2 24 18C31 2 65 12 24 43"/>',
    fir: '<path d="M24 9 11 27h5l-8 10h13v6h6v-6h13l-8-10h5Z"/>',
    drop: '<path d="M24 11Q44 28 24 45Q4 28 24 11"/>',
    cane: '<path d="M15 22Q14 7 25 11Q33 13 29 22L20 42" stroke="#fff7e7" stroke-width="8" fill="none"/><path d="M15 22Q14 7 25 11Q33 13 29 22L20 42" stroke="#e92837" stroke-width="8" stroke-dasharray="5 5" fill="none"/>',
    snow: '<path stroke="#c9edff" stroke-width="3" d="M24 8v35M8 17l32 18M8 35l32-18M18 12l6 5 6-5M18 39l6-5 6 5"/>',
    tinsel: Array.from(
      { length: 15 },
      (_, n) =>
        '<circle cx="' +
        (4 + n * 2.9) +
        '" cy="' +
        (16 + 16 * Math.sin((n * Math.PI) / 14)) +
        '" r="' +
        (idx === 2 ? 2.7 : 5) +
        '"/>',
    ).join(''),
    light:
      [0, 1, 2]
        .map(
          (n) =>
            '<ellipse cx="' +
            (10 + 14 * n) +
            '" cy="' +
            (n === 1 ? 28 : 21) +
            '" rx="' +
            [4, 7, 5, 3][idx] +
            '" ry="' +
            [5, 7, 10, 5][idx] +
            '"/>',
        )
        .join('') + (idx === 3 ? '<circle cx="24" cy="38" r="3"/><circle cx="10" cy="31" r="3"/>' : ''),
  };
  return (
    '<svg viewBox="0 0 48 48" aria-hidden="true"><defs><radialGradient id="' +
    id +
    '" cx=".35" cy=".23" r=".8"><stop stop-color="#fff"/><stop offset=".19" stop-color="' +
    color +
    '"/><stop offset=".64" stop-color="' +
    color +
    '"/><stop offset="1" stop-color="#39170e"/></radialGradient></defs>' +
    (['ball', 'disco', 'drop', 'band', 'heart', 'bell'].includes(kind)
      ? '<path stroke="#e1b362" stroke-width="2" fill="none" d="M24 10c-10-9 10-9 0 0m-4 0v4h8v-4Z"/>'
      : '') +
    '<g fill="url(#' +
    id +
    ')">' +
    shapes[kind] +
    '</g></svg>'
  );
}
function hint(message, stay = false) {
  clearTimeout(hintTimer);
  $('hint').textContent = message;
  $('hint').hidden = false;
  if (!stay) hintTimer = setTimeout(() => ($('hint').hidden = true), 4800);
}
function setMovement(orbit) {
  circleEnabled = orbit;
  tray();
}
$('moveOrbit').onclick = () => setMovement(true);
$('moveWalk').onclick = () => setMovement(false);
function tray() {
  if (mode !== 'play') return;
  hideAim();
  scene.circleTree(circleEnabled);
  pressed($('moveOrbit'), circleEnabled);
  pressed($('moveWalk'), !circleEnabled);
  $('undo').disabled = !undo.length && !pending;
  $('redo').disabled = !redo.length || !!pending;
  $('strand').hidden = !pending;
  updateAnchor();
  $('finish').disabled = !pending || pending.points.length < 2;
  $('anchors').textContent = (pending?.points.length || 0) + ' pinned';
  pressed($('erase'), erase);
  pressed($('climb'), scene.climbed);
  $('climb').querySelector('span').textContent = scene.climbed ? 'Descend' : 'Ladder';
  const tabs = $('tabs'),
    options = $('palette');
  tabs.replaceChildren();
  options.replaceChildren();
  kinds.forEach((type, i) =>
    pressed(
      button(tabs, icon(type, 17) + names[i], () => chooseTab(type)),
      tab === type && !erase,
    ),
  );
  const theme = D.themes[state.theme][1];
  const ids =
    tab === 'ornament' ? (theme.length ? theme : grab) : tab === 'tinsel' ? [0, 1, 2, 3, 4, 5] : [0, 1, 2, 3];
  const details = (i) =>
    tab === 'ornament'
      ? D.ornaments[i]
      : tab === 'top'
        ? D.toppers[i]
        : tab === 'light'
          ? [D.styles[i], 'light', D.lights[bulbs.palette][1][0]]
          : [D.tinsel[i][0], 'tinsel', D.tinsel[i][1]];
  ids.forEach((i, index) => {
    const [name, kind, color] = details(i);
    const el = button(
      options,
      miniature(kind, color, index),
      () => {
        erase = false;
        if (tab === 'light') {
          bulbs.style = i;
          if (pending) {
            pending.style = i;
            refreshDecor();
          }
        } else if (tab === 'tinsel') {
          state.trim = i;
          if (pending) {
            pending.style = i;
            refreshDecor();
          }
        }
        selection = i;
        tray();
      },
      '',
      name,
    );
    pressed(el, selection === i && !erase);
  });
  if (tab === 'ornament')
    button(
      options,
      icon('bag'),
      () =>
        collection((i) => {
          state.theme = i;
          resetItems();
          tray();
          save();
        }),
      '',
      'Change collection',
    );
  if (tab === 'light')
    button(options, icon('sliders') + ' Settings', lightSettings, 'options', 'Light settings');
  const touch = matchMedia('(pointer:coarse)').matches;
  const click = touch ? 'Tap' : 'Click';
  if (erase) hint(click + ' a decoration to remove it', true);
  else if (tab === 'top') hint(click + ' the top of the tree');
  else if (scene.climbed && !circleEnabled) hint('Drag to look · Descend to walk');
  else {
    const orbit = touch ? 'Swipe to circle' : 'A/D or drag to circle';
    const walk = touch ? 'Stick to move · Drag to look' : 'WASD to move · Drag to look';
    const motion = circleEnabled ? orbit : walk;
    hint(motion + ' · ' + click + (tab === 'ornament' ? ' to hang' : ' to pin'), !!pending);
  }
}
function lightSettings() {
  panel('Light settings');
  const existing = state.pieces.filter((p) => p.type === 'light');
  const target = pending || bulbs;
  let original = target,
    temp = { ...original };
  if (existing.length)
    field(
      'Strand',
      [
        pending ? 'In progress' : 'Next strand',
        ...existing.map((p, i) => 'Strand ' + (i + 1) + ' · ' + D.styles[p.style]),
      ],
      0,
      (i) => {
        original = i ? existing[i - 1] : target;
        temp = { ...original };
        for (const key of Object.keys(fields)) fields[key].value = temp[key];
        preview();
      },
    );
  const fields = {};
  let shown;
  function preview(key) {
    if (shown === temp && ['power', 'speed', 'pattern'].includes(key)) return;
    shown = temp;
    const pieces = state.pieces.map((p) => (p === original ? temp : p));
    if (pending?.points.length >= 2) pieces.push(original === pending ? temp : pending);
    scene.decorate(pieces);
  }
  for (const [key, label, values] of [
    ['style', 'Bulbs', D.styles],
    ['palette', 'Colour', D.lights.map((v) => v[0])],
    ['pattern', 'Pattern', D.patterns],
    ['speed', 'Speed', 10],
    ['power', 'Brightness', 100],
  ]) {
    fields[key] = field(label, values, temp[key], (v) => {
      temp[key] = v;
      preview(key);
    });
  }
  dialog.onclose = () => {
    dialog.onclose = null;
    refreshDecor();
  };
  button(
    content,
    'Apply settings',
    () => {
      if (original === target) {
        Object.assign(target, temp);
        bulbs = { ...temp, points: [] };
        selection = temp.style;
        tray();
      } else
        commit(
          state.pieces.map((p) => (p === original ? temp : p)),
          'light',
        );
      dialog.close();
    },
    'primary wide',
  );
}

function show(next) {
  mode = next;
  active = mode === 'setup' ? draft : state;
  document.body.dataset.mode = mode;
  release();
  scene.load(active, mode);
  setupFields();
  syncSound();
  $('back').hidden = !state;
  $('pause').innerHTML = icon('pause');
  $('pause').title = 'Pause showcase';
  if (mode === 'play') {
    tray();
    scene.resize();
  }
}
function start(keep) {
  const previous = !!state;
  state = { ...draft, pieces: keep ? draft.pieces : [] };
  undo = [];
  redo = [];
  resetItems();
  show('play');
  globalThis.experimentAction?.('start');
  save(previous);
}
$('start').onclick = () => start(false);
$('keep').onclick = () => start(true);
$('home').onclick = () => {
  finish();
  draft = { ...state, pieces: D.example(state.theme) };
  show('setup');
};
$('back').onclick = () => show('play');
$('orbit').onclick = () => {
  finish();
  show('orbit');
  globalThis.experimentAction?.('complete');
};
$('pause').onclick = () => {
  scene.pause(!scene.paused);
  $('pause').innerHTML = icon(scene.paused ? 'play' : 'pause');
  $('pause').title = scene.paused ? 'Resume showcase' : 'Pause showcase';
};
$('edit').onclick = () => show('play');
$('snap').onclick = $('photo').onclick = () => {
  const a = document.createElement('a');
  a.href = scene.photo();
  a.download = 'Evergreen.jpg';
  a.click();
  globalThis.experimentAction?.('download');
};
// Reuse the controls so reopening Share cannot start a second export while the first is busy.
const treeExport = document.createElement('div');
const exportStatus = document.createElement('p');
exportStatus.id = 'exportStatus';
exportStatus.setAttribute('role', 'status');
treeExport.append(exportStatus);
const exportButton = button(
  treeExport,
  icon('download', 18) + ' Download 3D tree (.glb)',
  async () => {
    exportButton.disabled = true;
    exportButton.setAttribute('aria-busy', 'true');
    exportStatus.textContent = 'Preparing your 3D tree…';
    try {
      const blob = await exportTreeGLB(state);
      const a = document.createElement('a');
      a.download = 'Evergreen.glb';
      const url = URL.createObjectURL(blob);
      // Give the browser time to start reading the file before releasing it.
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      a.href = url;
      a.click();
      globalThis.experimentAction?.('download');
      exportStatus.textContent = 'Your 3D tree is ready as Evergreen.glb.';
    } catch (error) {
      console.warn('Tree export failed', error);
      exportStatus.textContent = 'Couldn’t save the 3D tree. Try again or copy your design above.';
    } finally {
      exportButton.disabled = false;
      exportButton.removeAttribute('aria-busy');
    }
  },
  'wide',
);
exportButton.id = 'exportTree';
exportButton.setAttribute('aria-describedby', exportStatus.id);
$('share').onclick = () => {
  if (mode === 'play') finish();
  panel('Share your tree');
  const portable = location.protocol === 'file:';
  content.innerHTML =
    '<p>' +
    (portable
      ? 'Send this code with the offline edition. Paste it into Share to open the tree.'
      : 'This link holds your tree and room. Send it to a friend or bookmark it to keep decorating.') +
    '</p>';
  const input = document.createElement('input');
  input.type = 'text';
  input.setAttribute('aria-label', portable ? 'Tree code' : 'Tree link');
  input.value = (portable ? '' : location.origin + location.pathname) + D.encode(state);
  input.onfocus = () => input.select();
  content.append(input);
  const copy = button(
    content,
    portable ? 'Copy code' : 'Copy link',
    async () => {
      input.select();
      try {
        await navigator.clipboard.writeText(input.value);
        globalThis.experimentAction?.('share');
        copy.textContent = 'Copied';
      } catch {
        copy.textContent = document.execCommand('copy') ? 'Copied' : 'Select and copy the text above';
      }
    },
    'primary wide',
  );
  if (portable)
    button(
      content,
      'Open pasted code',
      () => {
        const tree = D.decode(input.value.slice(input.value.indexOf('#')));
        if (!tree) {
          copy.textContent = 'Check your tree code';
          return;
        }
        state = tree;
        undo = [];
        redo = [];
        resetItems();
        show('play');
        save();
        dialog.close();
      },
      'wide',
    );
  if (!exportButton.disabled)
    exportStatus.textContent = 'Save a static glTF model of your decorated tree without the room or ladder.';
  content.append(treeExport);
};
$('centre').onclick = () => {
  scene.reset();
  tray();
};
function toggleLadder() {
  scene.stow(!scene.stowed);
  audio.play('ladder');
  tray();
  notice(scene.stowed ? 'Ladder put away' : 'Ladder back in the room');
}
$('climb').onclick = () => {
  const up = scene.climb();
  audio.play('ladder');
  tray();
  if (!circleEnabled) hint(up ? 'On the ladder · L to descend' : 'Back on the floor');
};
const outOfReach = (hit) => !scene.climbed && D.sizes[state.size] * (tab === 'top' ? 1 : hit[1] / 255) > 2.06;
function place(x, y) {
  const hit = scene.pick(x, y, erase, tab === 'top');
  if (hit === 'ladder') {
    $('climb').click();
    return;
  }
  if (!hit) {
    notice(erase ? 'Click a decoration to remove it' : 'Aim for a branch · C to centre');
    return;
  }
  if (erase) {
    commit(
      state.pieces.filter((p) => p !== hit),
      'undo',
    );
    return;
  }
  if (tab === 'top' && hit[1] < 202) {
    notice('Aim for the highest branches');
    return;
  }
  if (outOfReach(hit)) {
    notice('Too high · Use the ladder (L)');
    return;
  }
  if (tab === 'ornament') {
    if (D.count(state.pieces) >= D.limit) {
      notice('Tree full · Remove a few decorations first');
      return;
    }
    if (state.theme === 6) {
      const idx = grab.indexOf(selection);
      grab[idx] = randomItem();
    }
    commit([...state.pieces, { type: tab, item: selection, at: hit }], 'glass');
    if (state.theme === 6) {
      selection = grab[Math.floor(Math.random() * grab.length)];
      tray();
    }
  } else if (tab === 'top') {
    commit([...state.pieces.filter((p) => p.type !== 'top'), { type: tab, item: selection }], 'light');
  } else {
    if (D.count(state.pieces) + (pending ? pending.points.length + 1 : 2) > D.limit) {
      notice('Tree full · Remove a few decorations first');
      return;
    }
    if (!pending)
      pending = tab === 'light' ? { ...bulbs, points: [] } : { type: tab, style: selection, points: [] };
    const last = pending.points.at(-1);
    if (last && last[0] === hit[0] && last[1] === hit[1]) return;
    pending.points.push(hit);
    if (pending.points.length === 80) finish();
    else {
      audio.play(tab);
      refreshDecor();
      tray();
    }
  }
}
function release() {
  hideAim();
  drag = null;
  scene.keys.clear();
  scene.stick.set(0, 0);
  $('stick').firstElementChild.style.transform = '';
}
canvas.onpointerdown = (e) => {
  if (e.button !== 0 || drag) return;
  canvas.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
};
const aim = $('aim'),
  dot = aim.querySelector('circle'),
  guide = aim.querySelector('path');
function aimAt(x, y) {
  const hit = scene.pick(x, y, false, tab === 'top');
  canvas.style.cursor = hit === 'ladder' ? 'pointer' : '';
  if (!hit || hit === 'ladder') {
    aim.setAttribute('hidden', '');
    return;
  }
  aim.removeAttribute('hidden');
  aim.classList.toggle('high', outOfReach(hit));
  const [px, py] = scene.project(hit);
  dot.setAttribute('cx', px);
  dot.setAttribute('cy', py);
  // Trace the same droop used for the strand mesh, in screen coordinates.
  let path = '';
  if (pending)
    for (let i = 0; i <= 20; i++) {
      const [angle, h] = D.drape(pending.points.at(-1), hit, i / 20);
      const point = scene.project([(angle * 256) / D.turn, h * 255]);
      if (point[2]) path += (path ? 'L' : 'M') + point[0] + ' ' + point[1];
    }
  guide.setAttribute('d', path);
}
function hideAim() {
  hover = null;
  aim.setAttribute('hidden', '');
  canvas.style.cursor = '';
}
canvas.onpointerleave = hideAim;
canvas.onpointermove = (e) => {
  if (!drag && e.pointerType === 'mouse' && mode === 'play' && !erase) {
    hover = [e.clientX, e.clientY];
    aimAt(...hover);
  } else hideAim();
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 5) return;
  // A sideways swipe should stay level even if the thumb arcs a little.
  if (!drag.moved && mode === 'play' && circleEnabled && e.pointerType === 'touch')
    drag.level = Math.abs(dx) > Math.abs(dy) * 2;
  drag.moved = true;
  drag.x = e.clientX;
  drag.y = e.clientY;
  scene.look(dx, drag.level ? 0 : dy);
};
canvas.onpointerup = (e) => {
  if (drag?.id !== e.pointerId) return;
  hideAim();
  if (mode === 'play' && !drag.moved) {
    place(e.clientX, e.clientY);
    if (pending && e.pointerType === 'mouse') hover = [e.clientX, e.clientY];
  }
  drag = null;
};
canvas.onpointercancel = () => (drag = null);
canvas.onwheel = (e) => {
  if (mode !== 'setup') scene.magnify(e.deltaY);
};
const stick = $('stick');
stick.onpointerdown = (e) => {
  stick.setPointerCapture(e.pointerId);
  stick.onpointermove(e);
};
stick.onpointermove = (e) => {
  if (!stick.hasPointerCapture(e.pointerId)) return;
  const box = stick.getBoundingClientRect();
  scene.stick
    .set(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2)
    .divideScalar(28)
    .clampLength(0, 1);
  // Absorb the slight vertical drift of a thumb pushing sideways.
  if (circleEnabled && Math.abs(scene.stick.y) < Math.abs(scene.stick.x) * 0.3) scene.stick.y = 0;
  stick.firstElementChild.style.transform =
    'translate(' + scene.stick.x * 23 + 'px,' + scene.stick.y * 23 + 'px)';
};
stick.onlostpointercapture = () => {
  scene.stick.set(0, 0);
  stick.firstElementChild.style.transform = '';
};
window.onblur = release;
window.onkeyup = (e) => scene.keys.delete(e.code);
window.onkeydown = (e) => {
  if (dialog.open || e.metaKey || e.ctrlKey || e.altKey) return;
  if (mode === 'orbit' && e.code === 'Escape') $('edit').click();
  if (mode !== 'play') return;
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown'].includes(e.code)) {
    e.preventDefault();
    if (scene.climbed && !circleEnabled) {
      hint('Descend the ladder to walk · L');
      return;
    }
    scene.keys.add(e.code);
    return;
  }
  if (e.repeat) return;
  if (e.code === 'KeyM') return setMovement(!circleEnabled);
  if (e.code === 'KeyH') return toggleLadder();
  if (e.code === 'KeyP') return $('snap').click();
  if (e.code === 'Escape') {
    if (pending) $('cancel').click();
    else if (erase) $('erase').click();
    else if (scene.climbed) $('climb').click();
  }
  if (e.code === 'Enter' && pending && !$('movement').contains(document.activeElement)) {
    e.preventDefault();
    $('finish').click();
  }
  const action = { KeyL: 'climb', KeyC: 'centre', KeyE: 'erase', KeyZ: 'undo', KeyY: 'redo', KeyO: 'orbit' }[
    e.code
  ];
  if (action) $(action).click();
};
function updateAnchor() {
  if (!pending) $('anchor').hidden = true;
  else {
    const [x, y, visible] = scene.project(pending.points.at(-1));
    $('anchor').hidden = !visible;
    $('anchor').style.left = x + 'px';
    $('anchor').style.top = y + 'px';
  }
}

function run(now) {
  scene.tick(now);
  if (hover && scene.keys.size) aimAt(...hover);
  if (pending) updateAnchor();
  requestAnimationFrame(run);
}
try {
  scene = world(canvas, (value) => {
    low = value;
    if ($('detail')) $('detail').textContent = 'Rendering in ' + (low ? 'low' : 'high') + ' detail.';
  });
  if (state) resetItems();
  else draft.pieces = D.example(0);
  show(mode);
  window.onresize = scene.resize;
  window.onhashchange = () => {
    const restored = D.decode(location.hash);
    if (!restored) {
      notice('This tree link is incomplete');
      return;
    }
    state = restored;
    dialog.close();
    undo = [];
    redo = [];
    resetItems();
    show('play');
  };
  run(performance.now());
  $('loading').hidden = true;
  if (!state && location.hash) notice('This tree link is incomplete');
} catch (error) {
  $('loading').textContent = 'Evergreen needs WebGL. Enable hardware acceleration and reload to try again.';
  console.error(error);
}
