// Loaded only by the loopback preview. Adapters read an explicit list of labels,
// never page URLs, form values, local storage or audio. Screenshots are opt-in.
(() => {
  const project = document.currentScript.dataset.project;
  let version = document.currentScript.dataset.version;
  const adapters = {
    hearthvale() {
      const label = (selector) => document.querySelector(selector)?.textContent.trim();
      const panel = document.querySelector('#panel:not([hidden])');
      return {
        village: label('#name'),
        ...window.previewVillage?.(),
        date: [label('#season'), label('#year')].join(', '),
        population: label('#count'),
        homes: label('#homes'),
        speed: document.querySelector('#pause[aria-label="Play"]')
          ? 'Paused'
          : label('#speeds [aria-pressed=true]'),
        panel: panel && label('#heading'),
        activity: panel && label('#activity'),
        following: panel && label('#follow') === 'Stop following' ? label('#heading') : null,
      };
    },
  };
  function capture() {
    const labels = adapters[project]?.() || {};
    const context = { opened: new Date().toISOString(), viewport: innerWidth + '×' + innerHeight };
    for (const [key, value] of Object.entries(labels)) {
      if (value) context[key] = value.slice(0, 320);
    }
    return context;
  }

  const host = document.createElement('aside');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { all: initial; position: fixed; z-index: 2147483647; top: 82px; right: 24px;
        color: #fff8e7; font: 14px/1.4 system-ui, sans-serif; }
      * { box-sizing: border-box; }
      [hidden] { display: none !important; }
      button { color: inherit; cursor: pointer; background: none; font: inherit; font-weight: 600;
        display: inline-flex; align-items: center; justify-content: center; gap: 7px;
        padding: 9px 12px; border: 1px solid #f2cf8e55; border-radius: 10px; }
      button:disabled { opacity: .56; cursor: default; }
      button:hover:enabled { filter: brightness(1.2); background-color: #344b40; }
      button:focus-visible, textarea:focus { outline: 2px solid #f2cf8e; outline-offset: 2px; }
      #launch, form, #queue, #tray { background: #192820f7; border: 1px solid #d6ba7b94;
        box-shadow: 0 3px 16px #10161040; border-radius: 18px; }
      #launch { border-radius: 30px; font-size: 13px; }
      #launch:hover { background: #344b40; }
      kbd { color: #f2cf8e; font: 600 11px system-ui; border: 1px solid #f2cf8e64;
        border-radius: 4px; padding: 0 4px; }
      svg { width: 17px; height: 17px; color: #f2cf8e; }
      form, #tray { padding: 16px; margin: 0; width: min(336px, 100vw - 24px);
        max-height: calc(100dvh - 98px); overflow: auto; }
      header, footer { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
      strong { font-size: 17px; }
      #close { font: 22px/1 system-ui; border: 0; padding: 3px 6px; }
      #where { color: #f2cf8e; font-size: 12px; margin: 2px 0 12px; }
      textarea { display: block; color: inherit; background: #0f1c17; width: 100%; padding: 12px;
        border: 1px solid #ffe0a352; font: 15px/1.45 system-ui; border-radius: 9px; min-height: 90px;
        resize: vertical; user-select: text; }
      textarea::placeholder { color: #acb7af; }
      #status { font-size: 12px; color: #c5cfbf; margin: 11px 0; }
      #snapshot { font-size: 13px; margin-top: 10px; padding: 7px 10px; }
      #picture img { display: block; width: 100%; max-height: 185px; object-fit: contain; margin: 9px 0; }
      #picture a, article a { color: #f2cf8e; }
      #picture footer, article a { font-size: 12px; }
      article a { display: block; margin: 6px 0; }
      #status[data-error] { color: #ffbc9d; }
      #voice[aria-pressed=true] { color: #ffc1ad; border-color: #ffab91; }
      #save { background: #f2cf8e; color: #192820; }
      #save:enabled:hover { background: #ffe1ac; }
      @media(max-width:750px), (max-height:530px) {
        :host { right: 12px; top: 62px; }
        #launch { padding: 9px; }
        form, #tray { max-height: calc(100dvh - 74px); }
        kbd { display:none; }
        textarea { font-size:16px; }
      }
      #bar { display:flex; justify-content:flex-end; gap:6px; }
      #queue { border-radius:30px; font-size:13px; color:#ffda92; }
      #queue.alert { background:#783c25; color:white; }
      #tray { margin-top:8px; max-height:calc(100dvh - 158px); overscroll-behavior:contain; }
      #tray header { margin-bottom:10px; }
      #hide { padding:3px 9px; }
      #items article { border-top:1px solid #ffffff28; padding:10px 0; font-size:13px; white-space:pre-wrap; overflow-wrap:anywhere; }
      #items b { display:block; color:#f3d397; margin-bottom:4px; }
      #items article[data-state=required] b { color:#ffa388; }
      #items article[data-state=done] b { color:#a5deb3; }
      #items small { display:block; margin-top:6px; color:#ddd9c7; font-size:12px; }
      #revision {border-radius:24px;background:#192820f7;color:#afdeac;font-size:12px}
      #revision[data-reload]{background:#784229;color:#fff}
      #filter{color:inherit;background:#253d32;padding:6px;border:1px solid #dfca944f;border-radius:8px;width:100%;font:inherit}
      #items article[draggable=true]{cursor:grab}
      #items .priority{display:flex;gap:6px;align-items:center;color:#ddd4be;font-size:12px;margin-bottom:4px}
      #items .priority span{flex:1}
      #items article.before{box-shadow:inset 0 3px #efcb89}
      #items article.after{box-shadow:inset 0 -3px #efcb89}
      #items .priority button{padding:1px 9px}
      #queueError{color:#ffbaa1}
      @media(max-width:500px){#bar{max-width:calc(100vw - 24px);flex-wrap:wrap}#bar button{padding:7px 8px}}
      #items time { float:right; font-size:11px; color:#c8cdb9; }
    </style>
    <div id="bar">
    <button id="revision" title="Watching the local build" aria-live="polite">ϟ Live</button>
    <button id="queue" aria-expanded="false" aria-controls="tray">Queue</button>
    <button id="launch" aria-label="Add a local note" aria-keyshortcuts="N" title="Add a local note (N)">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
        <path d="M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4M4 16l4 4"/>
      </svg>
      <span id="caption" role="status">Note</span><kbd>N</kbd>
    </button>
    </div>
    <section id="tray" hidden>
      <header><strong>Playtest queue</strong><button id="hide">Close</button></header>
      <select id="filter" aria-label="Filter notes by status">
        <option value="all">All except archived</option>
        <option value="open">Open notes</option>
        <option value="working">In progress</option>
        <option value="queued">Queued</option>
        <option value="required">Feedback required</option>
        <option value="done">Done</option>
        <option value="archived">Archived</option>
      </select>
      <div id="queueError" role="status"></div>
      <div id="items"></div>
    </section>
    <form hidden aria-label="Local feedback">
      <header><strong>Playtest note</strong><button type="button" id="close" aria-label="Minimise note" title="Minimise (Esc)">×</button></header>
      <div id="where"></div>
      <textarea maxlength="4000" rows="4" aria-label="Feedback" placeholder="What did you notice?"></textarea>
      <button type="button" id="snapshot">Take screenshot</button>
      <div hidden id="picture">
        <img alt="Village screenshot attached to this draft">
        <footer><a id="download">Download JPEG</a>
          <button type="button" id="detach">Remove</button></footer>
      </div>
      <p id="status" role="status"></p>
      <footer>
        <button type="button" id="voice" aria-pressed="false">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M9 22h6"/>
          </svg>
          <span>Dictate</span>
        </button>
        <button id="save" type="submit" disabled>Save note</button>
      </footer>
    </form>`;
  document.body.append(host);
  const $ = (selector) => root.querySelector(selector);
  const form = $('form'),
    input = $('textarea'),
    launch = $('#launch'),
    voice = $('#voice');
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ Enter' : 'Ctrl Enter';
  const idle = 'Local notes only. Press ' + shortcut + ' to save.';
  const fallback = 'Type here or use your keyboard’s dictation.';
  const speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const options = { langs: ['en-US'], processLocally: true };
  const supported = speech && 'processLocally' in speech.prototype && speech.available;
  let draft,
    recognition,
    saving = false,
    installing = false,
    timer;
  let installOffered = false;

  function status(text, error = false) {
    $('#status').textContent = text;
    $('#status').toggleAttribute('data-error', error);
  }
  let capturing = false, replay;
  function captureReplay() {
    if (project !== 'hearthvale' || !window.previewReplay) return;
    replay = window.previewReplay().catch(() => null);
  }
  function showContext() {
    const { village, seed, landscape, date, panel } = draft.context;
    $('#where').textContent = [village || project, landscape, seed && 'Seed ' + seed, date, panel,
      replay && 'Local replay']
      .filter(Boolean).join(' · ');
  }
  function picture() {
    const src = draft?.image;
    $('#picture').hidden = !src;
    $('#snapshot').textContent = src ? 'Retake screenshot' : 'Take screenshot';
    if (src) {
      $('#picture img').src = $('#download').href = src;
      $('#download').download = project + '-' + draft.id + '.jpg';
    } else {
      $('#picture img').removeAttribute('src');
      $('#download').removeAttribute('href');
    }
  }
  $('#snapshot').hidden = project !== 'hearthvale' || !version.includes('.');
  $('#detach').onclick = () => {
    delete draft.image;
    picture();
    status(idle);
  };
  $('#snapshot').onclick = () => {
    capturing = true;
    controls();
    status('Capturing the next frame…');
    const finish = () => {
      clearTimeout(timeout);
      delete window.previewFrame;
      capturing = false;
      controls();
    };
    const timeout = setTimeout(() => {
      finish();
      status('No frame available. Reload the local preview and try again.', true);
    }, 3000);
    window.previewFrame = (scene) => {
      finish();
      try {
        const canvas = document.createElement('canvas');
        const factor = Math.min(1, 1920 / Math.max(scene.width, scene.height));
        canvas.width = Math.round(scene.width * factor);
        canvas.height = Math.round(scene.height * factor);
        canvas.getContext('2d').drawImage(scene, 0, 0, canvas.width, canvas.height);
        const src = canvas.toDataURL('image/jpeg', 0.9);
        if (src.length > 2000023 || !src.startsWith('data:image/jpeg;base64,')) throw Error();
        draft.image = src;
        draft.context = capture();
        captureReplay();
        showContext();
        picture();
        status('Attached to this draft. Save a note to store it locally.');
      } catch {
        status('Could not capture the scene. Try a smaller window.', true);
      }
    };
  };
  function controls() {
    $('#snapshot').disabled = $('#detach').disabled = saving || capturing;
    input.readOnly = saving || !!recognition;
    $('#save').disabled = capturing || input.readOnly || !input.value.trim() || input.value.length > input.maxLength;
    $('#close').disabled = saving || capturing;
    voice.disabled = saving || installing;
  }
  const tray = $('#tray'),
    queueButton = $('#queue');
  let previous = '',
    checking = false;
  function showQueue(show) {
    tray.hidden = !show;
    queueButton.setAttribute('aria-expanded', String(show));
    if (show) updateQueue();
  }
  queueButton.onclick = () => showQueue(tray.hidden);
  $('#hide').onclick = () => showQueue(false);
  const revision = $('#revision'),
    filter = $('#filter');
  const showBuild = (label, hint, reload = false) => {
    revision.textContent = label;
    revision.title = hint;
    revision.toggleAttribute('data-reload', reload);
  };
  revision.onclick = () => {
    if (!revision.hasAttribute('data-reload')) return showQueue(true);
    if (draft || saving) {
      showQueue(true);
      $('#queueError').textContent = 'Save your draft before reloading.';
      return;
    }
    location.reload();
  };
  let rejected;
  async function updateBuild(next) {
    if (!next || next === version || next === rejected) return;
    const [shell, engine] = next.split('.');
    try {
      if (shell !== version.split('.')[0] || !window.applyPreview || !engine) throw Error();
      showBuild('ϟ Updating', 'Applying changes to this village');
      const modules = await import('/_feedback/modules.js?' + next);
      window.applyPreview(modules, engine !== version.split('.')[1]);
      version = next;
      showBuild('ϟ Updated', 'Updated in place at ' + new Date().toLocaleTimeString());
    } catch {
      rejected = next;
      showBuild('↻ Reload', 'A full page reload is needed. Save any draft first.', true);
    }
  }
  let dragged,
    updating = false;
  const filterKey = 'feedback-filter-' + project;
  try {
    const saved = localStorage.getItem(filterKey) || sessionStorage.getItem(filterKey);
    if ([...filter.options].some(option => option.value === saved)) filter.value = saved;
  } catch {} // The current tab still remembers the selection without storage.
  filter.onchange = () => {
    try { localStorage.setItem(filterKey, filter.value); } catch {}
    previous = '';
    updateQueue();
  };
  function reorder(id, target, after) {
    if (id && target && id !== target) changeQueue('move', { id, target, after });
  }
  async function changeQueue(action, data) {
    if (updating) return;
    updating = true;
    try {
      const result = await fetch('/_feedback/' + action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(5000),
      });
      if (!result.ok) throw Error();
      $('#queueError').textContent = '';
    } catch {
      $('#queueError').textContent = 'Could not update the queue. Try again.';
    } finally {
      updating = false;
      dragged = null;
      previous = '';
      updateQueue();
    }
  }
  function priority(article, row, items) {
    const index = items.indexOf(row);
    const bar = document.createElement('div');
    bar.className = 'priority';
    const caption = document.createElement('span');
    caption.textContent = '⠿  Priority ' + row.priority;
    bar.append(caption);
    for (const dir of [-1, 1]) {
      const b = document.createElement('button');
      b.textContent = dir < 0 ? '↑' : '↓';
      b.title = dir < 0 ? 'Move up' : 'Move down';
      b.disabled = !items[index + dir];
      b.onclick = () => reorder(row.id, items[index + dir].id, dir > 0);
      bar.append(b);
    }
    article.append(bar);
    article.draggable = true;
    article.ondragstart = (e) => {
      dragged = row.id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', row.id);
    };
    const bottom = (e) => e.clientY > article.getBoundingClientRect().top + article.offsetHeight * 0.5;
    article.ondragover = (e) => {
      if (!dragged || dragged === row.id) return;
      e.preventDefault();
      article.className = bottom(e) ? 'after' : 'before';
    };
    article.ondragleave = () => (article.className = '');
    article.ondragend = () => {
      dragged = null;
    };
    article.ondrop = (e) => {
      e.preventDefault();
      article.className = '';
      reorder(dragged, row.id, bottom(e));
    };
  }
  async function updateQueue() {
    if (document.hidden || checking) return;
    checking = true;
    try {
      const res = await fetch('/_feedback/queue', {
        headers: { 'X-Playtest': project },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw Error();
      await updateBuild(res.headers.get('X-Preview-Version'));
      if (dragged || updating) return;
      const data = await res.text();
      if (previous === data) return;
      const labels = {required: 'Feedback required', working: 'In progress', queued: 'Queued',
        done: 'Done', archived: 'Archived'};
      const all = JSON.parse(data);
      const isOpen = (r) => r.status !== 'done' && r.status !== 'archived';
      const pending = all.filter(isOpen);
      pending.forEach((row, index) => (row.priority = index + 1));
      const completed = all
        .filter((r) => !isOpen(r))
        .sort((a, b) => b.updated.localeCompare(a.updated));
      const rows = [...pending, ...completed];
      const needs = rows.some((r) => r.status === 'required');
      const openCount = pending.length;
      queueButton.classList.toggle('alert', needs);
      queueButton.textContent = needs ? 'Feedback required' : 'Queue · ' + openCount;
      const list = $('#items');
      list.replaceChildren();
      const shown = rows.filter(
        (r) =>
          (filter.value === 'all' && r.status !== 'archived') ||
          r.status === filter.value ||
          (filter.value === 'open' && isOpen(r)),
      );
      if (!shown.length) list.textContent = rows.length ? 'No matching notes.' : 'No saved notes yet.';
      const active = shown.filter(isOpen);
      for (const row of shown) {
        const article = document.createElement('article');
        article.dataset.state = row.status;
        if (isOpen(row)) priority(article, row, active);
        const label = document.createElement('b'),
          stamp = document.createElement('time');
        label.textContent = labels[row.status];
        stamp.textContent = new Date(row.updated).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });
        article.append(stamp, label, row.text);
        for (const [i, id] of (row.replays || []).entries()) {
          const link = document.createElement('a');
          link.href = '/hearthvale/#replay.' + id;
          link.target = '_blank';
          link.rel = 'noopener';
          link.textContent = i ? 'Replay follow-up ' + i : 'Replay village';
          article.append(link);
        }
        for (const shot of row.shots || []) {
          const link = document.createElement('a');
          link.href = '#';
          link.textContent = 'Download screenshot · ' + shot;
          link.onclick = async (event) => {
            event.preventDefault();
            try {
              const response = await fetch('/_feedback/shots/' + shot, { headers: { 'X-Playtest': project } });
              if (!response.ok) throw Error();
              const a = document.createElement('a');
              a.href = URL.createObjectURL(await response.blob());
              a.download = project + '-' + shot;
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 10000);
            } catch {
              $('#queueError').textContent = 'Could not load this screenshot.';
            }
          };
          article.append(link);
        }
        if (row.message) {
          const detail = document.createElement('small');
          detail.textContent = row.message + (row.status === 'required' ? ' Reply in the chat.' : '');
          article.append(detail);
        }
        if (!isOpen(row)) {
          const archive = document.createElement('button');
          const archived = row.status === 'archived';
          archive.textContent = archived ? 'Restore to Done' : 'Archive';
          archive.style.marginRight = '8px';
          archive.onclick = () => changeQueue('archive', { id: row.id, archived: !archived });
          const reopen = document.createElement('button');
          reopen.textContent = 'Reopen';
          reopen.style.marginTop = '10px';
          reopen.onclick = () => {
            if (draft) {
              $('#queueError').textContent = 'Finish the current draft before reopening a note.';
              return;
            }
            $('#queueError').textContent = '';
            open(row);
          };
          article.append(document.createElement('br'), archive, reopen);
        }
        list.append(article);
      }
      previous = data;
    } catch {
      previous = '';
      queueButton.textContent = 'Queue offline';
    } finally {
      checking = false;
    }
  }
  updateQueue();
  setInterval(updateQueue, 3000);
  document.addEventListener('visibilitychange', updateQueue);

  function open(row) {
    showQueue(false);
    $('#bar').hidden = true;
    clearTimeout(timer);
    if (!draft) captureReplay();
    draft ??= {
      id: crypto.randomUUID().replaceAll('-', '').slice(0, 12),
      context: capture(),
      dictated: false,
      reopen: row?.id,
    };
    if (row) input.placeholder = 'Add more detail about “' + row.text.slice(0, 80) + '”';
    else if (!draft.reopen) input.placeholder = 'What did you notice?';
    $('form strong').textContent = draft.reopen ? 'Add a follow-up' : 'Playtest note';
    $('#save').textContent = draft.reopen ? 'Reopen note' : 'Save note';
    showContext();
    launch.hidden = true;
    form.hidden = false;
    picture();
    voice.hidden = !supported;
    status(supported ? idle : fallback);
    controls();
    input.focus();
  }
  function close() {
    if (saving || capturing) return;
    cancelVoice();
    if (!input.value.trim() && !draft?.image) {
      draft = null;
      input.value = '';
    }
    form.hidden = true;
    $('#bar').hidden = false;
    launch.hidden = false;
    $('#caption').textContent = draft ? 'Draft' : 'Note';
  }
  launch.onclick = () => open();
  $('#close').onclick = close;
  input.oninput = () => {
    if (input.value.length <= input.maxLength) status(supported ? idle : fallback);
    controls();
  };
  // Stop game shortcuts even for targets retargeted to the shadow host.
  for (const event of ['keydown', 'keypress', 'keyup']) {
    root.addEventListener(event, (e) => {
      e.stopPropagation();
      if (event !== 'keydown' || e.isComposing) return;
      if (form.hidden) {
        if (e.key === 'Escape') showQueue(false);
        return;
      }
      if (e.key === 'Escape') close();
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !$('#save').disabled) {
        e.preventDefault();
        form.requestSubmit();
      }
    });
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        e.key.toLowerCase() !== 'n' ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        e.repeat ||
        e.isComposing ||
        (e.target === host && !form.hidden) ||
        e.target.isContentEditable ||
        e.target.matches?.('input,textarea,select')
      )
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      open();
    },
    true,
  );
  form.onsubmit = async (e) => {
    e.preventDefault();
    if ($('#save').disabled) return;
    saving = true;
    controls();
    status('Saving locally…');
    try {
      const snapshot = await replay;
      const response = await fetch('/_feedback/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, ...snapshot, text: input.value.trim() }),
        signal: AbortSignal.timeout(6000),
      });
      if (response.status !== 204) throw Error();
      saving = false;
      input.value = '';
      delete draft.image;
      picture();
      close();
      updateQueue();
      $('#caption').textContent = replay && !snapshot ? 'Saved without replay' : 'Saved ✓';
      replay = null;
      timer = setTimeout(() => {
        $('#caption').textContent = 'Note';
      }, 2100);
    } catch {
      status('Couldn’t save. Check the local server and retry. Your draft is still here.', true);
    } finally {
      saving = false;
      controls();
    }
  };

  function resetVoice() {
    recognition = null;
    installOffered = false;
    voice.setAttribute('aria-pressed', 'false');
    $('#voice span').textContent = 'Dictate';
    controls();
  }
  function cancelVoice() {
    const active = recognition;
    resetVoice();
    active?.abort();
  }
  window.addEventListener('pagehide', cancelVoice);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelVoice();
  });
  voice.onclick = async () => {
    if (recognition) {
      status('Finishing dictation…');
      recognition.stop();
      return;
    }
    const current = draft;
    let available;
    installing = true;
    controls();
    try {
      available = await speech.available(options);
      if (form.hidden || current !== draft) return;
      if (available === 'downloadable') {
        if (!installOffered) {
          installOffered = true;
          $('#voice span').textContent = 'Install English';
          status(
            'Your browser needs its English speech pack for on-device dictation. Install once, then press Dictate.',
          );
          return;
        }
        status('Installing the English speech pack…');
        if (!(await speech.install(options))) throw Error();
        if (current !== draft || form.hidden) return;
        installOffered = false;
        status('Ready. Press Dictate to begin.');
        $('#voice span').textContent = 'Dictate';
        return;
      }
      if (available === 'downloading') {
        status('The speech pack is downloading. Try again in a moment.');
        return;
      }
      if (available !== 'available') throw Error();
    } catch {
      status('On-device speech is unavailable. ' + fallback, true);
      return;
    } finally {
      installing = false;
      controls();
    }
    if (form.hidden || current !== draft || document.hidden || saving) return;
    const before = input.value.trimEnd();
    const session = new speech();
    recognition = session;
    session.lang = options.langs[0];
    session.processLocally = true;
    session.continuous = true;
    session.interimResults = true;
    voice.setAttribute('aria-pressed', 'true');
    $('#voice span').textContent = 'Stop';
    status('Waiting for microphone access…');
    controls();
    session.onstart = () => {
      if (session === recognition) status('Listening on this device. Press Stop when you’re done.');
    };
    session.onresult = (e) => {
      if (session !== recognition) return;
      const spoken = Array.from(e.results, (result) => result[0].transcript.trim())
        .join(' ')
        .trim();
      if (!spoken) return;
      draft.dictated = true;
      input.value = [before, spoken].filter(Boolean).join(' ');
      input.scrollTop = input.scrollHeight;
    };
    session.onerror = (e) => {
      if (session !== recognition) return;
      resetVoice();
      status(
        e.error === 'not-allowed'
          ? 'Allow microphone access to dictate, or type a note.'
          : 'Dictation stopped. ' + fallback,
        true,
      );
    };
    session.onend = () => {
      if (session !== recognition) return;
      resetVoice();
      status(
        input.value.length > input.maxLength
          ? 'Shorten this note to 4,000 characters.'
          : 'Review your note before saving.',
      );
      input.focus();
    };
    try {
      session.start();
    } catch {
      resetVoice();
      status('Couldn’t start dictation. ' + fallback, true);
    }
  };
})();
