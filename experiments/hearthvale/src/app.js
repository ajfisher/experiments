(async () => {
  const $ = (id) => document.getElementById(id),
    V = Village;
  const paths = {
    check:'M4 13l5 5L20 6',
    seat:'M5 4h14v5H5zM6 9v4m12-4v4M3 13h18v3H3zM6 16v4m12-4v4',
    paw:'M5 18Q5 15 9 13Q12 8 15 13Q19 15 19 18Q19 22 14 20Q12 19 10 20Q5 22 5 18ZM4 8C1 8 2 14 5 13C7 13 6 8 4 8ZM9 3C6 3 7 9 9 9S12 3 9 3ZM15 3C12 3 13 9 15 9S18 3 15 3ZM20 8C18 8 17 13 19 13C22 14 23 8 20 8Z',
    people:
      'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M8.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M16 4a3.5 3.5 0 0 1 0 7m1 3q5 1 5 6v1',
    house: 'M2 11 12 3l10 8M5 9v12h14V9M10 21v-7h4v7',
    book: 'M12 6Q8 3 2 5v15q5-2 10 1 5-3 10-1V5q-6-2-10 1v15',
    grave: 'M2 21h20M4 21v-9a5 5 0 0 1 10 0v9M9 11v5m-2-3h4M16 15q2 2 4 0M18 20v-8m-2-1q-1-5 2-9 5 6 2 13',
    quill: 'M3 21Q8 14 16 8M6 17Q6 9 12 6L13 9L15 5L22 2L20 10L16 12L19 12Q15 17 6 17M1 22q6-2 13-1',
    dice: 'M3 5Q3 3 5 3H19Q21 3 21 5V19Q21 21 19 21H5Q3 21 3 19ZM7 7h.2M17 7h.2M12 12h.2M7 17h.2M17 17h.2',
    down: 'm5 9 7 7 7-7',
    back: 'm14 5-7 7 7 7',
    next: 'm9 5 7 7-7 7',
    camera: 'M4 7h3l2-3h6l2 3h3q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0M18.5 10h.1',
    save: 'M3 4Q3 3 5 3H16L21 8V20Q21 21 19 21H4Q3 21 3 20ZM7 3V10H16V3M7 21V14H17V21M13 5V8',
    share:
      'M9 11l7-4m-7 6 7 4M6 15a3 3 0 1 0 0-6 3 3 0 1 0 0 6M18 8a3 3 0 1 0 0-6 3 3 0 1 0 0 6M18 22a3 3 0 1 0 0-6 3 3 0 1 0 0 6',
    help: 'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3v.2',
    expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
    plus: 'M5 12h14M12 5v14',
    minus: 'M5 12h14',
    close: 'M5 5l14 14M5 19 19 5',
    pause: 'M8 5v14m8 0V5',
    play: 'M6 4l13 8-13 8z',
    compass: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M16.6 7.4l-3 6.2-6.2 3 3-6.2z',
    follow: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v6m0 10v6M1 12h6m10 0h6',
  };
  // The date carries a botanical illustration like the corner of a calendar.
  const branch = (content) =>
    `<svg viewBox="0 0 48 48" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${content}</svg>`;
  const blossom = (x,y,r) => `<g transform="translate(${x} ${y}) scale(${r})">
    <path fill="#f8d9ca" d="M0-3C-6-14-11-3-5 0C-15 4-5 11-2 6C3 15 7 6 5 3C15 2 10-6 5-4Q5-11 0-3"/>
    <path fill="#fff5db" d="M-1 1Q-7-2-5-5T1-2Q6-9 6-3L3 0Q12-1 6 4L2 2Q4 10-1 6L-2 3Q-10 7-6 2Z"/>
    <circle r="2.5" fill="#e3a746"/></g>`;
  const seasons = {
    Spring: branch(`<path stroke="#dfb877" stroke-width="2" d="M9 45Q19 25 37 10M21 27Q25 17 16 9M16 34L37 27"/>
      <path fill="#9eb974" d="M13 36Q0 32 4 19Q16 24 13 36M15 36Q28 31 32 42Q21 45 15 36M25 18Q21 6 31 3Q32 10 25 18M31 24Q38 12 46 18Q42 24 31 24"/>
      <path stroke="#e2db92" d="M6 23L13 35M18 37L29 41M27 13L29 6"/>
      ${blossom(35,10,.79)}${blossom(14,13,.99)}${blossom(34,29,.88)}
      <circle fill="#ffe4ab" cx="26" cy="24" r="2"/>`),
    Summer: branch(`<path stroke="#d6ae62" stroke-width="1.9" d="M11 46L34 7M12 43L11 14M18 40L39 26"/>
      <path fill="#98a961" d="M12 45Q1 42 1 27Q11 32 12 45M16 44Q28 34 41 37Q34 44 16 44"/>
      <g transform="rotate(30 28 17)" fill="#f0c064" stroke="#f8d690">
      <path d="M28 8q-5-6 0-12q5 7 0 12"/>
      ${[5,12,19].map(y=>`<path d="M27 ${y+8}q-7-2-6-10q7 4 6 10m2 1q8-4 7-11q-7 4-7 11"/>`).join('')}</g>
      <path fill="#efd797" d="M11 20Q4 15 10 8Q15 13 11 20M13 25Q13 15 19 16Q19 22 13 25M23 35Q29 22 34 24Q32 32 23 35M36 29Q35 23 46 21Q44 29 36 29"/>`),
    Autumn: branch(`<path stroke="#dfb877" stroke-width="2.2" d="M5 43L36 10M14 34L34 33"/>
      <path fill="#cf7139" d="M14 33Q2 30 6 24L13 23Q3 9 17 14Q14 5 21 5L26 10Q34-2 39 7Q45 15 36 17Q48 25 32 26Q30 32 14 33"/>
      <path fill="#edab51" d="M14 33Q1 32 6 24L14 24Q4 10 17 14Q17 2 23 7L25 12Q33-1 39 7Z"/>
      <path stroke="#ffda91" stroke-width="1.45" d="M11 36L36 10M26 20L23 12M21 25L32 23M17 30L15 21"/>
      <path fill="#d4a35a" d="M28 34Q26 41 38 45Q43 38 37 32Z"/>
      <path fill="#996244" stroke="#ffda91" d="M26 37Q26 28 33 29Q39 30 40 34Z"/>`),
    Winter: branch(`<path stroke="#d0bb8e" stroke-width="2" d="M6 42L37 8M18 29L14 9M11 37L35 33"/>
      <path fill="#75a199" d="M17 26L7 22L9 18L4 11L11 12L14 4L18 11L24 11L19 18ZM21 34L31 27L33 31L44 30L39 38L41 44L32 40L29 43ZM25 21L25 9L29 10L34 1L37 8L45 8L40 15L43 20L33 18Z"/>
      <path stroke="#dfefe6" stroke-width="2.6" d="M5 11L11 12L14 5M26 10L30 10L34 3M30 29L34 32L43 30"/>
      <g fill="#d66651" stroke="#ffb594"><circle cx="18" cy="27" r="4"/><circle cx="26" cy="25" r="4"/><circle cx="23" cy="33" r="3.8"/></g>
      <path stroke="#fff7e9" stroke-width="2" d="M16 25h2M24 23h2M21 31h2"/>`),
  };
  const icon = (id) =>
    `<svg viewBox="0 0 24 24" fill="${id === 'play' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${id === 'pause' ? 4 : 1.75}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`;
  document.querySelectorAll('[data-icon]').forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
  let timer;
  function toast(message) {
    $('notice').textContent = message;
    $('notice').hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => ($('notice').hidden = true), 3500);
  }
  const key = 'hearthvale-v1';
  let v, archive, db, restored = false,
    shared = false, fromFile = false,
    paused = false,
    speed = 1,
    fraction = 0,
    clock = 0;
  if (location.hash) {
    try {
      v = await Share.decode(location.hash);
      shared = true;
      paused = true;
    } catch {
      toast('Could not open this village code.');
    }
  }
  if (!v) {
    try {
      v = Share.unpack(localStorage.getItem(key));
      restored = true;
    } catch {
      v = V.create();
    }
  }
  function archiveUnavailable() {
    db = null;
    if (!shared) toast('Older records are available for this session only.');
  }
  try {
    db = await Chronicle.open();
    archive = new Chronicle(v, restored ? await Chronicle.read(db) : []);
  } catch {
    archiveUnavailable();
    archive = new Chronicle(v);
  }
  // A negative id bookmarks the family tree rooted at that villager.
  const favouriteKey=key+'-favourites', favourites=new Set();
  if (restored && !shared) try {
    const marks=JSON.parse(localStorage.getItem(favouriteKey));
    if (marks?.village===archive.village)
      for (const id of marks.ids) if (Number.isInteger(id)) favourites.add(id);
  } catch { /* Local storage is optional. */ }
  function saveFavourites() {
    if (shared) return;
    try {
      localStorage.setItem(favouriteKey,JSON.stringify({village:archive.village,ids:[...favourites]}));
    } catch { toast('Favourites are available for this visit only.'); }
  }
  const arrival = $('arrival');
  function save() {
    if (shared || !arrival.hidden) return;
    try {
      localStorage.setItem(key, Share.pack(v));
      if (db) archive.save(db).catch(archiveUnavailable);
    } catch {
      if (!save.warned) {
        toast('Autosave unavailable. Use Share to keep a copy.');
        save.warned = true;
      }
    }
  }
  addEventListener('pagehide', save);
  addEventListener('hashchange', () => location.reload());
  let selection = null,
    panel = null,
    following = false,
    historyStack = [],
    detour = null,
    seen = v.news[0]?.[0] || 0;
  const lastStop = 4;
  const walkProgress = step => (step + 1) + ' of ' + (lastStop + 1);
  const tried = new Set();
  function practice(action) {
    if (panel !== 'tour' || selection.step !== 1 || tried.has(action)) return;
    tried.add(action);
    const mark = $('practice-' + action);
    mark.textContent = '✓';
    mark.setAttribute('aria-label','Tried');
  }
  let view;
  try {
    view = valleyView(
      $('scene'),
      (pick) => {
        if (!arrival.hidden || panel==='bench') return;
        if (pick) practice('Select');
        if (pick?.person) inspect(pick.person);
        else if (pick) open('site',pick);
        else if (panel !== 'tour' && !selection?.visit) dismiss();
      },
      () => {
        following = false;
        refresh();
      },
      practice,
    );
  } catch (e) {
    $('loading').textContent = 'Hearthvale needs a browser with WebGL enabled.';
    throw e;
  }
  function setPaused(flag) {
    paused = flag;
    $('pause').innerHTML = icon(flag ? 'play' : 'pause');
    $('pause').title = (flag ? 'Play' : 'Pause') + ' (Space)';
    $('pause').setAttribute('aria-label', flag ? 'Play' : 'Pause');
    if ((panel==='site' || panel==='village') && v.benchMoves) refresh();
  }
  setPaused(paused);
  function paint() {
    // The preview can replace v with a fresh snapshot between frames.
    if (arrival.hidden) v.archive = archive;
    $('name').textContent = v.map.name;
    $('count').textContent = v.people.length + ' villagers';
    $('homes').textContent = V.homes(v).length + ' homes';
    const season = V.seasons[V.seasonAt(v.tick)];
    $('season').textContent = season;
    const weather = V.weather(v), sky=V.forecast(v);
    $('spell').hidden=!sky.active;
    $('spell').textContent=sky.active?sky.title:'';
    $('date').title = [weather.summer,weather.winter].join(' · ');
    const illustration = $('seasonIcon');
    if (illustration.dataset.season !== season) {
      illustration.innerHTML = seasons[season];
      illustration.dataset.season = season;
    }
    $('year').textContent = 'Year ' + V.yearAt(v.tick);
    const gathering = $('gathering');
    gathering.hidden = !v.gathering;
    if (v.gathering) {
      const [occasion, id, where] = v.gathering;
      const p = V.relative(v, id);
      const spouse = p && V.relative(v, p.partner);
      const label = V.green(v).label || (
        occasion === 'Celebrating the wedding of' && spouse
          ? V.first[p.first] + ' & ' + V.first[spouse.first] + ' · ' + (V.weddingPhase(v)==='Gathering' ? 'Guests arriving' : V.weddingPhase(v))
          : occasion + ' ' + V.name(p));
      gathering.innerHTML = icon('people') + label + icon('next');
      gathering.onclick = () => goTo(where);
    }
    $('dot').hidden = !v.news.length || v.news[0][0] <= seen;
    if (panel === 'tour' && selection.person && !V.person(v,selection.person)) walk(selection.step);
    if (panel === 'person' || panel === 'site' || panel === 'roster' || panel === 'places' || panel === 'news' ||
        panel==='bench' || (panel==='village' && $('body').querySelector('[data-cancel-move]'))) refresh();
  }
  function dismiss() {
    if (!detour) return close();
    const { step, person, scroll } = detour;
    detour = null;
    if (step!=null) return walk(step,person);
    open('help');
    $('body').scrollTop = scroll;
  }
  function close() {
    detour = null;
    if (panel === 'tour') view.reset();
    selection = null;
    panel = null;
    visitBar();
    historyStack = [];
    following = false;
    view.follow(null);
    $('panel').hidden = true;
    for (const id of ['roster', 'places', 'news']) $(id).setAttribute('aria-expanded', 'false');
  }
  function open(type, subject = null, back = false) {
    if (type==='tour') detour = null;
    else if (panel==='tour') detour = selection;
    else if (panel==='help' && !back && !detour) detour = { scroll:$('body').scrollTop };
    if (!back) {
      if (panel && panel !== 'tour' && panel !== 'help' && subject) historyStack.push([panel, selection]);
      else historyStack = [];
    }
    following = false;
    view.follow(null);
    selection = subject;
    panel = type;
    if (panel === 'news' && !back) chapter = null;
    for (const id of ['roster', 'places', 'news']) $(id).setAttribute('aria-expanded', String(panel === id || (id==='roster' && panel==='animals')));
    $('panel').hidden = false;
    const resume = $('resumeGuide');
    resume.hidden = !detour;
    if (detour) resume.innerHTML = icon('back') + (detour.step!=null ?
      'Return to walk · ' + walkProgress(detour.step) : 'Return to Field guide');
    $('back').hidden = type === 'tour' ? subject.step === 0 : !historyStack.length;
    $('body').scrollTop = 0;
    refresh(true);
  }
  // Use real people and places from the active village, without issuing
  // orders or changing playback. A walk can be left at any point.
  const isFriend = score => score >= 3;
  function findGuide() {
    // Prefer a resident who can introduce both a relative and a friend.
    const residents = v.people.filter(p => p.age >= 3);
    const family = residents.filter(p => V.kin(v,p).length);
    const friend = p => p.links.some(([id, n]) => isFriend(n) && V.person(v,id));
    return family.find(p => p.job && friend(p)) || family.find(friend) ||
      family.find(p => p.links.length) || family[0] || residents.find(friend) || residents[0];
  }
  function walk(step=0,person=null) {
    if (step === 0) tried.clear();
    const subject = { step };
    if (step === 1) subject.site = v.built.includes(v.map.newMill) ? v.map.newMill : v.map.oldMill;
    if (step === 2 || step === 3) {
      const guide = (person && V.person(v,person)) || findGuide();
      if (guide) subject.person = guide.id;
    }
    open('tour',subject);
    if (subject.site != null) view.locate(v.map.sites[subject.site]);
    else if (subject.person) {
      following = true;
      view.follow(subject.person);
    } else view.reset();
    $('walkNext').focus({preventScroll:true});
  }
  function inspect(id) {
    open('person', { person: id });
  }
  function site(id) {
    open('site', { site: id });
  }
  function toggleFollow() {
    following = !following;
    view.follow(following ? selection.person : null);
    refresh();
  }
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');
  function face(p) {
    const fill = hex(Models.skin[p.first % 4]);
    const hair = p.age >= 65 ? '#c4bdb1' : hex(Models.hair[p.last % 5]);
    const { robe, hat, beard, trim, hairStyle } = Models.look(p, p.died != null || p.left != null ? V.trade(v, p) : V.role(v, p),V.occasionSeason(v,p),v.mayor===p.id);
    const shirt = hex(robe);
    return `<svg class="face" viewBox="0 0 40 40" aria-hidden="true">
      <path fill="${shirt}" d="M2 42q2-14 18-14t18 14z"/>
      <path fill="#ecdab9" d="M12 29l8 8 8-8z"/>
      <path fill="${hair}" d="M8 ${[1,2].includes(hairStyle)?34:25}Q2 5 20 5t12 21z"/>
      <ellipse cx="20" cy="18" rx="10" ry="12" fill="${fill}"/>
      <path fill="${hair}" d="M9 17Q6 5 19 5t12 12q-7-1-10-6-5 5-12 6"/>
      <path d="M16 19v1m8-1v1" stroke="#382b1c" stroke-width="2" stroke-linecap="round"/>
      <path d="M18 25q2 1 4 0" fill="none" stroke="#904438"/>
      ${beard===1 ? `<path stroke="${hair}" stroke-width="2" d="M15 24q5-3 10 0"/>` : beard ? `<path fill="${hair}" d="M10 21q10 9 20 0Q27 33 20 33T10 21"/>` : ''}
      ${hat === 'linen' || hat === 'cap' || hat === 'hood' ? `<path fill="${hat === 'linen' ? '#f1deba' : hex(trim)}" d="M8 15Q8 3 20 3t12 12q-12-5-24 0"/>` : ''}
      ${hat === 'band' ? `<path d="M9 13Q20 10 31 13" stroke="${hex(trim)}" stroke-width="3" fill="none"/>` : ''}
      ${hat === 'bonnet' ? `<ellipse cx="18" cy="9" rx="15" ry="6" fill="${hex(trim)}"/>` : ''}
      ${hat === 'straw' ? '<path fill="#dbb066" d="M3 14l8-3 2-7h14l2 7 8 3z"/>' : ''}
    </svg>`;
  }
  const occupation=p=>(v.mayor===p.id ? 'Mayor · ' : '')+
    (V.mentor(v,p)?'Apprentice '+V.role(v,V.mentor(v,p)).toLowerCase():V.role(v,p));
  const row = (p, sub) =>
    `<button class="row" data-person="${p.id}">${face(p)}<span>${V.name(p)}<small>${sub || occupation(p) + ' · Age ' + p.age}</small></span>${icon('next')}</button>`;
  const placeButton = (id, sub, jump = false) =>
    `<button class="row" data-${jump ? "place" : "site"}="${id}">${icon('house')}<span>${v.map.sites[id].label}<small>${sub}</small></span>${icon('next')}</button>`;
  const marketButton=()=>`<button class="row" data-market>${icon('house')}<span>Market green<small>North of the square</small></span>${icon('next')}</button>`;
  function conversation(p) {
    const walk=V.stroll(v,p);
    if (walk) {
      const {other,lines}=walk;
      const [a,b]=p.id<other.id?[p,other]:[other,p];
      return '<small>Walking with <button class="maker" data-jump="'+other.id+'">'+V.name(other)+'</button></small>'+
        (lines.length?'<q>'+V.first[a.first]+' · '+lines[0]+'</q><q>'+V.first[b.first]+' · '+lines[1]+'</q>':'');
    }
    if (!V.speaking(v,p)) return '';
    const words = V.words(v, p);
    const other = V.person(v, p.withId);
    if (!words || !other) return '';
    return '<q>' + words + '</q><small>' + V.first[other.first] + ' replies</small><q>' +
      V.words(v, other) + '</q>';
  }
  // Keep arbitrary chronicle text from saves out of HTML. Only known people and
  // places become buttons. An old entry can still point to a memorial.
  function linkEntry(span, [, text, subject, location, second]) {
    const links = [];
    function match(label, key, id) {
      const at = text.search(new RegExp('\\b' + label + '\\b'));
      if (at < 0 || links.some((l) => at < l.end && at + label.length > l.at)) return false;
      links.push({ at, end: at + label.length, label, key, id });
      return true;
    }
    for (const id of [subject, second]) {
      const p = V.recorded(v, id);
      if (p) match(V.name(p), 'jump', id) || match(V.first[p.first], 'jump', id);
    }
    for (const site of location != null
      ? [v.map.sites[location]]
      : v.map.sites.slice(0, v.map.yard + 1)) {
      if ((v.built.includes(site.id) || v.project?.id === site.id) &&
          (match(site.label, 'place', site.id) || (site.id===0 && v.map.square && match('Market green','place',0))))
        break;
    }
    let at = 0;
    for (const link of links.sort((a, b) => a.at - b.at)) {
      const b = document.createElement('button');
      b.dataset[link.key] = link.id;
      b.textContent = link.label;
      span.append(text.slice(at, link.at), b);
      at = link.end;
    }
    span.append(text.slice(at));
  }
  const deathDate = (p) => (p.died ? 'Year ' + V.yearAt(p.died) : 'Before the founding');
  function memorial(g) {
    return `<div class="bio">${face(g)}<div><strong>${V.trade(v, g)} · Aged ${g.age}</strong><small>${deathDate(g)}</small></div></div>
    <p>${V.epitaph(v, g)}</p>
    <button class="primary" id="locate">${icon('follow')}View resting place</button>
    ${lifeLinks(g)}${web(g)}${placeButton(g.home, 'Former home')}`;
  }
  function treeButton(p) {
    return `<button id="depth" class="outline" data-root="${p.id}" aria-haspopup="dialog" aria-expanded="false">
      ${icon('people')}View family tree ${icon('next')}</button>`;
  }
  function web(p) {
    const family = V.kin(v, p);
    if (!family.length) return '<h3>Family</h3><small>No family recorded here.</small>';
    const line = (tie, title) => {
      const group = family.filter(([, rel]) => tie.includes(rel));
      return group.length ? '<small>' + title + ' · ' +
        group.map(([q]) => V.name(q)).join(', ') + '</small>' : '';
    };
    return `<div class="web"><h3>Family</h3>${line(['Parent'],p.adopted?'Adoptive parents':'Parents')}${line(['Partner'], 'Partner')}
      ${family.filter(([q,rel])=>rel==='Child' && q.adopted).map(([q])=>'<small>Adopted child · '+V.name(q)+'</small>').join('')}
      ${V.waiting(v,p)?'<small>'+(V.masculine(p)===V.masculine(V.person(v,p.partner))?'Preparing to adopt':V.masculine(p)?'Expecting a child':'Pregnant')+'</small>':''}
      ${treeButton(p)}</div>`;
  }
  const tree = $('tree'), branches = $('branches');
  $('treeClose').onclick = () => tree.close();
  tree.onclose = () => $('depth')?.setAttribute('aria-expanded', 'false');
  function selectRelative(button) {
    const q=V.recorded(v,Number(button.dataset.jump));
    const memorial=q.died!=null;
    const description=q.left!=null ? 'Left in Year '+V.yearAt(q.left)+' · Aged '+q.age : memorial ? V.trade(v,q)+' · Aged '+q.age+' · '+deathDate(q) :
      V.role(v,q)+' · Age '+q.age+' · '+V.traits[q.trait];
    const recorded=q.left!=null || (memorial && V.stone(v,q)==null);
    const where=recorded ? 'Parish register · '+v.map.sites[q.home].label : memorial ? v.map.sites[V.stone(v,q)].label : V.action(v,q);
    const action=recorded ? 'Former home' : memorial ? 'Visit grave' : q.age<3 ? 'Visit home' : 'Find villager';
    const pedigree=$('pedigree'), close=new Set([q.id]);
    for (const path of pedigree.querySelectorAll('path[data-ties]')) {
      const ids=path.dataset.ties.split(',').map(Number);
      const selected=ids.includes(q.id);
      path.classList.toggle('traced',selected);
      if (selected) for(const id of ids) close.add(id);
    }
    for (const el of pedigree.querySelectorAll('button')) {
      el.setAttribute('aria-pressed',String(el===button));
      el.classList.toggle('related',close.has(Number(el.dataset.jump)));
    }
    $('findKin').value=String(q.id);
    $('relativeCard').innerHTML=face(q)+'<div><strong>'+V.name(q)+'</strong><small>'+description+
      '</small><small>'+(q.adopted?'Adopted · ':'')+where+'</small></div><button id="visitKin" aria-label="'+action+'">'+
      icon('compass')+'<span>'+action+'</span></button>';
    if (!button.classList.contains('root')) {
      const trace=document.createElement('button');
      trace.id='traceKin';
      trace.setAttribute('aria-label','Trace family of '+V.name(q));
      trace.innerHTML=icon('people')+'<span>Trace branch</span>';
      trace.onclick=()=>showTree(q);
      $('visitKin').before(trace);
    }
    $('visitKin').onclick=()=>{ tree.close(); if (recorded) goTo(q.home); else jump(q.id); };
  }
  // Touch and trackpads use native scrolling. Also let a mouse pull
  // the paper around by the space between cards.
  branches.onpointerdown=e=>{
    if (e.pointerType!=='mouse' || e.button || e.target.closest('button') || branches===e.target) return;
    const left=branches.scrollLeft+e.clientX, top=branches.scrollTop+e.clientY;
    branches.setPointerCapture(e.pointerId);
    branches.onpointermove=ev=>branches.scrollTo(left-ev.clientX,top-ev.clientY);
    branches.onlostpointercapture=()=>{ branches.onpointermove=null; };
  };
  function showTree(p) {
    const rows = V.familyTree(v, p);
    const width = Math.max(...rows.map((r) => r.length)) * 204 + 44;
    const height = rows.length * 134;
    const nodes = new Map(), links = [];
    rows.forEach((row, i) => row.forEach((node, j) => {
      const x = width / 2 + (j - (row.length - 1) / 2) * 204;
      nodes.set(node.p.id, { ...node, x, y: 67 + 134 * i });
    }));
    const { couples, families } = V.branchesOf(rows);
    const unions = new Set();
    for (const pair of couples) {
      const [a, b] = pair.map(id => nodes.get(id)).sort((a,b) => a.x - b.x);
      if (a.y === b.y && b.x - a.x === 204) {
        links.push(`<path class="marriage" data-ties="${pair}" d="M${a.x+88} ${a.y}h28"/>`);
        unions.add(pair.join());
      } else {
        links.push(`<path class="marriage" data-ties="${pair}" d="M${a.x} ${a.y-34}q${(b.x-a.x)/2} -42 ${b.x-a.x} ${b.y-a.y}"/>`);
      }
    }
    const lanes = new Map();
    for (const { parents, children } of families) {
      const pair = parents.map(id => nodes.get(id));
      const kids = children.map(id => nodes.get(id));
      const joined = unions.has(parents.join());
      const x = pair.reduce((sum, p) => sum + p.x, 0) / pair.length;
      const y = pair[0].y;
      const xs = [x, ...kids.map(k => k.x)];
      const l = Math.min(...xs), r = Math.max(...xs);
      if (!lanes.has(y)) lanes.set(y, []);
      const row = lanes.get(y);
      let lane = 0;
      while (row.some(b => b.lane === lane && b.r + 6 >= l && r + 6 >= b.l)) lane++;
      row.push({ l, r, lane });
      const branch = y + 64 + (lane % 2 ? -1 : 1) * Math.ceil(lane/2) * 7;
      let d = joined ? `M${x} ${y}V${branch}` : '';
      if (!joined) for (const p of pair)
        d += `M${p.x} ${p.y+34}Q${p.x} ${y+50} ${x} ${branch}`;
      for (const k of kids) {
        const bend = Math.sign(k.x - x) * Math.min(11, Math.abs(k.x - x), Math.max(0, k.y - 34 - branch));
        d += `M${x} ${branch}H${k.x-bend}q${bend} 0 ${bend} ${Math.abs(bend)}V${k.y-34}`;
      }
      links.push(`<path class="descent" data-ties="${[...parents,...children]}" d="${d}"/>`);
    }
    const pedigree=$('pedigree'), find=$('findKin'), toggle=$('byGeneration');
    const partnerNames=new Map();
    for (const [a,b] of couples) for (const [id,other] of [[a,b],[b,a]]) {
      if (!partnerNames.has(id)) partnerNames.set(id,[]);
      partnerNames.get(id).push(V.name(nodes.get(other).p));
    }
    const title=level=>level===0 ? V.name(p)+'’s generation' :
      Math.abs(level)+' generation'+(Math.abs(level)===1?'':'s')+(level<0?' earlier':' later');
    const status=q=>q.adopted?'Adopted':q.left != null ? 'Moved away' : q.died == null ? 'Age ' + q.age :
      V.stone(v,q)==null ? 'Register' : 'Memorial';
    const cards=rows.map(row=>{
      const names=row.map(({p:q,tie})=>{
        const {x,y}=nodes.get(q.id);
        const parents=q.parents.filter(id=>nodes.has(id)).map(id=>V.name(nodes.get(id).p));
        const partners=partnerNames.get(q.id);
        return `<button class="${q.id===p.id?'root':'kin'}" data-jump="${q.id}"
          style="left:${x-88}px;top:${y-34}px">${face(q)}<span>${V.name(q)}
          <small>${tie} · ${status(q)}</small>
          ${parents.length?'<small class="kinLine">Child of '+parents.join(' &amp; ')+'</small>':''}
          ${partners?'<small class="kinLine">Partner of '+partners.join(' &amp; ')+'</small>':''}
          </span></button>`;
      });
      return '<section><h3>'+title(row[0].level)+'</h3>'+names.join('')+'</section>';
    }).join('');
    $('familyTitle').textContent = V.name(p) + ' · Family tree';
    pedigree.innerHTML = `<svg aria-hidden="true" viewBox="0 0 ${width} ${height}">${links.join('')}</svg>` + cards;
    find.innerHTML=[...nodes.values()].sort((a,b)=>V.name(a.p).localeCompare(V.name(b.p)))
      .map(({p:q,tie})=>`<option value="${q.id}">${V.name(q)} · ${tie} · ${status(q)}</option>`).join('');
    $('kinCount').textContent=nodes.size+' people · '+rows.length+' generations · Paused';
    $('depth')?.setAttribute('aria-expanded', 'true');
    const active=()=>pedigree.querySelector('[aria-pressed=true]');
    selectRelative(pedigree.querySelector('.root'));
    if (!tree.open) tree.showModal();
    let scale=1, list=false;
    function resizeTree(next, focusSelected=false) {
      const node = nodes.get(Number(find.value));
      const centre = (branches.scrollLeft + branches.clientWidth / 2) / scale;
      const middle = (branches.scrollTop + branches.clientHeight / 2) / scale;
      scale = Math.max(fit(), Math.min(1.5, next));
      $('treeSize').style.cssText = `width:${width * scale}px;height:${height * scale}px`;
      pedigree.style.cssText = `width:${width}px;height:${height}px;transform:scale(${scale})`;
      branches.scrollTo((focusSelected ? node.x : centre) * scale - branches.clientWidth / 2,
        (focusSelected ? node.y : middle) * scale - branches.clientHeight / 2);
    }
    const fit = () => Math.min(1, branches.clientWidth / width, branches.clientHeight / height);
    const centreSelection=()=>{
      if (list) active().scrollIntoView({block:'center'});
      else resizeTree(Math.max(1,scale),true);
    };
    function display(byGeneration) {
      list=byGeneration;
      branches.classList.toggle('generations',list);
      toggle.setAttribute('aria-pressed',String(list));
      toggle.textContent=list?'Family tree':'By generation';
      for (const id of ['shrink','grow','fitTree']) $(id).hidden=list;
      $('kinHint').textContent=list?'Choose a name to see their details. Return to the tree to follow their branch.':
        'Drag the paper to explore. Gold lines join parents and children. Dashed lines join partners.';
      if (list) {
        $('treeSize').removeAttribute('style');
        pedigree.removeAttribute('style');
      }
      centreSelection();
    }
    pedigree.onclick=e=>{
      const button=e.target.closest('[data-jump]');
      if (!button) return;
      selectRelative(button);
      if (!list && scale<0.85) centreSelection();
    };
    find.onchange=()=>{
      selectRelative(pedigree.querySelector('[data-jump="'+find.value+'"]'));
      centreSelection();
    };
    toggle.onclick=()=>display(!list);
    $('shrink').onclick = () => resizeTree(scale / 1.25);
    $('grow').onclick = () => resizeTree(scale * 1.25);
    $('fitTree').onclick = () => resizeTree(fit(), true);
    display(false);
  }
  function jump(id) {
    const p = V.recorded(v, id);
    if (!p) return;
    if (p.left != null || (p.died != null && V.stone(v,p)==null)) {
      open('record', { memory: id });
      return view.locate(v.map.sites[p.home]);
    }
    if (p.died != null) return goTo(V.stone(v,p));
    inspect(id);
    if (p.age < 3) view.locate(v.map.sites[p.home]);
    else toggleFollow();
  }
  function goTo(id,market=false) {
    open('site',{site:id,market});
    view.locate(v.map.sites[id],market);
  }
  const collapsed = new Set();
  let reading = false, chapter = null;
  function showDecades(show) {
    const index = $('decades');
    index.hidden = !show;
    $('years').setAttribute('aria-expanded',String(show));
    $('body').scrollTop = 0;
    if (!show) return $('years').focus({preventScroll:true});
    const current = index.querySelector('[aria-current]');
    current.focus({preventScroll:true});
    current.scrollIntoView({block:'nearest'});
  }
  // Small cut-paper portraits sit alongside the villagers' cameos.
  const beasts={
    fox:['Red fox','Woodland', '#b4562e','M6 10 15 14Q20 12 25 14L34 10 31 21Q27 26 20 33Q13 26 9 21Z'],
    rabbit:['Rabbit','Woodland','#a18465','M13 18Q3 3 11 3Q16 4 18 16H22Q24 3 29 3Q36 4 27 18C37 36 3 36 13 18Z'],
    deer:['Stag','Woodland','#b87441','M14 20Q6 20 5 13L15 16Q20 13 25 16L35 13Q34 20 26 20L24 31Q20 35 16 31Z'],
    bear:['Brown bear','Woodland','#79523b','M10 15C2 8 13 4 15 11Q20 9 25 11C27 4 38 8 30 15C43 38-3 38 10 15Z'],
    sheep:['Sheep','Pasture','#685344','M13 20Q4 24 5 16L13 15Q20 9 27 15L35 16Q36 24 27 20C27 37 13 37 13 20Z'],
    cow:['Cow','Pasture','#b0673a','M12 17Q5 21 3 13L12 14Q20 7 28 14L37 13Q35 21 28 17L27 31H13Z'],
    horse:['Riding horse','Stables','#80492b','M12 4 17 12Q22 10 24 12L29 4 28 18 24 32H16L12 18Z'],
  };
  function beastRow(kind) {
    const [name,place,coat,outline]=beasts[kind];
    const active=following && selection?.animal===kind;
    const extra={
      deer:'<path d="M16 16Q9 11 12 4M12 10L7 7M24 16Q31 11 28 4M28 10L33 7" fill="none" stroke="#694123" stroke-width="2"/>',
      sheep:'<path fill="#fff5db" d="M10 16Q6 11 13 10Q13 4 20 8Q27 4 27 10Q34 11 30 16Q26 19 20 16Q14 19 10 16"/>',
      fox:'<path fill="#ffe7bc" d="M9 21Q16 21 20 28Q24 21 31 21L20 33Z"/>',
      horse:'<path fill="#ffecd2" d="M17 12 22 11 20 26Z"/>',
    };
    return `<button class="row" data-animal="${kind}" aria-pressed="${active}">
      <svg class="face" viewBox="0 0 40 40" aria-hidden="true">
        <path fill="${coat}" d="${outline}"/>${extra[kind] || ''}
        <ellipse fill="#ffe4b8" cx="20" cy="28" rx="${kind==='cow' ? 8 : 4}" ry="4"/>
        <path fill="#362619" d="M17 26h6q-3 6-6 0"/>
        <circle cx="16" cy="20" r="1.3" fill="#241810"/><circle cx="24" cy="20" r="1.3" fill="#241810"/>
      </svg><span>${name}<small>${active ? 'Following · Stop' : place+' · Follow'}</small></span>
      ${icon(active ? 'paw' : 'next')}</button>`;
  }
  function turnTo(year) {
    const keyboard = document.activeElement?.matches(':focus-visible');
    chapter = year;
    refresh(true);
    $('body').scrollTop = 0;
    if (keyboard) $('years')?.focus({ preventScroll: true });
  }
  function featureLine({feature,tick,name,id}) {
    const when=tick==null?'':', Year '+V.yearAt(tick);
    const maker=id?`<button class="maker" data-jump="${id}">${name}</button>`:name;
    return feature+(maker?' by '+maker:'')+when;
  }
  function houseSummary(id,features) {
    const h=v.houses[id], owner=V.recorded(v,h.keeper);
    const built=h.built==null?'Construction date unknown':h.built===0?'Founding cottage · Year 1':'Built in Year '+V.yearAt(h.built);
    const keeper=owner && h.changed?`<br>Last changed hands in Year ${V.yearAt(h.changed)} · <button class="maker" data-jump="${owner.id}">${V.name(owner)}</button>`:'';
    return '<p class="deeds"><strong>'+built+'</strong>'+keeper+features.map(f=>
      '<br>'+featureLine(f)+(f.tick==null?' · Date and maker unrecorded':'')).join('')+'</p>';
  }
  function lifeLinks(p) {
    const mark=(id,label)=>`<button class="outline" data-favourite="${id}" aria-pressed="${favourites.has(id)}">${favourites.has(id)?'★ Unmark':'☆ Favourite'} ${label}</button>`;
    return `<button class="outline" data-life="${p.id}">${icon('book')}Read their story</button>
      <div class="marks">${mark(p.id,V.first[p.first])}${mark(-p.id,'family')}</div>`;
  }
  function favouriteList() {
    const rows=[...favourites].map(id=>{
      const p=V.recorded(v,Math.abs(id));
      const sub=id<0?'Family tree':p?.died!=null?deathDate(p):p?.left!=null?'Parish register':'';
      const live=!sub && p?' data-doing="'+id+'"':'';
      return `<div class="marks"><button class="row" ${p?(id<0?'data-root':'data-jump')+'="'+p.id+'"':'disabled'}>
        ${p?face(p):''}<span>${p?V.name(p):'Record unavailable'}<small${live}>${sub}</small></span></button>
        <button class="outline" aria-label="Remove favourite" data-favourite="${id}">★</button></div>`;
    }).join('');
    return rows?'<h3>Favourites'+(shared?' · This visit':'')+'</h3>'+rows+'<h3>Everyone</h3>':'';
  }
  // Update just the caption. A changing errand should not replace the
  // button under the pointer or interrupt keyboard navigation.
  function updateFavourites(body) {
    for (const line of body.querySelectorAll('[data-doing]')) {
      const p=V.person(v,Number(line.dataset.doing));
      if (!p) continue;
      const label=V.favouriteActivity(v,p);
      if (line.textContent!==label) line.textContent=line.title=label;
    }
  }
  function wishHint(p) {
    const habit=['I do like company.','There’s always a job to do.','I like a little peace.'][p.trait];
    const wait=p.withId?'Let me finish this chat. ':V.attending(v,p)?'After the gathering, perhaps. ':
      v.ride?.[0]===p.id?'I’ll return the horse first. ':p.arrive>v.tick?'Let me get to '+v.map.sites[p.to].label+' first. ':
      p.to===p.job && p.job?'Once I finish here. ':'';
    if (p.join && V.mentor(v,p)) return wait+'I’ll join '+V.name(V.mentor(v,p))+' at '+v.map.sites[V.mentor(v,p).job].label+'.';
    if (p.wish===V.workWish && p.job)
      return wait+habit+' I’ll make one trip to '+v.map.sites[p.job].label+' when I’m free.';
    if (p.intent===V.workWish) return 'I’m on my way to '+v.map.sites[p.to].label+'. Just this once.';
    if (!p.wish) return habit+' I’ll see where the day takes me.';
    if (p.wish===p.trait+1) return wait+habit+' That’s my usual way.';
    const want=['','seek out my neighbours','lend a hand','find quiet corners','go fishing',
      'start a dance on the green','take the long way through the fields'][p.wish];
    return wait+habit+' I’ll look for chances to '+want+'.';
  }
  function moveNotice(slot) {
    const goal=v.benchMoves?.[slot];
    if (goal==null) return '';
    return '<div class="moveNotice"><p>Spot reserved at '+v.map.sites[goal].label+
      '. Bench '+(slot+1)+' will move when both seats are free.'+(paused?' Resume time to let your neighbours finish.':'')+
      '</p><button class="outline" data-cancel-move="'+slot+'">Cancel move</button></div>';
  }
  function benchPanel(id) {
    const {benches,sitters,benchVisit}=V.activities;
    const locations=benches(v), slot=locations.indexOf(id), here=sitters(v,id);
    const reserved=v.benchMoves?.indexOf(id)??-1;
    const last=benchVisit(v,id);
    const link=(p,action)=>'<button class="maker" data-'+action+'="'+p.id+'">'+V.name(p)+'</button>';
    let scene='';
    if (here.length) {
      const names=here.map(p=>link(p,'jump')).join(' and ');
      scene='<p>'+names+(here.length===2?' are sharing the bench.':' is resting here.')+'</p>';
    } else if (last) {
      const [,a,b,t]=last;
      const names=[a,b].map(id=>V.recorded(v,id)).filter(Boolean).map(p=>link(p,'life'));
      const who=names.length===2?names.join(' and '):names.length?names[0]+' and a neighbour':'Two neighbours';
      scene='<p class="benchMemory">'+who+' sat here in '+V.seasons[V.seasonAt(t)].toLowerCase()+', Year '+V.yearAt(t)+'.</p>';
    }
    if (reserved>=0) return '<h3>Village bench '+(reserved+1)+'</h3>'+scene+moveNotice(reserved);
    if (slot<0) {
      if (v.map.sites[id].retired) return scene;
      return '<h3>Village bench</h3>'+(scene || '<p>Give passing neighbours a place to rest.</p>')+
        (locations.includes(null)?'<button class="outline" id="bench">Place a bench here</button>':
          '<button class="outline" id="manageBenches">Choose a bench to move</button>');
    }
    const message=moveNotice(slot) || (here.length?'<small>The bench can move when both seats are free.</small>':
      scene?'':'<p>There’s room for two beside the path.</p>');
    return '<h3>Village bench '+(slot+1)+'</h3>'+scene+message+
      '<div class="marks"><button class="outline" data-slot="'+slot+'">'+(v.benchMoves?.[slot]?'Change spot':'Move bench')+
      '</button><button class="outline" id="bench" '+(here.length?'disabled':'')+'>Remove bench</button></div>';
  }
  const benchSites=()=>[...v.map.rests,...v.map.walks].filter(id=>V.activities.canPlace(v,id)).map(id=>v.map.sites[id]);
  function benchControls() {
    const placing=panel==='bench';
    $('hud').classList.toggle('placing',placing);
    $('benchBar').hidden=!placing;
    $('benchSpots').hidden=!placing || selection.drop!=null;
    if (!placing) {
      if (!$('spotList').hidden) showSpotList(false);
      delete $('spotList').dataset.key;
      return;
    }
    const {slot,drop}=selection;
    const sites=benchSites();
    $('benchTitle').textContent='Bench '+(slot+1);
    $('dropBench').hidden=$('otherSpots').hidden=drop==null;
    $('benchWait').hidden=!V.activities.occupied(v,V.activities.benches(v)[slot]);
    spotOptions(sites,drop);
  }
  function showSpotList(open,edge) {
    const list=$('spotList'), trigger=$('spotPicker');
    list.hidden=!open;
    trigger.setAttribute('aria-expanded',String(open));
    if (!open) return;
    const options=list.querySelectorAll('[role="option"]');
    const focus=list.querySelector('[aria-selected=true]') || (edge==='end'?options[options.length-1]:options[0]);
    focus?.focus();
  }
  function spotOptions(sites,drop) {
    const list=$('spotList');
    $('spotName').textContent=v.map.sites[drop]?.label || 'Choose a spot';
    const key=sites.map(s=>s.id).join(',')+'/'+(drop??'');
    if (list.dataset.key===key) return;
    list.dataset.key=key;
    const choices=(kind,title,symbol)=>{
      const group=sites.filter(s=>s.type===kind);
      if (!group.length) return '';
      return '<div role="group" aria-label="'+title+'"><strong aria-hidden="true">'+title+'</strong>'+
        group.map(s=>'<button role="option" tabindex="-1" aria-selected="'+(s.id===drop)+'" data-choice="'+s.id+'">'+
          icon(symbol)+s.label+(s.id===drop?icon('check'):'')+'</button>').join('')+'</div>';
    };
    list.innerHTML=choices('Wayside','Around town','house')+choices('Landmark','Country walks','compass');
    $('benchSpots').innerHTML=sites.map(s=>'<button class="glass round" data-spot="'+s.id+
      '" aria-label="Preview '+s.label+'" title="'+s.label+'">'+icon('seat')+'</button>').join('');
  }
  function showSpots(slot) {
    open('bench',{slot});
    view.placement(benchSites());
  }
  function previewSpot(id) {
    showSpotList(false);
    selection.drop=id;
    if(id!=null) view.locate(v.map.sites[id]);
    else view.placement(benchSites());
    benchControls();
  }
  function visitBar() {
    benchControls();
    const visiting=!!selection?.visit;
    $('hud').classList.toggle('visiting',visiting);
    for(const id of ['insideBar','walkPad','walkHelp']) $(id).hidden=!visiting;
    if (!visiting) return;
    const s=v.map.sites[selection.site];
    $('insideName').textContent=s.label;
    const people=Rooms.occupants(v,s);
    const summary=people.map(p=>'<button data-person="'+p.id+'">'+V.first[p.first]+' · '+V.action(v,p)+'</button>').join('') ||
      (v.people.some(p=>p.to===s.id && p.arrive>v.tick)?'Footsteps on the path':'A quiet moment');
    if ($('insideWho').innerHTML!==summary) $('insideWho').innerHTML=summary;
  }
  function refresh(force = false) {
    visitBar();
    if (!panel || panel==='bench') return;
    // Keep the open index still while new entries arrive in the background.
    if (!force && panel==='news' && $('years')?.getAttribute('aria-expanded')==='true') return;
    const body = $('body'), scroll = body.scrollTop;
    const news = panel === 'news';
    let records, entries;
    const pinned = news && reading && scroll > 0 && body.scrollHeight - body.clientHeight - scroll < 3;
    let title, html;
    if (panel === 'tour') {
      const {step,person} = selection;
      const guide = person && V.person(v,person);
      title = 'Village walk · ' + walkProgress(step);
      const [art,heading,description,next] = [
        [seasons[V.seasons[V.seasonAt(v.tick)]], 'Welcome to ' + v.map.name,
          'Watch families grow, tend fields and build homes on their own. At 1× a year takes five minutes. Use the clock below to pause or speed up.',
          'Visit the windmill'],
        [icon('compass'), 'Look around the mill',
          'Try turning the sails into view. Hold Space and drag to pan, or use the right mouse button. Press C to return to the village.',
          'Meet a neighbour'],
        [guide ? face(guide) : icon('people'), guide ? V.name(guide) : 'Village life',
          'Choose someone on a path or in Villagers, then Follow to walk with them. Use Encourage to suggest a fishing trip or a dance. They decide when.',
          'Meet family and friends'],
        [guide ? face(guide) : icon('people'), 'Family and friends',
          guide ? 'Trace ' + V.first[guide.first] + '’s family tree. Look under Neighbours to see who’s a friend and who’s fallen out.'
            : 'Choose a villager to trace their family tree and meet their neighbours.',
          'Discover the Chronicle'],
        [icon('book'), 'A village remembers',
          'Open Chronicle to read about births, weddings and harvests. Choose an underlined name or place to visit. Find this walk again in the Field guide (?).',
          'Explore on my own'],
      ][step];
      html = `<div class="walk"><div class="walk-title">${art}<strong>${heading}</strong></div>
        <p>${description}</p>
        ${step === 3 && guide ? `<div class="walk-ties">
          ${V.kin(v,guide).length ? treeButton(guide) : '<small>No relatives recorded yet.</small>'}
          <button id="walkNeighbours">${icon('house')}See neighbours ${icon('next')}</button>
        </div>` : ''}
        ${step === 1 ? `<ul class="practice">${[
          ['Look','Drag or use the arrow keys'],
          ['Pan','WASD, Shift-drag or two fingers'],
          ['Zoom','Scroll, pinch or press + or −'],
          ['Select','Click or tap a roof or villager'],
        ].map(([action,hint]) => `<li><span id="practice-${action}" aria-label="${tried.has(action) ? 'Tried' : 'Try'}">${tried.has(action) ? '✓' : '○'}</span><strong>${action}</strong>${hint}</li>`).join('')}</ul>` : ''}
        <button class="primary" id="walkNext">${next}${icon('next')}</button>
        <button id="walkExit">${step===lastStop ? 'Open Chronicle' : 'Skip the walk'}</button></div>`;
    } else if (panel === 'person') {
      const p = V.person(v, selection.person);
      if (!p) {
        dismiss();
        toast('This villager has left. See the chronicle for news.');
        return;
      }
      title = V.name(p);
      if (p.age>=3 && !force && $('activity') && body.dataset.id === p.id + '-' + p.home + '-' + p.job + '-' + (V.mentor(v,p)?.id||0) + '-' + (p.age < 3) + '-' + (v.mayor===p.id)) {
        $('activity').innerHTML = V.action(v, p) + conversation(p);
        if ($('follow'))
          $('follow').innerHTML =
            icon('follow') + (following ? 'Stop following' : 'Follow ' + V.first[p.first]);
        if ($('wish')) {
          if (Number($('wish').value)!==p.wish) $('wish').value=p.wish;
          const hint=wishHint(p);
          if ($('wishHint').textContent!==hint) $('wishHint').textContent=hint;
        }
        $('job').textContent = occupation(p) + ' · Age ' + p.age;
        const ties = relations(p);
        if (ties !== refresh.ties) $('relations').innerHTML = refresh.ties = ties;
        return;
      }
      body.dataset.id = p.id + '-' + p.home + '-' + p.job + '-' + (V.mentor(v,p)?.id||0) + '-' + (p.age < 3) + '-' + (v.mayor===p.id);
      html = `<div class="bio">${face(p)}<div><strong id="job">${occupation(p)} · Age ${p.age}</strong><small>${V.traits[p.trait]} · ${v.map.sites[p.home].label}</small></div></div>
        <div class="status"><i>${icon('quill')}</i><span id="activity">${V.action(v, p)}${conversation(p)}</span></div>
        ${
          p.age < 3
            ? `${V.carrier(v,p)?'<button class="primary" data-jump="'+V.carrier(v,p).id+'">Follow '+V.name(V.carrier(v,p))+'</button>':'<button class="primary" data-nursery="'+p.home+'">Visit home</button>'}`
            : `<button class="primary" id="follow">${icon('follow')}${following ? 'Stop following' : 'Follow ' + V.first[p.first]}</button>
        <label for="wish">Encourage</label>
        <select id="wish" aria-describedby="wishHint">${V.wishes.map((t, i) =>
          i===V.workWish && !p.job ? '' : `<option value="${i}" ${i === p.wish ? 'selected' : ''}>${i===V.workWish && V.mentor(v,p)?t+' · '+v.map.sites[p.job].label:t}</option>`).join('')}</select>
        <small id="wishHint" aria-live="polite">${wishHint(p)}</small>`
        }
        ${lifeLinks(p)}<div id="relations">${(refresh.ties = relations(p))}</div>${placeButton(p.home, 'Home')}${p.job ? placeButton(p.job, 'Workplace') : ''}`;
    } else if (panel === 'record') {
      const p = V.recorded(v, selection.memory);
      title = V.name(p);
      const date = p.left != null ? 'Left in Year ' + V.yearAt(p.left) : p.died ? 'Died in ' + deathDate(p) : deathDate(p);
      html = `<div class="bio">${face(p)}<div><strong>${V.trade(v,p)} · Aged ${p.age}</strong>
        <small>Parish register · ${date}</small></div></div>${lifeLinks(p)}${web(p)}${placeButton(p.home,'Former home',true)}`;
    } else if (panel === 'site') {
      const s = v.map.sites[selection.site],
        building = s.id === v.project?.id;
      title = selection.market ? 'Market green' : s.label;
      const list = selection.market
        ? v.people.filter(p=>p.to===0 && !V.attending(v,p) && (V.marketTask(v,p) ||
            V.delivery(v,p)!=null || v.baskets.some(([buyer])=>buyer===p.id)))
        : v.people.filter((p) => p.home === s.id || (p.job === s.id && p.job) || p.to === s.id);
      const g = V.graveAt(v, s.id);
      if (s.type === 'Graveyard') {
        html =
          `<button class="primary" id="locate">${icon('follow')}View graveyard</button>
        <h3>In remembrance</h3>` +
          (v.built.includes(v.map.annex) ? placeButton(s.id===v.map.annex?v.map.yard:v.map.annex,'Other burial ground',true) : '') +
          (v.graves
            .filter((g,i)=>(i<12)===(s.id===v.map.yard))
            .sort((a, b) => b.died - a.died)
            .map(
              (g) =>
                `<button class="row" data-jump="${g.id}">${face(g)}<span>${V.name(g)}<small>${V.trade(v, g)} · ${deathDate(g)}</small></span>${icon('next')}</button>`,
            )
            .join('') || '<p>No burials recorded yet.</p>');
      } else if (g) {
        title = V.name(g);
        html =
          memorial(g) +
          (list.length
            ? '<h3>Paying respects</h3>' + list.map((p) => row(p, V.action(v, p))).join('')
            : '');
      } else {
        let history = '';
        const house = v.houses[s.id];
        if (s.id === v.map.church) history = '<h3>' + ['Wayside chapel','Parish church','Church and bell tower'][V.parish(v)] +
          '</h3><p>St Anne’s grew with the parish beside the old burial ground.</p>';
        if (s.id === 0) history = '<h3>On the stalls</h3><p>' + v.stock[0] + ' grain · ' +
          v.stock[1] + ' vegetables · ' + v.map.stalls[2].product + '<br>' + v.baskets.length + ' baskets sold and on their way home</p>';
        if (s.id===0 && v.map.square && !selection.market) history =
          '<p>Paved in Year '+V.yearAt(v.map.square)+'. The market now stands on the green to the north.</p>';
        if (s.id===0 && !selection.market && (V.founding(v) || V.reception(v) || V.green(v).tables.length)) {
          const layout=V.green(v);
          const guests=v.people.filter(p=>V.attending(v,p)).length;
          history='<h3>'+(layout.label || V.weddingPhase(v) || 'Harvest feast')+'</h3><p>'+
            guests+' of '+v.gathering[4].length+' guests at the '+s.label+'</p>';
        }
        if (s.id===0 && !selection.market && v.poll) {
          const total=v.poll.papers.filter(ballot=>ballot[3]).length;
          history='<h3>'+V.green(v).label+'</h3><p>'+total+' ballots cast</p>'+
            V.tally(v).map(({p,id,votes,eligible})=>{
              const count=votes+(votes===1?' vote':' votes');
              if (eligible) return row(p,(p.id===v.mayor?'Mayor · ':'')+count);
              return p?`<button class="row former" data-jump="${id}">${face(p)}<span>${V.name(p)}<small>${p.died!=null?'In memory':'Left the village'} · ${count}</small></span>${icon('next')}</button>`:
                '<small>Former candidate · '+count+'</small>';
            }).join('');
        }
        if (s.id===0 && v.map.square) {
          if (selection.market && V.green(v).market<0.5) history='<p>The traders have packed away for the gathering.</p>'+history;
          history+=selection.market ? placeButton(0,'Return to the square',true) : marketButton();
        }
        const guest = s.id===V.visitor(v)?.inn.id && V.visitor(v);
        if (guest) history = '<h3>Passing through</h3><p>' + V.name(guest) + ' · ' + guest.occupation +
          (guest.tick < 6 ? ' · arriving' : guest.tick < 24 ? ' · at the table' : ' · heading out') + '</p>';
        if (s.id===v.map.hall && !building) {
          const mayor=V.person(v,v.mayor);
          const where=mayor && (V.atHall(v,mayor)?V.action(v,mayor):mayor.to===s.id?'On the way':'Away from the hall');
          history='<h3>'+V.hallSession(v)[0]+'</h3><p>Neighbours bring requests to the mayor and check the parish accounts here.</p>'+
            (mayor?row(mayor,'Mayor · '+where):'<p>The parish awaits its next mayor.</p>');
        }
        if (s.type==='Schoolhouse' && !building) history='<h3>Lessons in the schoolyard</h3><p>Children aged six to fifteen gather to practise letters and numbers.</p>';
        if (s.type==='Granary') history='<h3>From mill to grain store</h3><p>With the sails moved east, the old tower keeps grain dry for the village.</p>';
        if (s.id===v.map.newMill && !building) history='<p>The new mill grinds flour beyond the eastern fields.</p>';
        if (house) {
          const changes=archive.houseHistory(v,s.id).features.map(featureLine);
          const years =
            house.built == null
              ? 'Built before records began'
              : house.built
                ? 'Built in Year ' + V.yearAt(house.built)
                : 'Founding cottage';
          const last = house.changed ? ' · Changed hands in Year ' + V.yearAt(house.changed) : '';
          const garden=v.map.gardens[s.id];
          changes.push(['Herbs','Roses','Marigolds','Lavender','White flowers','Fruit garden'][garden.crop]);
          if (garden.dock) changes.push('Fishing deck');
          history = `<p>${V.vacancy(v,s) ? V.vacancy(v,s)+" · " : ""}${years}${last}<br>${changes.join(' · ')}</p><button class="outline" data-cottage="${s.id}">${icon('book')}House history</button>`;
        }
        const inside=!!selection.inside;
        const indoors=inside?Rooms.occupants(v,s):[];
        const arriving=list.filter(p=>p.to===s.id && p.arrive>v.tick && p.age>=3);
        const others=list.filter(p=>!indoors.includes(p) && (building || s.id!==v.map.hall || p.id!==v.mayor) &&
          !(inside && p.age<3 && p.home===s.id && !V.carrier(v,p)));
        if (!building && Rooms.available(s)) {

          history='<button class="primary" id="enterRoom">'+icon('house')+'Walk inside</button>'+
            '<button class="outline" id="room">'+(inside?'Step outside':'View floor plan')+'</button>'+
            (inside?'<h3>Inside '+s.label+'</h3>'+(indoors.map(q=>row(q,V.activities.task(v,q).label)).join('') +
              v.people.filter(q=>q.home===s.id && q.age<3 && !V.carrier(v,q)).map(q=>row(q,q.age?'At home':'In the cradle')).join('') ||
              (arriving.length?'<p>'+V.name(arriving[0])+' is on the way.</p>':'<p>The room is quiet. Watch for someone at the door.</p>')):'')+history;
        }
        if (s.type==='Landmark' || s.type==='Wayside') {
          history+=benchPanel(s.id);
        }
        const teaching=v.lessons?.find(([id])=>id===s.id);
        if (teaching) {
          const [,a,b,t]=teaching;
          const link=(id,text)=>{
            const p=V.recorded(v,id);
            return p?'<button class="row" data-jump="'+id+'">'+face(p)+'<span>'+V.name(p)+'<small>'+text+'</small></span>'+icon('next')+'</button>':'';
          };
          history+='<h3>At the '+V.activities.surfaces[s.type]+'</h3><small>First lesson together · Year '+V.yearAt(t)+'</small>'+
            link(a,'Mentor')+link(b,'Apprentice');
        }
        const repair=V.damage(v,s.id);
        if (repair) history='<h3>Weather damage</h3><p>'+(repair[1]<5?'Clearing away debris':'Mending the '+(house?'cottage':'fence'))+' · '+Math.floor(100*repair[1]/14)+'%</p>'+history;
        html =
          `<button class="${Rooms.available(s) && !building?'outline':'primary'}" id="locate">${icon('follow')}View up close</button>${history}
      ${others.length || !inside ? `<h3>${building ? V.construction(v).label+' · ' + Math.floor((v.project.work / V.buildWork) * 100) + '%' : s.type === 'Cottage' ? 'Household and guests' : 'Workers and visitors'}</h3>` : ''}` +
          (others
            .map((p) =>
              row(
                p,
                !building && Rooms.available(s) && arriving.includes(p)
                  ? (p.job===s.id ? V.role(v,p)+' · ' : V.mentor(v,p)?.job===s.id ? 'Apprentice · ' : '')+'On the way'
                  : p.home === s.id
                  ? 'Resident'
                  : building || selection.market || s.id===v.map.hall || V.activities.hasBench(v,s.id) ? V.action(v,p)
                  : p.job && p.job === s.id
                    ? V.role(v, p)
                    : V.mentor(v,p)?.job===s.id ? 'Apprentice' : V.lesson(v,p) || (p.arrive > v.tick
                      ? 'On the way'
                      : 'Visiting'),
              ),
            )
            .join('') || (inside || guest ? '' : '<p>All quiet here for now.</p>'));
      }
    } else if (panel === 'places') {
      const places = v.map.sites.filter(s => s.type !== 'Grave' && (s.type!=='Wayside' || V.activities.hasBench(v,s.id) || V.activities.benchVisit(v,s.id)) &&
        (v.built.includes(s.id) || s.id === v.project?.id));
      title = 'Buildings · ' + (places.length + (v.map.square ? 1 : 0));
      const groups = new Map();
      for (const s of places.sort((a,b) => a.label.localeCompare(b.label))) {
        const home = s.type === 'Cottage';
        const group = home ? 'Homes' : ['Graveyard','Church','Landmark','Wayside','Town hall'].includes(s.type) || !s.id
          ? 'Around the parish' : 'Workplaces & fields';
        const n = v.people.filter(p => home ? p.home === s.id : s.id && p.job === s.id).length;
        const sub = s.id === v.project?.id ? 'Under construction' : home ? V.vacancy(v,s) || n + (n === 1 ? ' resident' : ' residents')
          : n ? n + (n === 1 ? ' worker' : ' workers') : V.activities.hasBench(v,s.id) ? 'Village bench'
          : V.activities.benchVisit(v,s.id) ? 'Bench memories' : s.type;
        if (!groups.has(group)) groups.set(group, []);
        groups.get(group).push(placeButton(s.id, !s.id && v.map.square ? 'Civic gatherings' : sub, true));
        if (!s.id && v.map.square) groups.get(group).push(marketButton());
      }
      html = [...groups].map(([label,rows]) =>
        `<details class="directory" data-group="${label}" ${collapsed.has(label)?'':'open'}><summary>${label} · ${rows.length}</summary>${rows.join('')}</details>`).join('');
    } else if (panel === 'roster') {
      title = 'Villagers · ' + v.people.length;
      html = `<button class="row" id="animals">${icon('paw')}<span>Find an animal</span>${icon('next')}</button>` + favouriteList() + v.people
        .slice()
        .sort((a, b) => V.name(a).localeCompare(V.name(b)))
        .map((p) => row(p))
        .join('');
    } else if (panel === 'animals') {
      title = 'Animals';
      html = Object.keys(beasts).filter(view.hasAnimal).map(beastRow).join('');
    } else if (panel === 'news') {
      const count=selection?.count;
      const filtered=selection?.life!=null || selection?.cottage!=null || count!=null;
      if (filtered && !force && refresh.lastEntry===v.news[0]) return;
      refresh.lastEntry=v.news[0];
      title = selection?.life ? V.name(V.recorded(v,selection.life)) :
        count!=null ? 'Election · Year '+V.yearAt(count) : filtered ? v.map.sites[selection.cottage].label : 'Chronicle';
      const spans = filtered?[{start:1,end:V.yearAt(v.tick)}]:archive.ranges();
      const years = spans.map(s => s.start);
      const latest = years.at(-1);
      // Don't switch decades underneath someone halfway through a page.
      if (!force && scroll && chapter == null && $('years') && !pinned)
        chapter = Number($('years').value);
      const year = filtered ? 1 : chapter ?? (reading ? spans.find(s=>!s.gap)?.start : latest);
      const index = years.indexOf(year);
      const cottage=selection?.cottage;
      const deeds=cottage!=null && archive.houseHistory(v,cottage);
      const rows = deeds ? deeds.rows : filtered ? archive.entriesFor(selection,v) : archive.chapters.get(year)?.rows || [];
      records = reading ? rows : rows.slice().reverse();
      entries = reading ? records.map(V.story) : records;
      if (!filtered && year === latest) {
        seen = v.tick;
        $('dot').hidden = true;
      }
      const ranges = spans.map(span => {
        const y = span.start, end = Math.min(span.end, V.yearAt(v.tick));
        return end === y ? 'Year '+y : 'Years '+y+'–'+end;
      });
      const missing = spans[index]?.gap;
      const earlier = missing || (!filtered && rows.some(e=>e[5])) || (filtered && archive.firstEntry>0);
      const origin = fromFile ? 'this village file' : shared ? 'this share link' : 'the earlier save';
      const context = earlier ? `<small class="archive-source">${missing
        ? 'No entries survive for these years.'
        : 'Earlier dates come from surviving household and parish records.'}
        The journal in ${origin} begins in Year ${V.yearAt(archive.firstEntry)}.</small>` : '';
      const turn = (direction,footer=false) => {
        const to = years[index+direction];
        const label = direction < 0 ? 'Earlier years' : 'Later years';
        if (!to && footer) return '';
        return `<button data-year="${to || ''}" aria-label="${label}" title="${label}" ${to ? '' : 'disabled'}
          class="${footer ? 'outline' : ''}">${direction<0 ? icon('back') : ''}${footer ? label : ''}${direction>0 ? icon('next') : ''}</button>`;
      };
      const picker = years.length>1 ? `<div class="year-picker">${turn(-1)}
        <button id="years" value="${year}" aria-expanded="false" aria-controls="decades"
          aria-label="Choose Chronicle years, ${ranges[index]}">${ranges[index]}${missing?' · No records':''}${icon('down')}</button>${turn(1)}</div>
        <div id="decades" hidden role="group" aria-label="Chronicle years">
          ${spans.map(({start,gap},i)=>`<button data-year="${start}" ${gap?'class="missing"':''}
            ${start===year?'aria-current="true"':''}>${ranges[i]}${gap?'<em>No records</em>':''}</button>`).join('')}
        </div>` : '';
      html = (filtered ? '<h3>'+(selection.life?'Personal chronicle':count!=null?'The count':'House history')+'</h3>'+(deeds?houseSummary(cottage,deeds.features):'') : '<div class="book-links">' +
        (v.gathering
          ? `<button data-place="${v.gathering[2]}">${icon('people')}${$('gathering').textContent}</button>`
          : '') +
        `<button class="outline" data-place="${v.map.yard}" aria-label="Visit the graveyard">${icon('grave')}Graveyard</button></div>`) +
        `<div class="editions" role="group" aria-label="Chronicle view">
          <button data-edition="facts" aria-pressed="${!reading}">Facts</button>
          <button data-edition="story" aria-pressed="${reading}">Story</button></div>` +
        picker + context + (filtered && !entries.length?'<p>No entries survive in this chronicle.</p>':'') + entries
          .map(([t], i) => {
            const source = entries[i][5];
            const date = source==='undated'?'Undated · Surviving addition':source === 'birth' ? 'Year ' + V.yearAt(t) + ' · From recorded age' :
              V.seasons[V.seasonAt(t)] + ' · Year ' + V.yearAt(t) +
              (source === 'register' ? ' · Parish register' : source ? ' · Cottage deed' : '');
            const heading = !reading || !i || source || entries[i-1][5] || Math.floor(entries[i - 1][0] / V.quarter) !== Math.floor(t / V.quarter);
            return `<div class="entry${reading ? ' prose' : ''}">${heading ? '<small>' + date + '</small>' : ''}<span></span></div>`;
          })
          .join('') + turn(reading ? 1 : -1, true);
    } else if (panel === 'village') {
      title = v.map.name;
      html = `<p>${Land.kinds[v.map.kind]} · ${v.map.pattern} · ${v.map.waterside} · Seed ${v.map.seed}</p>
        <div class="status">${V.fields(v).length} fields · ${V.homes(v).length} cottages · ${Math.round(v.food)} food</div>
        <p>${V.weather(v).summer} · ${V.weather(v).winter}</p><h3>Village life</h3><p>There’s room for ${V.capacity(v)} people with the current homes and farmland. ${v.project ? 'Neighbours are building ' + v.map.sites[v.project.id].label + '.' : ''}</p>
        ${v.mayor ? '<h3>Mayor</h3>'+row(V.person(v,v.mayor),'Elected by the village') : ''}
        <h3>Village benches</h3><p>Pick a bench, then preview a spot on the map. Visit an empty bench to see who last sat together.</p>
        ${V.activities.benches(v).map((id,i)=>'<div class="benchSlot">'+
          (id?placeButton(id,'Bench '+(i+1),true):'')+
          '<button class="outline" data-slot="'+i+'">'+icon('seat')+
          (id?(v.benchMoves?.[i]?'Change spot':'Move'):'Place bench '+(i+1))+'</button></div>'+moveNotice(i)).join('')}
        <h3>New village</h3>
        <p>Preview other landscapes before you decide. Use Share to keep a snapshot of this village.</p>
        <button id="choose" class="primary">${icon('house')}Choose a new landscape</button>`;
    } else if (panel === 'help') {
      title = 'Field guide';
      html = `<button id="walkStart" class="primary">${icon('compass')}Take a village walk</button>
      <h3>Watch a life unfold</h3><p>Choose a villager on the map or in Villagers. Follow them, meet their neighbours or encourage a change of routine. Their panel shows both sides of a conversation. Select a building to find its residents and visitors.</p>
      <h3>Along the woodland trails</h3><p>Open Villagers and choose Find an animal. Pick a portrait to follow a woodland animal or visit the pasture. Pick it again to stop following.</p>
      <h3>Family and friends</h3><p>Open a villager’s details and choose View family tree. Select a relative, then Trace branch to follow their line. Under Neighbours you can see who the villager likes or dislikes. Choose a name to meet them.</p>
      <h3>Village memories</h3><p>Babies rest in cradles or travel in a parent’s arms. Toddlers stay indoors until three. Follow a name or place in the chronicle to visit. Choose Read their story on a villager or memorial, or House history in a cottage. Star people and families to find them again in Villagers. A dancer may revive a favourite gathering years later. After twelve burials the parish opens a second churchyard. After 24, older stones are reused. The local parish register keeps family connections. Use the Chronicle year picker to revisit earlier decades.</p>
      <h3>Look around</h3><p>Drag to orbit. Hold Space and drag to pan, or use right-drag or Shift-drag. Tap Space to pause or resume. Scroll or pinch to zoom. Use two fingers to pan. Tap the compass to return to the village.</p>
      <p>Use the camera, press P or choose Take a picture in Share. Preview the view without controls, then download or discard it.</p>
      <h3>Let time pass</h3><p>Each season lasts 75 seconds at 1×. A year takes five minutes, a minute at 5×, 30 seconds at 10× or six seconds at 50×. The village runs while this tab is visible. Food, homes and harvests shape how many people stay. New workshops appear as the village grows.</p>
      <p>${shared ? 'You’re visiting a shared village. Use Share to keep your changes.' : 'This village saves on this device. Choose its name to start another landscape.'}</p>
      <h3>Shortcuts</h3><p>Space pauses time. Use arrows to orbit, WASD to pan, + and − to zoom, C to reset, V for villagers, J for the chronicle and Esc to close.</p>`;
    } else if (panel === 'share') {
      title = 'Save & share';
      const offline = location.protocol === 'file:';
      html = `<button class="outline" id="takePicture" aria-haspopup="dialog">${icon('camera')}Take a picture</button>
      <h3>Village files</h3><p>Keep the village, all available chronicle pages and favourites together.</p>
      <div class="marks"><button class="outline" id="saveFile">Save file</button><button class="outline" id="loadFile">Open file</button></div>
      <input type="file" id="filePicker" accept=".json,application/json" hidden>
      ${fromFile?'<p>This visit is open from a file. Changes stay here until you save another file or keep the village on this device.</p><button class="primary" id="keepFile">Keep on this device</button>':''}
      <h3>Share a snapshot</h3><p>${offline ? 'Send this code with the Hearthvale HTML file.' : 'Send a snapshot of the village at this moment.'} It opens paused with recent family records and up to 24 events. Use a village file for the full history.</p>
      <input readonly id="code" aria-label="Village link or code" placeholder="Saving…"><button class="primary" id="copy" disabled>Copy ${offline ? 'code' : 'link'}</button>
      <h3>Visit another village</h3><input id="paste" aria-label="Paste a village link or code" placeholder="Paste a link or code"><button id="visit" class="outline">Open village</button>
      <small>Your local village stays saved while you visit.</small>`;
    }
    $('heading').textContent = title;
    const newest = news && v.news[0];
    if (!force && refresh.html === html && newest === refresh.newest) {
      if (panel==='roster') updateFavourites(body);
      return;
    }
    refresh.html = html;
    refresh.newest = newest;
    // Hold the line being read as new events arrive.
    const top = body.getBoundingClientRect().top;
    const anchors = news && !force && scroll > 0 && !pinned
      ? [...body.querySelectorAll('.entry')].filter(el => el.getBoundingClientRect().bottom > top)
          .map(el => [records.indexOf(el.record), el.getBoundingClientRect().top]).filter(([i]) => i >= 0)
      : [];
    body.innerHTML = html;
    if (panel==='roster') updateFavourites(body);
    if (news) {
      body.querySelectorAll('.entry').forEach((el, i) => {
        el.record = records[i];
        const line=el.querySelector('span');
        linkEntry(line, entries[i]);
        if (selection?.life && Chronicle.result(records[i])) {
          const button=document.createElement('button');
          button.textContent='See the count';
          button.dataset.count=records[i][0];
          line.append(' ',button);
        }
      });
    }
    body.scrollTop = pinned ? body.scrollHeight : scroll;
    if (anchors.length) {
      const [i, y] = anchors[0];
      body.scrollTop += body.querySelectorAll('.entry')[i].getBoundingClientRect().top - y;
    }
    if (panel === 'share') {
      const code = $('code'),
        copy = $('copy');
      Share.encode(v)
        .then((hash) => {
          code.value = location.protocol === 'file:' ? hash : location.origin + location.pathname + hash;
          copy.disabled = false;
        })
        .catch(() => toast('This browser cannot compress village links.'));
    }
  }
  function relations(p) {
    const tutor=V.mentor(v,p), student=V.apprentice(v,p);
    const [spot,companion,times]=p.habit||[];
    const friend=companion && V.recorded(v,companion);
    const memory=times>=2 || (times && V.activities.hasBench(v,spot))?'<h3>A familiar haunt</h3>'+placeButton(spot,
      friend?'Remembers talking with '+V.name(friend):'A favourite place to linger',true):'';
    const kin=new Map(V.kin(v,p).map(([q,tie])=>[q.id,tie]));
    return (
      (tutor || student ? '<h3>Apprenticeship</h3>'+row(tutor||student,tutor?'Learning from':'Teaching')+
        placeButton((tutor||p).job,'Workshop')+(V.activities.canJoin(v,p)?'<button class="outline" id="joinMentor">Join '+V.first[tutor.first]+' at '+v.map.sites[tutor.job].label+'</button>':''):'') + memory + web(p) +
      (p.age < 3
        ? ''
        : '<h3 id="neighbours" tabindex="-1">Neighbours</h3>' +
          (p.links
            .map(([id, n]) => {
              const q = V.person(v, id);
              return q
                ? row(q, [kin.get(q.id),q.home===p.home?'Housemate':'',p.job && q.job===p.job?'Co-worker':'',
                  isFriend(n) ? 'Friend' : n < 0 ? 'Dislikes' : n > 0 ? 'Friendly' : 'Acquaintance'].filter(Boolean).join(' · '))
                : '';
            })
            .join('') || '<small>Still getting to know the village.</small>'))
    );
  }
  // Preview the actual generated map without advancing time or saving it.
  // A returning player can back out without replacing their parish register.
  let previousVillage;
  function rollSeed() {
    return crypto.getRandomValues(new Uint32Array(1))[0];
  }
  function previewMap(kind,seed) {
    if (v.map.kind !== kind || v.map.seed !== seed) v = V.create(seed,kind);
    $('seed').value = seed;
    for (const b of $('landscapes').children)
      b.setAttribute('aria-pressed',String(Number(b.dataset.kind)===kind));
    $('prospect').textContent = v.map.name + ' · ' + v.map.pattern + ' · ' + v.map.waterside + ' · '+V.homes(v).length+' homes';
    paint();
  }
  function showArrival(returning) {
    if (returning) save();
    previousVillage = returning ? {world:v,paused,clock} : null;
    close();
    arrival.hidden = false;
    selection = { preview:true };
    $('hud').hidden = true;
    $('gameTitle').prepend($('seal'));
    $('guided').checked = !returning;
    $('returnVillage').hidden = $('replaceWarning').hidden = !returning;
    $('returnVillage').textContent = 'Return to ' + v.map.name;
    setPaused(true);
    previewMap(v.map.kind,returning ? rollSeed() : v.map.seed);
    if (returning) $('landscapes').querySelector('[aria-pressed=true]').focus({preventScroll:true});
  }
  // A saved village or shared snapshot can skip the arrival screen entirely.
  function enterVillage() {
    if (arrival.hidden) globalThis.experimentAction?.('start');
  }
  $('scene').addEventListener('pointerdown', enterVillage);
  $('scene').addEventListener('wheel', enterVillage, {passive:true});
  $('hud').addEventListener('click', enterVillage);
  function leaveArrival() {
    arrival.hidden = true;
    selection = null;
    $('hud').hidden = false;
    $('village').prepend($('seal'));
    previousVillage = null;
    view.reset();
    enterVillage();
  }
  $('returnVillage').onclick = () => {
    if (!previousVillage) return;
    v = previousVillage.world;
    clock = previousVillage.clock;
    setPaused(previousVillage.paused);
    leaveArrival();
    paint();
    $('village').focus({preventScroll:true});
  };
  $('landscapes').onclick = e => {
    const button = e.target.closest('[data-kind]');
    if (button) previewMap(Number(button.dataset.kind),v.map.seed);
  };
  $('shuffle').onclick = () => previewMap(v.map.kind,rollSeed());
  $('seed').onkeydown = e => {
    // Enter previews a typed seed. Only the start button replaces a save.
    if (e.key==='Enter') {
      e.preventDefault();
      if ($('seed').reportValidity()) $('seed').blur();
    }
  };
  $('seed').onchange = () => {
    if ($('seed').validity.valid) previewMap(v.map.kind,$('seed').valueAsNumber);
  };
  $('founding').onsubmit = e => {
    e.preventDefault();
    previewMap(v.map.kind,$('seed').valueAsNumber);
    leaveArrival();
    start(v,false);
    if ($('guided').checked) walk();
  };
  function start(world, isShared, file=null) {
    close();
    v = world;
    fromFile=!!file;
    archive = file?.archive || new Chronicle(v);
    chapter = null;
    fraction = clock = 0;
    shared = isShared;
    favourites.clear();
    for (const id of file?.favourites||[]) favourites.add(id);
    saveFavourites();
    seen = v.tick;
    setPaused(isShared);
    if (!isShared && location.hash) history.replaceState(null, '', location.href.split('#')[0]);
    save();
    paint();
  }
  $('body').addEventListener('toggle', e => {
    const group = e.target.dataset.group;
    if (!group || !e.target.isConnected) return;
    if (e.target.open) collapsed.delete(group);
    else collapsed.add(group);
  },true);
  $('body').onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id==='enterRoom') {
      selection.inside=true;
      selection.visit={};
      view.enter(v.map.sites[selection.site]);
      refresh(true);
      $('scene').tabIndex=-1;
      $('scene').focus({preventScroll:true});
      return;
    }
    if (b.dataset.cancelMove!=null) {
      V.activities.cancelMove(v,Number(b.dataset.cancelMove));
      save();
      refresh(true);
      toast('Bench move cancelled.');
      return;
    }
    if (b.dataset.slot!=null) return showSpots(Number(b.dataset.slot));
    if (b.id==='manageBenches') return open('village');
    if (b.id==='bench') {
      const id=selection.site, benches=V.activities.benches(v), here=benches.indexOf(id);
      if (V.activities.moveBench(v,here>=0?null:id,here>=0?here:benches.indexOf(null))) {
        save();
        view.locate(v.map.sites[id]);
        refresh(true);
      }
      return;
    }
    if (b.id==='joinMentor') {
      if (V.activities.join(v,V.person(v,selection.person))) save();
      refresh(true);
      return;
    }
    if (b.dataset.favourite) {
      const id=Number(b.dataset.favourite);
      if (favourites.has(id)) favourites.delete(id); else favourites.add(id);
      saveFavourites();
      refresh(true);
      return;
    }
    if (b.dataset.count) return open('news',{count:Number(b.dataset.count)});
    if (b.dataset.life) return open('news',{life:Number(b.dataset.life)});
    if (b.dataset.cottage) return open('news',{cottage:Number(b.dataset.cottage)});
    if (b.id==='animals') return open('animals',{});
    if (b.dataset.animal) {
      const kind=b.dataset.animal;
      following=!following || selection.animal!==kind;
      selection.animal=kind;
      view.follow(following ? kind : null);
      refresh();
      $('body').querySelector('[data-animal="'+kind+'"]').focus({preventScroll:true});
      return;
    }
    if (b.id === 'takePicture') return takePicture();
    if (b.id === 'walkStart') return walk();
    if (b.id === 'walkNext') return selection.step===lastStop ? close() : walk(selection.step+1,selection.person);
    if (b.id === 'walkNeighbours') {
      inspect(selection.person);
      $('neighbours').focus({preventScroll:true});
      $('neighbours').scrollIntoView({block:'start'});
      return;
    }
    if (b.id === 'walkExit') {
      const read = selection.step===lastStop;
      close();
      if (read) open('news');
      return;
    }
    if (b.id==='years') return showDecades($('decades').hidden);
    if (b.dataset.year) return turnTo(Number(b.dataset.year));
    if (b.dataset.edition) {
      reading = b.dataset.edition === 'story';
      refresh(true);
      $('body').scrollTop = 0;
      $('body').querySelector('[data-edition][aria-pressed=true]').focus({ preventScroll: true });
    } else if (b.dataset.root) showTree(V.recorded(v, Number(b.dataset.root)));
    else if (b.dataset.jump) jump(Number(b.dataset.jump));
    else if (b.hasAttribute('data-market')) goTo(0,true);
    else if (b.dataset.place) goTo(Number(b.dataset.place));
    else if (b.dataset.person) inspect(Number(b.dataset.person));
    else if (b.dataset.site) site(Number(b.dataset.site));
    else if (b.id === 'follow') toggleFollow();
    else if (b.dataset.nursery) {
      const id=Number(b.dataset.nursery);
      open('site',{site:id,inside:true});
      view.enter(v.map.sites[id]);
    }
    else if (b.id==='room' || b.id==='locate') {
      selection.inside=b.id==='room' && !selection.inside;
      const lot=v.map.sites[selection.site];
      if (selection.inside) view.enter(lot);
      else view.locate(lot,selection.market);
      refresh(true);
    }
    else if (b.id === 'choose') showArrival(true);
    else if (b.id==='saveFile') {
      const data=new Blob([archive.file(v,favourites)],{type:'application/json'});
      if (data.size>Chronicle.fileLimit) return toast('This history exceeds the 32 MB file limit.');
      const a=document.createElement('a');
      a.download=v.map.name+'-Year-'+V.yearAt(v.tick)+'.hearthvale.json';
      a.href=URL.createObjectURL(data);
      a.click();
      globalThis.experimentAction?.('download');
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    } else if (b.id==='loadFile') $('filePicker').click();
    else if (b.id==='keepFile' && fromFile) {
      if (!db) return toast('Local history storage is unavailable. Save a file instead.');
      if (!confirm('Replace the saved village, chronicle and favourites on this device with '+v.map.name+'?')) return;
      setPaused(true);
      const book=archive;
      b.disabled=true;
      try {
        const old=localStorage.getItem(key);
        localStorage.setItem(key,Share.pack(v));
        try { await book.save(db); }
        catch {
          if (old===null) localStorage.removeItem(key);
          else localStorage.setItem(key,old);
          book.replace=true;
          book.dirty=new Set(book.chapters.keys());
          throw Error('Storage full');
        }
        if (archive!==book) return;
        fromFile=shared=false;
        saveFavourites();
        if (location.hash) history.replaceState(null,'',location.href.split('#')[0]);
        if (panel==='share') refresh(true);
        toast('This village now saves on this device.');
      } catch {
        b.disabled=false;
        toast('Could not keep this village. Save a file instead.');
      }
    } else if (b.id === 'copy') {
      const code = $('code');
      code.select();
      try {
        await navigator.clipboard.writeText(code.value);
        globalThis.experimentAction?.('share');
        toast('Village copied');
      } catch {
        toast('Copy the selected text to share.');
      }
    } else if (b.id === 'visit') {
      const code = $('paste').value.trim();
      try {
        const snapshot = await Share.decode(code.slice(code.indexOf('#')));
        save();
        start(snapshot, true);
      } catch {
        toast('That village code could not be opened.');
      }
    }
  };
  $('saveVillage').onclick=()=>panel==='share'?dismiss():open('share');
  $('openVillage').onclick=()=>$('arrivalFile').click();
  const compactTools=matchMedia('(max-width: 520px)');
  function shareIcon() {
    const b=$('share');
    b.innerHTML=icon(compactTools.matches?'save':'share');
    b.title=compactTools.matches?'Save and share village':'Share village';
    b.setAttribute('aria-label',b.title);
  }
  shareIcon();
  compactTools.addEventListener('change',shareIcon);
  $('arrivalFile').onchange=$('body').onchange = async (e) => {
    if (e.target.id==='filePicker' || e.target.id==='arrivalFile') {
      const file=e.target.files[0];
      e.target.value='';
      if (!file) return;
      if (file.size>Chronicle.fileLimit) return toast('Choose a village file under 32 MB.');
      try {
        const opened=Chronicle.restore(await file.text());
        if (!e.target.isConnected) return;
        if (e.target.id==='arrivalFile') {
          if (arrival.hidden) return;
          leaveArrival();
        } else save();
        start(opened.v,true,opened);
        toast('Opened paused. Choose Share to keep this village.');
      } catch { toast('Could not open this village file.'); }
      return;
    }
    if (e.target.id === 'wish') {
      const person=V.person(v,selection.person);
      if (person.intent!==V.workWish) delete person.intent;
      person.wish=Number(e.target.value);
      delete person.join;
      $('wishHint').textContent=wishHint(person);
      save();
    }
  };
  for (const id of ['news', 'roster', 'places', 'help', 'share', 'village'])
    $(id).onclick = () => (panel === id ? dismiss() : open(id));
  $('back').onclick = () => panel === 'tour' ? walk(selection.step-1,selection.person) : open(...historyStack.pop(), true);
  $('close').onclick = $('resumeGuide').onclick = dismiss;
  const print = $('print'), download = $('downloadPicture');
  let developing = false;
  async function takePicture() {
    if (developing || print.open || tree.open || !arrival.hidden) return;
    developing = true;
    const name = v.map.name, season = V.seasons[V.seasonAt(v.tick)], year = V.yearAt(v.tick);
    try {
      const image = await view.picture(v.map);
      if (!image) throw Error('Empty canvas');
      if (tree.open || !arrival.hidden || v.map.name !== name) return;
      $('printName').textContent = name;
      $('printDate').textContent = season + ' · Year ' + year;
      download.download = name + '-' + season + '-Year-' + year + '.png';
      download.href = $('printView').src = URL.createObjectURL(image);
      print.showModal();
    } catch {
      toast('Could not take a picture. Try again.');
    } finally {
      developing = false;
    }
  }
  $('cameraShot').onclick = takePicture;
  $('discardPicture').onclick = () => print.close();
  download.onclick = () => {
    globalThis.experimentAction?.('download');
    print.close('download');
  };
  print.onclose = () => {
    const url = download.href;
    $('printView').removeAttribute('src');
    download.removeAttribute('href');
    // Allow the browser to start reading a requested download before cleanup.
    if (print.returnValue === 'download') setTimeout(() => URL.revokeObjectURL(url), 30000);
    else URL.revokeObjectURL(url);
    print.returnValue = '';
  };
  $('pause').onclick = () => setPaused(!paused);
  $('reset').onclick = () => {
    if (panel !== 'tour') dismiss();
    view.reset();
  };
  $('plus').onclick = () => view.magnify(0.74);
  $('minus').onclick = () => view.magnify(1 / 0.74);
  $('full').hidden = !document.fullscreenEnabled;
  $('full').onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  $('speeds').onclick = (e) => {
    if (!e.target.dataset.speed) return;
    speed = Number(e.target.dataset.speed);
    for (const b of $('speeds').children) b.setAttribute('aria-pressed', String(b === e.target));
    setPaused(false);
  };
  $('benchSpots').onclick=e=>{
    const b=e.target.closest('[data-spot]');
    if (b) previewSpot(Number(b.dataset.spot));
  };
  $('spotPicker').onclick=()=>showSpotList($('spotList').hidden);
  $('spotList').onclick=e=>{
    const option=e.target.closest('[data-choice]');
    if (!option) return;
    previewSpot(Number(option.dataset.choice));
    $('spotPicker').focus({preventScroll:true});
  };
  for (const event of ['pointerdown','focusin']) document.addEventListener(event,e=>{
    if (!$('spotList').hidden && !e.target.closest('#spotPicker,#spotList')) showSpotList(false);
  });
  $('otherSpots').onclick=()=>previewSpot(null);
  $('cancelBench').onclick=()=>{ view.reset(); open('village'); };
  $('dropBench').onclick=()=>{
    const {drop,slot}=selection;
    if (V.activities.moveBench(v,drop,slot)) {
      save();
      historyStack=[];
      open('site',{site:drop},true);
      view.locate(v.map.sites[drop]);
      toast(v.benchMoves?.[slot]?'Spot reserved. The bench will move when free.':'Bench placed at '+v.map.sites[drop].label+'.');
    } else toast('That spot is taken. Choose another spot.');
  };
  $('outside').onclick=()=>{
    delete selection.visit;
    selection.inside=false;
    view.locate(v.map.sites[selection.site]);
    refresh(true);
    $('enterRoom')?.focus({preventScroll:true});
  };
  $('insideWho').onclick=e=>{
    const b=e.target.closest('[data-person]');
    if(b) inspect(Number(b.dataset.person));
  };
  for (const b of $('walkPad').children) {
    const key=b.dataset.step;
    b.onpointerdown=e=>{
      b.setPointerCapture(e.pointerId);
      view.walkKey(key,true);
    };
    b.onlostpointercapture=()=>view.walkKey(key,false);
  }
  let spaceDown=null;
  window.addEventListener('blur',()=>{
    spaceDown=null;
    for (const key of ['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright']) view.walkKey(key,false);
    view.grab(false);
  });
  window.addEventListener('keyup',e=>{
    view.walkKey(e.key.toLowerCase(),false);
    if (e.key!==' ' || spaceDown==null) return;
    const held=performance.now()-spaceDown;
    spaceDown=null;
    if (!view.grab(false) && held<350 && !tree.open && !print.open) setPaused(!paused);
  });
  window.onkeydown = (e) => {
    if (tree.open || print.open) return;
    if (!arrival.hidden) {
      if (e.key==='Escape') $('returnVillage').click();
      return;
    }
    if (panel==='bench' && e.target.closest('#spotPicker,#spotList')) {
      const list=$('spotList');
      if (list.hidden && ['ArrowDown','ArrowUp'].includes(e.key)) {
        e.preventDefault();
        return showSpotList(true,e.key==='ArrowUp'?'end':'start');
      }
      if (!list.hidden) {
        if (e.key==='Escape' || e.key==='Tab') {
          showSpotList(false);
          $('spotPicker').focus({preventScroll:true});
          return;
        }
        const buttons=[...list.querySelectorAll('[role="option"]')], i=buttons.indexOf(e.target);
        const next={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:buttons.length-1}[e.key];
        if (next!=null) {
          e.preventDefault();
          buttons[Math.max(0,Math.min(next,buttons.length-1))]?.focus();
        }
        return;
      }
    }
    if (panel==='news' && $('decades') && !$('decades').hidden) {
      if (e.key==='Escape') return showDecades(false);
      if (e.target.closest('#decades')) {
        const buttons = [...$('decades').children], current = buttons.indexOf(e.target);
        const next = {Home:0,End:buttons.length-1,ArrowLeft:current-1,ArrowRight:current+1,
          ArrowUp:current-2,ArrowDown:current+2}[e.key];
        if (next!=null) {
          e.preventDefault();
          buttons[Math.max(0,Math.min(next,buttons.length-1))].focus();
          return;
        }
      }
    }
    if (e.key === 'Escape') {
      if (panel==='bench') return $('cancelBench').click();
      if(selection?.visit) return $('outside').click();
      dismiss();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.matches('input,select,textarea,[contenteditable]')) return;
    if (e.key === ' ' && e.target.matches('button:focus-visible')) return;
    if (e.key===' ') {
      e.preventDefault();
      if (!e.repeat && spaceDown==null) {
        spaceDown=performance.now();
        view.grab(true);
      }
      return;
    }
    const controls = {
      p: 'cameraShot',
      c: 'reset',
      b: 'places',
      v: 'roster',
      j: 'news',
      '+': 'plus',
      '=': 'plus',
      '-': 'minus',
    };
    const key = e.key.toLowerCase();
    if (controls[key]) {
      e.preventDefault();
      if (key !== 'p' || !e.repeat) $(controls[key]).click();
    }
    const pan = { w: [0, -54], a: [-54, 0], s: [0, 54], d: [54, 0] };
    const orbit = {
      arrowup: [0, 0.12],
      arrowdown: [0, -0.12],
      arrowleft: [-0.18, 0],
      arrowright: [0.18, 0],
    };
    if (pan[key] || orbit[key]) {
      e.preventDefault();
      if (selection?.visit) view.walkKey(key,true);
      else if (pan[key]) view.pan(...pan[key]);
      else view.rotate(...orbit[key]);
    }
  };
  let last = performance.now();
  // Limit idle GPU work on high refresh rate displays.
  const framePeriod = 1000 / 30;
  function frame(now) {
    if (now - last < framePeriod - 1) {
      requestAnimationFrame(frame);
      return;
    }
    const dt = Math.max(0, Math.min(0.5, (now - last) / 1000));
    last = now;
    if (!arrival.hidden) clock += dt * 0.5;
    else if (!paused && !document.hidden && !tree.open && !print.open) {
      fraction += dt * speed;
      clock += dt * Math.min(2, Math.sqrt(speed));
      const previous = v.tick;
      while (fraction >= 1) {
        V.step(v);
        fraction--;
      }
      if (previous !== v.tick) {
        paint();
        if (Math.floor(previous / 5) !== Math.floor(v.tick / 5)) save();
      }
    }
    const yaw = view.render(v, v.tick + fraction, dt, clock, selection);
    if (!$('benchSpots').hidden) for(const b of $('benchSpots').children) {
      const spot=view.spotPin(v.map.sites[Number(b.dataset.spot)]);
      b.hidden=!spot;
      if (spot) b.style.transform='translate('+Math.round(spot.x)+'px,'+Math.round(spot.y)+'px) translate(-50%,-84%)';
    }
    $('compass').style.transform = 'rotate(' + yaw + 'rad)';
    const tag = selection?.person && view.tag(selection.person);
    $('tag').hidden = !tag;
    if (tag) {
      $('tag').style.left = tag.x + 'px';
      $('tag').style.top = tag.y + 'px';
      const p = V.person(v, selection.person);
      const walk=following && V.stroll(v,p);
      $('tag').textContent = V.first[p.first] + (walk ? ' · Walking with '+V.first[walk.other.first] :
        following ? ' · ' + V.action(v, p) : '');
    }
    $('loading').hidden = true;
    requestAnimationFrame(frame);
  }
  document.onvisibilitychange = () => {
    last = performance.now();
    save();
  };
  if (!restored && !shared) showArrival(false);
  else paint();
  requestAnimationFrame(frame);
})();
