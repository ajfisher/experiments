// Geometry for the private side of a building. Openings look into the
// live village, including the weather, passing residents and time of year.
const Interior=(()=>{
  const oak=0x5b3827, walnut=0x71452e, ash=0xad7139, brass=0xc68e44;
  const glaze=[0x485f53,0x81412e,0x37546a,0xd39c61];
  function jug(b,x,y,z,i,size=1) {
    const col=glaze[i%4];
    b.pole(col,x,y+0.05*size,z,0.045*size,0.1*size,0.07*size);
    b.pole(col,x,y+0.122*size,z,0.07*size,0.048*size,0.036*size);
    b.pole(col,x,y+0.159*size,z,0.04*size,0.035*size);
    b.pole(oak,x,y+0.178*size,z,0.03*size,0.004);
    b.pole(brass,x,y+0.093*size,z,0.07*size,0.009);
  }
  function dresser(b,plan,s) {
    const {rx:r,z}=plan.store, x=r*0.62;
    const books=['Town hall','Schoolhouse','Church'].includes(s.type);
    const yarn=s.type==='Weaver', bread=s.type==='Bakehouse';
    b.box(walnut,0,0.346,z,r*2,0.446,0.205);
    for(const sign of [-1,1]) {
      b.box(ash,sign*r/2,0.353,z+0.106,r-0.036,0.364,0.015);
      b.orb(brass,sign*0.062,0.37,z+0.129,0.02);
    }
    b.box(ash,0,0.575,z,2*r+0.02,0.045,0.255);
    for (let i=0;i<3;i++) {
      if(books) {
        b.box(glaze[i],-x,0.617+i*0.043,z,0.21,0.042,0.15,0,0.14*i);
        b.box(0xffebc1,-x,0.617+i*0.043,z+0.013,0.203,0.028,0.15,0,0.14*i);
      } else if(bread || yarn) {
        b.orb(yarn?glaze[i]:0xd18235,-x+(i-1)*0.053,0.644+0.03*(i%2),z,0.065,0.05,0.077,true);
      } else if(!i) jug(b,-x,0.6,z,s.id);
    }
    b.pole(brass,x,0.616,z,0.069,0.035,0.043);
    b.pole(0xffe5b6,x,0.718,z,0.028,0.18);
    b.orb(0xffae33,x,0.839,z,0.023,0.056,0.024);
    b.orb(0xfff0aa,x,0.835,z+0.01,0.015,0.036,0.017);
  }
  function shell(b,plan,s) {
    const {w,d,door,round}=plan;
    const chapel=s.type==='Church', stable=s.type==='Stables';
    const h=chapel?2.16:stable?1.81:1.54;
    const lime=chapel||round?0xb5a891:[0xe0bf8e,0xd4b78f,0xc4b79b,0xd9bc98][s.id%4];
    const box=(...args)=>b.box(...args);
    if(round) {
      for(let i=1;i<14;i++) {
        const a=2*Math.PI*i/14;
        const panel=(y,height,col,depth,r=w)=>box(col,Math.sin(a)*r,y,Math.cos(a)*r,0.406,height,depth,0,a);
        if(i===4 || i===10) {
          panel(0.36,0.72,lime,0.093);
          panel(1.39,0.3,lime,0.093);
          panel(0.714,0.052,oak,0.159);
        } else panel(0.77,h,lime,0.093);
        panel(0.213,0.16,walnut,0.1,w-0.026);
        if(i%2) box(oak,Math.sin(a)*0.81,h/2,Math.cos(a)*0.81,0.075,h,0.079,0,a);
      }
      b.pole(oak,0,h,0,w+0.07,0.081,w+0.07,14);
      for (let i=0;i<6;i++) box(ash,0,h-0.062,0,0.064,0.077,1.66,0,Math.PI*i/6);
      return;
    }
    // Full-height posts and sill beams frame each wall. Local u runs
    // along a wall and positive inset faces the room.
    for(let k=0;k<4;k++) {
      const a=k*Math.PI/2, c=Math.cos(a), t=Math.sin(a), r=k%2?d:w, l=k%2?w:d;
      const slab=(col,u,y,z,width,height,depth,roll=0)=>
        box(col,c*u+t*(l-z),y,c*(l-z)-t*u,width,height,depth,0,a,roll);
      const entry=!k;
      const span=entry?0.298:Math.min(r*0.435,chapel?0.326:0.455);
      const mid=entry?door:0, bottom=entry?0:0.795, top=entry?1.276:chapel?1.77:1.274;
      for(const sign of [-1,1]) {
        const width=r-sign*mid-span;
        slab(lime,sign*(r-width/2),h/2,0,width,h,0.086);
        slab(oak,mid+sign*span,h/2,0.047,0.066,h,0.078);
        slab(oak,sign*(r-0.054),h/2,0.055,0.101,h,0.104);
        slab(walnut,sign*(r-width/2),0.231,0.045,width,0.182,0.074);
        if(width>0.42) slab(walnut,sign*(r-width*0.5),h-0.237,0.045,0.062,
          Math.hypot(width-0.12,0.34),0.056,-sign*Math.atan2(width-0.12,0.34));
      }
      slab(lime,mid,(top+h)/2,0,span*2,h-top,0.09);
      slab(oak,mid,top,0.052,span*2+0.18,0.065,0.09);
      slab(oak,0,h-0.053,0.054,r*2,0.099,0.119);
      if(entry) continue;
      slab(lime,0,bottom/2,0,span*2,bottom,0.086);
      slab(ash,0,bottom,0.055,span*2+0.12,0.059,0.184);
      slab(walnut,0,(bottom+top)/2,0,0.042,top-bottom,0.064);
      slab(walnut,0,top-0.144,0,2*span,0.026,0.048);
      if(k===2 && !stable) {
        for(const side of [-1,1]) {
          const col=glaze[(s.id+1)%4];
          for(let j=0;j<5;j++) slab(j%2?col:glaze[s.id%4],side*(span+0.058+j*0.031),
            1.023,0.105+0.016*(j%2),0.035,0.477+j*0.013,0.035);
          slab(0xe2ad58,side*(span+0.12),0.934,0.132,0.185,0.043,0.034);
        }
      }
      if(k!==2 && r>0.8) {
        const end=span+(r-span)/2;
        slab(ash,end,0.985,0.074,0.37,0.033,0.143);
        for(let j=0;j<2;j++) {
          const u=end+(j-0.5)*0.146;
          jug(b,c*u+t*(l-0.098),1,c*(l-0.098)-t*u,j+k+s.id,0.8+j*0.24);
        }
      }
    }
    const planks=Math.ceil(w*9);
    for(let i=0;i<planks;i++) box(i%3?0x99643d:0x89522e,-w+(i+0.5)*2*w/planks,h+0.01,0,
      2*w/planks,0.055,d*2+0.03);
    for (const i of [-1,0,1]) box(oak,0,h-0.072,i*d*0.8,w*2,0.121,0.102);
    if(s.type==='Cottage' || s.type==='Bakehouse' || s.type==='The Stag Inn') {
      // Tied bundles hang from the beams, clear of the aisle.
      for (let i=0;i<3;i++) {
        const x=-w+0.165+i*0.099,z=0.082;
        b.pole(ash,x,h-0.202,z,0.009,0.16);
        for(let j=0;j<4;j++) b.orb([0x758049,0x6a5931,0x576038,0x878846][j],
          x+Math.sin(2*j)*0.027,h-0.307-0.014*j,z+Math.cos(2*j)*0.029,0.031,0.089,0.033);
        b.pole(brass,x,h-0.248,z,0.035,0.025);
      }
    }
  }
  return {shell,dresser};
})();
