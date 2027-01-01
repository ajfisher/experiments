// The plan is shared by the overhead view, the walk-in camera and the people.
// All distances below are in the building's local frame.
const Rooms=(()=>{
  const activities=()=>(typeof module==='undefined'?Village:require('./village')).activities;
  const uses=activities().uses;
  const available=s=>!!uses[s.type];
  function plan(map,s,door=0) {
    const wall=map.footprints.find(b=>b.id===s.id);
    const round=['Windmill','Granary'].includes(s.type);
    const [w,d]=s.terrace?[1.235,1]:s.type==='Church'?[1.06,1.02]:
      s.type==='Stables'?[1.9,1.49]:round?[0.88,0.88]:[wall.rx,wall.rz];
    const aisle=d-0.23, margin=round?0.14:0;
    const furniture=[-1,1].map(side=>({x:side*(w-0.27-margin),z:-0.24,rx:0.21,rz:Math.min(0.5,d-0.34-margin)}));
    const stops=furniture.map(b=>({x:Math.sign(b.x)*(Math.abs(b.x)-0.42),z:round?b.z+0.205*Math.sign(b.x):b.z}));
    const store=!round && {x:0,z:-d+0.13,rx:Math.min(0.57,w-0.54),rz:0.105};
    return {w,d,door,round,aisle,furniture,store,stops,uses:uses[s.type]};
  }
  // A visitor enters through the door, turns down the aisle, stops at
  // a work surface and retraces those turns to leave.
  function route(plan,side) {
    const {door,aisle,d,stops}=plan;
    return [{x:door,z:d+0.46},{x:door,z:aisle},{x:0,z:aisle},{x:0,z:stops[side].z},stops[side]];
  }
  function pose(plan,p,t,side,baking=false,collect=false) {
    const back=t-p.arrive>p.until-t, age=Math.min(t-p.arrive,p.until-t);
    let step=Math.max(0,age)*1.45;
    const points=route(plan,side);
    if (baking) {
      points[points.length-1]={x:side?0.292:-0.292,z:plan.stops[side].z};
      step*=1.6;
    }
    for(let i=1;i<points.length;i++) {
      const a=points[i-1], b=points[i], dx=b.x-a.x, dz=b.z-a.z, l=Math.hypot(dx,dz);
      if(step<l) return {x:a.x+dx*step/l,z:a.z+dz*step/l,
        angle:Math.atan2(dx,dz)+(back?Math.PI:0),moving:true};
      step-=l;
    }
    // On a long visit take a short trip to the dresser for supplies.
    // Keep the two workers on their own side of the central aisle.
    if (collect && plan.store && !baking && p.until-p.arrive>=8) {
      const middle=(p.until+p.arrive)/2, f=Math.abs(t-middle);
      if (f<1.95) {
        const stop=plan.stops[side], sign=side?1:-1;
        const a=Math.min(1,(1.95-f)/0.86), b=Math.max(0,Math.min(1,(1.09-f)/0.71));
        return {x:stop.x+(sign*0.207-stop.x)*a,z:stop.z+(-plan.d+0.426-stop.z)*b,
          angle:f<=0.38?Math.PI:(f<1.09?Math.PI:-sign*Math.PI/2)+(t>middle?Math.PI:0),
          collecting:true,moving:f>0.38};
      }
    }
    return {...points.at(-1),angle:(side?1:-1)*(baking?-1:1)*Math.PI/2,moving:false};
  }
  function occupants(v,s) {
    return v.people.filter(p=>activities().current(v,p)?.site===s.id);
  }
  function station(v,p) {
    return activities().current(v,p)?.slot??-1;
  }
  // Slide along solids one axis at a time, including on a slow frame.
  function walkable(plan,x,z,obstacles=[]) {
    if (plan.round ? Math.hypot(x,z)>plan.w-0.223 :
      Math.abs(x)>plan.w-0.183 || Math.abs(z)>plan.d-0.183) return false;
    const clear=f=>!f || Math.abs(x-f.x)>f.rx+0.133 || Math.abs(z-f.z)>f.rz+0.133;
    return plan.furniture.every(clear) && clear(plan.store) && obstacles.every(clear);
  }
  function walk(plan,eye,right,forward,obstacles=[]) {
    const a=eye.yaw, n=Math.max(1,Math.ceil(Math.hypot(right,forward)/0.044));
    const dx=(right*Math.cos(a)-forward*Math.sin(a))/n;
    const dz=(-right*Math.sin(a)-forward*Math.cos(a))/n;
    for(let i=0;i<n;i++) {
      if(walkable(plan,eye.x+dx,eye.z,obstacles)) eye.x+=dx;
      if(walkable(plan,eye.x,eye.z+dz,obstacles)) eye.z+=dz;
    }
  }
  function start(plan) {
    return {x:plan.door*0.42,z:plan.d-0.245,yaw:plan.door*0.32,pitch:0.255};
  }
  function draw(plan,s,material,enclosed=false) {
    const b=new Models.Batch(material), oak=0x69412a, wood=0xb77a44, stone=0x908574;
    const {w,d,door,furniture}=plan, {PI,cos,sin}=Math;
    const box=(...args)=>b.box(...args);
    if(plan.round) {
      b.pole(wood,0,0.04,0,w,0.12,w,14);
      if(!enclosed) for(let i=1;i<14;i++) {
        const a=2*PI*i/14;
        box(stone,sin(a)*w,0.22,cos(a)*w,0.41,0.38,0.09,0,a);
      }
    } else {
      const n=Math.ceil(d*11);
      for(let i=0;i<n;i++) box([0xac7848,0xb48655,0xc49561][i%3],0,0.048,-d+(i+0.5)*2*d/n,w*2,0.12,2*d/n-0.008);
    }
    if(!plan.round && !enclosed) {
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
    if(enclosed) Interior.shell(b,plan,s);
    if(plan.store) Interior.dresser(b,plan,s);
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
        const iron=0x342c29;
        for (const side of [-1,1]) b.pole(0x503122,x-0.105,0.335,z+side*0.052,0.034,0.27,0.034,7,1.29,side*0.48);
        for(let j=-3;j<=3;j++) {
          const at=z+j*0.036, h=0.095+0.072*Math.cos(j*2.67);
          b.pole(0xdd5521,x-0.11,0.371+h/2,at,0.04,h,0.004,6,0.28*j);
          b.pole(0xffbc38,x-0.138,0.37+h*0.34,at,0.028,h*0.68,0.002,5,0.28*j);
        }
        if(home) {
          b.pole(iron,x-0.091,0.567,z,0.089,0.114,0.122,12);
          b.pole(walnut,x-0.091,0.626,z,0.103,0.005);
          for(const side of [-1,1]) b.beam(iron,[x-0.09,0.605,z+side*0.109],[x-0.09,0.725,z],0.015);
          b.pole(iron,x-0.09,0.749,z,0.009,0.071);
        } else if(type==='Bakehouse') {
          box(iron,x-0.064,0.554,z,0.26,0.037,rz*1.35);
          for (const side of [-1,1]) {
            const at=z+side*rz*0.26;
            b.orb(0xc37d37,x-0.084,0.624,at,0.103,0.065,0.086,true);
            for(let j=-1;j<=1;j++) box(0xf4c67d,x-0.12,0.68,at+j*0.032,0.07,0.012,0.012,0,0.32);
          }
        } else box(iron,x-0.135,0.58,z,0.32,0.096,0.32);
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
  return {plan,available,route,pose,draw,occupants,station,uses,start,walk,walkable};
})();
if(typeof module!=='undefined') module.exports=Rooms;
