// A village's long history belongs to this browser. The compact simulation
// and its share links still work independently, including on an offline visit.
class Chronicle {
  static decade(tick) { return Math.floor(tick / 600) * 10 + 1; }

  constructor(v, saved = []) {
    this.village = [v.map.seed, v.map.kind, v.map.revision].join('/');
    this.chapters = new Map();
    this.residents = new Map();
    this.family = new Map();
    this.dirty = new Set();
    let through = -1;
    for (const page of saved) {
      if (page.village !== this.village || !Number.isInteger(page.year) || page.year > Chronicle.decade(v.tick)) continue;
      // The snapshot is authoritative if the tab closed between writes.
      const rows = page.rows.filter(e => e[0] <= v.tick);
      const people = page.people.filter(p => (p.died ?? p.left) <= v.tick);
      if (rows.length) through = Math.max(through, rows.at(-1)[0]);
      this.chapters.set(page.year, { ...page, rows, people });
      for (const p of people) this.index(p);
    }
    this.replace = through < 0;
    const oldest = v.news.at(-1)?.[0] ?? v.tick;
    if (this.replace && oldest > 0) {
      // Old snapshots lost the prose, but some dates are still on the deeds
      // and in the parish roll. Never infer a biography from the seed.
      const sim = typeof module === 'undefined' ? Village : require('./village');
      const earlier = [];
      for (const [id, house] of Object.entries(v.houses)) {
        if (house.built > 0 && house.built < oldest)
          earlier.push([house.built, v.map.sites[id].label + ' was built.', 0, Number(id), 0, 'deed']);
      }
      for (const g of [...v.graves, ...v.register]) {
        if (g.died > 0 && g.died < oldest)
          earlier.push([g.died, sim.name(g) + ' died aged ' + g.age + '.', g.id, null, 0, 'register']);
      }
      for (const entry of earlier.sort((a,b) => a[0] - b[0])) this.record(entry);
    }
    // Every tick is committed as a unit. Replay the recent tail if an
    // asynchronous write was still outstanding at the last page hide.
    for (const e of v.news.slice().reverse()) if (e[0] > through) this.record(e);
    for (const g of [...v.graves, ...v.register]) this.remember(g);
  }

  chapter(tick) {
    const year = Chronicle.decade(tick);
    if (!this.chapters.has(year))
      this.chapters.set(year, { village: this.village, year, rows: [], people: [] });
    this.dirty.add(year);
    return this.chapters.get(year);
  }
  record(entry) {
    this.chapter(entry[0]).rows.push(entry);
  }
  remember(p) {
    if (this.residents.has(p.id)) return;
    this.chapter(p.died ?? p.left).people.push(p);
    this.index(p);
  }
  index(p) {
    this.residents.set(p.id, p);
    for (const id of [...p.parents, p.partner]) if (id) {
      if (!this.family.has(id)) this.family.set(id, []);
      this.family.get(id).push(p);
    }
  }
  // Look up parents, partners, children and siblings without scanning
  // centuries of unrelated households every time the selection changes.
  relatives(p) {
    const result = new Set();
    for (const id of [p.id, ...p.parents, p.partner]) {
      if (!id) continue;
      if (this.residents.has(id)) result.add(this.residents.get(id));
      for (const q of this.family.get(id) || []) result.add(q);
    }
    return result;
  }
  years() {
    return [...this.chapters].filter(([,p]) => p.rows.length).map(([year]) => year).sort((a,b) => a-b);
  }
  static open() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('hearthvale-chronicle', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('chapters', { keyPath: 'year' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = request.onblocked = reject;
    });
  }
  static read(db) {
    return new Promise((resolve, reject) => {
      const request = db.transaction('chapters').objectStore('chapters').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = reject;
    });
  }
  // Rewrite only changed decades. The regular village autosave is small
  // and remains usable even when the browser refuses archive storage.
  async save(db) {
    if (!this.dirty.size) return;
    const pending = [...this.dirty];
    const tx = db.transaction('chapters', 'readwrite');
    const store = tx.objectStore('chapters');
    if (this.replace) store.clear();
    for (const year of pending) store.put(this.chapters.get(year));
    this.dirty.clear();
    this.replace = false;
    return new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = reject;
    });
  }
}
if (typeof module !== 'undefined') module.exports = Chronicle;
