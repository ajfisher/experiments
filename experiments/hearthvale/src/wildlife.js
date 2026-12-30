// Wildlife follows the village clock. A saved visit can replay a sighting
// without storing individual animals or consuming the villagers' random draws.
const Wildlife = ((land) => {
  const { sin, cos, PI, hypot } = Math;
  const cycle = ['rabbit','deer','fox','rabbit','deer','rabbit','fox','deer','bear','rabbit','fox','deer'];

  // Leave a few narrow glades among the trees. Check future building sites
  // too, since a route must remain clear as the village grows.
  function clearings(map) {
    const draw=land.random(map.seed^0x4ca2e);
    const avoid=[...map.rails, ...map.footprints, ...map.memorials,
      land.box({x:10.83,z:-10.49},4.5,3.62),
      land.box(map.sites[map.school],3.3,2.5,1.7,1),
      ...map.sites.filter(s=>s.type!=='Grave').map(s=>land.box(s,2,2)),
      ...map.edges.map(([a,b,width])=>land.strip(map.points[a],map.points[b],width))];
    const paths=[];
    // When steep terrain rules out a long trail, keep looking for
    // shorter crossings under the canopy.
    for (let i=0;i<1300 && paths.length<5;i++) {
      if (i>=540 && paths.length>=2) break;
      const angle=draw()*2*PI, radius=11+draw()*(i<200 ? 7 : 13);
      const x=radius*sin(angle), z=radius*cos(angle), yaw=angle+PI/2+draw()*1.6-0.8;
      const length=i<540 ? 4.5+draw()*3.6 : 2.7+draw()*1.4;
      const dx=sin(yaw)*length, dz=cos(yaw)*length;
      if (paths.some(p=>hypot(x-p.x,z-p.z)<7)) continue;
      const ends=[-0.5,0.5].map(f=>({x:x+dx*f,z:z+dz*f}));
      const strip=land.box({x,z,angle:yaw},0.84,length/2+0.94);
      if (avoid.some(o=>land.overlaps(strip,o))) continue;
      let previous=map.level(ends[0].x,ends[0].z), safe=true;
      for (let j=0;j<=24;j++) {
        const u=x+dx*(j/24-0.5), w=z+dz*(j/24-0.5);
        const y=map.level(u,w);
        if (map.river(u,w)<1.4 || y<0.22 || Math.abs(y-previous)>0.57*length/24) {
          safe=false;
          break;
        }
        previous=y;
      }
      if (safe) paths.push({x,z,dx,dz,length,ends});
    }
    return paths;
  }

  function visit(map,paths,t) {
    if (!paths.length) return;
    const slot=Math.floor(t/31), draw=land.random(map.seed^Math.imul(slot+1,8191));
    const kind=cycle[(slot+map.seed)%cycle.length];
    const path=paths[Math.floor(draw()*paths.length)];
    const direction=draw()<0.5 ? -1 : 1;
    const duration=kind==='fox' ? 11 : kind==='rabbit' ? 14 : 19;
    const age=t-slot*31-2-draw()*7;
    if (age<0 || age>=duration) return;
    // Ease to a halt to browse halfway across, then continue into cover.
    const phase=age/duration*2*PI;
    const speed=(1+cos(phase))*0.5;
    const f=(phase+sin(phase))/(2*PI);
    const at=u=>({x:path.x+direction*(u-0.5)*path.dx,z:path.z+direction*(u-0.5)*path.dz});
    const {x,z}=at(f), a=at(f-0.28/path.length), b=at(f+0.28/path.length);
    return {kind,x,z,y:map.level(x,z),age,speed,distance:f*path.length,
      yaw:Math.atan2(direction*path.dx,direction*path.dz),
      pitch:Math.atan2(map.level(a.x,a.z)-map.level(b.x,b.z),0.56),
      opacity:Math.min(1,age*1.6,(duration-age)*1.6)};
  }

  function flight(map,t) {
    const wave=Math.floor(t/38);
    const draw=land.random(map.seed^Math.imul(wave+1,56599));
    const age=t-wave*38-1-7*draw();
    if (age<0 || age>=16) return;
    const yaw=draw()*PI*2, along=(age-8)*5.4, across=draw()*10-5+2*sin(age*0.45);
    const x=sin(yaw)*along+cos(yaw)*across, z=cos(yaw)*along-sin(yaw)*across;
    const climb=Math.max(0,Math.abs(along)-14)*(map.kind===1 ? 0.64 : 0.36);
    return {age,count:3+Math.floor(draw()*4),yaw:yaw+0.16*cos(age*0.45),x,z,
      y:10.6+0.45*sin(age*0.91)+climb};
  }

  function animal(kind,mat) {
    const deer=kind==='deer', fox=kind==='fox', rabbit=kind==='rabbit', bear=kind==='bear';
    const coat={deer:0xb6743c,fox:0xc34b21,rabbit:0x98785d,bear:0x533426}[kind];
    const cream=bear ? 0x997457 : 0xffe5bb, dark=0x2a201c;
    const group=new THREE.Group(), body=new Models.Batch(mat), head=new Models.Batch(mat);
    const [w,h,d,r]=deer ? [0.135,0.47,0.35,0.16] : bear ? [0.256,0.465,0.48,0.293] :
      fox ? [0.088,0.234,0.244,0.114] : [0.082,0.104,0.133,0.088];
    body.orb(coat,0,h,0,w,r,d,true);
    body.orb(coat,0,h+0.01,-d*0.57,w*0.99,r*0.97,d*0.51,true);
    const legs=[];
    for (const side of [-1,1]) {
      for (const end of [-1,1]) {
        const foot=new Models.Batch(mat), length=h-r*0.28;
        const thick=bear ? 0.077 : rabbit ? 0.019 : 0.026;
        foot.orb(coat,0,-length*0.2,0,thick*1.45,length*0.37,thick*1.8,true);
        foot.pole(bear ? coat : dark,0,-length*0.68,0,thick*0.66,length*0.56,thick);
        foot.orb(dark,0,-length+thick*0.71,0.014,thick,thick*0.71,thick*1.6,true);
        const leg=foot.mesh();
        leg.position.set(side*w*0.59,length,end*d*0.58);
        group.add(leg);
        legs.push({leg,side,end,length});
      }
    }
    const size=deer ? 0.105 : bear ? 0.176 : fox ? 0.093 : 0.071;
    const rise=deer ? 0.245 : bear ? 0.076 : 0.06;
    const reach=deer ? 0.151 : size*0.91;
    if (bear) body.orb(coat,0,h+0.064,d*0.45,w*1.02,r,d*0.62,true);
    if (deer) {
      head.beam(coat,[0,0,0],[0,rise,reach],0.123);
      head.orb(coat,0,0.101,0.061,0.09,0.171,0.095,true);
    }
    head.orb(coat,0,rise,reach,size,size,size*1.18,true);
    const muzzle=rabbit ? 0.46 : 0.85;
    head.orb(cream,0,rise-size*0.35,reach+size*0.92,size*0.62,size*0.5,size*muzzle,true);
    head.orb(dark,0,rise-size*0.28,reach+size*(0.8+muzzle),size*(rabbit ? 0.21 : 0.32));
    for (const side of [-1,1]) {
      head.orb(0x1c1410,side*size*0.69,rise+size*0.14,reach+size*0.823,size*0.142);
      head.orb(0xffedc7,side*size*0.751,rise+size*0.19,reach+size*0.929,size*0.037);
      if (bear) head.orb(coat,side*0.112,rise+0.129,0.11,0.056,0.063,0.039,true);
      else {
        const ear=rabbit ? 0.151 : 0.09;
        head.pole(fox ? dark : coat,side*size*0.72,rise+size*0.68+ear*0.4,
          reach-0.021,size*0.39,ear,0.007,7,-0.34,0,-side*0.36);
      }
      if (deer) {
        const base=[side*0.05,rise+0.059,reach], tine=[side*0.126,rise+0.2,reach-0.052];
        head.beam(0x68442a,base,tine,0.024);
        head.beam(0x8c603b,tine,[side*0.153,rise+0.285,reach-0.044],0.015);
        head.beam(0x8c603b,tine,[side*0.104,rise+0.25,reach+0.041],0.015);
      }
    }
    const tail=new Models.Batch(mat);
    if (fox) {
      tail.orb(coat,0,0,-0.134,0.057,0.074,0.18,true);
      tail.orb(cream,0,0,-0.284,0.039,0.046,0.096,true);
    } else tail.orb(bear ? coat : cream,0,0,-0.021,0.047,0.066,0.05,true);
    const nod=head.mesh(), brush=tail.mesh();
    nod.position.set(0,h+0.03,d*0.71);
    brush.position.set(0,h+0.022,-d*0.94);
    group.add(body.mesh(),nod,brush);
    return {group,nod,brush,legs};
  }

  function swallow(mat) {
    const group=new THREE.Group(), body=new Models.Batch(mat);
    const ink=0x263449;
    body.orb(ink,0,0,0,0.056,0.052,0.132,true);
    body.orb(0xebe3cb,0,-0.023,0.018,0.051,0.045,0.099,true);
    body.orb(ink,0,0.021,0.105,0.048,0.048,0.058,true);
    const wings=[];
    for (const side of [-1,1]) {
      body.beam(ink,[0,0,-0.09],[side*0.062,0,-0.22],0.023);
      const wing=new Models.Batch(mat);
      const tip=[side*0.42,0.056,-0.124], leading=[side*0.2,0.04,0.077];
      const base=[0,0,0.077], back=[0,0,-0.09], elbow=[side*0.18,0.04,-0.036];
      for (const [a,b,c] of [[base,back,leading],[leading,back,elbow],[leading,elbow,tip]]) {
        wing.triangle(ink,a,b,c);
        wing.triangle(0x50596c,c,b,a);
      }
      const mesh=wing.mesh();
      wings.push({mesh,side});
      group.add(mesh);
    }
    group.add(body.mesh());
    return {group,wings};
  }

  function create(map,paths,mat,group) {
    const animals=new Map(), sole=new THREE.Vector3();
    for (const kind of new Set(cycle)) {
      const model=animal(kind,mat.wild);
      group.add(model.group);
      animals.set(kind,model);
    }
    const flock=new THREE.Group();
    group.add(flock);
    const birds=Array.from({length:6},()=>swallow(mat.faces));
    for (const bird of birds) flock.add(bird.group);
    return function update(t) {
      const sight=visit(map,paths,t);
      for (const [kind,model] of animals) {
        const {group,nod,brush,legs}=model;
        group.visible=kind===sight?.kind;
        if (!group.visible) continue;
        const {x,y,z,yaw,pitch,age,distance,speed}=sight;
        mat.wild.opacity=sight.opacity;
        const hop=kind==='rabbit', gait=distance*(hop ? 15 : kind==='fox' ? 12 : 6);
        const lift=speed*(hop ? (1-cos(gait))*0.055 : 0.014*Math.abs(sin(gait)));
        group.position.set(x,y+lift,z);
        group.rotation.set(pitch,yaw,0,'YXZ');
        group.updateMatrix();
        nod.rotation.y=(1-speed)*0.51*sin(age*1.58);
        nod.rotation.x=(1-speed)*(kind==='deer' ? 1.91 : 0.68)*(0.71-0.29*cos(age*2));
        brush.rotation.x=kind==='fox' ? -0.29 : 0;
        brush.rotation.y=0.31*sin(age*4);
        // Sample the slope at each paw. The uphill pair takes shorter
        // steps and the downhill pair reaches down to meet the turf.
        for (const {leg,side,end,length} of legs) {
          const stride=hop ? gait : gait+(side<0 ? PI : 0)+(end<0 ? PI*0.84 : 0);
          const angle=0.41*sin(stride)*(hop ? end : 1)*speed;
          leg.rotation.x=angle;
          sole.set(leg.position.x,length*(1-cos(angle)),-length*sin(angle)+leg.position.z);
          sole.applyMatrix4(group.matrix);
          const swing=hop ? lift : Math.max(0,cos(stride))*speed*length*0.19;
          const gap=sole.y-map.level(sole.x,sole.z)-swing;
          leg.scale.y=Math.max(0.68,Math.min(1.32,1+gap/(length*cos(angle+pitch))));
        }
      }
      const flightPath=flight(map,t);
      flock.visible=!!flightPath;
      if (!flightPath) return;
      const {age,count,yaw,x,y,z}=flightPath;
      flock.position.set(x,y,z);
      flock.rotation.y=yaw;
      birds.forEach(({group,wings},i)=>{
        group.visible=i<count;
        const side=i%2 ? -1 : 1, rank=Math.ceil(i/2), beat=age*11.8+i*3.7;
        group.position.set(rank*side*0.93,0.12*sin(beat/3)+0.08*i,-rank*0.84-0.24*sin(i*17));
        group.rotation.z=-0.16*sin(age*0.45);
        const flap=0.7*sin(beat)*Math.max(0,sin(1.94*age+i));
        for (const {mesh,side} of wings) mesh.rotation.z=side*(0.16+flap);
      });
    };
  }
  return {clearings,visit,flight,create};
})(typeof module === 'undefined' ? Land : require('./land'));
if (typeof module !== 'undefined') module.exports = Wildlife;
