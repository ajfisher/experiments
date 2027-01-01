// A village's long history belongs to this browser. The compact simulation
// and its share links still work independently, including on an offline visit.
class Chronicle {
  static yearLength=(typeof module==='undefined' ? Village : require('./village')).yearLength;
  static decade(tick) { return Math.floor(tick / (10*Chronicle.yearLength)) * 10 + 1; }

  constructor(v, saved = []) {
    this.village = [v.map.seed, v.map.kind, v.map.revision].join('/');
    this.chapters = new Map();
    this.residents = new Map();
    this.family = new Map();
    this.dirty = new Set();
    let through = -1;
    this.firstEntry = v.news.at(-1)?.[0] ?? v.tick;
    for (const page of saved) {
      if (page.village !== this.village || !Number.isInteger(page.year) || page.year > Chronicle.decade(v.tick)) continue;
      // Old pages are upgraded independently. Unchanged decades may
      // still be on the former clock after a more recent one is saved.
      const ratio=Chronicle.yearLength/(page.yearLength || 60);
      // The snapshot is authoritative if the tab closed between writes.
      const rows = page.rows.map(([t,...entry])=>[t*ratio,...entry]).filter(e => e[0] <= v.tick);
      const people = page.people.map(p=>p.left!=null ?
        {...p,left:p.left*ratio} : {...p,died:p.died*ratio}).filter(p => (p.died ?? p.left) <= v.tick);
      if (rows.length) through = Math.max(through, rows.at(-1)[0]);
      const original = rows.find(e => !e[5]);
      if (original) this.firstEntry = Math.min(this.firstEntry, original[0]);
      this.chapters.set(page.year, { ...page, yearLength:Chronicle.yearLength, rows, people });
      for (const p of people) this.index(p);
    }
    this.replace = through < 0;
    if (this.firstEntry > 0) this.recover(v);
    // Every tick is committed as a unit. Replay the recent tail if an
    // asynchronous write was still outstanding at the last page hide.
    for (const e of v.news.slice().reverse()) if (e[0] > through) this.record(e);
    for (const g of [...v.graves, ...v.register]) this.remember(g);
  }

  recover(v) {
    // Only the year of a birth is known. Age advances in spring, and
    // newcomers from outside the village do not have local parent links.
    const sim = typeof module === 'undefined' ? Village : require('./village');
    const add = (tick, text, id, site, source) => {
      if (tick == null || tick < 0 || tick >= this.firstEntry) return;
      const rows = this.chapters.get(Chronicle.decade(tick))?.rows || [];
      if (rows.some(e => e[0]===tick && e[2]===id && e[3]===site && e[5]===source)) return;
      this.record([tick, text, id, site, 0, source]);
    };
    for (const [id, house] of Object.entries(v.houses)) {
      const label = v.map.sites[id].label;
      if (house.built) add(house.built, label + ' was built.', 0, Number(id), 'deed');
      if (house.changed) add(house.changed, label + ' changed hands.', 0, Number(id), 'keeper');
      if (house.vacant) add(house.vacant, label + ' stood empty.', 0, Number(id), 'vacant');
    }
    for (const p of [...v.people, ...v.graves, ...v.register]) {
      if (p.died) add(p.died, sim.name(p) + ' died aged ' + p.age + '.', p.id, null, 'register');
      const year = sim.yearAt(p.died ?? v.tick) - p.age;
      if (p.parents.length && year > 0 && year < sim.yearAt(this.firstEntry))
        add((year-1)*Chronicle.yearLength, sim.name(p) + (p.adopted?' joined the family by adoption in Year ':' was born in Year ') + year + '.', p.id, null, 'birth');
    }
    for (const year of this.dirty) this.chapters.get(year).rows.sort((a,b) => a[0] - b[0]);
  }

  chapter(tick) {
    const year = Chronicle.decade(tick);
    if (!this.chapters.has(year))
      this.chapters.set(year, { village: this.village, yearLength:Chronicle.yearLength, year, rows: [], people: [] });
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
  static result(e) {
    return e[3]===0 && / (received \d+ votes? in the election|was elected mayor with \d+ votes?) /.test(e[1]);
  }
  entriesFor({life,cottage,count},v) {
    if (count!=null) return (this.chapters.get(Chronicle.decade(count))?.rows||[])
      .filter(e=>e[0]===count && Chronicle.result(e));
    // Connect only the arrival of a child to the parents' stories, rather
    // than copying every event from a child's life into both timelines.
    const sim=typeof module==='undefined'?Village:require('./village');
    return this.years().flatMap(year=>this.chapters.get(year).rows.filter(e=>{
      if (life==null) return e[3]===cottage;
      if (e[2]===life || e[4]===life) return true;
      if (e[5]!=='birth' && !/ (was born|joined the family by adoption) at /.test(e[1])) return false;
      const child=v?sim.recorded(v,e[2]):this.residents.get(e[2]);
      return child?.parents.includes(life);
    }));
  }
  // A burial is filed at the churchyard, but the parish also recorded
  // the last address. Join these sources when reading the house without
  // writing duplicate deaths or deeds into the village chronicle.
  houseHistory(v,id) {
    const sim=typeof module==='undefined'?Village:require('./village');
    const rows=this.entriesFor({cottage:id}), house=v.houses[id], label=v.map.sites[id].label;
    const extra=(t,text,person=0,source='deed')=>rows.push([t,text,person,id,0,source]);
    if (house.built!=null && !rows.some(e=>e[0]===house.built && (e[5]==='deed' || e[1].includes(' finished '))))
      extra(house.built,house.built===0 ? label+' was one of the founding cottages.' : label+' was built.');
    if (house.changed && !rows.some(e=>e[0]===house.changed &&
        (e[5]==='keeper' || / added a | took over the care /.test(e[1])))) {
      const keeper=sim.recorded(v,house.keeper);
      extra(house.changed,keeper ? sim.name(keeper)+' took over the care of '+label+'.' :
        label+' changed hands.',house.keeper,'keeper');
    }
    const features=[];
    for (const [i,feature] of sim.additions.entries()) {
      if (!(house.improved & (1<<i))) continue;
      const wording=' added a '+feature.toLowerCase()+' to ';
      const line=rows.find(e=>e[1].includes(wording));
      const deed=house.deeds?.find(d=>d[0]===i);
      const maker=line?.[2] ?? deed?.[2], tick=line?.[0] ?? deed?.[1];
      const p=maker && sim.recorded(v,maker);
      const name=p ? sim.name(p) : deed ? sim.name({first:deed[3],last:deed[4]}) : null;
      if (!line && deed) extra(tick,name+wording+label+'.',maker);
      if (!line && !deed) extra(null,label+' gained a '+feature.toLowerCase()+
        '. Neither the date nor the maker is recorded.',0,'undated');
      features.push({feature,tick,name,id:p?.id});
    }
    for(const p of this.residents.values()) {
      if(p.home!==id || !p.died) continue;
      extra(p.died,sim.name(p)+' died aged '+p.age+' while living at '+label+'.',p.id,'register');
    }
    return {features,rows:rows.sort((a,b)=>(a[0]??-1)-(b[0]??-1))};
  }
  years() {
    return [...this.chapters].filter(([,p]) => p.rows.length).map(([year]) => year).sort((a,b) => a-b);
  }
  // One stop for each continuous gap, even on a very old shared visit.
  ranges() {
    const result = [];
    let start = 1;
    for (const year of this.years()) {
      if (start < year) result.push({start, end: year-1, gap: true});
      result.push({start: year, end: year+9});
      start = year+10;
    }
    return result;
  }
  // A file carries the journal the player actually has, including the
  // provenance of reconstructed years on older saves and shared visits.
  static fileLimit=32*1024*1024;
  file(v,favourites) {
    const codec=typeof module==='undefined'?Share:require('./share');
    return JSON.stringify({format:'Hearthvale',version:1,snapshot:codec.pack(v),
      chapters:[...this.chapters.values()],favourites:[...favourites]});
  }
  static restore(text) {
    const codec=typeof module==='undefined'?Share:require('./share');
    const sim=typeof module==='undefined'?Village:require('./village');
    const check=ok=>{if (!ok) throw Error('Invalid Hearthvale file');};
    check(typeof text==='string' && text.length<=Chronicle.fileLimit);
    const {format,version,snapshot,chapters,favourites}=JSON.parse(text);
    check(format==='Hearthvale' && version===1);
    const v=codec.unpack(snapshot), village=[v.map.seed,v.map.kind,v.map.revision].join('/');
    const ref=id=>Number.isInteger(id) && id>=0 && id<v.next;
    const index=(list,i)=>Number.isInteger(i) && i>=0 && i<list.length;
    check(Array.isArray(favourites) && favourites.every(id=>Number.isInteger(id) && id && ref(Math.abs(id))));
    check(Array.isArray(chapters) && chapters.length>0);
    const years=new Set(), ids=new Set(v.people.map(p=>p.id));
    const saved=chapters.map(page=>{
      const {year,yearLength,rows,people}=page;
      check(page.village===village && yearLength===Chronicle.yearLength &&
        Number.isInteger(year) && year>=1 && year<=Chronicle.decade(v.tick) && !years.has(year));
      years.add(year);
      const date=t=>Number.isInteger(t) && t>=0 && t<=v.tick && Chronicle.decade(t)===year;
      check(Array.isArray(rows) && rows.every((e,i)=>Array.isArray(e) && [3,5,6].includes(e.length) &&
        date(e[0]) && (!i || rows[i-1][0]<=e[0]) && typeof e[1]==='string' && e[1].length<180 &&
        ref(e[2]) && (e.length===3 || ((e[3]===null || index(v.map.sites,e[3])) && ref(e[4]))) &&
        (e.length<6 || ['deed','keeper','vacant','register','birth'].includes(e[5]))));
      check(Array.isArray(people));
      for (const p of people) {
        check(p && Object.keys(p).every(k=>['id','first','last','home','age','trade','trait','partner','parents','died','left','adopted'].includes(k)) &&
          ref(p.id) && p.id && !ids.has(p.id) && index(sim.first,p.first) && index(sim.last,p.last) &&
          Number.isInteger(p.age) && p.age>=0 && p.age<=91 && index(sim.traits,p.trait) &&
          v.built.includes(p.home) && v.map.sites[p.home].type==='Cottage' && v.built.includes(p.trade) &&
          ref(p.partner) && p.partner!==p.id && Array.isArray(p.parents) && p.parents.length<=2 &&
          p.parents.every(n=>ref(n) && n && n!==p.id) && (p.adopted===undefined || p.adopted===true) &&
          ((p.died===undefined && date(p.left)) || (p.left===undefined && date(p.died))));
        ids.add(p.id);
      }
      return {village,yearLength,year,rows,people};
    });
    const archive=new Chronicle(v,saved);
    archive.replace=true;
    archive.dirty=new Set(archive.chapters.keys());
    return {v,archive,favourites};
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
