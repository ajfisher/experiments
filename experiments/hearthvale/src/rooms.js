// A ground-floor cutaway uses the original orientation, threshold and wall
// dimensions. Furniture lines the edges so the centre aisle stays open.
const Rooms=(()=>{
  const uses={
    Cottage:['Making the bed','Tending the hearth'],
    'The Stag Inn':['Serving supper','Drawing ale'], Bakehouse:['Kneading dough','Tending the oven'],
    Smithy:['Working the bellows','Shaping iron'], Weaver:['Winding wool','Working the loom'],
    Brewhouse:['Checking the mash','Filling a cask'], Church:['Lighting candles','Sitting in the pews'],
    Stables:['Sorting tack','Filling the manger'], Schoolhouse:['Practising letters','Reading a lesson'],
    'Town hall':['Consulting the register','Signing the ledger'], Windmill:['Tying sacks','Grinding grain'],
    Granary:['Sorting sacks','Weighing grain'],
  };
  const available=s=>!!uses[s.type];
  function plan(map,s,door=0) {
    const wall=map.footprints.find(b=>b.id===s.id);
    const round=['Windmill','Granary'].includes(s.type);
    const [w,d]=s.terrace?[1.235,1]:s.type==='Church'?[1.06,1.02]:
      s.type==='Stables'?[1.9,1.49]:round?[0.88,0.88]:[wall.rx,wall.rz];
    const aisle=d-0.23, margin=round?0.14:0;
    const furniture=[-1,1].map(side=>({x:side*(w-0.27-margin),z:-0.24,rx:0.21,rz:Math.min(0.5,d-0.34-margin)}));
    const stops=furniture.map(b=>({x:Math.sign(b.x)*(Math.abs(b.x)-0.42),z:b.z}));
    return {w,d,door,round,aisle,furniture,stops,uses:uses[s.type]};
  }
  // A visitor enters through the door, turns down the aisle, stops at
  // a work surface and retraces those turns to leave.
  function route(plan,side) {
    const {door,aisle,d,stops}=plan;
    return [{x:door,z:d+0.46},{x:door,z:aisle},{x:0,z:aisle},{x:0,z:stops[side].z},stops[side]];
  }
  function pose(plan,p,t,side) {
    const back=t-p.arrive>p.until-t, age=Math.min(t-p.arrive,p.until-t);
    let step=Math.max(0,age)*1.45;
    const points=route(plan,side);
    for(let i=1;i<points.length;i++) {
      const a=points[i-1], b=points[i], dx=b.x-a.x, dz=b.z-a.z, l=Math.hypot(dx,dz);
      if(step<l) return {x:a.x+dx*step/l,z:a.z+dz*step/l,
        angle:Math.atan2(dx,dz)+(back?Math.PI:0),moving:true};
      step-=l;
    }
    return {...points.at(-1),angle:side?Math.PI/2:-Math.PI/2,moving:false};
  }
  function occupants(v,s,t) {
    return v.people.filter(p=>p.to===s.id && p.age>=3 && t>=p.arrive && t<p.until &&
      !p.withId && !Village.attending(v,p) && !Village.repairing(v,p) && !Village.gardenVisit(v,p,t) &&
      !Village.mounted(v,p)).sort((a,b)=>a.arrive-b.arrive||a.id-b.id).slice(0,2);
  }
  function station(occupants,p) {
    const i=occupants.indexOf(p);
    if(i<0) return -1;
    return (occupants[0].arrive+occupants[0].id+i)%2;
  }
  function draw(plan,s,material) {
    const b=new Models.Batch(material), oak=0x69412a, wood=0xb77a44, stone=0x908574;
    const {w,d,door,furniture}=plan, {PI,cos,sin}=Math;
    const box=(...args)=>b.box(...args);
    if(plan.round) {
      b.pole(wood,0,0.04,0,w,0.12,w,14);
      for(let i=1;i<14;i++) {
        const a=2*PI*i/14;
        box(stone,sin(a)*w,0.22,cos(a)*w,0.41,0.38,0.09,0,a);
      }
    } else {
      const n=Math.ceil(d*11);
      for(let i=0;i<n;i++) box([0xac7848,0xb48655,0xc49561][i%3],0,0.048,-d+(i+0.5)*2*d/n,w*2,0.12,2*d/n-0.008);
      box(0xe8cca0,0,0.45,-d,2*w,0.89,0.1);
      box(oak,0,0.91,-d,2*w+0.08,0.09,0.135);
      for(const a of [-1,1]) {
        box(0xdab98e,a*w,0.28,0,0.09,0.55,2*d);
        box(oak,a*w,0.58,0,0.11,0.08,2*d);
        const l=w-a*door-0.3;
        box(oak,a*(w-l/2),0.19,d,l,0.32,0.094);
        for(const z of [d,-d]) box(oak,a*w,0.55,z,0.11,1.12,0.11);
        box(oak,door+a*0.32,0.39,d,0.085,0.74,0.104);
      }
      box(oak,0,0.57,-d+0.06,0.51,0.56,0.05);
      for(const x of [-0.107,0.107]) box(0x9fb8be,x,0.58,-d+0.1,0.163,0.426,0.03);
    }
    const type=s.type, home=type==='Cottage';
    const cloth=[0x825443,0x4e7773,0x43607c,0x996638][s.id%4];
    box(cloth,0,0.119,0.08,w*0.87,0.014,d*0.81);
    for(const a of [-1,1]) box(0xdab26d,0,0.13,0.08+a*d*0.32,w*0.83,0.008,0.043);
    for(const [i,{x,z,rz}] of furniture.entries()) {
      const fire=i && (home || type==='Bakehouse' || type==='Smithy');
      const barrel=i && ['Brewhouse','The Stag Inn'].includes(type);
      const grain=['Windmill','Granary'].includes(type);
      if (home && !i) {
        box(oak,x,0.219,z,0.423,0.237,rz*2);
        box(0xe3cda8,x,0.36,z,0.39,0.102,rz*1.95);
        box(cloth,x,0.408,z+rz*0.29,0.413,0.061,rz*1.3);
        b.orb(0xffefc8,x,0.44,z-rz*0.67,0.174,0.056,0.1);
      } else if(fire) {
        box(stone,x,0.208,z,0.44,0.201,rz*2);
        box(stone,x+0.153,0.61,z,0.113,0.98,rz*2);
        for(const j of [-1,1]) box(stone,x,0.49,z+rz*j*0.83,0.4,0.55,0.133);
        box(oak,x+0.066,0.79,z,0.315,0.078,rz*2);
        for(let j=0;j<3;j++) b.orb(j===1?0xffd452:0xdd642b,x-0.084,0.39,z+(j-1)*0.116,0.083,j===1?0.186:0.131,0.073);
        b.pole(0x42342c,x-0.091,0.62,z,0.112,0.13,0.091,8);
      } else if (barrel || grain) {
        for (const sign of [-1,1]) {
          const at=z+sign*rz*0.49;
          if(grain && (!i || type==='Granary')) {
            b.orb(0xc49754,x,0.345,at,0.172,0.238,rz*0.45);
            b.pole(oak,x,0.569,at,0.072,0.065);
          } else {
            b.pole(wood,x,0.33,at,0.174,0.449,0.18,10);
            for(const y of [0.19,0.47]) b.pole(0x584838,x,y,at,0.182,0.037);
            if(grain) b.pole(stone,x,0.6,at,0.192,0.135,0.193,12);
          }
        }
      } else {
        const bench=type==='Church' && i;
        const top=bench?0.32:0.56;
        for(const a of [-1,1]) box(oak,x,top/2,z+a*rz*0.7,0.31,top,0.09);
        box(wood,x,top,z,0.425,0.083,rz*2);
        if(bench) box(oak,x+0.18,0.48,z,0.066,0.38,rz*2);
        else if(type==='Weaver' && i) {
          for(const a of [-1,1]) box(oak,x,0.79,z+a*rz*0.8,0.057,0.72,0.055);
          for(let j=0;j<9;j++) box(j%2?cloth:0xeac080,x,0.85,z+rz*(j-4)*0.175,0.042,0.483,0.07);
        } else for(const a of [-1,1]) {
          const at=z+a*rz*0.43;
          if (type==='Church') {
            b.pole(0xffefd7,x,0.71,at,0.033,0.229);
            b.orb(0xffac41,x,0.85,at,0.028,0.06,0.03);
          } else if (['Town hall','Schoolhouse'].includes(type)) {
            box(cloth,x,0.618,at,0.248,0.063,0.213);
            box(0xf2deb6,x,0.658,at,0.219,0.023,0.2);
          } else if (type==='Smithy') {
            box(0x4c4540,x,0.68,at,0.214,0.146,0.183);
          } else b.orb(type==='Weaver'?cloth:0xdfaa62,x,0.675,at,0.129,0.091,0.104);
        }
      }
    }
    const mesh=b.mesh();
    mesh.rotation.y=s.angle;
    return mesh;
  }
  return {plan,available,route,pose,draw,occupants,station,uses};
})();
if(typeof module!=='undefined') module.exports=Rooms;
