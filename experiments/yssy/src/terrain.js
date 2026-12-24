import * as THREE from 'three';
import { tileToWorld, worldToTile } from './geo.js';
import { detailReady, tileBlob } from './imagery.js';
import { profile } from './graphics.js';
import { world, rawH, groundH, sdf, patch, WP_V, LAMP, NOISE, G_U } from './world.js';
// Streaming quadtree of aerial-imagery tiles draped over LiDAR. The shader replaces the photo on the airfield with
// procedural surfaces (concrete slabs, grooved asphalt, rubber, paint edges) and turns sub-sea-level ground into water.
const SEG = profile === 'low' ? 16 : 32,
  RZ = 11;
const limit = {
  low: { zoom: 15, requests: 3, tiles: 150, idle: 45, detail: 2.2 },
  laptop: { zoom: 17, requests: 5, tiles: 320, idle: 100, detail: 2.9 },
  high: { zoom: 19, requests: 8, tiles: 650, idle: 220, detail: 3.4 },
}[profile];
const idx = (() => {
  const a = [],
    n = SEG + 1;
  for (let j = 0; j < SEG; j++)
    for (let i = 0; i < SEG; i++) {
      const k = j * n + i;
      a.push(k, k + n, k + 1, k + 1, k + n, k + n + 1);
    }
  const sk = n * n;
  const E = [(i) => i, (i) => i * n + SEG, (i) => n * n - 1 - i, (i) => (SEG - i) * n];
  E.forEach((f, e) => {
    for (let i = 0; i < SEG; i++) {
      const a0 = f(i),
        a1 = f(i + 1),
        b0 = sk + e * n + i,
        b1 = b0 + 1;
      a.push(a0, a1, b0, b0, a1, b1);
    }
  });
  return new THREE.BufferAttribute(new Uint16Array(a), 1);
})();
const GLSL_SURF = /* glsl */ `
uniform vec4 uFootprint;
// Round off the rectangular footprint. Keep the ground under a low-flying
// jet clear all the way out to its 30 km turn-around, even on the short side.
float horizonFade() {
  float edge = length((vWP.xz - uFootprint.xy) * uFootprint.zw);
  float distant = smoothstep(500., 8000., length(vViewPosition));
  return smoothstep(mix(.95, .62, distant), mix(.99, .97, distant), edge);
}
uniform vec4 uRwA[3]; uniform vec4 uRwB[3]; uniform vec4 uMo[16]; uniform float uMw[16]; uniform int uMn; varying float vRH; vec3 gN; float gR; float gWater; float gEm;
float aaS(float d){ float w=max(fwidth(d)*.75,.004); return smoothstep(w,-w,d); }
float ln(float d,float c,float hw){ float w=max(fwidth(d)*.75,.004); float a=smoothstep(-hw-w,-hw+w,d-c)*smoothstep(hw+w,hw-w,d-c); return a*min(1.,2.*hw/max(w*1.2,2.*hw)); }
float gridLn(vec2 p,float s,float hw){ vec2 q=abs(fract(p/s+.5)-.5)*s; vec2 w=max(fwidth(p),vec2(.003)); vec2 a=smoothstep(hw+w,hw-w*.0,q)*min(vec2(1.),2.*hw/w); return max(a.x,a.y); }
vec3 surfaceColor(vec3 img,vec3 soft){ vec3 p=vWP; float dist=length(vViewPosition); gN=vec3(0.); gR=.93; gWater=0.; gEm=0.; float nr=1.-smoothstep(25.,140.,dist), vn=1.-smoothstep(5.,34.,dist);
  float il=dot(img,vec3(.3,.6,.1)); vec3 col=max(mix(vec3(il),img,1.2),0.)*.6/(1.+il*.75); float hn=0.; vec2 q=p.xz;
  if(vRH<0.){ gWater=smoothstep(0.,-.14,vRH); } if(max(abs(p.x),abs(p.z))>8960.&&vRH<3.){ float sl=dot(soft,vec3(.33)); gWater=max(gWater,smoothstep(.075,.045,sl)*step(soft.r,soft.b*1.12+.004)*smoothstep(3.,1.5,vRH)); }
  vec2 su=(q-uSR.xy)/uSR.zw; bool inS=su.x>0.&&su.y>0.&&su.x<1.&&su.y<1.; float big=fbm(q*.013),mid=fbm(q*.11+4.); float fine=nr>0.?vnoise(q*3.1)*.6+vnoise(q*11.)*.4:.5; float grain=vn>0.?vnoise(q*46.)*.6+vnoise(q*130.)*.4:.5;
  float green=smoothstep(-.012,.03,img.g-max(img.r*.94,img.b));
  for(int i=0;i<uMn;i++){ vec2 d=uMo[i].zw,o=q-uMo[i].xy; float l=length(d),t=dot(o,d)/l; if(t>-.1&&t<l+.1&&abs(o.x*d.y-o.y*d.x)/l<uMw[i]) discard; } // tunnel mouths away from the airfield
  if(inS){ vec4 a=(texture2D(tS1,su)-.50196)*32.,b=(texture2D(tS2,su)-.50196)*32.; if(b.r<0.) discard;
    float inA=smoothstep(1.5,-1.5,b.g),bare=0.;
    if(b.g<6.){ // airfield grass: photo tint, mown-stripe and blade detail; ghost aircraft in the photo are flattened out
      vec3 dry=mix(vec3(.098,.09,.042),vec3(.15,.13,.07),big), lush=mix(vec3(.048,.066,.022),vec3(.075,.09,.034),mid); vec3 g=mix(dry,lush,smoothstep(.3,.62,big*.6+mid*.4)); g=mix(g,col*.9,.45*smoothstep(.1,.04,abs(dot(img,vec3(.33))-.12))); g*=.78+.44*fine; g*=mix(1.,.62+.76*grain,vn); col=mix(col,g,inA*(1.-gWater)*smoothstep(0.,1.,vRH)); hn=fine*.05+grain*.03*vn; float mxc=max(soft.r,max(soft.g,soft.b)),sat=(mxc-min(soft.r,min(soft.g,soft.b)))/max(mxc,.01); bare=smoothstep(.235,.15,sat+(fine-.5)*.03)*inA*(1.-gWater)*smoothstep(0.,1.,vRH); }
    float ang=.2121; vec2 r=vec2(cos(ang)*q.x+sin(ang)*q.y,-sin(ang)*q.x+cos(ang)*q.y);
    vec3 asph=vec3(.062,.063,.066)*(.82+.36*mid)*(.86+.28*fine)*mix(1.,.62+.76*grain,vn); asph*=1.-.22*smoothstep(.55,.75,vnoise(q*.045+9.))*.8;
    float seam=ln(mod(r.x,4.2)-2.1,0.,.02)*nr*.4; vec3 as2=mix(asph,asph*.45,seam);
    vec2 sl=floor(r/6.1); float sh=h12(sl); vec3 conc=mix(vec3(.30,.293,.272),vec3(.385,.375,.35),sh*.55+big*.45); conc*=.86+.2*mid+.1*fine; conc*=mix(1.,.86+.28*grain,vn); conc*=1.-.42*gridLn(r,6.1,.028)*(1.-smoothstep(60.,420.,dist)); float oil=smoothstep(.66,.86,vnoise(q*.16+31.)*.6+vnoise(q*.7)*.4); conc*=1.-.42*oil*step(h12(floor(q/19.)),.7); float tyre=smoothstep(.72,.9,vnoise(vec2(r.x*.045,r.y*1.1))); conc*=1.-.16*tyre;
    { float lm=dot(soft,vec3(.33)); vec3 bc=mix(asph*1.5,conc*.94,smoothstep(.16,.34,lm)); col=mix(col,bc,bare); hn=mix(hn,fine*.004+grain*.004,bare); }
    // paved layers, bottom to top
    float dT=a.g,dR=a.r,dA=a.b,dS=a.a; float sh1=max(aaS(dT-7.),aaS(dR-7.5)); vec3 shd=asph*1.35+vec3(.012,.011,.008); col=mix(col,shd,sh1*inA*(1.-aaS(dA))); float pav=max(sh1*inA,bare);
    if(dS<1.){ float k=aaS(dS); col=mix(col,asph*1.28,k); pav=max(pav,k); }
    { float k=aaS(dA); col=mix(col,conc,k); pav=max(pav,k); hn=mix(hn,fine*.004+grain*.004,k); gR=mix(gR,.82,k); }
    { float k=aaS(dT)*(1.-aaS(dA+1.)); vec3 tw=as2*(1.-.3*smoothstep(4.6,3.2,abs(abs(dT+11.5)-5.))*.5); col=mix(col,tw,k); pav=max(pav,k);
      float ed=(ln(dT,-1.05,.09)+ln(dT,-1.5,.09))*step(1.,dA)*step(.8,dR); col=mix(col,vec3(.62,.42,.03)*(.75+.35*mid),ed*(.94-.25*fine)); }
    if(dS<1.&&dT>.5&&dR>.5&&dA>.3){ float ed=ln(dS,-.32,.055); col=mix(col,vec3(.6),ed*.75); }
    for(int i=0;i<3;i++){ vec2 d=uRwA[i].zw,o=q-uRwA[i].xy; float al=dot(o,d),ac=o.x*-d.y+o.y*d.x,L=uRwB[i].x; float aac=abs(ac); if(aac>32.||al<-320.||al>L+320.) continue; float dr=max(aac-22.5,max(-al,al-L));
      float k=aaS(dr); if(k>0.){ float gr=nr>0.?sin(al*165.)*.5+.5:.5; vec3 rc=vec3(.058,.059,.063)*(.85+.3*mid)*(.88+.24*fine)*mix(1.,.68+.64*grain,vn); rc*=mix(1.,.86+.2*gr,1.-smoothstep(4.,22.,dist)); float sm=ln(mod(ac+100.,3.75)-1.87,0.,.025)*nr; rc*=1.-.4*sm; rc*=.94+.12*h12(vec2(floor((ac+100.)/7.5),floor(al/240.)));
          float ta=al-uRwB[i].y,tb=L-uRwB[i].z-al; float rb=exp(-pow((ta-420.)/210.,2.))+exp(-pow((tb-420.)/210.,2.)); float trk=exp(-pow((aac-4.8)/2.4,2.))+.35*exp(-pow(aac/3.4,2.)); float st=.62+.55*vnoise(vec2(ac*2.6,al*.035)); rc=mix(rc,vec3(.017),clamp(rb*trk*st*.92,0.,.9)); rc=mix(rc,vec3(.028),.4*trk*st*.5); col=mix(col,rc,k); pav=max(pav,k); gR=mix(gR,.86-.16*clamp(rb*trk,0.,1.),k); hn=mix(hn,fine*.003+grain*.004,k); }
      else if((al<0.&&al>-uRwB[i].w-60.||al>L)&&aac<24.){ float ax=al<0.?-al:al-L; float len=al<0.?uRwB[i].w:300.; float inside=aaS(ax-len)*aaS(aac-23.); if(dS<2.){ vec3 bp=asph*1.05; float ch=fract((ax-aac)/30.); float w=max(fwidth((ax-aac)/30.),.001); float cv=smoothstep(.0,w,ch)*smoothstep(.05+w,.05,ch)*step(aac,20.); bp=mix(bp,vec3(.6,.42,.03)*(.7+.4*mid),cv*.9); col=mix(col,bp,aaS(dS)); } } }
    if(b.b<0.&&vRH>0.) col*=.5; col*=mix(1.,.72+.28*smoothstep(0.,2.6,b.b),step(0.,b.b)*step(b.b,2.6));
    if(b.a<0.) col=mix(col,vec3(.075)*(.8+.4*mid),.35*aaS(b.a));
    if(pav<.5&&vRH>0.) hn+=grain*.02*vn*green;
    if(uWet>0.){ float pud=smoothstep(.52,.62,mid*.6+big*.4)*pav; gR=mix(gR,mix(.42,.05,pud),uWet*max(pav,.3)); col*=1.-uWet*.38; hn*=1.-pud*uWet; }
  } else { col*=mix(1.,(.82+.36*fine)*mix(1.,.75+.5*grain,vn),nr*.8); hn=(fine*.05+grain*.03*vn)*nr*(.35+green); }
  if(nr>0.&&gWater<.5){ vec3 px=dFdx(p),py=dFdy(p); float hx=dFdx(hn),hy=dFdy(hn); vec3 up=vec3(0.,1.,0.); vec3 r1=cross(py,up),r2=cross(up,px); float dt=dot(px,r1); gN=-(sign(dt)*(hx*r1+hy*r2))/max(abs(dt),1e-7)*nr*.9; gN=clamp(gN,vec3(-1.),vec3(1.)); }
  if(gWater>0.){ float dp=max(-vRH,max(abs(p.x),abs(p.z))>8960.?2.5:0.); vec2 w=uWind; float ws=length(w); vec2 wd=w/max(ws,.01); vec2 g=vec2(0.); float am=.02+.011*min(ws,16.);
    for(int i=0;i<6;i++){ float f=float(i),s=.035*pow(1.93,f),an=(h12(vec2(f,3.))-.5)*2.; vec2 d=mat2(cos(an),sin(an),-sin(an),cos(an))*wd; float ft=1.-smoothstep(.25,1.6,s*dist*.0032*6.); if(ft<=0.) continue; vec2 pp=vec2(dot(q,d),dot(q,vec2(-d.y,d.x))*.45)*s; float sp=uTime*sqrt(9.8*s*6.28)*.16; float e=.08; float n0=vnoise(pp-vec2(sp,0.)),nx=vnoise(pp+vec2(e,0.)-vec2(sp,0.)),ny=vnoise(pp+vec2(0.,e)-vec2(sp,0.)); vec2 gg=vec2(nx-n0,(ny-n0)*.45)/e; g+=(gg.x*d+gg.y*vec2(-d.y,d.x))*am*ft*(i==0?.07:i==1?.15:i==2?.36:i==3?.75:1.); }
    gN=mix(gN,vec3(-g.x,0.,-g.y)*3.,gWater); vec3 deep=vec3(.006,.026,.034),shal=vec3(.045,.085,.075); vec3 wc=mix(shal,deep,smoothstep(.2,4.5,dp)); wc=mix(wc,img*vec3(.4,.5,.5),.34); float foam=smoothstep(.55,.8,vnoise(q*.9+vec2(uTime*.25,0.))*.5+vnoise(q*2.7-uTime*.2)*.5)*smoothstep(.5,.05,dp); foam+=smoothstep(.8,.9,vnoise(q*.16+wd*uTime*.3)*.5+vnoise(vec2(dot(q,wd)*1.7,dot(q,vec2(-wd.y,wd.x))*.6)-uTime*.5)*.5)*smoothstep(6.,14.,ws)*.7*(1.-smoothstep(300.,2500.,dist)); wc=mix(wc,vec3(.62),clamp(foam,0.,1.)*.75); col=mix(col,wc,gWater); gR=mix(gR,mix(.07,.36,smoothstep(30.,1800.,dist))+foam*.5,gWater); }
  return col; }
`;
export class Terrain {
  constructor(eng, base) {
    this.eng = eng;
    this.group = new THREE.Group();
    eng.scene.add(this.group);
    this.queue = [];
    this.active = 0;
    this.uploads = [];
    this.live = 0;
    this.K = limit.detail;
    this.frustum = new THREE.Frustum();
    this.clip = new THREE.Matrix4();
    this.maxPar = limit.requests;
    const A = world.air.runways;
    const U = {
      ...G_U,
      uRwA: {
        value: A.map(
          (r) => new THREE.Vector4(r.a[0], r.a[1], (r.b[0] - r.a[0]) / r.len, (r.b[1] - r.a[1]) / r.len),
        ),
      },
      uRwB: {
        value: A.map(
          (r) =>
            new THREE.Vector4(
              r.len,
              r.disp[0],
              r.disp[1],
              r.ids[0] === '16R' ? 200 : r.ids[0] === '07' ? 158 : 88,
            ),
        ),
      },
      uMo: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) },
      uMw: { value: new Float32Array(16) },
      uMn: { value: 0 },
    };
    this.U = U;
    // where the ground would cut through the inside of a tunnel near its mouth, it is left out
    const S = world.air.sdf,
      M = (this.mouths = []);
    for (const r of world.roads)
      if (r.t) {
        const p = r.p,
          top = r.c === 'service' && !r.a ? 4.4 : 6.3;
        for (let i = 0; i + 5 < p.length; i += 3) {
          if (p[i] > S.x0 && p[i] < S.x0 + S.w && p[i + 1] > S.z0 && p[i + 1] < S.z0 + S.h) continue;
          const L = Math.hypot(p[i + 3] - p[i], p[i + 4] - p[i + 1]),
            m = Math.max(1, Math.ceil(L / 1.5)),
            at = (t) => [
              p[i] + (p[i + 3] - p[i]) * t,
              p[i + 1] + (p[i + 4] - p[i + 1]) * t,
              p[i + 2] + (p[i + 5] - p[i + 2]) * t,
            ];
          let st = -1;
          for (let k = 0; k <= m; k++) {
            const [x, z, y] = at((k + 0.5) / m),
              d = groundH(x, z) - y,
              on = k < m && d > -0.4 && d < top;
            if (on && st < 0) st = k;
            if (!on && st >= 0) {
              const a = at(st / m),
                b = at(k / m);
              M.push({ x: a[0], z: a[1], dx: b[0] - a[0], dz: b[1] - a[1], w: r.w / 2 + 0.2 });
              st = -1;
            }
          }
        }
      }
    this.gray = new THREE.DataTexture(new Uint8Array([92, 98, 84, 255]), 1, 1);
    this.gray.colorSpace = THREE.SRGBColorSpace;
    this.gray.needsUpdate = true;
    const [tx, ty] = worldToTile(0, 0, RZ).map(Math.floor);
    this.roots = [];
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) this.roots.push(this.node(RZ, tx + i, ty + j, null));
    // The airport sits off centre in its tile. Use the actual bounds of the
    // base mosaic so the fade finishes inside every edge, including the skirts.
    const { x0, z0 } = this.roots[0];
    const { x1, z1 } = this.roots.at(-1);
    U.uFootprint = {
      value: new THREE.Vector4((x0 + x1) / 2, (z0 + z1) / 2, 2 / (x1 - x0), 2 / (z1 - z0)),
    };
    this.pool = [];
  }
  mat() {
    const m = this.pool.pop();
    if (m) return m;
    const q = new THREE.MeshStandardMaterial({ map: this.gray, roughness: 1, metalness: 0 });
    return patch(
      q,
      'terrain',
      (s) => {
        WP_V(s);
        s.vertexShader = s.vertexShader
          .replace('varying vec3 vWP;', 'varying vec3 vWP; varying float vRH; attribute float aH;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRH=aH;');
        s.fragmentShader = s.fragmentShader
          .replace('varying vec3 vWP;', 'varying vec3 vWP;\n' + LAMP + NOISE)
          .replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\n' + GLSL_SURF)
          .replace(
            '#include <map_fragment>',
            'diffuseColor.rgb=surfaceColor(texture2D(map,vMapUv).rgb,texture2D(map,vMapUv,3.5).rgb);',
          )
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
          .replace(
            '#include <normal_fragment_maps>',
            '#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(gN,0.)).xyz);',
          )
          .replace(
            '#include <lights_fragment_end>',
            '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse+=material.diffuseColor*lampIrr(vWP,vec3(0.,1.,0.))*(1.-gWater);',
          )
          .replace(
            '#include <opaque_fragment>',
            `#include <opaque_fragment>
            // Reserve negative alpha in the floating-point scene target for
            // terrain only. Premultiply here so its edge cannot leak into bloom.
            float fade = horizonFade();
            if (fade >= 1.) discard;
            if (fade > 0.) gl_FragColor = vec4(gl_FragColor.rgb * (1. - fade), -fade);`,
          );
      },
      this.U,
    );
  }
  node(z, x, y, p) {
    const [x0, z0] = tileToWorld(x, y, z),
      [x1, z1] = tileToWorld(x + 1, y + 1, z);
    const cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2;
    return { z, x, y, p, x0, z0, x1, z1, cx, cz, s: x1 - x0, st: 0, ch: null, mesh: null, tex: null, seen: 0 };
  }
  maxZ(n) {
    const d = Math.max(Math.abs(n.cx), Math.abs(n.cz)) - n.s / 2;
    return d < 2600 ? 21 : d < 8800 ? 19 : d < 14000 ? 17 : 15;
  }
  request(n, pr) {
    if (n.st === 0) {
      n.st = 1;
      n.pr = pr;
      this.queue.push(n);
    } else if (n.st === 1) n.pr = pr;
  }
  pump() {
    if (performance.now() < (this.hold || 0)) return;
    while (this.active < this.maxPar && this.uploads.length < 40 && this.queue.length) {
      let b = 0;
      for (let i = 1; i < this.queue.length; i++) if (this.queue[i].pr < this.queue[b].pr) b = i;
      const n = this.queue.splice(b, 1)[0];
      if ((n.z > 14 && (!detailReady() || n.seen < this.tick - 2)) || (n.seen < this.tick - 90 && n.z > RZ)) {
        n.st = 0;
        continue;
      }
      this.active++;
      tileBlob(n.z, n.x, n.y)
        .then((b) => (b && b.size ? createImageBitmap(b, { colorSpaceConversion: 'none' }) : null))
        .then((im) => {
          n.im = im;
          this.uploads.push(n);
        })
        .catch(() => {
          if (n.z > 14 && !detailReady()) {
            n.st = 0;
            return;
          }
          n.tries = (n.tries || 0) + 1;
          n.st = n.tries > 6 ? 3 : 0;
          this.hold =
            performance.now() +
            400 * 2 ** Math.min(4, n.tries); /* a network hiccup, not a missing tile: pause, then ask again */
        })
        .finally(() => {
          this.active--;
        });
    }
  }
  build(n) {
    const N = SEG + 1,
      V = N * N + 4 * N,
      P = new Float32Array(V * 3),
      Q = new Float32Array(V * 3),
      U = new Float32Array(V * 2),
      H = new Float32Array(V),
      st = n.s / SEG,
      stz = (n.z1 - n.z0) / SEG;
    let mn = 1e9,
      mx = -1e9;
    const e = Math.max(st, 3);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const k = j * N + i,
          x = n.x0 + i * st,
          z = n.z0 + j * stz,
          h = rawH(x, z),
          y =
            Math.max(0, h) -
            (st < 7 &&
            h > 0.3 &&
            (sdf(7, x, z) < 0.6 || sdf(3, x, z) < 0.4) &&
            sdf(2, x, z) > 1 &&
            sdf(1, x, z) > 1
              ? 0.22
              : 0);
        P[k * 3] = x - n.cx;
        P[k * 3 + 1] = y;
        P[k * 3 + 2] = z - n.cz;
        H[k] = h;
        if (y < mn) mn = y;
        if (y > mx) mx = y;
        U[k * 2] = i / SEG;
        U[k * 2 + 1] = j / SEG;
        const nx = (groundH(x - e, z) - groundH(x + e, z)) / (2 * e),
          nz = (groundH(x, z - e) - groundH(x, z + e)) / (2 * e),
          l = Math.hypot(nx, 1, nz);
        Q[k * 3] = nx / l;
        Q[k * 3 + 1] = 1 / l;
        Q[k * 3 + 2] = nz / l;
      }
    const sk = Math.max(0.6, n.s * 0.02),
      E = [(i) => i, (i) => i * N + SEG, (i) => N * N - 1 - i, (i) => (SEG - i) * N];
    E.forEach((f, q) => {
      for (let i = 0; i < N; i++) {
        const a = f(i),
          b = N * N + q * N + i;
        for (let c = 0; c < 3; c++) {
          P[b * 3 + c] = P[a * 3 + c];
          Q[b * 3 + c] = Q[a * 3 + c];
        }
        P[b * 3 + 1] -= sk;
        H[b] = H[a];
        U[b * 2] = U[a * 2];
        U[b * 2 + 1] = U[a * 2 + 1];
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Q, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    g.setAttribute('aH', new THREE.BufferAttribute(H, 1));
    g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(0, (mn + mx) / 2, 0),
      Math.hypot(n.s / 2, (n.z1 - n.z0) / 2, (mx - mn) / 2 + sk),
    );
    const m = this.mat();
    m.map = n.tex || this.gray;
    n.y0 = mn;
    n.y1 = mx;
    const o = (n.mesh = new THREE.Mesh(g, m));
    o.position.set(n.cx, 0, n.cz);
    o.receiveShadow = true;
    o.matrixAutoUpdate = false;
    o.updateMatrix();
    o.visible = false;
    this.group.add(o);
    this.live++;
  }
  free(n) {
    if (n.ch) {
      n.ch.forEach((c) => this.free(c));
      n.ch = null;
    }
    if (n.mesh) {
      this.group.remove(n.mesh);
      n.mesh.geometry.dispose();
      n.mesh.material.map = this.gray;
      this.pool.push(n.mesh.material);
      n.mesh = null;
      this.live--;
    }
    if (n.tex) {
      n.tex.dispose();
      n.tex.image?.close?.();
      n.tex = null;
    }
    n.st = 0;
  }
  update(cam, budget = 5) {
    this.tick = (this.tick || 0) + 1;
    for (let i = 0; i < budget && this.uploads.length; i++) {
      const n = this.uploads.shift();
      if (n.im) {
        const t = new THREE.Texture(n.im);
        t.colorSpace = THREE.SRGBColorSpace;
        t.flipY = false;
        t.anisotropy = 8;
        t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        t.generateMipmaps = true;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.needsUpdate = true;
        n.tex = t;
        n.im = null;
        this.eng.renderer.initTexture(t);
      } else if (n.p?.tex) n.st = 3;
      if (n.st !== 3) n.st = 2;
      if (n.st === 3 && n.z <= RZ) n.st = 2;
      if (n.st === 2) this.build(n);
    }
    if (this.tick % 12 === 1) {
      const c = cam.position,
        l = this.mouths
          .map((m) => [Math.hypot(m.x - c.x, m.z - c.z), m])
          .filter((m) => m[0] < 700)
          .sort((a, b) => a[0] - b[0])
          .slice(0, 16),
        U = this.U;
      l.forEach(([, m], i) => {
        U.uMo.value[i].set(m.x, m.z, m.dx, m.dz);
        U.uMw.value[i] = m.w;
      });
      U.uMn.value = l.length;
    }
    const px = cam.position.x,
      py = cam.position.y,
      pz = cam.position.z;
    {
      // at speed, load what is coming rather than what is underneath, and do not chase detail that would be gone before it arrived
      const now = performance.now(),
        o = (this.cm ||= { x: px, z: pz, t: now, vx: 0, vz: 0 }),
        h = (now - o.t) / 1000;
      if (h > 0.001) {
        const vx = (px - o.x) / h,
          vz = (pz - o.z) / h,
          k = Math.min(1, h * 3),
          far = Math.hypot(vx, vz) > 900;
        o.vx = far ? 0 : o.vx + (vx - o.vx) * k;
        o.vz = far ? 0 : o.vz + (vz - o.vz) * k;
        o.x = px;
        o.z = pz;
        o.t = now;
      }
    }
    const VX = this.cm.vx,
      VZ = this.cm.vz,
      sp = Math.hypot(VX, VZ),
      cap = sp < 60 ? 21 : sp < 120 ? 20 : sp < 210 ? 19 : 18,
      ax = sp > 60 ? px + VX * 2.6 : px,
      az = sp > 60 ? pz + VZ * 2.6 : pz,
      K = ((this.K * Math.max(0.6, Math.min(1.5, this.eng.H / 1500))) / Math.tan((cam.fov * Math.PI) / 360)) * 0.6;
    this.shown = 0;
    this.pending = 0;
    this.frustum.setFromProjectionMatrix(this.clip.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const maxZoom = detailReady() ? Math.min(cap, limit.zoom) : 14;
    const go = (n) => {
      n.seen = this.tick;
      let dx = Math.max(0, Math.abs(px - n.cx) - n.s / 2),
        dz = Math.max(0, Math.abs(pz - n.cz) - n.s / 2);
      if (ax !== px || az !== pz) {
        const ex = Math.max(0, Math.abs(ax - n.cx) - n.s / 2),
          ez = Math.max(0, Math.abs(az - n.cz) - n.s / 2);
        if (ex * ex + ez * ez < dx * dx + dz * dz) {
          dx = ex;
          dz = ez;
        }
      }
      const dy = Math.max(0, py - (n.y1 ?? 20)),
        d = Math.hypot(dx, dy, dz);
      this.request(n, d / n.s + (n.z === RZ ? -99 : 0));
      if (n.st !== 2) this.pending++;
      // Zooming in on a distant aircraft must not pull in a whole city of
      // photos. Refine visible ground patches only and keep their parents
      // on screen until all four children are ready.
      let split =
        n.st === 2 &&
        n.z < Math.min(maxZoom, this.maxZ(n)) &&
        d < n.s * (n.z < 14 ? Math.min(K, 4) : Math.min(K, limit.detail / 2)) &&
        (n.z < 14 || this.frustum.intersectsObject(n.mesh));
      if (split) {
        if (!n.ch) {
          n.ch = [];
          for (let i = 0; i < 4; i++) n.ch.push(this.node(n.z + 1, n.x * 2 + (i & 1), n.y * 2 + (i >> 1), n));
        }
        let ok = true;
        for (const c of n.ch) {
          if (c.st === 3) split = false;
          if (c.st !== 2) {
            ok = false;
            c.seen = this.tick;
            const cx = Math.max(0, Math.abs(px - c.cx) - c.s / 2),
              cz = Math.max(0, Math.abs(pz - c.cz) - c.s / 2);
            this.request(c, Math.hypot(cx, dy, cz) / c.s);
            this.pending++;
          }
        }
        if (split && ok) {
          if (n.mesh) n.mesh.visible = false;
          n.ch.forEach(go);
          return;
        }
      }
      if (n.mesh) {
        n.mesh.visible = true;
        this.shown++;
      }
      if (n.ch) n.ch.forEach((c) => this.hide(c));
    };
    this.roots.forEach(go);
    this.pump();
    if (this.tick % 45 === 0 && this.live > limit.tiles) {
      const sweep = (n) => {
        if (n.ch) {
          if (n.ch.every((c) => c.seen < this.tick - limit.idle && c.st !== 1)) {
            n.ch.forEach((c) => this.free(c));
            n.ch = null;
          } else n.ch.forEach(sweep);
        }
      };
      this.roots.forEach(sweep);
    }
  }
  hide(n) {
    if (n.mesh) n.mesh.visible = false;
    if (n.ch) n.ch.forEach((c) => this.hide(c));
  }
}
