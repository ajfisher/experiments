function valleyView(canvas, onPick, onPan, onMove) {
  const T = THREE,
    V = Village;
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  });
  const paint = watercolour(renderer);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(38, 1, 0.06, 200);
  scene.background = new T.Color(0xc6e0e9);
  scene.fog = new T.Fog(0xd7e4dd, 28, 70);
  const sun = new T.DirectionalLight(0xffe1aa, 2.6);
  sun.position.set(-21, 27, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 23, bottom: -23, near: 1, far: 80 });
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.026;
  const sky = new T.HemisphereLight(0xfff9f1, 0xb4b5a4, 1.28);
  scene.add(sun, sky);
  const mat = Landscape.materials();
  // A watercolour wash still shows the outline of the intervening house.
  const wash = mat.solid.clone();
  wash.transparent = true;
  wash.opacity = 0.16;
  wash.depthWrite = false;
  // Reuse one light particle field for drifting leaves and winter flurries.
  const weather = new T.BufferGeometry(),
    rng = Land.random(2971);
  const flakes = new Float32Array(3000 * 3);
  const source = Float32Array.from(flakes, () => rng());
  weather.setAttribute('position', new T.BufferAttribute(flakes, 3));
  const drift = new T.Points(weather, new T.PointsMaterial({ transparent: true, depthWrite: false }));
  drift.frustumCulled = false;
  scene.add(drift);
  const ramp = (a, b, t) => T.MathUtils.smoothstep(t, a, b);
  const drops=new Float32Array(6*3000);
  const shower=new T.LineSegments(new T.BufferGeometry(),
    new T.LineBasicMaterial({color:0xd6e2ef,transparent:true,depthWrite:false}));
  shower.geometry.setAttribute('position',new T.BufferAttribute(drops,3));
  shower.frustumCulled=false;
  scene.add(shower);
  function seasonsEffect(t, clock, cold, wind, spell) {
    const rain=spell.wet?spell.strength:0;
    shower.visible=rain>0;
    if (rain) {
      const n=spell.storm?3000:1650;
      for (let i=0;i<n;i++) {
        const f=(source[(3*i+1)%source.length]+clock*0.86)%1;
        const x=center.x+(source[3*i%source.length]-0.5)*42+wind.x*f;
        const z=center.z+(source[(3*i+2)%source.length]-0.5)*42+wind.z*f;
        const y=(1-f)*14, j=6*i;
        drops[j]=x; drops[j+1]=y; drops[j+2]=z;
        drops[j+3]=x-0.023*wind.x; drops[j+4]=y+0.32; drops[j+5]=z-0.023*wind.z;
      }
      shower.material.opacity=rain*(spell.storm?0.48:0.34);
      shower.geometry.setDrawRange(0,2*n);
      shower.geometry.attributes.position.needsUpdate=true;
    }
    const year = (t % V.yearLength)*60/V.yearLength;
    const fall = ramp(34, 41, year) * (1 - ramp(44, 47, year));
    const snow = spell.snow ? spell.strength*(spell.extreme?1.25:0.84) : 0;
    const frost = (0.76+cold*0.24)*ramp(45, 54, year) * (1 - ramp(57, 60, year));
    const density = 1 - ramp(36, 47, year) + ramp(56, 60, year);
    const geo = landscape.leaves;
    geo.setDrawRange(0, 6 * Math.floor((geo.index.count * density) / 6));
    mat.ground.emissive.setHex(0x9ba7af).multiplyScalar(frost);
    mat.pine.emissive.setHex(0x748088).multiplyScalar(frost);
    mat.canopy.value.set(
      1 - ramp(10, 17, year) + ramp(56, 60, year),
      ramp(27, 36, year) * (1 - ramp(45, 48, year)),
    );
    const winter = year >= 46;
    const count = Math.round(winter ? snow * 2400 : fall * 430);
    drift.visible = count > 0;
    if (!drift.visible) return;
    drift.material.color.setHex(winter ? 0xfffafa : 0xcd6425);
    drift.material.opacity = winter ? 0.86 : 0.83;
    drift.material.size = winter ? 0.088 : 0.132;
    for (let i = 0; i < count * 3; i += 3) {
      const phase = i + clock * (winter ? 1.35 : 2.4);
      const fraction = (source[i + 1] + clock * (winter ? 0.155 : 0.235)) % 1;
      const x = (source[i] - 0.5) * 40;
      flakes[i] = center.x+x + Math.sin(phase) * 0.32 + fraction * wind.x;
      flakes[i + 1] = (1 - fraction) * (winter ? 10 : 4.6) + 0.58;
      flakes[i + 2] = center.z+(source[i + 2] - 0.5) * 40 + 0.22 * Math.cos(phase) + fraction * wind.z;
    }
    weather.setDrawRange(0, count);
    weather.attributes.position.needsUpdate = true;
  }
  const buildings = new Map(),
    people = new Map();
  let world, landscape, sails, village, focus;
  const ring = new T.Mesh(
    new T.RingGeometry(0.37, 0.425, 48),
    new T.MeshBasicMaterial({ color: 0xffdc74, side: T.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  scene.add(ring);
  const smokeMat = new T.SpriteMaterial({ transparent: true, depthWrite: false, opacity: 0.18 });
  const puff = document.createElement('canvas');
  puff.width = puff.height = 64;
  const ctx = puff.getContext('2d'),
    gray = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gray.addColorStop(0, '#f9f3e6');
  gray.addColorStop(1, '#f9f3e600');
  ctx.fillStyle = gray;
  ctx.fillRect(0, 0, 64, 64);
  smokeMat.map = new T.CanvasTexture(puff);
  function remove(mesh) {
    mesh.removeFromParent();
    mesh.traverse((child) => {
      if (child.isMesh) child.geometry.dispose();
    });
  }
  let traveller = null, procession=[];
  function welcome(v,party,clock) {
    if (!party || procession[0]?.userData.person!==party.court[0].id) {
      procession.forEach(remove);
      procession=[];
    }
    if (!party) return;
    const {age,left,rank,court}=party;
    court.forEach((p,i)=>{
      if (!procession[i]) {
        const g=Models.citizen(p,mat.faces,'Traveller',false,0,i===0);
        const b=new Models.Batch(mat.solid), gold=0xf8be47;
        if (!i) {
          b.pole(gold,0,0.145,0,0.158,0.06);
          for(let k=0;k<rank*2+3;k++) {
            const a=k*Math.PI*2/(rank*2+3);
            b.pole(gold,0.14*Math.sin(a),0.196,0.14*Math.cos(a),0.034,0.102,0.006);
          }
          g.userData.head.add(b.mesh());
        } else {
          const x=i%2?0.24:-0.24, ink=[0x32726c,0xa43627,0x314688,0x762767][rank];
          b.pole(0x774426,x,0.9,-0.12,0.019,1.69);
          b.orb(gold,x,1.76,-0.12,0.044,0.065,0.044);
          b.box(ink,x,1.45,-0.12,0.35,0.48,0.024);
          b.box(gold,x,1.45,-0.12,0.135,0.135,0.03,0,0,0.785);
          b.box(gold,x,1.235,-0.12,0.36,0.04,0.03);
          g.add(b.mesh());
        }
        world.add(g);
        procession.push(g);
      }
      const g=procession[i], pos=V.procession(v,party,i);
      g.visible=pos.progress>0;
      g.position.set(pos.x,v.map.ground(pos.x,pos.z),pos.z);
      g.rotation.y=pos.angle;
      Models.animate(g,p,clock,{moving:pos.progress<1,
        winner:!i,oath:!i && age>15 && left>14 && rank>1 ? 0.5:0,
        chatting:!i && rank===0 && pos.progress===1, basket:i===1 && rank===1});
    });
  }
  let guide;
  function sync(v) {
    if (v !== village) {
      if (world) {
        remove(world);
        landscape.water.material.dispose();
        buildings.clear();
        people.clear();
        traveller = null;
        procession=[];
      }
      village = v;
      const high = v.map.kind === 1;
      scene.fog.color.setHex(high ? 0xb0c3ce : v.map.kind===2 ? 0x87abb8 : 0xd7e4dd);
      scene.background.setHex(high ? 0x9eb9cd : 0xc6e0e9);
      sky.color.setHex(high ? 0xd6e9ff : 0xfff9f1);
      sails = null;
      landscape = Landscape.scenery(v.map, mat);
      world = landscape.group;
      landscape.boat = Models.fishingBoat(mat.solid);
      world.add(landscape.boat);
      landscape.horse = Models.horse(mat.faces);
      landscape.horse.visible = false;
      world.add(landscape.horse);
      scene.add(world);
      reset(true);
    }
    landscape.extend(v);
    const guest = V.visitor(v);
    if (traveller && (traveller.userData.person !== guest?.id || traveller.userData.season!==V.clothingSeason(guest,v.tick))) {
      remove(traveller);
      traveller = null;
    }
    if (guest && !traveller) {
      traveller = Models.citizen(guest, mat.faces, 'Traveller',false,V.clothingSeason(guest,v.tick));
      world.add(traveller);
    }
    for (const s of v.map.sites) {
      const plan=v.project?.id===s.id ? V.construction(v) : null;
      const stage=plan?.step??null;
      if (!v.built.includes(s.id) && stage === null) continue;
      if (s.type === 'Woodland') continue;
      const existing = buildings.get(s.id);
      const placed=V.activities.hasBench(v,s.id);
      if (s.type==='Wayside' && !placed) {
        if (existing) { remove(existing); buildings.delete(s.id); guide=null; }
        continue;
      }
      const grave = V.graveAt(v, s.id);
      if (s.type === 'Grave' && !grave) continue;
      const house = v.houses[s.id];
      const keeper = house && V.person(v, house.keeper);
      const wear = s.type === 'Church' ? V.parish(v) : house ? V.weathering(v, s) : grave ? V.stoneWear(v,grave) : 0;
      const layout = s.id === 0 && V.green(v);
      const damage=V.damage(v,s.id);
      const details = (placed?'bench':'') + (damage ? (damage[1]<5?'broken':'work') : '') + (s.type === 'Church' ? wear : (house
        ? [house.keeper, keeper?.trait, house.improved, wear, V.vacancy(v,s), !!s.terrace && v.built.includes(v.map.terracePlots[1])].join(',')
        : s.id === 0 ? [v.map.square, v.gathering?.[0], layout.tables.length, ...v.stock.map(n => Math.ceil(n / 3))].join(',') : grave ? grave.id+'-'+wear : s.type));
      if (existing?.userData.stage === stage && existing.userData.details === details) continue;
      if (existing) remove(existing);
      const isField = s.type === 'Field' && stage === null;
      const g = s.type==='Wayside' ? new T.Group() : isField
        ? Landscape.field(v.map, s, mat)
        : Models.site(s, mat.solid, v.map, plan, house, wear, grave, keeper, v.stock,
          V.vacancy(v,s), v.built.includes(v.map.terracePlots[1]));
      if (damage) {
        const b=new Models.Batch(mat.solid), x=0.79,z=isField?2.48:g.userData.entrance.front+0.21;
        for (let i=0;i<4;i++) b.box(i%2?0x956342:0xd2a968,x+i*0.06,0.32,z+i*0.057,
          0.086,1.08,0.068,0,0,damage[1]<5?0.84-i*0.52:0.23);
        if (damage[1]<5) for(let i=0;i<8;i++) b.box(0x8e5134,x+Math.sin(i)*0.45,0.09,z+0.18+0.21*Math.cos(i),
          0.22,0.105,0.13,0.1,i,0.25);
        const debris=b.mesh();
        if (isField) {
          debris.rotation.y=s.angle;
          debris.position.set(s.x,v.map.ground(s.x,s.z),s.z);
        }
        g.add(debris);
      }
      if (layout) {
        if (v.poll || V.founding(v) || V.weddingPhase(v)) {
          g.userData.arch=v.poll ? Models.ballotBox(mat.solid) : V.founding(v) ? Models.maypole(mat.solid) : Models.weddingGreen(mat.solid);
          g.add(g.userData.arch);
        }
        g.userData.tables=layout.tables.map(z=>{
          const table=Models.feast(mat.solid);
          table.position.z=z;
          g.add(table);
          return table;
        });
      }
      g.userData.site = s.id;
      if (s.type==='Wayside') {
        g.rotation.y=s.angle;
        g.add(Models.bench(mat.solid));
      }
      if (s.type === 'Landmark') {
        if (placed) {
          const bench=Models.bench(mat.solid), spot=Land.bench(s);
          bench.position.set(1.26,v.map.ground(spot.x,spot.z)-v.map.ground(s.x,s.z),1.8);
          g.add(bench);
        }
        const rug = Models.picnic(mat.solid);
        g.userData.rug = rug;
        g.add(rug);
        const spot = v.map.points[s.door];
        rug.position.set(0,v.map.ground(spot.x,spot.z)-v.map.ground(s.x,s.z),1.8);
      }
      g.userData.details = details;
      if (!isField) g.position.set(s.x, v.map.ground(s.x, s.z), s.z);
      g.userData.stage = stage;
      if (plan && existing) g.userData.placed=v.tick;
      if (g.userData.chimney) {
        g.userData.smoke = [];
        for (let j = 0; j < 6; j++) {
          const sprite = new T.Sprite(smokeMat);
          g.add(sprite);
          g.userData.smoke.push(sprite);
        }
      }
      if (g.userData.sails) sails = g.userData.sails;
      if (s.id!==0) guide=null;
      buildings.set(s.id, g);
      world.add(g);
    }
    const changing=new Map();
    for (const [id, g] of people) {
      const p = V.person(v, id);
      if (
        !p ||
        g.userData.job !== p.job || g.userData.mayor !== (p.id===v.mayor) ||
        g.userData.wedding !== V.newlywed(v, p) ||
        !!g.userData.rod !== (V.hasRod(v,p) || !!v.map.gardens[p.home]?.dock) ||
        g.userData.stage !== Models.lifeStage(p) ||
        g.userData.season !== V.occasionSeason(v,p)
      ) {
        changing.set(id,g);
        remove(g);
        people.delete(id);
      }
    }
    for (const p of v.people)
      if (p.age >= 3 && !people.has(p.id)) {
        const g = Models.citizen(p, mat.faces, V.role(v, p), V.newlywed(v, p),V.occasionSeason(v,p),v.mayor===p.id);
        const old=changing.get(p.id);
        if (old) {
          g.userData.walk=old.userData.walk;
          g.rotation.y=old.rotation.y;
        }
        g.userData.job = p.job;
        if (V.hasRod(v,p) || v.map.gardens[p.home]?.dock) {
          const pole = new Models.Batch(mat.faces);
          const tip = [0.17, 1.26, 1.13],
            depth = v.map.kind === 2 ? 0.72 : 1.36;
          pole.beam(0x966337, [0.17, 0.4, 0.13], tip, 0.026);
          const line = new Models.Batch(mat.faces);
          line.beam(0xb3ac87, [0, 0, 0], [0, -1, 0], 0.007);
          const catchMesh = new Models.Batch(mat.faces);
          catchMesh.orb(0x709892, 0, -0.118, 0, 0.066, 0.142, 0.039);
          catchMesh.orb(0xdad4ae, 0.018, -0.124, 0, 0.052, 0.113, 0.038);
          catchMesh.orb(0x372f25, 0, -0.045, 0, 0.016, 0.016, 0.04);
          for (const sign of [-1, 1])
            catchMesh.beam(0x53908c, [0, -0.221, 0], [sign * 0.065, -0.32, 0], 0.049);
          const thread = line.mesh(false), fish = catchMesh.mesh(false);
          thread.position.set(0, 0.86, 1);
          Object.assign(g.userData, { thread, depth, fish });
          g.userData.rod = pole.mesh(false);
          g.userData.rod.geometry.translate(-0.17, -0.4, -0.13);
          g.userData.rod.add(thread, fish);
          g.add(g.userData.rod);
        }
        world.add(g);
        people.set(p.id, g);
      }
  }
  const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
  const target = new T.Vector3(0, 1, 0),
    center = target.clone();
  let yaw = -0.32,
    pitch = 0.62,
    zoom = 30,
    radius = 30,
    angle = yaw,
    tilt = pitch;
  function resize() {
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(1.65, devicePixelRatio, 2300 / canvas.clientWidth));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  }
  resize();
  window.addEventListener('resize', resize);
  function reset(instant = false) {
    focus = null;
    target.set(0, 1.03, 0);
    yaw = village?.map.entry ?? -0.42;
    pitch = 0.61;
    zoom = clamp(50 / camera.aspect, 29.8, 42);
    if (village?.map.district) {
      // Frame the settled plots in camera space. A distant cluster can
      // otherwise start completely off screen, even in the map picker.
      pitch=0.87;
      const s=Math.sin(yaw), c=Math.cos(yaw);
      const plots=[village.map.sites[0],...V.homes(village),...V.fields(village)];
      const across=plots.map(p=>p.x*c-p.z*s), toward=plots.map(p=>p.x*s+p.z*c);
      const mid=a=>(Math.max(...a)+Math.min(...a))/2;
      const u=mid(across), w=mid(toward)+1.6;
      target.set(u*c+w*s,1.6,w*c-u*s);
      const half=Math.tan(camera.fov*Math.PI/360);
      zoom=clamp(Math.max(...across.map((x,i)=>{
        const z=toward[i]-w;
        const span=Math.max((Math.abs(x-u)+3)/camera.aspect,Math.abs(z)*Math.sin(pitch)+4);
        return z*Math.cos(pitch)+span/(half*0.84);
      })),38,95);
    }
    if (instant) {
      radius = zoom;
      angle = yaw;
      tilt = pitch;
      center.copy(target);
    }
  }
  // Score the centre and shoulders of the shot at jump time only. Include
  // the windmill's whole sweep so a clear shot stays clear as it turns.
  function frameSubject(point,subject) {
    const m=village.map, obstacles=[];
    const add=(box,top,base=box)=>{
      if (Math.hypot(point.x-box.x,point.z-box.z)>zoom+4) return;
      obstacles.push({...box,top:top+m.ground(base.x,base.z)});
    };
    for (const b of m.footprints) {
      if (!buildings.has(b.id) || b.id===subject?.id) continue;
      const s=m.sites[b.id], mill=s.type==='Windmill';
      add(Land.box(s,b.rx+0.29,b.rz+0.28),s.rotor ? s.rotor.height+1.5 : s.type==='The Stag Inn' ? 4.35 : 3.21);
      if (mill) add(s.rotor.sweep,s.rotor.height+s.rotor.sweep.rx,s);
    }
    if (subject?.id!==m.church) add(Land.box(m.sites[m.church],1.52,1.85),4.6);
    if (subject?.id!==m.stables && buildings.has(m.stables)) add(Land.box(m.sites[m.stables],2.15,0.96,0,-1),2.53);
    if (subject?.type==='Wayside') {
      for (const id of [m.yard,m.annex]) if (buildings.has(id)) {
        const yard=m.sites[id];
        for (const [x,z] of Land.churchyard.trees) add(Land.box(yard,0.42,0.42,x,z),3.2);
        for (const [x,z] of Land.churchyard.posts) add(Land.box(yard,0.2,0.2,x,z),1.2);
      }
    }
    for (const tree of landscape.trunks) add(Land.box(tree,1,1),tree.height);
    if (!subject && V.green(village).market>0.5)
      for (const stall of m.stalls) add(Land.box(stall,0.96,0.53),1.94);
    const span=subject?.id===0 ? 2.35 : !subject || subject.type==='Grave' ? 0.32 : 1.14;
    let best=Infinity, heading=yaw, elevation=pitch;
    for (const tilt of [pitch,Math.min(1.1,pitch+0.24),1.05]) for (let i=0;i<16;i++) {
      const a=yaw+i*Math.PI/8, c=Math.cos(a), s=Math.sin(a);
      const reach=zoom*Math.cos(tilt);
      let cost=Math.abs(tilt-pitch)*1.4+(1-Math.cos(a-yaw))*(subject?.id ? 1.8 : 0.48);
      for (const edge of [0,-1,1,-0.5,0.5]) {
        for (let d=0.32;d<=reach;d+=0.24) {
          const offset=span*edge*(1-d/reach);
          const x=point.x+s*d+c*offset,z=point.z+c*d-s*offset;
          const y=point.y-0.27+d*Math.tan(tilt);
          if (obstacles.some(b=>y<b.top && Math.abs((x-b.x)*b.c-(z-b.z)*b.a)<b.rx &&
              Math.abs((x-b.x)*b.a+(z-b.z)*b.c)<b.rz) || y<m.ground(x,z)+0.04) {
            cost+=edge===0 ? 9 : 1.6;
            break;
          }
        }
      }
      if (cost<best) { best=cost; heading=a; elevation=tilt; }
    }
    yaw=angle+Math.atan2(Math.sin(heading-angle),Math.cos(heading-angle));
    pitch=elevation;
  }
  const farmAnimal=kind=>kind==='horse' ? (landscape.horse.visible && landscape.horse) :
    kind==='cow' || kind==='sheep' ? landscape.flock.find(q=>!!q.cow===(kind==='cow'))?.animal : null;
  function hasAnimal(kind) {
    return ['sheep','cow','horse'].includes(kind) ? !!farmAnimal(kind) : landscape.wildlife.available;
  }
  let frameAnimal=false;
  function follow(id) {
    focus = id;
    frameAnimal=typeof id==='string';
    if (frameAnimal) return;
    if (id) {
      pitch = 0.43;
      zoom = 6.4;
      const who=people.get(id);
      if (who) {
        const point=who.position.clone().add(new T.Vector3(0,0.45,0));
        const diner=V.person(village,id);
        if (diner?.stool!=null) {
          const inn=village.map.sites[diner.to];
          const a=diner.stool*Math.PI/2, table=Land.innTable;
          const chair=Land.box(inn,0,0,table.x+Math.sin(a)*table.seat,table.z+Math.cos(a)*table.seat);
          point.set(chair.x,village.map.ground(chair.x,chair.z)+0.38,chair.z);
        }
        frameSubject(point);
      }
    }
  }
  function enter(s) {
    focus=null;
    target.set(s.x,village.map.ground(s.x,s.z)+0.41,s.z);
    zoom=Math.max(5.7,4.5/Math.max(camera.aspect,0.5));
    yaw=s.angle+0.23;
    pitch=1.07;
  }
  let cutaway, eye;
  const steps=new Set();
  function walkKey(key,down) {
    if (!down) steps.delete(key);
    else if (eye && !steps.has(key)) {
      steps.add(key);
      if (key.startsWith('arrow')) rotate(key==='arrowleft'?0.073:key==='arrowright'?-0.073:0,
        key==='arrowup'?-0.055:key==='arrowdown'?0.055:0);
      else Rooms.walk(cutaway.plan,eye,key==='d'?0.052:key==='a'?-0.052:0,
        key==='w'?0.052:key==='s'?-0.052:0,cutaway.obstacles);
    }
  }
  function showRoom(v,s,t,visit) {
    if (eye!==visit) steps.clear();
    eye=visit;
    const building=s && buildings.get(s.id);
    if (cutaway && (building!==cutaway.building || v!==cutaway.world || !!visit!==cutaway.enclosed)) {
      cutaway.building.visible=true;
      if (v===cutaway.world) remove(cutaway.floor);
      cutaway=null;
    }
    if (!building) return;
    if (!cutaway) {
      const plan=Rooms.plan(v.map,s,building.userData.entrance?.door);
      const floor=Rooms.draw(plan,s,mat.solid,!!visit);
      if (visit) {
        // A warm pool of light around the candle and hearth.
        const glow=new T.PointLight(0xffbc72,0.83,3.35,1.06);
        glow.position.set(plan.round?0:plan.store.rx*0.62,0.89,plan.round?0:-plan.d+0.245);
        floor.add(glow);
        floor.userData.glow=glow;
      }
      floor.position.copy(building.position);
      floor.userData.site=s.id;
      building.visible=false;
      world.add(floor);
      cutaway={plan,building,floor,world:v,enclosed:!!visit};
    }
    // A quick exit and re-entry can reuse the mesh between frames.
    if (visit && visit.x==null) Object.assign(visit,Rooms.start(cutaway.plan));
    cutaway.occupants=Rooms.occupants(v,s,t);
    return cutaway;
  }
  function locate(s,market=false) {
    focus = null;
    target.set(s.x, village.map.ground(s.x, s.z) + 0.97, s.z);
    zoom = s.type === 'Grave' ? 4 : s.type === 'Graveyard' ? 9 : 12;
    if (s.type.startsWith('Grave')) target.y -= 0.54;
    if (s.type==='Town hall') {
      target.y+=0.98;
      zoom=12.8;
    }
    if (s.type==='Schoolhouse') {
      target.x+=1.48;
      target.z+=1.11;
      zoom=12.5;
    }
    if (s.type === 'Windmill') {
      target.y+=s.rotor.height-1.47;
      zoom=14.5;
    }
    if (s.type === 'Fishing pier') {
      zoom = 5.6;
      target.y -= 0.76;
    }
    pitch = s.type === 'Graveyard' ? 0.9 : 0.58;
    yaw = s.angle;
    if (s.type==='Windmill') {
      // Look across the sails towards the door, showing the gap to the ridge.
      yaw += s.rotor.turn - Math.max(-0.58,Math.min(0.58,s.rotor.turn));
      pitch = 0.71;
    }
    if (['Smithy', 'Bakehouse', 'Weaver'].includes(s.type)) {
      zoom = 7.3;
      pitch = 0.31;
      yaw -= 0.21;
      target.y += 0.18;
    }
    if (s.type==='Wayside') {
      target.y-=0.46;
      zoom=6; pitch=0.61; yaw-=1.27;
    }
    if (s.type==='Landmark') {
      const spot=Land.box(s,0,0,0.63,1.42);
      target.set(spot.x,village.map.ground(spot.x,spot.z)+0.65,spot.z);
      zoom=6.4; pitch=0.44; yaw-=0.76;
    }
    if (market && village.map.square) {
      target.z=village.map.stalls[0].z+0.45;
      zoom=7.9;
      pitch=0.41;
    }
    frameSubject(target,s);
  }
  function pan(dx, dz) {
    if (eye) {
      Rooms.walk(cutaway.plan,eye,dx*0.0027,-dz*0.0027,cutaway.obstacles);
      return;
    }
    if (dx || dz) onMove('Pan');
    if (focus) {
      focus = null;
      onPan();
    }
    const unit = (zoom * 0.72) / canvas.clientHeight;
    const x = target.x + unit * (Math.cos(yaw) * dx + Math.sin(yaw) * dz);
    const z = target.z + unit * (-Math.sin(yaw) * dx + Math.cos(yaw) * dz);
    target.x = clamp(x, -25, 33);
    target.z = clamp(z, -32, 32);
    target.y = Math.max(0.4, village.map.ground(target.x, target.z) + 0.51);
  }
  function magnify(k) {
    if(eye) return pan(0,Math.log(k)*172);
    if (k !== 1) onMove('Zoom');
    zoom = clamp(zoom * k, typeof focus==='string' ? 1.12 : 2.35, 95);
  }
  function rotate(x, y) {
    if (eye) {
      eye.yaw+=x;
      eye.pitch=clamp(eye.pitch+y,-1.29,1.37);
      return;
    }
    if (x || y) onMove('Look');
    yaw += x;
    pitch = clamp(pitch + y, 0.13, 1.47);
  }
  const pointers = new Map(),
    ray = new T.Raycaster();
  function project(pos) {
    const p = pos.clone().project(camera);
    if (p.z > 1 || p.z < -1) return null;
    return { x: ((p.x + 1) * canvas.clientWidth) / 2, y: ((1 - p.y) * canvas.clientHeight) / 2 };
  }
  function tag(id) {
    const g = people.get(id);
    if (!g) return null;
    return project(g.position.clone().add(new T.Vector3(0, 0.99, 0)));
  }
  function pick(x, y) {
    if (eye) {
      ray.setFromCamera({x:x/canvas.clientWidth*2-1,y:1-y/canvas.clientHeight*2},camera);
      const near=ray.intersectObject(cutaway.floor,false)[0]?.distance??Infinity;
      const occupants=cutaway.occupants.map(p=>people.get(p.id)).filter(Boolean);
      const hit=ray.intersectObjects(occupants,true).find(h=>h.distance<near && h.object.visible);
      if (hit) {
        let g=hit.object;
        while (g && !occupants.includes(g)) g=g.parent;
        if (g) return {person:g.userData.person};
      }
      return null;
    }
    let closest = Infinity,
      result = null;
    for (const [id, g] of people) {
      if (!g.visible) continue;
      const p = project(g.position.clone().add(new T.Vector3(0, 0.41, 0)));
      if (!p) continue;
      const d = Math.hypot(p.x - x, (p.y - y) * 0.72);
      if (
        d < Math.max(13, (canvas.clientHeight * 0.32) / camera.position.distanceTo(g.position)) &&
        d < closest
      ) {
        closest = d;
        result = { person: id };
      }
    }
    if (result) return result;
    ray.setFromCamera(
      { x: (x / canvas.clientWidth) * 2 - 1, y: 1 - (y / canvas.clientHeight) * 2 },
      camera,
    );
    const hit = ray
      .intersectObjects(
        [...buildings.values()].filter((g) => g.visible),
        true,
      )
      .find((h) => h.object.isMesh);
    if (hit) {
      let g = hit.object;
      while (g.parent !== world) g = g.parent;
      const market=!!village.map.square && g.userData.stalls?.includes(hit.object);
      return { site: g.userData.site, market };
    }
    return null;
  }
  let dragged = false;
  const pair = () => {
    const [a, b] = [...pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  let grabbing=false, grabbed=false;
  function grab(active) {
    grabbing=active;
    if (active) grabbed=false;
    canvas.style.cursor=pointers.size ? 'grabbing' : 'grab';
    return grabbed;
  }
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
    dragged = pointers.size > 1 || grabbing;
    if (grabbing) grabbed=true;
    canvas.style.cursor = 'grabbing';
  };
  canvas.onpointermove = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) {
      if (!pointers.size && village && e.pointerType === 'mouse')
        canvas.style.cursor = !grabbing && pick(e.clientX, e.clientY) ? 'pointer' : 'grab';
      return;
    }
    const before = pointers.size === 2 ? pair() : null;
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (Math.hypot(p.x - p.startX, p.y - p.startY) > 4) dragged = true;
    if (before) {
      const after = pair();
      magnify(Math.max(1, before.d) / Math.max(1, after.d));
      pan(before.x - after.x, before.y - after.y);
    } else if (grabbing || p.grab) {
      p.grab=grabbed=dragged=true;
      pan(-dx,-dy);
    } else if (e.buttons !== 1 || e.shiftKey) pan(-dx, -dy);
    else if (dragged) rotate(-dx * 0.006, dy * 0.005);
  };
  canvas.onpointercancel = (e) => pointers.delete(e.pointerId);
  canvas.onpointerup = (e) => {
    pointers.delete(e.pointerId);
    canvas.style.cursor = 'grab';
    if (!dragged && e.button === 0) onPick(pick(e.clientX, e.clientY));
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    magnify(Math.exp(clamp(e.deltaY * (e.deltaMode ? 0.048 : 0.00136), -0.45, 0.45)));
  };
  const seasons = [
    [0xffffff, 0xffffff, 0xffffff, 0xffe2b7, 2.66],
    [0xfff4c9, 0xf9eeac, 0xffedbb, 0xffe3b6, 2.42],
    [0xffcfaa, 0xfff0db, 0xffc997, 0xffd091, 2.12],
    [0xd4deec, 0xbbc3bc, 0xcfcdd2, 0xffecd4, 1.73],
  ];
  function spotPin(s) {
    const point=Land.bench(s);
    return project(new T.Vector3(point.x,village.map.ground(point.x,point.z)+0.45,point.z));
  }
  function placement(sites) {
    if (!sites.length) return;
    const spots=sites.map(Land.bench);
    const xs=spots.map(s=>s.x), zs=spots.map(s=>s.z);
    const w=Math.max(...xs)-Math.min(...xs), d=Math.max(...zs)-Math.min(...zs);
    target.set(Math.min(...xs)+w/2,0.5,Math.min(...zs)+d/2);
    pitch=1.26; yaw=0;
    zoom=Math.max(12,(w+3.4)/camera.aspect,(d+3)*1.44)*1.76;
  }
  let lastTick = -1, lastBench, secondBench, sample;
  function render(v, t, dt, clock, selection) {
    const changed = v !== village;
    if (changed || lastTick !== v.tick || lastBench!==v.bench || secondBench!==v.secondBench) {
      lastBench=v.bench;
      secondBench=v.secondBench;
      sync(v);
      lastTick = v.tick;
    }
    const preview=v.map.sites[selection?.drop];
    if (sample && (changed || sample.userData.spot!==preview)) {
      if(!changed) remove(sample);
      sample=null;
    }
    if (preview && !sample) {
      const point=Land.bench(preview);
      sample=Models.bench(mat.solid);
      sample.position.set(point.x,v.map.ground(point.x,point.z),point.z);
      sample.rotation.y=preview.angle;
      sample.userData.spot=preview;
      world.add(sample);
    }
    const project=v.project && buildings.get(v.project.id)?.userData;
    const crew=project && V.builders(v);
    if (project?.lift && project.placed!=null) {
      const fall=1-clamp((t-project.placed)/0.86,0,1);
      project.lift.position.y=fall*fall*0.69;
      project.lift.rotation.z=0.068*fall;
    }
    const tracked=focus && V.person(v,focus);
    const roomId=selection?.inside ? selection.site : tracked && V.threshold(v,tracked,t)?.inside && !V.gardenVisit(v,tracked,t) ? tracked.home : null;
    const room=showRoom(v,v.map.sites[roomId],t,selection?.visit);
    if (eye && !room) eye=null;
    const carried=new Map();
    const atHome=[];
    for(const baby of v.people) if (baby.age<3) {
      const adult=V.carrier(v,baby);
      if (adult) carried.set(adult.id,baby);
      else if(room && baby.home===roomId) atHome.push(baby);
    }
    if(room) {
      const key=atHome.map(p=>p.id+'-'+p.age).join();
      if(key!==room.nurseryKey) {
        room.nurseryKey=key;
        if (room.nursery) remove(room.nursery);
        room.nursery=new T.Group();
        room.floor.add(room.nursery);
        for (const [i,baby] of atHome.entries()) {
          const g=baby.age===0 ? Models.swaddle(baby,mat.faces,true) :
            Models.citizen(baby,mat.faces,'Child',false,V.seasonAt(v.tick));
          const side=room.plan.door<0?1:-1;
          g.position.set(side*(room.plan.w-0.34-i*0.42),baby.age===0?0.37:0.13,room.plan.d-0.31);
          if(baby.age) {
            g.scale.setScalar(0.44+baby.age*0.04);
            g.rotation.y=-side*2.15;
            g.userData.toddler=baby;
          } else g.scale.x=side; // Keep the baby's head by the wall, feet towards the aisle.
          room.nursery.add(g);
        }
      }
      for(const g of room.nursery.children) {
        if(g.userData.toddler) Models.animate(g,g.userData.toddler,clock,{chatting:true});
        else g.rotation.x=0.06*Math.sin(2*clock);
      }
    }
    const k = 1 - Math.exp(-dt * 9);
    const season = V.seasonAt(t);
    const scheme = seasons[season];
    const fraction = (t % V.quarter) / V.quarter;
    mat.growth.value = [0.16 + 0.59 * fraction, 0.75 + 0.25 * fraction, 1 - 0.88 * fraction, 0.12][
      season
    ];
    mat.crop.color
      .setHex(0xffffff)
      .lerp(new T.Color(0x76ff93), season === 0 ? 1 : season === 1 ? 1 - fraction : 0);
    const transition = changed ? 1 : k * 0.24;
    const {warmth,cold}=V.weather(v,t);
    const wind = Land.breeze(v.map.seed, clock);
    const spell=V.forecast(v,t);
    const gale=(spell.storm || (spell.snow && spell.extreme)) ? spell.strength:0;
    wind.x+=gale*(3+Math.sin(clock*1.7));
    wind.z-=gale*1.6;
    const shade=spell.hot?0:spell.strength*(spell.storm?0.65:0.34);
    seasonsEffect(t,clock,cold,wind,spell);
    sky.color.setHex(v.map.kind===1?0xd6e9ff:0xfff9f1)
      .lerp(new T.Color(spell.hot?0xffd497:0x8597ae),spell.strength*0.73);
    scene.fog.color.setHex(v.map.kind===1?0xb0c3ce:v.map.kind===2?0x87abb8:0xd7e4dd)
      .lerp(new T.Color(spell.hot?0xfce3b5:0x7e93a8),spell.strength*0.75);
    buildings.get(0)?.traverse(g=>Models.flutter(g,wind,clock));
    for (const [i, m] of [mat.ground, mat.leaves, mat.grass, sun].entries())
      m.color.lerp(new T.Color(scheme[i]), transition);
    if (v.map.kind === 1) sun.color.lerp(new T.Color(0xfff5f1), 0.42);
    if (spell.hot) sun.color.lerp(new T.Color(0xffc275),spell.strength*0.18);
    sun.intensity += (scheme[4] * (1-shade+(spell.hot?0.22*spell.strength:0)) * (season===1 ? 1+warmth*0.15 : 1) * (v.map.kind === 1 ? 0.88 : 1) - sun.intensity) * k;
    for (const g of buildings.values()) {
      if (g.userData.entrance) g.userData.entrance.hinge.rotation.y = 0;
    }
    landscape.boat.visible = false;
    const stable = buildings.get(v.map.stables);
    const horse = landscape.horse;
    horse.visible = !!stable?.userData.bay;
    const rider = V.person(v,v.ride?.[0]);
    if (horse.visible) {
      const {park,routes}=Land.bridleways(v.map);
      const path=rider && routes.get(rider.to)?.out.path;
      const {x,z}=path ? path.at(-1) : park;
      horse.position.set(x,v.map.level(x,z),z);
      horse.rotation.y = path ? Math.atan2(x-path.at(-2).x,z-path.at(-2).z) : Math.PI;
      if (!rider || !V.mounted(v,rider)) Wildlife.graze(horse,v.map.ground,clock,0,0);
      const farrier=v.people.find(p=>V.smithing(v,p));
      const shoeing=farrier && !farrier.withId ? V.interaction(farrier,t).turn : 0;
      Wildlife.graze(stable.userData.bay,()=>0,clock+3.8,0,0,shoeing);
    }
    for (const id of v.map.walks) {
      const rug = buildings.get(id)?.userData.rug;
      if (rug) rug.visible = v.people.some(p=>p.to===id && p.arrive<=v.tick && !V.activities.current(v,p));
    }
    const offsets = new Map(), crowd = [];
    const barriers = v.map.footprints.filter(b=>buildings.has(b.id));
    for(const id of V.activities.benches(v)) if(id) barriers.push(Land.bench(v.map.sites[id]));
    const furniture=[];
    for (const b of [...barriers]) {
      const s=v.map.sites[b.id];
      if (s.type==='The Stag Inn') furniture.push(Land.innBox(s));
      if (s.type==='Bakehouse') barriers.push(Land.box(s,0.51,0.51,-1.21,0.41));
      if (s.type==='Brewhouse') barriers.push(Land.box(s,0.42,0.45,0.77,b.rz+0.45));
      const edge=buildings.get(b.id)?.userData.gardenEdge;
      if (edge) barriers.push(...edge);
    }
    barriers.push(Land.box(v.map.sites[v.map.church],1.09,V.parish(v)?1.63:0.96));
    const layout=V.green(v,t), green=buildings.get(0).userData;
    if (layout.guest || procession.length) welcome(v,layout.guest,clock);
    const unfold=(mesh,f)=>{
      mesh.visible=f>0;
      mesh.scale.set(0.68+0.32*f,Math.max(0.001,f),0.68+0.32*f);
    };
    barriers.push(Land.box({x:-2.96,z:-1.55},0.52,0.49));
    const fixed=v.map.rails.filter(rail=>buildings.has(rail.id)).map(rail=>rail.boundary || rail);
    fixed.push(...furniture,...v.map.memorials.filter(b=>buildings.has(b.id)));
    for (const id of v.map.walks) {
      const s=v.map.sites[id];
      if (s.label==='The old oak') fixed.push(Land.box(s,0.52,0.52));
    }
    guide??=Land.footpaths([...barriers,...fixed]);
    green.stalls.forEach((mesh,i)=>{
      const f=ramp(i*0.16,0.68+i*0.16,layout.market);
      unfold(mesh,f);
      if (i===0) mesh.position.z=v.map.stalls[2].z+(1-f)*1.41;
      if (f>0.1) fixed.push(Land.marketBox(mesh.position,i===0,mesh.scale.x));
    });
    if (v.poll && layout.arch>0.1) fixed.push(Land.box(v.map.sites[0],0.95,0.26));
    if (V.founding(v) && layout.arch>0.1) fixed.push(Land.box(v.map.sites[0],0.11,0.11));
    barriers.push(...fixed);
    // Sidesteps and short detours need the garden beds and building
    // corners too. Don't turn a passing horse into a wall to route around.
    const street=barriers.slice();
    if (green.arch) unfold(green.arch,layout.arch);
    green.tables.forEach((mesh,i)=>{
      const f=ramp(i*0.1,0.7+i*0.1,layout.cover);
      unfold(mesh,f);
      if (f>0.1) barriers.push(Land.box(mesh.position,1.66,0.35));
    });
    // Separate neighbours who share a doorstep or pass on a narrow lane.
    const pairs=V.sharedWalks(v);
    for (const p of v.people) {
      if (p.age < 3) continue;
      const pos = V.position(v, p, t, pairs.get(p.id),guide);
      const lot = V.delivery(v, p), order = v.baskets.find(([id]) => id === p.id);
      pos.basket = p.exit==null && (lot != null || !!order) && !V.attending(v, p) && !layout.tables.length;
      const errand = V.marketTask(v,p);
      if (errand && p.exit==null && lot == null && !order && !layout.tables.length) {
        const stall = v.map.stalls[2];
        const mix = clamp(Math.min(t-p.arrive, p.until-t)/1.5, 0, 1);
        pos.stall = stall;
        const selling=errand.startsWith('Selling');
        pos.x += (stall.x + (selling ? (v.map.square ? -1.08 : 1.08) : (p.id%3-1)*0.44) - pos.x)*mix;
        pos.z += (stall.z + (selling ? -0.18 : -0.96) - pos.z)*mix;
      }
      if (layout.market===1 && pos.basket && p.to === 0 && !pos.moving && !V.attending(v, p)) {
        const stall = v.map.stalls[lot ?? order[1]];
        const mix = clamp(Math.min(t - p.arrive, p.until - t), 0, 1);
        pos.stall = stall;
        pos.x += (stall.x + (p.id % 3 - 1) * 0.43 - pos.x) * mix;
        pos.z += (stall.z + (lot != null ? -0.66 : 0.66) - pos.z) * mix;
      }
      pos.radius ??= p.age < 12 ? 0.19 : 0.25;
      pos.previous=people.get(p.id)?.userData.walk;
      offsets.set(p.id, pos);
      if (!V.threshold(v,p,t)?.inside && !V.afloat(v,p,t)) crowd.push(pos);
    }
    // Give the nose a little lead so pedestrians step aside before the
    // horse reaches them. Keep the same physical space while tethered.
    const mountPos=rider && offsets.get(rider.id);
    const horseBox=horse.visible && (mountPos?.horse
      ? Land.box(mountPos,0.34,0.87,0,0.13)
      : Land.box({x:horse.position.x,z:horse.position.z,angle:horse.rotation.y},0.33,0.87,0,0.13));
    if (mountPos?.horse) for (const pos of crowd)
      if (!pos.horse) V.yieldToHorse(pos,pos.previous,mountPos);
    if (horseBox) barriers.push(horseBox);
    const avoid = pos => {
      if (!pos.horse) Land.keepClear(pos,barriers);
    };
    crowd.forEach(avoid);
    V.steer(crowd,avoid,street,t,!!(v.poll || V.weddingPhase(v)));
    const dancers=new Set();
    for (const p of v.people) {
      const g = people.get(p.id);
      if (!g) continue;
      const pos=offsets.get(p.id);
      // A smoothed step must not cut a corner of the bridleway or
      // interpolate a pedestrian back through the moving horse.
      if (!pos.walk && !pos.horse && pos.previous && t>pos.previous.t) Land.detour(pos,pos.previous,fixed);
      const walk=pos.walk || V.advanceWalk(pos,pos.horse ? null : g.userData.walk,t);
      if (!pos.horse) {
        // A smoothed stride between two valid positions can still cut the
        // corner of a wall, particularly after a neighbour yields.
        Land.keepClear(pos,barriers);
      }
      g.userData.walk={...walk,x:pos.x,z:pos.z};
      let { x, z, angle, moving, work, stall, basket } = pos;
      let y = v.map.ground(x, z);
      const boat = V.afloat(v,p,t);
      if (boat) {
        const craft = landscape.boat;
        craft.visible = true;
        const bob = 0.029*Math.sin(clock*3);
        craft.position.set(boat.x,bob,boat.z);
        craft.rotation.z = 0.03*Math.cos(clock*2.1);
        for (const blade of craft.userData.oars)
          blade.rotation.y = (1-boat.net)*Math.sin(clock*5)*0.45*Math.sign(blade.position.x)*boat.board;
        craft.userData.net.visible = boat.net > 0;
        craft.userData.net.scale.x = 0.08+0.92*boat.net;
        const board=boat.board*boat.board*(3-2*boat.board);
        x += (boat.x-x)*board;
        z += (boat.z-z)*board;
        y += (bob+0.151-y)*board+0.086*Math.sin(board*Math.PI);
        angle = boat.net * Math.PI/2;
      }
      const mounted = V.mounted(v,p), smithing = V.smithing(v,p);
      const mount=mounted && V.mountPose(V.saddle(v,p,t));
      if (mounted) {
        horse.position.set(x,y,z);
        horse.rotation.y=angle;
        const bounce=Wildlife.graze(horse,v.map.ground,clock,pos.ridden,pos.stride);
        const {side,aft,rise,sit,crouch}=mount;
        x+=Math.cos(angle)*side+Math.sin(angle)*aft;
        z+=-Math.sin(angle)*side+Math.cos(angle)*aft;
        mount.lift=(0.978-0.412*g.userData.height)*rise-crouch-0.095*sit+bounce*sit;
        y+=mount.lift;
      }
      const phase=V.interaction(p,t), approach=phase.approach;
      const activity=V.activities.task(v,p,t);
      const baking=activity?.type==='Bakehouse' && (activity.partner || activity.pupil);
      const role=p.job && p.to===p.job && t>=p.arrive && !p.withId && !mounted && !V.attending(v,p)
        ? V.role(v,p) : null;
      const trade=role && role!=='Farmer' && role!=='Fisher' ? role : null;
      const station=baking ? Trades.pastryStation(activity,buildings.get(p.to)) :
        trade && Trades.station(trade,buildings.get(p.to));
      const watch=trade==='Teacher' && V.yardDuty(v,t);
      if (station) {
        x+=(station.x-x)*approach;
        z+=(station.z-z)*approach;
        angle=station.angle;
        y+=((station.floor ?? v.map.ground(x,z))-y)*approach;
        moving=approach<1;
      } else if (watch) angle=1.44;
      const bench=activity && V.activities.hasBench(v,p.to);
      if (bench) {
        const s=v.map.sites[p.to], spot=Land.bench(s);
        const side=activity.slot?1:-1;
        const seat=Land.box({...spot,angle:s.angle},0,0,-0.08-0.21*(1-phase.settle),0.311*side);
        x+=(seat.x-x)*phase.approach;
        z+=(seat.z-z)*phase.approach;
        y+=(v.map.ground(spot.x,spot.z)-y)*phase.approach;
        angle=s.angle+Math.PI/2+phase.turn*Math.PI+(activity.partner?-0.43*side*phase.settle:0);
        moving=phase.approach<1;
      }
      const picnic = !bench && v.map.walks.includes(p.to) && !moving;
      if (picnic) {
        const gate = v.map.points[v.map.sites[p.to].door];
        const a = p.id*2.4;
        const mix = clamp(Math.min(t-p.arrive,p.until-t),0,1);
        x += (gate.x + 0.677*Math.sin(a) - x)*mix;
        z += (gate.z + 0.46*Math.cos(a) - z)*mix;
        angle = a + Math.PI;
        y = v.map.ground(gate.x,gate.z) - 0.313*g.userData.height*mix;
      }
      const chair=V.innSeat(v,p);
      const seated=chair===null && !bench ? 0 : phase.settle;
      if (chair!==null) {
        const inn=v.map.sites[p.to], pose={...v.map.points[inn.door]};
        V.sitAt(pose,inn,chair,phase);
        const entering=clamp(Math.min(phase.age,phase.left)*5,0,1);
        x+=(pose.x-x)*entering;
        z+=(pose.z-z)*entering;
        ({angle,moving}=pose);
        y=v.map.ground(x,z);
        y+=(v.map.ground(inn.x,inn.z)-y)*phase.approach;
      }
      const task=project && p.to===v.project.id && V.workSpot(v,project.sitePlan,crew,p,t);
      if (task) {
        x+=(task.x-x)*task.f;
        z+=(task.z-z)*task.f;
        y=v.map.ground(x,z);
        angle=task.angle;
        moving=task.f<1;
        work=moving ? null : project.stage<1 ? 1 : 3;
      }
      const repair=V.repairing(v,p);
      const repairTask=repair && V.activities.repairRole(v,p,repair);
      if (repair) {
        const site=v.map.sites[p.to], spot=Land.box(site,0,0,repairTask.offset,site.type==='Field'?2.86:1.73);
        const f=clamp(Math.min(t-p.arrive,p.until-t),0,1);
        x+=(spot.x-x)*f; z+=(spot.z-z)*f; y=v.map.ground(x,z);
        angle=site.angle+Math.PI; moving=f<1;
        work=moving || repairTask.brace ? null : repair[1]<5?1:3;
      }
      const garden=!repair && V.gardenVisit(v,p,t);
      const crossing = !repair && !garden && V.threshold(v, p, t);
      if (garden) ({x,y,z,angle,moving}=garden);
      const home = buildings.get(p.home);
      g.visible = !crossing?.inside;
      g.userData.restingAt = crossing ? p.home : null;
      if (crossing && home?.userData.entrance) {
        const { door, front, hinge } = home.userData.entrance;
        hinge.rotation.y = Math.min(hinge.rotation.y, -1.56 * crossing.open);
        const a = home.rotation.y;
        // Face the opening before stepping across the sill. The door
        // is already open by the time the shoulders reach the hinge.
        const along = front + 0.66 - 0.74 * clamp((crossing.progress-0.46)/0.54,0,1);
        const blend = Math.min(1, crossing.progress / 0.46);
        x += (home.position.x + Math.cos(a) * door + Math.sin(a) * along - x) * blend;
        z += (home.position.z - Math.sin(a) * door + Math.cos(a) * along - z) * blend;
        y += (home.position.y + 0.13 - y) * blend;
        moving = true;
        angle = a + (crossing.entering ? Math.PI : 0);
      }
      const swim=V.swim(v,p,t), snow=V.snowball(v,p,t);
      if (swim) {
        const f=swim.f;
        x+=(swim.x-x)*f; z+=(swim.z-z)*f;
        y+=(-0.58*g.userData.height+0.048*Math.sin(swim.age*4)-y)*f;
        angle=swim.angle; moving=false;
      }
      const taskHere=room && room.occupants.includes(p) && activity;
      const indoor=taskHere && Rooms.pose(room.plan,{arrive:taskHere.since,until:p.until},t,taskHere.slot,baking,!activity.partner && !['Church','Schoolhouse','Town hall'].includes(activity.type));
      const pew=indoor && !indoor.moving && activity.type==='Church' && activity.slot===1;
      if (pew) { indoor.x=room.plan.furniture[1].x-0.046; indoor.angle=-Math.PI/2; }
      if (indoor) {
        const site=v.map.sites[p.to], pos=Land.box(site,0,0,indoor.x,indoor.z);
        x=pos.x; z=pos.z; y=room.floor.position.y+0.135;
        moving=indoor.moving;
        angle=site.angle+indoor.angle;
        g.visible=true;
        work=!moving && !indoor.collecting && site.type==='Smithy' ? 3 : null;
      }
      const partner = offsets.get(p.withId);
      const mourning = !moving && V.graveAt(v, p.to);
      const gathering = V.attending(v, p);
      const site = v.map.sites[p.to];
      const look =
        stall || partner ||
        (mourning || (!moving && site.type === 'Field')
          ? site
          : gathering
            ? V.vows(v) ? { x: 0, z: 0.22 }
              : v.gathering[0] === 'Feasting with' ? { x, z: 0 } : v.map.points[site.door]
            : null);
      const working = work != null;
      const wedding = gathering && V.weddingPhase(v);
      const dance=V.danceStep(v,p,t);
      const figure=dance!=null ? V.danceFigure(p,dance) : null;
      if (figure) dancers.add(p.id);
      const vote=gathering && V.ballot(v,p,t);
      const salute=gathering && layout.guest && layout.age>15 && layout.left>14;
      const oath=gathering && layout.ceremony ? (13-layout.left)/6 :
        salute ? (layout.age-15)/15 : 0;
      const winner=!salute && p.id===v.mayor;
      if (figure || vote?.approach>0.92 || oath>0.31) moving=false;
      g.position.set(x, y, z);
      const casting = !boat && g.userData.rod && !moving && (V.hasRod(v,p) && p.to === v.map.fishing || garden?.fish) && !partner;
      if (casting) g.userData.depth=garden?.fish ? y+1.1 : v.map.kind===2 ? 0.72 : 1.36;

      const facing = bench || repair || indoor || swim || snow || garden || pos.study ? angle : vote?.approach>0.92 ? (vote.z>0 ? Math.PI : 0) :
        oath ? (winner ? 0 : Math.atan2(-x,0.83-z)) : figure ? Math.atan2(-x,-z)+figure.turn : boat || picnic || station || chair!==null ? angle : gathering && layout.dining ? (v.gathering[4].indexOf(p.id)%2 ? Math.PI : 0)
        : seated || working ? angle : casting
        ? v.map.kind === 2
          ? -Math.PI / 2
          : 0
        : moving
          ? angle
          : look
            ? Math.atan2(look.x - x, look.z - z)
            : p.id * 2.4 + Math.PI;
      const onFoot=!bench && !indoor && !swim && !snow && !garden && !pos.study && !(vote?.approach>0.92 || oath) && dance==null && !boat && !picnic && !station && !crossing && chair===null && !working;
      g.rotation.y=V.walkFacing(onFoot?pos:{},g.rotation.y,facing,changed?1:Math.min(1,k*1.13));
      if (mounted) {
        g.rotation.y=angle+mount.turn;
      }
      const size = p.age < 16 ? 0.54 + p.age * 0.027 : 1;
      const { height, width } = g.userData;
      g.scale.set(width * size, height * size, width * size);
      if (swim || snow || g.userData.play) {
        if (!g.userData.play) {
          const b=new Models.Batch(mat.faces);
          b.orb(0xf6fafb,0,0,0,0.074);
          const play=g.userData.play=new T.Group();
          const ball=b.mesh();
          for(let i=0;i<8;i++) play.add(i?ball.clone():ball);
          g.add(play);
        }
        const play=g.userData.play;
        play.visible=!!(swim || snow);
        for(const [i,drop] of play.children.entries()) {
          if(swim) {
            const a=(swim.age*1.8+i*0.31)%1;
            drop.visible=swim.f>0.91;
            drop.position.set((i%2?-1:1)*(0.28+a*0.22),0.59+1.26*a*(1-a),0.09+i*0.041);
            drop.scale.setScalar(0.37);
          } else if (snow) {
            const f=clamp((snow.phase-0.82)/0.62,0,1);
            drop.visible=!i && snow.age>0.9 && snow.phase>0.42 && snow.phase<1.44;
            drop.scale.setScalar(1.18);
            drop.position.set(0.17*(1-f),0.91+2.72*f*(1-f)-0.18*f,0.12+2.47*f/g.scale.z);
          }
        }
      }
      Models.animate(g, p, clock, {
        indoor, activity, glance:pos.glance, brace:repairTask?.brace && !moving, baking:baking && !moving, trade:!baking && !indoor && !moving && phase.turn>0.5 ? trade : null, watch, oars:boat && landscape.boat.userData.oars,
        salute:salute && layout.guest.rank===2, swim, snow, running:pos.running && moving, studying:!moving && !trade && (pos.study || (V.atHall(v,p) && p.id===v.mayor && !partner)), dance, figure, vote, oath, winner, mount, reach:stall ? phase.turn : 0, pet: p.to===v.map.stables && !smithing && !mounted ? phase.turn : 0,
        playing: !!V.playmate(v,p) || !!V.recess(v,p,t), boat, picnic, mounted, basket, vows: gathering && V.vows(v), seatHeight:bench?0.372:pew?0.227:undefined, seated:indoor ? (pew?1:0) : garden?.sit || seated, moving: moving && !mounted, casting, gathering: gathering && !moving && !layout.label && (!wedding || wedding==='Wedding dance'), mourning, working:working || garden?.tend, work:garden?.tend ? 0 : work, chatting: !!partner || !!stall,
        lift: V.catches(v, p) ? Math.min(1, (t - v.tick) * 2.6) : 0,
        meal: indoor || bench ? null : moving || (chair!==null && seated<0.95) ? null : V.meal(v, p),
        soil: working ? v.map.level(x + Math.sin(angle)*0.31, z + Math.cos(angle)*0.31) + 0.029 : y,
      });
      Models.care(g,p,V.pregnancy(v,p,t),carried.get(p.id),mat.faces,clock);
    }
    if (V.vows(v)) {
      const [a,b]=v.gathering[4];
      const left=v.gathering[3]-t;
      Models.joinHands(people.get(a),people.get(b),true,clamp(Math.min(29-left,left-22)*2,0,1));
    } else if (dancers.size>=2) {
      for(const ring of V.danceRings(v)) {
        for(let i=0;i<ring.length;i++) {
          const a=ring[i],b=ring[(i+1)%ring.length];
          if(a===b || !dancers.has(a) || !dancers.has(b)) continue;
          const left=v.gathering[3]-t;
          const fade=V.weddingPhase(v) ? Math.min(22-left,left-17) : left-7;
          Models.joinHands(people.get(a),people.get(b),ring.length===2,clamp(fade*2,0,1));
          if (ring.length===2) break;
        }
      }
    }
    if (traveller) {
      const guest = V.visitor(v);
      const age = guest.tick + t - v.tick;
      const phase=V.interaction({arrive:6,until:24},age);
      const seated=phase.settle;
      const pos = V.position(v,guest,t,null,guide);
      const prev=traveller.userData.walk;
      if (age>=6 && age<=24) {
        Object.assign(pos,v.map.points[guest.inn.door]);
        V.sitAt(pos,guest.inn,3,phase);
        traveller.userData.walk=null;
      } else {
        Land.keepClear(pos,furniture);
        if (prev && t>prev.t) Land.detour(pos,prev,furniture);
        const walk=V.advanceWalk(pos,prev,t);
        Land.keepClear(pos,furniture);
        traveller.userData.walk={...walk,x:pos.x,z:pos.z};
        pos.angle=pos.heading ?? pos.angle;
      }
      const y = v.map.ground(pos.x, pos.z);
      traveller.position.set(pos.x, y + (v.map.ground(guest.inn.x, guest.inn.z) - y) * seated, pos.z);
      traveller.rotation.y = pos.angle;
      Models.animate(traveller, guest, clock, {
        moving: age>24 || pos.moving, seated, meal: seated===1 && (age % 5 < 3 ? 'eating' : 'drinking'),
      });
    }
    const sight=landscape.wildlife(t,selection?.animal);
    sails.rotation.z = 0.43 + clock * 0.38;
    landscape.flock.forEach(({ x, z, cow, animal }, i) => {
      const phase = clock * (cow ? 0.41 : 0.56) + 7.5 * i;
      const walk = 0.5 + 0.5 * Math.cos(phase);
      const a = (phase + Math.sin(phase)) * 0.51 + i;
      const px = x + 0.537 * Math.sin(a), pz = z + 0.388 * Math.cos(a);
      animal.position.set(px,landscape.surface(px,pz),pz);
      animal.rotation.y = Math.atan2(0.537 * Math.cos(a), -0.388 * Math.sin(a));
      Wildlife.graze(animal,landscape.surface,clock+i*3.17,a*0.46/animal.scale.x,walk);
    });
    const who = people.get(focus);
    const tracking=typeof focus==='string';
    if (tracking) {
      const animal=farmAnimal(focus);
      const point=animal?.position ?? sight;
      if (point) {
        const lift={fox:0.24,deer:0.56,bear:0.47,rabbit:0.145,horse:0.74,cow:0.44,sheep:0.39}[focus];
        target.set(point.x,point.y+lift,point.z);
        if (frameAnimal) {
          yaw=(animal ? animal.rotation.y : sight.yaw)+1.19;
          pitch=0.26;
          zoom={rabbit:1.36,fox:2.1,deer:3.27,horse:4.6}[focus] || 3.1;
          frameSubject(target);
          frameAnimal=false;
        }
      }
    }
    if (who) target.copy(who.position).add(new T.Vector3(0, 0.45, 0));
    if (eye) {
      const {plan,floor}=room, site=v.map.sites[roomId];
      const blockers=room.obstacles=[];
      for (const child of room.nursery.children) {
        blockers.push({x:child.position.x,z:child.position.z,rx:0.16,rz:0.18});
      }
      const axis=(a,b)=>Number(steps.has(a))-Number(steps.has(b));
      const right=axis('d','a'), forward=axis('w','s'), elapsed=Math.min(dt,0.09);
      const stride=elapsed*0.88/Math.max(1,Math.hypot(right,forward));
      rotate(axis('arrowleft','arrowright')*elapsed*1.78,axis('arrowdown','arrowup')*elapsed*1.18);
      Rooms.walk(plan,eye,right*stride,forward*stride,blockers);
      const point=Land.box(site,0,0,eye.x,eye.z);
      camera.position.set(point.x,floor.position.y+0.972,point.z);
      const a=site.angle+eye.yaw;
      camera.rotation.set(-eye.pitch,a,0,'YXZ');
      if (camera.view?.enabled) camera.clearViewOffset();
      camera.fov=clamp(96-15*camera.aspect,65,88);
      camera.near=0.021;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      // Residents may pass the observer. Never show the inside of a face.
      for (const p of room.occupants) {
        const g=people.get(p.id);
        if (g && Math.hypot(point.x-g.position.x,point.z-g.position.z)<0.225) g.visible=false;
      }
      floor.userData.glow.intensity=0.71+Math.sin(clock*4.5)*0.042;
      drift.visible=shower.visible=ring.visible=false;
      mat.sight.value=1.5;
      paint(scene,camera,v.map,1.5);
      return a;
    }
    if (camera.fov!==38) {
      camera.fov=38;
      camera.near=0.06;
      camera.updateProjectionMatrix();
    }
    center.lerp(target, k);
    radius += (zoom - radius) * k;
    angle += (yaw - angle) * k;
    tilt += (pitch - tilt) * k;
    camera.position.setFromSphericalCoords(radius, Math.PI / 2 - tilt, angle).add(center);
    camera.position.y = Math.max(
      camera.position.y,
      v.map.level(camera.position.x, camera.position.z) + 0.56,
    );
    // Leave the subject above the phone sheet and to the right of a desktop inspector.
    const sheet = canvas.clientWidth <= 520;
    if (selection?.preview) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const below = w<=750 && h>540;
      camera.setViewOffset(w,h,below ? 0 : -Math.min(244,w*0.2),below ? Math.min(218,h*0.29) : 0,w,h);
    } else if ((who || tracking || selection?.site != null) && (sheet || camera.aspect > 1)) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      camera.setViewOffset(w, h, sheet ? 0 : -Math.min(170, w * 0.19), sheet ? h * 0.244 : 0, w, h);
    } else if (camera.view?.enabled) camera.clearViewOffset();
    camera.lookAt(center);
    mat.sight.value=camera.position.distanceTo(center);
    camera.updateMatrixWorld();
    // Keep the subject and the road behind it clear, even from overhead.
    // Only the more distant slopes recede into the sky colour.
    scene.fog.near = radius + 5;
    scene.fog.far = radius + (v.map.kind===2 ? 63 : 48)*(1-shade);
    landscape.water.userData.time.value = clock;
    const selected =
      people.get(selection?.person) ||
      (V.graveAt(v, selection?.site) ? buildings.get(selection.site) : null);
    ring.visible = !!selected?.visible;
    if (selected) {
      const rider=v.ride && selection?.person===v.ride[0] && V.person(v,selection.person) && V.mounted(v,V.person(v,selection.person));
      ring.position.copy(rider?horse.position:selected.position).add(new T.Vector3(0,0.045,0));
      ring.scale.setScalar(rider?1.7:1);
    }
    for (const [id, g] of buildings) {
      for (const child of g.children) if (child.material===wash) child.material=mat.solid;
      if (!g.userData.smoke) continue;
      // Sprites inherit the cottage rotation. Undo it for the drift alone
      // so even houses on opposite sides of the lane agree on the wind.
      const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y);
      const dx = wind.x * c - wind.z * s, dz = wind.x * s + wind.z * c;
      const [x, y, z] = g.userData.chimney;
      for (const [j, sprite] of g.userData.smoke.entries()) {
        const u = (clock * 0.28 + j / 6 + id * 0.93) % 1;
        const drift = u * u;
        const curl = 0.07 * drift * Math.sin(u * 5 + id + clock * 0.54);
        sprite.position.set(x + dx * drift - dz * curl, y + u * 1.73, z + dz * drift + dx * curl);
        sprite.scale.setScalar(0.2 + u * 0.74);
      }
    }
    const inspected = preview || v.map.sites[selection?.site];
    const upClose =
      inspected && radius < 13 && Math.hypot(inspected.x - target.x, inspected.z - target.z) < 0.2;
    if (who || upClose) {
      // Check both edges of a shopfront. A roof can miss the centre
      // line but still obscure the oven or anvil.
      const wide = upClose && ['Bakehouse', 'Smithy', 'Weaver'].includes(inspected.type);
      for (const side of wide ? [-1, 0, 1] : [0]) {
        const dir = target.clone();
        if (upClose) dir.y -= 0.6;
        dir.x += side * Math.cos(angle);
        dir.z -= side * Math.sin(angle);
        dir.sub(camera.position);
        ray.set(camera.position, dir.clone().normalize());
        ray.far = dir.length() - 0.15;
        for (const g of buildings.values()) {
          if (!g.visible || g.userData.site === who?.userData.restingAt || (upClose && g.userData.site === inspected.id)) continue;
          if (
            ray.intersectObjects(
              g.children.filter((child) => child.isMesh),
              false,
            ).length
          )
            for (const child of g.children) if (child.material===mat.solid) child.material=wash;
        }
      }
      ray.far = Infinity;
    }
    paint(scene, camera, v.map, radius);
    return angle;
  }
  function picture(map) {
    // Repaint the current pose without the selection ring. Read the WebGL
    // canvas immediately, before the browser discards its drawing buffer.
    return new Promise(resolve => {
      const visible = ring.visible;
      try {
        ring.visible = false;
        paint(scene, camera, map, eye?1.5:radius);
        canvas.toBlob(resolve, 'image/png');
      } finally {
        ring.visible = visible;
      }
    });
  }
  return { render, picture, enter, placement, spotPin, walkKey, grab, follow, hasAnimal, locate, tag, reset, magnify, rotate, pan };
}
