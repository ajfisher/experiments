import { G_U } from './world.js';
import * as THREE from 'three';
import { NOISE, FSQ, ATMO, SKYLUT } from './glsl.js';
const D = Math.PI / 180,
  LAT = -33.9461,
  LON = 151.1772;
// NOAA solar position; moon to ~0.3 deg (low-precision Meeus), good enough to put it in the right part of the sky.
export function sunMoon(date) {
  const jd = date / 864e5 + 2440587.5,
    n = jd - 2451545,
    L = (280.46 + 0.9856474 * n) * D,
    g = (357.528 + 0.9856003 * n) * D,
    lam = L + (1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D,
    eps = (23.439 - 4e-7 * n) * D;
  const lst = ((280.46061837 + 360.98564736629 * n + LON) % 360) * D;
  const vec = (ra, dec) => {
    const H = lst - ra,
      la = LAT * D;
    const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H)),
      az = Math.atan2(
        -Math.sin(H) * Math.cos(dec),
        Math.sin(dec) * Math.cos(la) - Math.cos(dec) * Math.sin(la) * Math.cos(H),
      );
    return new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
  };
  const sun = vec(
    Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)),
    Math.asin(Math.sin(eps) * Math.sin(lam)),
  );
  const Lm = (218.316 + 13.176396 * n) * D,
    Mm = (134.963 + 13.064993 * n) * D,
    Fm = (93.272 + 13.22935 * n) * D,
    lm = Lm + 6.289 * D * Math.sin(Mm),
    bm = 5.128 * D * Math.sin(Fm);
  const x = Math.cos(bm) * Math.cos(lm),
    y = Math.cos(eps) * Math.cos(bm) * Math.sin(lm) - Math.sin(eps) * Math.sin(bm),
    z = Math.sin(eps) * Math.cos(bm) * Math.sin(lm) + Math.cos(eps) * Math.sin(bm);
  return {
    sun,
    moon: vec(Math.atan2(y, x), Math.asin(z)),
    phase: (((lm - lam) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI),
  };
}
export const E0 = 11; // solar illuminance in scene units
export class Sky {
  constructor(eng) {
    this.eng = eng;
    const { P, U } = eng,
      r = eng.renderer;
    this.wx = { layers: [], vis: 40000, wdir: 0, wspd: 0, gust: 0, rain: 0, qnh: 1013 };
    const RT = (w, h, wrap) =>
      new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
      });
    this.tT = RT(256, 64);
    this.tM = RT(32, 32);
    this.tS = RT(256, 192);
    this.mie = { value: 1.25 };
    this.mT = P(
      `varying vec2 vUv; ${ATMO} void main(){ float H=sqrt(Rt*Rt-Rg*Rg),rho=H*vUv.y,r=sqrt(rho*rho+Rg*Rg),dmin=Rt-r,dmax=rho+H,d=dmin+vUv.x*(dmax-dmin),mu=d==0.?1.:(H*H-rho*rho-d*d)/(2.*r*d); mu=clamp(mu,-1.,1.); float L=raySph(r,mu,Rt); vec3 o=vec3(0.); for(int i=0;i<40;i++){ float t=(float(i)+.5)/40.*L; o+=medium(sqrt(r*r+t*t+2.*r*mu*t)-Rg).ext*L/40.; } gl_FragColor=vec4(exp(-o),1.); }`,
      { uMie: this.mie },
    );
    this.mM = P(
      `varying vec2 vUv; ${ATMO} uniform sampler2D tT; vec3 Tr(float r,float mu){ return rayGround(r,mu)>0.?vec3(0.):texture2D(tT,tUv(r,mu)).rgb; }
      void main(){ float cs=vUv.x*2.-1.,r=Rg+.05+vUv.y*vUv.y*(Rt-Rg-.1); vec3 sd=vec3(sqrt(max(0.,1.-cs*cs)),cs,0.); vec3 L2=vec3(0.),F=vec3(0.); for(int i=0;i<8;i++) for(int j=0;j<8;j++){ float th=6.2831853*(float(i)+.5)/8.,ph=acos(1.-2.*(float(j)+.5)/8.); vec3 d=vec3(cos(th)*sin(ph),cos(ph),sin(th)*sin(ph)); float g=rayGround(r,d.y),L=g>0.?g:raySph(r,d.y,Rt); vec3 T=vec3(1.),l=vec3(0.),f=vec3(0.); for(int k=0;k<20;k++){ float t=(float(k)+.3)/20.*L,dt=L/20.; vec3 p=vec3(0.,r,0.)+d*t; float R=length(p); Med m=medium(R-Rg); vec3 st=exp(-m.ext*dt); vec3 S=(m.sR+m.sM)*Tr(R,dot(p,sd)/R)/(4.*3.14159265); vec3 e=max(m.ext,1e-7); l+=T*(S-S*st)/e; vec3 s=m.sR+m.sM; f+=T*(s-s*st)/e; T*=st; } if(g>0.){ vec3 p=vec3(0.,r,0.)+d*g; l+=T*Tr(Rg+.01,dot(p,sd)/Rg)*max(0.,dot(p,sd)/Rg)*.25/3.14159265; } L2+=l/64.; F+=f/64.; } gl_FragColor=vec4(L2/(1.-F),1.); }`,
      { tT: U(this.tT.texture), uMie: this.mie },
    );
    this.mS = P(
      `varying vec2 vUv; ${ATMO} uniform sampler2D tT,tM; uniform vec3 uSun; uniform float uH,uE; vec3 Tr(float r,float mu){ return rayGround(r,mu)>0.?vec3(0.):texture2D(tT,tUv(r,mu)).rgb; }
      void main(){ float az=pow((vUv.x-.004)/.992,2.)*3.14159265,v=vUv.y*2.-1.,el=sign(v)*v*v*1.5707963; vec3 d=vec3(cos(az)*cos(el),sin(el),sin(az)*cos(el)),s=vec3(sqrt(max(0.,1.-uSun.y*uSun.y)),uSun.y,0.); float r=Rg+uH; float g=rayGround(r,d.y),L=g>0.?g:raySph(r,d.y,Rt); float c=dot(d,s); vec3 T=vec3(1.),l=vec3(0.); const int N=36; float t=0.; for(int k=0;k<N;k++){ float a=float(k)/float(N),b=float(k+1)/float(N); a*=a; b*=b; float t0=a*L,t1=b*L,dt=t1-t0; vec3 p=vec3(0.,r,0.)+d*(t0+.3*dt); float R=length(p),h=R-Rg,mu=dot(p,s)/R; Med m=medium(h); vec3 st=exp(-m.ext*dt); vec3 ms=texture2D(tM,vec2(mu*.5+.5,sqrt(max(0.,(h-.05)/(Rt-Rg-.1))))).rgb; vec3 S=Tr(R,mu)*(m.sR*phR(c)+m.sM*phM(c))+ms*(m.sR+m.sM); l+=T*(S-S*st)/max(m.ext,1e-7); T*=st; } if(g>0.){ vec3 p=vec3(0.,r,0.)+d*g; float mu=dot(p,s)/Rg; l+=T*(Tr(Rg+.01,mu)*max(mu,0.)+texture2D(tM,vec2(mu*.5+.5,.02)).rgb*3.14)*vec3(.09,.1,.11)/3.14159265*1.4; } gl_FragColor=vec4(l*uE,1.); }`,
      {
        tT: U(this.tT.texture),
        tM: U(this.tM.texture),
        uSun: U(new THREE.Vector3()),
        uH: U(0.1),
        uE: U(E0),
        uMie: this.mie,
      },
    );
    // environment capture dome (IBL)
    const ds = new THREE.SphereGeometry(50, 48, 24);
    this.mDome = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        tSky: U(this.tS.texture),
        uSun: U(new THREE.Vector3()),
        uGround: U(new THREE.Vector3()),
        uCov: U(0),
        uCovC: U(new THREE.Vector3()),
        uAmb: U(new THREE.Vector3()),
      },
      vertexShader:
        'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 vD; ${SKYLUT} ${NOISE} uniform vec3 uGround,uCovC,uAmb; uniform float uCov; void main(){ vec3 d=normalize(vD); vec3 c=skyLum(vec3(d.x,max(d.y,.01),d.z)); float n=smoothstep(1.-uCov-.12,1.-uCov+.12,fbm(d.xz/(abs(d.y)+.18)*1.8)*1.25); c=mix(c,uCovC,n*smoothstep(.02,.2,d.y)); c+=uAmb; c=mix(c,uGround,smoothstep(.02,-.06,d.y)); gl_FragColor=vec4(c,1.); }`,
    });
    this.envScene = new THREE.Scene();
    this.envScene.add(new THREE.Mesh(ds, this.mDome));
    this.pm = new THREE.PMREMGenerator(r);
    if (eng.quality.clouds) this.initClouds();
    this.last = { t: -1e9 };
    this.pass(this.mT, this.tT);
    this.pass(this.mM, this.tM);
  }
  pass(m, t) {
    this.eng.pass(m, t);
  }
  initClouds() {
    const { P, U } = this.eng,
      r = this.eng.renderer,
      N = 96;
    this.t3 = new THREE.WebGL3DRenderTarget(N, N, N, { depthBuffer: false });
    const t = this.t3.texture;
    t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    const m = P(
      `varying vec2 vUv; uniform float uZ; vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
      float w(vec3 p,float n){ p*=n; vec3 i=floor(p),f=fract(p); float d=1.; for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 o=vec3(x,y,z),q=o+h33(mod(i+o,n))-f; d=min(d,dot(q,q)); } return 1.-sqrt(d); }
      float g(vec3 p,float n){ p*=n; vec3 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.); float r=0.; for(int k=0;k<8;k++){ vec3 o=vec3(k&1,(k>>1)&1,(k>>2)&1); vec3 q=h33(mod(i+o,n)+.5)*2.-1.; float d=dot(normalize(q),f-o); vec3 a=mix(1.-u,u,o); r+=d*a.x*a.y*a.z; } return r; }
      void main(){ vec3 p=vec3(vUv,uZ); float pe=0.,a=.55,f=4.; for(int i=0;i<4;i++){ pe+=a*g(p,f); a*=.5; f*=2.; } pe=clamp(pe*1.1+.5,0.,1.); float w0=w(p,4.)*.625+w(p,8.)*.25+w(p,16.)*.125,w1=w(p,8.)*.625+w(p,16.)*.25+w(p,24.)*.125; float pw=clamp((pe-(w0-1.)*.0-(1.-w0)*.55)/(1.-(1.-w0)*.55+.001),0.,1.); gl_FragColor=vec4(pw,w0,w1,pe); }`,
      { uZ: U(0) },
    );
    this.eng.quad.material = m;
    for (let i = 0; i < N; i++) {
      m.uniforms.uZ.value = (i + 0.5) / N;
      r.setRenderTarget(this.t3, i);
      r.render(this.eng.qs, this.eng.qc);
    }
    r.setRenderTarget(null);
    this.cu = {
      t3: U(t),
      tDepth: U(null),
      tHist: U(null),
      uPI: U(new THREE.Matrix4()),
      uCW: U(new THREE.Matrix4()),
      uPV: U(new THREE.Matrix4()),
      uCam: U(new THREE.Vector3()),
      tSky: U(this.tS.texture),
      uSun: U(new THREE.Vector3()),
      uLd: U(new THREE.Vector3()),
      uSC: U(new THREE.Vector3()),
      uAC: U(new THREE.Vector3()),
      uW: U(new THREE.Vector3()),
      uT: U(0),
      uFr: U(0),
      uL: U([new THREE.Vector4(), new THREE.Vector4()]),
      uBeta: U(1e-4),
      uReset: U(1),
      uOv: this.eng.mFinal.uniforms.uOv,
    };
    this.mC = P(
      `precision highp sampler3D; varying vec2 vUv; ${this.eng.DEPTH} ${NOISE} ${SKYLUT} uniform sampler3D t3; uniform sampler2D tHist; uniform mat4 uCW,uPV; uniform vec4 uOv; uniform vec3 uCam,uLd,uSC,uAC,uW; uniform float uT,uFr,uBeta,uReset; uniform vec4 uL[2];
      float dens(vec3 p,vec4 L,bool hi){ float h=(p.y-L.x)/L.y; if(h<0.||h>1.) return 0.; vec3 q=p+uW*uT; q.xz+=h*180.*normalize(uW.xz+.001); float c=vnoise(q.xz/5200.)*.6+vnoise(q.xz/1900.+7.)*.4; float cov=smoothstep(1.-L.z-.16,1.-L.z+.2,c); if(cov<=.01) return 0.; vec4 n=texture(t3,q/3100.); float base=n.r*.75+n.g*.35; float prof=smoothstep(0.,.09,h)*smoothstep(1.,mix(.35,.75,L.w),h); float d=clamp((base*prof-(1.-cov*.82))/(cov*.82+.02),0.,1.); if(d<=0.) return 0.; if(hi){ float e=texture(t3,q/640.).b; d=clamp((d-(1.-e)*.32*(1.-d))/(.75),0.,1.); } return d*cov; }
      float hg(float c,float g){ return (1.-g*g)/(12.566*pow(1.+g*g-2.*g*c,1.5)); }
      void main(){ vec4 q=uPI*vec4(vUv*2.-1.,.5,1.); vec3 rd=normalize(mat3(uCW)*(q.xyz/q.w)); float dz=texture2D(tDepth,vUv).r; float mx=isSky(dz)?1e6:length(vpos(vUv)); vec3 col=vec3(0.); float T=1.,wd=0.,ws=0.; float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*mod(uFr,64.),vec2(.06711056,.00583715)))); float cs=dot(rd,uLd), ph=mix(hg(cs,.72),hg(cs,-.18),.42)+.018;
        for(int k=0;k<2;k++){ vec4 L=uL[k]; if(L.z<=.01) continue; float a=(L.x-uCam.y)/rd.y,b=(L.x+L.y-uCam.y)/rd.y; float t0=max(0.,min(a,b)),t1=max(a,b); if(uCam.y>L.x&&uCam.y<L.x+L.y) t0=0.; t1=min(min(t1,mx<t0?1e6:mx),42000.); /* something nearer than the cloud is masked later at full detail, so nothing ghosts as it moves */ if(t1<=t0) continue; float n=clamp((t1-t0)/85.,22.,52.),dt=(t1-t0)/n,t=t0+dt*ig; for(int i=0;i<52;i++){ if(float(i)>=n||T<.02) break; vec3 p=uCam+rd*t; float d=dens(p,L,t<16000.); if(d>.004){ float od=0.; for(int j=1;j<=5;j++){ float s=float(j*j)*17.; od+=dens(p+uLd*s,L,j<3)*(float(2*j-1))*17.; } od*=.045; float h=(p.y-L.x)/L.y; float be=exp(-od),be2=exp(-od*.22)*.42; vec3 S=uSC*(be+be2)*ph*(1.-.75*exp(-d*7.))*1.9+uAC*(.45+.75*h)*.95; float e=d*.05*dt,st=exp(-e); vec3 fog=mix(skyLum(normalize(vec3(rd.x,max(rd.y,.02),rd.z))),uOv.rgb,uOv.a); float ft=exp(-uBeta*.55*t); S=mix(fog,S,ft); col+=T*S*(1.-st); wd+=t*T*(1.-st); ws+=T*(1.-st); T*=st; } t+=dt; } }
        float fade=1.; vec4 o=vec4(col,T); vec3 wp=uCam+rd*(ws>0.?wd/ws:20000.); vec4 pr=uPV*vec4(wp,1.); vec2 pu=pr.xy/pr.w*.5+.5; if(uReset<.5&&pr.w>0.&&all(greaterThan(pu,vec2(0.)))&&all(lessThan(pu,vec2(1.)))) o=mix(texture2D(tHist,pu),o,.12); gl_FragColor=o; }`,
      this.cu,
    );
  }
  setWeather(m) {
    const w = this.wx;
    if (!m) return;
    w.raw = m.rawOb;
    w.wdir = typeof m.wdir === 'number' ? m.wdir : 0;
    w.wspd = m.wspd || 0;
    w.gust = m.wgst || 0;
    w.temp = m.temp;
    w.dewp = m.dewp;
    w.humid =
      Math.max(
        0,
        Math.min(
          1,
          (100 * Math.exp((17.6 * m.dewp) / (243 + m.dewp) - (17.6 * m.temp) / (243 + m.temp)) - 30) / 50,
        ),
      ) || 0.5;
    w.qnh = m.altim || 1013;
    w.time = m.obsTime * 1000;
    const vs = String(m.visib ?? '6+'),
      v = parseFloat(vs) || 6;
    w.vis = vs.includes('+') || v >= 6 ? 42000 : v * 1609;
    if (/CAVOK/.test(w.raw)) w.vis = 48000;
    w.rain = /\+(TS)?(SH)?RA/.test(w.raw)
      ? 1
      : /(^|\s)-(SH)?RA|DZ/.test(w.raw)
        ? 0.3
        : /\s(TS|SH)*RA\b/.test(w.raw)
          ? 0.6
          : 0;
    if (w.rain) w.vis = Math.min(w.vis, 16000 - w.rain * 9000);
    const C = { FEW: 0.2, SCT: 0.42, BKN: 0.7, OVC: 0.98, VV: 1 };
    w.layers = (m.clouds || [])
      .filter((c) => C[c.cover])
      .map((c) => ({ cov: C[c.cover], base: Math.max(150, (c.base || 3000) * 0.3048), name: c.cover }))
      .slice(0, 2);
  }
  update(time, date, cam, force) {
    const { eng } = this,
      F = eng.mFinal.uniforms,
      { sun, moon, phase } = sunMoon(date);
    this.sun = sun;
    const alt = cam.position.y;
    const el = Math.asin(sun.y) / D;
    this.el = el;
    // CPU transmittance toward the sun for the direct light colour
    const T = [0, 0, 0];
    {
      const o = [0, 0, 0],
        R0 = 6360 + 0.05,
        mu = Math.max(sun.y, -0.03),
        L = -R0 * mu + Math.sqrt(R0 * R0 * (mu * mu - 1) + 6460 * 6460);
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) ** 2,
          b = ((i + 1) / 40) ** 2,
          t = ((a + b) / 2) * L,
          dt = (b - a) * L,
          h = Math.sqrt(R0 * R0 + t * t + 2 * R0 * mu * t) - 6360,
          dr = Math.exp(-h / 8),
          dm = Math.exp(-h / 1.2) * this.mie.value,
          dz = Math.max(0, 1 - Math.abs(h - 25) / 15);
        [5.802e-3, 13.558e-3, 33.1e-3].forEach((c, k) => {
          o[k] += (c * dr + (8.4e-3 * 0.6 + 3.996e-3 * 0.45) * dm + [0.65e-3, 1.881e-3, 0.085e-3][k] * dz) * dt;
        });
      }
      for (let k = 0; k < 3; k++) T[k] = Math.exp(-o[k]) * THREE.MathUtils.smoothstep(sun.y, -0.012, 0.02);
    }
    const ov = Math.min(
      1,
      this.wx.layers.reduce((a, l) => a + Math.max(0, l.cov - 0.35) * 1.3, 0),
    );
    this.overcast = ov;
    const fg = THREE.MathUtils.smoothstep(3200 - this.wx.vis, 0, 2600),
      tun = this.tun || 0,
      dim = (1 - 0.88 * ov) * (1 - 0.8 * fg);
    const night = THREE.MathUtils.smoothstep(-el, -4, 7);
    this.night = night;
    this.lampOn = THREE.MathUtils.smoothstep(-el, -3, 3);
    const moonUp = (Math.max(0, moon.y) * (1 - Math.cos(phase))) / 2;
    const useMoon = el < -3;
    const LD = useMoon && moonUp > 0.05 ? moon : sun;
    eng.sunDir.copy(sun);
    if (LD.y > 0.015) eng.lightDir.copy(LD);
    else eng.lightDir.set(LD.x, 0.015, LD.z).normalize();
    const col = useMoon
      ? [0.55 * moonUp * 0.035, 0.65 * moonUp * 0.035, 0.9 * moonUp * 0.035]
      : T.map((v) => v * E0 * dim);
    eng.suns.forEach((l) => l.color.setRGB(col[0], col[1], col[2], THREE.LinearSRGBColorSpace));
    this.sunCol = col;
    const key = Math.round(el * 8) + '|' + Math.round(alt / 250) + '|' + ov.toFixed(2) + '|' + this.wx.vis;
    if (key !== this.last.key || force) {
      this.last.key = key;
      this.mS.uniforms.uSun.value.copy(sun);
      this.mS.uniforms.uH.value = Math.max(0.06, alt / 1000);
      this.pass(this.mS, this.tS);
      const d = this.mDome.uniforms;
      d.uSun.value.copy(sun);
      const sk = 0.13 * E0 * Math.max(0.0, THREE.MathUtils.smoothstep(el, -7, 30));
      d.uCov.value = Math.max(
        fg * 1.1,
        this.wx.layers.length ? Math.min(0.97, Math.max(...this.wx.layers.map((l) => l.cov))) : 0,
      );
      const cb =
        (((col[1] * Math.max(0, sun.y)) / Math.PI) * 0.55 + sk * 0.16) * (useMoon ? 0.1 : 1) * (1 + 1.6 * fg);
      d.uCovC.value.set(cb * 1.02, cb, cb * 0.99);
      const g = ((Math.max(0, sun.y) * col[1]) / Math.PI + sk * 0.28) * 0.2 + 0.0006;
      d.uGround.value.set(g * 1.02, g, g * 0.9);
      d.uAmb.value.set(0.0045, 0.0052, 0.0078).multiplyScalar(night);
      const old = this.env;
      this.env = this.pm.fromScene(this.envScene, 0, 0.1, 100);
      eng.scene.environment = this.env.texture;
      old?.dispose();
    }
    eng.scene.environmentIntensity = 1 - 0.93 * tun;
    {
      const a = (this.amb ||= (() => {
        const q = new THREE.AmbientLight(0xfff1de, 0);
        eng.scene.add(q);
        return q;
      })());
      a.intensity = (tun * 1.5) / Math.max(0.4, F.uExp.value);
    }
    F.tSky.value = this.tS.texture;
    F.uSun.value.copy(sun);
    F.uSunC.value.set(...T).multiplyScalar(E0 * (1 - ov * 0.98));
    F.uMoon.value.copy(moon);
    F.uMoonPh.value = phase;
    F.uStar.value = night * (1 - ov);
    F.uNight.value = night;
    F.uBeta.value = 3.0 / this.wx.vis;
    F.uHs.value = THREE.MathUtils.lerp(1400, 130, fg);
    G_U.uFogB.value = (3 / this.wx.vis) * 0.5;
    {
      const cc = this.mDome.uniforms.uCovC.value,
        low = this.wx.layers.length ? this.wx.layers[0].base : 1e9;
      F.uOv.value.set(
        cc.x * 0.95,
        cc.y * 0.97,
        cc.z,
        THREE.MathUtils.smoothstep(ov, 0.45, 0.8) *
          (1 - THREE.MathUtils.smoothstep(alt, low * 0.8, low + 500)) *
          0.96,
      );
      const s = Math.max(0, sun.y),
        m = Math.max(col[0], col[1], col[2]),
        b = Math.max(cc.y * 0.9, THREE.MathUtils.smoothstep(el, -8, 25) * E0 * 0.05),
        wr = m > 0 ? 1 - THREE.MathUtils.smoothstep(s, 0.05, 0.4) : 0;
      F.uFg.value.set(b * (1 + 0.12 * wr), b, b * (1.02 - 0.16 * wr), fg * 0.9);
    }
    F.uRain.value = this.wx.rain;
    F.uFogTint.value.set(0.012, 0.0095, 0.0068).multiplyScalar(night * 0.55);
    const e = THREE.MathUtils.clamp(el, -12, 60);
    const day = THREE.MathUtils.smoothstep(e, -6, 22);
    F.uExp.value =
      THREE.MathUtils.lerp(3.3, 0.64, Math.pow(day, 0.42)) * (1 + ov * 0.7 * day) * (this.expBias || 1);
    F.uBloomK.value = THREE.MathUtils.lerp(0.028, 0.11, night);
  }
  clouds(time, r, c) {
    const F = this.eng.mFinal.uniforms,
      on = this.eng.quality.clouds && this.wx.layers.length > 0;
    F.uCloudOn.value = on ? 1 : 0;
    if (!on) return;
    const W = Math.max(8, (this.eng.W * (this.eng.W > 2400 ? 0.28 : 0.42)) | 0),
      H = Math.max(8, ((W * this.eng.H) / this.eng.W) | 0),
      u = this.cu;
    if (!this.cA || this.cA.width !== W || this.cA.height !== H) {
      this.cA?.dispose();
      this.cB?.dispose();
      const o = {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
      };
      this.cA = new THREE.WebGLRenderTarget(W, H, o);
      this.cB = new THREE.WebGLRenderTarget(W, H, o);
      u.uReset.value = 1;
    }
    const wa = (this.wx.wdir + 180) * D,
      sp = Math.max(4, this.wx.wspd * 0.514 * 1.3);
    u.uW.value.set(-Math.sin(wa) * sp, 0, Math.cos(wa) * sp);
    u.uT.value = time;
    u.uFr.value++;
    this.wx.layers.forEach((l, i) =>
      u.uL.value[i].set(
        l.base,
        l.cov > 0.9 ? 620 : l.base > 3500 ? 420 : 520 + 700 * (1 - Math.abs(l.cov - 0.5)),
        l.cov > 0.9 ? 1.12 : l.cov * 0.74 + 0.05,
        l.cov > 0.85 ? 1 : 0,
      ),
    );
    if (this.wx.layers.length < 2) u.uL.value[1].z = 0;
    u.uSun.value.copy(this.sun);
    u.uLd.value.copy(this.eng.lightDir);
    const s = this.sunCol,
      ov = 1 / (1 - 0.88 * this.overcast);
    u.uSC.value.set(s[0] * ov, s[1] * ov, s[2] * ov).multiplyScalar(1);
    const day = THREE.MathUtils.smoothstep(this.el, -8, 25),
      a = E0 * 0.062 * day;
    u.uAC.value.set(
      a * 0.86 + 0.006 * this.night * 1.1,
      a * 0.97 + 0.005 * this.night,
      a * 1.12 + 0.0045 * this.night,
    );
    u.uBeta.value = 3 / this.wx.vis;
    u.tDepth.value = this.eng.rt.depthTexture;
    u.uPI.value.copy(c.projectionMatrixInverse);
    u.uCW.value.copy(c.matrixWorld);
    u.uCam.value.setFromMatrixPosition(c.matrixWorld);
    u.tHist.value = this.cB.texture;
    this.eng.pass(this.mC, this.cA);
    u.uPV.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    u.uReset.value = 0;
    F.tCloud.value = this.cA.texture;
    F.uCL.value = u.uL.value;
    [this.cA, this.cB] = [this.cB, this.cA];
  }
}
