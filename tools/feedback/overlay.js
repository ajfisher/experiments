// Loaded only by the loopback preview. Adapters read an explicit list of labels,
// never page URLs, form values, local storage, audio or screenshots.
(() => {
  const project = document.currentScript.dataset.project;
  const adapters = {
    hearthvale() {
      const label = (selector) => document.querySelector(selector)?.textContent.trim();
      const panel = document.querySelector('#panel:not([hidden])');
      return {
        village: label('#name'),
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
      #launch, form { background: #192820f7; border: 1px solid #d6ba7b94;
        box-shadow: 0 3px 16px #10161040; border-radius: 18px; }
      #launch { border-radius: 30px; font-size: 13px; }
      #launch:hover { background: #344b40; }
      kbd { color: #f2cf8e; font: 600 11px system-ui; border: 1px solid #f2cf8e64;
        border-radius: 4px; padding: 0 4px; }
      svg { width: 17px; height: 17px; color: #f2cf8e; }
      form { padding: 16px; margin: 0; width: min(336px, 100vw - 24px);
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
      #status[data-error] { color: #ffbc9d; }
      #voice[aria-pressed=true] { color: #ffc1ad; border-color: #ffab91; }
      #save { background: #f2cf8e; color: #192820; }
      #save:enabled:hover { background: #ffe1ac; }
      @media(max-width:750px), (max-height:530px) {
        :host { right: 12px; top: 62px; }
        #launch { padding: 9px; }
        form { max-height: calc(100dvh - 74px); }
        kbd { display:none; }
        textarea { font-size:16px; }
      }
    </style>
    <button id="launch" aria-label="Add a local note" aria-keyshortcuts="N" title="Add a local note (N)">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
        <path d="M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4M4 16l4 4"/>
      </svg>
      <span id="caption" role="status">Note</span><kbd>N</kbd>
    </button>
    <form hidden aria-label="Local feedback">
      <header><strong>Playtest note</strong><button type="button" id="close" aria-label="Minimise note" title="Minimise (Esc)">×</button></header>
      <div id="where"></div>
      <textarea maxlength="4000" rows="4" aria-label="Feedback" placeholder="What did you notice?"></textarea>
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
  function controls() {
    input.readOnly = saving || !!recognition;
    $('#save').disabled = input.readOnly || !input.value.trim() || input.value.length > input.maxLength;
    $('#close').disabled = saving;
    voice.disabled = saving || installing;
  }
  function open() {
    clearTimeout(timer);
    draft ??= {
      id: crypto.randomUUID().replaceAll('-', '').slice(0, 12),
      context: capture(),
      dictated: false,
    };
    const { village, date, panel } = draft.context;
    $('#where').textContent = [village || project, date, panel].filter(Boolean).join(' · ');
    launch.hidden = true;
    form.hidden = false;
    voice.hidden = !supported;
    status(supported ? idle : fallback);
    controls();
    input.focus();
  }
  function close() {
    if (saving) return;
    cancelVoice();
    if (!input.value.trim()) {
      draft = null;
      input.value = '';
    }
    form.hidden = true;
    launch.hidden = false;
    $('#caption').textContent = draft ? 'Draft' : 'Note';
  }
  launch.onclick = open;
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
      const response = await fetch('/_feedback/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, text: input.value.trim() }),
        signal: AbortSignal.timeout(6000),
      });
      if (response.status !== 204) throw Error();
      saving = false;
      input.value = '';
      close();
      $('#caption').textContent = 'Saved ✓';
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
