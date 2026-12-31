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

  function outing(map,paths,t) {
    if (!paths.length) return;
    const slot=Math.floor(t/31), draw=land.random(map.seed^Math.imul(slot+1,8191));
    const kind=cycle[(slot+map.seed)%cycle.length];
    const path=paths[Math.floor(draw()*paths.length)];
    const direction=draw()<0.5 ? -1 : 1;
    const duration=kind==='fox' ? 11 : kind==='rabbit' ? 14 : 19;
    return {kind,path,direction,duration,start:slot*31+2+draw()*7};
  }

  function visit(map,paths,t) {
    const trip=outing(map,paths,t);
    if (!trip) return;
    const age=t-trip.start;
    if (age<0 || age>=trip.duration) return;
    return crossing(map,trip,age);
  }

  function crossing(map,{path,direction,duration,kind},age) {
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

  // When looking for a species, stay by its glade beyond the usual brief
  // sighting. The observer never changes the village clock or random draws.
  function watch(map,paths,kind,now) {
    if (!paths.length || !cycle.includes(kind)) return;
    let trip;
    for(let i=0;i<cycle.length;i++) {
      trip=outing(map,paths,now+31*i);
      if (trip.kind===kind) break;
    }
    const {duration,direction,path}=trip;
    const leg=duration+2.5;
    return t=>{
      const age=t-trip.start, pass=Math.floor(age/leg), u=age-pass*leg;
      const way=pass%2 ? -direction : direction;
      const q=crossing(map,{...trip,direction:way},Math.min(u,duration));
      const turn=Math.max(0,(u-duration)/2.5);
      q.turn=turn;
      q.yaw+=PI*turn*turn*(3-2*turn);
      q.distance+=pass*path.length;
      q.speed*=Math.max(0,Math.min(1,u*2,(duration-u)*2));
      q.pitch*=cos(PI*turn);
      q.age=age;
      q.opacity=1;
      return q;
    };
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

  // Each leg has a separate shoulder/hip, knee/hock, and paw/hoof.
  // Only the segment meshes stretch. The joints and feet stay unscaled.
  function limb(group,side,end,anchor,length,pad,upper,lower,paw) {
    const hip=new THREE.Group(), knee=new THREE.Group();
    group.add(hip);
    hip.add(upper,knee);
    knee.add(lower,paw);
    return {hip,knee,paw,upper,lower,side,end,length,pad,anchor};
  }
  function footfall(cycle,stance) {
    const u=cycle-Math.floor(cycle);
    const swing=Math.max(0,(u-stance)/(1-stance));
    // Linear retreat during stance holds the planted foot still. Blend into
    // the next step with matching velocity on either side of toe-off.
    const reach=stance/2-u+swing*swing*(3-2*swing);
    return {reach, swing, height:sin(PI*swing)**2};
  }
  function plant(group,leg,reach,lift,roll,surface) {
    const {hip,knee,paw,end,length,pad}=leg;
    const {x,y,z}=group.position, scale=group.scale.y;
    const c=cos(group.rotation.y), s=sin(group.rotation.y);
    const px=x+(c*hip.position.x+s*reach)*scale;
    const pz=z+(-s*hip.position.x+c*reach)*scale;
    leg.lift=lift;
    const drop=hip.position.y-((surface(px,pz)-y)/scale+pad+lift);
    const dz=reach-hip.position.z, dist=hypot(dz,drop);
    const bend=end*Math.acos(Math.min(1,dist/(2*length)));
    knee.position.y=paw.position.y=-Math.max(length,dist/2);
    leg.upper.scale.y=leg.lower.scale.y=-knee.position.y/length;
    hip.rotation.x=Math.atan2(-dz,drop)+bend;
    knee.rotation.x=-2*bend;
    paw.rotation.x=-hip.rotation.x-knee.rotation.x+roll;
  }

  function hooves(group,body,neck,tail,kind,coat,dark) {
    const horse=kind==='horse', cow=kind==='cow';
    const hipHeight=horse ? 0.516 : 0.305;
    const pad=horse ? 0.035 : 0.024, length=(hipHeight-pad)*0.536;
    const mat=body.material, frame=new THREE.Group(), legs=[];
    frame.position.y=hipHeight;
    for(const mesh of [body,neck,tail]) mesh.position.y-=hipHeight;
    group.add(frame);
    frame.add(body,neck,tail);
    for(const side of [-1,1]) for(const end of [-1,1]) {
      const thigh=new Models.Batch(mat), calf=new Models.Batch(mat), foot=new Models.Batch(mat);
      const thick=horse ? 0.051 : 0.037;
      thigh.orb(coat,0,-length*0.19,0,thick*1.52,length*0.91,thick*(end<0 ? 2.23 : 1.71),true);
      thigh.pole(coat,0,-length*0.54,0,thick,0.97*length,thick*1.46);
      calf.orb(coat,0,0,0,thick,thick*1.24,thick,true);
      calf.pole(horse ? coat : dark,0,-length*0.53,0,thick*0.68,length,thick*0.91);
      foot.pole(0x37291e,0,0,0.008,thick*1.17,2*pad,thick*0.78);
      const anchor=new THREE.Vector3(side*(horse ? 0.116 : 0.119),0,end*(horse ? 0.311 : cow ? 0.252 : 0.19));
      legs.push(limb(group,side,end,anchor,length,pad,thigh.mesh(),calf.mesh(),foot.mesh()));
    }
    group.userData={frame,neck,tail,legs,kind,hipHeight};
  }

  function graze(group,surface,age,distance,pace,shoeing=0) {
    const {frame,neck,tail,legs,kind,hipHeight}=group.userData;
    const horse=kind==='horse',cow=kind==='cow',span=horse ? 1.08 : cow ? 0.48 : 0.425;
    const cycle=distance/span, beat=cycle*2*PI;
    const breath=sin(2.1*age);
    const lift=pace*(horse ? 0.017 : 0.009)*sin(beat*2);
    frame.position.y=hipHeight+lift+0.003*breath;
    frame.rotation.set(0.021*pace*cos(beat*2),0.033*pace*sin(beat),0.034*pace*cos(beat)+0.037*shoeing);
    frame.scale.y=1+0.009*breath;
    frame.updateMatrix();
    neck.rotation.x=horse ? 0.09+0.106*pace*sin(beat-0.73)+(1-pace)*(0.24+0.26*cos(age*0.88))
      : 0.22+(1-pace)*(1.04+0.095*sin(5*age))-0.071*pace*cos(beat);
    neck.rotation.y=0.29*(1-pace)*sin(age*1.17)+0.061*sin(beat);
    neck.rotation.z=0.059*sin(age*1.46);
    tail.rotation.z=0.17*sin(age*1.77)+0.48*Math.max(0,sin(age*1.14))**5*sin(age*6.8);
    tail.rotation.x=0.12*pace*sin(beat-0.5);
    for(const leg of legs) {
      const {side,end,hip,anchor}=leg;
      hip.position.copy(anchor).applyMatrix4(frame.matrix);
      const offset=(side<0 ? 0.5 : 0)+(end<0 ? (horse ? 0.5 : 0.28) : 0);
      const stride=footfall(cycle+offset,horse ? 0.46 : 0.62);
      const push=horse ? pace : Math.min(1,pace*2.7);
      const raise=side<0 && end>0 ? shoeing : 0;
      plant(group,leg,anchor.z+span*stride.reach*push-0.137*raise,
        stride.height*(horse ? 0.124 : 0.069)*push+0.168*raise,
        -0.41*sin(PI*stride.swing)*push+0.79*raise,surface);
    }
    return lift;
  }

  function animal(kind,mat) {
    const deer=kind==='deer', fox=kind==='fox', rabbit=kind==='rabbit', bear=kind==='bear';
    const coat={deer:0xb6743c,fox:0xc34b21,rabbit:0x98785d,bear:0x533426}[kind];
    const cream=bear ? 0x997457 : 0xffe5bb, dark=0x2a201c;
    const group=new THREE.Group(), body=new Models.Batch(mat), head=new Models.Batch(mat);
    const [w,h,d,r]=deer ? [0.135,0.47,0.35,0.16] : bear ? [0.201,0.487,0.523,0.222] :
      fox ? [0.088,0.234,0.244,0.114] : [0.082,0.104,0.133,0.088];
    const rump=new Models.Batch(mat), chest=new Models.Batch(mat);
    body.orb(coat,0,h,0,w*0.97,r*0.93,d*0.88,true);
    rump.orb(coat,0,0.01,0,w*0.99,r*0.97,d*0.52,true);
    chest.orb(coat,0,bear ? 0.042 : 0,0,w,bear ? r*1.07 : r,d*0.53,true);
    const legs=[], ears=[];
    for (const side of [-1,1]) {
      for (const end of [-1,1]) {
        const thigh=new Models.Batch(mat), calf=new Models.Batch(mat), foot=new Models.Batch(mat);
        const thick=bear ? 0.064 : rabbit ? 0.02 : fox ? 0.023 : 0.025;
        const joint=h-r*0.23, pad=thick*0.63;
        const length=(joint-pad)*(rabbit ? 0.69 : 0.545);
        const haunch=end<0 && (fox || rabbit || deer) ? 1.65 : 1;
        thigh.orb(coat,0,-length*0.29,0,thick*1.43,length*0.81,thick*1.94*haunch,true);
        thigh.pole(coat,0,-length*0.68,0,thick,length*0.71,thick*1.39);
        calf.orb(coat,0,0,0,thick,thick*1.12,thick*1.25,true);
        calf.pole(bear || rabbit ? coat : dark,0,-length*0.51,0,thick*0.67,length,thick*0.98);
        foot.orb(rabbit ? cream : dark,0,0,thick*0.39,thick,pad,thick*(rabbit ? 2.1 : 1.37),true);
        const anchor=new THREE.Vector3(side*w*0.59,joint-h,end*d*0.58);
        legs.push(limb(group,side,end,anchor,length,pad,thigh.mesh(),calf.mesh(),foot.mesh()));
      }
    }
    const size=deer ? 0.105 : bear ? 0.149 : fox ? 0.093 : 0.071;
    const rise=deer ? 0.245 : bear ? 0.076 : 0.06;
    const reach=deer ? 0.151 : size*0.91;
    if (bear) {
      chest.orb(0x58392a,0,0.138,-0.057,0.164,0.154,0.193,true);
      head.orb(coat,0,0.05,0.086,0.157,0.147,0.187,true);
    }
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
      const tip=new Models.Batch(mat);
      if (bear) tip.orb(coat,0,0.016,0,0.056,0.063,0.039,true);
      else if (rabbit) {
        tip.orb(coat,0,0.054,0,0.027,0.094,0.022,true);
        tip.orb(0xdf9f82,0,0.059,0.012,0.016,0.067,0.013,true);
      }
      else {
        const len=0.09;
        tip.pole(fox ? dark : coat,0,len*0.4,0,size*0.414,len,0.007,7);
        tip.pole(fox ? cream : 0xe3b38b,0,len*0.31,0.012,size*0.257,len*0.71,0.004,7);
      }
      const ear=tip.mesh();
      ear.position.set(side*size*0.7,rise+size*0.68,reach-0.021);
      ears.push({ear,side});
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
    if (fox) {
      body.orb(cream,0,h-0.018,d*0.72,0.069,0.102,0.088,true);
      for(const side of [-1,1]) head.orb(cream,side*0.055,0.033,0.134,0.046,0.035,0.046,true);
    }
    const nod=head.mesh(), brush=tail.mesh(), frame=new THREE.Group();
    for(const {ear} of ears) nod.add(ear);
    const pelvis=rump.mesh(), shoulders=chest.mesh();
    pelvis.position.z=-d*0.56;
    shoulders.position.z=d*0.46;
    nod.position.set(0,0.03,d*(bear ? 0.44 : 0.25));
    brush.position.set(0,0.022,-d*0.38);
    pelvis.add(brush);
    shoulders.add(nod);
    const fur=body.mesh();
    fur.position.y=-h;
    frame.add(fur,pelvis,shoulders);
    group.add(frame);
    return {group,frame,pelvis,shoulders,nod,brush,legs,ears,h};
  }

  // Keep the trunk on the slope while the feet each meet their own patch
  // of turf. Distance drives the stride. Ears and breathing continue at rest.
  function pose(model,sight,surface) {
    const {group,frame,pelvis,shoulders,nod,ears,brush,legs,h}=model;
    const {x,z,yaw,pitch,age,distance,speed,kind}=sight;
    const rabbit=kind==='rabbit', fox=kind==='fox', deer=kind==='deer';
    const span=rabbit ? 0.235 : fox ? 0.38 : deer ? 0.77 : 0.68;
    // Watching before the next crossing can give a negative distance.
    // Keep the stride in [0,1) on both sides of the trail origin.
    const cycle=distance/span-Math.floor(distance/span), beat=cycle*PI*2, browse=1-speed;
    const y=surface(x,z);
    group.position.set(x,y,z);
    group.rotation.y=yaw;
    const spring=rabbit ? Math.max(0,-sin(beat))**2 : 0;
    frame.position.y=h+speed*(rabbit ? 0.076*spring : h*0.031*sin(2*beat))
      +h*0.012*sin(3.3*age);
    frame.rotation.set(pitch+speed*(rabbit ? -0.23*cos(beat) : 0.039*sin(2*beat)),
      0.047*speed*sin(beat),0.042*speed*cos(beat));
    frame.updateMatrix();
    // Weight passes diagonally through the back. The haunch follows a
    // fraction of a beat later, with a shorter roll in the bounding gait.
    const sway=speed*(rabbit ? 0.022 : kind==='bear' ? 0.096 : 0.064);
    shoulders.position.y=h*0.026*speed*sin(2*beat+0.57);
    pelvis.position.y=h*0.029*speed*sin(2*beat-0.74);
    shoulders.rotation.set(-0.05*speed*cos(2*beat),sway*sin(beat),sway*cos(beat));
    pelvis.rotation.set(0.044*speed*sin(2*beat),-sway*sin(beat-0.42),-sway*cos(beat-0.42));
    nod.rotation.y=browse*(0.34*sin(age*1.46)+0.1*sin(3*age))-0.76*shoulders.rotation.y;
    nod.rotation.x=browse*(deer ? 1.69 : rabbit ? 0.74 : 0.62)*(0.77-0.23*cos(age*2))
      -0.06*speed*sin(2*beat-0.8)+0.038*sin(7*age);
    brush.rotation.x=fox ? -0.33+0.104*sin(3*age) : 0.08*sin(age*4);
    brush.rotation.y=0.23*sin(age*3.3)+0.19*speed*sin(beat-0.6);
    for(const {ear,side} of ears) {
      ear.rotation.x=-0.31-(rabbit ? 0.51*speed : 0)+0.29*Math.max(0,sin(3*age+side))**9;
      ear.rotation.z=-side*(0.32+0.08*cos(age*3.9+side));
    }
    for(const leg of legs) {
      const {hip,anchor,end,side}=leg;
      const joint=end>0 ? shoulders : pelvis;
      hip.position.copy(anchor);
      hip.position.y+=joint.position.y+joint.rotation.z*anchor.x;
      hip.position.z-=joint.rotation.y*anchor.x;
      hip.position.applyMatrix4(frame.matrix);
      const offset=rabbit ? (end<0 ? 0.08 : 0) : (side<0 ? 0.5 : 0)+(end<0 ? (fox ? 0.49 : 0.26) : 0);
      const stride=footfall(cycle+offset,rabbit ? 0.5 : 0.59);
      const turning=sight.turn || 0;
      const pivot=sin(PI*turning)**2;
      const step=footfall(turning*2+offset,0.57);
      const reach=anchor.z+span*stride.reach*Math.min(1,3*speed)-side*span*step.reach*pivot*0.47;
      const lift=rabbit ? spring*(end>0 ? 0.086 : 0.067) : h*0.18*stride.height;
      plant(group,leg,reach,lift*speed+h*0.19*step.height*pivot,0.34*sin(2*PI*stride.swing)*speed,surface);
    }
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
      const leading=[side*0.19,0.04,0.077];
      const base=[0,0,0.077], back=[0,0,-0.09], elbow=[side*0.19,0.04,-0.036];
      for (const [a,b,c] of [[base,back,leading],[leading,back,elbow]]) {
        wing.triangle(ink,a,b,c);
        wing.triangle(0x50596c,c,b,a);
      }
      const mesh=wing.mesh();
      const wingtip=new Models.Batch(mat);
      const a=[0,0,0],b=[0,0,-0.113],c=[side*0.23,0.016,-0.201];
      wingtip.triangle(ink,a,b,c);
      wingtip.triangle(0x50596c,c,b,a);
      const tip=wingtip.mesh();
      tip.position.set(...leading);
      mesh.add(tip);
      wings.push({mesh,tip,side});
      group.add(mesh);
    }
    group.add(body.mesh());
    return {group,wings};
  }

  function create(map,paths,mat,group,surface) {
    const animals=new Map();
    for (const kind of new Set(cycle)) {
      const model=animal(kind,mat.wild);
      group.add(model.group);
      animals.set(kind,model);
    }
    const flock=new THREE.Group();
    group.add(flock);
    const birds=Array.from({length:6},()=>swallow(mat.faces));
    for (const bird of birds) flock.add(bird.group);
    let watching, trail;
    function update(t,kind) {
      if (watching!==kind) {
        watching=kind;
        trail=watch(map,paths,kind,t);
      }
      const sight=trail ? trail(t) : visit(map,paths,t);
      for (const [kind,model] of animals) {
        model.group.visible=kind===sight?.kind;
        if (!model.group.visible) continue;
        mat.wild.opacity=sight.opacity;
        pose(model,sight,surface);
      }
      const flightPath=flight(map,t);
      flock.visible=!!flightPath;
      if (!flightPath) return sight;
      const {age,count,yaw,x,y,z}=flightPath;
      flock.position.set(x,y,z);
      flock.rotation.y=yaw;
      birds.forEach(({group,wings},i)=>{
        group.visible=i<count;
        const side=i%2 ? -1 : 1, rank=Math.ceil(i/2), beat=age*11.8+i*3.7;
        group.position.set(rank*side*0.93,0.12*sin(beat/3)+0.08*i,-rank*0.84-0.24*sin(i*17));
        group.rotation.z=-0.21*sin(age*0.45+i*0.13);
        group.rotation.x=-0.065*cos(beat/3);
        const effort=Math.max(0,sin(1.94*age+i))**2;
        for (const {mesh,tip,side} of wings) {
          mesh.rotation.z=side*(0.12+0.73*sin(beat)*effort);
          tip.rotation.z=side*(-0.12+0.51*sin(beat-1.12)*effort);
        }
      });
      return sight;
    }
    update.available=!!paths.length;
    return update;
  }
  return {clearings,visit,watch,flight,create,animal,pose,hooves,graze};
})(typeof module === 'undefined' ? Land : require('./land'));
if (typeof module !== 'undefined') module.exports = Wildlife;
