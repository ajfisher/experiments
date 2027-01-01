const {test}=require('node:test');
const assert=require('node:assert/strict');
const V=require('./src/village'), Share=require('./src/share'), Rooms=require('./src/rooms');
function scene() {
  const v=V.create(), baker=v.people.find(p=>V.role(v,p)==='Baker');
  const pupil=v.people.find(p=>V.role(v,p)==='Farmer' && p.age<37);
  const job=baker.job, site=v.map.sites[job];
  baker.age=58;
  baker.span=78;
  v.apprentices=[[baker.id,pupil.id,job,0]];
  const visit=p=>Object.assign(p,{from:p.home,to:job,depart:0,arrive:0,until:14,withId:0});
  visit(pupil);
  visit(baker);
  V.activities.reserve(v);
  return {v,baker,pupil,site,visit};
}
test('a work station has one owner, releases on interruption and pairs only two present workers',()=>{
  const {v,baker,pupil,site,visit}=scene();
  const visitor=v.people.find(p=>p.age>17 && p!==baker && p!==pupil);
  visit(visitor);
  V.activities.reserve(v);
  assert.equal(Rooms.occupants(v,site).length,2);
  const task=p=>V.activities.task(v,p);
  assert.equal(task(visitor),undefined);
  assert.notEqual(task(baker).slot,task(pupil).slot);
  assert.equal(task(pupil).partner,baker);
  baker.to=baker.home;
  baker.arrive=v.tick+4;
  V.activities.reserve(v);
  assert.equal(task(pupil).partner,null);
  assert.equal(Rooms.station(v,baker),-1);
  v.tick=pupil.until;
  V.activities.reserve(v);
  assert.equal(task(pupil),undefined);
});

test('stations survive a share and batches of 50 steps, including saves before stations existed',async()=>{
  const v=V.create();
  while(v.tick<170 || !v.stations.size) V.step(v);
  const saved=Share.pack(v);
  const copy=Share.unpack(saved);
  assert.equal(Share.pack(copy),saved);
  const old=JSON.parse(saved);
  const state=old[18].pop();
  assert.ok(Share.unpack(JSON.stringify(old)).stations instanceof Map);
  state.slots.push(state.slots[0]);
  old[18].push(state);
  assert.throws(()=>Share.unpack(JSON.stringify(old)),/Invalid village/);
  for(let group=0;group<20;group++) {
    for(let i=0;i<50;i++) V.step(copy);
    for(let i=0;i<50;i++) V.step(v);
    assert.equal(Share.pack(copy),Share.pack(v));
  }
});


test('a one-off invitation keeps the farm post and synchronises a real lesson after reload',()=>{
  const {v,pupil,baker}=scene(), job=pupil.job;
  assert.equal(V.activities.task(v,pupil).phase,'show');
  assert.match(V.action(v,pupil),/Watching/);
  assert.equal(V.activities.task(v,baker,7).phase,'copy');
  assert.equal(V.activities.task(v,pupil,10).phase,'pass');
  pupil.to=job;
  pupil.until=3;
  V.activities.reserve(v);
  assert.equal(V.activities.join(v,pupil),true);
  const copy=Share.unpack(Share.pack(v)), b=V.person(copy,pupil.id);
  assert.equal(b.join,baker.id);
  for(let i=0;i<100 && b.join;i++) V.step(copy);
  assert.equal(b.job,job);
  assert.equal(b.to,baker.job);
  assert.equal(b.join,undefined);
  assert.equal(V.activities.task(copy,b).partner.id,baker.id);
  assert.ok(b.until>=copy.tick+12);
  const a=V.mentor(copy,b);
  a.to=a.home;
  V.activities.reserve(copy);
  assert.match(V.action(copy,b),/Practising alone/);
});


test('a craft remembers a completed lesson once and the object survives succession',()=>{
  const {v,baker,pupil,site}=scene();
  while (v.tick<11) V.step(v);
  assert.ok(!v.lessons?.length);
  while (v.tick<13) V.step(v);
  V.activities.finishLessons(v);
  assert.equal(v.news.filter(e=>e[1].includes('bakehouse oven')).length,1);
  baker.age=64;
  const copy=Share.unpack(Share.pack(v));
  while(copy.tick<=V.yearLength) V.step(copy);
  assert.equal(V.person(copy,pupil.id).job,site.id);
  assert.deepEqual(copy.lessons.find(([id])=>id===site.id),[site.id,baker.id,pupil.id,13]);
});


test('two repairers brace and mend together, finish sooner, and remember one another',()=>{
  const v=V.create(), site=V.fields(v)[0].id;
  const [a,b]=v.people.filter(p=>p.age>=18 && !p.withId);
  for(const p of [a,b]) Object.assign(p,{to:site,arrive:0,until:10});
  v.repairs=[[site,8]];
  const feeling=()=>a.links.find(([id])=>id===b.id)?.[1]||0;
  const before=feeling();
  assert.match(V.action(v,b),/Holding the fence/);
  V.step(v);
  assert.equal(v.repairs[0][1],11);
  V.step(v);
  assert.equal(v.repairs.length,0);
  assert.equal(feeling(),before+1);
  assert.ok(v.news.some(e=>e[2]===a.id && e[4]===b.id && e[3]===site));
});
test('cottage history credits the foundation crew across a save and credits a real roofer',()=>{
  const v=V.create();
  while(!v.project?.foundation && v.tick<10000) V.step(v);
  assert.ok(v.project?.foundation);
  const {id,foundation}=v.project, copy=Share.unpack(Share.pack(v));
  while(copy.project?.id===id && copy.tick<v.tick+3000) V.step(copy);
  const made=copy.news.find(e=>e[3]===id && e[1].includes('finished'));
  assert.ok(made && [made[2],made[4]].includes(foundation));
  assert.ok(made[1].includes(V.name(V.person(v,foundation))));
  assert.ok(made[1].includes(V.name(V.person(copy,made[2]))));
  assert.match(made[1],/roof/);
});


test('parents can find arrivals and election results are restricted to a single poll',()=>{
  const Chronicle=require('./src/chronicle'), v=V.create();
  const book=v.archive=new Chronicle(v);
  const outcomes=new Set(), counts=new Set();
  for(let tick=0;tick<12000 && (outcomes.size<2 || counts.size<2);tick++) {
    V.step(v);
    for(const e of v.news) {
      if(e[0]!==v.tick) continue;
      if(Chronicle.result(e)) counts.add(e[0]);
      if(!/ (was born|joined the family by adoption) at /.test(e[1])) continue;
      const child=V.person(v,e[2]);
      for(const life of child.parents) assert.ok(book.entriesFor({life},v).includes(e));
      outcomes.add(!!child.adopted);
    }
  }
  assert.equal(outcomes.size,2);
  assert.ok(counts.size>=2);
  const count=[...counts][0], results=book.entriesFor({count},v);
  assert.ok(results.length>=2 && results.every(e=>e[0]===count));
  assert.ok(results.some(e=>e[1].includes('was elected mayor')));
});


test('a familiar place comes from real conversations and gives a gentle bias without overriding wishes',()=>{
  const v=V.create();
  while(!v.people.some(p=>p.habit?.[2]>=2) && v.tick<5000) V.step(v);
  const p=v.people.find(p=>p.habit?.[2]>=2);
  assert.ok(p);
  const [id,friend]=p.habit;
  assert.ok(V.relative(v,friend));
  const copy=Share.unpack(Share.pack(v));
  assert.deepEqual(V.person(copy,p.id).habit,p.habit);
  p.to=p.home;
  p.links=[[friend,3]];
  const choices=[];
  for(let i=0;i<80;i++) { v.tick++; V.activities.suggest(v,p,choices); }
  assert.ok(choices.includes(id));
  p.wish=V.workWish;
  const busy=[];
  for(let i=0;i<80;i++) { v.tick++; V.activities.suggest(v,p,busy); }
  assert.deepEqual(busy,[]);
});
test('the bench fits the right verge of both walks in all landscapes and survives a link',async()=>{
  const Land=require('./src/land');
  for (const kind of [0,1,2]) {
    const v=V.create(1729,kind);
    for (const id of v.map.walks) {
      const spot=Land.bench(v.map.sites[id]);
      assert.ok(v.map.river(spot.x,spot.z)>0);
      assert.ok(!v.map.edges.some(([a,b])=>Land.overlaps(spot,Land.strip(v.map.points[a],v.map.points[b],0.38))));
      assert.ok(!v.map.footprints.some(b=>Land.overlaps(spot,b)));
      assert.ok(V.activities.moveBench(v,id));
      assert.equal((await Share.decode(await Share.encode(v))).bench,id);
    }
    assert.ok(!V.activities.moveBench(v,v.map.church));
    assert.ok(V.activities.moveBench(v,null));
    assert.equal(v.bench,null);
  }
});


test('a bench hosts two neighbours, keeps a shared memory, and resumes at 50×',async()=>{
  const v=V.create(), id=v.map.walks[0];
  V.activities.moveBench(v,id);
  const seats=()=>v.people.filter(p=>V.activities.current(v,p)?.site===id);
  while(v.tick<5000 && !seats().some(p=>V.activities.task(v,p).partner)) {
    V.step(v);
    assert.ok(seats().length<=2);
  }
  assert.equal(seats().length,2);
  const [a,b]=seats();
  assert.equal(V.activities.task(v,a).partner,b);
  assert.match(V.action(v,a),/Sharing the bench/);
  assert.equal(V.activities.moveBench(v,null),false);
  const copy=await Share.decode(await Share.encode(v));
  for(let i=0;i<50;i++) V.step(copy);
  for(let i=0;i<10;i++) V.step(v);
  assert.equal(a.habit[1],b.id);
  for(let i=10;i<50;i++) V.step(v);
  assert.equal(Share.pack(copy),Share.pack(v));
  a.links=[[b.id,-2]];
  a.to=b.to=id;
  assert.equal(V.activities.company(v,a,b),false);
});
