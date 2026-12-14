(() => {
  'use strict';
  const G = window.Godbelly;
  const {TAU} = G;
  const rgb = hex => [1,3,5].map(i => parseInt(hex.slice(i, i + 2),16) / 255);
  const col = Object.fromEntries(Object.entries({
    enamel:'#ece2bf', gold:'#ffcc78', orange:'#ff6433', red:'#ba3e35', ink:'#1c1930', dark:'#373246',
    silver:'#ada3ab', violet:'#b99ef5', lilac:'#ecceff', mint:'#70ffbd', ice:'#d8fff0', teal:'#168b81',
    coal:'#302238', flame:'#ff8733', white:'#fff3d1', shadow:'#605772', flesh:'#a35a75'
  }).map(([k,v]) => [k, rgb(v)]));
  const unit = v => {const d = Math.hypot(...v) || 1; return v.map(p => p / d);};
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const sub = (a,b) => a.map((v,i) => v-b[i]);
  class Mesh {
    constructor() {this.data = [];}
    vertex(p,n,c,e) {this.data.push(...p,...n,...c,e);}
    tri(a,b,c, color, glow = 0) {
      const n = unit(cross(sub(b,a),sub(c,a)));
      for (const v of [a,b,c]) this.vertex(v,n,color,glow);
    }
    quad(a,b,c,d,color,glow=0) {this.tri(a,b,c,color,glow);this.tri(a,c,d,color,glow);}
    ball(center, scale, color, seg = 15, rows = 9, glow = 0) {
      const sample = (i,j) => {
        const a = TAU * i / seg, b = Math.PI * (j / rows - .5);
        const u = [Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b)];
        return [u.map((v,k) => center[k] + v * scale[k]), unit(u.map((v,k) => v / scale[k]))];
      };
      for (let j=0;j<rows;j++) for (let i=0;i<seg;i++) {
        const a=sample(i,j), b=sample(i+1,j), c=sample(i+1,j+1), d=sample(i,j+1);
        for (const [p,n] of [a,d,c,a,c,b]) this.vertex(p,n,color,glow);
      }
    }
    // Tapered round sections along a piecewise-linear spine.
    stalk(points, radii, colors, sides=8, glow=0) {
      const rings = points.map((p,i) => {
        const tangent = unit(sub(points[Math.min(points.length-1,i+1)],points[Math.max(0,i-1)]));
        const ref = Math.abs(tangent[1]) > .85 ? [1,0,0] : [0,1,0];
        const right = unit(cross(tangent,ref)), up = cross(tangent,right);
        return Array.from({length:sides},(_,k) => {
          const a = k * TAU / sides;
          return p.map((v,d) => v + radii[i] * (right[d]*Math.cos(a)+up[d]*Math.sin(a)));
        });
      });
      for (let j=0;j<rings.length-1;j++) for (let i=0;i<sides;i++) {
        const n=(i+1)%sides;
        this.quad(rings[j][i],rings[j][n],rings[j+1][n],rings[j+1][i],colors[Math.min(j,colors.length-1)],glow);
      }
    }
    torus(radius, tube, color, segments, glow, start=0, end=TAU, depth=0) {
      const p = (i,j) => {
        const a=start+(end-start)*i/segments, b=TAU*j/6;
        return [(radius+tube*Math.cos(b))*Math.cos(a),(radius+tube*Math.cos(b))*Math.sin(a),depth+tube*Math.sin(b)];
      };
      for (let i=0;i<segments;i++) for (let j=0;j<6;j++) this.quad(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),color,glow);
    }
  }
  function ship() {
    const m=new Mesh(), c=col;
    const nose=[0,.02,1.87], ridge=[0,.34,.25], tail=[0,.18,-1.0], belly=[0,-.30,-.48];
    for (const k of [-1,1]) {
      const shoulder=[k*.42,.07,-.26], back=[k*.32,-.08,-1.04], side=[k*.28,-.10,.74];
      m.tri(nose,ridge,side,c.enamel); m.tri(side,ridge,shoulder,c.orange); m.tri(nose,side,belly,c.silver);
      m.tri(ridge,tail,shoulder,c.enamel); m.quad(shoulder,tail,back,belly,c.dark); m.tri(side,shoulder,belly,c.red);
      m.tri(back,tail,belly,c.ink);
      const root=[k*.24,.02,.58], tip=[k*1.48,-.08,-.82], trailing=[k*.66,-.08,-.72], rear=[k*.28,-.01,-.98];
      m.quad(root,tip,trailing,rear,c.orange); m.tri(root,rear,[k*.25,-.12,-.72],c.red);
      m.quad([k*.6,-.006,.15],[k*.81,-.023,-.08],[k*.84,-.06,-.72],[k*.63,-.05,-.71],c.enamel);
      m.tri([k*1.17,-.047,-.49],tip,[k*1.18,-.066,-.77],c.ink);
      m.stalk([[k*.54,.005,-1.12],[k*.54,.015,-.89],[k*.54,.035,-.22],[k*.54,.04,.17]],[.15,.18,.13,.035],[c.ink,c.silver,c.enamel],10);
      m.ball([k*.54,.005,-1.13],[.123,.12,.055],c.flame,10,5,.9);
      m.tri([k*.43,.1,-.43],[k*.62,.53,-.99],[k*.50,.08,-1.04],c.orange);
      m.tri([k*.54,.30,-.71],[k*.62,.53,-.99],[k*.58,.33,-.98],c.enamel);
    }
    m.ball([0,.26,.24],[.225,.145,.49],c.ink,12,7);
    m.tri([-.14,.358,.13],[-.087,.375,.40],[.07,.389,.35],c.teal,.38);
    m.ball([0,.22,-.54],[.155,.074,.23],c.dark,10,5);
    for (let i=0;i<3;i++) m.quad([-.12,.29,-.48-i*.07],[.12,.29,-.48-i*.07],[.11,.29,-.51-i*.07],[-.11,.29,-.51-i*.07],c.silver);
    return m;
  }
  function pickupRing() {
    const m=new Mesh();
    m.torus(1.43,.048,col.ice,64,.93);
    for (let i=0;i<4;i++) {
      const a=i*TAU/4;
      m.torus(1.53,.085,col.teal,9,.25,a+.12,a+.96,.07);
      m.torus(1.53,.047,col.mint,10,.95,a+.19,a+.82,-.025);
      const pos=(r,da,z)=>[Math.cos(a+da)*r,Math.sin(a+da)*r,z];
      m.tri(pos(1.39,-.09,-.04),pos(1.17,0,-.04),pos(1.39,.09,-.04),col.ice,.93);
    }
    return m;
  }
  function spore() {
    const m=new Mesh();
    m.ball([0,0,0],[.74,.74,.74],col.red,13,8);
    for (let i=0;i<17;i++) {
      const y=1-(i+.5)*2/17, r=Math.sqrt(1-y*y), a=i*2.39996;
      const u=[Math.cos(a)*r,y,Math.sin(a)*r], s=n=>u.map(v=>v*n);
      m.stalk([s(.57),s(.73),s(.88),s(1.3)],[.20,.16,.10,.009],[col.coal,col.orange,col.gold],6,.26);
    }
    m.torus(.79,.06,col.flame,34,.94,0,TAU,-.025);
    return m;
  }
  function valve() {
    const m=new Mesh();
    m.stalk([[-8.5,0,0],[-6,0,0],[-3.4,0,0],[0,0,0],[3.4,0,0],[6,0,0],[8.5,0,0]],
      [.46,.34,.21,.16,.21,.34,.46],[col.flesh,col.red,col.orange,col.orange,col.red,col.flesh],9,.34);
    for (let x=-8;x<8;x+=.74) {
      const angle=x*2.2, v=[x,.19*Math.cos(angle),.19*Math.sin(angle)];
      m.stalk([v,[x+.18,v[1]*1.8,v[2]*1.8],[x+.28,v[1]*2.8,v[2]*2.8]],[.09,.066,.005],[col.orange,col.enamel],5,.6);
    }
    m.stalk([[-8,0,-.12],[0,0,-.16],[8,0,-.12]],[.052,.047,.052],[col.gold,col.gold],6,.9);
    return m;
  }
  function tooth() {
    const m=new Mesh();
    m.ball([0,-.12,0],[.54,.28,.46],col.flesh,12,7);
    m.stalk([[0,-.10,0],[-.024,-.38,.01],[.015,-.78,.08],[.10,-1.20,.22],[.24,-1.60,.45],[.44,-1.91,.76]],
      [.40,.355,.28,.19,.088,.004],[col.silver,col.enamel,col.enamel,col.enamel,col.white],12);
    return m;
  }
  function medusa() {
    const m=new Mesh();
    m.ball([0,0,0],[.42,.53,.42],col.teal,10,7,.22);
    m.ball([0,-.28,-.14],[.23,.23,.24],col.mint,10,7,.86);
    for (let j=0;j<5;j++) {
      const a=j*TAU/5, u=Math.cos(a),v=Math.sin(a);
      m.stalk([[u*.28,-.19,v*.28],[u*.50,-.72,v*.45],[u*.31,-1.25,v*.37+.14],[u*.25,-1.60,v*.57+.38]],
        [.09,.06,.035,.005],[col.teal,col.mint,col.ice],5,.45);
    }
    return m;
  }
  const moon=new Mesh();
  moon.ball([0,0,0],[1,1,1],col.enamel,40,24,.14);
  const exhaust=new Mesh();
  for (const k of [-1,1]) {
    exhaust.stalk([[k*.54,.005,-1.15],[k*.54,.005,-1.34],[k*.54,.005,-1.9],[k*.54,.005,-2.46]],
      [.115,.14,.077,.002],[col.white,col.gold,col.orange],8,.98);
  }
  G.meshData = {ship:ship(), ring:pickupRing(), spore:spore(), valve:valve(), tooth:tooth(), medusa:medusa(), moon, exhaust};
})();
