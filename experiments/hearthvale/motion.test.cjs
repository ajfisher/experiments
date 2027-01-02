const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const THREE=require('../evergreen/vendor/three.min.js');
const V=require('./src/village'), Land=require('./src/land');
const source=['models','trades','wildlife','interiors','rooms'].map(name=>fs.readFileSync('src/'+name+'.js','utf8')).join('\n');
const {Models,Wildlife,Rooms}=new Function('THREE','Village','Land','module',source+';return {Models,Wildlife,Rooms}')(THREE,V,Land);
const material=new THREE.MeshLambertMaterial({vertexColors:true});
const v=V.create(1729,0);
const adult=v.people.find(p=>p.age>=18);
const palm=l=>l.wrist.localToWorld(new THREE.Vector3(0,-0.03,0));

// The models batch all parts as non-indexed triangles. Measure the actual
// surface rather than the distance to a pivot inside the mesh.
function touches(geometry,point,margin,skipColour) {
  const {position,color}=geometry.attributes;
  const triangle=new THREE.Triangle(), nearest=new THREE.Vector3(), tint=new THREE.Color();
  for(let i=0;i<position.count;i+=3) {
    if(skipColour!=null && tint.fromBufferAttribute(color,i).getHex()===skipColour) continue;
    triangle.setFromAttributeAndIndices(position,i,i+1,i+2);
    if(triangle.closestPointToPoint(point,nearest).distanceTo(point)<margin) return true;
  }
  return false;
}

test('sleeping infants keep their eyelids on the face in the cradle and in arms',()=>{
  const baby={id:21,first:16,last:4,age:0};
  const eyelid=0x392922;
  for (const crib of [true,false]) {
    const bundle=Models.swaddle(baby,material,crib);
    const {position,color,normal}=bundle.geometry.attributes;
    const tint=new THREE.Color(), point=new THREE.Vector3();
    const lids=[];
    for (let i=0;i<position.count;i++) {
      assert.ok(point.fromBufferAttribute(normal,i).length()>0.99,'unlit seam');
      const colour=tint.fromBufferAttribute(color,i).getHex();
      if (colour===eyelid) lids.push(new THREE.Vector3().fromBufferAttribute(position,i));
    }
    const eyes=new THREE.Box3().setFromPoints(lids);
    assert.ok(eyes.getSize(point).z>0.06,'two closed eyes');
    assert.ok(eyes.getCenter(point).z*(crib?-1:1)>0,'looks towards the room or out of the arms');
    for (const lid of lids) assert.ok(touches(bundle.geometry,lid,0.004,eyelid),'floating eyelid');
    bundle.geometry.dispose();
  }
});

test('both palms support a sleeping infant as the parent walks',()=>{
  const g=Models.citizen(adult,material,'Farmer');
  const baby={id:24,first:9,last:2,age:0};
  const {width,height}=g.userData;
  g.scale.set(width,height,width);
  for(const t of [0,0.5,1.5,2]) {
    Models.animate(g,adult,t,{moving:true});
    Models.care(g,adult,0,baby,material,t);
    const {limbs,bundle}=g.userData;
    bundle.geometry.computeBoundingBox();
    const length=bundle.geometry.boundingBox.getSize(new THREE.Vector3()).x*bundle.scale.x;
    assert.ok(length>0.22 && length<0.29,'newborn fits across the chest');
    for(const limb of limbs) {
      const contact=bundle.worldToLocal(palm(limb));
      assert.ok(contact.x*limb.side>0.07 && contact.x*limb.side<0.12);
      assert.ok(Math.abs(contact.z)<0.06 && contact.y<0 && contact.y>-0.05);
      assert.ok(touches(bundle.geometry,contact,0.022),'palm must touch the swaddle');
    }
  }
  Models.care(g,adult,0,null,material,3);
  assert.equal(g.userData.bundle.visible,false);
});

test('every furnished building draws both a floor plan and a walk-in room',()=>{
  const sites=v.map.sites.filter(Rooms.available);
  sites.push({...v.map.sites[v.map.oldMill],type:'Granary'});
  assert.deepEqual(new Set(sites.map(s=>s.type)),new Set(Object.keys(Rooms.uses)));
  for (const s of sites) {
    const plan=Rooms.plan(v.map,s);
    for (const enclosed of [false,true]) {
      const room=Rooms.draw(plan,s,material,enclosed);
      const geometry=room.geometry;
      assert.ok(geometry.attributes.position.count>0,s.type);
      for (const attr of Object.values(geometry.attributes))
        assert.ok(attr.array.every(Number.isFinite),s.type);
      geometry.dispose();
    }
  }
});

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

test('voters carry the slip in their right hand until it drops through the slot',()=>{
  for (const side of [1,-1]) {
    const g=Models.citizen(adult,material,'Weaver');
    g.position.set(-0.65,0,side*0.43);
    g.rotation.y=side>0?Math.PI:0;
    const {width,height,limbs,paper}=g.userData;
    g.scale.set(width,height,width);
    for(const d of [-2,-1,-0.5,-0.2,0,0.15,0.3]){
      Models.animate(g,adult,3+d,{vote:{d,x:-0.65,z:side*0.43,reach:Math.max(0,1-Math.abs(d)*1.7)}});
      if(d>0.23){assert.equal(paper.visible,false);continue}
      assert.ok(paper.visible);
      const point=paper.getWorldPosition(new THREE.Vector3());
      if(d<=0)assert.ok(point.distanceTo(palm(limbs.find(l=>l.side===1)))<0.002);
      else assert.ok(Math.abs(point.x+0.65)<0.01 && Math.abs(point.z)<0.02 && point.y<0.55);
    }
  }
});
test('vows bring both pairs of palms together and ring dancers link neighbouring hands',()=>{
  const pair=v.people.slice(0,2).map((p,i)=>{
    const g=Models.citizen(p,material,'Farmer',true);
    const {width,height}=g.userData;
    g.scale.set(width,height,width);
    g.position.x=i ? 0.255 : -0.255;
    g.rotation.y=i ? -Math.PI/2 : Math.PI/2;
    Models.animate(g,p,3,{vows:true});
    return g;
  });
  const gaps=()=>pair[0].userData.limbs.map(a=>Math.min(...pair[1].userData.limbs.map(b=>palm(a).distanceTo(palm(b)))));
  Models.joinHands(...pair,true,1);
  assert.ok(gaps().every(d=>d<0.06),String(gaps()));
  for(let i=0;i<2;i++){
    const g=pair[i];
    g.rotation.y=0;g.position.x=i?0.37:-0.37;
    Models.animate(g,v.people[i],2,{dance:2});
  }
  Models.joinHands(...pair,false,1);
  assert.ok(Math.min(...gaps())<0.05 && Math.max(...gaps())>0.2,String(gaps()));
});

test('breeze moves both faces of a pennant while the top edge stays on the string',()=>{
  const group=Models.weddingGreen(material), mesh=group.children[0];
  const {start}=mesh.userData.flags[0], pos=mesh.geometry.attributes.position;
  const at=i=>new THREE.Vector3().fromBufferAttribute(pos,start+i);
  const a=at(0), b=at(1);
  Models.flutter(mesh,{x:0,z:1},0);
  const forward=at(2);
  assert.deepEqual(at(5),forward);
  Models.flutter(mesh,{x:0,z:-1},0);
  assert.ok(at(2).z<a.z && forward.z>a.z);
  assert.deepEqual(at(0),a);
  assert.deepEqual(at(1),b);
  Models.flutter(mesh,{x:0,z:1},0);
  assert.deepEqual(at(2),forward);
});

test('burial age weathers the stone and grows moss, while a new burial starts clean',()=>{
  const g={...v.graves[0],died:1}, site=v.map.sites[v.map.gravePlots[0]];
  const age=tick=>V.stoneWear({tick},g);
  assert.equal(age(1),0);
  const count=wear=>Models.site(site,material,v.map,null,null,wear,g).children[0].geometry.attributes.position.count;
  assert.ok(count(age(30*V.yearLength))>count(age(1)));
  assert.equal(age(100*V.yearLength),6);
});

test('cottage beds and new wings obstruct the same side of the lane as their models',()=>{
  const sides=new Set();
  for (const s of V.homes(v).filter(s=>!s.terrace)) {
    const wall=v.map.footprints.find(w=>w.id===s.id);
    const build=improved=>Models.site(s,material,v.map,null,{...v.houses[s.id],improved},0);
    const cottage=build(0), extended=build(2);
    const sign=extended.userData.entrance.door>0 ? -1 : 1;
    sides.add(sign);
    const old=cottage.userData.gardenEdge, edges=extended.userData.gardenEdge;
    assert.equal(edges.length,old.length+1);
    const bed=Land.box(s,0,0,sign*(wall.rx-0.32),wall.rz+0.369);
    const wing=Land.box(s,0,0,sign*(wall.rx-0.46),-1.54);
    assert.ok(Land.overlaps(edges[0],bed));
    assert.ok(Land.overlaps(edges[1],wing));
    assert.ok(!Land.overlaps(edges[0],Land.box(s,0.25,0.2,extended.userData.entrance.door,wall.rz+0.41)));
    for(const g of [cottage,extended]) g.traverse(o=>o.geometry?.dispose());
  }
  assert.equal(sides.size,2);
});
