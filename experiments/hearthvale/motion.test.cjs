const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const THREE=require('../evergreen/vendor/three.min.js');
const V=require('./src/village'), Land=require('./src/land');
const source=['models','trades','wildlife'].map(name=>fs.readFileSync('src/'+name+'.js','utf8')).join('\n');
const {Models,Wildlife}=new Function('THREE','Village','Land','module',source+';return {Models,Wildlife}')(THREE,V,Land);
const material=new THREE.MeshLambertMaterial({vertexColors:true});
const v=V.create(1729,0);
const adult=v.people.find(p=>p.age>=18);
const palm=l=>l.wrist.localToWorld(new THREE.Vector3(0,-0.03,0));

test('trades use moving hands and put away tools after work',()=>{
  for(const trade of ['Smith','Farrier','Teacher','Baker','Miller','Innkeeper','Weaver',
    'Grain keeper','Shepherd','Brewer','Quarry worker','Forester']) {
    const g=Models.citizen(adult,material,trade);
    const {limbs,height,width}=g.userData;
    g.scale.set(width,height,width);
    function pose(time) {
      Models.animate(g,adult,time,{trade});
      return limbs.map(palm);
    }
    const start=pose(0);
    const gear=g.userData.kit.root;
    assert.ok(gear.visible && gear.children.length,trade);
    const travel=Array.from({length:44},(_,i)=>pose(i/8).map((p,j)=>p.distanceTo(start[j]))).flat();
    assert.ok(Math.max(...travel)>0.04,trade);
    assert.deepEqual(pose(0),start);
    Models.animate(g,adult,1,{moving:true});
    assert.equal(gear.visible,false);
    for(const {shoulder} of limbs) assert.equal(shoulder.scale.x,shoulder.userData.width);
  }
});

test('both palms track the oar handles through the stroke, including hull roll',()=>{
  const g=Models.citizen(adult,material,'Fisher'), hull=Models.fishingBoat(material);
  const {limbs,height,width}=g.userData, {oars}=hull.userData;
  g.scale.set(width,height,width);
  g.position.y=0.151;
  for(let time=0;time<2;time+=0.04) {
    hull.rotation.z=0.03*Math.cos(time*2.1);
    for(const blade of oars) blade.rotation.y=Math.sin(time*5)*0.45*Math.sign(blade.position.x);
    Models.animate(g,adult,time,{boat:{board:1,net:0},oars});
    for(const limb of limbs) {
      const blade=oars.find(b=>Math.sign(b.position.x)===limb.side);
      const gap=palm(limb).distanceTo(blade.localToWorld(blade.userData.handle.clone()));
      assert.ok(gap<0.008,'gap '+gap+' at '+time);
    }
  }
});

test('wildlife plants individual paws on sloping terrain and flexes knees',()=>{
  const slope=(x,z)=>1+x*0.28-z*0.14;
  for(const kind of ['rabbit','bear','deer','fox']) {
    const model=Wildlife.animal(kind,material), bends=new Set();
    for(let i=-80;i<80;i++) {
      const x=i*0.02;
      Wildlife.pose(model,{kind,x,z:0,yaw:Math.PI/2,pitch:-Math.atan(0.28),
        age:x,speed:i===79 ? 0 : 1,distance:x},slope);
      for(const {paw,pad,lift,knee,upper,lower,length} of model.legs) {
        assert.ok(upper.scale.y<1.65 && lower.scale.y<1.65,'overextended '+kind);
        assert.ok(Math.abs(knee.position.y+length*upper.scale.y)<1e-6);
        assert.ok(Math.abs(paw.position.y+length*lower.scale.y)<1e-6);
        const pt=paw.getWorldPosition(new THREE.Vector3());
        assert.ok(Math.abs(pt.y-pad-lift-slope(pt.x,pt.z))<1e-6,kind+' paw at '+x);
        bends.add(knee.rotation.x.toFixed(2));
        if(i===79) assert.equal(lift,0);
      }
    }
    assert.ok(bends.size>10,kind);
  }
});

test('watching keeps the current animal in place and continues across quiet intervals',()=>{
  const paths=Wildlife.clearings(v.map);
  for(const kind of ['bear','rabbit','fox','deer']) {
    let t=0;
    while(t<400 && Wildlife.visit(v.map,paths,t)?.kind!==kind) t++;
    const active=Wildlife.visit(v.map,paths,t);
    const follow=Wildlife.watch(v.map,paths,kind,t);
    assert.equal(follow(t).x,active.x);
    const early=Wildlife.watch(v.map,paths,kind,0);
    let last=early(0);
    assert.deepEqual(early(0),last);
    for(let i=1;i<800;i++) {
      const q=early(i/10);
      assert.equal(q.kind,kind);
      assert.equal(q.opacity,1);
      assert.ok(Math.hypot(q.x-last.x,q.z-last.z)<0.16);
      last=q;
    }
  }
});

test('election applause brings palms together, raises hands and leaves the mayor upright',()=>{
  const pose=(id,trait,winner=false)=>{
    const p={...adult,id,trait};
    const g=Models.citizen(p,material,'Farmer');
    const {limbs,spine}=g.userData;
    const samples=[];
    for(let i=0;i<60;i++) {
      Models.animate(g,p,i/30,{oath:0.3+i/140,winner});
      assert.ok(Math.abs(spine.rotation.x)<0.1,'no ceremonial bow');
      const [a,b]=limbs.map(palm);
      samples.push({gap:a.distanceTo(b),height:Math.max(a.y,b.y)});
    }
    return samples;
  };
  const claps=pose(4,1), other=pose(5,2), cheers=pose(3,0), mayor=pose(3,0,true);
  assert.ok(claps.filter(({gap})=>gap<0.05).length>=4);
  assert.ok(claps.some(({gap},i)=>gap>0.29 && other[i].gap<0.12));
  assert.ok(cheers.some(({height})=>height>0.84));
  assert.ok(mayor.every(({gap,height})=>gap>0.2 && height<0.83));
});

test('sheep, cattle and horses bend their legs without losing hoof contact',()=>{
  const turf=(x,z)=>0.12*x-0.16*z;
  for (const kind of ['horse','cow','sheep']) {
    const g=kind==='horse' ? Models.horse(material) : new THREE.Group();
    if (kind!=='horse') Wildlife.hooves(g,new THREE.Mesh(),new THREE.Group(),new THREE.Group(),kind,0x665544,0x453321);
    const scale=kind==='cow' ? 1.46 : 1;
    g.scale.setScalar(scale);
    g.rotation.y=0.73;
    const bends=new Set();
    for (let i=0;i<=50;i++) {
      const d=i/20;
      Wildlife.graze(g,turf,d,d*0.78,i===50 ? 0 : 1);
      for (const leg of g.userData.legs) {
        const pt=leg.paw.getWorldPosition(new THREE.Vector3());
        assert.ok(Math.abs(pt.y-turf(pt.x,pt.z)-(leg.pad+leg.lift)*scale)<1e-6,kind);
        bends.add(leg.knee.rotation.x.toFixed(2));
        if(i===50) assert.equal(leg.lift,0);
      }
    }
    assert.ok(bends.size>10);
    if(kind==='horse') {
      Wildlife.graze(g,turf,0,0,0,1);
      assert.equal(g.userData.legs.filter(l=>l.lift>0).length,1);
    }
  }
});
