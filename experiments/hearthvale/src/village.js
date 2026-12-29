const Village = ((land) => {
  const first =
    'Ada Agnes Alice Ansel Alys Auden Basil Bea Bram Brigid Cedric Clara Cora Edric Edwin Elsie Elwin Emmet Ewan Felix Finn Flora Freya Giles Gwen Hal Hazel Hugh Ida Ivo Joan Kit Leo Lila Linna Lotte Maud Merry Mina Nell Ned Oren Oswin Otto Pip Poppy Robin Rosa Rowan Rue Sage Silas Tilda Tom Willa Winn'.split(
      ' ',
    );
  const last =
    'Reed Bell Vale Finch Marsh Ash Moss Ward Wood Shaw Lake Ford Hill Clay Hay Fox Brook Dale West Swift'.split(
      ' ',
    );
  const traits = ['Outgoing', 'Diligent', 'Reflective'];
  const wishes = ['Their own way', 'Seek company', 'Lend a hand', 'Find quiet'];
  const seasons = ['Spring', 'Summer', 'Autumn', 'Winter'];
  const trades = {
    'The Stag Inn': ['Innkeeper', 'Serving supper'],
    Bakehouse: ['Baker', 'Baking loaves'],
    Windmill: ['Miller', 'Grinding grain'],
    Smithy: ['Smith', 'Mending tools'],
    Weaver: ['Weaver', 'Weaving linen'],
    Field: ['Farmer', 'Tending crops'],
    Woodland: ['Forester', 'Gathering firewood'],
    'Fishing pier': ['Fisher', 'Casting a line'],
  };
  const seasonAt = (t) => Math.floor(t / 15) % 4;
  const yearAt = (t) => 1 + Math.floor(t / 60);
  const person = (v, id) => v.people.find((p) => p.id === id);
  const buildings = (v) => v.map.sites.filter((s) => v.built.includes(s.id));
  const homes = (v) => buildings(v).filter((s) => s.type === 'Cottage');
  const fields = (v) => buildings(v).filter((s) => s.type === 'Field');
  // New fields are further from the green, on less productive marginal land.
  function yieldOf(v) {
    const farms = fields(v).length;
    return (
      8 + Math.min(3, farms) * [9, 7, 8][v.map.kind] + Math.max(0, farms - 3) * [5, 3, 4][v.map.kind]
    );
  }
  const capacity = (v) => Math.min(homes(v).length * 4, yieldOf(v));
  const name = (p) => first[p.first] + ' ' + last[p.last];
  const role = (v, p) =>
    p.age < 16 ? 'Child' : p.age >= 65 ? 'Elder' : trades[v.map.sites[p.job]?.type]?.[0] || 'Helper';
  const place = (v, p) => v.map.sites[p.to];
  const action = (v, p) => {
    const other = person(v, p.withId);
    if (p.arrive > v.tick) return 'Walking to ' + place(v, p).label;
    if (other && other.to === p.to && other.until > v.tick)
      return ['Chatting with ', 'Helping ', 'Disagreeing with '][p.meeting] + first[other.first];
    if (v.project?.id === p.to) return 'Helping with construction';
    if (p.to === p.home) return 'Resting at home';
    if (p.age < 16) return 'Playing outside';
    if (p.job && p.to === p.job && place(v, p).type === 'Field')
      return ['Sowing seed', 'Tending crops', 'Gathering the harvest', 'Mending fences'][
        seasonAt(v.tick)
      ];
    if (p.job && p.to === p.job) return trades[place(v, p).type]?.[1] || 'Helping out';
    if (p.to === 0) return 'Browsing the market';
    return 'Visiting ' + place(v, p).label;
  };
  function words(v, p) {
    const other = person(v, p.withId);
    if (!other) return '';
    const task = place(v, p);
    const friendship = p.links.find((l) => l[0] === other.id)?.[1] || 0;
    const chat =
      friendship >= 3
        ? [
            'Come round for stew this evening.',
            'I saved you the first loaf.',
            'I was hoping to see you today.',
          ]
        : [
            'Have you heard the news from the inn?',
            'Will you be at the market?',
            'Fine weather for a walk.',
          ];
    const quarrel = [
      'That was my turn at the well!',
      'We’ve been over this before.',
      'You still owe me a favour.',
    ];
    const help = {
      Field: ['I’ll take the next row.', 'Let me carry that basket.'],
      Windmill: ['Hold the sack open for me.', 'That millstone needs dressing.'],
      Bakehouse: ['I’ll knead the next batch.', 'Watch the oven while I fetch wood.'],
      Smithy: ['I’ll work the bellows.', 'Pass the tongs, please.'],
      Weaver: ['I’ll wind the thread.', 'A little more slack, please.'],
      'Fishing pier': ['I’ll haul in the net.', 'I can mend that tear.'],
    };
    const lines =
      p.meeting === 2
        ? quarrel
        : p.meeting === 0
          ? chat
          : task.id === v.project?.id
            ? ['Hold that beam steady.', 'I’ll fetch the next timber.']
            : help[task.type] || ['I’ll take the other end.', 'Two pairs of hands are better than one.'];
    return lines[(p.id + other.id + p.arrive + 100) % lines.length];
  }
  function note(v, text, subject = 0) {
    v.news.unshift([v.tick, text, subject]);
    v.news.length = Math.min(24, v.news.length);
  }
  function roll(v) {
    v.rng = (Math.imul(1664525, v.rng) + 1013904223) >>> 0;
    return v.rng / 4294967296;
  }
  const pick = (v, a) => a[Math.floor(roll(v) * a.length)];
  function create(seed = land.firstSeed, kind = 0) {
    const map = land.make(seed, kind);
    const v = {
      map,
      tick: 0,
      rng: seed,
      next: 1,
      food: 55,
      news: [],
      people: [],
      built: map.sites.filter((s) => !s.required).map((s) => s.id),
      project: null,
    };
    const cottages = homes(v),
      families = cottages.map(() => Math.floor(roll(v) * last.length));
    for (const [i, age] of [
      27, 31, 26, 39, 42, 45, 32, 23, 35, 55, 48, 67, 21, 73, 4, 8, 16, 12, 20, 60, 9,
    ].entries()) {
      add(v, age, cottages[i % 7].id, families[i % 7]);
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
    note(v, map.name + ' begins with seven households and three fields.');
    for (let i = 0; i < 8; i++) {
      const a = v.people[i],
        b = v.people[i + 7];
      link(a, b, i === 1 ? -3 : 3);
      link(b, a, i === 1 ? -2 : 2);
    }
    plan(v);
    return v;
  }
  function add(v, age, home, family) {
    const id = v.next++;
    let f = Math.floor(roll(v) * first.length);
    while (v.people.some((p) => p.first === f)) f = (f + 1) % first.length;
    const p = {
      id,
      first: f,
      last: family,
      age,
      span: 68 + Math.floor(roll(v) * 21),
      home,
      job: 0,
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
  function employ(v) {
    const work = buildings(v).filter((s) => s.type in trades);
    const adults = v.people.filter((p) => p.age >= 16 && p.age < 65);
    for (const p of v.people) if (!adults.includes(p)) p.job = 0;
    // Keep specialists in their posts and fill vacancies from the farms.
    for (const s of work.filter((s) => s.type !== 'Field')) {
      if (adults.some((p) => p.job === s.id)) continue;
      const hire = adults.find((p) => !p.job) || adults.find((p) => v.map.sites[p.job].type === 'Field');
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
    }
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
  function meet(v, a) {
    const b = v.people.find(
      (p) => p !== a && p.to === a.to && p.arrive <= v.tick && p.until > v.tick && !p.withId,
    );
    if (!b) return;
    const working = !!a.to && (a.to === v.project?.id || a.to === a.job || a.to === b.job);
    const feeling = a.links.find((l) => l[0] === b.id)?.[1] || 0;
    const clash = roll(v) < (feeling < 0 ? 0.6 : a.trait === b.trait ? 0.09 : 0.21);
    const change = clash ? -2 : 1;
    const affinity = link(a, b, change);
    link(b, a, clash ? -1 : 1);
    a.withId = b.id;
    b.withId = a.id;
    a.meeting = b.meeting = clash ? 2 : working ? 1 : 0;
    if (working && !clash) v.food = Math.min(150, v.food + 0.45);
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
      );
  }
  function leave(v, p) {
    const other = person(v, p.withId);
    if (other?.withId === p.id) other.withId = 0;
    p.withId = 0;
    const preference = p.wish || p.trait + 1;
    const choices = [0, p.home, p.job, p.job];
    if (preference === 1) {
      const friend = person(v, p.links.find((l) => l[1] >= 2)?.[0]);
      choices.push(
        0,
        friend?.to ?? 0,
        friend?.home ?? v.map.sites.find((s) => s.type === 'The Stag Inn').id,
      );
    } else if (preference === 2) choices.push(p.job, p.job, p.job);
    else choices.push(p.home, p.home, v.map.sites.at(-1).id);
    if (v.project && p.age >= 16 && p.age < 65 && preference !== 3) choices.push(v.project.id);
    p.from = p.to;
    const destinations = choices.filter((id) => id !== p.from);
    const avoid = p.links.filter((l) => l[1] < -1).map((l) => person(v, l[0])?.to);
    const preferred = destinations.filter((id) => id === p.home || id === p.job || !avoid.includes(id));
    p.to = pick(v, preferred.length ? preferred : destinations);
    p.depart = v.tick;
    p.arrive = v.tick + Math.max(1, Math.ceil(v.map.routes[p.from][p.to].length / 1.65));
    p.until = p.arrive + 3 + Math.floor(roll(v) * 5);
  }
  function plan(v) {
    if (v.project || v.food < 12) return;
    const site = v.map.sites
      .filter((s) => !v.built.includes(s.id) && s.required <= v.people.length + 2)
      .sort((a, b) => a.required - b.required)[0];
    if (site) {
      v.project = { id: site.id, work: 0 };
      note(v, 'The neighbours laid foundations for ' + site.label + '.');
    }
  }
  function depart(v, p, reason) {
    v.people.splice(v.people.indexOf(p), 1);
    for (const q of v.people) {
      q.links = q.links.filter((l) => l[0] !== p.id);
      if (q.withId === p.id) q.withId = 0;
    }
    note(v, name(p) + reason);
  }
  function season(v) {
    const count = v.people.length;
    const supply = yieldOf(v);
    const farmers = v.people.filter((p) => role(v, p) === 'Farmer').length;
    const productivity = Math.min(1, 0.64 + farmers * 0.04);
    const harvest =
      supply * productivity * (0.65 + roll(v) * 0.5) * [0.9, 1.08, 1.7, 0.32][seasonAt(v.tick)];
    v.food = Math.min(150, Math.max(0, v.food + harvest - count));
    if (seasonAt(v.tick) === 0) {
      for (const p of [...v.people]) {
        p.age++;
        if (p.age >= p.span) depart(v, p, ' passed away aged ' + p.age + '.');
      }
    }
    if (v.food < 2 && v.people.length > 14) {
      const mover = pick(
        v,
        v.people.filter((p) => p.age >= 18 && p.age < 40),
      );
      if (mover) depart(v, mover, ' moved away after a poor harvest.');
    }
    const room = capacity(v) - v.people.length;
    if (
      room > 0 &&
      (v.food > 10 || v.people.length < 16) &&
      roll(v) < Math.min(0.82, 0.18 + room * 0.065)
    ) {
      const available = homes(v).filter((h) => v.people.filter((p) => p.home === h.id).length < 4);
      const parent = pick(
        v,
        v.people.filter((p) => p.age >= 21 && p.age < 44 && available.some((h) => h.id === p.home)),
      );
      const birth = parent && roll(v) < 0.63 && v.people.length >= 16;
      const p = birth
        ? add(v, 0, parent.home, parent.last)
        : add(v, 19 + Math.floor(roll(v) * 16), pick(v, available).id, Math.floor(roll(v) * last.length));
      if (birth) {
        link(parent, p, 5);
        link(p, parent, 5);
      }
      note(
        v,
        birth
          ? name(p) + ' was born at ' + v.map.sites[p.home].label + '.'
          : name(p) + ' moved into ' + v.map.sites[p.home].label + '.',
        p.id,
      );
    }
    employ(v);
    plan(v);
  }
  function step(v) {
    v.tick++;
    for (const p of v.people) {
      if (p.until <= v.tick) leave(v, p);
      else if (p.arrive === v.tick && !p.withId) meet(v, p);
      if (p.arrive <= v.tick && p.job && p.to === p.job) v.food = Math.min(150, v.food + 0.028);
    }
    if (v.project) {
      const builders = v.people.filter(
        (p) => p.arrive <= v.tick && p.to === v.project.id && p.age >= 16 && p.age < 65,
      );
      v.project.work += builders.length;
      if (v.project.work >= 27) {
        const id = v.project.id;
        v.built.push(id);
        note(v, 'The village finished ' + v.map.sites[id].label + '.', builders[0].id);
        v.project = null;
        employ(v);
      }
    }
    if (v.tick % 15 === 0) season(v);
  }
  function position(v, p, t) {
    const route = v.map.routes[p.from][p.to];
    const progress = Math.max(0, Math.min(1, (t - p.depart) / (p.arrive - p.depart || 1)));
    let left = route.length * progress;
    let a = route.path[0],
      b = a;
    for (b of route.path) {
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      if (left <= d && d > 0) break;
      left -= d;
      a = b;
    }
    const angle = Math.atan2(b.x - a.x, b.z - a.z);
    const spread = (id) => (id === 0 ? 1.05 : 0.37);
    const radius = spread(p.from) * (1 - progress) + spread(p.to) * progress;
    const x = a.x + Math.sin(angle) * left + Math.sin(p.id * 2.4) * radius;
    const z = a.z + Math.cos(angle) * left + Math.cos(p.id * 2.4) * radius;
    // Keep feet on the pier even at the outermost mooring.
    const edge = v.map.bridge;
    const px = Math.abs(z - edge.bz) < 0.96 ? Math.max(edge.end + 0.09, x) : x;
    return { x: px, z, y: v.map.ground(px, z), angle, moving: t < p.arrive };
  }
  return {
    first,
    last,
    traits,
    wishes,
    seasons,
    seasonAt,
    yearAt,
    create,
    step,
    position,
    person,
    name,
    role,
    action,
    words,
    homes,
    fields,
    buildings,
    capacity,
  };
})(typeof module === 'undefined' ? Land : require('./land'));
if (typeof module !== 'undefined') module.exports = Village;
