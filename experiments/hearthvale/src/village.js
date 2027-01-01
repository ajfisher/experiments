const Village = ((land) => {
  const first =
    'Ada Agnes Alice Ansel Alys Auden Basil Bea Bram Brigid Cedric Clara Cora Edric Edwin Elsie Elwin Emmet Ewan Felix Finn Flora Freya Giles Gwen Hal Hazel Hugh Ida Ivo Joan Kit Leo Lila Linna Lotte Maud Merry Mina Nell Ned Oren Oswin Otto Pip Poppy Robin Rosa Rowan Rue Sage Silas Tilda Tom Willa Winn Abigail Aldith Alfred Alwin Ann Anne Arthur Audrey Beata Benedict Ben Bess Blanche Clem Colin Constance Daisy David Edith Edmund Eleanor Eliza Ellen Esther Evelyn Ferne Geoffrey George Gilbert Godric Grace Guy Hilda Henry Isabel Jane Jasper John Julian Lucy Hughie Mabel Margery Martha Matthew Matilda Miles Nicholas Olive Peter Philip Ralph Robert Roger Simon Walter William Winifred'.split(
      ' ',
    );
  const last =
    'Reed Bell Vale Finch Marsh Ash Moss Ward Wood Shaw Lake Ford Hill Clay Hay Fox Brook Dale West Swift'.split(
      ' ',
    );
  const masculineNames=new Set('Ansel Auden Basil Bram Cedric Edric Edwin Elwin Emmet Ewan Felix Finn Giles Hal Hugh Ivo Kit Leo Ned Oren Oswin Otto Pip Robin Rowan Silas Tom Winn Alfred Alwin Arthur Benedict Ben Clem Colin David Edmund George Gilbert Godric Guy Henry Hughie Jasper John Julian Matthew Miles Nicholas Peter Philip Ralph Robert Roger Simon Walter William'.split(' '));
  const masculine=p=>masculineNames.has(first[p.first]);
  const traits = ['Outgoing', 'Diligent', 'Reflective'];
  const wishes = [
    'Their own way', 'Seek company', 'Lend a hand', 'Find quiet',
    'Go fishing', 'Start an impromptu celebration', 'Take a country walk', 'Go to work',
  ];
  // Append new wishes to preserve the numeric values in existing share links.
  const workWish=wishes.indexOf('Go to work');
  const hasRod = (v, p) => p.job === v.map.fishing || p.wish === 4;
  // Personal tastes use their own stream so dressing a resident never
  // advances the village simulation or binds a cut to a given name.
  function wardrobe(p) {
    const draw = land.random(Math.imul(p.id, 2166136261) ^ Math.imul(p.last + 17, 395009));
    const cut = Math.floor(draw() * 6);
    const swatch = Math.floor(draw() * 6) + 6 * p.trait;
    const lining = (swatch + 1 + Math.floor(draw() * 17)) % 18;
    const sleeve = Math.floor(draw() * 3);
    const headwear = Math.floor(draw() * 7);
    const collar = Math.floor(draw() * 4);
    return { cut, swatch, lining, sleeve, headwear, collar: p.age < 18 && collar === 3 ? 0 : collar };
  }
  // Stagger changes so the whole market does not change clothes at once.
  function occasionSeason(v,p) {
    return clothingSeason(p, v.gathering && v.gathering[4].includes(p.id)
      ? v.occasionStart ?? v.tick : v.tick);
  }
  function clothingSeason(p,t) {
    const season=seasonAt(Math.max(0,t-Math.abs(p.id)%5));
    return season===2 ? 0 : season;
  }
  function outfit(p,season) {
    const dress=wardrobe(p);
    const preference=land.random(Math.imul(p.id,837729)+p.last*31);
    const coat=season===3;
    const summer=season===1;
    if (coat) {
      dress.sleeve=0;
      dress.collar=1;
    } else if (summer) {
      // Short sleeves, rolled linen or a sleeveless over-tunic.
      dress.sleeve=2+Math.floor(preference()*3);
      dress.collar=p.age>=18 ? [0,2,3,4,5][Math.floor(preference()*5)] : 0;
    }
    return {...dress,coat,summer};
  }
  const seasons = ['Spring', 'Summer', 'Autumn', 'Winter'];
  const trades = {
    'The Stag Inn': ['Innkeeper', 'Serving supper'],
    Stables: ['Farrier', 'Fitting a horseshoe'],
    Pasture: ['Shepherd', 'Watching the flock'],
    Brewhouse: ['Brewer', 'Stirring the malt'],
    Bakehouse: ['Baker', 'Baking loaves'],
    Windmill: ['Miller', 'Grinding grain'],
    Granary: ['Grain keeper', 'Weighing the grain'],
    Schoolhouse: ['Teacher', 'Preparing lessons'],
    Smithy: ['Smith', 'Mending tools'],
    Weaver: ['Weaver', 'Weaving linen'],
    Field: ['Farmer', 'Tending crops'],
    Woodland: ['Forester', 'Gathering firewood'],
    Quarry: ['Quarry worker', 'Cutting stone'],
    'Fishing pier': ['Fisher', 'Casting a line'],
  };
  // A tick is a second at 1×. Errands and festivals keep their own
  // schedules while seasonal planning uses the longer calendar.
  const yearLength=300, quarter=yearLength/4, buildWork=135;
  const seasonAt = (t) => Math.floor(t / quarter) % 4;
  const yearAt = (t) => 1 + Math.floor(t / yearLength);
  const person = (v, id) => v.people.find((p) => p.id === id);
  const registerLimit=24;
  const relative = (v, id) => person(v, id) || v.graves.find((g) => g.id === id) || v.register?.find(g=>g.id===id);
  // Local records extend the reading views only. Keep eligibility, visits
  // and other simulation choices identical after sharing a village.
  const recorded = (v, id) => relative(v, id) || v.archive?.residents.get(id);
  const graveAt = (v, id) => v.graves[v.map.gravePlots.indexOf(id)];
  const stone = (v, p) => v.map.gravePlots[v.graves.indexOf(p)];
  const trade = (v, p) => trades[v.map.sites[p.trade]?.type]?.[0] || 'Villager';
  const workVerses = {
    Fisher: 'The nets hang dry. The oars lie still.',
    Farmer: 'Another spring will green the furrows.',
    Forester: 'Sleep in the shade of the trees you tended.',
    Baker: 'Before the dawn, the smell of bread.',
    Miller: 'The sails turn on in the evening wind.',
    Smith: 'The anvil rests between the bells.',
    Weaver: 'A thread of gold runs through our days.',
    Shepherd: 'May the flock find its way home.',
    Farrier: 'On every road, the ring of iron.',
    Innkeeper: 'A place is kept beside the fire.',
    Brewer: 'We raise a cup when autumn comes.',
    'Quarry worker': 'This stone was once a hillside.',
  };
  // Compose from the memorial alone. Descendants may move away and
  // neighbouring headstones may change, but the inscription stays put.
  function epitaph(v, g) {
    const home = v.map.sites[g.home].label;
    const verse = workVerses[trade(v,g)];
    const lines = [
      ['First to sing at supper.', 'There was always room for one more.', 'Dear company on the longest road.'],
      ['No task too small, no day too long.', 'Steady hands, a willing heart.', 'At work before the morning bell.'],
      ['A quiet voice we still listen for.', 'Content beneath the evening sky.', 'A good listener, sorely missed.'],
    ][g.trait];
    const memories = [...lines, 'The hearth at ' + home + ' remembers you.',
      'In the lanes of ' + v.map.name + ' your footsteps linger.',
      'Here ends a journey of ' + g.age + ' years.'];
    if (g.partner) memories.push('Beloved of a faithful companion.');
    if (verse) memories.push(verse);
    const slot = v.graves.indexOf(g);
    const signature = (slot+v.map.seed)%v.map.gravePlots.length;
    const garden = ['Primroses','Foxgloves','Bluebells','Roses','Violets','Daisies'];
    if (signature % 4 === 3) return garden[Math.floor(signature/4)] + ' bloom in your memory.';
    if (signature % 4 === 2) return verse || memories[5];
    if (signature % 4 === 1) return memories[3+g.id%(memories.length-3)];
    return lines[(signature/4)%3];
  }
  function kin(v, p) {
    const family = [];
    const archived = v.archive ? [...v.archive.relatives(p)].filter(q => !relative(v, q.id)) : [];
    for (const q of [...v.people, ...v.graves, ...(v.register || []), ...archived]) {
      if (p.id === q.id) continue;
      const tie = p.parents.includes(q.id)
        ? 'Parent'
        : q.parents.includes(p.id)
          ? 'Child'
          : p.partner === q.id || q.partner === p.id
            ? q.died != null
              ? 'Late partner'
              : 'Partner'
            : p.parents.some((id) => q.parents.includes(id))
              ? 'Sibling'
              : '';
      if (tie) family.push([q, tie]);
    }
    return family;
  }
  // Follow the direct line in both directions. Include close branches,
  // without expanding every marriage into another village-sized tree.
  function familyTree(v, root) {
    const known=new Map();
    const add=(p,level,tie)=>{
      if (p && !known.has(p.id)) known.set(p.id,{p,level,tie});
    };
    add(root,0,'Selected');
    for (const {p,level} of known.values()) {
      if (level<=0) for (const id of p.parents) {
        const tie=level===0 ? 'Parent' : level===-1 ? 'Grandparent' :
          level===-2 ? 'Great-grandparent' : 'Ancestor';
        add(recorded(v,id),level-1,tie);
      }
      if (level>=0) for (const [q,tie] of kin(v,p)) if (tie==='Child')
        add(q,level+1,level===0 ? 'Child' : level===1 ? 'Grandchild' :
          level===2 ? 'Great-grandchild' : 'Descendant');
    }
    for (const {p,level} of [...known.values()]) {
      if (level!==0 && level!==-1) continue;
      for (const [q,tie] of kin(v,p)) if (tie==='Sibling') {
        add(q,level,level===0 ? 'Sibling' : 'Parent’s sibling');
        for (const [child,label] of kin(v,q)) if (label==='Child')
          add(child,level+1,level===0 ? 'Sibling’s child' : 'Cousin');
      }
    }
    for (const {p,level} of [...known.values()]) {
      for (const [q,tie] of kin(v,p)) if (tie==='Partner' || tie==='Late partner')
        add(q,level,p===root ? tie : 'Family');
    }
    const levels = [...new Set([...known.values()].map((n) => n.level))].sort((a, b) => a - b);
    // Keep a couple together while ordering each generation by the
    // positions of its children, then back down by the parents. This
    // places cousins alongside their own branch instead of interleaving
    // them with the selected person's siblings.
    const groups = levels.map(level => {
      const row = [...known.values()].filter(n=>n.level===level), pairs=[];
      while (row.length) {
        const n = row.shift(), pair=[n];
        const partner = row.findIndex(({ p }) => n.p.partner === p.id || p.partner === n.p.id);
        if (partner >= 0) pair.push(...row.splice(partner,1));
        pairs.push(pair);
      }
      return pairs;
    });
    const children=new Map();
    for (const {p} of known.values()) for (const id of p.parents) {
      if (!children.has(id)) children.set(id,[]);
      children.get(id).push(p.id);
    }
    function order(i,up) {
      const positions=new Map(groups[i+(up?1:-1)].flat().map((n,j)=>[n.p.id,j]));
      const rank=pair=>{
        const ids=pair.flatMap(({p})=>up ? children.get(p.id)||[] : p.parents)
          .filter(id=>positions.has(id));
        return ids.length ? ids.reduce((sum,id)=>sum+positions.get(id),0)/ids.length : Infinity;
      };
      groups[i].sort((a,b)=>rank(a)-rank(b));
    }
    for(let i=groups.length-2;i>=0;i--) order(i,true);
    for(let i=1;i<groups.length;i++) order(i,false);
    return groups.map(row=>row.flat());
  }
  // Build one descent per set of recorded parents, even when the order
  // differs between siblings. The diagram draws a single shared branch.
  function branchesOf(rows) {
    const couples = new Map(), groups = new Map();
    const known = new Set(rows.flat().map(n => n.p.id));
    for (const { p } of rows.flat()) {
      if (known.has(p.partner)) {
        const pair = [p.id, p.partner].sort((a,b) => a-b);
        couples.set(pair.join(), pair);
      }
      const parents = p.parents.filter(id => known.has(id)).sort((a,b) => a-b);
      if (!parents.length) continue;
      const key = parents.join();
      if (!groups.has(key)) groups.set(key, { parents, children: [] });
      groups.get(key).children.push(p.id);
    }
    return { couples: [...couples.values()], families: [...groups.values()] };
  }
  function ancestors(v, p) {
    return [...p.parents, ...p.parents.flatMap((id) => relative(v, id)?.parents || [])];
  }
  function marry(v,a,b) {
    a.partner = b.id;
    b.partner = a.id;
    gather(v, 'Celebrating the wedding of', a, 0);
  }
  function settleCouple(v,a,b) {
    if (a.home===b.home) return;
    // Either partner can move. Keep children with their carers, and
    // never leave a household with only children or exceed four beds.
    const household=p=>v.people.filter(q=>q.home===p.home);
    for (const [mover,host] of [[a,b],[b,a]]) {
      // The first parent holds the reservation. It moves with them.
      const beds=waiting(v,mover)?.[0]===mover.id ? 2 : 1;
      if (household(host).length+reserved(v,host.home)+beds>4) continue;
      const staying=household(mover).filter(p=>p!==mover);
      if (staying.some(p=>p.age<16 && p.parents.includes(mover.id)) ||
          (staying.length && staying.every(p=>p.age<18))) continue;
      moveHome(v,mover,v.map.sites[host.home],host);
      tendHouses(v);
      return;
    }
  }
  function canMarry(v, a, b) {
    if (untilElection(v.tick)<=quarter || v.electionDue || v.foundingDue ||
        (yearAt(v.tick)%50===49 && v.tick%yearLength>=yearLength-quarter)) return false;
    // A rider must stable the horse first. Both partners need time
    // to finish their errands and make their own procession.
    if ([a,b].some(p=>v.ride?.[0]===p.id ||
        Math.max(p.arrive-v.tick+1, p.withId ? 10 : 1)+v.map.routes[p.to][0].length/(p.age<64?2.2:1.1)>27)) return false;
    if (
      a.age < 18 ||
      b.age < 18 ||
      a.partner ||
      b.partner ||
      a.last === b.last ||
      Math.abs(a.age - b.age) > 10
    )
      return false;
    const family = [a.id, ...ancestors(v, a)];
    return ![b.id, ...ancestors(v, b)].some((id) => family.includes(id));
  }
  function founders(v,n=7) {
    // Three generations or two parents and a child per founding plot.
    // Earlier saves always used seven households, in the same order.
    const ties=[[1,n+1,2*n+1],[2,n+2,2*n+2],[4,n+4,2*n+4],
      [n+3,0,3],[n+3,0,2*n+3]];
    if(n>=5) ties.push([n+5,0,5],[5,0,2*n+5]);
    if(n>=6) ties.push([6,0,n+6]);
    if(n>=7) ties.push([n+7,0,7],[7,0,2*n+7]);
    if(n===8) ties.push([8,n+8,2*n+8]);
    for (const [a,b,child] of ties) {
      const p = person(v, a),
        q = person(v, b),
        c = person(v, child);
      if (p && q) {
        p.partner = b;
        q.partner = a;
      }
      if (c) c.parents = [p, q].filter(Boolean).map((r) => r.id);
    }
  }
  const buildings = (v) => v.map.sites.filter((s) => v.built.includes(s.id));
  const homes = (v) => buildings(v).filter((s) => s.type === 'Cottage');
  // The building outlives any one household. Keep its original date and
  // improvements without retaining a growing list of former occupants.
  // The first three bits are also present in early cottages. Each
  // column is a different keeper's preference, from sociable to quiet.
  const additions = ['Porch', 'Scullery', 'Rose arbour',
    'Painted crest', 'Rain barrel', 'Window box',
    'Door lantern', 'Chimney crown', 'Grapevine'];
  function moveHome(v,p,site,spouse) {
    const reason=spouse?' after marrying '+name(spouse)+'.':'.';
    note(v,name(p)+' left '+v.map.sites[p.home].label+reason,p.id,p.home,spouse?.id);
    p.home=site.id;
    note(v,name(p)+(spouse?' moved into ':' took lodgings at ')+site.label+reason,p.id,p.home,spouse?.id);
  }
  function tendHouses(v, restoring = false) {
    for (const s of homes(v)) {
      const house = (v.houses[s.id] ??= {
        built: restoring && s.required ? null : s.required ? v.tick : 0,
        keeper: 0,
        improved: 0,
        changed: 0,
      });
      if (!v.people.some(p=>p.home===s.id) && house.keeper) {
        if (!restoring && house.vacant==null) note(v,s.label+' stood empty.',0,s.id);
        house.vacant ??= v.tick;
        if (v.tick-house.vacant===3*yearLength)
          note(v, 'The parish turned '+s.label+' into a grain store.',0,s.id);
        continue;
      }
      if (house.vacant!=null) {
        const returning=v.people.find(p=>p.home===s.id);
        if (!restoring && returning) note(v,name(returning)+' reopened '+s.label+'.',returning.id,s.id);
        delete house.vacant;
      }
      const residents = v.people.filter((p) => p.home === s.id && p.age >= 16);
      if (residents.some((p) => p.id === house.keeper)) continue;
      const next = residents[0];
      if (!next) continue;
      const before=house.improved;
      // Old records without deeds keep their original founding feature.
      // Leave some differences between even the oldest houses. There is
      // room for five projects, and no keeper removes inherited work.
      const familiar=!house.keeper && (restoring || (v.tick===0 && v.map.seed===land.firstSeed && !v.map.kind));
      const draw=land.random(v.map.seed ^ (s.id*32791) ^ (next.id*16807));
      const start=familiar ? 0 : Math.floor(draw()*3);
      const available=additions.map((_,i)=>(next.trait+Math.floor(i/3))%3 + 3*((start+i)%3));
      if (available.filter(i=>before & (1<<i)).length<5) {
        const choice=available.find(i=>!(before & (1<<i)));
        house.improved |= 1<<choice;
      }
      if (house.keeper) house.changed = v.tick;
      house.keeper = next.id;
      if (!restoring) {
        const index=additions.findIndex((_,i)=>(house.improved^before)&(1<<i));
        const addition=additions[index];
        // Keep the signed deed even if both the recent news and the
        // short share-link register eventually lose the maker.
        if (addition) (house.deeds??=[]).push([index,v.tick,next.id,next.first,next.last]);
        note(v,name(next)+(addition?' added a '+addition.toLowerCase()+' to ':' took over the care of ')+s.label+'.',next.id,s.id);
      }
    }
  }
  function vacancy(v,s) {
    const since=v.houses[s.id]?.vacant;
    if (since==null) return '';
    return v.tick-since>=3*yearLength ? 'Grain store' : v.tick-since>=yearLength ? 'Boarded up' : 'Vacant';
  }
  function stoneWear(v,g) {
    // The two founding stones have no known date of burial.
    return Math.min(6,(g.died===0 ? 2 : 0)+Math.floor((v.tick-g.died)/(yearLength*(4+g.id%3))));
  }
  function weathering(v, s) {
    // Earlier snapshots have no construction dates. Weather those buildings
    // with the rest of the village without inventing a date for the register.
    const age = v.tick - (v.houses[s.id].built ?? 0);
    return Math.min(5, Math.floor(age / (yearLength * (6 + (((v.map.seed ^ s.id) >>> 0) % 8)))));
  }
  const fields = (v) => buildings(v).filter((s) => s.type === 'Field');
  // New fields are further from the green, on less productive marginal land.
  function yieldOf(v) {
    const farms = fields(v).length;
    return (
      8 + v.map.terracePlots.filter(id=>v.built.includes(id)).length*2 + Math.min(3, farms) * [9, 7, 8][v.map.kind] + Math.min(2,Math.max(0, farms - 3)) * [5, 3, 4][v.map.kind] + Math.max(0,farms-5)*[14,12,13][v.map.kind]
    );
  }
  const capacity = (v) => Math.min(100, homes(v).length * 4, yieldOf(v));
  const name = (p) => first[p.first] + ' ' + last[p.last];
  const role = (v, p) =>
    p.age < 3
      ? 'Infant'
      : p.age < 16
        ? 'Child'
        : p.age >= 65
          ? 'Elder'
          : trades[v.map.sites[p.job]?.type]?.[0] || 'Helper';
  const place = (v, p) => v.map.sites[p.to];
  const netTrip = (v,p) => p.to === v.map.fishing && p.job === p.to && p.until-p.arrive >= 13 && !invited(v,p);
  function afloat(v, p, t) {
    if (!netTrip(v,p) || t < p.arrive) return null;
    const s = v.map.sites[v.map.fishing];
    const elapsed = t-p.arrive, remaining = p.until-t;
    const along = Math.max(0, Math.min(1, (Math.min(elapsed,remaining)-1)/4));
    const z = s.z + 1.13 + along*3.46;
    const centre = v.map.kind === 2 ? s.x - along*1.62 : v.map.bank(z) - v.map.width(z)/2;
    const net = Math.min(1,Math.max(0,Math.min(elapsed-4,remaining-4)));
    return {
      x:Math.min(v.map.bank(z)-0.72,centre), z, net,
      board:Math.max(0,Math.min(1,elapsed,remaining)),
      action:net > 0 ? (remaining<=6 ? 'Hauling the net' : 'Setting the net') :
        remaining < 5 ? 'Returning with the catch' : 'Rowing out to fish',
    };
  }
  const catches = (v, p) =>
    p.age >= 3 && p.to === v.map.fishing && !netTrip(v,p) && hasRod(v, p) && !p.withId &&
    p.arrive < v.tick && p.until === v.tick + 1 && (p.arrive + p.id + v.map.seed) % 3 !== 0;
  // Travellers keep to a circuit, outside the household and population rolls.
  function visitor(v) {
    const tick = v.tick % (2*yearLength) - 5;
    if (tick < 0 || tick >= 30) return null;
    const i = Math.floor(v.tick / (2*yearLength));
    const job = ['wool merchant', 'pilgrim', 'potter', 'storyteller'][(i + v.map.seed) % 4];
    const inn = v.map.sites.find(s => s.type === 'The Stag Inn');
    const arriving = tick < 15;
    const p = {
      id: 1000000 + i, first: (v.map.seed + i * 7) % first.length,
      last: (v.map.seed + i * 3) % last.length, age: 29 + i % 34, trait: i % 3, job: -1,
      from: arriving ? 0 : inn.id, to: arriving ? inn.id : 0,
      depart: v.tick - tick + (arriving ? 0 : 24), arrive: v.tick - tick + (arriving ? 6 : 30),
      until: v.tick - tick + 30, tick, inn, occupation: job,
    };
    return p;
  }
  // Reserve one stool for the traveller. A customer's stool stays theirs
  // for the full visit even as other groups arrive and depart.
  function innSeat(v,p) {
    return p.arrive<=v.tick && place(v,p).type==='The Stag Inn' ? p.stool ?? null : null;
  }
  function interaction(p,t) {
    const age=t-p.arrive, left=p.until-t;
    const step=(start,duration)=>{
      const f=ease((Math.min(age,left)-start)/duration);
      return f*f*(3-2*f);
    };
    return {age,left,approach:step(0,0.73),turn:step(0.63,0.4),settle:step(1.03,0.44),
      enter:step(0.5,0.32),align:step(0.79,0.24)};
  }
  function sitAt(pos,inn,index,phase) {
    // Walk around the outside, step between the stools, then face the
    // table. Only the pelvis moves back over the stool as the knees bend.
    const {approach,settle,turn,enter,align,age,left}=phase;
    const table=land.innTable;
    const c=Math.cos(inn.angle), s=Math.sin(inn.angle);
    const dx=pos.x-inn.x, dz=pos.z-inn.z;
    const u=c*dx-s*dz-table.x, w=s*dx+c*dz-table.z;
    const end=[0,Math.PI/2,-Math.PI,-Math.PI/2][index];
    const start=Math.min(-0.81,Math.max(-2.19,Math.atan2(u,w)));
    const gap=end+(index<2 ? -1 : 1)*Math.PI/4;
    const around=start+(gap-start)*Math.min(1,approach*1.2);
    const a=around+(end-around)*align;
    const ring=Math.max(0.98,Math.hypot(u,w))*(1-approach)+1.02*approach;
    const radius=ring+(0.426-ring)*enter+(table.seat-0.426)*settle;
    const x=table.x+Math.sin(a)*radius, z=table.z+Math.cos(a)*radius;
    pos.x=inn.x+c*x+s*z;
    pos.z=inn.z-s*x+c*z;
    const tangent=Math.sign(gap-start)*(age<left ? 1 : -1)*Math.PI/2;
    pos.angle=inn.angle+a+turnTo(tangent,Math.PI,turn);
    pos.moving=turn<0.92;
  }
  const meal = (v, p) => {
    if (attending(v, p) && green(v).dining)
      return (p.id + Math.floor(v.tick / 3)) % 2 ? 'drinking' : 'eating';
    if (p.arrive > v.tick || p.job === p.to || p.age < 3) return '';
    const type = place(v, p).type;
    if (marketTask(v,p) === 'Tasting a loaf') return 'eating';
    if (type === 'Landmark') return (v.tick-p.arrive)%4 === 0 ? 'drinking' : 'eating';
    if (type === 'The Stag Inn') return (v.tick - p.arrive) % 5 < 3 ? 'drinking' : 'eating';
    return type === 'Bakehouse' ? 'eating' : '';
  };
  const goods = (v, i) => ['grain', 'vegetables', v.map.stalls[2].product][i];
  function marketTask(v, p) {
    if (feast(v) || wedding(v) || founding(v) || v.poll || p.to !== 0 || p.age < 16 || p.arrive > v.tick || attending(v,p)) return '';
    const product = goods(v, 2);
    const seller = {fish:'Fisher', wool:'Shepherd', bread:'Baker', pottery:'Quarry worker', herbs:'Forester'};
    if (role(v,p) === seller[product]) return 'Selling ' + product;
    if ((p.arrive + p.id)%3 === 0) return {
      fish:'Choosing the morning catch', wool:'Comparing fleeces', bread:'Tasting a loaf',
      pottery:'Inspecting earthenware', herbs:'Smelling the herbs',
    }[product];
    return '';
  }
  const delivery = (v, p) => p.to === 0 && v.map.sites[p.from].type === 'Field' &&
    p.age >= 16 ? (p.from % 3 === 0 ? 1 : 0) : null;
  function exchange(v, p) {
    const order = v.baskets.find(([id]) => id === p.id);
    if (order && p.to === p.home) {
      v.food = Math.min(150, v.food + 0.15);
      v.baskets.splice(v.baskets.indexOf(order), 1);
    }
    if (feast(v) || wedding(v) || founding(v) || v.poll || p.to !== 0 || p.age < 16 || invited(v, p) || order) return;
    const lot = delivery(v, p);
    if (lot != null) {
      v.stock[lot] = Math.min(12, v.stock[lot] + 3);
      return;
    }
    if (marketTask(v,p)) return;
    const choice = v.stock[p.id % 2] ? p.id % 2 : 1 - p.id % 2;
    if (v.stock[choice] > 0) {
      v.stock[choice]--;
      v.baskets.push([p.id, choice]);
    }
  }
  const wedding = (v) => v.gathering?.[0] === 'Celebrating the wedding of';
  const feast = v=>v.gathering?.[0]==='Feasting with';
  const founding = v=>v.gathering?.[0]==='Founding Day';
  const festivalLength=44;
  const reception=v=>v.gathering?.[0]==='State visit';
  // No visitors enter the resident or family registers. Derive the party
  // from the gathering's start so mid-procession links have the same cast.
  function delegation(v,t=v.tick) {
    if (!reception(v)) return;
    const left=v.gathering[3]-t, age=festivalLength-left;
    const n=Math.floor((yearAt(v.gathering[3]-festivalLength)-1)/19);
    const rank=(n+v.map.seed)%4, seed=(v.map.seed+137*n)>>>0;
    const court=Array.from({length:rank+2},(_,i)=>({
      id:2000000+rank*10+i,first:(seed+i*17)%first.length,last:(seed+i*11)%last.length,
      trait:i%3,age:i?20+(seed+i*5)%19:32+seed%26,
    }));
    const leader=court[0], title=(masculine(leader)?
      ['Mayor','Baron','Duke','Prince']:['Mayor','Baroness','Duchess','Princess'])[rank];
    const welcome=['Exchanging greetings','A gift of grain','A formal salute','A royal welcome'][rank];
    return {age,left,rank,court,title:title+' '+name(leader),welcome};
  }
  function procession(v,event,i) {
    const {age,left}=event, route=v.map.routes[v.map.wild][0];
    const progress=ease((Math.min(age,left)-i*0.61)/12);
    let d=progress*route.length;
    for(let j=1;j<route.path.length;j++) {
      const a=route.path[j-1],b=route.path[j],distance=Math.hypot(b.x-a.x,b.z-a.z);
      if (d>distance && j<route.path.length-1) { d-=distance; continue; }
      const f=ease(d/(distance||1)), open=ease((progress-0.81)/0.19);
      const x=a.x+(b.x-a.x)*f+open*(i ? (i%2?1:-1)*(i<3?0.64:1.02):0);
      const z=a.z+(b.z-a.z)*f+open*(i ? (i<3?-0.33:0.31):0.2);
      const angle=progress===1?0.82*Math.sin(age*0.58+i):bearing({x:b.x-a.x,z:b.z-a.z})+(left<age?Math.PI:0);
      return {x,z,angle,progress};
    }
  }
  const pollLength=52;
  // The second season of every sixth year, starting with Year 6.
  const electionPeriod=6*yearLength, firstElection=5*yearLength+quarter;
  const untilElection=t=>(firstElection+electionPeriod-t%electionPeriod)%electionPeriod;
  // Each adult can vote once. Familiarity, affection and shared work
  // influence the vote. The private draw also breaks ties reproducibly.
  function startPoll(v) {
    const adults=v.people.filter(p=>p.age>=18);
    if (!adults.length) return;
    const standing=p=>adults.reduce((n,q)=>n+(q.links.find(([id])=>id===p.id)?.[1]||0),0);
    const nearby=adults.filter(p=>p.id!==v.ride?.[0] &&
      Math.max(0,p.arrive-v.tick)+Math.ceil(v.map.routes[p.to][0].length/(p.age<65?2.2:1.1))<pollLength-16);
    const candidates=(nearby.length ? nearby : adults).map(p=>[p.id,standing(p)])
      .sort((a,b)=>b[1]-a[1]).slice(0,3).map(row=>row[0]);
    v.poll={candidates,papers:[]};
    gather(v,'Mayoral election',null,0);
    note(v,'The villagers opened the ballot for mayor on the '+v.map.sites[0].label+'.',0,0);
  }
  function tally(v) {
    return v.poll.candidates.map(id=>({
      id,p:recorded(v,id),eligible:!!person(v,id),votes:v.poll.papers.filter(row=>row[3]===id).length,
    })).sort((a,b)=>b.votes-a.votes);
  }
  // Leave the space in front of the ballot chest open. Fill successive
  // arcs at about a shoulder's width, even for a town of a hundred.
  function pollSpot(index,count) {
    let places=17, r=1.57;
    while (index>=places) {
      index-=places; count-=places;
      places+=6; r+=0.535;
    }
    const a=(index+0.37)*2*Math.PI/Math.min(count,places);
    return {x:r*Math.sin(a),z:r*Math.cos(a)};
  }
  const ballotPlace=slot=>({x:(slot%3-1)*0.65,z:slot<3 ? 0.43 : -0.43});
  function ballot(v,p,t) {
    const paper=v.poll?.papers.find(row=>row[0]===p.id);
    if (!paper) return null;
    const [,cast,slot]=paper;
    const d=t-cast;
    if (d< -3 || d>2) return null;
    const f=ease(Math.min((d+3)/2.35,(2-d)/1.65));
    return {...ballotPlace(slot),
      approach:f*f*(3-2*f),reach:ease(1-Math.abs(d)*1.7),d};
  }
  function conductPoll(v) {
    const {candidates,papers}=v.poll;
    const left=v.gathering[3]-v.tick;
    // Six places at the ballot chest. Give each wave time to come
    // forward, put the papers through the slots and step away.
    if (left<=48 && left>=18 && left%2===0) {
      // Draw a wave from each side, keeping left-to-right order. A voter
      // shouldn't have to cut through the chest or the next line to vote.
      const ids=v.gathering[4];
      const ready=v.people.filter(p=>p.age>=18 && attending(v,p) && !papers.some(row=>row[0]===p.id))
        .map(p=>({id:p.id,...pollSpot(ids.indexOf(p.id),ids.length)}));
      const sides=[ready.filter(p=>p.z>0),ready.filter(p=>p.z<=0)];
      for (const [side,line] of sides.entries()) {
        const row=line.splice(0,3);
        // Use vacant slots on the far side if the remaining waves would
        // otherwise leave someone behind.
        const other=sides[1-side], capacity=3*((left-18)/2+1-side);
        if (other.length>capacity) row.push(...other.splice(0,Math.min(3-row.length,other.length-capacity)));
        row.sort((a,b)=>a.x-b.x);
        for (const [i,p] of row.entries()) {
          const offset=row.length===3 ? i : row.length===2 ? 2*i : Math.round(1+Math.max(-1,Math.min(1,p.x)));
          papers.push([p.id,v.tick+3,side*3+offset,0]);
        }
      }
    }
    for (const paper of papers) if (paper[1]===v.tick) {
      const p=person(v,paper[0]);
      if (!p || !attending(v,p)) continue;
      const draw=land.random(Math.imul(p.id,29881)^v.map.seed^v.gathering[3]);
      let best=-Infinity;
      for (const id of candidates) {
        const q=person(v,id);
        if (!q) continue;
        const score=(p.links.find(link=>link[0]===id)?.[1]||0)+draw()*2.5+
          (p.home===q.home ? 1 : 0)+(p.job && p.job===q.job ? 0.8 : 0)+(p.trait===q.trait ? 0.4 : 0);
        if (score>best) { best=score; paper[3]=id; }
      }
    }
    if (left===13) {
      const results=tally(v);
      for (const {id,p,votes} of results)
        note(v,(p?name(p):'A former candidate')+' received '+votes+(votes===1?' vote':' votes')+
          ' in the election on the '+v.map.sites[0].label+'.',id,0);
      const winner=results.find(row=>row.eligible && row.votes>0);
      if (!winner) {
        v.electionDue=true;
        return;
      }
      v.mayor=winner.p.id;
      note(v,name(winner.p)+' was elected mayor with '+winner.votes+
        (winner.votes===1?' vote':' votes')+' on the '+v.map.sites[0].label+'.',v.mayor,0);
    }
  }
  function anniversary(v) {
    return yearAt(v.gathering[3]-festivalLength);
  }
  // Each additional ring has room for six more neighbours. Adjacent
  // circles turn in opposite directions at the same walking speed.
  function festivalSpot(index,count,age) {
    let places=9, radius=0.81, direction=1;
    while(index>=places){
      index-=places; count-=places;
      places+=6; radius+=0.57; direction*=-1;
    }
    const turn=Math.max(0,Math.min(age,festivalLength-7)-7);
    const a=2*Math.PI*index/Math.min(places,count)+direction*turn*0.68/radius;
    return {x:radius*Math.sin(a),z:radius*Math.cos(a)};
  }
  const ease = x=>Math.min(1, Math.max(0,x));
  // Derive each transition from the shared event clock. The market
  // folds first, then the tables are laid. Reverse that order at dusk.
  function green(v,t=v.tick) {
    if (v.poll) {
      const left=v.gathering[3]-t, age=pollLength-left;
      const ceremony=left<=13 && left>7;
      const label=age<5 ? 'Mayoral election' : left>14 ? 'Casting ballots' :
        left>13 ? 'Counting the votes' : left>7 ? 'Mayor’s ceremony' : 'Closing the election';
      return {age,left,label,ceremony,market:1-ease(Math.min(age,left)/2.6),tables:[],cover:0,
        arch:ease(Math.min(age-2,left-2)/2)};
    }
    if (reception(v)) {
      const guest=delegation(v,t), {age,left}=guest;
      return {age,left,guest,market:1-ease(Math.min(age,left)/2.6),tables:[],cover:0,
        label:(age<15?'Arrival of ':left<15?'Farewell to ':guest.welcome+' · ')+guest.title};
    }
    if (founding(v)) {
      const left=v.gathering[3]-t, age=festivalLength-left;
      return {age,left,market:1-ease(Math.min(age,left)/2.6),tables:[],cover:0,
        arch:ease(Math.min(age-3,left-3)/2),label:'Founding Day · Year '+anniversary(v)};
    }
    const marriage=wedding(v);
    if (!marriage && !feast(v)) return {market:1, tables:[], cover:0};
    const left=v.gathering[3]-t;
    const age=(marriage?50:34)-left;
    const count=Math.ceil(v.gathering[4].length/12);
    const market=1-ease(Math.min(age,left)/2.6);
    const cover=ease(Math.min(marriage?15-left:age-3,left-3)/2);
    const tables=Array.from({length:count},(_,i)=>(i-(count-1)/2)*1.81);
    const dining=cover===1 && left>=7 && (!marriage || left<=11);
    const label=age<3?'Clearing the market':left<3?'Opening the market':
      left<7?'Clearing the tables':cover>0&&!dining?'Laying the tables':'';
    return {market,tables,cover,dining,label,left,age,
      arch:marriage?ease(Math.min(age-3,left-15)/2):0};
  }
  function chairAt(layout,index) {
    const x=(Math.floor((index%12)/2)-2.5)*0.55;
    return {x,z:layout.tables[Math.floor(index/12)]+(index%2?0.62:-0.62)};
  }
  function bearing(p) { return Math.atan2(p.x,p.z); }
  function turnTo(a,b,f) { return a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*f; }
  // Fill the closest unused place first, starting with the earliest
  // arrivals. Store the resulting order in the ordinary guest list.
  function arrange(v,party) {
    const ids=v.gathering[4], start=wedding(v)?2:0, open=[];
    const layout=green(v);
    for (let i=start;i<ids.length;i++) {
      const slot=wedding(v) ? weddingSpot(v,party[i],v.tick+9) :
        v.poll || reception(v) ? pollSpot(i,ids.length) : founding(v) ? festivalSpot(i,ids.length,0) : feast(v) ? chairAt(layout,i) : {x:Math.sin(i*2*Math.PI/ids.length),z:Math.cos(i*2*Math.PI/ids.length)};
      open.push({i,angle:bearing(slot),radius:Math.hypot(slot.x,slot.z)});
    }
    const lane=p=>v.map.routes[p.to || p.from][0].path;
    // The current walk may lead away from the square. Include the trip
    // back so early arrivals can fill the inside, close to their own lane.
    const audience=wedding(v) || v.poll || reception(v);
    const eta=p=>audience ? Math.max(v.tick,p.arrive)+v.map.routes[p.to][0].length/(p.age<65?2.2:1.1) : p.arrive;
    const order=party.slice(start).sort((a,b)=>eta(a)-eta(b));
    for (const p of order) {
      const a=bearing(lane(p).at(-2) || v.map.sites[p.home]);
      const cost=q=>1-Math.cos(q.angle-a)+(audience ? 0.31*q.radius : 0);
      open.sort((b,c)=>cost(b)-cost(c));
      ids[open.shift().i]=p.id;
    }
  }
  function weddingPhase(v) {
    if (!wedding(v)) return '';
    const left = v.gathering[3] - v.tick;
    return left > 34 ? 'Gathering' : left > 29 ? 'Procession' : left > 22 ? 'Wedding vows' : left > 15 ? 'Wedding dance' : 'Wedding supper';
  }
  // Moving around the circle is part of the dance. Crowd steering can
  // change a dancer's velocity without turning that step into a walk.
  function danceStep(v,p,t) {
    if (!attending(v,p) || t-p.arrive<1.2 || p.exit!=null) return null;
    const left=v.gathering[3]-t;
    if (founding(v)) return left>7 && left<=festivalLength-7 ?
      (festivalLength-left-7)*Math.PI*1.65+(v.gathering[4].indexOf(p.id)%2)*Math.PI : null;
    const start=wedding(v) ? 22 : 23;
    if (wedding(v) ? left>start || left<=17 : v.gathering[0]!=='Dancing with') return null;
    const index=v.gathering[4].indexOf(p.id);
    return (start-left)*Math.PI*1.65 + (index%2)*Math.PI;
  }
  // Adjacent dancers share hands within one ring. Incomplete rings
  // can have gaps, so the renderer also checks the actual reach.
  function danceRings(v) {
    const ids=v.gathering[4];
    if (wedding(v)) return [ids.slice(0,2),ids.slice(2,10),ids.slice(10,21),ids.slice(21,35),ids.slice(35)];
    if (!founding(v)) return [ids];
    const rings=[];
    for (let n=9,i=0;i<ids.length;i+=n,n+=6) rings.push(ids.slice(i,i+n));
    return rings;
  }
  // A common pulse, with an individual accent over each four-beat phrase.
  // Partners need no simulation state to repeat the figure after a reload.
  function danceFigure(p,beat) {
    const key=Math.imul(p.id,137)+p.last*19;
    const style=Math.abs(key)%5;
    const lead=key%2 ? 1 : -1;
    const pulse=beat+0.13*Math.sin(key);
    const accent=(1+Math.cos(beat/2+key))/2;
    const energy=(p.age>=65 ? 0.6 : p.age<16 ? 1.12 : 0.97-p.trait*0.09)*(0.78+0.36*accent);
    const sway=Math.sin(pulse)*energy;
    const turn=style===2 ? 0.96*lead*Math.sin(pulse/2)*accent : 0.16*sway;
    // Side steps, heel flicks, half turns, skips and a quieter rocking step.
    return {style,lead,sway,turn,accent,energy,
      step:(style===0 ? 0.34 : 0.12)*sway,
      lift:(style===1 ? 0.82 : style===4 ? 0.21 : 0.46)*energy,
      bounce:(style===3 ? 0.09 : style===4 ? 0.008 : 0.028)*energy*Math.sin(pulse)**2,
    };
  }
  const vows = (v) => weddingPhase(v) === 'Wedding vows';
  function weddingSpot(v, p, t) {
    const ids = v.gathering[4], index = ids.indexOf(p.id);
    const couple = newlywed(v, p);
    const n = Math.max(1, ids.length - 2);
    // Shorter inner arcs have fewer openings, leaving room for the
    // arch and keeping the two sides of the aisle equally accessible.
    let j=Math.max(0,index-2), row=0, remaining=n;
    for (const places of [8,11,14]) {
      if (j<places) break;
      j-=places; remaining-=places; row++;
    }
    const side = p.id === v.gathering[1] ? -1 : 1;
    const a=2*Math.PI*(j+0.5)/Math.min(8+3*row,remaining);
    const r=1.28+row*0.51;
    const left = v.gathering[3] - t;
    const mix = Math.max(0, Math.min(1, (left-29) / 5));
    // Leave a south-facing aisle between the two banks of guests.
    const opening=Math.asin(Math.min(1,0.89/r));
    const walk=opening+(2*Math.PI-2*opening)*a/(2*Math.PI);
    let x = couple ? side*0.255 : r*Math.sin(walk);
    let z = couple ? 0.22+mix*2.13 : r*Math.cos(walk);
    if (left <= 22) {
      const beat=22-Math.max(17,left);
      const turn=beat*0.63;
      const dance=(couple ? side*Math.PI/2 : turnTo(walk,a,ease(beat/1.5))) + (row%2 ? -turn : turn);
      const radius=couple ? 0.29 : r-0.27;
      x = radius*Math.sin(dance);
      z = radius*Math.cos(dance);
    }
    return {x, z};
  }
  const newlywed = (v, p) => wedding(v) &&
    (p.id === v.gathering[1] || p.partner === v.gathering[1]);
  const parish = (v) => {
    const cottages = homes(v).length;
    return cottages >= 10 && v.built.includes(v.map.stables) ? 2 : cottages >= 8 ? 1 : 0;
  };
  const mounted = (v,p) => v.ride?.[0] === p.id && p.arrive > v.tick;
  const mountingTime=p=>Math.max(0,Math.min(2,Math.floor((p.arrive-p.depart-1)/2)));
  function mountPose(progress) {
    // Grasp the pommel, put one boot in the iron, push off the ground,
    // clear the cantle with the trailing leg and settle into the seat.
    const stage=(a,b)=>{
      const u=ease((progress-a)/(b-a));
      return u*u*(3-2*u);
    };
    const grip=stage(0,0.19), plant=stage(0.09,0.34), rise=stage(0.3,0.61);
    const cross=stage(0.52,0.9), sit=stage(0.81,1);
    return {grip,plant,rise,cross,sit, swing:Math.sin(Math.PI*cross),
      turn:1.07*(1-stage(0.36,0.73)),side:-0.45+0.12*grip+0.11*rise+0.22*cross,
      aft:-0.18+0.12*plant, crouch:0.047*plant*(1-rise)};
  }
  function saddle(v,p,t) {
    if (!mounted(v,p)) return 0;
    return ease(Math.min(t-p.depart,p.arrive-t)/(mountingTime(p)||1));
  }
  const smithing = (v,p) => p.to === v.map.stables && p.job === p.to && p.arrive <= v.tick;
  function swim(v,p,t=v.tick) {
    if (p.to!==v.map.fishing || p.age<16 || p.age>=65 || hasRod(v,p) ||
        invited(v,p) || p.withId || t<p.arrive || t>=p.until || v.ride?.[0]===p.id) return;
    const spell=forecast(v,p.arrive);
    if (!spell.active || !spell.hot) return;
    const s=place(v,p), age=t-p.arrive;
    const f=ease(Math.min(1,age/1.8,(p.until-t)/1.8));
    const z=s.z+1.36+0.37*(p.id%4)+0.23*Math.sin(age*1.4);
    const shore=v.map.bank(z), width=v.map.width(z);
    const u=0.37+0.12*Math.sin(age*1.48+p.id);
    const x=v.map.kind===2?Math.min(s.x-0.5+u,shore-1):shore-width*u;
    return {x,z,f,age,angle:Math.cos(age*1.48+p.id)>0?Math.PI/2:-Math.PI/2};
  }
  function snowball(v,p,t=v.tick) {
    const friend=playmate(v,p);
    if (!friend) return;
    const start=Math.max(p.arrive,friend.arrive), spell=forecast(v,start);
    if (!spell.active || !spell.snow) return;
    const sign=p.id<friend.id?1:-1, age=t-start;
    return {friend,sign,phase:(age+(sign>0?0:1.4))%2.8,age};
  }
  function playmate(v,p) {
    if (v.gathering?.[2]===0 || p.age<3 || p.age>=16 || p.to!==0 || !p.withId || p.meeting!==0) return;
    const friend=person(v,p.withId);
    if (friend && friend.age>=3 && friend.age<16 && friend.to===0 && friend.withId===p.id) return friend;
  }
  // Civic business changes with the season. The mayor still has a
  // trade and walks here between ordinary errands just like a visitor.
  const hallBusiness=[
    ['Spring repairs','Hearing requests for repairs','Reporting a worn path',
      'The lane needs fresh gravel.', 'Let’s mend it before the rains.', 'planned repairs to the lanes'],
    ['Summer fair','Allotting market pitches','Asking for a stall',
      'Is there room beside the baker?', 'Aye, by the green.', 'found space for another stall'],
    ['Harvest tally','Recording the harvest','Reporting the harvest',
      'The last sheaves are in.', 'I’ll enter them in the tally.', 'recorded the harvest'],
    ['Winter stores','Reviewing winter stores','Checking the grain list',
      'How much grain is left?', 'Let’s look at the ledger.', 'checked the winter stores'],
  ];
  const hallSession=v=>hallBusiness[seasonAt(v.tick)];
  function atHall(v,p) {
    return p.to===v.map.hall && v.built.includes(p.to) && p.arrive<=v.tick;
  }
  const action = (v, p) => {
    const other = person(v, p.withId);
    if (swim(v,p)) return v.map.kind===2?'Swimming by the beach':'Swimming in the river';
    if (snowball(v,p)) return 'Throwing snowballs with '+first[other.first];
    if (playmate(v,p)) return 'Playing chase with '+first[other.first];
    if (mounted(v,p)) return v.tick-p.depart<mountingTime(p) ? 'Mounting the horse' :
      p.arrive-v.tick<=mountingTime(p) ? 'Dismounting' : 'Riding to ' + place(v,p).label;
    if (p.age < 3) {
      const carer=carrier(v,p);
      return carer?'In '+name(carer)+'’s arms':p.age===0?'Sleeping in the cradle':'Being cared for at home';
    }
    if (v.people.some(q=>q.age===0 && carrier(v,q)===p)) return 'Carrying the baby';
    const job=repairing(v,p);
    if (job) return activities.repairRole(v,p,job).label;
    if (!other && p.stool!=null && v.tick-p.arrive<1) return 'Finding a seat at the inn';
    if (!other && p.stool!=null && p.until-v.tick<=1) return 'Leaving the table';
    const grave = graveAt(v, p.to);
    if (!attending(v, p) && !other) {
      const lot = delivery(v, p), order = v.baskets.find(([id]) => id === p.id);
      if (lot != null) return p.arrive > v.tick ? 'Taking ' + goods(v,lot) + ' to market' : 'Selling ' + goods(v,lot);
      if (order && p.to === 0 && p.arrive <= v.tick) return 'Buying ' + goods(v,order[1]);
      if (order && p.to === p.home && p.arrive > v.tick) return 'Carrying ' + goods(v,order[1]) + ' home';
    }
    if (p.arrive > v.tick) return 'Walking to ' + (grave ? 'the graveyard' : place(v, p).label);
    if (attending(v, p)) {
      if (v.poll) {
        const vote=ballot(v,p,v.tick);
        if (vote) return vote.d<0 ? 'Approaching the ballot box' : vote.d===0 ? 'Casting a ballot' : 'Returning to the crowd';
        if (green(v).ceremony) return v.mayor===p.id ? 'Taking the mayor’s oath' : 'Cheering the mayor';
        return v.poll.papers.some(row=>row[0]===p.id) ? 'Watching the election' : 'Waiting to vote';
      }
      if (reception(v)) return 'Welcoming '+delegation(v).title;
      if (founding(v)) return danceStep(v,p,v.tick)!=null ? 'Dancing on Founding Day' :
        p.exit!=null ? 'Leaving the celebrations' : 'Gathering for Founding Day';
      const stage=green(v).label;
      if (stage) return stage;
      if (weddingPhase(v)==='Gathering') return newlywed(v,p) ? 'Waiting at the aisle' : 'Waiting for the wedding procession';
      if (weddingPhase(v)==='Procession') return newlywed(v,p) ? 'Walking down the aisle' : 'Watching the wedding procession';
      if (danceStep(v,p,v.tick)!=null && wedding(v)) return 'Dancing at the wedding';
      if (weddingPhase(v) === 'Wedding supper') return 'Sharing the wedding supper';
      if (vows(v)) return newlywed(v, p) ? 'Exchanging vows' : 'Witnessing the marriage';
      if (v.gathering[0] === 'Dancing with' && v.gathering[1] === p.id)
        return 'Leading a dance on the green';
      return v.gathering[0] + ' ' + name(relative(v, v.gathering[1]));
    }
    const activity=activities.task(v,p);
    if (activity?.partner || activity?.pupil || (activities.hasBench(v,p.to) && activity && !other)) return activity.label;
    const study=lesson(v,p);
    if (study) return study;
    if (grave) return 'Paying respects to ' + name(grave);
    if (atHall(v,p) && (!other || p.id===v.mayor || other.id===v.mayor))
      return p.age<16 ? 'Reading the hall notices' : hallSession(v)[p.id===v.mayor?1:2];
    if (other && other.to === p.to && other.until > v.tick)
      return ['Chatting with ', 'Helping ', 'Disagreeing with '][p.meeting] + first[other.first];
    if (v.project?.id === p.to) return 'Helping with construction';
    const tutor=mentor(v,p);
    if (tutor && p.to===tutor.job) return 'Visiting '+place(v,p).label;
    if (activity?.label) return activity.label;
    if (p.to === p.home) return gardenVisit(v,p,v.tick)?.label || 'Resting at home';
    if (netTrip(v,p)) return afloat(v,p,v.tick).action;
    if (hasRod(v, p) && p.to === v.map.fishing) return catches(v, p) ? 'Landing a fish' : 'Casting a line';
    if (place(v,p).type === 'Wayside') return 'Taking the air at '+place(v,p).label;
    if (place(v,p).type === 'Landmark') return 'Picnicking at ' + place(v,p).label;
    if (meal(v, p)) return meal(v, p) === 'eating' ? 'Eating fresh bread' : 'Raising a cup';
    if (p.age < 16) return 'Playing outside';
    if (p.job && p.to === p.job && place(v, p).type === 'Field')
      return ['Sowing seed', 'Weeding the rows', 'Gathering the harvest', 'Mending fences'][
        seasonAt(p.arrive)
      ];
    if (p.job && p.to === p.job) return trades[place(v, p).type]?.[1] || 'Helping out';
    if (p.to === 0) return marketTask(v,p) || 'Browsing the market';
    return 'Visiting ' + place(v, p).label;
  };
  function favouriteActivity(v,p) {
    const age='Age '+p.age;
    if (p.age<3) {
      const adult=carrier(v,p);
      return adult?'With '+first[adult.first]:age;
    }
    const walk=stroll(v,p);
    if (walk) return 'Walking with '+first[walk.other.first];
    const task=activities.task(v,p);
    if (task && activities.hasBench(v,p.to)) {
      const other=activities.sitters(v,p.to).find(q=>q!==p);
      return other?'Sitting with '+first[other.first]:'Resting on the bench';
    }
    if (task?.partner) return (task.pupil?'Learning from ':'Teaching ')+first[task.partner.first];
    if (p.withId || mounted(v,p) || attending(v,p) || repairing(v,p) || task || delivery(v,p)!=null)
      return action(v,p);
    if (p.arrive>v.tick) return p.to===p.home?age:action(v,p);
    if (p.to===p.home) return gardenVisit(v,p,v.tick)?.label || age;
    if (p.to===p.job || p.to===0 || p.to===v.project?.id || p.to===v.map.fishing ||
        p.stool!=null || graveAt(v,p.to) || lesson(v,p) || swim(v,p)) return action(v,p);
    return age;
  }
  function words(v, p) {
    const other = person(v, p.withId);
    if (!other) return '';
    if (snowball(v,p)) return 'Duck!';
    if (playmate(v,p)) return p.id<other.id ? 'Last one round is it!' : 'Catch me if you can!';
    if (atHall(v,p) && (p.id===v.mayor || other.id===v.mayor) && p.age>=16 && other.age>=16)
      return hallSession(v)[p.id===v.mayor?4:3];
    // Both speakers choose the same subject and opposite halves of an exchange.
    // The encounter has its own stable key, independent of the simulation RNG.
    const site = place(v, p);
    const seller = delivery(v, p) != null ? p : delivery(v, other) != null ? other : null;
    const lead = seller && (delivery(v, p) == null || delivery(v, other) == null)
      ? seller : p.id < other.id ? p : other;
    const reply = p === lead ? other : p;
    const affinity = lead.links.find(([id]) => id === reply.id)?.[1] || 0;
    const tick = Math.max(p.arrive, other.arrive);
    const key = (tick + lead.id * 17 + reply.id * 7 + v.map.seed) >>> 0;
    const season = seasonAt(tick);
    const around = {
      'Market green': ['Is that the last of the grain?', 'Let’s look behind the baskets.'],
      'The Stag Inn': ['What’s in the pot today?', 'Barley soup. I can smell the leeks.'],
      Field: [
        ['How deep do you sow it?', 'Just a thumb’s length here.'],
        ['Is that a weed?', 'A thistle. Mind your fingers.'],
        ['Shall we bind the sheaves?', 'I’ll bring the twine.'],
        ['Did the frost lift that post?', 'Yes, I’ll pack the earth down.'],
      ][season],
      Woodland: ['Hear that tapping?', 'A woodpecker, up in the ash.'],
      Cottage: ['Shall I put more wood on?', 'One log should see us through.'],
      Windmill: ['Is there wind enough to grind?', 'Look at the sails picking up.'],
      Bakehouse: ['How long until the bread is out?', 'Just until the crust turns gold.'],
      Smithy: ['Can you mend this buckle?', 'Let me heat the iron first.'],
      Brewhouse: ['Has the malt cooled?', 'Almost. Have a look in the copper.'],
      Quarry: ['Where do we split it?', 'Along that pale seam there.'],
      Weaver: ['Is that woad on your fingers?', 'It takes days to wash away.'],
      Pasture: ['Have you counted the flock?', 'Twice, and once more for luck.'],
      'Fishing pier': ['Did you see that ripple?', 'A fish, or the wind playing tricks.'],
    };
    const options = [
      around[site.type] || ['Would you lend me a hand?', 'Of course. Show me where.'],
      [
        ['Will you join us for supper?', 'Save me a seat by the fire.'],
        ['What needs doing next?', 'Let’s finish this together first.'],
        ['Do you ever miss the quiet?', 'Sometimes, just before dawn.'],
      ][lead.trait],
      [
        ['Have you seen the first swallow?', 'Just this morning, over the rooftops.'],
        ['Long days, aren’t they?', 'Long enough for a walk after supper.'],
        ['How did the harvest go?', v.food < v.people.length ? 'We’ll have to be careful.' : 'There’s food in store.'],
        ['Is your hearth warm enough?', 'Yes, we laid in plenty of wood.'],
      ][season],
    ];
    if (lead.partner === reply.id) options.push(['Shall we walk home together?', 'Meet me by the door.']);
    else if (affinity >= 3) options.push(['It’s good to see you again.', 'I’ve missed our long talks.']);
    let lines = options[key % options.length];
    if (site.id === v.project?.id) lines = ['Hold that beam steady.', 'Ready when you are.'];
    else if (site.id === 0 && seller) {
      const crop = goods(v, delivery(v, lead));
      lines = ['Fresh ' + crop + ' from ' + v.map.sites[lead.from].label + '.', 'I’ll have a look at that basket.'];
    } else if (p.meeting === 1 || key % 5 === 0) lines = options[0];
    if (p.meeting === 2) lines = [
      ['You promised you’d help.', 'I have work of my own.'],
      ['Must we argue about this again?', 'You never heard my side.'],
      ['That was my turn!', 'You were nowhere to be seen.'],
    ][key % 3];
    const greeting = lead.trait === 0 && key % 2 ? first[reply.first] + ', ' : '';
    return p === lead ? greeting + (greeting ? lines[0][0].toLowerCase() + lines[0].slice(1) : lines[0]) : lines[1];
  }
  // Key the narrator to the record alone. Turning pages, filtering by family
  // and reading a shared village must all give the same account.
  function story([t, text, ...links]) {
    const line = prose => [t, prose, ...links];
    if (links[3]) return line(text); // Recovered dates can be approximate.
    let seed = t;
    for (const c of text) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
    const draw = land.random(seed);
    const choose = (...options) => options[Math.floor(draw()*options.length)];
    const season = seasonAt(t);
    const when = choose('In ' + seasons[season].toLowerCase(),
      ['As the hedges came into leaf', 'In the long light of summer',
        'As the leaves turned', 'In the short days of winter'][season],
      ['With blossom in the lanes', 'With the fields in full green',
        'With hips on the hedges', 'With the boughs bare'][season]);
    const tell = (prose, ...details) => {
      const ending = choose(...details);
      if (/^(At|On) /.test(prose)) return line(choose(prose,prose+' '+ending));
      const lead = prose.replace(/^(The|A) /, word=>word.toLowerCase());
      return line(choose(prose, when+', '+lead, prose+' '+ending, when+', '+lead+' '+ending));
    };
    let event;
    if ((event = text.match(/^(.+) (was born|joined the family by adoption) at (.+)\.$/))) {
      const [, child, arrival, home] = event;
      const adopted = arrival !== 'was born';
      const welcome = adopted ? 'welcomed '+child+' by adoption' : 'welcomed a newborn, '+child;
      return tell(choose(text, 'At '+home+', '+child+' '+arrival+'.',
        'The household at '+home+' '+welcome+'.',
        child+(adopted?' came home by adoption to ':' was the newest baby at ')+home+'.'),
        'A little more room was made by the hearth.', 'There was a new name to learn in the lane.',
        'The household roll grew by one line.', 'Neighbours passed the news from door to door.');
    }
    if ((event = text.match(/^(.+) wed at the (.+)\.$/))) {
      const [, pair, place] = event;
      return tell(choose(text, pair+' exchanged vows on the '+place+'.',
        'On the '+place+', '+pair+' were married.', 'The '+place+' saw the wedding of '+pair+'.'),
        'After the vows came the dancing.', 'For once the whole crowd fell quiet.',
        'The first dance belonged to the couple.', 'Then the circle opened for the newlyweds.');
    }
    if ((event = text.match(/^(.+) passed away aged (\d+)\. Laid to rest in the (.+)\.$/))) {
      const [, person, age, yard] = event;
      return tell(choose(person+' died aged '+age+' and was laid to rest in the '+yard+'.',
        'At the age of '+age+', '+person+' passed away and was buried in the '+yard+'.',
        person+' was laid to rest in the '+yard+', aged '+age+'.'),
        'The parish set down a name and a date.', 'Old stories came to mind on the walk home.',
        'Neighbours lingered on the path.', 'There was a quiet gathering by the grave.');
    }
    if ((event = text.match(/^The (lean|fair|plentiful) harvest brought (\d+) food from (\d+) fields\.$/))) {
      const [, outcome, food, count] = event;
      const stores = food+' measures of food', fields = count+' fields';
      return line(choose('When the last sheaves were gathered, the yield was '+outcome+'. From '+fields+' the village counted '+stores+'.',
        'A '+outcome+' harvest this year. The tally from '+fields+' came to '+stores+'.',
        'From '+fields+' came '+stores+', a '+outcome+' harvest.',
        'The harvest was '+outcome+'. Together the '+fields+' yielded '+stores+'.'));
    }
    if (text.includes(' begins with ')) return line('The earliest roll tells how '+text.replace(' begins with ', ' began with '));
    if ((event = text.match(/^(.+), a travelling (.+), took a room at (.+)\.$/))) {
      const [, guest, trade, inn] = event;
      return tell(choose(text, 'At '+inn+' there was a new face, '+guest+', a travelling '+trade+'.',
        guest+', a travelling '+trade+', found lodgings at '+inn+'.'),
        'The talk at supper turned to distant places.', 'Another bowl came down from the shelf.',
        'There were stories of the road to tell.');
    }
    if ((event = text.match(/^(\w+) (made friends with|fell out with) (\w+) at (.+)\.$/))) {
      const [, a, meeting, b, place] = event;
      const pair = a+' and '+b;
      if (meeting==='fell out with') return tell(choose(text, pair+' parted on bad terms at '+place+'.',
        'At '+place+', '+pair+' fell out.'), 'Neither would give way.', 'There was a long silence afterwards.');
      return tell(choose(text, pair+' struck up a friendship at '+place+'.',
        'At '+place+', '+pair+' became friends.', 'A friendship began between '+pair+' at '+place+'.'),
        'They found plenty to talk about.', 'The conversation lasted a little longer than either expected.',
        'One story led to another.');
    }
    if ((event = text.match(/^(.+) (moved away after a poor|left to find work after a lean) harvest\.$/))) {
      const [, person, reason] = event;
      const work = reason.startsWith('left');
      const harvest = work?'lean':'poor';
      const departure = person+' '+(work
        ? choose('went in search of work elsewhere', 'took the road to look for work', 'left to find work')
        : choose('set out for a new home', 'left the village', 'moved away'));
      return line(choose('After a '+harvest+' harvest, '+departure+'.',
        'The harvest was '+harvest+', and '+departure+'.',
        departure+' after a '+harvest+' harvest.'));
    }
    const scenes = [
      [' marked Founding Day ', 'The ribbons wound tight, then came loose again.', 'Every turn of the dance plaited the colours a little closer.', 'For a while the lanes were quiet and the dancers had the village to themselves.'],
      [' laid a harvest feast ', 'Loaves went round the table, still warm.', 'Latecomers squeezed in on the benches.', 'There was barely a scrap left by the end.'],
      [' started a dance ', 'A few feet tapped out the measure.', 'The first pair made room for another.', 'Boots beat time on the ground.'],
      [' laid foundations for ', 'The lines of a new building could be traced in the earth.', 'Stone by stone the outline grew.', 'Next would come the frame.'],
      [' finished ', 'The tools were put away.', 'The day’s work was done.', 'The builders stood back to admire their work.'],
      [' moved into ', 'A new name to put to a familiar door.', 'It took a while to find a place for everything.', 'Neighbours came to the door to say welcome.'],
      [' on as an apprentice at ', 'There was much to learn by watching.', 'First came the names of the tools.', 'A second pair of hands went to work.'],
    ];
    const scene = scenes.find(([phrase])=>text.includes(phrase));
    return line(scene ? text+' '+choose(...scene.slice(1)) : text);
  }
  function note(v, text, subject = 0, site = null, other = 0) {
    const entry = [v.tick, text, subject, site, other];
    v.archive?.record(entry);
    v.news.unshift(entry);
    v.news.length = Math.min(24, v.news.length);
  }
  function roll(v) {
    v.rng = (Math.imul(1664525, v.rng) + 1013904223) >>> 0;
    return v.rng / 4294967296;
  }
  const pick = (v, a) => a[Math.floor(roll(v) * a.length)];
  function create(seed = land.firstSeed, kind = 0, revision) {
    const map = land.make(seed, kind, revision);
    const v = {
      map,
      tick: 0,
      rng: seed,
      next: 1,
      food: 55,
      stock: [3, 3],
      baskets: [],
      ride: null,
      news: [],
      graves: [],
      register: [],
      gathering: null,
      people: [],
      houses: {},
      built: map.sites.filter((s) => !s.required).map((s) => s.id),
      project: null,
    };
    const cottages = homes(v),
      families = cottages.map(() => Math.floor(roll(v) * last.length));
    const count=cottages.length;
    for (const ages of [[27,31,26,39,42,45,32,30],[23,35,55,48,67,21,73,32],[4,8,16,12,20,60,9,6]])
      for (const [i,home] of cottages.entries()) add(v,ages[i],home.id,families[i]);
    founders(v,count);
    const size=['four','five','six','seven','eight'][count-4];
    note(v, map.name + ' begins with '+size+' households and three fields.');
    tendHouses(v);
    // Two stones predate the village chronicle.
    for (const [child, f, age, trade] of [
      [count+3, 3, 79, map.wild],
      [count+Math.min(7,count), 37, 84, fields(v)[0].id],
    ]) {
      const p = person(v, child);
      p.parents.push(v.next);
      v.graves.push({
        id: v.next++,
        first: f,
        last: p.last,
        age,
        trade,
        home: p.home,
        trait: child % 3,
        parents: [],
        partner: 0,
        died: 0,
      });
    }
    employ(v);
    for (const p of v.people) {
      p.to = pick(v, [0, 0, p.home, p.job]);
      p.from = p.to;
      leave(v, p);
      // Start partway through the first round of trips.
      const offset = Math.floor(roll(v) * (p.arrive + 2));
      p.depart -= offset;
      p.arrive -= offset;
      p.until -= offset;
    }
    for (let i = 0; i <= count; i++) {
      const a = v.people[i],
        b = v.people[i + count];
      link(a, b, i === 1 ? -3 : 3);
      link(b, a, i === 1 ? -2 : 2);
    }
    plan(v);
    activities.reserve(v);
    return v;
  }
  function add(v, age, home, family) {
    const id = v.next++;
    let f = Math.floor(roll(v) * (v.people.length<43 ? first.indexOf('Abigail') : first.length));
    while (v.people.some((p) => p.first === f)) f = (f + 1) % first.length;
    const p = {
      id,
      first: f,
      last: family,
      age,
      span: 68 + Math.floor(roll(v) * 21),
      home,
      job: 0,
      trade: 0,
      partner: 0,
      parents: [],
      trait: Math.floor(roll(v) * 3),
      wish: 0,
      from: home,
      to: home,
      depart: v.tick,
      arrive: v.tick,
      until: v.tick + 4,
      links: [],
      withId: 0,
      meeting: 0,
    };
    p.span = Math.max(p.span, age + 2);
    v.people.push(p);
    return p;
  }
  function restoreMill(v) {
    if (!v.built.includes(v.map.newMill)) return;
    Object.assign(v.map.sites[v.map.oldMill],{type:'Granary',label:'Old Mill Granary'});
  }
  function moveMill(v) {
    const {oldMill,newMill}=v.map;
    restoreMill(v);
    for (const lesson of v.lessons||[]) if (lesson[0]===oldMill) lesson[0]=newMill;
    for (const pair of v.apprentices||[]) if (pair[2]===oldMill) pair[2]=newMill;
    // Preserve retired millers' and ancestors' trade before hiring a keeper.
    for (const p of [...v.people,...v.graves,...(v.register||[])]) {
      if (p.job===oldMill) p.job=newMill;
      if (p.trade===oldMill) p.trade=newMill;
    }
    note(v,'The miller moved east. The old tower became the Old Mill Granary.',0,oldMill);
  }
  function mentor(v,p) {
    const pair=v.apprentices?.find(([,id])=>id===p.id);
    return pair && person(v,pair[0]);
  }
  function apprentice(v,p) {
    const pair=v.apprentices?.find(([id])=>id===p.id);
    return pair && person(v,pair[1]);
  }
  function employ(v) {
    const work = buildings(v).filter((s) => s.type in trades);
    const adults = v.people.filter((p) => p.age >= 16 && p.age < 65);
    // The apprentice still helps on a farm. Resolve the promised post
    // before filling ordinary vacancies, including on a retirement day.
    v.apprentices=(v.apprentices||[]).filter(([teacher,pupil,job])=>{
      const a=person(v,teacher), b=person(v,pupil);
      if (!a || !b || a.job!==job || role(v,b)!=='Farmer') return false;
      if (a.age<65) return true;
      b.job=job;
      note(v,name(b)+' took over from '+name(a)+' on their retirement at '+v.map.sites[job].label+'.',b.id,job,a.id);
      return false;
    });
    for (const p of v.people) if (!adults.includes(p)) {
      p.job = 0;
      if (p.wish===workWish) p.wish=0;
    }
    // Keep specialists in their posts and fill vacancies from the farms.
    for (const s of work.filter((s) => s.type !== 'Field')) {
      if (adults.some((p) => p.job === s.id)) continue;
      const hire = adults.find((p) => !p.job) || adults.find(p=>role(v,p)==='Farmer' && !mentor(v,p));
      if (hire) hire.job = s.id;
    }
    const farms = fields(v);
    for (const p of adults) {
      if (!p.job)
        p.job = farms.reduce((a, b) =>
          adults.filter((q) => q.job === a.id).length <= adults.filter((q) => q.job === b.id).length
            ? a
            : b,
        ).id;
      p.trade = p.job;
    }
    for (const a of adults) {
      if (a.age<57 || role(v,a)==='Farmer' || apprentice(v,a)) continue;
      const candidates=adults.filter(p=>p.age<=36 && role(v,p)==='Farmer' && !mentor(v,p));
      const b=candidates.find(p=>p.parents.includes(a.id)) ||
        candidates.find(p=>a.links.some(([id,n])=>p.id===id && n>0)) || candidates[0];
      if (!b) continue;
      v.apprentices.push([a.id,b.id,a.job,v.tick]);
      note(v,name(a)+' took '+name(b)+' on as an apprentice at '+v.map.sites[a.job].label+'.',a.id,a.job,b.id);
    }
  }
  // A marker belongs to a direction, just like the feeling itself.
  // It must have been observed, never inferred from an old save.
  function rememberChange(v,a,b) {
    const edge=a.links[0], feeling=edge[1];
    if (edge[2]===-1 && feeling>=0) {
      note(v,name(a)+' put a long quarrel with '+name(b)+' behind them.',a.id,null,b.id);
      edge.pop();
    } else if (edge[2]===1 && feeling<=0) {
      note(v,name(a)+' drifted apart from a childhood friend, '+name(b)+'.',a.id,null,b.id);
      edge.pop();
    }
    if (feeling<=-4) edge[2]=-1;
    if (feeling>=3 && a.age<16 && b.age<16) edge[2]=1;
  }
  function link(a, b, delta) {
    const entry = a.links.find((l) => l[0] === b.id);
    if (entry) {
      entry[1] = Math.max(-6, Math.min(6, entry[1] + delta));
      a.links.splice(a.links.indexOf(entry), 1);
    }
    a.links.unshift(entry || [b.id, delta]);
    if (a.links.length > 5) {
      const weakest = Math.min(...a.links.slice(1).map((l) => Math.abs(l[1])));
      a.links.splice(
        a.links.findLastIndex((l) => Math.abs(l[1]) === weakest),
        1,
      );
    }
    return a.links[0][1];
  }
  // Guests finish their current walk before joining the group. Nothing teleports.
  const invited = (v, p) => v.gathering?.[4].includes(p.id) &&
    !(p.exit!=null && p.from===0 && p.to!==0 && p.depart>=v.gathering[3]-3);
  const attending = (v, p) => !p.withId && invited(v, p) && p.to === v.gathering[2] && p.arrive <= v.tick;
  function gather(v, kind, subject, site) {
    if (v.gathering) return;
    const festival=kind==='State visit' || kind==='Founding Day' || kind==='Mayoral election';
    const family = festival ? [] : kin(v, subject).map(([q]) => q.id);
    const guests = v.people.filter((q) => {
      if (q.age < (v.poll ? 18 : 3)) return false;
      if (kind !== 'Dancing with' || q === subject) return true;
      const affinity = q.links.find(([id]) => id === subject.id)?.[1] || 0;
      return affinity >= 0 && roll(v) < (affinity > 0 || q.trait === 0 ? 0.8 : 0.35);
    });
    const priority = (q) =>
      q === subject || q.id === subject.partner
        ? 3
        : family.includes(q.id)
          ? 2
          : q.home === subject.home || subject.links?.some(([id, n]) => q.id === id && n > 0)
            ? 1
            : 0;
    if (!festival) guests.sort(
      (a, b) =>
        priority(b) - priority(a) || v.map.routes[a.to][site].length - v.map.routes[b.to][site].length,
    );
    const marriage = kind === 'Celebrating the wedding of';
    const harvest=kind==='Feasting with';
    const party = festival ? guests : marriage ? guests.slice(0,48) : guests.slice(0, harvest ?
      Math.min(48,guests.length,Math.max(12,Math.floor(v.food*0.67))) : 6);
    const finish = v.tick + (v.poll ? pollLength : festival ? festivalLength : marriage ? 50 : harvest ? 34 : 23);
    const ids = party.map((p) => p.id);
    v.occasionStart = v.tick;
    v.gathering = [kind, festival ? 0 : subject.id, site, finish, ids];
    if (site===0) arrange(v,party);
    for (const p of party) {
      if (p.to===0) delete p.exit;
      if (p.arrive <= v.tick) {
        const q = person(v, p.withId);
        const finishChat=q && !playmate(v,p) ? talkWindow(p,q).end+2 : v.tick+1;
        if (q && finishChat<=v.tick+1) p.withId=q.withId=0;
        p.until = p.to === site ? finish : Math.max(v.tick+1,finishChat);
      } else p.until = p.to === site ? Math.max(finish,p.arrive+1) : p.arrive + 1;
    }
  }
  const pupil=p=>p.age>=6 && p.age<16;
  function recess(v,p,t=v.tick) {
    if (p.to!==v.map.school || !pupil(p) || !v.built.includes(p.to) ||
        p.until-p.arrive<12 || t<p.until-9 || t<p.arrive || t>=p.until) return;
    const pupils=v.people.filter(q=>q.to===p.to && pupil(q) && q.until===p.until && q.arrive<=t && q.until-q.arrive>=12);
    const n=pupils.length, i=pupils.indexOf(p);
    const f=Math.min(1,(t-p.until+9)/2.2,(p.until-t)/2.2);
    const phase=(t-p.until)*1.64+i*2*Math.PI/n;
    const s=v.map.sites[p.to];
    return {x:s.x+3.16+1.14*Math.sin(phase),z:s.z+1.85+0.91*Math.cos(phase),
      angle:Math.atan2(1.14*Math.cos(phase),-0.91*Math.sin(phase)),f,
      label:n>1 ? 'Playing chase in the schoolyard' : 'Running in the schoolyard'};
  }
  function yardDuty(v,t) {
    const present=v.people.filter(q=>q.to===v.map.school && pupil(q) && q.arrive<=t && t<q.until);
    return present.length>0 && present.every(q=>recess(v,q,t));
  }
  function lesson(v,p,t=v.tick) {
    if (p.to!==v.map.school || t<p.arrive || !v.built.includes(p.to)) return;
    const play=recess(v,p,t);
    if (play) return play.label;
    if (p.job===p.to) return yardDuty(v,t)
      ? 'Watching the children at play' : 'Teaching letters and numbers';
    if (pupil(p)) return v.people.some(q=>q.job===p.to && q.to===p.to && q.arrive<=t)
      ? 'Learning letters and numbers' : 'Practising letters';
  }
  // Allow time to turn or sit, exchange two lines and stand again.
  // The later arrival anchors the conversation across saves and invitations.
  function talkWindow(a,b) {
    const atTable=a.stool!=null || b.stool!=null;
    const start=Math.max(a.arrive,b.arrive)+(atTable ? 2 : 1);
    return {start,end:start+(atTable ? 6 : 7)};
  }
  function speaking(v,p) {
    const q=person(v,p.withId);
    if (!q || q.withId!==p.id || q.to!==p.to || playmate(v,p)) return false;
    const {start,end}=talkWindow(p,q);
    return v.tick>=start && v.tick<end;
  }
  // Only dancers who reached the green can carry the custom forward.
  // Keep one thread per village. Its future depends on the village seed.
  function rememberDance(v) {
    const [,id,,,ids]=v.gathering, host=person(v,id);
    const guests=ids.map(i=>person(v,i)).filter(p=>p && p!==host && attending(v,p) && p.arrive<=v.tick-2);
    const origin=v.revival && v.tradition;
    delete v.tradition;
    if (!host || !attending(v,host)) return;
    for (const guest of guests)
      note(v,name(guest)+' joined '+name(host)+' for a dance on the '+v.map.sites[0].label+'.',guest.id,0,host.id);
    const draw=land.random(v.map.seed ^ Math.imul(v.tick,7919) ^ id);
    if (guests.length<2 || draw()>(origin?0.72:0.65)) return;
    const heir=guests[Math.floor(draw()*guests.length)];
    v.tradition=[origin?origin[0]:seasonAt(v.occasionStart),yearAt(v.tick)+1+Math.floor(draw()*3),
      origin?origin[2]:id,heir.id,origin?origin[4]:yearAt(v.occasionStart)];
  }
  function reviveDance(v) {
    const [season,year,starter,id,began]=v.tradition;
    const elapsed=v.tick-((year-1)*yearLength+season*quarter);
    if (elapsed<0) return;
    const host=person(v,id);
    if (!host || elapsed>quarter-23) { delete v.tradition; return; }
    if (v.gathering || untilElection(v.tick)<24 || host.withId || host.arrive>v.tick || host.to!==0) return;
    gather(v,'Dancing with',host,0);
    v.revival=true;
    const first=recorded(v,starter);
    note(v,name(host)+' revived the '+seasons[season].toLowerCase()+' dance '+
      (first?'begun by '+name(first):'first held')+' in Year '+began+' on the '+v.map.sites[0].label+'.',id,0,starter);
  }
  function meet(v, a) {
    if (lesson(v,a) || repairing(v,a) || swim(v,a) || activities.booked(v,a)) return;
    if (invited(v, a) || netTrip(v,a) || graveAt(v, a.to)) return;
    if (a.wish === 5 && a.to === 0 && !v.gathering && !v.tradition && untilElection(v.tick)>23 && roll(v) < 0.8) {
      gather(v, 'Dancing with', a, 0);
      note(v, 'At your suggestion, '+name(a) + ' started a dance at the '+v.map.sites[0].label+'.', a.id, 0);
      return;
    }
    const child = a.to===0 && a.age<16 && !v.gathering;
    const b = (child && v.people.find(p=>p!==a && p.age>=3 && p.age<16 && !p.withId &&
      p.to===0 && p.arrive<=v.tick && p.until>v.tick)) || v.people.find(
      (p) =>
        p.age >= 3 &&
        !invited(v, p) && !netTrip(v,p) && !lesson(v,p) &&
        !swim(v,p) && !repairing(v,p) && !activities.booked(v,p) && !threshold(v, p, v.tick)?.inside &&
        p !== a &&
        p.to === a.to && activities.company(v,a,p) &&
        p.arrive <= v.tick &&
        p.until > v.tick &&
        !p.withId,
    );
    if (!b) return;
    const council=atHall(v,a) && (a.id===v.mayor || b.id===v.mayor) && a.age>=16 && b.age>=16;
    const working =
      a.age >= 16 &&
      b.age >= 16 &&
      !!a.to &&
      (a.to === v.project?.id || a.to === a.job || a.to === b.job);
    const feeling = a.links.find((l) => l[0] === b.id)?.[1] || 0;
    const clash = roll(v) < (activities.hasBench(v,a.to) ? 0.035 : feeling < 0 ? 0.6 : a.trait === b.trait ? 0.09 : 0.21);
    const change = clash ? -2 : 1;
    const affinity = link(a, b, change);
    link(b, a, clash ? -1 : 1);
    rememberChange(v,a,b);
    rememberChange(v,b,a);
    a.withId = b.id;
    b.withId = a.id;
    a.meeting = b.meeting = clash ? 2 : working ? 1 : 0;
    if (playmate(v,a)) a.until=b.until=v.tick+7;
    else {
      const leaveAfter=talkWindow(a,b).end+2;
      a.until=Math.max(a.until,leaveAfter);
      b.until=Math.max(b.until,leaveAfter);
    }
    if (council && !clash) {
      const [mayor,guest]=a.id===v.mayor?[a,b]:[b,a];
      note(v,'Mayor '+name(mayor)+' and '+name(guest)+' '+hallSession(v)[5]+' at the Town hall.',mayor.id,v.map.hall,guest.id);
    }
    if (working && !clash) v.food = Math.min(150, v.food + 0.135);
    if (
      !v.gathering &&
      !clash &&
      affinity >= 2 &&
      b.links[0][1] >= 2 &&
      canMarry(v, a, b) &&
      roll(v) < 0.65
    ) {
      marry(v,a,b);
      return;
    }
    if ((affinity === 3 || affinity === -3 || affinity === -4) && roll(v) < 0.28)
      note(
        v,
        first[a.first] +
          (clash ? ' fell out with ' : ' made friends with ') +
          first[b.first] +
          ' at ' +
          place(v, a).label +
          '.',
        a.id,
        a.to,
        b.id,
      );
  }
  // Twelve lanes lead away from the green. Two neighbours can travel
  // abreast, with the next pair waiting a little further back.
  function wayOut(v,slot) {
    const lane=Math.floor(slot/4);
    const gate=v.map.exits[lane][0].path[0];
    const a=bearing(gate)+(slot%2?0.073:-0.073)+0.022*Math.sin(slot*1.71);
    const radius=Math.min(4.1,Math.hypot(gate.x,gate.z))-(slot%4>=2?0.81:0.14)+Math.cos(slot*4.1)*0.09;
    return {x:radius*Math.sin(a), z:radius*Math.cos(a),lane};
  }
  function journey(v,p) {
    if (v.ride?.[0]===p.id) {
      const trip=land.bridleways(v.map).routes.get(v.ride[1]);
      // Older snapshots may contain an outing to a now inaccessible gate.
      if (trip) return p.to===v.map.stables ? trip.back : trip.out;
    }
    if (p.exit==null || p.from!==0 || p.to===0) return v.map.routes[p.from][p.to];
    const start=wayOut(v,p.exit);
    const route=v.map.exits[start.lane][p.to];
    const gate=route.path[0];
    return {path:[start,...route.path],length:route.length+Math.hypot(start.x-gate.x,start.z-gate.z)};
  }
  // Derive company from the journeys already in a save. Two paths can
  // coincide for several streets even when neither endpoint is shared.
  // Match directed edges, so a crossing or a parallel lane doesn't count.
  const wideRoads=new WeakMap(), walkingPairs=new WeakMap();
  function sharedWalks(v) {
    const known=walkingPairs.get(v);
    if (known?.tick===v.tick) return known.pairs;
    let roads=wideRoads.get(v.map);
    if (!roads) {
      roads=new Map(v.map.points.map(p=>[p,new Set()]));
      for (const [i,j,width] of v.map.edges) {
        if (!i || !j || width<0.9) continue; // green, private paths and gates
        const a=v.map.points[i], b=v.map.points[j];
        roads.get(a).add(b); roads.get(b).add(a);
      }
      wideRoads.set(v.map,roads);
    }
    const pairs=new Map(), walkers=[], choices=[];
    for (const p of v.people) {
      if (p.age<12 || p.withId || p.depart>v.tick || p.arrive<=v.tick ||
          mounted(v,p) || attending(v,p)) continue;
      const {path,length}=journey(v,p), pace=length/(p.arrive-p.depart);
      if (!pace || pace>1.7) continue;
      // Times at junctions let us recognise companions on either side
      // of a bend, and keep the same match as they round it.
      const at=[p.depart];
      let i=0;
      for (let k=1;k<path.length;k++) {
        const a=path[k-1], b=path[k];
        at.push(at[k-1]+Math.hypot(b.x-a.x,b.z-a.z)/pace);
        if (at[k]<=v.tick) i=k;
      }
      if (!roads.get(path[i])?.has(path[i+1])) continue;
      for (const w of walkers) {
        const j=w.path.indexOf(path[i]);
        if (j<0 || w.path[j+1]!==path[i+1]) continue;
        let lo=i, hi=i+1;
        while (lo>0 && path[lo-1]===w.path[j+lo-i-1] && roads.get(path[lo]).has(path[lo-1])) lo--;
        while (hi+1<path.length && path[hi+1]===w.path[j+hi-i+1] && roads.get(path[hi]).has(path[hi+1])) hi++;
        const enter=w.at[j+lo-i], leave=w.at[j+hi-i];
        const start=Math.max(at[lo],enter), end=Math.min(at[hi],leave);
        const gap=Math.max(Math.abs(at[lo]-enter),Math.abs(at[hi]-leave));
        if (gap>1.2 || end-start<6 || v.tick<start || v.tick>=end) continue;
        const q=w.p;
        const bond=(a,b)=>a.links.find(([id])=>id===b.id)?.[1] || 0;
        const a=bond(p,q), b=bond(q,p);
        if (a<0 || b<0) continue;
        choices.push({p,q,start,end,gap,lead:at[lo]-enter,tail:at[hi]-leave,close:p.partner===q.id ? 10 : a+b});
      }
      walkers.push({p,path,at});
    }
    // Prefer earlier encounters, then familiar faces and a closer stride.
    choices.sort((a,b)=>a.start-b.start || b.close-a.close || a.gap-b.gap || a.p.id-b.p.id);
    for (const {p,q,start,end,lead,tail} of choices) {
      if (pairs.has(p.id) || pairs.has(q.id)) continue;
      const side=p.id%7>=q.id%7 ? 1 : -1;
      pairs.set(p.id,{other:q,side,start,end,lead,tail});
      pairs.set(q.id,{other:p,side:-side,start,end,lead:-lead,tail:-tail});
    }
    walkingPairs.set(v,{tick:v.tick,pairs});
    return pairs;
  }
  const laneTalk=[
    [
      ['Hear that cuckoo?', 'First one I’ve heard this spring.'],
      ['The swallows are back.', 'One’s been eyeing our eaves.'],
      ['There’s blossom in your hair.', 'Leave it there a while.'],
      ['Mind that patch of mud.', 'Too late for this shoe.'],
      ['A lamb got through the hedge.', 'Did the rest follow?'],
    ],[
      ['Smell the new hay?', 'They’ve been cutting since dawn.'],
      ['Shall we take the shady way?', 'Aye, my feet are hot.'],
      ['The bees are thick in the clover.', 'Best keep our shoes on.'],
      ['I’ve a pocketful of cherries.', 'I’ll take the split ones.'],
      ['How long till the barley’s ready?', 'Watch for the heads to bow.'],
    ],[
      ['The blackberries are ripe.', 'Leave a few for the birds!'],
      ['I found a great fat hazelnut.', 'Before the squirrels did?'],
      ['My apples are keeping well.', 'Mine are all in pies.'],
      ['Hear the geese overhead?', 'Winter on the way.'],
      ['Look at that red leaf.', 'Keep it for a dull day.'],
    ],[
      ['Cold enough for mittens.', 'I’ve two pairs on!'],
      ['The days are short now.', 'Good long evenings for stories.'],
      ['Can you feel your toes?', 'Only the little ones.'],
      ['There’s a robin on the path.', 'It knows I carry crumbs.'],
      ['I’ve been mending stockings.', 'I’ve been wearing holes in mine.'],
    ],
  ];
  // Choose once per meeting from the same inputs on either side of the
  // conversation. Reading a card must never advance the village clock or RNG.
  function laneConversation(v,a,b,start) {
    const draw=land.random(v.map.seed ^ Math.imul(start,2654435761) ^ Math.imul(a.id,17389) ^ b.id);
    const pick=rows=>rows[Math.floor(draw()*rows.length)];
    const together=([,x,y,t])=>t<=start && ((x===a.id && y===b.id) || (x===b.id && y===a.id));
    const bench=v.benchVisits?.find(together), lesson=v.lessons?.find(together);
    if ((bench || lesson) && draw()<0.8) {
      if (bench && (!lesson || draw()<0.5)) {
        const label=v.map.sites[bench[0]].label.toLowerCase();
        const where=label==='standing stones'?'the standing stones':label;
        return pick([
          ['Remember the bench by '+where+'?', 'I could have sat there all day.'],
          ['We sat by '+where+' in '+seasons[seasonAt(bench[3])].toLowerCase()+'.', 'We should go back sometime.'],
        ]);
      }
      const surface=activities.surfaces[v.map.sites[lesson[0]].type];
      return a.id===lesson[1]
        ? ['Remember our lesson at the '+surface+'?', 'I still do it the way you showed me.']
        : ['You taught me at the '+surface+'.', 'One day you’ll teach someone else.'];
    }
    const mood=draw();
    if (mood<0.12) return [];
    if (mood<0.45) {
      if (a.partner===b.id) return ['I’ll wait up for you.', 'Leave a little fire in the hearth.'];
      if (a.home===b.home) return ['Did you latch the door?', 'I went back twice to make sure.'];
      if (a.to===b.to) return ['Going my way?', 'All the way to '+v.map.sites[a.to].label+'.'];
      if (a.links.some(([id,n])=>id===b.id && n>=3))
        return ['I was hoping I’d see you.', 'I’ve been saving you a story.'];
      return pick([
        [
          ['Who else have you seen today?', 'Give me till the bend to count.'],
          ['Can you keep a secret?', 'I can try.'],
          ['Come for supper sometime.', 'I’ll bring a loaf.'],
        ],[
          ['How far are you going?', 'I’ll walk with you to the turning.'],
          ['I could use another pair of hands.', 'You can borrow mine.'],
          ['A good day to mend a gate.', 'I’ve a spare hinge somewhere.'],
        ],[
          ['Ever count your steps?', 'Only till I meet someone.'],
          ['Listen to the wind in the grass.', 'Like a whisper, isn’t it?'],
          ['I like this stretch of road.', 'So do I.'],
        ],
      ][a.trait]);
    }
    return pick(laneTalk[seasonAt(start)]);
  }
  function stroll(v,p) {
    if (p.arrive<=v.tick) return;
    const pair=sharedWalks(v).get(p.id);
    if (!pair || v.tick<pair.start+0.6 || v.tick>=pair.end-0.6) return;
    const start=Math.max(0,Math.floor(pair.start));
    const other=pair.other;
    const lines=p.id<other.id ? laneConversation(v,p,other,start) : laneConversation(v,other,p,start);
    return {other,lines};
  }
  function disperse(v) {
    const layout=green(v);
    const open=Array.from({length:48},(_,slot)=>({slot,...wayOut(v,slot)}));
    const used=new Map();
    for (const [i,id] of v.gathering[4].entries()) {
      const p=person(v,id);
      if (!p || !attending(v,p)) continue;
      const seat=layout.tables.length ? chairAt(layout,i) : position(v,p,v.tick);
      const aim=layout.tables.length ? {x:Math.sign(seat.x)*2.21,z:seat.z} : seat;
      const cost=q=>Math.hypot(aim.x-q.x,aim.z-q.z)+0.39*(used.get(q.lane)||0);
      // A town-wide celebration uses the same exit lanes in several
      // waves. Earlier guests have moved on before the next pair leaves.
      if (!open.length) for(let slot=0;slot<48;slot++) open.push({slot,...wayOut(v,slot)});
      open.sort((a,b)=>cost(a)-cost(b));
      const q=open.shift(), count=used.get(q.lane)||0;
      used.set(q.lane,count+1);
      p.exit=q.slot;
      p.until=v.gathering[3]-3+count+(q.lane%3)+(p.id%2);
    }
  }
  function leave(v, p) {
    delete p.stool;
    if (p.to!==0) delete p.exit;
    const other = person(v, p.withId);
    if (other?.withId === p.id) other.withId = 0;
    p.withId = 0;
    const preference = p.wish && p.wish!==workWish ? p.wish : p.trait+1;
    const choices = [0, p.home, p.job, p.job];
    if (p.age >= 16 && p.age < 65 && v.built.includes(v.map.stables) && !v.ride && (v.tick+p.id)%4 === 0)
      choices.push(v.map.stables);
    if (p.to === p.job && role(v, p) === 'Farmer') choices.push(0, 0);
    if (v.tick > 0 && (v.tick+p.id)%19 === 0) choices.push(v.map.church);
    if (preference!==6 && v.tick > 0 && seasonAt(v.tick) !== 3 && (v.tick + p.id)%9 === 0)
      choices.push(v.map.walks[(p.id + yearAt(v.tick)) % 2]);
    const hall=v.map.hall, open=v.built.includes(hall);
    const mayor=open && person(v,v.mayor);
    if (open && p.age>=16 && p!==mayor && ((v.tick+p.id)%17===0 ||
        (mayor?.to===hall && (p.id+yearAt(v.tick))%5===0))) choices.push(hall,hall);
    const tutor=mentor(v,p);
    if (tutor) {
      choices.push(tutor.job,tutor.job);
      if (tutor.to===tutor.job) choices.push(tutor.job,tutor.job);
    }
    activities.suggest(v,p,choices);
    const biasStart=choices.length;
    if (preference === 6) choices.push(...v.map.walks,...v.map.walks,...v.map.walks);
    else if (preference === 1) {
      const friend = person(v, p.links.find((l) => l[1] >= 2)?.[0]);
      choices.push(
        0,
        friend && !graveAt(v, friend.to) ? friend.to : 0,
        friend?.home ?? v.map.sites.find((s) => s.type === 'The Stag Inn').id,
      );
    } else if (preference === 2) choices.push(p.job, p.job, p.job);
    else if (preference === 4) choices.push(v.map.fishing, v.map.fishing, v.map.fishing);
    else if (preference === 5) choices.push(0, 0, 0);
    else choices.push(p.home, p.home, v.map.wild);
    const biasEnd=choices.length;
    if (p.age>=18 && preference!==3) {
      const nearest=buildings(v).filter(s=>s.type==='The Stag Inn').sort((a,b)=>
        v.map.routes[p.home][a.id].length-v.map.routes[p.home][b.id].length)[0];
      if (p.job!==nearest.id) choices.push(nearest.id);
    }
    if (v.project && p.age >= 16 && p.age < 65 && preference !== 3) choices.push(v.project.id);
    p.from = p.to;
    const destinations = choices.map((_,i)=>i).filter(i=>choices[i]!==p.from);
    const avoid = p.links.filter((l) => l[1] < -1).map((l) => person(v, l[0])?.to);
    const preferred = destinations.filter(i=>choices[i]===p.home || choices[i]===p.job || !avoid.includes(choices[i]));
    const choice=pick(v, preferred.length ? preferred : destinations);
    p.to=choices[choice];
    const ancestor = ancestors(v, p)
      .map((id) => relative(v, id))
      .find((q) => q?.died != null && stone(v,q)!=null && stone(v, q) !== p.from);
    const visiting=ancestor && roll(v)<0.045;
    if (visiting) p.to = stone(v, ancestor);
    const office=p===mayor && p.from!==hall && !visiting &&
      (v.tick+quarter*yearAt(v.tick))%(2*quarter)<36;
    if (office) p.to=hall;
    const repair=p.age>=16 && p.age<65 && !visiting && !office && v.repairs?.find(
      ([id])=>id!==p.from && v.people.filter(q=>q.to===id && q.age>=16).length<2);
    if (repair) p.to=repair[0];
    if (!p.wish && !repair && !office && !visiting && seasonAt(v.tick)===1 && p.age>=16 &&
        p.age<65 && !hasRod(v,p) && p.from!==v.map.fishing && !p.intent) {
      const water=v.map.fishing;
      const arrival=v.tick+Math.ceil(v.map.routes[p.from][water].length/1.1);
      const sky=forecast(v,arrival);
      if (sky.hot && sky.active && arrival+7<sky.end &&
          v.people.filter(q=>q.to===water && !hasRod(v,q)).length<3) p.to=water;
    }
    // Spring lessons leave time for the longer walk from the high street.
    const school=v.map.school;
    const term=v.tick%yearLength<quarter && v.built.includes(school) && (p.job===school || pupil(p));
    if (term && p.from!==school) p.to=school;
    const deliveryDue=v.baskets.some(([id])=>id===p.id);
    const expected=invited(v,p) && !(p.exit!=null && p.from===0);
    if (deliveryDue) p.to=p.home;
    if (expected) p.to=v.gathering[2];
    // A single saddle horse can be out on loan. Its rider brings it back
    // before accepting another errand, even if a celebration has started.
    if (v.ride?.[0] === p.id) {
      p.to = v.map.stables;
    } else if (p.join && p.join===tutor?.id && p.from!==tutor.job && !deliveryDue && !expected) {
      p.to=tutor.job;
    } else if (p.wish===workWish && p.job && p.from!==p.job && !deliveryDue && !expected) {
      // A single visit after the current errand. Use the ordinary route,
      // arrival and work timers, then let the villager choose freely again.
      p.to=p.job;
      p.intent=workWish;
      p.wish=0;
    } else if (!v.ride && p.from === v.map.stables && v.built.includes(p.from) &&
        p.age >= 16 && p.job !== p.from && !invited(v,p) && !deliveryDue) {
      const routes=land.bridleways(v.map).routes;
      const stops=buildings(v).filter(s => routes.has(s.id));
      if (stops.length) {
        p.to = pick(v,stops).id;
        v.ride = [p.id, p.to];
      }
    }
    p.depart = v.tick;
    const riding=v.ride?.[0]===p.id;
    if (!p.join && p.wish && p.wish!==workWish && p.wish!==5 && p.wish!==p.trait+1 && !p.intent &&
        choice>=biasStart && choice<biasEnd && !office && !repair && !visiting && !expected && !deliveryDue && !riding &&
        !(term && p.from!==school)) p.intent=p.wish;
    const length=journey(v,p).length;
    const hurry=(wedding(v) || v.poll || reception(v) || founding(v) || v.gathering?.[0]==='Dancing with') && p.age>=6 && p.age<65 && length>4 &&
      ((p.to===0 && expected) || (p.from===0 && p.exit!=null));
    p.arrive=v.tick+(riding?4:0)+Math.max(1,Math.ceil(length/(riding ? 2.15 : hurry ? 2.2 : 1.1)));
    p.until = p.arrive + 6 + Math.floor(roll(v) * 6);
    if (p.to===v.map.fishing && !hasRod(v,p) && forecast(v,p.arrive).hot) p.until+=4;
    if (p.to === v.map.fishing && p.job === p.to && (p.arrive+p.id)%3 !== 0) p.until += 10;
    if (term && p.to===school) p.until=Math.max(p.arrive+6,v.tick-v.tick%yearLength+quarter+26);
    if (p.join && tutor?.job===p.to) {
      p.until=Math.max(p.until,p.arrive+12);
      tutor.until=Math.max(tutor.until,p.until);
    }
    if (repair && p.to===repair[0]) p.until+=8;
    if (p.to===hall && open && p===mayor) p.until+=12;
    if (place(v,p).type === 'Landmark' || place(v,p).type==='Wayside') p.until += 4;
    if (p.job === p.to && place(v, p).type === 'Field') p.until += 5;
    if (invited(v, p) && p.to === v.gathering[2]) p.until = Math.max(p.arrive + 1, v.gathering[3]);
  }
  const buildSteps=['Laying foundations','Setting the sills','Raising posts','Fitting braces',
    'Joining wall plates','Filling the walls','Lifting rafters','Fixing the ridge','Laying the roof','Finishing the eaves'];
  function construction(v) {
    if (!v.project) return;
    const {id,work}=v.project, site=v.map.sites[id];
    const step=Math.floor(work*buildSteps.length/buildWork);
    const plot=v.map.footprints.find(b=>b.id===id);
    const field=site.type==='Field', paddock=field || site.type==='Pasture';
    const w=field?2.55:plot?.rx??1.61, d=field?2.42:plot?.rz??(paddock?0.7:1.39);
    const label=paddock ? (step<4?'Marking the boundary':step<8?'Setting fence posts':'Hanging rails') : buildSteps[step];
    return {step,w,d,paddock,label};
  }
  const builders=v=>v.project?v.people.filter(
    p=>p.arrive<=v.tick && p.to===v.project.id && p.age>=16 && p.age<65):[];
  function workSpot(v,site,crew,p,t) {
    const i=crew.indexOf(p);
    if (i<0 || p.withId) return;
    const {d,w}=site;
    const across=Math.max(2,Math.floor(w*2/0.6)), n=i%across;
    const u=(n%2?-1:1)*(0.31+0.6*Math.floor(n/2));
    const spot=land.box(v.map.sites[p.to],0,0,u,d+0.48+Math.floor(i/across)*0.56);
    const f=ease(Math.min(t-p.arrive,p.until-t)/1.2);
    return {...spot,f,angle:v.map.sites[p.to].angle+Math.PI};
  }
  function startProject(v,site) {
    v.project = { id: site.id, work: 0 };
    note(v, 'The neighbours laid foundations for ' + site.label + '.', 0, site.id);
  }
  function hallDue(v) {
    return !v.project && v.people.length+2>=v.map.sites[v.map.hall].required && !v.built.includes(v.map.hall);
  }
  function millDue(v) {
    return !v.project && v.people.length+2>=v.map.sites[v.map.newMill].required && !v.built.includes(v.map.newMill);
  }
  function plan(v) {
    if (millDue(v)) return startProject(v,v.map.sites[v.map.newMill]);
    if (hallDue(v))
      return startProject(v,v.map.sites[v.map.hall]);
    if (v.project || v.food < 12) return;
    const site = v.map.sites
      .filter((s) => !v.built.includes(s.id) && s.required <= v.people.length + 2 &&
        (!s.earliest || (yearAt(v.tick)>=s.earliest && v.food>=35 &&
          (s.terrace===1 || v.built.includes(v.map.terracePlots[0])))))
      .sort((a, b) => a.required - b.required)[0];
    if (site) startProject(v,site);
  }
  function depart(v, p, reason) {
    v.baskets = v.baskets.filter(([id]) => id !== p.id);
    if (v.ride?.[0] === p.id) v.ride = null;
    v.people.splice(v.people.indexOf(p), 1);
    for (const q of v.people) {
      q.links = q.links.filter((l) => l[0] !== p.id);
      if (q.withId === p.id) q.withId = 0;
      if (q.partner === p.id) q.partner = 0;
    }
    if (v.gathering?.[1]===p.id || (wedding(v) && p.partner===v.gathering[1])) {
      v.gathering=null;
      delete v.revival;
      delete v.occasionStart;
    }
    if (v.mayor===p.id) delete v.mayor;
    const { id, first, last, home, age, trade, trait, partner, parents } = p;
    const record = { id, first, last, home, age, trade, trait, partner, parents };
    if (p.adopted) record.adopted=true;
    if (p.age >= p.span) {
      const memorial = { ...record, died: v.tick };
      v.archive?.remember(memorial);
      if (v.graves.length === 12) {
        v.built.push(v.map.annex,...v.map.gravePlots.slice(12));
        note(v, 'The parish opened the South churchyard beyond St Anne’s.',0,v.map.annex);
      }
      if (v.graves.length < v.map.gravePlots.length) v.graves.push(memorial);
      else {
        const oldest = v.graves.slice().sort((a, b) => a.died - b.died);
        const free = oldest.find((g) => !v.people.some((q) => q.to === stone(v, g))) || oldest[0];
        v.graves[v.graves.indexOf(free)] = memorial;
        // A reused plot needn't sever a living family's ancestry. Keep a
        // bounded parish register, retaining parents before distant branches.
        const records=[free,...v.register];
        const needed=new Set(v.people.flatMap(p=>p.parents));
        const byId=new Map([...v.graves,...records].map(g=>[g.id,g]));
        for (const id of needed) for (const parent of byId.get(id)?.parents||[]) needed.add(parent);
        v.register=records.filter(g=>needed.has(g.id)).slice(0,registerLimit);
      }
      const yard=v.graves.indexOf(memorial)<12 ? v.map.yard : v.map.annex;
      note(v, name(p) + reason + ' Laid to rest in the ' + v.map.sites[yard].label + '.', p.id, yard);
      gather(v, 'Remembering', p, stone(v, memorial));
    } else {
      v.archive?.remember({ ...record, left: v.tick });
      note(v, name(p) + reason, p.id, p.home);
    }
  }
  // A separate yearly draw makes the weather identical after sharing,
  // without changing the sequence of social encounters.
  function weather(v,t=v.tick) {
    const draw=land.random(v.map.seed ^ Math.imul(yearAt(t), 0x9e3779b1));
    const warmth=draw()*2-1, cold=draw()*2-1;
    const summer=warmth>0.42?'Warm summer':warmth< -0.42?'Cool summer':'Mild summer';
    const winter=cold>0.42?'Hard winter':cold< -0.42?'Soft winter':'Ordinary winter';
    return {warmth,cold,summer,winter};
  }
  // A separate draw for each quarter keeps forecasts independent of people's choices.
  function forecast(v,t=v.tick) {
    const q=Math.floor(t/quarter), season=q%4;
    const draw=land.random(v.map.seed ^ Math.imul(q+1,1640531527) ^ Math.imul(v.map.kind,10949));
    const {warmth,cold}=weather(v,t);
    const extreme=q>=4 && draw()<0.036;
    const hot=season===1 && (extreme || warmth>0.28);
    const snow=season===3 && (extreme || cold> -0.48);
    const storm=!hot && !snow && (extreme || draw()<0.12);
    const wet=storm || (!hot && !snow && draw()<0.51);
    const start=q*quarter+8+Math.floor(draw()*17);
    const end=start+(hot||snow ? 40 : storm?29:22);
    const active=(hot||snow||wet) && t>=start && t<end;
    const strength=active?Math.min(1,(t-start)/4,(end-t)/4):0;
    const title=hot?(extreme?'Heatwave':'Hot spell'):snow?(extreme?'Blizzard':'Snowfall'):
      storm?(extreme?'Great storm':'Storm'):'Rain';
    return {start,end,active,extreme,hot,snow,wet,storm,strength,title};
  }
  const damage=(v,id)=>v.repairs?.find(r=>r[0]===id);
  function repairing(v,p) {
    return p.age>=16 && !p.withId && p.arrive<=v.tick && !invited(v,p) && damage(v,p.to);
  }
  function weatherWork(v) {
    const sky=forecast(v);
    if (sky.extreme && v.tick===sky.end) {
      const choose=items=>items[(v.tick+v.map.seed)%items.length];
      const cause=sky.hot?'The heatwave split the shutters at ':sky.snow?'A blizzard loosened the eaves at ':'A great storm stripped tiles from ';
      for (const s of [choose(homes(v).filter(h=>!h.terrace)),choose(fields(v))]) {
        if (!s || damage(v,s.id)) continue;
        (v.repairs??=[]).push([s.id,0]);
        note(v,s.type==='Field'?'The '+sky.title.toLowerCase()+' damaged the fence at '+s.label+'.':cause+s.label+'.',0,s.id);
      }
    }
    if (!v.repairs?.length) return;
    for(const job of v.repairs) {
      const [maker,helper]=activities.crew(v,job);
      if (!maker) continue;
      if ((job[1]+=helper ? 3 : 1)>=14) {
        const s=v.map.sites[job[0]];
        if (helper) {
          link(maker,helper,1); link(helper,maker,1);
          rememberChange(v,maker,helper); rememberChange(v,helper,maker);
        }
        note(v,name(maker)+(helper?' and '+name(helper):'')+' helped mend the '+
          (s.type==='Field'?'fence':'house')+' at '+s.label+'.',maker.id,s.id,helper?.id);
      }
    }
    v.repairs=v.repairs.filter(job=>job[1]<14);
  }
  const waiting=(v,p)=>v.expecting?.find(([a,b])=>a===p.id || b===p.id);
  function pregnancy(v,p,t=v.tick) {
    if (masculine(p)) return 0;
    const pair=waiting(v,p);
    if (!pair || !masculine(person(v,p.partner))) return 0;
    return Math.max(0,Math.min(1,1-(pair[2]-t)/(3*quarter)));
  }
  function reserved(v,id) {
    return v.expecting?.filter(([a])=>person(v,a)?.home===id).length || 0;
  }
  function welcome(v) {
    if(!v.expecting?.length) return;
    v.expecting=v.expecting.filter(([a,b,due])=>{
      if(v.tick<due) return true;
      const parent=person(v,a), partner=person(v,b);
      const p=add(v,0,parent.home,parent.last);
      p.parents=[a,b];
      if (masculine(parent)===masculine(partner)) p.adopted=true;
      gather(v,'Welcoming',p,p.home);
      const phrase=p.adopted?' joined the family by adoption at ':' was born at ';
      note(v,name(p)+phrase+v.map.sites[p.home].label+'.',p.id,p.home);
      return false;
    });
  }
  function carrier(v,child) {
    if (child.age!==0) return;
    return child.parents.map(id=>person(v,id)).find(p=>p && p.home===child.home &&
      p.from===p.home && (p.to===0 || p.to===v.map.church || v.map.walks.includes(p.to)) &&
      !invited(v,p) && !p.withId && !v.baskets.some(([id])=>id===p.id) &&
      !v.gathering && delivery(v,p)==null && !mounted(v,p));
  }
  function season(v) {
    const count = v.people.length;
    const supply = yieldOf(v);
    const farmers = v.people.filter((p) => role(v, p) === 'Farmer').length;
    const productivity = Math.min(1, 0.64 + farmers * 0.04);
    const {warmth,cold}=weather(v);
    const season=seasonAt(v.tick);
    const harvest = supply * productivity * (0.65 + roll(v) * 0.5) *
      [0.9, 1.08+0.08*warmth, 1.7+0.19*warmth, 0.32-0.08*cold][season];
    const preserved=homes(v).filter(s=>vacancy(v,s)==='Grain store').length+Number(v.built.includes(v.map.newMill));
    const provisions=count*(season===3 ? 1+0.12*cold : 1)-Math.min(2,preserved);
    v.food = Math.min(150, Math.max(0, v.food + harvest - provisions));
    if (season===3 && Math.abs(cold)>0.52)
      note(v,cold>0 ? 'A hard winter drew deep on the stores.' : 'A soft winter spared the grain stores.');
    if (season===1 && Math.abs(warmth)>0.52)
      note(v,warmth>0 ? 'A warm summer ripened the grain early.' : 'A cool summer slowed the ripening grain.');
    if (seasonAt(v.tick) === 2) {
      const outcome = harvest < supply * 1.14 ? 'lean' : harvest < supply * 1.55 ? 'fair' : 'plentiful';
      note(v, 'The ' + outcome + ' harvest brought ' + Math.round(harvest) +
        ' food from ' + fields(v).length + ' fields.');
    }
    if (seasonAt(v.tick) === 2 && yearAt(v.tick) % 3 === 1 && !v.gathering && v.food > count + 8) {
      const host = v.people.find(p => role(v, p) === 'Innkeeper') ||
        v.people.find(p => role(v, p) === 'Farmer');
      if (host) {
        gather(v, 'Feasting with', host, 0);
        v.food -= v.gathering[4].length * 0.5;
        note(v, name(host) + ' laid a harvest feast on the '+v.map.sites[0].label+'.', host.id, 0);
      }
    }
    if (seasonAt(v.tick) === 0) {
      for (const p of [...v.people]) {
        p.age++;
        if (p.age >= p.span) depart(v, p, ' passed away aged ' + p.age + '.');
      }
    }
    welcome(v);
    if (v.food < 2 && v.people.length > 14) {
      const mover = pick(
        v,
        v.people.filter((p) => p.age >= 18 && p.age < 40 && !waiting(v,p) && !v.people.some(c=>c.age<3 && c.parents.includes(p.id))),
      );
      if (mover) depart(v, mover, ' moved away after a poor harvest.');
    }
    // A second encounter often happens during someone else's celebration.
    // Give established friends a chance to marry when the green is free.
    const settled=yearAt(v.tick)>=65;
    if ((season===1 || (settled && season===3)) && !v.gathering) {
      for (const p of v.people) {
        if (p.age<20 || p.age>40 || p.partner || (!settled && !p.parents.length)) continue;
        const match=p.links.find(([id,bond])=>{
          const q=person(v,id);
          // In a large parish neighbours meet less often. A mutual
          // liking can turn to courtship over the quiet winter.
          const mutual=settled && season===3 ? 1 : 2;
          return bond>=mutual && q && q.age>=20 && q.age<=43 && canMarry(v,p,q) &&
            q.links.some(([other,feeling])=>other===p.id && feeling>=mutual);
        });
        if (match) { marry(v,p,person(v,match[0])); break; }
      }
    }
    const poor = season===2 && harvest<supply*1.14;
    const bounty = season===2 && harvest>supply*1.55;
    const occupancy=h=>v.people.filter(p=>p.home===h.id).length+reserved(v,h.id);
    const beds=()=>homes(v).filter(h=>occupancy(h)<4);
    if (poor && v.people.length>=26) {
      // Prefer a small household free to travel. Keep children and their
      // carers in the village, including widowed and unmarried parents.
      const independent=p=>p.age>=18 && p.age<55 && !p.partner && p.id!==v.ride?.[0] &&
        !v.people.some(q=>q.age<16 && q.parents.includes(p.id));
      const emigrants=v.people.filter(independent).sort((a,b)=>
        Number(!!a.parents.length)-Number(!!b.parents.length) ||
        occupancy(v.map.sites[a.home])-occupancy(v.map.sites[b.home]));
      if (emigrants.length) {
        const home=emigrants[0].home;
        const movers=[...emigrants.filter(p=>p.home===home),...emigrants.filter(p=>p.home!==home)];
        for (const mover of movers.slice(0,2)) depart(v,mover,' left to find work after a lean harvest.');
        // The remaining household may lodge together with neighbours.
        const left=v.people.filter(p=>p.home===home);
        const host=beds().find(s=>s.id!==home && occupancy(s)>0 && occupancy(s)+left.length<=4);
        if (host && left.length && !left.some(p=>p.age<3 || waiting(v,p))) {
          for (const p of left) moveHome(v,p,host);
          note(v,'The last household at '+v.map.sites[home].label+' took lodgings nearby.',0,home);
        }
      }
    }
    const habitable=()=>beds().filter(h=>{
      const vacant=v.houses[h.id]?.vacant;
      return vacant==null || v.tick-vacant>=4*yearLength;
    });
    const growing=settled && v.people.some(p=>p.partner && p.age>=20 && p.age<=41 &&
      person(v,p.partner)?.age<=43);
    if (bounty && v.food>45 && yearAt(v.tick)>8) {
      // Keep a spare bed for a young household when possible.
      const reserve=growing ? 3 : v.people.some(p=>p.partner && p.age>=20 && p.age<=40) ? 1 : 0;
      for (let i=0;i<2 && v.people.length+(v.expecting?.length||0)<capacity(v)-reserve;i++) {
        const h=habitable().sort((a,b)=>occupancy(a)-occupancy(b))[0];
        if (!h) break;
        const newcomer=add(v,19+Math.floor(roll(v)*16),h.id,Math.floor(roll(v)*last.length));
        note(v,name(newcomer)+' settled at '+h.label+' after a plentiful harvest.',newcomer.id,h.id);
      }
    }
    const room = capacity(v) - v.people.length - (v.expecting?.length||0);
    if (
      room > 0 && !poor && habitable().length &&
      (v.food > 10 || v.people.length < 16) &&
      roll(v) < Math.min(0.82, (growing ? 0.41 : count>=31 ? 0.08 : 0.18) + room * 0.065)
    ) {
      const vacantBeds=habitable(), ready=vacantBeds.filter(h=>!vacancy(v,h));
      const available=ready.length ? ready : vacantBeds;
      // An adult without dependants may take a spare bed in another cottage
      // to make room for a new baby. Keep any existing children at home.
      const canMove = (q) =>
        q.age >= 18 && !q.partner && !v.people.some((c) => c.age < 16 && c.parents.includes(q.id));
      const lodger = (p) => v.people.find((q) => q.home === p.home && canMove(q));
      const candidates = v.people.filter((p) => {
          const q = person(v, p.partner);
          return (
            q &&
            q.partner === p.id &&
            Math.abs(p.age - q.age) <= 10 &&
            [p, q].every((parent) => parent.age >= 20 && parent.age <= 42 && !waiting(v,parent)) &&
            (available.some((h) => h.id === p.home) || lodger(p)) &&
            !v.people.some(
              (child) => child.age < 2 && child.parents.some((id) => id === p.id || id === q.id),
            )
          );
        });
      // An extended family can share the care of a new child. Give those
      // households a second chance at a spare bed before taking a lodger.
      const supported=candidates.filter(p=>p.parents.some(id=>person(v,id)));
      const parent=pick(v,candidates.concat(supported));
      const birth = parent && roll(v) < (growing ? 0.98 : 0.91) && v.people.length >= 16;
      if (birth && !available.some((h) => h.id === parent.home)) {
        moveHome(v,lodger(parent),pick(v, available));
      }
      if (birth) {
        const partner=person(v,parent.partner);
        const adoption=masculine(parent)===masculine(partner);
        (v.expecting??=[]).push([parent.id,partner.id,v.tick+3*quarter]);
        note(v,name(parent)+' and '+name(partner)+(adoption?' prepared to adopt a child.':' were expecting a baby.'),
          parent.id,parent.home,partner.id);
      } else {
        const p=add(v,19+Math.floor(roll(v)*16),pick(v,available).id,Math.floor(roll(v)*last.length));
        note(v,name(p)+' moved into '+v.map.sites[p.home].label+'.',p.id,p.home);
      }
    }
    employ(v);
    tendHouses(v);
    plan(v);
  }
  // Keep the original road junction and site number for journeys in progress
  // and links in older chronicles. The square survives a fall in population.
  function openSquare(v,tick) {
    v.map.square=tick;
    v.map.sites[0].label='Town square';
    const [grain,veg,cart]=v.map.stalls;
    Object.assign(grain,{x:1.77,z:-2.73});
    Object.assign(veg,{x:-1.71,z:-2.73});
    Object.assign(cart,{x:2.79,z:-0.67});
  }
  function step(v) {
    v.tick++;
    // Existing towns may already be past the milestone. Catch up even
    // between seasonal planning rounds, leaving any current build intact.
    if (millDue(v) || hallDue(v)) plan(v);
    if (v.tick % (2*yearLength) === 5) {
      const guest = visitor(v);
      note(v, name(guest) + ', a travelling ' + guest.occupation + ', took a room at The Stag Inn.', 0, guest.inn.id);
    }
    if (wedding(v) && v.gathering[3]-v.tick===34) {
      const party=v.people.filter(p=>invited(v,p));
      // Late spectators can join round the outside after the procession.
      if (party.some(p=>newlywed(v,p) && (!attending(v,p) || p.arrive+4>v.tick))) {
        const finish=++v.gathering[3];
        for(const p of party) if(p.to===0) p.until=Math.max(finish,p.until);
      }
    }
    if (wedding(v) && v.gathering[3]-v.tick===29) {
      const a=person(v,v.gathering[1]), b=person(v,a?.partner);
      if(a && b) {
        settleCouple(v,a,b);
        note(v,name(a)+' and '+name(b)+' wed at the '+v.map.sites[0].label+'.',a.id,0,b.id);
      }
    }
    if (wedding(v) && v.gathering[3] - v.tick === 15)
      v.food = Math.max(0, v.food - 0.18 * v.gathering[4].length);
    if (v.gathering?.[0]==='Dancing with' && v.gathering[3]-v.tick===7) {
      rememberDance(v);
      delete v.revival;
    }
    if (v.gathering?.[2]===0 && v.gathering[3]-v.tick===7) disperse(v);
    if (v.gathering && v.gathering[3] <= v.tick) {
      v.gathering=null;
      delete v.occasionStart;
      delete v.poll;
    }
    if (untilElection(v.tick)===0) v.electionDue=true;
    // Honour a gathering already in progress, even across a save/reload.
    if (v.tick%yearLength===0 && yearAt(v.tick)%50===0) v.foundingDue=true;
    if (v.foundingDue && !v.gathering) {
      delete v.foundingDue;
      gather(v,'Founding Day',null,0);
      note(v,v.map.name+' marked Founding Day in Year '+yearAt(v.tick)+
        ' with a ribbon dance on the '+v.map.sites[0].label+'.',0,0);
    }
    if (v.electionDue && !v.gathering) {
      delete v.electionDue;
      startPoll(v);
    }
    // Come back another summer if the green is already booked.
    if (!v.gathering && v.tick%yearLength===quarter+12 && yearAt(v.tick)%19===8) {
      gather(v,'State visit',null,0);
      const {title,court,rank}=delegation(v);
      const arrival=['brought news from a neighbouring town','presented a gift of grain',
        'received a salute from the villagers','waved beneath the royal colours'][rank];
      if (rank===1) v.food=Math.min(150,v.food+6);
      note(v,title+' and '+(court.length-1)+' '+(court.length===2?'attendant':'attendants')+' '+arrival+' at the '+v.map.sites[0].label+'.',0,0);
    }
    if (v.poll) conductPoll(v);
    if (v.tradition && !v.revival) reviveDance(v);
    for (const p of v.people) {
      if (p.age < 3) {
        p.depart = p.arrive = v.tick;
        p.until = v.tick + 1;
        continue;
      }
      if (p.withId && !playmate(v,p)) {
        const q=person(v,p.withId);
        if (!q || q.withId!==p.id) p.withId=0;
        else if (v.tick>=talkWindow(p,q).end) {
          activities.remember(v,p,q);
          activities.remember(v,q,p);
          p.withId=q.withId=0;
        }
      }
      if (p.until <= v.tick) leave(v, p);
      else if (p.arrive === v.tick) {
        if (p.intent>0) {
          const activity=['','went looking for company at','lent a hand at','found a quiet moment at',
            'went fishing at','','took a walk to','went to work at'][p.intent];
          note(v,'At your suggestion, '+name(p)+' '+activity+' '+place(v,p).label+'.',p.id,p.to);
          if (p.intent===workWish) delete p.intent;
          else p.intent=-p.intent;
        }
        if (v.ride?.[0] === p.id && p.to === v.map.stables) v.ride = null;
        if (place(v,p).type==='The Stag Inn' && p.job!==p.to && mentor(v,p)?.job!==p.to) {
          const free=[0,1,2].find(i=>!v.people.some(q=>q.to===p.to && q.stool===i));
          if (free!=null) p.stool=free;
        }
        exchange(v, p);
        if (!p.withId) meet(v, p);
        if (p.join && mentor(v,p)?.job===p.to) {
          const a=mentor(v,p);
          if (a.to===p.to && a.arrive<=v.tick)
            note(v,'At your suggestion, '+name(p)+' joined '+name(a)+' at '+place(v,p).label+'.',p.id,p.to,a.id);
          delete p.join;
        }
      }
      if (netTrip(v,p) && p.until-v.tick === 4) v.food = Math.min(150, v.food + 0.6);
      if (catches(v, p)) v.food = Math.min(150, v.food + 0.3);
      if (p.arrive <= v.tick && p.job && p.to === p.job) v.food = Math.min(150, v.food + 0.0056);
    }
    if (v.project) {
      const crew=builders(v);
      if (crew.length && v.project.work<buildWork/10 && !v.project.foundation &&
          v.map.sites[v.project.id].type==='Cottage') v.project.foundation=crew[0].id;
      v.project.work += crew.length;
      if (v.project.work >= buildWork) {
        const id = v.project.id;
        const before = parish(v);
        v.built.push(id);
        if (id===v.map.newMill) moveMill(v);
        if (parish(v) > before) note(v, parish(v) === 2 ?
          'A new bell rang out from the tower of St Anne’s.' :
          'The neighbours extended the nave of St Anne’s.', 0, v.map.church);
        if (v.map.sites[id].type === 'Cottage') tendHouses(v);
        const base=relative(v,v.project.foundation);
        const roof=crew.find(p=>p!==base) || crew[0];
        const credit=v.map.sites[id].type!=='Cottage' ? '' : base===roof ?
          ' '+name(roof)+' worked on both foundations and roof.' :
          (base?' '+name(base)+' helped lay the foundations.':'')+' '+name(roof)+' finished the roof.';
        note(v,'The village finished '+v.map.sites[id].label+'.'+credit,roof.id,id,base && base!==roof?base.id:0);
        v.project = null;
        employ(v);
      }
    }
    weatherWork(v);
    if (v.tick % quarter === 0) season(v);
    if (!v.map.square && v.people.length>=50) {
      openSquare(v,v.tick);
      note(v,'The neighbours paved the Town square and moved the market stalls to the green just north of it.',0,0);
    }
    activities.reserve(v);
    activities.finishLessons(v);
  }
  // A trip into the garden starts and ends inside the home, so it never
  // turns the enclosed back yard into a shortcut between public roads.
  function gardenVisit(v,p,t) {
    if (p.age<12 || p.to!==p.home || p.withId || p.until-p.arrive<5 ||
        (p.arrive+p.id)%3===0 || attending(v,p)) return null;
    const s=v.map.sites[p.home], g=v.map.gardens[p.home];
    const seconds=Math.min(t-p.arrive,p.until-t)-1;
    if (!g || seconds<0.08 || (!g.dock && g.back-g.rear<0.91)) return null;
    const fish=!!g.dock && ((p.id+p.arrive)%2===0 || p.wish===4);
    const rest=!g.dock && (p.arrive+p.id)%2===0;
    const at=fish ? g.dock : g.rear+(g.back-g.rear)*0.59;
    const f=ease(seconds/(fish ? Math.min((p.until-p.arrive)/2-1.5,(at-g.rear)/1.7) : 0.78));
    const sit=rest ? ease((seconds-0.78)/0.42) : 0;
    const side=rest ? g.w*0.62-0.23*(1-sit) : fish ? 0 : -g.w*0.22;
    const pos=land.box(s,0,0,side*f,-g.rear-(at-g.rear)*f);
    const moving=f<1, returning=t-p.arrive>p.until-t;
    return {x:pos.x,z:pos.z,y:g.dock ? g.surface : v.map.ground(pos.x,pos.z),
      angle:s.angle+(moving ? (returning ? 0 : Math.PI) : fish ? Math.PI : -Math.PI/2),
      fish:fish && !moving,sit,moving,tend:!moving && !rest && !fish,
      label:moving ? 'Walking in the garden' : fish ? 'Fishing from the garden deck' :
        rest ? 'Resting on the garden bench' : 'Tending the garden'};
  }
  function threshold(v, p, t) {
    if (p.to !== p.home || p.age < 3 || p.withId || attending(v, p)) return null;
    const elapsed = t - p.arrive, remaining = p.until - t;
    const crossing = Math.min(elapsed, remaining);
    if (crossing < 0) return null;
    const inside = crossing >= 0.8;
    const open = Math.max(0, Math.min(1, crossing * 3, (1.18 - crossing) * 3));
    return { inside, open, progress: Math.min(1, crossing / 0.8), entering: elapsed < remaining };
  }
  function walkFacing(pos,from,aim,k) {
    // Look along the actual step while walking. A changing destination
    // (e.g. a dance partner behind us) is only a gaze target at rest.
    const heading=pos.heading ?? aim;
    const diff=Math.atan2(Math.sin(heading-from),Math.cos(heading-from));
    const weight=pos.heading==null ? k : Math.max(k,1-1.14/Math.max(1.14,Math.abs(diff)));
    return from+diff*weight;
  }
  function advanceWalk(pos,previous,t) {
    const elapsed=previous ? t-previous.t : Infinity;
    if (elapsed>=0 && elapsed<0.5) {
      const dx=pos.x-previous.x, dz=pos.z-previous.z;
      const gap=Math.hypot(dx,dz);
      const limit=elapsed*(pos.radius>0.5 ? 3.45 : 2.55);
      if (gap>0) {
        const f=Math.min(1,limit/gap,1-Math.exp(-elapsed*18));
        pos.x=previous.x+dx*f;
        pos.z=previous.z+dz*f;
        if (elapsed && gap*f>elapsed*0.24) {
          pos.moving=true;
          pos.heading=Math.atan2(dx,dz);
        }
      }
      if (!elapsed) {
        pos.heading=previous.heading;
        pos.moving=previous.moving;
      }
    }
    const travel=(previous?.travel || 0)+(previous && elapsed>0 ?
      Math.hypot(pos.x-previous.x,pos.z-previous.z) : 0);
    return {x:pos.x,z:pos.z,t,heading:pos.heading,moving:pos.moving,travel};
  }
  // Sidestep gradually along the approaching horse's flank. Use the
  // previous side at a close crossing so the walker does not swap sides.
  function yieldToHorse(pos,prev,horse) {
    const c=Math.cos(horse.angle), s=Math.sin(horse.angle);
    const ahead=(pos.x-horse.x)*s+(pos.z-horse.z)*c;
    const side=p=>(p.x-horse.x)*c-(p.z-horse.z)*s;
    const across=side(pos);
    if (ahead< -1.35 || ahead>2.74 || Math.abs(across)>0.98) return;
    const prevSide=prev && side(prev);
    const sign=Math.sign(((Math.abs(across)<0.12 || ahead<1.7) && Math.abs(prevSide)>0.036 && prevSide) || across || 1);
    const f=Math.min(1,(2.74-ahead)/1.55,(ahead+1.35)/0.75);
    const margin=0.47+pos.radius;
    const shift=sign*Math.max(0,margin-across*sign)*f*f*(3-2*f);
    pos.x+=c*shift;
    pos.z-=s*shift;
  }
  // Project two paths onto their relative direction of travel. The
  // perpendicular miss distance is stable on both sides of the crossing,
  // so a pair gives way early and returns to its lane without swapping.
  function passing(crowd,fixed) {
    const walkers=crowd.filter(p=>p.pace>0 && !p.horse);
    for (const p of walkers) {
      // Predict from the rounded bend, not the instantaneous road segment.
      const angle=p.tangent ?? p.angle;
      p.vx=Math.sin(angle)*p.pace;
      p.vz=Math.cos(angle)*p.pace;
      p.stepX=p.stepZ=0;
    }
    for (let i=0;i<walkers.length;i++) for (let j=0;j<i;j++) {
      const a=walkers[i], b=walkers[j];
      const dx=a.x-b.x, dz=a.z-b.z;
      if (dx*dx+dz*dz>5.76) continue;
      const vx=a.vx-b.vx, vz=a.vz-b.vz, speed=Math.hypot(vx,vz);
      if (speed<0.25) continue;
      const across=(dx*vz-dz*vx)/speed;
      let side=across< -0.025 ? -1 : 1;
      // Near a crossing the projected side can change sign several times
      // as one walker rounds a bend. Honour the side already taken.
      if (a.previous && b.previous && Math.abs(across)<0.25 && dx*dx+dz*dz<1.5) {
        const before=((a.previous.x-b.previous.x)*vz-(a.previous.z-b.previous.z)*vx)/speed;
        if (Math.abs(before)>0.15) side=Math.sign(before);
      }
      const margin=(a.radius||0.25)+(b.radius||0.25)+0.055;
      if (Math.abs(across)>=margin) continue;
      const along=Math.abs((dx*vx+dz*vz)/speed);
      const f=ease((2.28-along)/1.86);
      const shift=side*(margin-Math.abs(across))*f*f*(3-2*f)/(2*speed);
      a.stepX+=vz*shift; a.stepZ-=vx*shift;
      b.stepX-=vz*shift; b.stepZ+=vx*shift;
    }
    for (const p of walkers) {
      const f=0.35/Math.max(0.35,Math.hypot(p.stepX,p.stepZ));
      if (!p.stepX && !p.stepZ) continue;
      const target={x:p.x+f*p.stepX,z:p.z+f*p.stepZ};
      // A passing sidestep mustn't undo the planned turn around a corner.
      if (fixed && fixed.some(w=>land.crosses(p,target,w,p.radius||0.25))) continue;
      p.x=target.x; p.z=target.z;
    }
  }
  function separate(crowd, constrain) {
    passing(crowd);
    separateSteps(crowd,constrain);
  }
  function separateSteps(crowd,constrain) {
    for (let pass = 0; pass < 16; pass++) {
      let changed = false;
      for (let i = 0; i < crowd.length; i++) {
        const a = crowd[i];
        for (let j = 0; j < i; j++) {
          const b = crowd[j];
          const gap = (a.radius || 0.25) + (b.radius || 0.25);
          const dx = a.x-b.x, dz = a.z-b.z;
          if (dx*dx+dz*dz >= gap*gap) continue;
          const d = Math.hypot(dx,dz);
          const u = d ? dx/d : Math.cos(i*2.4+j);
          const w = d ? dz/d : Math.sin(i*2.4+j);
          const f = a.horse || a.aisle ? 0 : b.horse || b.aisle ? 1 :
            a.priority!==b.priority ? (a.priority ? 0.05 : 0.95) :
            a.spectator!==b.spectator ? (a.spectator ? 0.68 : 0.32) :
            pass>=4 || a.moving===b.moving ? 0.5 : a.moving ? 0.83 : 0.17;
          const push = gap-d+0.002;
          a.x += u*push*f; a.z += w*push*f;
          b.x -= u*push*(1-f); b.z -= w*push*(1-f);
          changed = true;
        }
      }
      if (constrain) for (const p of crowd) constrain(p);
      if (!changed) break;
    }
  }
  // Resolve the next footstep, not just the eventual destinations. Otherwise
  // two perfectly clear destinations can still put walkers through each other.
  // This history belongs to the view, never the saved simulation.
  function steer(crowd,constrain,fixed,t,ceremony=true) {
    passing(crowd,fixed);
    for (const a of crowd) {
      const prev=a.previous, dt=t-prev?.t;
      const square=ceremony && (Math.hypot(a.x,a.z)<=5.5 ||
        (a.perimeter && dt<0.5 && Math.hypot(prev.x,prev.z)<5.5));
      if (a.horse || (!square && !(a.pace>0))) continue;
      a.nearby=true;
      // The pair shares a choreographed path from the aisle to the arch.
      // A late frame or an old detour must never hold one partner back.
      if (a.aisle || !(dt>=0 && dt<0.5)) continue;
      a.limit=dt*2.55;
      if (a.perimeter && Math.hypot(prev.x,prev.z)>1) {
        // Changing roads on a new errand mustn't cut a chord through the
        // audience. Lead the walker along the shorter arc instead.
        const start=bearing(prev);
        const turn=turnTo(start,bearing(a),1)-start;
        if (Math.abs(turn)>0.28) {
          const angle=start+Math.sign(turn)*0.28;
          a.x=a.perimeter*Math.sin(angle); a.z=a.perimeter*Math.cos(angle);
        }
      }
      const detour=dt && land.detour(a,prev,fixed);
      const dx=a.x-prev.x, dz=a.z-prev.z, distance=Math.hypot(dx,dz);
      // Leave long catch-up steps and detours free to double back.
      a.road=!detour && !square && a.tangent!=null && Math.hypot(a.x,a.z)>4.6 && distance<0.9;
      // Leave a little slack. Once someone makes room for a neighbour they
      // can stay there, instead of constantly pushing back into the gap.
      const slack=a.spectator ? 0.21 : 0;
      const move=Math.min(a.limit,Math.max(0,distance-slack)*(1-Math.exp(-dt*(slack ? 5 : 18))));
      const scale=distance ? move/distance : 0;
      // Carry a little of the last stride through a change of direction.
      // Give a walker time to brake rather than spinning on the spot.
      const coast=move && prev.vx!=null && !a.priority && !a.spectator && !a.voting
        ? Math.exp(-dt*12)*(square ? ease(distance/0.18) : 1) : 0;
      a.x=prev.x+dx*scale*(1-coast)+(prev.vx||0)*dt*coast;
      a.z=prev.z+dz*scale*(1-coast)+(prev.vz||0)*dt*coast;
    }
    separateSteps(crowd,a=>{
      if (a.perimeter) {
        const r=Math.hypot(a.x,a.z);
        if (r>0 && r<a.perimeter) {
          a.x*=a.perimeter/r; a.z*=a.perimeter/r;
        }
      }
      if (a.limit!=null) {
        const prev=a.previous;
        let dx=a.x-prev.x, dz=a.z-prev.z;
        // Brake or yield sideways when a neighbour presses into the lane.
        // A brief squeeze should not turn both walkers back up the road.
        if (a.road) {
          const x=Math.sin(a.angle), z=Math.cos(a.angle);
          const retreat=Math.min(0,x*dx+z*dz);
          dx-=retreat*x; dz-=retreat*z;
          a.x=prev.x+dx; a.z=prev.z+dz;
        }
        const distance=Math.hypot(dx,dz);
        if (distance>a.limit) {
          a.x=prev.x+dx*a.limit/distance; a.z=prev.z+dz*a.limit/distance;
        }
      }
      constrain(a);
    });
    for (const a of crowd) if (a.nearby) {
      const prev=a.previous;
      const dx=a.x-prev?.x, dz=a.z-prev?.z;
      const step=prev ? Math.hypot(dx,dz) : 0;
      if (a.aisle && a.moving) {
        a.heading=Math.PI;
      } else if (a.limit===0) {
        a.heading=prev.heading; a.moving=prev.moving;
      } else if (a.limit && step>(t-prev.t)*0.26) {
        a.moving=true;
        a.heading=Math.atan2(dx,dz);
        if (a.road && prev.heading!=null) a.heading=turnTo(prev.heading,a.heading,1-Math.exp(-24*(t-prev.t)));
      } else if (a.road) {
        a.heading=prev.heading;
      }
      a.walk={x:a.x,z:a.z,t,heading:a.heading,moving:a.moving,travel:(prev?.travel||0)+step};
      if (a.limit===0 && prev.vx!=null) {
        a.walk.vx=prev.vx; a.walk.vz=prev.vz;
      } else if (a.limit) {
        a.walk.vx=dx/(t-prev.t);
        a.walk.vz=dz/(t-prev.t);
      }
    }
  }
  function roadSegment(route,left) {
    let a = route.path[0],
      b = a;
    for (let i=1;i<route.path.length;i++) {
      b=route.path[i];
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      if ((left <= d || b===route.path.at(-1)) && d > 0) break;
      left -= d;
      a = b;
    }
    return {a,b,left};
  }
  function lanePoint(v,p,t,route,walk,horse,guide) {
    const pause = horse ? mountingTime(p) : 0;
    // Ease into a shared stride, then part before the turning. Adjust
    // distance on each route so both feet follow the bend, even on a dogleg.
    let shift=0, glance=0, file=0;
    if (walk) {
      const {side,start,end,lead,tail}=walk;
      const f=ease(Math.min(t-start,end-t)/1.7);
      glance=-side*f;
      const behind=lead+(tail-lead)*ease((t-start)/(end-start));
      shift=behind*0.45*f;
      if (f && guide?.squeeze) {
        const pace=route.length/(p.arrive-p.depart);
        const {a,b,left}=roadSegment(route,(t+shift-p.depart)*pace);
        const angle=Math.atan2(b.x-a.x,b.z-a.z);
        file=guide.squeeze({x:a.x+Math.sin(angle)*left,z:a.z+Math.cos(angle)*left});
        // Keep the same leader throughout the bend, even when their
        // normal speeds differ slightly. Neither errand is rescheduled.
        const order=Math.abs(lead)>0.1 ? -Math.sign(lead) : side;
        shift+=file*f*order*0.34/pace;
      }
    }
    const progress = Math.max(0, Math.min(1, (t+shift - p.depart - pause) / (p.arrive - p.depart - pause*2 || 1)));
    const {a,b,left}=roadSegment(route,route.length*progress);
    let angle = Math.atan2(b.x - a.x, b.z - a.z), tangent, moving = t < p.arrive;
    const spread = (id) => (id === 0 ? 0.72 : 0.37);
    const radius = spread(p.from) * (1 - progress) + spread(p.to) * progress;
    let x = a.x + Math.sin(angle) * left;
    let z = a.z + Math.cos(angle) * left;
    if (horse) return { x, z, y:v.map.ground(x,z), angle, moving, horse:true, radius:0.51,
      ridden:route.length*progress, stride:ease(Math.min(progress,1-progress)*route.length/0.42) };
    const end = graveAt(v, p.to) && v.map.sites[p.to];
    const start = graveAt(v, p.from) && v.map.sites[p.from];
    const yard=land.churchyard;
    const inAisle = (stone) => stone && x >= yard.aisle && Math.abs(z - stone.z - yard.offset) < 0.001;
    const arriving = inAisle(end);
    if (arriving || inAisle(start)) {
      // Line up along the aisle, leaving the flowers clear. Spread the group
      // over the final path segment and gather back together on departure.
      const marker = arriving ? end : start;
      const guests = v.people.filter((q) =>
        arriving ? q.to === p.to : q.from === p.from && q.depart === p.depart,
      );
      const gap = Math.min(0.52, (yard.right-yard.left) / Math.max(1, guests.length - 1));
      const width = (guests.length - 1) * gap;
      const left = Math.max(yard.left, Math.min(yard.right - width, marker.x - width / 2));
      const spot = left + guests.indexOf(p) * gap;
      x = yard.aisle + ((x - yard.aisle) * (spot - yard.aisle)) / (marker.x - yard.aisle);
    } else {
      // Fade out the ordinary walking offset near the gate. Every walk through
      // the yard follows the crossing path or the clear strip between rows.
      const distance = Math.max(0, Math.min(1, 7 - Math.min(x, z)));
      // Keep left on lanes. Blend back into a personal spot at either end.
      const lane = Math.min(1, route.length * Math.min(progress, 1-progress) / 2.3);
      const width=p.exit!=null && p.from===0 ? radius*progress : radius;
      const normal=0.37+(p.id%7)*0.032;
      const laneAim=normal+(0.43-normal)*Math.abs(glance)-glance*0.275*(1-file);
      const offset=moving && lane>0 && distance>0?land.lane(v,a,b,left,laneAim,guide?.lanes):laneAim;
      // Round the walking offset through the bend. Switching the normal
      // instantly would teleport a walker across the width of the road.
      let nx=Math.cos(angle), nz=-Math.sin(angle);
      const i=route.path.indexOf(a), length=Math.hypot(b.x-a.x,b.z-a.z);
      const blend=(p,q,d)=>{
        if (!p || !q || d>=0.75) return;
        const n=Math.hypot(q.x-p.x,q.z-p.z);
        if (n<0.001) return;
        const f=0.5*(1-d/0.75);
        nx+=((q.z-p.z)/n-nx)*f;
        nz+=((p.x-q.x)/n-nz)*f;
      };
      blend(route.path[i-1],a,left);
      blend(b,route.path[i+2],length-left);
      tangent=Math.atan2(-nz,nx);
      x += (Math.sin(p.id*2.4)*width*(1-lane)+nx*offset*lane)*distance;
      z += (Math.cos(p.id*2.4)*width*(1-lane)+nz*offset*lane)*distance;
    }
    return {x,z,a,b,left,angle,tangent,moving,glance:glance*(1-file)};
  }
  function position(v,p,t,walk,guide) {
    const route=journey(v,p), horse=mounted(v,p);
    const point=lanePoint(v,p,t,route,walk,horse,guide);
    if (horse) return point;
    const {a,b,left,glance}=point;
    let {x,z,angle,tangent,moving}=point;
    if (guide && moving && tangent!=null && t>=p.depart) {
      const time=p.arrive-p.depart;
      const detour=guide(p,route.length,(t-p.depart)/time,walk?.other.id,
        f=>lanePoint(v,p,p.depart+f*time,route,walk,false,guide));
      if (detour) {
        x=detour.x; z=detour.z;
        angle=tangent=detour.angle;
      }
    }
    const friend=playmate(v,p);
    const snow=snowball(v,p,t);
    if(snow) {
      const f=ease(Math.min(1,snow.age,p.until-t));
      x+=(snow.sign*1.31-x)*f;
      z+=(0.23*Math.cos(snow.age*2)-z)*f;
      angle=-snow.sign*Math.PI/2; moving=f<1;
    } else if (friend) {
      const start=Math.max(p.arrive,friend.arrive);
      const mix=Math.min(1,Math.max(0,t-start),Math.max(0,p.until-t));
      const phase=(t-start)*2.31+(p.id<friend.id?0:Math.PI);
      x+=(Math.sin(phase)*0.81-x)*mix;
      z+=(Math.cos(phase)*0.63-z)*mix;
      angle=Math.atan2(0.81*Math.cos(phase),-0.63*Math.sin(phase));
      moving=true;
    }
    // Pass through the gap in the fence and work an assigned strip, then retrace it.
    const s = place(v, p);
    let work;
    if (t >= p.arrive && p.job === s.id && s.type === 'Field' && !attending(v, p)) {
      // Stay at one patch for a complete stroke. Winter repairs take place
      // beside the gatepost, even if the season changes during this visit.
      const repair = seasonAt(p.arrive) === 3;
      const side = p.id % 2 ? 1 : -1;
      const run = repair ? 0.87 : Math.min(3.58, 1.86 + (p.id % 4) * 0.55, (p.until-p.arrive)*0.47);
      const lane = repair ? side * 0.56 : ((p.id % 7) - 3) * 0.31;
      const step = Math.min(t - p.arrive, p.until - t);
      const u = Math.max(0, Math.min(1, step * 1.29 / run));
      const depth = run * u, row = lane * u;
      const gate = v.map.points[s.door];
      const fade = Math.min(1, depth * 2);
      x += (gate.x - x) * fade + row * Math.cos(s.angle) - depth * Math.sin(s.angle);
      z += (gate.z - z) * fade - row * Math.sin(s.angle) - depth * Math.cos(s.angle);
      moving = u < 1;
      angle = s.angle + Math.atan2(lane, -run);
      if (p.until - t < t - p.arrive && moving) angle += Math.PI;
      if (!moving) {
        work = seasonAt(p.arrive);
        angle = s.angle + (repair ? side * 0.347 : Math.PI);
      }
    }
    let spectator=false, priority=false, aisle=false, voting=false, perimeter=0;
    if (v.gathering?.[2]===0) {
      const ids=v.gathering[4], index=ids.indexOf(p.id);
      const layout=green(v,t), tableTime=feast(v) || (wedding(v) && layout.left<=17);
      const origin=v.map.points[0], mid=route.path.indexOf(origin);
      const near=Math.hypot(x,z), atGate=mid>=0 && (a===origin || b===origin);
      if (!p.withId && p.to===0 && index>=0 && (t>=p.arrive || (atGate && near<3.32))) {
        const incoming=route.path.at(-2) || v.map.sites[p.home];
        const outside=bearing(incoming), elapsed=t-p.arrive;
        const enter=ease((3.32-near)/3.32);
        const age=layout.age ?? (23-(v.gathering[3]-t));
        const depart=ease((p.until-t)/2);
        // Gather round the outside first. Walk the shorter arc to an
        // opening instead of cutting across the other dancers or vows.
        const guest=()=>{
          const phase=2*Math.PI*index/ids.length+age*0.69;
          const dest=v.poll || reception(v) ? pollSpot(index,ids.length) :
            founding(v) ? festivalSpot(index,ids.length,age) :
            wedding(v)?weddingSpot(v,p,t):
              {x:0.66*Math.sin(phase),z:0.66*Math.cos(phase)};
          if ((wedding(v) && layout.left>22) || v.poll || reception(v)) {
            const join=ease(Math.min(elapsed+1.75,age)/2.65);
            // Follow the rim to the near side of the group before turning
            // in. Let people settle a little either side of their opening.
            const theta=turnTo(outside,bearing(dest),ease(join*1.54));
            const r=3.42+(Math.hypot(dest.x,dest.z)-3.42)*ease((join-0.38)/0.62);
            return {x:r*Math.sin(theta),z:r*Math.cos(theta)};
          }
          const join=ease(Math.min(elapsed+1.7,age)/2.65);
          const theta=turnTo(outside,bearing(dest),join);
          const r=3.32+(Math.hypot(dest.x,dest.z)-3.32)*join;
          return {x:r*Math.sin(theta),z:r*Math.cos(theta)};
        };
        let dest;
        if (tableTime) {
          const seat=chairAt(layout,index), side=Math.sign(seat.x);
          const begin=Math.min(elapsed+1.8,wedding(v)?17-layout.left:age);
          const around=ease(begin/2), sit=ease(Math.min(begin-2,layout.left-5)/2);
          const from=wedding(v)&&elapsed>2 ? guest() : {x:3.32*Math.sin(outside),z:3.32*Math.cos(outside)};
          const aisle={x:side*2.19,z:seat.z};
          const theta=turnTo(bearing(from),bearing(aisle),around);
          // Trace the edge of the rectangle on the way to the side aisle.
          const rim=1/Math.max(Math.abs(Math.sin(theta))/2.19,Math.abs(Math.cos(theta))/3.54);
          const r0=Math.hypot(from.x,from.z), r1=Math.hypot(aisle.x,aisle.z);
          const r=around===1?r1:Math.max(r0+(r1-r0)*around,rim*Math.sin(Math.PI*around));
          dest={x:Math.sin(theta)*r*(1-sit)+seat.x*sit,z:Math.cos(theta)*r*(1-sit)+seat.z*sit};
          moving=sit<1;
        } else {
          dest=guest();
          moving=elapsed<1.2 || danceStep(v,p,t)!=null || (newlywed(v,p) && weddingPhase(v)==='Procession');
        }
        if (wedding(v) && layout.left>22) {
          priority=newlywed(v,p);
          aisle=priority && layout.left<=34;
          spectator=!priority && !moving;
        }
        if (v.poll) {
          const vote=ballot(v,p,t);
          voting=!!vote;
          const takingOffice=layout.left<=13 && p.id===v.mayor;
          if (vote || takingOffice) {
            const mix=vote ? vote.approach : ease((13-layout.left)/1.9);
            const goal=vote || {x:0,z:0.83};
            // Round the end of the ballot chest when the near side is full.
            const crossing=goal.z*dest.z<0;
            if (crossing) {
              const side=Math.sign(dest.x || goal.x || 1);
              const around=4*mix*(1-mix);
              dest.x+=side*(1.39-Math.abs(dest.x))*around;
              dest.x+=(goal.x-dest.x)*ease((mix-0.52)/0.48);
            } else dest.x+=(goal.x-dest.x)*mix;
            dest.z+=(goal.z-dest.z)*mix;
            if (vote && !crossing) {
              // Fan out on the approach and return. Sliding along the
              // chest would block the adjacent slot and the next voter.
              const bow=4*mix*(1-mix);
              dest.z+=Math.sign(goal.z)*0.82*bow;
            }
            priority=mix>0.45 && (!vote || vote.d<0.4);
            moving=mix<1;
          } else spectator=!moving;
        }
        angle=Math.atan2(dest.x-x,dest.z-z);
        const joining=(v.poll || reception(v) || wedding(v)) && !tableTime;
        const blend=(joining || elapsed>=0 ? 1 : enter)*depart*ease(age/1.6);
        x+=(dest.x-x)*blend; z+=(dest.z-z)*blend;
      } else if ((wedding(v) || v.poll || reception(v)) && p.exit==null) {
        // This trip isn't joining the event. Both through traffic and
        // callers to the closed market keep outside the last row.
        const r=v.poll ? 3.94 : 3.74;
        const f=ease(Math.min(layout.age,layout.left)/2.6);
        perimeter=r*f;
        let theta=near>0.01 ? Math.atan2(x,z) : p.id*2.4;
        if (atGate && near<4.6) {
          const before=route.path[mid-1] || route.path[mid+1];
          const after=route.path[mid+1] || before;
          if (before) {
            const along=a===origin ? left : left-Math.hypot(b.x-a.x,b.z-a.z);
            const arc=turnTo(bearing(before),bearing(after),ease(0.5+along/(2*r)));
            theta=turnTo(theta,arc,f*ease((4.6-near)/0.8));
          }
        }
        if (near<4.6) {
          const distance=Math.max(near,perimeter);
          x=distance*Math.sin(theta); z=distance*Math.cos(theta);
        }
      } else if (atGate && near<3.49 && !horse) {
        // Passing traffic takes the perimeter of the green.
        const before=route.path[mid-1] || route.path[mid+1];
        const after=route.path[mid+1] || before;
        if (before) {
          // Unwrap the lane distance through zero. Using the lateral
          // walking offset here would skip a section of the arc.
          const signed=a===origin ? left : left-Math.hypot(b.x-a.x,b.z-a.z);
          const along=ease(0.5+signed/6.98);
          const theta=turnTo(bearing(before),bearing(after),along);
          const r=3.49-((tableTime?0.13:0.76)*Math.sin(Math.PI*along));
          x=r*Math.sin(theta); z=r*Math.cos(theta);
        }
      }
    }
    if (p.exit!=null && p.to===0 && t>=p.arrive) {
      const dest=wayOut(v,p.exit);
      const leaving=attending(v,p);
      const since=leaving ? 7-(v.gathering[3]-t) : 7;
      const delay=((p.id*17)%13)/11;
      const blend=ease((since-delay)/(3.27+(p.exit%4)*0.44));
      if (leaving && (wedding(v) || feast(v))) {
        // Peel directly away from the table at different times. Guests
        // at its ends clear first, leaving the aisle free for others.
        const seat=chairAt(green(v,t),v.gathering[4].indexOf(p.id));
        const walk=ease((since-delay-(1.38-Math.abs(seat.x))*0.44)/3.18);
        const across=ease(walk*1.61);
        const clear=ease((walk-0.39)/0.61);
        x=seat.x+(dest.x-seat.x)*across;
        z=seat.z+(dest.z-seat.z)*clear;
      } else {
        x+=(dest.x-x)*blend;
        z+=(dest.z-z)*blend;
      }
      angle=Math.atan2(dest.x-x,dest.z-z);
      moving=blend>0 && blend<1;
    }
    const study=lesson(v,p,t);
    if (study) {
      const site=v.map.sites[p.to], teacher=p.job===p.to;
      const i=v.people.filter(q=>pupil(q) && q.to===p.to).indexOf(p);
      const seat=teacher ? 0.16 : [0,-0.59,0.59,-1.18,1.18][i%5];
      const f=ease(Math.min(t-p.arrive,p.until-t)/1.45);
      x+=(site.x+seat-x)*f;
      z+=(site.z+(teacher ? 1.42 : 2.06+0.58*Math.floor(i/5))-z)*f;
      angle=teacher ? 0 : Math.atan2(site.x+0.16-x,site.z+1.42-z);
      moving=f<1;
      const play=recess(v,p,t);
      if (play) {
        x+=(play.x-x)*play.f;
        z+=(play.z-z)*play.f;
        angle=play.f===1 ? play.angle : (play.f===0 || p.until-t>2.2 ? Math.PI/2 : -Math.PI/2);
        moving=true;
      }
    }
    // Keep feet on the pier even at the outermost mooring.
    const edge = v.map.bridge;
    const px = Math.abs(z - edge.bz) < 0.96 ? Math.max(edge.end + 0.09, x) : x;
    const pace=t<p.arrive && !(v.gathering?.[2]===0 && Math.hypot(x,z)<3.5)
      ? route.length/(p.arrive-p.depart) : 0;
    return { work, study, x: px, z, y: v.map.ground(px, z), angle, tangent, glance, moving, pace, running:pace>1.7, spectator, priority, aisle, voting, perimeter };
  }
  const activities=(typeof module==='undefined'?activityBook:require('./activities'))({
    mentor,apprentice,attending,repairing,mounted,gardenVisit,recess,person,name,role,invited,netTrip,workWish,note,forecast,interaction,
  });
  return {
    activities,
    first,
    last,
    traits,
    wishes, workWish,
    story,
    wardrobe, outfit, clothingSeason, occasionSeason,
    hasRod,
    catches, afloat,
    meal,
    visitor, parish, mounted, saddle, mountPose, smithing, hallSession, atHall,
    delivery, marketTask,
    innSeat, sitAt, interaction,
    reception, delegation, procession, ballot, tally, pollLength, founding, festivalLength, danceRings, danceStep, danceFigure, vows, weddingPhase, weddingSpot, green, chairAt,
    newlywed,
    seasons,
    weather, forecast, damage, repairing, swim, snowball, seasonAt,
    mentor, apprentice, masculine, waiting, pregnancy, carrier,
    construction, builders, workSpot, yearAt, yearLength, quarter, buildWork, stoneWear,
    create,
    founders,
    kin,
    familyTree,
    branchesOf,
    relative, recorded,
    trade,
    stone,
    graveAt, epitaph,
    attending,
    registerLimit, restoreMill, openSquare, lesson, recess, yardDuty, gardenVisit, threshold, yieldToHorse, separate, steer, advanceWalk, walkFacing, playmate, journey, sharedWalks, stroll,
    step,
    position,
    person,
    name,
    role,
    action, favouriteActivity,
    words, speaking, talkWindow,
    homes,
    tendHouses,
    additions,
    weathering, vacancy,
    fields,
    buildings,
    capacity,
  };
})(typeof module === 'undefined' ? Land : require('./land'));
if (typeof module !== 'undefined') module.exports = Village;
