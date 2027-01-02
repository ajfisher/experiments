// Inlined in the hosted index only. Projects pass an action, never user data.
(() => {
  'use strict';
  const { experiment: slug, launch } = document.currentScript.dataset;
  const gallery = slug === 'gallery';
  const origin = 'https://experiments.ajf.io';
  const path = gallery ? '/' : '/' + slug + '/';
  if (location.origin !== origin || window.top !== window || navigator.onLine === false ||
      ![path, path.slice(0, -1), path + 'index.html'].includes(location.pathname) ||
      navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;

  // This URL immediately redirects to put the app under its service worker.
  if (location.pathname === '/cabin-loops' && 'serviceWorker' in navigator) return;
  const id = 'G-CPBBDZJVXJ';
  const key = 'experiments.analytics.v1';
  let enabled = false, loaded = false, started = false, completed = false;
  const entry = /^https?:\/\//.test(document.referrer) ? new URL(document.referrer).origin : '';

  function entryPoint() {
    // Both sites use no-referrer. Match only the next destination in this
    // tab. The only configured cross-domain partner is the blog.
    try {
      const last = sessionStorage.getItem(key + '.next');
      sessionStorage.removeItem(key + '.next');
      if (last) {
        const [project, time] = JSON.parse(last);
        const elapsed = Date.now() - time;
        if (project === slug && elapsed >= 0 && elapsed < 30000) return 'Gallery';
      }
    } catch { /* No storage or an invalid marker. */ }
    if (entry === 'https://ajfisher.me' || (!entry && new URLSearchParams(location.search).has('_gl'))) return 'Blog';
    if (entry === origin) return 'Experiments';
    return entry ? 'External' : 'Direct or unknown';
  }

  function age() {
    const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Australia/Melbourne' }).format(new Date());
    const day = (Date.parse(date) - Date.parse(launch)) / 86400000 + 1;
    return day >= 1 && day <= 7 ? 'Day ' + day : 'Later';
  }

  function gtag() { window.dataLayer.push(arguments); }

  function enable() {
    enabled = true;
    window['ga-disable-' + id] = false;
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    const source = entryPoint();
    gtag('js', new Date());
    gtag('config', id, {
      send_page_view: false,
      page_location: origin + path,
      page_title: gallery ? 'Experiments' : 'Experiments / ' + slug,
      page_referrer: entry,
      cookie_domain: location.hostname,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      experiment_slug: slug,
      experiment_entry: source,
      ...(gallery ? {} : { experiment_age: age() }),
    });
    gtag('event', 'page_view');
    // Same-tab navigation can unload the gallery before its tag has loaded
    // or flushed. Deliver that selection here, exactly once, without delaying
    // the link. Attribute it to the gallery rather than the destination page.
    if (source === 'Gallery') {
      gtag('event', 'experiment_select', {
        experiment_slug: slug, page_location: origin + '/', page_title: 'Experiments',
      });
    }
    const tag = document.createElement('script');
    tag.async = true;
    tag.referrerPolicy = 'no-referrer';
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(tag);
  }

  function disable() {
    enabled = false;
    window['ga-disable-' + id] = true;
    try { sessionStorage.removeItem(key + '.next'); } catch {}
    for (const name of ['_ga', '_ga_' + id.slice(2)]) {
      document.cookie = name + '=; Max-Age=0; Path=/; Domain=' + location.hostname;
    }
  }

  if (gallery) {
    const select = e => {
      if (!enabled || !navigator.onLine || !e.isTrusted || e.defaultPrevented ||
          (e.type === 'auxclick' && e.button !== 1)) return;
      const card = e.target.closest?.('a[data-project]');
      const project = card?.dataset.project;
      if (!project) return;
      if (!card.target && e.type === 'click' && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
        try {
          sessionStorage.setItem(key + '.next', JSON.stringify([project, Date.now()]));
          return;
        } catch { /* If storage is blocked, send while the gallery is open. */ }
      }
      gtag('event', 'experiment_select', { experiment_slug: project });
    };
    document.addEventListener('click', select);
    document.addEventListener('auxclick', select);
  } else {
    window.experimentAction = action => {
      if (!enabled || !navigator.onLine) return;
      if (action === 'start' && !started) {
        started = true;
        gtag('event', 'experiment_start', { experiment_starts: 1 });
      } else if (action === 'complete' && started && !completed) {
        completed = true;
        gtag('event', 'experiment_complete');
      } else if (action === 'share' || action === 'download') {
        gtag('event', 'experiment_' + action);
      }
    };
  }

  function preference() {
    try { return localStorage.getItem(key); } catch { return null; }
  }

  // Keep the choice out of game controls, keyboard shortcuts and global styles.
  function prompt() {
    if (document.getElementById('analytics-choice')) return;
    const host = document.createElement('aside');
    host.id = 'analytics-choice';
    host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;right:12px;bottom:max(12px,env(safe-area-inset-bottom));width:min(340px,calc(100vw - 24px))';
    const box = host.attachShadow({ mode: 'open' });
    box.innerHTML = `<style>
      section{font:14px/1.4 system-ui,sans-serif;color:#faf9f6;background:#212129;padding:14px 16px;border:1px solid #ffffff45;border-radius:14px;box-shadow:0 4px 22px #0003}
      p{margin:0 0 10px}button{color:inherit;font:600 14px system-ui,sans-serif;background:none;cursor:pointer;border:1px solid #aaa8b4;border-radius:8px;padding:8px 15px;margin-right:8px}
      button:hover,button:focus-visible{background:#faf9f6;color:#212129}a{color:inherit}
    </style><section aria-label="Optional analytics"><p>Allow Google Analytics cookies to measure visits and actions across these experiments? Change this in the <a href="/">gallery</a> anytime.</p><button type="button">Allow</button><button type="button">No thanks</button></section>`;
    for (const event of ['keydown', 'keyup', 'click', 'pointerdown', 'pointerup']) {
      host.addEventListener(event, e => e.stopPropagation());
    }
    function choose(value) {
      try { localStorage.setItem(key, value); } catch { /* This page only. */ }
      host.remove();
      if (value === 'yes') enable();
      else disable();
    }
    const [yes, no] = box.querySelectorAll('button');
    yes.onclick = () => choose('yes');
    no.onclick = () => choose('no');
    document.body.append(host);
  }

  if (preference() === 'yes') enable();
  document.addEventListener('DOMContentLoaded', () => {
    const settings = document.getElementById('analytics-settings');
    if (gallery && settings) {
      settings.hidden = false;
      settings.onclick = prompt;
    }
    if (!preference()) prompt();
  });
  window.addEventListener('storage', e => {
    if (e.key !== key && e.key !== null) return;
    document.getElementById('analytics-choice')?.remove();
    if (preference() === 'yes') enable();
    else disable();
  });
})();
