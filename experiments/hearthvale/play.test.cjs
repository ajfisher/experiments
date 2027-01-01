const {test,afterEach}=require('node:test');
const assert=require('node:assert/strict');
const V=require('./src/village'), S=require('./src/share');
afterEach(()=>new Promise(resolve=>setImmediate(resolve)));
function until(v,condition,limit=45000) {
  for(let i=0;i<limit;i++) {
    if(condition()) return;
    V.step(v);
  }
  assert.fail('Missing scene '+condition+' at '+v.tick);
}
test('weather passes, severe weather leaves repairable damage, and neighbours finish the work',()=>{
  const v=V.create(), types=new Set();
  for(let q=0;q<800;q++) {
    const t=q*V.quarter, event=V.forecast(v,t+29);
    if(event.active) types.add(event.title);
    assert.ok(!V.forecast(v,t).active);
  }
  assert.equal(types.size,7);
  until(v,()=>v.repairs?.length);
  assert.equal(v.repairs.length,2);
  const copy=S.unpack(S.pack(v));
  assert.deepEqual(copy.repairs,v.repairs);
  assert.ok(v.news[0][1].includes('fence'));
  const stages=new Set();
  until(copy,()=>{
    for(const p of copy.people) if(V.repairing(copy,p)) stages.add(V.action(copy,p));
    return !copy.repairs.length;
  },200);
  assert.ok(stages.has('Clearing debris') && stages.has('Mending a broken fence') && stages.has('Repairing the cottage'));
});
test('swimmers reach real water and children throw snowballs during snowfall',()=>{
  for (const kind of [0,1,2]) {
    const v=V.create(1729,kind);
    until(v,()=>v.people.some(p=>V.swim(v,p)?.f===1));
    const p=v.people.find(p=>V.swim(v,p)?.f===1), spot=V.swim(v,p);
    assert.ok(v.map.river(spot.x,spot.z)<0);
    assert.match(V.action(v,p),/Swimming/);
    const copy=S.unpack(S.pack(v));
    assert.deepEqual(V.swim(copy,V.person(copy,p.id)),spot);
  }
  const v=V.create();
  until(v,()=>v.people.some(p=>V.snowball(v,p)));
  const p=v.people.find(p=>V.snowball(v,p));
  assert.equal(V.snowball(v,V.snowball(v,p).friend).friend,p);
});
const Rooms=require('./src/rooms');
test('every interior provides a clear doorway and two reachable work surfaces',()=>{
  const types=new Set();
  for(const seed of [1729,1,4,6,22]) {
    const v=V.create(seed);
    for(const s of v.map.sites.filter(Rooms.available)) {
      types.add(s.type);
      const plan=Rooms.plan(v.map,s,0);
      for(const side of [0,1]) {
        const person={arrive:0,until:10};
        for(let i=0;i<=100;i++) {
          const {x,z,angle}=Rooms.pose(plan,person,i/10,side);
          assert.ok(Number.isFinite(angle) && Math.abs(x)<=plan.w && z>=-plan.d);
          for(const f of plan.furniture)
            assert.ok(Math.abs(x-f.x)>f.rx+0.125 || Math.abs(z-f.z)>f.rz+0.125,s.label);
        }
        assert.equal(Rooms.pose(plan,person,5,side).moving,false);
      }
    }
  }
  assert.ok(types.size>=11);
});
test('expectant households reserve beds and keep adoptions distinct through sharing',()=>{
  const v=V.create();
  until(v,()=>v.people.some(p=>V.pregnancy(v,p)>0.5));
  const mother=v.people.find(p=>V.pregnancy(v,p)>0.5);
  const copy=S.unpack(S.pack(v));
  assert.deepEqual(copy.expecting,v.expecting);
  const due=V.waiting(v,mother)[2];
  until(v,()=>v.tick===due);
  assert.ok(v.people.some(p=>!p.age && p.parents.includes(mother.id) && !p.adopted));
  assert.equal(V.pregnancy(v,mother),0);
  until(v,()=>v.people.some(p=>p.adopted));
  const adopted=v.people.find(p=>p.adopted);
  const [a,b]=adopted.parents.map(id=>V.person(v,id));
  assert.equal(V.masculine(a),V.masculine(b));
  assert.ok(V.person(S.unpack(S.pack(v)),adopted.id).adopted);
  until(v,()=>v.people.some(p=>V.carrier(v,p)));
  for (const baby of v.people.filter(p=>V.carrier(v,p))) {
    const holder=V.carrier(v,baby);
    assert.notEqual(holder.to,holder.job);
    assert.equal(baby.to,baby.home);
  }
});

test('a rare visit brings a named procession without adding residents',()=>{
  const v=V.create();
  until(v,()=>V.reception(v));
  const event=V.delegation(v);
  assert.ok(V.yearAt(v.tick)>=8 && event.court.length===event.rank+2);
  assert.ok(v.news.some(e=>e[1].includes(event.title) && e[3]===0));
  const copy=S.unpack(S.pack(v));
  assert.deepEqual(V.delegation(copy),event);
  for(let i=0;i<event.court.length;i++) {
    assert.equal(V.person(v,event.court[i].id),undefined);
    const pose=V.procession(copy,V.delegation(copy,v.tick+20),i);
    assert.ok(Math.hypot(pose.x,pose.z)<1.35);
  }
  for(let t=0;t<V.festivalLength;t++) V.step(v);
  assert.equal(V.delegation(v),undefined);
});

test('an apprentice visits the workshop and inherits the post on retirement, including after reload',()=>{
  const v=V.create();
  const a=v.people.find(p=>V.role(v,p)==='Miller');
  const b=v.people.find(p=>V.role(v,p)==='Farmer');
  a.age=64; b.age=24; b.parents=[a.id];
  until(v,()=>V.mentor(v,b)===a,100);
  assert.equal(V.apprentice(v,a),b);
  until(v,()=>b.to===a.job,220);
  const copy=S.unpack(S.pack(v)), job=a.job;
  until(copy,()=>V.person(copy,a.id).age===65,310);
  assert.equal(V.person(copy,b.id).job,job);
  assert.equal(V.person(copy,a.id).job,0);
  assert.equal(V.mentor(copy,b),undefined);
  assert.ok(copy.news.some(e=>e[2]===b.id && e[4]===a.id && e[1].includes('took over')));
});

test('a village file preserves two centuries, departed residents and favourites and rejects corrupt pages',()=>{
  const Chronicle=require('./src/chronicle');
  const v=V.create(), book=v.archive=new Chronicle(v);
  for(let i=0;i<215*V.yearLength;i++) {
    V.step(v);
    if(i%(50*V.yearLength)===0) console.log('Recording year',V.yearAt(i));
  }
  const marks=[-v.people[0].id,1], text=book.file(v,marks);
  const opened=Chronicle.restore(text);
  assert.equal(S.pack(opened.v),S.pack(v));
  assert.deepEqual(opened.favourites,marks);
  assert.equal(opened.archive.chapters.size,22);
  assert.deepEqual(opened.archive.chapters,book.chapters);
  assert.deepEqual(opened.archive.residents,book.residents);
  assert.ok(opened.archive.replace && opened.archive.dirty.size===22);
  for(const corrupt of [
    file=>file.chapters[0].people[0].first=-1,
    file=>file.chapters[0].rows[0][3]='<div>',
    file=>file.chapters[0].village='elsewhere',
    file=>file.favourites=[1.2],
    file=>file.version=2
  ]) {
    const data=JSON.parse(text);
    corrupt(data);
    assert.throws(()=>Chronicle.restore(JSON.stringify(data)));
  }
});

test('builders occupy different places and the frame grows with their work',()=>{
  const v=V.create(), id=v.project.id, steps=new Set();
  for(let i=0;i<2400 && v.project?.id===id;i++) {
    const plan=V.construction(v), crew=V.builders(v), before=v.project.work;
    steps.add(plan.step);
    const spots=crew.map(p=>V.workSpot(v,plan,crew,p,v.tick+0.5)).filter(Boolean);
    assert.ok(spots.every(p=>Number.isFinite(p.x+p.z) && p.f>=0 && p.f<=1));
    assert.equal(new Set(spots.map(p=>p.x+','+p.z)).size,spots.length);
    V.step(v);
    if(v.project?.id===id) assert.equal(v.project.work-before,V.builders(v).length);
  }
  assert.equal(steps.size,10);
  assert.ok(v.built.includes(id));
});

test('a wedding move carries the reserved bed with the expectant household',()=>{
  // Exercise the two relevant household sizes at the wedding itself.
  // A seed no longer guarantees a pregnancy and a wedding overlap.
  for (const free of [1,2]) {
    const world=V.create(1729,2);
    const [a,b]=world.people, host=b.home;
    for (const p of [a,b]) if(p.partner) V.person(world,p.partner).partner=0;
    a.partner=b.id; b.partner=a.id;
    const child=world.people.find(p=>p.home===a.home && p.age<16);
    child.parents=child.parents.filter(id=>id!==a.id);
    if (free===2) world.people.find(p=>p.home===host && p.age<16).home=world.people[2].home;
    world.expecting=[[a.id,b.id,3*V.quarter]];
    world.gathering=['Celebrating the wedding of',a.id,0,30,[a.id,b.id]];
    V.step(world);
    assert.equal(a.home===host,free===2);
    assert.equal(world.people.filter(p=>p.home===a.home).length+1,4);
    assert.equal(V.waiting(world,a)[0],a.id);
  }
  const v=V.create(1729,2);
  while (v.tick<60*V.yearLength) {
    V.step(v);
    if (!v.expecting?.length || v.gathering?.[0]!=='Celebrating the wedding of' ||
        v.gathering[3]-v.tick!==29) continue;
    for (const h of V.homes(v)) {
      const beds=v.people.filter(p=>p.home===h.id).length+
        v.expecting.filter(([a])=>V.person(v,a).home===h.id).length;
      assert.ok(beds<=4);
    }
  }
});
