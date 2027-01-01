// Version 1 stores only mutable state. Land, geometry and paths are regenerated.
// The same compact rows back local autosaves and compressed, serverless links.
const Share = ((land, sim) => {
  const keys =
    'id first last age span home job trait wish from to depart arrive until links withId meeting parents partner trade'.split(
      ' ',
    );
  const memorialKeys = 'id first last home age trade trait partner parents died'.split(' ');
  function pack(v) {
    return JSON.stringify([
      v.map.seed,
      v.map.kind,
      v.tick,
      v.rng,
      v.next,
      v.food,
      v.built,
      v.project ? [v.project.id, v.project.work, ...(v.project.foundation?[v.project.foundation]:[])] : null,
      v.news,
      v.people.map(p => keys.map(k => p[k]).concat(p.stool!=null ? [p.exit??null,p.stool] : p.exit==null ? [] : [p.exit])),
      v.graves.map((p) => memorialKeys.map((k) => p[k])),
      v.gathering,
      v.map.revision,
      sim.homes(v).map(({ id }) => {
        const h = v.houses[id];
        return [h.built, h.keeper, h.improved, h.changed,
          ...(h.deeds ? [h.vacant??null,h.deeds] : h.vacant==null ? [] : [h.vacant])];
      }),
      [v.stock, v.baskets, v.ride],
      [
        v.mayor||0, v.electionDue?1:0, v.foundingDue?1:0, v.poll ? [v.poll.candidates,v.poll.papers] : null,
        ...(v.map.square ? [v.map.square] : []),
      ],
      (v.register || []).map(p=>memorialKeys.map(k=>p[k])),
      [sim.yearLength, v.gathering ? v.occasionStart ?? v.tick : null,
        v.tradition ?? null, v.revival ?? false,
        v.people.filter(p=>p.intent).map(p=>[p.id,p.intent])],
      [v.repairs||[], v.expecting||[],
        [...v.people,...v.graves,...(v.register||[])].filter(p=>p.adopted).map(p=>p.id),v.apprentices||[],
        sim.activities.pack(v)],
    ]);
  }
  function check(ok) {
    if (!ok) throw Error('Invalid village');
  }
  function unpack(data) {
    check(typeof data === 'string' && data.length <= 32000);
    const state = JSON.parse(data),
      legacy = state.length === 10, oldClock = state.length < 18;
    check(Array.isArray(state) && (legacy || [12, 13, 14, 15, 16, 17, 18, 19].includes(state.length)));
    const [
      seed,
      kind,
      tick,
      rng,
      next,
      food,
      built,
      site,
      news,
      rows,
      graves = [],
      gathering = null,
    ] = state;
    const int = (n, max = 4294967295, min = 0) => Number.isInteger(n) && n >= min && n <= max;
    check(
      int(seed) &&
        int(kind, 2) &&
        int(tick) &&
        int(rng) &&
        int(next) &&
        Number.isFinite(food) &&
        food >= 0 &&
        food <= 150,
    );
    const revision = state.length >= 13 ? state[12] : 0;
    check(int(revision, 5));
    const map = land.make(seed, kind, revision);
    const plot = (n) => int(n, map.sites.length - 1);
    check(
      Array.isArray(built) &&
        built.length <= map.sites.length &&
        built.every(plot) &&
        new Set(built).size === built.length,
    );
    if (legacy) built.push(...map.sites.slice(map.yard).filter(s => !s.required).map((s) => s.id));
    if (!built.includes(map.fishing) && map.fishing !== map.wild) built.push(map.fishing);
    // Natural places also exist in older villages. Append, never renumber.
    for (const id of [...map.walks, map.church,...map.rests]) if (!built.includes(id)) built.push(id);
    check(map.sites.every((s) => s.required || built.includes(s.id)));
    check(
      site === null ||
        (Array.isArray(site) && plot(site[0]) && !built.includes(site[0]) && int(site[1], oldClock ? 26 : sim.buildWork-1)),
    );
    const project = site && { id: site[0], work: site[1] };
    if (site?.length>2) {
      check(site.length===3 && map.sites[site[0]].type==='Cottage' && int(site[2],next-1,1));
      project.foundation=site[2];
    }
    check(
      Array.isArray(news) &&
        news.length <= 24 &&
        news.every(
          (e) =>
            Array.isArray(e) &&
            int(e[0], tick) &&
            typeof e[1] === 'string' &&
            e[1].length < 180 &&
            int(e[2], next - 1) &&
            (e.length === 3 || (e.length === 5 && (e[3] === null || plot(e[3])) && int(e[4], next - 1))),
        ),
    );
    check(Array.isArray(rows) && int(rows.length, 100, 1));
    const v = { map, tick, rng, next, food, built, project, news, people: [], graves: [], register: [], gathering };
    const validFamily = (p) =>
      int(p.partner, next - 1) &&
      p.partner !== p.id &&
      Array.isArray(p.parents) &&
      p.parents.length <= 2 &&
      p.parents.every((n) => int(n, next - 1, 1) && n !== p.id) &&
      built.includes(p.trade);
    check(Array.isArray(graves) && graves.length <= map.gravePlots.length);
    check([map.annex,...map.gravePlots.slice(12)].every(id=>built.includes(id)===(graves.length>12)));
    const register=state.length>=17 ? state[16] : [];
    check(Array.isArray(register) && register.length<=sim.registerLimit);
    for (const row of [...graves,...register]) {
      check(Array.isArray(row) && row.length === memorialKeys.length);
      const g = Object.fromEntries(memorialKeys.map((k, i) => [k, row[i]]));
      check(
        int(g.id, next - 1, 1) &&
          !sim.relative(v, g.id) &&
          int(g.first, sim.first.length - 1) &&
          int(g.last, sim.last.length - 1) &&
          int(g.age, 91) &&
          int(g.died, tick) &&
          int(g.trait, 2) &&
          built.includes(g.home) &&
          map.sites[g.home].type === 'Cottage' &&
          validFamily(g),
      );
      (v.graves.length<graves.length ? v.graves : v.register).push(g);
    }
    const visible = (i) => built.includes(i) || i === project?.id;
    for (const row of rows) {
      check(Array.isArray(row) && (legacy ? row.length===keys.length-3 : [keys.length,keys.length+1,keys.length+2].includes(row.length)));
      const p = Object.fromEntries(keys.map((k, i) => [k, row[i]]));
      if (row.length===keys.length+2) {
        p.stool=row[keys.length+1];
        check(int(p.stool,2) && map.sites[p.to]?.type==='The Stag Inn' && p.arrive<=tick &&
          !v.people.some(q=>q.to===p.to && q.stool===p.stool));
      }
      if (row.length>keys.length && row[keys.length]!=null) {
        check(int(row[keys.length],47) && (p.from===0 || p.to===0));
        p.exit=row[keys.length];
      }
      if (legacy) Object.assign(p, { parents: [], partner: 0, trade: p.job });
      check(validFamily(p));
      check(
        int(p.id, next - 1, 1) &&
          !sim.relative(v, p.id) &&
          int(p.first, sim.first.length - 1) &&
          int(p.last, sim.last.length - 1),
      );
      check(
        int(p.age, 90) && int(p.span, 91, p.age + 1) &&
        int(p.trait, 2) && int(p.wish, sim.wishes.length - 1),
      );
      check(
        built.includes(p.home) &&
          map.sites[p.home].type === 'Cottage' &&
          built.includes(p.job) &&
          visible(p.from) &&
          visible(p.to),
      );
      check(
        // Back-to-back celebrations can keep somebody on the green for
        // several years. Bound the journey itself, not the length of the stay.
        int(p.depart,tick,Math.min(0,tick-160)) &&
          int(p.arrive, p.depart + 128, p.depart) &&
          int(p.until, tick + 160, Math.max(tick + 1, p.arrive)),
      );
      check(
        int(p.withId, next - 1) && int(p.meeting, 2) && Array.isArray(p.links) && p.links.length <= 5,
      );
      check(p.links.every((l) => Array.isArray(l) && int(l[0], next - 1, 1) && int(l[1], 6, -6) &&
        (l.length===2 || (l.length===3 && [-1,1].includes(l[2])))));
      v.people.push(p);
    }
    if (legacy) {
      sim.founders(v);
      for (const p of v.people.filter((p) => p.age < 3)) {
        for (const q of v.people) if (q.withId === p.id) q.withId = 0;
        Object.assign(p, {
          from: p.home,
          to: p.home,
          arrive: tick,
          depart: tick,
          until: tick + 1,
          withId: 0,
          job: 0,
        });
      }
    }
    for (const p of v.people) {
      check(!p.partner || sim.person(v, p.partner)?.partner === p.id);
      check(p.age >= 3 || (p.from === p.home && p.to === p.home && !p.job && !p.withId));
    }
    if (state.length>=16) {
      const civic=state[15];
      check(Array.isArray(civic) && (civic.length===4 || civic.length===5));
      if (civic.length===5) {
        check(int(civic[4],tick,1));
        sim.openSquare(v,civic[4]);
      }
      const [mayor,due,founding,poll]=civic;
      check(int(mayor,next-1) && (!mayor || sim.person(v,mayor)?.age>=18) && int(due,1) && int(founding,1));
      if (mayor) v.mayor=mayor;
      if (due) v.electionDue=true;
      if (founding) {
        check(sim.yearAt(oldClock ? tick*5 : tick)%50===0 && !sim.founding(v));
        v.foundingDue=true;
      }
      if (poll!==null) {
        check(gathering?.[0]==='Mayoral election' && Array.isArray(poll) && poll.length===2);
        const [candidates,papers]=poll;
        check(Array.isArray(candidates) && int(candidates.length,3,1) &&
          candidates.every(id=>int(id,next-1,1)) && new Set(candidates).size===candidates.length);
        check(Array.isArray(papers) && papers.length<=100 && Array.isArray(gathering[4]) &&
          papers.every(row=>Array.isArray(row) && row.length===4 && gathering[4].includes(row[0]) &&
            int(row[1],tick+3,tick-sim.pollLength) && int(row[2],5) &&
            (row[3]===0 || (row[1]<=tick && candidates.includes(row[3])))) &&
          new Set(papers.map(row=>row[0])).size===papers.length);
        v.poll={candidates,papers};
      }
    }
    if (gathering !== null) {
      check(Array.isArray(gathering) && gathering.length === 5);
      const [occasion, id, where, end, guests] = gathering;
      const festival=sim.founding(v) || sim.reception(v) || !!v.poll;
      check(
        (festival ? id===0 && where===0 :
          ['Celebrating the wedding of', 'Welcoming', 'Remembering', 'Dancing with', 'Feasting with'].includes(occasion) &&
          sim.relative(v, id)) &&
          built.includes(where) &&
          int(end, tick + (v.poll ? sim.pollLength : festival ? sim.festivalLength : occasion === 'Celebrating the wedding of' ? 50 : occasion === 'Feasting with' ? 34 : 23), tick + 1) &&
          Array.isArray(guests) &&
          guests.length <= (festival ? 100 : occasion === 'Celebrating the wedding of' ? 48 : occasion === 'Feasting with' ? 48 : 6) &&
          new Set(guests).size === guests.length &&
          guests.every((n) => int(n, next - 1, 1)),
      );
    }
    const homes = sim.homes(v);
    check(homes.every((h) => v.people.filter((p) => p.home === h.id).length <= 4));
    v.houses = {};
    if (state.length < 14) sim.tendHouses(v, true);
    else {
      const history = state[13];
      check(Array.isArray(history) && history.length === homes.length);
      homes.forEach(({ id }, i) => {
        check(Array.isArray(history[i]) && [4,5,6].includes(history[i].length));
        const [built, keeper, improved, changed] = history[i];
        check(
          (built === null || int(built, tick)) &&
            int(keeper, next - 1) &&
            int(improved, (1<<sim.additions.length)-1) &&
            (changed === 0 || int(changed, tick, built ?? 0)),
        );
        v.houses[id] = { built, keeper, improved, changed };
        if (history[i].length===6) {
          const deeds=history[i][5];
          check(Array.isArray(deeds) && deeds.length<=sim.additions.length && deeds.every(row=>Array.isArray(row) &&
            row.length===5 && int(row[0],sim.additions.length-1) && (improved & (1<<row[0])) &&
            int(row[1],tick,built??0) && int(row[2],next-1,1) &&
            int(row[3],sim.first.length-1) && int(row[4],sim.last.length-1)) &&
            new Set(deeds.map(row=>row[0])).size===deeds.length);
          v.houses[id].deeds=deeds;
        }
        if (history[i].length===5 || history[i][4]!=null) {
          check(int(history[i][4],tick,built??0) && !v.people.some(p=>p.home===id));
          v.houses[id].vacant=history[i][4];
        }
      });
    }
    const commerce = state.length >= 15 ? state[14] : [[3, 3], []];
    check(Array.isArray(commerce) && [2,3,4].includes(commerce.length));
    // Early Founding Day snapshots used a flag after the horse record.
    if (commerce.length===4) {
      check(commerce[3]===1 && sim.yearAt(oldClock ? tick*5 : tick)%50===0 && !sim.founding(v));
      v.foundingDue=true;
    }
    [v.stock, v.baskets, v.ride = null] = commerce;
    if (v.ride !== null) {
      check(Array.isArray(v.ride) && v.ride.length === 2 && built.includes(map.stables));
      const [id, destination] = v.ride, rider = sim.person(v,id);
      check(rider && rider.age >= 16 && built.includes(destination) &&
        ['Field','Pasture','Brewhouse','Landmark'].includes(map.sites[destination].type) &&
        ((rider.from === map.stables && rider.to === destination) ||
         (rider.from === destination && rider.to === map.stables)));
    }
    check(Array.isArray(v.stock) && v.stock.length === 2 && v.stock.every(n => int(n, 12)));
    check(Array.isArray(v.baskets) && v.baskets.length <= v.people.length &&
      v.baskets.every(row => Array.isArray(row) && row.length === 2 &&
        sim.person(v, row[0]) && int(row[1], 1)) &&
      new Set(v.baskets.map(([id]) => id)).size === v.baskets.length);
    if (oldClock) {
      // Dates belong to the calendar. Live journeys, paper drops and
      // processions keep their remaining seconds, including partial trips.
      const ratio=sim.yearLength/60, offset=tick*(ratio-1);
      v.tick+=offset;
      for (const p of v.people) {
        p.depart+=offset;
        p.arrive+=offset;
        p.until+=offset;
      }
      for (const e of news) e[0]*=ratio;
      for (const p of [...v.graves,...v.register]) p.died*=ratio;
      for (const h of Object.values(v.houses)) {
        for (const key of ['built','changed','vacant']) if (h[key]!=null) h[key]*=ratio;
        for (const deed of h.deeds||[]) deed[1]*=ratio;
      }
      if (project) project.work*=ratio;
      if (map.square) map.square*=ratio;
      if (gathering) {
        gathering[3]+=offset;
        v.occasionStart=v.tick;
      }
      for (const paper of v.poll?.papers || []) paper[1]+=offset;
    } else {
      const meta=state[17];
      check(Array.isArray(meta) && meta.length===5 && meta[0]===sim.yearLength);
      const [,start,dance,revival,intents]=meta;
      check(gathering ? int(start,tick) : start===null);
      if (gathering) v.occasionStart=start;
      if (dance!==null) {
        check(Array.isArray(dance) && dance.length===5 && int(dance[0],3) &&
          int(dance[1],sim.yearAt(tick)+5,1) && int(dance[2],next-1,1) &&
          int(dance[3],next-1,1) && int(dance[4],sim.yearAt(tick),1));
        v.tradition=dance;
      }
      check(typeof revival==='boolean' && (!revival || (dance && gathering?.[0]==='Dancing with')));
      if (revival) v.revival=true;
      check(Array.isArray(intents) && intents.length<=rows.length);
      for (const entry of intents) {
        check(Array.isArray(entry) && entry.length===2 && int(entry[1],sim.workWish,-6) && entry[1]!==0);
        const p=sim.person(v,entry[0]);
        check(p && !p.intent);
        p.intent=entry[1];
      }
    }
    if (state.length>18) {
      const extra=state[18];
      check(Array.isArray(extra) && [1,3,4,5].includes(extra.length));
      const [repairs]=extra;
      check(Array.isArray(repairs) && repairs.length<=map.sites.length &&
        repairs.every(r=>Array.isArray(r) && r.length===2 && built.includes(r[0]) &&
          ['Field','Cottage'].includes(map.sites[r[0]].type) && int(r[1],13)) &&
        new Set(repairs.map(r=>r[0])).size===repairs.length);
      v.repairs=repairs;
      const [,expecting=[],adopted=[],apprentices=[]]=extra;
      check(Array.isArray(apprentices) && apprentices.length<=rows.length/2);
      const assigned=new Set();
      for (const pair of apprentices) {
        check(Array.isArray(pair) && pair.length===4);
        const [teacher,pupil,job,since]=pair;
        const a=sim.person(v,teacher), b=sim.person(v,pupil);
        check(a && b && !assigned.has(teacher) && !assigned.has(pupil) &&
          a.job===job && a.age>=57 && a.age<65 && sim.role(v,a)!=='Farmer' &&
          sim.role(v,b)==='Farmer' && b.age<45 && int(since,tick));
        assigned.add(teacher); assigned.add(pupil);
      }
      v.apprentices=apprentices;
      const parents=new Set();
      check(Array.isArray(expecting) && expecting.length<=3);
      for (const row of expecting) {
        check(Array.isArray(row) && row.length===3);
        const [a,b,due]=row;
        const p=sim.person(v,a), q=sim.person(v,b);
        check(a!==b && p && q && p.partner===b && q.partner===a && !parents.has(a) && !parents.has(b) &&
          p.age>=20 && q.age>=20 && p.age<=43 && q.age<=43 && due%sim.quarter===0 &&
          int(due,tick+3*sim.quarter,tick+1));
        parents.add(a); parents.add(b);
      }
      v.expecting=expecting;
      check(Array.isArray(adopted) && adopted.length<=rows.length+graves.length+register.length);
      for (const id of adopted) {
        const child=sim.relative(v,id);
        check(child && child.parents.length===2);
        child.adopted=true;
      }
    }
    sim.restoreMill(v);
    sim.activities.restore(v,state[18]?.[4],check,int);
    return v;
  }
  async function encode(v) {
    const input = new Blob([pack(v)]).stream().pipeThrough(new CompressionStream('deflate'));
    const bytes = new Uint8Array(await new Response(input).arrayBuffer());
    return (
      '#v1.' +
      btoa(String.fromCharCode(...bytes))
        .replaceAll('+', '-')
        .replaceAll('/', '_')
        .replaceAll('=', '')
    );
  }
  async function decode(hash) {
    check(hash.length < 16000 && /^#v1\.[\w-]+$/.test(hash));
    const raw = atob(hash.slice(4).replaceAll('-', '+').replaceAll('_', '/'));
    const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
    const decoder = new TextDecoder();
    let data = '';
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        data += decoder.decode(value, { stream: true });
        check(data.length <= 32000);
      }
    } finally {
      await reader.cancel();
    }
    return unpack(data + decoder.decode());
  }
  return { pack, unpack, encode, decode };
})(
  typeof module === 'undefined' ? Land : require('./land'),
  typeof module === 'undefined' ? Village : require('./village'),
);
if (typeof module !== 'undefined') module.exports = Share;
