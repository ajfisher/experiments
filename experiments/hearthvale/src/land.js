// Paths, building plots and the relief share one coordinate system. Distances are
// in miniature units. Only the seed and landscape need to travel with a save.
const Land = (() => {
  const { sin, cos, PI, hypot, atan2 } = Math;
  // All roofs share this horizontal breeze. The animation clock holds
  // still on pause and keeps the changes gradual even at fast forward.
  function breeze(seed, clock) {
    const phase = (seed % 997) * 2 * PI / 997;
    const angle = phase + clock * 0.045 + 0.91 * sin(phase + clock * 0.057);
    const wave = cos(clock / 11 + (seed % 17) * 0.06);
    const f = Math.max(0, Math.min(1, (wave + 0.88) / 1.26));
    const strength = f * f * (3 - 2 * f) * (0.97 + 0.19 * sin(phase + clock * 0.21));
    return { x: strength * cos(angle), z: strength * sin(angle) };
  }
  const kinds = ['River valley', 'Pine highlands', 'Sheltered coast'];
  const names = [
    'Alder',
    'Ash',
    'Bramble',
    'Briar',
    'Clover',
    'Elder',
    'Fern',
    'Fox',
    'Hazel',
    'Holly',
    'Lark',
    'Little',
    'Moss',
    'Oak',
    'Rose',
    'Thorn',
    'West',
    'Willow',
  ];
  const endings = [
    'brook',
    'bury',
    'dale',
    'field',
    'ford',
    'haven',
    'hill',
    'mead',
    'mere',
    'mill',
    'stead',
    'wick',
    'wood',
  ];
  const firstSeed = 1729;
  function random(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  // The same seed stream sizes both the walls and the street plan.
  function dimensions(s,roll) {
    const inn = s.type === 'The Stag Inn', baker = s.type === 'Bakehouse', shop = s.type !== 'Cottage';
    const style = s.style ?? Math.floor(roll() * 5);
    const cross = !shop && [1, 3, 5, 6, 8, 12, 13, 16, 17].includes(style);
    const w = style === 10 ? 2.96 : style === 11 ? 1.69 : style === 15 ? 1.78 : inn
      ? 3.07
      : baker
        ? 1.91
        : shop
          ? 1.95 + roll() * 0.6
          : cross
            ? 2.64 + roll() * 0.31
            : 1.89 + roll() * 0.67;
    const d = inn
      ? 2.6
      : baker
        ? 1.48
        : shop
          ? 1.58 + roll() * 0.59
          : cross
            ? 1.58 + roll() * 0.42
            : 1.75 + roll() * 0.64;
    return {style,cross,w,d};
  }
  // Local coordinates shared by the joiner, the diner and the route planner.
  const innTable={x:1.02,z:2.14,r:0.319,seat:0.656,top:0.225,stool:0.131};
  // Both churchyards have a clear west aisle. Keep the yews at the far
  // side of the rows, beyond the standing room for a party of six.
  const churchyard={
    aisle:7.21, first:7.96, spacing:0.79, row:1.15, offset:0.61,
    left:7.48, right:10.35,
    posts:[[-2.3,-1.2],[-1.28,-2.12]],
    trees:[[1.93,-1.74],[1.93,1.73]], crown:0.29,
  };
  function box(s, rx, rz, u=0, w=0) {
    const a=sin(s.angle || 0), c=cos(s.angle || 0);
    return {x:s.x+c*u+a*w, z:s.z-a*u+c*w, a,c,rx,rz,id:s.id};
  }
  // Separating axes for oriented yards and strips of roadway.
  function overlaps(p,q,gap=0) {
    const dx=p.x-q.x, dz=p.z-q.z;
    const c=Math.abs(p.c*q.c+p.a*q.a), a=Math.abs(p.c*q.a-p.a*q.c);
    return Math.abs(dx*p.c-dz*p.a)<p.rx+q.rx*c+q.rz*a+gap &&
      Math.abs(dx*p.a+dz*p.c)<p.rz+q.rz*c+q.rx*a+gap &&
      Math.abs(dx*q.c-dz*q.a)<q.rx+p.rx*c+p.rz*a+gap &&
      Math.abs(dx*q.a+dz*q.c)<q.rz+p.rz*c+p.rx*a+gap;
  }
  // The tower door stays on its lane. Turn the cap independently, reserving
  // the entire disc traced by the sail tips, including the projecting hub.
  function treeHeight(map,x,z,height) {
    // A broad crown can reach 0.26h (branch) + 0.373h × (0.5 + 1.39)
    // from its trunk. Limit the canopy, including the outer leaf cards.
    for (const id of [map.oldMill,map.newMill]) {
      const rotor=map.sites[id].rotor;
      for (const b of [rotor.sweep,rotor.axle]) {
        const dx=x-b.x, dz=z-b.z;
        const gap=hypot(Math.max(0,Math.abs(dx*b.c-dz*b.a)-b.rx),
          Math.max(0,Math.abs(dx*b.a+dz*b.c)-b.rz));
        height=Math.min(height,Math.max(0,gap-0.25));
      }
    }
    return height;
  }
  function fitSails(s, obstacles, ground) {
    const nearby = obstacles.filter(b => b.id !== s.id &&
      hypot(b.x-s.x,b.z-s.z) < 4.1 + hypot(b.rx,b.rz));
    const pose = (turn, reach, scale) => {
      const axis = { x:s.x, z:s.z, id:s.id, angle:s.angle+turn };
      const sweep = box(axis, 3.12*scale, 0.23, 0, reach);
      const axle = box(axis, 0.19, (reach-0.8)/2, 0, (reach+0.8)/2);
      return { turn, reach, scale, sweep, axle, height:4.25 };
    };
    // Prefer full sails and a short shaft. Test both sides of the doorway
    // in five-degree steps before trying a smaller set on a crowded plot.
    for (const scale of [1, 0.9, 0.8, 0.7]) {
      for (const reach of [1.47, 1.81, 2.15]) {
        for (let i=0; i<72; i++) {
          const turn = Math.ceil(i/2) * (i%2 ? 1 : -1) * PI/36;
          const head = pose(turn,reach,scale);
          if (!nearby.some(b => overlaps(head.sweep,b) || overlaps(head.axle,b))) return head;
        }
      }
    }
    // A fully enclosed plot must still be safe. Lift the shortest sails
    // above even a tall gable and chimney, allowing for different grades.
    const head = pose(0,1.47,0.7);
    for (const b of nearby) {
      if (overlaps(head.sweep,b) || overlaps(head.axle,b))
        head.height = Math.max(head.height, ground(b.x,b.z)-ground(s.x,s.z)+6+head.sweep.rx);
    }
    return head;
  }
  function strip(p,q,r) {
    return box({x:(p.x+q.x)/2,z:(p.z+q.z)/2,angle:atan2(q.x-p.x,q.z-p.z)},
      r,hypot(q.x-p.x,q.z-p.z)/2);
  }
  // Blend neighbouring road grades at junctions. Index the short stretches
  // once so every footstep and terrain vertex samples only local slopes.
  function roadGrade(points,edges,height) {
    const cells=new Map(), key=(x,z)=>x*256+z;
    for (const [i,j,width] of edges) {
      const a=points[i], b=points[j], dx=b.x-a.x, dz=b.z-a.z;
      const start=height(a.x,a.z), end=height(b.x,b.z);
      const length2=dx*dx+dz*dz, reach=width+0.91;
      if (length2<0.01 || Math.min(start,end,height(a.x+dx/2,a.z+dz/2))<0.12) continue;
      const line={a,dx,dz,length2,start,rise:end-start,reach};
      for(let x=Math.floor((Math.min(a.x,b.x)-reach)/4);x<=Math.floor((Math.max(a.x,b.x)+reach)/4);x++)
        for(let z=Math.floor((Math.min(a.z,b.z)-reach)/4);z<=Math.floor((Math.max(a.z,b.z)+reach)/4);z++){
          const k=key(x,z);
          if (!cells.has(k)) cells.set(k,[]);
          cells.get(k).push(line);
        }
    }
    return (x,z,y)=>{
      const lines=cells.get(key(Math.floor(x/4),Math.floor(z/4)));
      if (!lines || y<=0.12) return y;
      let total=0, weight=0, strength=0;
      for(const {a,dx,dz,length2,start,rise,reach} of lines){
        const u=x-a.x,w=z-a.z;
        const t=Math.max(0,Math.min(1,(u*dx+w*dz)/length2));
        const d2=(u-t*dx)**2+(w-t*dz)**2;
        if(d2>=reach*reach) continue;
        const f=(1-d2/(reach*reach))**2;
        strength=Math.max(strength,f);
        total+=f*(start+t*rise);
        weight+=f;
      }
      return weight ? y+0.64*strength*Math.max(-0.64,Math.min(0.64,total/weight-y)) : y;
    };
  }
  // Through traffic must clear the outer edges of all four stools.
  // Only a diner following the seating animation enters this space.
  function innBox(inn) {
    const {x,z,seat,stool}=innTable;
    return box(inn,seat+stool,seat+stool,x,z);
  }
  // Protect the shafts as one unit. The gap between the two handles
  // is too narrow to use as a lane, even for children.
  function marketBox(pos,cart,scale=1) {
    return cart ? box(pos,0.79*scale,1.14*scale,0,0.47*scale)
      : box(pos,1.04*scale,0.39*scale,0.19*scale,0);
  }
  // Clip a walking segment against an oriented, padded rectangle. A
  // point test alone lets a smoothed or accelerated step cross a rail.
  function crosses(a,b,wall,pad) {
    const x=a.x-wall.x, z=a.z-wall.z, dx=b.x-a.x, dz=b.z-a.z;
    const u=x*wall.c-z*wall.a, w=x*wall.a+z*wall.c;
    const du=dx*wall.c-dz*wall.a, dw=dx*wall.a+dz*wall.c;
    const r=wall.rx+pad, h=wall.rz+pad;
    if ((Math.abs(u)<r && Math.abs(w)<h) || (Math.abs(du)<1e-8 && Math.abs(u)>=r) ||
        (Math.abs(dw)<1e-8 && Math.abs(w)>=h)) return false;
    const x0=(-r-u)/(du||1e-12),x1=(r-u)/(du||1e-12);
    const z0=(-h-w)/(dw||1e-12),z1=(h-w)/(dw||1e-12);
    return Math.max(0,Math.min(x0,x1),Math.min(z0,z1))<Math.min(1,Math.max(x0,x1),Math.max(z0,z1));
  }
  function detour(pos,prev,boxes) {
    if (!prev || pos.horse || Math.abs(pos.x-prev.x)+Math.abs(pos.z-prev.z)<0.003) return;
    const pad=(pos.radius||0.24)-0.015;
    const wall=boxes.find(b=>crosses(prev,pos,b,pad));
    if (!wall) return;
    const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
    const corners=[];
    for (const i of [-1,1]) for (const j of [-1,1]) {
      const u=(wall.rx+pad+0.075)*i, w=(wall.rz+pad+0.075)*j;
      corners.push({x:wall.x+wall.c*u+wall.a*w,z:wall.z-wall.a*u+wall.c*w});
    }
    let best=Infinity, via;
    for (const a of corners) {
      if (dist(prev,a)<0.015 || boxes.some(b=>crosses(prev,a,b,pad))) continue;
      for (const b of corners) {
        if (crosses(a,b,wall,pad) || crosses(b,pos,wall,pad)) continue;
        const score=dist(prev,a)+dist(a,b)+dist(b,pos);
        if (score<best) { best=score; via=a; }
      }
    }
    if (via) { pos.x=via.x; pos.z=via.z; return true; }
  }
  // Fit just the obstructed stretches of a walk to the street as built.
  // The painted road and arrival tick stay fixed. Other pedestrians, carts
  // and horses still get a say on each actual step.
  function footpaths(boxes) {
    const trips=new WeakMap(), cells=new Map();
    const cell=x=>Math.floor(x/3);
    for (const b of boxes) {
      const r=hypot(b.rx,b.rz)+1.6;
      for (let x=cell(b.x-r);x<=cell(b.x+r);x++) for (let z=cell(b.z-r);z<=cell(b.z+r);z++) {
        const key=x*256+z;
        if (!cells.has(key)) cells.set(key,[]);
        cells.get(key).push(b);
      }
    }
    const near=p=>cells.get(cell(p.x)*256+cell(p.z)) || [];
    const inside=(p,b,pad)=>{
      const dx=p.x-b.x, dz=p.z-b.z;
      return Math.abs(dx*b.c-dz*b.a)<b.rx+pad && Math.abs(dx*b.a+dz*b.c)<b.rz+pad;
    };
    const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z);
    // Shortest visible chain of corners around a group of touching
    // obstacles. Going round one box at a time can lead into the next.
    function bypass(start,end,walls,span,margin=0.36) {
      const nodes=[start,end];
      for (const b of walls) for (const i of [-1,1]) for (const j of [-1,1]) {
        const u=(b.rx+margin)*i, w=(b.rz+margin)*j;
        const corner={x:b.x+u*b.c+w*b.a,z:b.z-u*b.a+w*b.c};
        if (distance(start,corner)+distance(corner,end)>span*1.6+0.6 ||
            near(corner).some(q=>inside(corner,q,0.285))) continue;
        nodes.push(corner);
      }
      const costs=nodes.map(()=>Infinity), prev=[], visited=new Set();
      costs[0]=0;
      for (;;) {
        let i=-1;
        for(let j=0;j<nodes.length;j++)
          if (!visited.has(j) && costs[j]<(i<0 ? Infinity : costs[i])) i=j;
        if (i<0) return;
        if (i===1) break;
        visited.add(i);
        for(let j=1;j<nodes.length;j++) {
          if (visited.has(j)) continue;
          const cost=costs[i]+distance(nodes[i],nodes[j]);
          if (cost>=costs[j] || walls.some(b=>crosses(nodes[i],nodes[j],b,0.28))) continue;
          costs[j]=cost;
          prev[j]=i;
        }
      }
      const path=[];
      for (let i=1;i!=null;i=prev[i]) path.unshift({x:nodes[i].x,z:nodes[i].z,at:costs[i]});
      // Cut a small arc across each corner. The chord must leave enough
      // space for a walker, even where a second wall faces the first.
      for (let i=1;i<path.length-1;i++) {
        const a=path[i-1], b=path[i], c=path[i+1];
        const r=Math.min(0.31,(b.at-a.at)*0.42,(c.at-b.at)*0.42);
        const toward=p=>({x:b.x+(p.x-b.x)*r/distance(p,b),z:b.z+(p.z-b.z)*r/distance(p,b)});
        const left=toward(a), right=toward(c);
        if (!walls.some(w=>crosses(left,right,w,0.27))) b.round=r;
      }
      return path;
    }
    function plan(length,pointAt) {
      const count=Math.ceil(length/0.18), step=length/count, samples=[], blocked=[];
      for (let i=0;i<=count;i++) {
        const p=pointAt(i/count);
        samples.push(p);
        if (near(p).some(b=>inside(p,b,0.305))) blocked.push(i);
      }
      const bends=[];
      function fit(lo,hi) {
        const start={x:samples[lo].x,z:samples[lo].z,radius:0.3};
        const end={x:samples[hi].x,z:samples[hi].z,radius:0.3}, span=(hi-lo)*step;
        if (span<0.6) return;
        // A row of garden fronts can extend over many junctions. Keep
        // each search local and join the paths in a gap, or at the same
        // pavement point alongside an uninterrupted boundary.
        if (span>9 || (span>3 && distance(start,end)<span*0.46)) {
          const mid=Math.floor((lo+hi)/2), reach=Math.floor((hi-lo)/4);
          let split=mid;
          for (let j=0;j<=reach;j++) {
            const clear=[mid-j,mid+j].find(i=>[i-1,i,i+1].every(k=>
              !near(samples[k]).some(b=>inside(samples[k],b,0.31))));
            if (clear!=null) { split=clear; break; }
          }
          fit(lo,split);
          fit(split,hi);
          return;
        }
        if (distance(start,end)<span*0.46) return;
        const walls=boxes.filter(b=>distance(start,b)+distance(end,b)<span*1.6+2*hypot(b.rx,b.rz)+1.6);
        // A doorway may sit just inside a table or flower bed's padding.
        // Join its standing point on the pavement rather than abandoning
        // the entire approach to the frame-by-frame collision checks.
        keepClear(start,walls);
        keepClear(end,walls);
        if (walls.some(b=>inside(start,b,0.285) || inside(end,b,0.285)) ||
            distance(start,end)<0.1) return;
        // A narrow opening may have room for a walker but not the extra
        // clearance normally reserved for rounding a corner.
        let path=bypass(start,end,walls,span);
        if (!path || path.at(-1).at>span+0.25) {
          const tight=bypass(start,end,walls,span,0.29);
          if (tight && (!path || tight.at(-1).at+0.18<path.at(-1).at)) path=tight;
        }
        if (path) bends.push({from:lo/count,to:hi/count,path});
      }
      for (let i=0;i<blocked.length;i++) {
        const lo=Math.max(0,blocked[i]-6);
        while(i+1<blocked.length && blocked[i+1]-blocked[i]<=12) i++;
        fit(lo,Math.min(count,blocked[i]+6));
      }
      return bends;
    }
    function guide(p,length,f,other,pointAt) {
      if (length<1) return;
      let trip=trips.get(p);
      if (!trip || trip.depart!==p.depart || trip.to!==p.to || trip.arrive!==p.arrive || trip.other!==other) {
        trip={depart:p.depart,to:p.to,arrive:p.arrive,other,bends:plan(length,pointAt)};
        trips.set(p,trip);
      }
      for (const {from,to,path} of trip.bends) if (f>=from && f<=to) {
        const at=path.at(-1).at*(f-from)/(to-from);
        let i=1;
        while (i<path.length-1 && path[i].at<at) i++;
        const a=path[i-1], b=path[i], k=(at-a.at)/(b.at-a.at);
        const j=at-a.at<a.round ? i-1 : b.at-at<b.round ? i : -1;
        if (j<0) return {x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k,angle:atan2(b.x-a.x,b.z-a.z)};
        const mid=path[j], before=path[j-1], after=path[j+1];
        const r=mid.round, u=(at-mid.at+r)/(2*r);
        const axis=key=>{
          const left=(mid[key]-before[key])/(mid.at-before.at);
          const right=(after[key]-mid[key])/(after.at-mid.at);
          return [mid[key]+r*(right*u*u-left*(1-u)*(1-u)),left*(1-u)+right*u];
        };
        const [x,dx]=axis('x'), [z,dz]=axis('z');
        return {x,z,angle:atan2(dx,dz)};
      }
    }
    // Measure the street at the pair's common position. Ease into single
    // file before either shoulder reaches a hedge, wall or piece of furniture.
    guide.squeeze=p=>{
      let clearance=1.55;
      for (const b of near(p)) {
        const dx=p.x-b.x, dz=p.z-b.z;
        const x=Math.abs(dx*b.c-dz*b.a)-b.rx, z=Math.abs(dx*b.a+dz*b.c)-b.rz;
        if (x<clearance && z<clearance) clearance=Math.min(clearance,hypot(Math.max(x,0),Math.max(z,0)));
      }
      return Math.min(1,(1.55-clearance)/0.77);
    };
    guide.lanes={walls:boxes,edges:new WeakMap()};
    return guide;
  }
  // Sample the usable width perpendicular to a route, including angled
  // walls. Cache the profile for walkers travelling along the same edge.
  const lanesByVillage=new WeakMap();
  function lane(v,a,b,along,offset,lanes) {
    const length=hypot(b.x-a.x,b.z-a.z);
    if (length<1 || along<=0 || along>=length) return offset;
    if (!lanes) {
      lanes=lanesByVillage.get(v);
      if (!lanes || lanes.count!==v.built.length || lanes.plot!==v.project?.id) {
        const walls=v.map.footprints.filter(w=>v.built.includes(w.id) || v.project?.id===w.id);
        lanes={count:v.built.length,plot:v.project?.id,walls,edges:new WeakMap()};
        lanesByVillage.set(v,lanes);
      }
    }
    let from=lanes.edges.get(a);
    if (!from) lanes.edges.set(a,from=new WeakMap());
    let profile=from.get(b);
    if (profile===undefined) {
      const road=strip(a,b,0.96);
      const nearby=lanes.walls.filter(w=>overlaps(road,w,0.08));
      profile=nearby.length?clearance(a,b,road,length,nearby):null;
      from.set(b,profile);
    }
    if (!profile) return offset;
    const at=along/profile.step, i=Math.min(Math.floor(at),profile.low.length-2);
    const value=line=>line[i]+(line[i+1]-line[i])*(at-i);
    const low=value(profile.low), high=value(profile.high);
    // Both directions keep left. Borrow some of the unused half when a
    // wall crowds the other side, and file through when only one fits.
    const aim=Math.min(high,Math.max(low+0.51,offset));
    const blend=Math.min(1,along/0.62,(length-along)/0.62);
    return offset+(aim-offset)*blend;
  }
  function clearance(a,b,road,length,walls) {
    const count=Math.ceil(length/0.09), step=length/count;
    const low=new Float32Array(count+1).fill(-0.89);
    const high=new Float32Array(count+1).fill(0.89);
    for (let i=0;i<=count;i++) {
      const x=a.x+(b.x-a.x)*i/count, z=a.z+(b.z-a.z)*i/count;
      for (const wall of walls) {
        let left=-Infinity,right=Infinity;
        function clip(center,rate,extent) {
          if (Math.abs(rate)<1e-8) return Math.abs(center)<=extent;
          const u=(-extent-center)/rate, w=(extent-center)/rate;
          left=Math.max(left,Math.min(u,w));
          right=Math.min(right,Math.max(u,w));
          return left<=right;
        }
        const dx=x-wall.x,dz=z-wall.z;
        if (!clip(dx*wall.c-dz*wall.a,road.c*wall.c+road.a*wall.a,wall.rx+0.286) ||
            !clip(dx*wall.a+dz*wall.c,road.c*wall.a-road.a*wall.c,wall.rz+0.286)) continue;
        if (left+right>=0) high[i]=Math.min(high[i],left);
        else low[i]=Math.max(low[i],right);
      }
      if (high[i]<low[i]) {
        // The centre line itself is obstructed. Leave the final clearance
        // to the ordinary obstacle solver instead of crossing the plot.
        low[i]=-0.89; high[i]=0.89;
      }
    }
    // Ease towards a corner before arriving there, then ease back out.
    for(const sign of [1,-1]) for(let j=1;j<=count;j++) {
      const i=sign>0?j:count-j;
      low[i]=Math.max(low[i],low[i-sign]-step*0.58);
      high[i]=Math.min(high[i],high[i-sign]+step*0.58);
    }
    return {step,low,high};
  }
  function keepClear(p, boxes) {
    for (const b of boxes) {
      const dx=p.x-b.x, dz=p.z-b.z;
      if (Math.abs(dx)>4 || Math.abs(dz)>4) continue;
      const u=dx*b.c-dz*b.a, w=dx*b.a+dz*b.c, pad=p.radius || 0.24;
      const h=b.rx+pad-Math.abs(u), k=b.rz+pad-Math.abs(w);
      if (h<=0 || k<=0) continue;
      const du=h<k ? Math.sign(u || 1)*h : 0;
      const dw=h<k ? 0 : Math.sign(w || 1)*k;
      p.x+=du*b.c+dw*b.a;
      p.z+=dw*b.c-du*b.a;
    }
  }
  // The horse needs more room than a walker. Reserve full plots (including
  // future construction) so a return trip is still safe after the town grows.
  const trails = new WeakMap();
  function bridleways(map) {
    if (trails.has(map)) return trails.get(map);
    const obstacles = [...map.footprints];
    const sizes = {
      Field:[2.91,2.64], Pasture:[1.62,1], Graveyard:[2.4,2.23],
      Stables:[2.07,1.51], Church:[1.52,1.93], Landmark:[1.16,1.16],
      'Market green':[3.55,3.56],
    };
    for (const s of map.sites) {
      if (sizes[s.type]) obstacles.push(box(s,...sizes[s.type]));
      if (s.type==='Cottage') obstacles.push(box(s,1.56,1.47,0,-0.3));
      if (s.type==='The Stag Inn') obstacles.push(box(s,0.89,0.89,innTable.x,innTable.z));
      if (s.type==='Bakehouse') obstacles.push(box(s,0.55,0.55,-1.21,0.41));
      if (s.type==='Brewhouse') obstacles.push(box(s,0.51,0.59,0.77,1.61));
      if (s.id===map.school) obstacles.push(box(s,3.23,2.46,1.66,1));
      if (s.type==='Landmark') obstacles.push(box(map.points[s.door],1,0.74));
    }
    // The flock grazes beyond the pasture and the brewery.
    obstacles.push(box({x:10.83,z:-10.49},3.96,3.14));
    const clear = (x,z) => map.river(x,z)>0.56 && !obstacles.some(b=>{
      const dx=x-b.x, dz=z-b.z;
      return Math.abs(dx*b.c-dz*b.a)<b.rx+0.87 && Math.abs(dx*b.a+dz*b.c)<b.rz+0.87;
    });

    // Flood once from the stable. Keep predecessors for every reachable
    // gate, then remove intermediate bends with a clear line of sight.
    const width=111, height=129, prev=new Int32Array(width*height).fill(-1);
    const point=i=>({x:(i%width-24)*0.4,z:(Math.floor(i/width)-68)*0.4});
    const stable=map.sites[map.stables];
    const gate=map.points[stable.door];
    const park={x:stable.x+1.18,z:stable.z-0.51};
    let start, nearest=Infinity;
    for (let i=width;i<prev.length-width;i++) {
      if (i%width===0 || i%width===width-1) continue;
      const {x,z}=point(i);
      if (!clear(x,z)) continue;
      prev[i]=-2;
      const d=(park.x-x)**2+(gate.z-z)**2;
      if (d<nearest) { start=i; nearest=d; }
    }
    const queue=[start];
    prev[start]=start;
    for (let i=0;i<queue.length;i++) {
      const a=queue[i];
      for (const b of [a-1,a+1,a-width,a+width]) {
        if (prev[b]!==-2) continue;
        prev[b]=a;
        queue.push(b);
      }
    }
    function visible(a,b) {
      const n=Math.ceil(hypot(b.x-a.x,b.z-a.z)/0.12);
      for (let i=1;i<n;i++)
        if (!clear(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n)) return false;
      return true;
    }
    // Ease the reins around bends. Try successively tighter curves when
    // a wall is close, retaining the original corner if none fits.
    function roundBends(nodes) {
      const path=[nodes[0]];
      for (let i=1;i<nodes.length-1;i++) {
        const a=nodes[i-1], b=nodes[i], c=nodes[i+1];
        const before=hypot(a.x-b.x,a.z-b.z), after=hypot(c.x-b.x,c.z-b.z);
        let curve=[b];
        for (let r=Math.min(1.28,0.44*before,0.44*after);r>0.08;r*=0.5) {
          const arc=Array.from({length:9},(_,j)=>{
            const u=r*(1-j/8)**2/before, w=r*(j/8)**2/after;
            return {x:b.x+(a.x-b.x)*u+(c.x-b.x)*w,z:b.z+(a.z-b.z)*u+(c.z-b.z)*w};
          });
          if (arc.every((p,j)=>clear(p.x,p.z) && (!j || visible(arc[j-1],p)))) {
            curve=arc;
            break;
          }
        }
        path.push(...curve);
      }
      path.push(nodes.at(-1));
      return path;
    }
    // The flood fill stays outside the stable. The last few steps
    // through its open east bay are reserved for the saddle horse.
    const routes=new Map();
    for (const s of map.sites) {
      if (!['Field','Pasture','Brewhouse','Landmark'].includes(s.type)) continue;
      const door=map.points[s.door];
      let end, best=2.75**2;
      for (const i of queue) {
        const {x,z}=point(i), d=(x-door.x)**2+(z-door.z)**2;
        if (d<best) { best=d; end=i; }
      }
      if (end==null || end===start) continue;
      const chain=[];
      for (let i=end;i!==start;i=prev[i]) chain.push(point(i));
      chain.reverse();
      const nodes=[point(start)];
      for (let i=0;i<chain.length;) {
        const a=nodes.at(-1);
        let j=chain.length-1;
        while (j>i && !visible(a,chain[j])) j--;
        const b=chain[j];
        nodes.push(b);
        i=j+1;
      }
      const path=roundBends(nodes);
      path.unshift(park);
      const length=path.reduce((d,b,i)=>i ? d+hypot(b.x-path[i-1].x,b.z-path[i-1].z) : 0,0);
      routes.set(s.id,{out:{path,length},back:{path:[...path].reverse(),length}});
    }
    const walls=obstacles.filter(b=>b.id!==map.stables);
    walls.push(box(stable,1.26,1.51,0.79),...map.rails.filter(b=>b.id===map.stables));
    const result={routes,park,obstacles:walls};
    trails.set(map,result);
    return result;
  }
  // The planner reserves every plot, but only paths connecting occupied
  // sites (including foundations) should be worn into the grass.
  function openRoads(map,ids) {
    const indices=new Map(map.points.map((p,i)=>[p,i]));
    const key=(a,b)=>Math.min(a,b)*map.points.length+Math.max(a,b);
    const used=new Set();
    // A wayside is a stopping point on the walking network. It never
    // commissions a road to a plot that hasn't been built yet.
    const destinations=ids.filter(id=>map.sites[id].type!=='Wayside');
    for (const a of destinations) for (const b of destinations) if (a<b) {
      const path=map.routes[a][b].path;
      for(let i=1;i<path.length;i++) used.add(key(indices.get(path[i-1]),indices.get(path[i])));
    }
    return map.edges.map(([a,b])=>used.has(key(a,b)));
  }
  function make(seed, kind, revision = 5) {
    const roll = random(seed),
      jitter = (v) => (2 * roll() - 1) * v;
    const pick = (a) => a[Math.floor(roll() * a.length)];
    const original = seed === firstSeed && !kind;
    const name = original ? 'Hearthvale' : pick(names) + pick(endings);
    const phase = jitter(1.6),
      bend = jitter(0.12);
    const high = kind === 1,
      coast = kind === 2;
    // Keep the first view and previous saves stable. Use an independent
    // stream for the street plan, meanders and topography.
    const design = random(Math.imul(seed ^ 921, 18687) ^ (kind * 4189));
    const varied = revision >= 1 && !original;
    const fresh = revision >= 2 && !original;
    const evolving=revision>=3 && !original;
    const settle=random(Math.imul(seed^39073,2654435761)^Math.imul(kind+1,41593));
    const district=evolving ? Math.floor(settle()*4) : 0;
    // Each break cuts the rim AFTER the numbered junction. Every
    // resulting arm has a route to market via one of the listed spokes.
    const forms=[
      ['Crossroads',[0,3,6,9],[1,4,7,10],'east'],
      ['Riverside street',[0,6],[3,9],'north'],
      ['Bridge road',[3,9],[0,6],'east'],
      ['Three forks',[0,3,9],[1,5,10],'north'],
      ['Horseshoe',[6,9],[2],'south'],
      ['Parish lanes',[0,6,9],[2,7,10],'south'],
      ['Market crescent',[0,3,6],[1,4,8],'north'],
      ['East end',[3,6],[1,4],'east'],
    ];
    const shape=revision>=5 && !original
      ? forms[Math.floor(settle()*forms.length)]
      : null;
    const terrain = random(Math.imul(seed ^ 7631, 901243) ^ Math.imul(kind + 7, 25731));
    const alternate = fresh && terrain() < 0.53;
    const shore = fresh ? Math.floor(terrain() * 4) : 0;
    const entry = fresh ? terrain() * 1.86 - 0.91 + (terrain() < 0.48 ? PI : 0) : -0.42;
    const waterside = (coast
      ? ['Sandy shore', 'Sheltered bay', 'Tidal islands', 'Headland']
      : ['Meander', 'Broadwater', 'Water meadows', 'Braided river'])[shore];
    const bay = terrain() * 17 - 8.5;
    const island = (terrain() < 0.5 ? 1 : -1) * (6.8 + terrain() * 3);
    const slant = (terrain() - 0.5) * 0.27;
    const bump = (z, mid, scale) => 1 / (1 + ((z - mid) / scale) ** 2);
    const plan = varied ? Math.floor(design() * 3) : 0;
    const pattern = (alternate
      ? ['Oval green', 'Crescent lanes', 'Stepped street']
      : ['Market ring', 'Riverside rows', 'Long street'])[plan];
    const creek =
      plan === 1 ? (x) => -8.35 - 0.21 * sin(x * 0.8 + phase) - Math.max(0, x - 5.8) * 0.31 : null;
    const branch = varied && !coast && (plan === 2 || shore === 3);
    const flow = varied ? 0.56 + 0.77 * design() : 1;
    const bankShift = (z) => {
      if (!fresh) return 0;
      const curve = shore === 1 ? 3.72 * bump(z, bay, 5.1) - 3.2 :
        shore === 3 ? -4.1 * bump(z, bay, 4.3) : 1.35 * sin(z * 0.39 + phase);
      // Keep a straight landing at the bridge and fishing platform.
      return curve * Math.min(1, Math.max(0, (Math.abs(z) - 3) / 4)) + slant * z;
    };
    const bank = (z) =>
      Math.min(
        -9.68 - Math.max(0, Math.abs(z) - 10) * 0.29,
        -11.5 +
          (varied ? 1.95 : 1.32) * sin(z * 0.27 + phase) +
          z * (0.1 + bend) +
          (coast ? 0.65 * sin(z * 0.54) : 0) + bankShift(z),
      );
    const width = (z) => coast ? 95 : (high ? 3.7 : 5.1) * flow +
      0.65 * cos(z * 0.42 + phase) + (shore === 1 ? 5.5 * bump(z, bay, 4.7) : 0);
    const river = (x, z) => {
      const near = bank(z),
        far = near - width(z);
      let d = Math.max(x - near, far - x);
      if (creek && x >= near - 1.2) d = Math.min(d, Math.abs(z - creek(x)) - 0.86);
      if (branch && z < -1) {
        // A split in the current forms a wooded island above the bridge.
        const split = Math.min(1, (-1 - z) * 0.21);
        const bend = split * (3.7 + 1.45 * sin(z * 0.39 + phase));
        d = Math.min(d, Math.abs(x - far + bend - 0.84) - 1.38);
      }
      if (coast && x < -25) {
        // A broken outer headland gives the bay a visible waterline even
        // when the true horizon is above the top of the camera frame.
        const u=z+4*sin(phase);
        d=Math.max(d,4.2-hypot((x+35+sin(u*0.37))*1.18,(u-9)*0.38),
          2.65-hypot(x+31.5,(u+12)*0.52), 2-hypot(x+39,(u+3)*0.69));
      }
      if (coast && (shore === 2 || shore === 3)) {
        // A pair of offshore islets, beyond the end of the pier.
        d = Math.max(d, 2.7 - hypot((x + 18.5) * 1.17, (z - island) * 0.69),
          1.51 - hypot(x + 22.3, z - island * 0.52));
      }
      if (!coast && shore === 2) {
        // Floodplain pools on the far bank, well clear of the road.
        d = Math.min(d, hypot((x + 19) * 0.67, z - island) - 2.85);
      }
      return d;
    };
    const shelf = design() < 0.5 ? -1 : 1;
    const lift = varied ? (high ? 1.95 : 1.03) * (0.6 + design() * 0.7) : 0;
    const hillX = fresh ? terrain() * 13 - 6.5 : -3.8;
    const hillZ = fresh ? shelf * (4 + terrain() * 4) : -6.3;
    const east=shape?.[3]==='east', south=shape?.[3]==='south';
    const reliefAt = (x, z) => {
      const d = hypot(x, z),
        r = river(x, z);
      // Leave room for the southern parish, the northern street and the
      // eastern farms. The steeper foothills start beyond those lanes.
      const beyondFields = Math.max(0, Math.min(
        Math.max(-10-x, x-25, -16-z, z-21.5),
        Math.max(-5-x, x-29, -26-z, z+14),
        Math.max(15-x, x-34, -9-z, z-(east?23:9)),
        south ? Math.max(1-x, x-21, 17-z, z-33) : Infinity,
      ));
      const hills = Math.min(Math.max(0, d - 17), beyondFields);
      const knoll = Math.max(0, 1 - ((x - hillX) ** 2 + (z - hillZ) ** 2) / 25);
      const relief =
        sin(x * 0.31 + phase) * cos(z * 0.24) +
        0.55 * cos(z * 0.51 + x * 0.22) +
        0.45 * sin(x * 0.69 - z * 0.33);
      const land =
        0.62 +
        knoll * knoll * 0.86 +
        relief * 0.14 +
        lift * Math.min(1, Math.max(0, (shelf * z - 2) / 8)) +
        (high && varied ? Math.max(0, Math.min(1, (d - 9) / 12)) * (1.1 + 0.19 * relief) : 0) +
        Math.min(hills * 0.126, 1.5) * (high ? 2.1 : 1) * (1.35 + 0.72 * relief) +
        Math.min(1, Math.max(0, (hills - 2) * 0.07)) *
          (high ? 6 : 2.4) *
          (1 + sin(z * 0.14 + phase) * cos(x * 0.19));
      if (coast && x < -25) return -0.48+(0.82+Math.max(0,r)*(0.38+relief*0.12))*
        Math.min(1,Math.max(0,(r+1)*0.55));
      const lowBank = Math.min(1, Math.max(0, (r - 1.4) / 3));
      if (high && varied && x < bank(z) - width(z)) {
        const quarry = sites[wild];
        const slope = Math.min(1, Math.max(0, (hypot(x - quarry.x, z - quarry.z) - 2.6) / 2.9));
        return 0.66 + (land - 0.66) * slope * lowBank;
      }
      return -0.5 + (1.16 + (land - 0.66) * lowBank) * Math.min(1, Math.max(0, (r + 0.92) / 2.05));
    };
    const points = [],
      edges = [],
      sites = [];
    // Neighbouring plot IDs produce correlated first draws. Deal each
    // street a shuffled set of designs without changing the terrain stream.
    const designRoll = random(Math.imul(seed ^ (kind + 17), 31847));
    const styles = Array.from({ length: 18 }, (_, i) => i);
    function houseStyle() {
      if (!styles.length) styles.push(...Array.from({length:18},(_,i)=>i));
      return styles.splice(Math.floor(designRoll() * styles.length), 1)[0];
    }
    function node(x, z, from) {
      const id = points.length;
      points.push({ x, z });
      if (from != null) edges.push([from, id]);
      return id;
    }
    function plot(type, x, z, near, required = 0, angle = 0) {
      const id = sites.length;
      const front = type === 'Field' ? 2.65 : 1.8;
      const door = near == null ? 0 : node(x + sin(angle) * front, z + cos(angle) * front, near);
      const label =
        type === 'Cottage'
          ? [
              'Rose',
              'Wren',
              'Ivy',
              'Birch',
              'Pear',
              'Hare',
              'Acorn',
              'Dove',
              'Honey',
              'Beech',
              'Plum',
              'Mallow',
              'Fern',
              'Oak','Briar','Yew','Pippin','Hazel','Crabapple','Clover',
              'Larch','Downs','Sloe','Robin','Thorn',
            ][sites.filter((s) => s.type === type).length] + ' Cottage'
          : type === 'Field'
            ? ['West', 'North', 'East', 'South', 'Lower', 'Upper', 'Far','Orchard','Hollow'][
                sites.filter((s) => s.type === type).length
              ] + ' Field'
            : type;
      sites.push({ id, type, label, x, z, angle, door, required });
      if (type === 'Cottage') sites[id].style = houseStyle();
    }
    node(0, 0);
    plot('Market green', 0, 0, null);
    const ring = [];
    const layout = random(fresh ? Math.imul(seed ^ 715, 129783) : seed ^ 715);
    const special = original
      ? [1, 10]
      : [
          [2, 8],
          [4, 1],
          [7, 2],
          [10, 5],
        ][Math.floor(layout() * 4)];
    const places = [1, 2, 4, 5, 7, 8, 10, 11];
    const drawPlot = () => places.splice(Math.floor(terrain() * places.length), 1)[0];
    const [inn, oven, mill] = fresh ? [drawPlot(), drawPlot(), drawPlot()] : [...special, 11];
    const turn = original || plan ? 0 : (layout() - 0.5) * 0.25;
    // Indexing by the same twelve junctions keeps routes and building IDs
    // independent of whether this is a green or a pair of facing streets.
    const rowX = [0, 2.15, 6.35, 6.35, 6.35, 2.15, 0, -2.15, -6.35, -6.35, -6.35, -2.15];
    const rowZ = [-3.55, -3.55, -3.55, 0, 3.55, 3.55, 3.55, 3.55, 3.55, 0, -3.55, -3.55];
    const shift = plan ? (design() - 0.5) * 0.82 : 0;
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6 + turn + ((i % 3) - 1) * 0.041 + jitter(0.027),
        r = 4.99 + jitter(0.34);
      const x = sin(a) * (alternate && !plan ? 1.087 : 1),
        z = -cos(a) * (alternate && !plan ? 0.843 : 1);
      const slot = plan === 2 ? (i + 9) % 12 : i;
      const sx = rowX[slot],
        sz = rowZ[slot] + shift + (!alternate ? 0 : plan === 1
          ? 1.27 * (sx / 6.35) ** 2 - 0.21 : 0.168 * sx);
      const u = plan === 1 ? sx : plan === 2 ? -sz : x * r;
      const w = plan === 1 ? sz : plan === 2 ? sx : z * r;
      const n = node(u, w, i % 3 ? null : 0);
      if (i) edges.push([n, ring[i - 1]]);
      ring.push(n);
      if (i % 3) {
        const radius = r + 2.72 + jitter(0.19);
        const t =
          i === inn
            ? 'The Stag Inn'
            : i === oven
              ? 'Bakehouse'
              : i === mill
                ? 'Windmill'
                : 'Cottage';
        if (plan) {
          const sign = Math.sign(rowZ[slot]),
            setback = sign * (2.58 + design() * 0.52);
          const face = plan === 1 ? (sign < 0 ? 0 : PI) : (sign * PI) / 2;
          plot(
            t,
            u + (plan === 1 ? jitter(0.23) : -setback),
            w + (plan === 2 ? jitter(0.23) : setback),
            n,
            0,
            face + jitter(0.12),
          );
        } else plot(t, x * radius, z * radius, n, 0, atan2(-x, -z) + jitter(0.15));
      }
    }
    edges.push([ring[11], ring[0]]);
    // Streets grow out from the green. A plot faces its street, including on
    // the far side of a bend. All walks end outside the front door.
    const fieldSide=new Map();
    let southernLane, northernLane, eastEnd;
    for (const [spoke, rows] of [
      [
        3,
        [
          ['Cottage', 0, 'Smithy', 25],
          ['Field', 0, 'Field', 31],
        ],
      ],
      [
        0,
        [
          ['Weaver', 31, 'Cottage', 23],
          ['Field', 0, 'Field', 33],
        ],
      ],
      [
        6,
        [
          ['Cottage', 0, 'Cottage', 27],
          ['Field', 0, 'Cottage', 34],
        ],
      ],
    ]) {
      const a = (spoke * PI) / 6 + turn + (plan ? 0 : jitter(0.105)),
        x = sin(a),
        z = -cos(a);
      let near = ring[spoke];
      for (const [i, row] of rows.entries()) {
        const r =
          (i ? 15.8 : 10.76) + jitter(0.32) + (plan ? (creek && spoke === 0 ? 1.5 : design() * 1.5) : 0);
        const kink = plan && i ? (design() - 0.5) * 2.4 : 0;
        const px = x * r + z * kink,
          pz = z * r - x * kink;
        near = node(px, pz, near);
        if (spoke===6) southernLane=near;
        if (spoke===0) northernLane=near;
        if (spoke===3) eastEnd=near;
        for (const side of [-1, 1]) {
          const [t, req] = row.slice(side < 0 ? 0 : 2);
          if (t==='Field') fieldSide.set(sites.length,spoke===3 || spoke===0 ? -side : side);
          const w = (t === 'Field' ? 3.45 : 2.5) + jitter(0.2);
          plot(
            t,
            px + side * z * w,
            pz - side * x * w,
            near,
            req,
            atan2(-side * z, side * x) + jitter(0.09),
          );
        }
      }
    }
    const bz = 0.85 + jitter(0.44),
      bx = bank(bz) + 1.35;
    const approach = node(-7.75, bz * 0.56, ring[9]),
      pier = node(bx, bz, approach);
    const end = coast ? bx - 4 : bank(bz) - width(bz) - 1.43;
    const middle = (end + bx) / 2;
    const landing = coast ? pier : node(middle, bz, pier);
    const far = node(end, bz, landing);
    if (high && varied) plot('Quarry', end - 1.65, bz, null, 0, PI / 2);
    else plot(coast ? 'Fishing pier' : 'Woodland', end, bz, null);
    sites.at(-1).door = far;
    const wild = sites.length - 1,
      yard = sites.length;
    // Append plots so earlier saves keep exactly the same building numbers.
    plot('Graveyard', 9, 9, null);
    const fork = node(
      plan === 1 ? 4.24 : plan === 2 ? 3.55 - shift : 3.6,
      plan === 1 ? 3.55 + shift : plan === 2 ? 4.24 : 3.6,
      ring[4],
    );
    edges.push([fork, ring[5]]);
    const laneEnd = plan === 1 ? node(4.24, 7.35, fork) : plan === 2 ? node(7.35, 4.24, fork) : fork;
    const junctionWest=node(5.86,7.05,laneEnd);
    const gate = node(churchyard.aisle,7.05,junctionWest);
    sites[yard].door = gate;
    const gravePlots=[], aisles=new Set();
    function layRows(site,required) {
      const {aisle,first,spacing,row,offset}=churchyard;
      for (let i=0;i<3;i++) {
        const z=site.z-1.28+row*i;
        const lane=node(aisle,z+offset,site.door);
        aisles.add(lane);
        for (let col=0;col<4;col++) {
          const x=first+col*spacing;
          gravePlots.push(sites.length);
          plot('Grave',x,z,null,required);
          sites.at(-1).door=node(x,z+offset,lane);
          aisles.add(sites.at(-1).door);
        }
      }
    }
    layRows(sites[yard],0);
    if (!coast) {
      plot('Fishing pier', middle, bz + 1.35, null);
      sites.at(-1).door = node(middle, bz + 1.35, landing);
    }
    const fishing = coast ? wild : sites.length - 1;
    // Keep new trades at the end, including on coasts with no extra pier.
    const junction = node(8.58, 0, ring[3]);
    const approachLane = node(8.58, -3.35, junction);
    const lane = node(9.79, -5.05, approachLane);
    plot('Brewhouse', 9.62, -7.19, lane, 24, 0.1);
    const meadow = node(11.45, -4.83, lane);
    // Leave room for both walking lanes on the turn back from the
    // eastern landmark. The old pasture rail crossed the path here,
    // trapping pedestrians against the corner of the field.
    plot('Pasture', 12.15, -8.86, meadow, 26, -0.14);
    // Move the junction and both gateposts with each field. Offsetting
    // a field alone leaves a diagonal public path across the crop rows.
    for (const s of sites.filter(s=>s.type==='Field')) {
      const spur=edges.find(([,b])=>b===s.door);
      const lane=spur[0];
      const centre=points[lane];
      const east=lane===eastEnd;
      const sign=fieldSide.get(s.id);
      if (east) {
        Object.assign(centre,{x:16.72,z:0});
        Object.assign(s,{x:16.72,z:sign*3.54,angle:sign>0 ? PI : 0});
      } else {
        const north=lane===northernLane;
        Object.assign(centre,{x:north ? 0.36 : 0,z:north ? -15.45 : 15.78});
        Object.assign(s,{x:centre.x+sign*3.64,z:centre.z,angle:-sign*PI/2});
      }
      Object.assign(points[s.door],{x:s.x+2.65*sin(s.angle),z:s.z+2.65*cos(s.angle)});
    }
    for (const [lane,x,z] of [[eastEnd,12.83,0],[northernLane,0.36,-11.94],[southernLane,0,12.07]]) {
      const link=edges.find(([,b])=>b===lane);
      link[0]=node(x,z,link[0]);
    }
    const easternLane = node(11.84, 6.17, node(8.58,5.46,junction));
    const stableGate = node(14.28, 7.16, easternLane);
    const stables = sites.length;
    plot('Stables', 14.42, 9.69, stableGate, 28, Math.PI);
    const trail = node(17.38, 7.16, stableGate);
    const stile = node(16.91, 11.65, trail);
    const walks = [];
    for (const [x,z,near,angle] of [[14.25,14.15,stile,Math.PI],[16.6,-8.86,node(13.02,-7.04,meadow),-0.29]]) {
      const i = walks.length;
      walks.push(sites.length);
      plot('Landmark',x,z,near,0,angle);
      sites.at(-1).label = ['The old oak','Standing stones','The abbey ruins','The wishing well'][(kind+seed+2*i)%4];
    }
    const chapelPath = node(5.86,11.96,junctionWest);
    const church = sites.length;
    plot('Church',9.31,14,chapelPath,0,Math.PI);
    sites[church].label = 'St Anne’s';
    // Append the churchyard extension without renumbering older plots.
    const annex=sites.length;
    plot('Graveyard',9,18.76,null,999);
    sites[annex].label='South churchyard';
    sites[annex].door=node(churchyard.aisle,16.81,node(5.86,16.81,chapelPath));
    layRows(sites[annex],999);
    // A pair of narrow tenements on a single level plot. Each one
    // has its own front door, building history and construction date.
    const rowEnd=node(16.92,16.57,stile);
    const terracePlots=[];
    for (let i=0;i<2;i++) {
      const x=15.52-2.5*i;
      terracePlots.push(sites.length);
      plot('Cottage',x,18.67,node(x,16.57,rowEnd),[35,38][i],PI);
      Object.assign(sites.at(-1), {terrace:i+1, earliest:[24,62][i]});
    }
    // Reserve public lanes and bridge aprons first. Fit plots to the
    // nearest dry patch with a clear path back to its original junction.
    const footprints = [], reserved = [box(sites[annex],2.38,2.21),box(sites[yard],2.38,2.21),box(sites[stables],2.13,1.86),
      box(sites[church],1.55,1.98),box(sites[0],2.93,3.11)];
    // Gateposts and coping extend past the cemetery walls. Unlike soft
    // setbacks beside lanes, never trade away space inside the enclosure.
    const yards=[yard,annex].map(id=>box(sites[id],2.53,2.36));
    const bridgeLandings = [box({x:bx-0.8,z:bz},1.37,1.09)];
    if (creek) bridgeLandings.push(box({x:0,z:creek(0)},1.07,2.45));
    reserved.push(...bridgeLandings);
    const crofts=sites.filter(s=>s.type==='Field').map(s=>box(s,2.92,2.65));
    reserved.push(...crofts);
    for (const s of sites) {
      if (s.type === 'Pasture') reserved.push(box(s,1.59,0.91));
    }
    for (const id of terracePlots) {
      const wall=box(sites[id],1.23,1);
      footprints.push(wall); reserved.push(wall);
    }
    const lots = sites.filter(s=>!s.terrace && ['Cottage','The Stag Inn','Bakehouse','Windmill','Smithy','Brewhouse','Weaver'].includes(s.type));
    const doors = new Set(lots.map(s=>s.door));
    const roads = edges.filter(([,b])=>!doors.has(b)).map(([a,b])=>strip(points[a],points[b],0.48));
    const order = s => s.type === 'Brewhouse' ? 0 : s.type === 'The Stag Inn' ? 1 : 2;
    for (const s of lots.sort((a,b)=>order(a)-order(b))) {
      const {w,d}=dimensions(s,random(seed+s.id*7887));
      const [rx,rz]=s.type==='Windmill' ? [0.98,0.96] : s.type==='Smithy' ? [1.48,1.13] : [w/2,d/2];
      const branchEdge=edges.find(([,end])=>end===s.door);
      let near=points[branchEdge[0]];
      const ox=s.x, oz=s.z, door=points[s.door];
      for (let i=0;i<2100;i++) {
        // If the original block is full, front the cottage onto the
        // southern extension beyond the fields instead of clipping a wall.
        if (i===1800) {
          branchEdge[0]=node(0,20.48,southernLane);
          near=points[branchEdge[0]];
        }
        const tight = i >= 95;
        const radius= (tight ? 0.19 : 0.21)*Math.sqrt(tight ? i-95 : i);
        const here={...s,x:ox+radius*cos(i*2.4),z:oz+radius*sin(i*2.4)};
        if (i>=1800) {
          const r=3.1+(i-1800)*0.022;
          here.x=near.x+r*sin(i*2.4); here.z=near.z+Math.abs(r*cos(i*2.4));
        }
        if (i>210) here.angle = atan2(near.x-here.x,near.z-here.z);
        if (here.x>2 && here.z>2) {
          const roof=box(here,Math.max(rx+0.34,1.62),Math.max(rz+0.43,1.78));
          if (yards.some(b=>overlaps(roof,b) ||
              (s.type==='The Stag Inn' && overlaps(box(here,0.93,0.94,1.02,2),b)))) continue;
        }
        const pad=box(here,tight ? rx : s.type==='Bakehouse'?1.8:rx+0.22,rz+(tight?0:0.15));
        if (bridgeLandings.some(b=>overlaps(pad,b)) || reserved.some(b=>overlaps(pad,b,tight ? -0.12 : 0)) || roads.some(b=>overlaps(pad,b,tight ? -0.21 : 0))) continue;
        if (s.type==='The Stag Inn' && reserved.some(b=>overlaps(box(here,0.87,0.85,1.02,2),b)) && !tight) continue;
        const end=box(here,0,0,0,1.8);
        if (creek && (near.z-creek(near.x))*(here.z-creek(here.x))<0) continue;
        if ([0.25,0.5,0.75,1].some(f=>river(near.x+(end.x-near.x)*f,near.z+(end.z-near.z)*f)<0.1)) continue;
        const spur=strip(near,end,0.29);
        if (crofts.some(b=>overlaps(spur,b))) continue;
        if (overlaps(spur,box(here,rx,rz),tight ? -0.05 : 0.18) || footprints.some(b=>overlaps(spur,b,tight ? -0.07 : 0))) continue;
        // A narrow creek can pass through the middle with all four corners dry.
        if ([0,1,-1].some(k=>[0,1,-1].some(j=>{
          const p=box(here,0,0,k*rx,j*rz);
          return river(p.x,p.z)<(tight ? -0.03 : 0.16);
        }))) continue;
        s.angle=here.angle; s.x=here.x; s.z=here.z; door.x=end.x; door.z=end.z;
        break;
      }
      const walls=box(s,rx,rz);
      footprints.push(walls);
      reserved.push(box(s,rx+0.22,rz+0.15));
      if (s.type==='The Stag Inn') reserved.push(box(s,0.84,0.83,1.02,2));
      roads.push(strip(near,door,0.32));
    }
    // Reserve a gently rising high street beyond the northern fields.
    // Append every plot so a share from a seven-house village still loads.
    const outskirts=sites.length;
    const northEnd=node(0.36,-21.32,northernLane);
    // A long hillside sweep, a shallow hollow, a dogleg or a lane
    // following the contour. Keep the southern row north of the fields.
    const curve=(i)=>!evolving ? 0 : [
      0.095*i*i, 3.2*sin(PI*i/7), Math.max(0,i-3)*1.24,
      1.15*(1-cos(1.02*i)),
    ][district];
    // A second cluster may grow beside the outer farms or below
    // the churchyard. Its approach, doorways, gardens and jobs all
    // use the same street as the residents who live there.
    const separate=east || south;
    let street=east ? node(29.55,7.16,trail) : south ? node(5.86,27.1,
      edges.find(([,b])=>b===sites[annex].door)[0]) : northEnd;
    let cottages=0;
    for(let i=0;i<8;i++) {
      const branch=separate && i<3, j=separate ? i-3 : i;
      if (separate && i===3) street=northEnd;
      const x=branch ? east ? 29.55+0.27*i : 9.3+3.85*i : (separate?8.4:2.28)+j*3.54;
      const z=branch ? east ? 10.82+3.86*i : 27.1+0.32*i : -21.32-curve(j);
      street=node(x,z,street);
      for (const side of i===0 ? [-1] : [-1,1]) {
        const inn=i===3 && side<0, bakery=i===4 && side>0;
        const type=inn?'The Stag Inn':bakery?'Bakehouse':'Cottage';
        const req=inn?54:bakery?64:43+cottages*4;
        const setback=evolving ? settle()*0.66 : 0;
        const spacing=side*(2.96+jitter(0.18)+setback);
        if (branch && east) plot(type,x+spacing,z,street,req,-side*PI/2);
        else plot(type,x,z+spacing,street,req,side===1?PI:0);
        const s=sites.at(-1);
        if (inn) s.label='The White Hart';
        else if (bakery) s.label='North Bakehouse';
        else cottages++;
        s.earliest=65+cottages*4;
        const {w,d}=dimensions(s,random(seed+s.id*7887));
        footprints.push(box(s,w/2,d/2));
      }
    }
    if (evolving) {
      // Hand out the original building thresholds in a different spatial
      // order. A scattered settlement can fill a gap on the green later.
      const focus=[[0,0],[0,-15],[10,0],[1,13]][district];
      const cottages=sites.filter(s=>s.type==='Cottage' && !s.terrace && s.id<=outskirts+2);
      const dates=cottages.map(s=>[s.required,s.earliest]).sort((a,b)=>a[0]-b[0]);
      if (revision>=4) {
        const households=4+Math.floor(random(Math.imul(seed^1977,83197)+kind*19273)()*5);
        // A hamlet must be able to reach the next cottage before its
        // fourth bed fills. Keep the subsequent growth thresholds intact.
        for(let i=4;i<8;i++) dates[i]=[i<households ? 0 : i*3+2];
      }
      const lots=cottages.map(s=>{
        const rank=hypot(s.x-focus[0],s.z-focus[1])+settle()*16;
        if(!shape) return {s,rank};
        // Keep a nucleus near the market in a two-centre village.
        if (s.id>=outskirts) return {s,rank:separate ? 1+settle()*24 : rank};
        const along=shape[1].includes(s.z<0?0:6) ? Math.abs(s.x) : Math.abs(s.z);
        return {s,rank:rank*0.68+along*0.9};
      });
      lots.sort((a,b)=>a.rank-b.rank).forEach(({s},i)=>{
        s.required=dates[i][0];
        if (dates[i][1]) s.earliest=dates[i][1];
        else delete s.earliest;
      });
      for (const side of [3,0]) {
        const fields=sites.filter(s=>fieldSide.has(s.id) && (side===3 ? s.x>12 : s.z< -12));
        if (fields.length===2 && settle()<0.5) {
          const [a,b]=fields;
          [a.required,b.required]=[b.required,a.required];
        }
      }
    }
    const eastTurn=node(20.68,0,eastEnd);
    eastEnd=eastTurn;
    for (let i=0;i<2;i++) {
      // A crossing between the two groups of fields avoids riding
      // all the way round the harvest to reach the next gate.
      const x=24.68+5.95*i;
      eastEnd=node(x,0,eastEnd);
      for (const side of [-1,1]) {
        plot('Field',x,side*3.54,eastEnd,39+i*24+(side>0?12:0),side===1?PI:0);
        sites.at(-1).earliest=64;
      }
    }
    if (shape) {
      // The first three farms need not occupy three compass points.
      // Some clusters share a single long track to the eastern fields.
      const farms=sites.filter(s=>s.type==='Field');
      const dates=farms.map(s=>[s.required,s.earliest]).sort((a,b)=>a[0]-b[0]);
      const focus=east?[20,0]:south?[2,12]:[0,-12];
      const ranks=farms.map(s=>({s,rank:hypot(s.x-focus[0],s.z-focus[1])+settle()*13}));
      ranks.sort((a,b)=>a.rank-b.rank).forEach(({s},i)=>{
        s.required=dates[i][0];
        if(dates[i][1]) s.earliest=dates[i][1];
        else delete s.earliest;
      });
    }
    // Append civic sites after the last fields to retain historic plot IDs.
    const school=sites.length;
    const schoolLane=node(19.4,16.57,rowEnd);
    plot('Schoolhouse',19.4,13,schoolLane,52);
    footprints.push(box(sites[school],1.54,1));
    const oldMill=sites.find(s=>s.type==='Windmill').id, newMill=sites.length;
    plot('Windmill',23.4,-10.18,node(20.68,-8.25,eastTurn),62);
    sites[newMill].label='East Windmill';
    footprints.push(box(sites[newMill],1.07,1.07));
    // The hall faces the school, with a forecourt for parish business.
    // The planner looks two residents ahead when laying foundations.
    const hall=sites.length;
    plot('Town hall',19.4,19.78,schoolLane,77,PI);
    footprints.push(box(sites[hall],1.84,1.26));
    const memorials=[];
    for (const id of [yard,annex]) {
      const s=sites[id];
      memorials.push(box(s,0.11,1.84,-2.3,0.46),box(s,0.11,2.3,2.3,0),
        box(s,1.84,0.11,0.46,-2.12),box(s,2.3,0.11,0,2.12));
      for(const [x,z] of churchyard.posts) memorials.push(box(s,0.18,0.18,x,z));
      for(const [x,z] of churchyard.trees) memorials.push(box(s,churchyard.crown,churchyard.crown,x,z));
    }
    for(const id of gravePlots) memorials.push(box(sites[id],0.28,0.19,0,0.03));
    // Rails have actual gaps for workers entering fields and the paddock.
    // The renderer uses the same endpoints to build the visible fences.
    const rails=[], gardens={};
    const lanes=edges.filter(([,b])=>!aisles.has(b) && !sites.some(s=>s.door===b))
      .map(([a,b])=>strip(points[a],points[b],0.77));
    const gardenBounds=[...footprints,...reserved,...yards,...lanes];
    const firstGarden=gardenBounds.length;
    // Leave a two-way footway between the outer stools and a garden
    // boundary, including when the inn opens later on an infill plot.
    const tables=sites.filter(s=>s.type==='The Stag Inn').map(innBox);
    function layGarden(s,rail) {
      const wall=footprints.find(b=>b.id===s.id);
      const draw=random(seed^Math.imul(s.id,17389));
      const fence=Math.floor(draw()*4), crop=Math.floor(draw()*6);
      const w=Math.min(1.41,wall.rx+0.03), rear=wall.rz;
      const clear=b=>!gardenBounds.some(q=>q.id!==s.id && overlaps(b,q,0.03));
      const depth=(side,limit)=>{
        for(let n=limit;n>0.49;n-=0.14) {
          const plot=box(s,w,n/2,0,side*(rear+n/2));
          if (side===1 && tables.some(table=>overlaps(plot,table,1.35))) continue;
          if(clear(plot)) return n;
        }
        return 0.45;
      };
      const back=rear+depth(-1,1.52+draw()*0.72);
      const front=rear+depth(1,1.18);
      const path=d=>box(s,0,0,0,-d);
      // A deck may reach a near bank, never a public path or another plot.
      let dock=0;
      for(let d=rear+0.65;d<=5.4;d+=0.2) {
        const p=path(d);
        if (!clear(box(s,0.47,0.12,0,-d))) break;
        if (river(p.x,p.z)<-0.15) { dock=d; break; }
      }
      const gate=path(rear+0.2);
      const surface=Math.max(0.23,reliefAt(gate.x,gate.z)+0.075);
      const g={w,front,back,rear,fence,crop,dock,surface};
      gardens[s.id]=g;
      gardenBounds.push(box(s,w,(front+back)/2,0,(front-back)/2));
      if (dock) gardenBounds.push(box(s,0.46,(dock-rear)/2,0,-(dock+rear)/2));
      for (const sign of [-1,1]) {
        const x=sign*w;
        if (back>rear+0.6) rail(x,-back,x,-rear);
        if (front>rear+0.68) {
          rail(x,rear,x,front);
          if (w>0.93) rail(x,front,sign*0.84,front);
        }
        if (!dock && back>rear+0.6) rail(x,-back,0,-back);
      }
    }
    for (const s of sites) {
      const rail=(a,b,c,d)=>{
        const p=box(s,0,0,a,b),q=box(s,0,0,c,d);
        const edge={...strip(p,q,0.054),id:s.id,ends:[[a,b],[c,d]]};
        // Hedge leaves and stone coping extend past the last fence post.
        // Keep the original construction line for the map and saved plots.
        const style=gardens[s.id]?.fence;
        const depth=style===1 ? 0.19 : style===3 ? 0.08 : 0;
        if (depth) edge.boundary={...edge,rx:depth,rz:edge.rz+depth};
        rails.push(edge);
      };
      if (s.type==='Cottage') layGarden(s,rail);
      if (s.id===school) {
        rail(1.54,0,4.86,0);
        rail(4.86,0,4.86,3.4);
        rail(4.86,3.4,1.54,3.4);
      }
      for (const sign of [-1,1]) {
        if (s.type==='Pasture') rail(sign*0.64,0.68,sign*1.56,0.68);
        if (s.type==='Stables') {
          rail(sign*2,1.39,sign*2,-1.73);
          if (sign>0) rail(2,1.39,0.62,1.39);
        }
        if (s.type==='Field') {
          rail(2.89*sign,-2.62,2.89*sign,2.57);
          rail(2.89*sign,2.57,0.85*sign,2.57);
        }
      }
      if (s.type==='Field') rail(-2.89,-2.62,2.89,-2.62);
      if (s.type==='Stables') rail(-2,-1.733,2,-1.733);
    }
    // Grade a small terrace for furniture and its users. Match the actual
    // terrain mesh and foot heights, feathering the edge into the hillside.
    const terraces = [];
    function terrace(s, u, w, rx, rz) {
      terraces.push({ ...box(s,rx,rz,u,w), y:hillside(s.x,s.z) });
    }
    const tavern = sites.find(s => s.type === 'The Stag Inn');
    terrace(tavern,innTable.x,innTable.z,1.02,1.02);
    terrace(tavern, 0, 0, 1.65, 1.6);
    terrace(sites[0], 0, 0, 3.48, 3.51);
    // The field gates break up the long climb to the northern street.
    terrace(points[northernLane],0,0,1.13,0.5);
    terrace(points[northEnd],0,0,1,0.7);
    terrace(points[southernLane],0,0,1.13,0.5);
    if (creek) terrace({x:0,z:creek(0)-2.2},0,0,0.77,0.12);
    terrace(sites[stables], 0, 0, 2.23, 1.96);
    terrace({x:14.27,z:18.67,angle:0},0,0,2.8,1.65);
    terrace(sites[church], 0, 0, 1.87, 2.05);
    terrace(sites[school],1.55,1.05,3.42,2.46);
    terrace(sites[newMill],0,0.7,1.26,1.78);
    for (const id of walks) terrace(sites[id],0,0.93,1.37,1.95);
    for (const id of [yard,annex]) terrace(sites[id],0,0,2.43,2.24);
    for (const plot of footprints) {
      const s=sites[plot.id];
      if (s.terrace || s.id===school || s.id===newMill || s===tavern) continue;
      terrace(s,0,0,plot.rx+0.12,plot.rz+0.12);
    }
    function hillside(x,z) {
      const natural = reliefAt(x,z);
      if (natural<=0 || x< -10 || x>40 || Math.abs(z)>35) return natural;
      // Ease the high street into the rising road from the fields.
      const street = Math.max(0,Math.min(1,(x+6)/6,(-z-14)/5,(36+z)/10,(38-x)/8));
      const meadows = Math.max(0,Math.min(1,(x-17)/6,(40-x)/8,((east && z>0?28:13)-Math.abs(z))/6));
      const grade = street>0 ? 1.25+(high ? 0.78 : 0)+(shelf<0 ? lift*0.75 : 0) : 1.25+0.18*sin(x*0.55+z*0.4);
      return natural+(grade-natural)*Math.max(street,meadows);
    }

    // A path between two flat pads only has the space between their edges
    // to climb. Cut the higher pad down until every pair fits the grade.
    // Touching pads (well, chapel, school and nearby homes) share a level.
    const slopes=[];
    for (let i=0;i<terraces.length;i++) for(let j=0;j<i;j++) {
      const p=terraces[i], q=terraces[j], dx=p.x-q.x, dz=p.z-q.z;
      const c=Math.abs(p.c*q.c+p.a*q.a), a=Math.abs(p.c*q.a-p.a*q.c);
      const gap=Math.max(0,
        Math.abs(dx*p.c-dz*p.a)-p.rx-q.rx*c-q.rz*a,
        Math.abs(dx*p.a+dz*p.c)-p.rz-q.rz*c-q.rx*a,
        Math.abs(dx*q.c-dz*q.a)-q.rx-p.rx*c-p.rz*a,
        Math.abs(dx*q.a+dz*q.c)-q.rz-p.rz*c-p.rx*a);
      if (gap<14) slopes.push([p,q,gap*0.23]);
    }
    for(let pass=0;pass<terraces.length;pass++) {
      let moved=false;
      for (const [p,q,rise] of slopes) {
        if (p.y>q.y+rise) { p.y=q.y+rise; moved=true; }
        if (q.y>p.y+rise) { q.y=p.y+rise; moved=true; }
      }
      if (!moved) break;
    }
    // Index the earthworks once, outside the per-vertex and footstep loop.
    const pads=new Map(), cell=(x,z)=>x*256+z;
    for(const p of terraces) {
      const radius=Math.hypot(p.rx+7,p.rz+7);
      for(let x=Math.floor((p.x-radius)/4);x<=Math.floor((p.x+radius)/4);x++)
        for(let z=Math.floor((p.z-radius)/4);z<=Math.floor((p.z+radius)/4);z++) {
          const k=cell(x,z);
          if(!pads.has(k)) pads.set(k,[]);
          pads.get(k).push(p);
        }
    }
    // Main roads have room for two walkers and a passing neighbour.
    // The last few steps to a cottage or gate stay a narrower footpath.
    const privateEnds=new Set(sites.map(s=>s.door));
    const connects=([a,b])=>{
      if(!shape) return true;
      const i=ring.indexOf(a), j=ring.indexOf(b);
      if (a===0 && j>=0) return shape[1].includes(j);
      if (a===fork && b===ring[5]) return !shape[2].includes(4);
      if (i<0 || j<0) return true;
      return !shape[2].includes((i+1)%12===j ? i : j);
    };
    const network=edges.filter(connects);
    const streets=network.filter(([,b])=>!aisles.has(b)).map(([a,b])=>
      [a,b,privateEnds.has(b) ? 0.55 : a===0 ? 1.09 : 0.93]);
    const gradeRoad=roadGrade(points,streets,hillside);
    function level(x,z) {
      const base=hillside(x,z);
      if (base<=0 || x< -10 || x>40 || Math.abs(z)>35) return base;
      const bankWeight=Math.min(1,Math.max(0,river(x,z)-1));
      const y=base+(gradeRoad(x,z,base)-base)*bankWeight;
      const near=pads.get(cell(Math.floor(x/4),Math.floor(z/4)));
      if (!near) return y;
      // Intersect the allowable slopes instead of switching abruptly to
      // whichever terrace is nearest. Feather back into untouched hills.
      let height=y;
      for (const p of near) {
        const dx=x-p.x,dz=z-p.z;
        const d=Math.max(Math.abs(dx*p.c-dz*p.a)-p.rx, Math.abs(dx*p.a+dz*p.c)-p.rz);
        if (d<=0) return p.y;
        if (d>=7) continue;
        const rise=0.27*d + 0.87*Math.max(0,d-4.5)**2;
        height=Math.max(p.y-rise,Math.min(p.y+rise,height));
      }
      return y+(height-y)*bankWeight;
    }
    const bridge = { bx, bz, end };
    function ground(x, z) {
      if (creek && Math.abs(x) < 0.96 && Math.abs(z - creek(0)) < 2.1)
        return 0.75 + 0.14 * cos((z - creek(0)) * 0.75);
      if (!coast && Math.abs(x - middle) < 0.99 && z > bz + 0.76 && z < bz + 1.97) return 1.36;
      if (x <= bx && x >= end && Math.abs(z - bz) < 0.96)
        return 0.72 + Math.sin(((x - end) / (bx - end)) * PI) * 0.64;
      return level(x, z);
    }
    // Include future plots, thatched eaves, porches, the inn balcony and
    // the projecting oven. Building or renovating never moves a turning cap.
    const roofs = footprints.map(b => {
      const s = sites[b.id];
      return box(s, b.rx + (s.type==='Bakehouse' ? 0.93 : 0.64), Math.max(b.rz+0.76,1.78));
    });
    roofs.push(box(sites[church],1.9,2.2), box(sites[stables],2.44,1.86),
      box(sites[0],3.22,3.22), innBox(tavern), ...yards, ...walks.map(id=>box(sites[id],1.42,1.42)));
    for (const id of [oldMill,newMill]) sites[id].rotor = fitSails(sites[id],roofs,ground);
    // Precompute shortest walks, so the renderer and simulation can look up
    // the same piecewise path between any pair of sites.
    const N = points.length;
    // On dispersal only, neighbours may cross the grass at the
    // edges of the green to avoid re-entering the celebration.
    function paths(links,avoidMarket) {
      const dist = points.map((_, a) => points.map((_, b) => (a === b ? 0 : Infinity)));
      const via = points.map(() => points.map((_, i) => i));
      for (const [a,b] of links)
        dist[a][b] = dist[b][a] = hypot(points[a].x-points[b].x,points[a].z-points[b].z);
      for (let pass=1;pass<=N-(avoidMarket?1:0);pass++) {
        const k=pass%N;
        for(let i=0;i<N;i++) if(Number.isFinite(dist[i][k])) for(let j=0;j<N;j++) {
          const d=dist[i][k]+dist[k][j];
          if(d<dist[i][j]) {
            dist[i][j]=d;
            via[i][j]=via[i][k];
          }
        }
      }
      return (start,end)=>{
        let i=start;
        const path=[points[i]];
        while(i!==end) {
          i=via[i][end];
          path.push(points[i]);
        }
        return {path,length:dist[start][end]};
      };
    }
    const outside=paths(edges,true), walk=paths(network,false);
    // Use existing public junctions as the last step of a bench visit.
    // Append destinations so older house, grave and workplace IDs stay put.
    const rests=[];
    const blocked=[...reserved,...yards,...rails,...footprints,...memorials,
      box(sites[school],1.88,1.85,3.15,1.67),box(sites[0],3.44,3.44),
      ...walks.map(id=>box(sites[id],1.87,1.97,0,0.77))];
    // Keep the old junction search here only to recover the order and
    // reference positions of numbered destinations in existing links.
    const roadsides=streets.map(([a,b,width])=>strip(points[a],points[b],width/2+0.19));
    const gates=new Set(sites.map(s=>s.door));
    const junctions=[...new Set(streets.flatMap(([a,b])=>[a,b]))].filter(i=>i!==0)
      .sort((a,b)=>Number(gates.has(a))-Number(gates.has(b)));
    for(const door of junctions) {
      const p=points[door];
      if (rests.length>=7) break;
      if (hypot(p.x,p.z)>16.5 || river(p.x,p.z)<0.8) continue;
      for(let j=0;j<24;j++) {
        const angle=Math.PI*j/12;
        const spot={x:p.x+1.26*cos(angle),z:p.z-1.26*sin(angle),angle};
        const seat=box(spot,0.26,0.72), approach=box(spot,0.80,0.75,-0.53,0);
        if (river(spot.x,spot.z)<1.1 || level(spot.x,spot.z)<0.15 ||
            rests.some(id=>hypot(sites[id].x-spot.x,sites[id].z-spot.z)<3.75) ||
            roadsides.some(r=>overlaps(r,seat)) ||
            blocked.some(b=>overlaps(b,approach,0.09))) continue;
        const end=box(spot,0,0,0,0.62), start=box(spot,0,0,0,-0.62);
        if (Math.abs(ground(start.x,start.z)-ground(end.x,end.z))>0.135) continue;
        const id=sites.length;
        rests.push(id);
        sites.push({...spot,id,door,type:'Wayside',required:0,
          label:['The lane end','The grassy verge','The crossroads','The old footpath',
            'The wayside','The quiet bend','The village path'][rests.length-1]});
        break;
      }
    }
    // The anchors above are part of existing saves. Keep their IDs, and
    // move obstructed seats to a free verge beside a lane. Local -x is the front of the bench, z runs along it.
    const frontages=footprints.map(w=>box(sites[w.id],w.rx+0.31,0.61,0,w.rz+0.46));
    const obstacles=[...blocked,...frontages,...gardenBounds.slice(firstGarden)];
    // The painter measures from the centreline to each edge, including
    // rounded end caps. Protect the entire width of private paths too.
    const pavement=streets.map(([a,b,r])=>{
      const lane=strip(points[a],points[b],r);
      lane.rz+=r;
      return lane;
    });
    function fits(spot) {
      const {x,z,door}=spot;
      const seat=box(spot,0.29,0.78);
      if (pavement.some(r=>overlaps(r,seat))) return false;
      const feet=box(spot,0.56,0.76,-0.25);
      const path=strip(points[door],spot,0.26);
      if (obstacles.some(w=>overlaps(w,feet,0.075) || overlaps(w,path))) return false;
      if (river(x,z)<1.12 || level(x,z)<0.15) return false;
      const y=ground(x,z);
      for (const i of [-1,1]) for (const j of [-1,1]) {
        const leg=box(spot,0,0,i*0.15,j*0.55);
        if (Math.abs(ground(leg.x,leg.z)-y)>0.078) return false;
      }
      return true;
    }
    // Keep safe spots overlooking a junction or the end of a walk.
    // For the rest, try both verges of each lane, facing passing walkers.
    const fitted=[], moved=[], verges=[];
    for (const id of rests) {
      const anchor=sites[id];
      (fits(anchor)?fitted:moved).push(anchor);
    }
    for(const [a,b,width] of streets) {
      for (const door of [a,b]) {
        const p=points[door], q=points[door===a?b:a];
        if (!door || hypot(p.x,p.z)>27) continue;
        const start={...p,angle:atan2(q.x-p.x,q.z-p.z)};
        const reach=Math.min(2.5,hypot(q.x-p.x,q.z-p.z));
        for (const side of [1,-1]) for (let along=0;along<=reach;along+=0.5) {
          const {x,z}=box(start,0,0,side*(width+0.55),along);
          const spot={x,z,door,angle:start.angle+(side<0?PI:0)};
          if (!fits(spot)) continue;
          const penalty=(privateEnds.has(b)?1.5:0)+(gates.has(door)?1:0)+along*0.35;
          verges.push({spot,penalty});
        }
      }
    }
    // Give the nearest benches first choice. A displaced bench should
    // not take the only good spot next to a different bench's own lane.
    const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z);
    const closest=s=>Math.min(...verges.map(({spot})=>distance(s,spot)));
    moved.sort((a,b)=>closest(a)-closest(b));
    function fitSeat(anchor,eligible) {
      let best, score=Infinity;
      for(const {spot,penalty} of eligible) {
        const gap=Math.min(...fitted.map(s=>distance(s,spot)));
        if (gap<2.15) continue;
        const cost=penalty+distance(anchor,spot)+(anchor.door===spot.door?0:1)+Math.max(0,3.75-gap)*4;
        if (cost<score) { best=spot; score=cost; }
      }
      if (best) fitted.push(Object.assign(anchor,best));
      else anchor.retired=true; // Readable in old saves, never offered for a new bench.
    }
    for (const anchor of moved) fitSeat(anchor,verges);
    // Keep a clear approach for a group entering a churchyard, even
    // where the seat itself fits between the gatepost and a second lane.
    // Refit only the affected stops so other saved benches stay put.
    const clearOfGate=s=>!yards.some(y=>overlaps(y,box(s,0.29,0.78),0.94));
    const crowded=fitted.filter(s=>!clearOfGate(s));
    if (crowded.length) {
      const clear=verges.filter(({spot})=>clearOfGate(spot));
      for(const s of crowded) {
        fitted.splice(fitted.indexOf(s),1);
        fitSeat(s,clear);
      }
    }
    const exits=ring.map(start=>sites.map(s=>outside(start,s.door)));
    const routes=sites.map(a=>sites.map(b=>walk(a.door,b.door)));
    const fair = random(seed ^ 22591);
    const specialStall = coast ? 'fish' : high ? 'wool' : ['bread', 'pottery', 'herbs'][seed % 3];
    const stalls = [
      { x: 1.37 + fair() * 0.74, z: -1.58 - fair() * 0.54 },
      { x: -2.26 + fair() * 0.69, z: 1.41 + fair() * 0.51 },
      { x: 2.12, z: 1.91, product: specialStall },
    ];
    return {
      rests, school, hall, oldMill, newMill, gardens, memorials, rails, exits, outskirts, terracePlots, gravePlots, annex, stables, stalls, walks, church, footprints, bridgeLandings,
      name,
      kind,
      seed,
      bank,
      creek,
      pattern:shape?.[0] ?? pattern,
      district:shape?.[3],
      waterside,
      entry,
      revision,
      width,
      river,
      level,
      ground,
      points,
      sites,
      edges: streets,
      bridge,
      routes,
      wild,
      fishing,
      yard,
    };
  }
  // The final stretch of both scenic paths approaches from the left.
  // Keep the right verge clear for the bench, just beyond the picnic rug.
  const bench=s=>s.type==='Wayside'?box(s,0.215,0.69):box(s,0.215,0.69,1.26,1.8);
  return { make, bench, lane, footpaths, openRoads, treeHeight, breeze, churchyard, roadGrade, innTable, innBox, bridleways, random, kinds, firstSeed, dimensions, overlaps, box, strip, keepClear, marketBox, crosses, detour };
})();
if (typeof module !== 'undefined') module.exports = Land;
