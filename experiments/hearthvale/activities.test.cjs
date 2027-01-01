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

test('walking indoors follows a clear aisle and cannot cross walls, furniture or a cradle',()=>{
  for (const seed of [1729,17,321]) {
    const v=V.create(seed);
    for(const site of v.map.sites.filter(Rooms.available)) {
      const plan=Rooms.plan(v.map,site), eye=Rooms.start(plan);
      assert.ok(Rooms.walkable(plan,eye.x,eye.z),site.type);
      const crib={x:0,z:0,rx:0.1,rz:0.1};
      Rooms.walk(plan,eye,0,5,[crib]);
      assert.ok(eye.z>0.23);
      Rooms.walk(plan,eye,0,5);
      assert.ok(eye.z<0);
      for(let i=0;i<36;i++) {
        eye.yaw=i*0.37;
        Rooms.walk(plan,eye,0.12,0.58);
        assert.ok(Rooms.walkable(plan,eye.x,eye.z));
      }
      for (let i=0;i<100;i++) for(const side of [0,1]) {
        const p=Rooms.pose(plan,{arrive:0,until:10},i/10,side,false,true);
        if(p.collecting) assert.ok(Rooms.walkable(plan,p.x,p.z),site.type);
      }
    }
  }
});

test('two independent benches use walkable town spots and keep legacy placements',async()=>{
  const Land=require('./src/land');
  for(const kind of [0,1,2]) {
    const v=V.create(1729,kind), {map:m}=v;
    assert.ok(m.rests.length>=2);
    for (const id of m.rests) {
      const s=m.sites[id], seat=Land.bench(s);
      assert.ok(![...m.footprints,...m.rails].some(b=>Land.overlaps(seat,b)));
      assert.ok(!m.edges.some(([a,b,width])=>Land.overlaps(seat,Land.strip(m.points[a],m.points[b],width))));
      assert.ok(Number.isFinite(m.routes[0][id].length));
    }
    const old=JSON.parse(Share.pack(v));
    old[6]=old[6].filter(id=>!m.rests.includes(id));
    old[18][4].bench=m.walks[0];
    delete old[18][4].secondBench;
    assert.deepEqual(V.activities.benches(Share.unpack(JSON.stringify(old))),[m.walks[0],null]);
    const [a,b]=m.rests;
    assert.ok(V.activities.moveBench(v,a,0));
    assert.ok(!V.activities.moveBench(v,a,1));
    assert.ok(V.activities.moveBench(v,b,1));
    const visits=new Set();
    while(visits.size<2 && v.tick<3000) {
      V.step(v);
      for(const id of [a,b]) if(V.activities.occupied(v,id)) {
        visits.add(id);
        assert.equal(V.activities.moveBench(v,null,id===a?0:1),false);
      }
    }
    assert.equal(visits.size,2);
    const reopened=await Share.decode(await Share.encode(v));
    assert.deepEqual(V.activities.benches(reopened),[a,b]);
    assert.equal(Share.pack(reopened),Share.pack(v));
  }
});

test('a move reserves its destination through a save and waits for both seats to clear',async()=>{
  const v=V.create(), A=V.activities, [old,other]=v.map.walks, [spot,next]=v.map.rests;
  assert.ok(A.moveBench(v,old,1));
  const seated=()=>v.people.filter(p=>A.current(v,p)?.site===old);
  while(v.tick<5000 && seated().length!==2) V.step(v);
  assert.equal(seated().length,2);
  assert.ok(A.moveBench(v,spot,1));
  assert.equal(v.secondBench,old);
  assert.equal(seated().length,2);
  assert.ok(!A.moveBench(v,spot,0));
  assert.ok(A.moveBench(v,next,1));
  assert.ok(A.canPlace(v,spot));
  A.cancelMove(v,1);
  assert.ok(A.canPlace(v,next));
  assert.equal(v.secondBench,old);
  assert.ok(A.moveBench(v,spot,1));
  assert.ok(A.moveBench(v,other,0));
  const snapshot=JSON.parse(Share.pack(v));
  for (const bad of [[spot,spot],[null,old],[null,other],[null,9999],[spot]]) {
    snapshot[18][4].moves=bad;
    assert.throws(()=>Share.unpack(JSON.stringify(snapshot)),/Invalid village/);
  }
  const copy=await Share.decode(await Share.encode(v));
  assert.deepEqual(copy.benchMoves,[null,spot]);
  const occupants=seated().map(p=>p.id);
  for(let i=0;i<50;i++) {
    V.step(v);
    assert.ok(seated().every(p=>occupants.includes(p.id)));
    if (seated().length) assert.equal(v.secondBench,old);
  }
  assert.deepEqual(A.benches(v),[other,spot]);
  assert.equal(v.benchMoves,undefined);
  for(let i=0;i<50;i++) V.step(copy);
  assert.equal(Share.pack(v),Share.pack(copy));
});

test('town benches face a path without intruding on the lane, stoop or garden',()=>{
  const Land=require('./src/land');
  for(const kind of [0,1,2]) for (const seed of [0,1,4,5,13,17,34,36,1729]) {
    const v=V.create(seed,kind), m=v.map;
    const lanes=m.edges.map(([a,b,r])=>Land.strip(m.points[a],m.points[b],r));
    const fronts=m.footprints.map(w=>Land.box(m.sites[w.id],w.rx+0.25,0.5,0,w.rz+0.46));
    const verges=m.rests.filter(id=>V.activities.canPlace(v,id));
    assert.ok(verges.length>=2);
    for (const id of verges) {
      const s=m.sites[id], seat=Land.bench(s);
      const feet=Land.box(s,0.54,0.72,-0.25);
      for (const yard of [m.yard,m.annex]) {
        const boundary=Land.box(m.sites[yard],2.53,2.36);
        assert.ok(!Land.overlaps(seat,boundary,0.9),'Leave room for the gathering by the gate');
      }
      assert.ok(!lanes.some(r=>Land.overlaps(seat,r,0.06)));
      assert.ok(![...fronts,...m.rails,...m.footprints].some(w=>Land.overlaps(feet,w)));
      // Face either the junction itself or the lane alongside it.
      const junction=m.points[s.door], front=Land.box(s,0.01,0.01,-0.85);
      const end=Land.box(s,0,0,-1.26);
      assert.ok(Math.hypot(end.x-junction.x,end.z-junction.z)<1e-6 ||
        lanes.some(r=>Math.abs(seat.a*r.a+seat.c*r.c)>0.999 && Land.overlaps(front,r)));
      for(const i of [-1,1]) for(const j of [-1,1]) {
        const leg=Land.box(s,0,0,i*0.15,j*0.55);
        assert.ok(Math.abs(m.ground(leg.x,leg.z)-m.ground(s.x,s.z))<=0.078);
      }
    }
    const first=m.sites[verges[0]];
    first.retired=true;
    assert.equal(V.activities.moveBench(v,first.id),false);
  }
});

test('walkers merge before an angled pinch and clear it in both directions',()=>{
  const Land=require('./src/land');
  const a={x:0,z:0},b={x:0,z:7};
  const walls=[Land.box({x:1.52,z:3.35,angle:0.13,id:1},0.81,1.23),
    Land.box({x:-1.28,z:3.47,angle:0.08,id:2},0.81,1.19)];
  const v={built:[1,2],map:{footprints:walls}};
  let oldX=-0.51;
  for(let i=0;i<700;i++) {
    const z=i/100;
    const x=-Land.lane(v,b,a,7-z,0.51);
    const other=Land.lane(v,a,b,z,0.48);
    for(const u of [x,other]) {
      const p={x:u,z,radius:0.25};
      Land.keepClear(p,walls);
      assert.ok(Math.hypot(p.x-u,p.z-z)<1e-6);
    }
    assert.ok(Math.abs(oldX-x)<0.018);
    assert.ok(other-x>0.47);
    oldX=x;
  }
});

test('Chronicle stories vary by occasion and stay with the same record across views',()=>{
  const facts=[
    'Ada Bell was born at Hill Cottage.',
    'Ada Bell joined the family by adoption at Hill Cottage.',
    'Ada Bell and Tom Vale wed at the Market green.',
    'Ada Bell passed away aged 73. Laid to rest in the South churchyard.',
    'Ada Bell, a travelling potter, took a room at The Stag Inn.',
    'Ada made friends with Tom at The Stag Inn.',
  ];
  const v=V.create(), before=Share.pack(v);
  for(const fact of facts) {
    const rows=Array.from({length:40},(_,i)=>Object.freeze([i*V.quarter,fact,7,3,12]));
    const stories=rows.map(V.story);
    assert.deepEqual(stories,rows.slice().reverse().map(V.story).reverse());
    assert.ok(new Set(stories.map(row=>row[1])).size>=12);
    stories.forEach(([tick,prose,...links],i)=>{
      assert.equal(tick,rows[i][0]);
      assert.deepEqual(links,rows[i].slice(2));
      for(const name of ['Ada Bell','Tom Vale','Hill Cottage','Market green','73','South churchyard','The Stag Inn','adoption'])
        if(fact.includes(name)) assert.ok(prose.includes(name),prose);
      for(const season of V.seasons) if(prose.includes(season.toLowerCase())) assert.equal(season,V.seasons[i%4]);
    });
  }
  const inferred=[0,'Ada Bell was born in Year 1.',7,null,0,'birth'];
  assert.deepEqual(V.story(inferred),inferred);
  v.news.map(V.story);
  assert.equal(Share.pack(v),before);
});

test('a crowded street resolves actual footsteps and keeps the chosen side through a bend',()=>{
  let prev=[];
  for (let frame=-48;frame<=48;frame++) {
    const t=frame/30;
    // Small changes in direction used to flip the miss distance on every
    // frame even when both pedestrians were already stepping aside.
    const pair=[1,-1].map((sign,i)=>({
      x:0.006*sign*(frame%2 ? -1 : 1), z:-10+sign*t, moving:true,
      angle:i*Math.PI+(frame%2 ? 0.04 : -0.04), tangent:i*Math.PI,
      pace:1, radius:0.25, previous:prev[i],
    }));
    V.steer(pair,()=>{},[],t,false);
    const [a,b]=pair;
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=0.499);
    if (Math.abs(t)<0.25) assert.ok(a.x>0 && b.x<0);
    if (frame>-48) for(const [i,p] of pair.entries()){
      const dx=p.x-prev[i].x, dz=p.z-prev[i].z;
      assert.ok(Math.hypot(dx,dz)<=2.55/30+1e-6);
      assert.ok(dz*(i ? -1 : 1)>0);
    }
    prev=pair.map(p=>p.walk);
    const paused=pair.map((p,i)=>({...p,previous:prev[i]}));
    V.steer(paused,()=>{},[],t,false);
    assert.deepEqual(paused.map(p=>p.walk),prev);
  }
});

test('neighbours share a stride and a conversation only on the common part of their errands',()=>{
  const v=V.create();
  let p;
  while (v.tick<500 && !(p=v.people.find(q=>V.stroll(v,q)))) V.step(v);
  assert.ok(p);
  const {other,lines}=V.stroll(v,p);
  assert.notEqual(other.to,p.to);
  const before=Share.pack(v);
  const copy=Share.unpack(before);
  const a=V.person(copy,p.id), b=V.person(copy,other.id);
  assert.deepEqual(V.stroll(copy,b),{other:a,lines});
  assert.equal(V.stroll(copy,a).other,b);
  const {start,end}=V.sharedWalks(copy).get(a.id);
  assert.ok(end-start>=6 && end<=Math.min(a.arrive,b.arrive));
  const t=start+2.4;
  const [left,right]=[a,b].map(q=>V.position(copy,q,t,V.sharedWalks(copy).get(q.id)));
  const dx=left.x-right.x, dz=left.z-right.z;
  assert.ok(Math.hypot(dx,dz)>0.5 && Math.hypot(dx,dz)<0.72);
  assert.ok(Math.abs(dx*Math.sin(left.angle)+dz*Math.cos(left.angle))<0.25);
  assert.equal(left.glance,-right.glance);
  assert.ok(left.glance);
  assert.deepEqual(Share.pack(copy),before);
  while (copy.tick<end) V.step(copy);
  assert.notEqual(V.stroll(copy,a)?.other,b);
  // Companionship is incidental. It must not consume randomness, change
  // the travellers' work, or delay their arrivals.
  while (v.tick<copy.tick) V.step(v);
  assert.deepEqual(Share.pack(copy),Share.pack(v));
  for (const change of [
    q=>q.links=[[p.id,-2]], q=>q.age=2, q=>q.withId=p.id,
    q=>{[q.to,q.from]=[q.from,q.to];},
  ]) {
    const w=Share.unpack(before);
    change(V.person(w,other.id));
    assert.notEqual(V.stroll(w,V.person(w,p.id))?.other.id,other.id);
  }
});

test('walkers anticipate a garden corner beside a table without sliding along the boundary',()=>{
  const Land=require('./src/land');
  const bed=Land.box({x:0.66,z:3.1,angle:-0.2},0.62,0.83);
  const fence=Land.box({x:0.1,z:4.15,angle:0.32},0.06,0.89);
  const walls=[bed,fence,Land.box({x:-1.72,z:4,angle:0.1},0.41,0.51)];
  const guide=Land.footpaths(walls);
  for(const sign of [1,-1]) {
    const person={depart:0,arrive:8,to:1};
    let samples=0, prev, turned=false;
    const pointAt=f=>{samples++;return {x:0,z:4+sign*(8*f-4)}};
    for(let i=0;i<=320;i++) {
      const f=i/320;
      const pos=guide(person,8,f,null,pointAt) || {x:0,z:4+sign*(8*f-4)};
      const {x,z}=pos;
      const check={x,z,radius:0.25};
      Land.keepClear(check,walls);
      assert.ok(Math.hypot(check.x-x,check.z-z)<1e-6,'no last-moment push');
      assert.ok(x<=0.001 && x> -1.1);
      if (Math.abs(z-4)<0.1) assert.ok(x< -0.17);
      if (sign===1 && z<1.75 && x< -0.025) turned=true;
      if (prev) {
        const step=Math.hypot(x-prev.x,z-prev.z);
        assert.ok(step>0.012 && step<0.045,'continuous progress');
        assert.ok(!walls.some(w=>Land.crosses(prev,pos,w,0.25)));
      }
      prev=pos;
    }
    if(sign===1) assert.ok(turned);
    assert.ok(samples<60,'the trip is planned once');
    person.depart+=10; person.arrive+=10;
    const straight=f=>({x:3,z:f*8});
    assert.equal(guide(person,8,0.5,null,straight),undefined,'next trip is clear');
  }
});

test('a new roadside obstruction changes the approach without changing the errand or a paused frame',()=>{
  const Land=require('./src/land');
  const v=V.create(), p={...v.people[0],from:0,to:v.map.walks[0],depart:0,arrive:30,until:45};
  const before=Share.pack(v), at=t=>V.position(v,p,t);
  const planter=Land.box(at(6),0.29,0.39), guide=Land.footpaths([planter]);
  const planned=t=>V.position(v,p,t,null,guide);
  assert.deepEqual(planned(2),at(2));
  assert.deepEqual(planned(30),at(30));
  const paused=planned(6);
  let prev=planned(3);
  for(let i=91;i<=300;i++) {
    const a=planned(i/30);
    assert.ok(Math.hypot(a.x-prev.x,a.z-prev.z)<0.075);
    assert.ok(!Land.crosses(prev,a,planter,0.25));
    prev=a;
  }
  assert.deepEqual(planned(6),paused);
  assert.deepEqual(V.position(v,p,6,null,Land.footpaths([])),at(6));
  assert.equal(Share.pack(v),before);
});

test('a long row of garden fronts leaves a continuous path past a narrow opening',()=>{
  const Land=require('./src/land');
  const walls=Array.from({length:9},(_,i)=>Land.box({x:2+2*i,z:-0.4},0.4,0.2));
  walls.push(Land.box({x:6,z:0.66},0.68,0.26));
  const guide=Land.footpaths(walls);
  for (const sign of [1,-1]) {
    const p={depart:0,arrive:20,to:1};
    const pointAt=f=>({x:10+sign*(20*f-10),z:0});
    let prev=pointAt(0);
    for(let i=1;i<=600;i++) {
      const pos=guide(p,20,i/600,null,pointAt) || pointAt(i/600);
      const next={x:pos.x,z:pos.z,radius:0.25};
      Land.keepClear(next,walls);
      assert.ok(Math.hypot(next.x-pos.x,next.z-pos.z)<1e-6,'no push out of a fence');
      assert.ok(!walls.some(w=>Land.crosses(prev,pos,w,0.25)));
      assert.ok((pos.x-prev.x)*sign>0.015 && Math.abs(pos.x-prev.x)<0.06);
      prev=pos;
    }
  }
});

test('three pairs take turns through a crowded frontage and draw level again',()=>{
  const Land=require('./src/land');
  const v=V.create(), start={x:0,z:-28},end={x:20,z:-28};
  v.map.routes[1][2]={path:[start,end],length:20};
  v.map.routes[2][1]={path:[end,start],length:20};
  const table=Land.box({x:10,z:-28.68},0.79,0.79);
  const bed=Land.box({x:10,z:-26.42},1.35,0.24);
  const walls=[table,bed], guide=Land.footpaths(walls),avoid=a=>Land.keepClear(a,walls);
  const group=v.people.slice(0,6).map((p,i)=>{
    const depart=i===2||i===3 ? 1.5 : 0;
    return {...p,age:29,from:i<4?1:2,to:i<4?2:1,depart,arrive:depart+20,until:27,exit:null,withId:0};
  });
  const tracks=new Map(),dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  for(let f=120;f<540;f++){
    const t=f/30;
    const crowd=group.map((p,i)=>{
      const walk={side:i%2?1:-1,other:group[i^1],start:p.depart,end:p.arrive,lead:0,tail:0};
      const a=V.position(v,p,t,walk,guide);
      return {...a,id:i,want:a,radius:0.25,previous:tracks.get(i)};
    });
    crowd.forEach(avoid);
    V.steer(crowd,avoid,walls,t,false);
    for(const a of crowd) {
      tracks.set(a.id,a.walk);
      if(a.previous) {
        assert.ok(dist(a,a.previous)<=2.55/30+1e-6,'no jump to catch up');
        assert.ok(!walls.some(w=>Land.crosses(a.previous,a,w,0.24)));
      }
      assert.ok(dist(a,a.want)<0.6,'nobody left behind');
      for(const b of crowd) if(a!==b) assert.ok(dist(a,b)>0.49);
    }
    for(const i of [0,2,4]) {
      const dx=Math.abs(crowd[i].x-crowd[i+1].x);
      if(t===6 || t===15) assert.ok(dx<0.1,'abreast on the open road');
      if(t===10+group[i].depart) assert.ok(dx>0.4,'single file at the table');
    }
  }
});

test('only a settled pair leaves one dated memory at a bench site, even after a move',async()=>{
  const v=V.create(), A=V.activities, [site,next]=v.map.walks;
  assert.ok(A.moveBench(v,site));
  while(v.tick<5000 && A.sitters(v,site).length<2) V.step(v);
  const pair=A.sitters(v,site);
  assert.equal(pair.length,2);
  assert.equal(A.benchVisit(v,site),undefined,'the second visitor is still walking in');
  const before=Share.unpack(Share.pack(v));
  A.sitters(before,site)[1].until=before.tick+1;
  A.reserve(before);
  assert.equal(A.benchVisit(before,site),undefined);
  assert.ok(A.moveBench(v,next));
  while(v.tick<5000 && !A.benchVisit(v,site)) V.step(v);
  const visit=[site,pair[0].id,pair[1].id,v.tick];
  assert.deepEqual(A.benchVisit(v,site),visit);
  assert.ok(pair.every(p=>V.interaction(p,v.tick).settle===1));
  while(v.tick<5000 && v.bench!==next) V.step(v);
  assert.equal(v.bench,next);
  assert.deepEqual(v.benchVisits,[visit]);
  assert.equal(A.benchVisit(v,next),undefined);
  const copy=await Share.decode(await Share.encode(v));
  assert.deepEqual(copy.benchVisits,[visit]);
  const save=JSON.parse(Share.pack(v));
  for (const bad of [[visit,visit],[[0,1,2,0]],[[site,1,1,0]],[[site,1,v.next,0]],[[site,1,2,v.tick+1]]]) {
    save[18][4].benchVisits=bad;
    assert.throws(()=>Share.unpack(JSON.stringify(save)),/Invalid village/);
  }
  delete save[18][4].benchVisits;
  assert.equal(A.benchVisit(Share.unpack(JSON.stringify(save)),site),undefined);
});

test('walking companions recognise their own lessons and bench visits from either side',()=>{
  const v=V.create(), kitchen=v.built.find(id=>v.map.sites[id].type==='Bakehouse');
  const spot=v.map.walks[0], label=v.map.sites[spot].label.toLowerCase();
  V.activities.moveBench(v,spot);
  let p;
  while(v.tick<5*V.yearLength && !(p=v.people.find(q=>V.stroll(v,q)?.lines[0]?.includes(label)))) V.step(v);
  assert.ok(p,'a pair remembered the bench on a later walk');
  const {other:q,lines}=V.stroll(v,p);
  const [a,b]=p.id<q.id?[p,q]:[q,p];
  const [,x,y,t]=V.activities.benchVisit(v,spot);
  assert.deepEqual(new Set([x,y]),new Set([a.id,b.id]));
  assert.ok(t<V.sharedWalks(v).get(p.id).start);
  assert.deepEqual(V.stroll(v,q).lines,lines);
  const saved=Share.pack(v), copy=Share.unpack(saved);
  assert.deepEqual(V.stroll(copy,V.person(copy,q.id)).lines,lines);
  assert.equal(Share.pack(v),saved);
  // At this same point in the journey, vary which pair has a history.
  const stranger=v.people.find(r=>r!==a && r!==b);
  v.benchVisits=[[spot,a.id,stranger.id,1]];
  v.lessons=[[kitchen,b.id,stranger.id,1]];
  const ordinary=V.stroll(v,p).lines;
  v.benchVisits=[];
  v.lessons=[];
  assert.deepEqual(V.stroll(v,p).lines,ordinary);
  assert.notDeepEqual(ordinary,lines);
  v.lessons=[[kitchen,a.id,b.id,1]];
  assert.match(V.stroll(v,b).lines[0],/our lesson.*bakehouse oven/);
  v.lessons=[[kitchen,b.id,a.id,1]];
  assert.match(V.stroll(v,a).lines[0],/You taught me.*bakehouse oven/);
});

test('a village has varied seasonal walks and stretches of quiet company without changing its history',()=>{
  const v=V.create(), control=V.create(), heard=new Set();
  let quiet=false;
  for(let i=0;i<5*V.yearLength;i++){
    for(const [id,{other}] of V.sharedWalks(v)){
      if(id>other.id) continue;
      const walk=V.stroll(v,V.person(v,id));
      if(!walk) continue;
      assert.deepEqual(V.stroll(v,other).lines,walk.lines);
      if(!walk.lines.length) quiet=true;
      else {
        assert.equal(walk.lines.length,2);
        heard.add(walk.lines.join(' '));
      }
    }
    V.step(v);
    V.step(control);
  }
  assert.ok(quiet && heard.size>=15);
  assert.equal(Share.pack(v),Share.pack(control));
});

test('favourite captions follow walks, lessons and bench companions, with age in quiet moments',()=>{
  const {v,baker,pupil}=scene();
  assert.equal(V.favouriteActivity(v,baker),'Teaching '+V.first[pupil.first]);
  assert.equal(V.favouriteActivity(v,pupil),'Learning from '+V.first[baker.first]);
  const w=V.create(), spot=w.map.walks[0];
  V.activities.moveBench(w,spot);
  let walk=false, seat=false, quiet=false;
  while(w.tick<1000 && !(walk && seat && quiet)){
    V.step(w);
    const before=Share.pack(w);
    for (const p of w.people) {
      const caption=V.favouriteActivity(w,p);
      assert.ok(caption && !caption.includes('undefined'));
      const pair=V.stroll(w,p);
      if(pair) {
        assert.equal(caption,'Walking with '+V.first[pair.other.first]);
        walk=true;
      }
      if(caption==='Age '+p.age) quiet=true;
    }
    const [a,b]=V.activities.sitters(w,spot);
    if (b) {
      assert.equal(V.favouriteActivity(w,a),'Sitting with '+V.first[b.first]);
      assert.equal(V.favouriteActivity(w,b),'Sitting with '+V.first[a.first]);
      seat=true;
    }
    assert.equal(Share.pack(w),before);
  }
  assert.ok(walk && seat && quiet);
});
