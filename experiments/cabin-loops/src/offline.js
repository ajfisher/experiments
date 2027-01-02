// The portable edition contains everything except this registration script.
async function prepare() {
  const badge = $('offline');
  const note = $('offline-info');
  $('portable').hidden = false;
  $('portable').onclick = () => globalThis.experimentAction?.('download');
  badge.classList.add('pending');
  badge.textContent = $('offline-title').textContent = 'Go offline';
  note.textContent =
    'Download the HTML for a laptop browser. Save your project separately to take your edits with you.';
  if (!('serviceWorker' in navigator)) return;
  // A worker scoped to /cabin-loops/ cannot control the slashless address.
  if (location.pathname === '/cabin-loops') {
    location.replace('/cabin-loops/' + location.search + location.hash);
    return;
  }
  try {
    await navigator.serviceWorker.register('/cabin-loops/sw.js');
    await navigator.serviceWorker.ready;
    const cache = await caches.match('/cabin-loops/');
    if (!cache) return;
    badge.classList.remove('pending');
    badge.textContent = $('offline-title').textContent = 'Offline ready';
    note.textContent =
      'Bookmark this page. Open the bookmark in this browser and test it in airplane mode before flying. ' +
      note.textContent;
  } catch {
    /* Private browsing can restrict persistent caches. */
  }
}
prepare();
