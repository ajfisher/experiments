import * as THREE from 'three';
import { graphics } from './graphics.js';
import { NOISE, FSQ, SKYLUT } from './glsl.js';

// ---- Cascaded sun shadows -------------------------------------------------------------------------------------------
// N directional lights share one direction. Only light 0 contributes radiance; every lit material picks the tightest
// cascade that contains the fragment and cross-fades to the next, so no per-material set-up is needed.
{
  const C = THREE.ShaderChunk,
    s = C.lights_fragment_begin,
    a = s.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'),
    b = s.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  if (a < 0 || b < 0) throw new Error('three.js light chunk layout changed');
  C.lights_fragment_begin =
    s.slice(0, a) +
    /* glsl */ `
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  DirectionalLight directionalLight = directionalLights[ 0 ];
  getDirectionalLightInfo( directionalLight, directLight );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if ( receiveShadow ) { float csmW = 0.0, csmS = 0.0;
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
      if ( csmW < 0.999 ) { vec3 cc = vDirectionalShadowCoord[ i ].xyz; vec2 ce = abs( cc.xy - 0.5 ) * 2.0; float cw = ( 1.0 - smoothstep( 0.84, 0.97, max( ce.x, ce.y ) ) ) * step( 0.0, cc.z ) * step( cc.z, 1.0 ) * ( 1.0 - csmW );
        if ( cw > 0.0 ) { csmS += cw * getShadow( directionalShadowMap[ i ], directionalLightShadows[ i ].shadowMapSize, directionalLightShadows[ i ].shadowIntensity, directionalLightShadows[ i ].shadowBias, directionalLightShadows[ i ].shadowRadius, vDirectionalShadowCoord[ i ] ); csmW += cw; } }
    }
    #pragma unroll_loop_end
    directLight.color *= csmS + 1.0 - csmW; }
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
` +
    s.slice(b);
}

export const LAYER_BIG = 2; // casts into the distant cascades (buildings, terminals, aircraft)
export function bigCaster(o) {
  o.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = true;
      m.layers.enable(LAYER_BIG);
    }
  });
  return o;
}

export class Engine {
  constructor(canvas) {
    const r = (this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      reversedDepthBuffer: true,
      powerPreference: 'high-performance',
      stencil: false,
    }));
    this.rev = r.capabilities.reversedDepthBuffer;
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.info.autoReset = false;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.12, 90000);
    this.scene.add(this.camera);
    this.quality = { scale: 1, ao: graphics.effects, clouds: graphics.effects, bloom: graphics.effects };
    this.frame = 0;
    this.suns = graphics.shadows.map((size, i) => {
      const l = new THREE.DirectionalLight(0xffffff, 1);
      l.castShadow = true;
      l.shadow.mapSize.set(size, size);
      l.shadow.radius = [2.4, 1.8, 1.5, 1.2][i];
      l.shadow.autoUpdate = false;
      l.shadow.needsUpdate = true;
      if (i >= 2) l.shadow.camera.layers.set(LAYER_BIG);
      this.scene.add(l, l.target);
      return l;
    });
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.lightDir = new THREE.Vector3(0, 1, 0);
    this._m = new THREE.Matrix4();
    this._v = new THREE.Vector3();
    this.initPost();
  }
  updateShadows(focus, fwd, agl) {
    const s = 1 + Math.max(0, agl - 6) / 45,
      R = [16 + Math.min(agl, 60) * 0.25, 70 * Math.min(s, 9), 330 * Math.min(s, 5), 1700 + agl * 1.2],
      L = this.lightDir,
      up = Math.abs(L.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const m = this._m.lookAt(L, new THREE.Vector3(), up),
      inv = m.clone().invert();
    this.suns.forEach((l, i) => {
      const every = [1, 1, 3, 8][i];
      if ((this.frame + i) % every && this.frame > 10 && !this.forceShadow) return;
      const r = R[i],
        c = this._v.copy(focus).addScaledVector(fwd, r * 0.62);
      if (i > 0) c.y -= Math.min(agl, r * 0.7) * 0.8;
      const n = l.shadow.mapSize.x,
        tx = (2 * r) / n;
      c.applyMatrix4(inv);
      c.x = Math.round(c.x / tx) * tx;
      c.y = Math.round(c.y / tx) * tx;
      c.applyMatrix4(m);
      const D = r * 1.4 + 500;
      l.target.position.copy(c);
      l.position.copy(c).addScaledVector(L, D);
      l.target.updateMatrixWorld();
      l.updateMatrixWorld();
      const k = l.shadow.camera;
      k.left = -r;
      k.right = r;
      k.top = r;
      k.bottom = -r;
      k.near = 1;
      k.far = D * 2;
      k.updateProjectionMatrix();
      l.shadow.bias = -(0.35 * tx + 0.02) / (D * 2);
      l.shadow.normalBias = tx * 1.5;
      l.shadow.needsUpdate = true;
    });
    this.forceShadow = false;
  }
  initPost() {
    const q = new THREE.PlaneGeometry(2, 2);
    this.qs = new THREE.Scene();
    this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(q);
    this.quad.frustumCulled = false;
    this.qs.add(this.quad);
    const P = (f, u, d = {}) =>
      new THREE.ShaderMaterial({
        vertexShader: FSQ,
        fragmentShader: f,
        uniforms: u,
        defines: { ...(this.rev ? { REV: 1 } : {}), ...d },
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      });
    const U = (v) => ({ value: v });
    this.P = P;
    this.U = U;
    const DEPTH = `uniform sampler2D tDepth; uniform mat4 uPI; vec3 vpos(vec2 uv){ float d=texture2D(tDepth,uv).r;
      #ifdef REV
      vec4 p=uPI*vec4(uv*2.-1.,d,1.);
      #else
      vec4 p=uPI*vec4(uv*2.-1.,d*2.-1.,1.);
      #endif
      return p.xyz/p.w; } bool isSky(float d){
      #ifdef REV
      return d<=0.;
      #else
      return d>=1.;
      #endif
      }`;
    this.DEPTH = DEPTH;
    this.mAO = P(
      `varying vec2 vUv; ${DEPTH} uniform vec2 uPx; uniform float uPS; ${NOISE}
      // Read depth and position at the centre of a real pixel. Reading between pixels makes flat ground shade itself, which shows as level bands across the screen.
      vec3 vps(vec2 uv){ vec2 s=vec2(textureSize(tDepth,0)); ivec2 i=ivec2(clamp(uv*s,vec2(0.),s-1.)); vec2 q=(vec2(i)+.5)/s; float d=texelFetch(tDepth,i,0).r;
        #ifdef REV
        vec4 p=uPI*vec4(q*2.-1.,d,1.);
        #else
        vec4 p=uPI*vec4(q*2.-1.,d*2.-1.,1.);
        #endif
        return p.xyz/p.w; }
      void main(){ float d0=texture2D(tDepth,vUv).r; if(isSky(d0)){ gl_FragColor=vec4(1.,0.,0.,1.); return; } vec3 P=vps(vUv); float dist=-P.z; if(dist>900.){ gl_FragColor=vec4(1.,dist,0.,1.); return; }
        vec3 r=vps(vUv+vec2(uPx.x,0.))-P,l=P-vps(vUv-vec2(uPx.x,0.)),u=vps(vUv+vec2(0.,uPx.y))-P,b=P-vps(vUv-vec2(0.,uPx.y)); vec3 dx=abs(r.z)<abs(l.z)?r:l,dy=abs(u.z)<abs(b.z)?u:b; vec3 N=normalize(cross(dx,dy));
        float R=clamp(dist*.06,.7,7.), rp=min(R*uPS/dist,.16); float a0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*3.14159, occ=0.; float j=h12(gl_FragCoord.xy+3.7);
        for(int i=0;i<4;i++){ float a=a0+float(i)*.7853982; vec2 dir=vec2(cos(a),sin(a)*uPx.y/uPx.x); for(int s=-1;s<=1;s+=2){ float hz=.06; for(int k=1;k<=4;k++){ float t=(float(k)-.5*j)/4.; vec3 V=vps(vUv+dir*float(s)*rp*t*t*1.2)-P; float L=length(V),c=dot(V,N)/(L+1e-4); float w=clamp(1.-L/R,0.,1.); hz=max(hz,c*w+hz*(1.-w)*.0); } occ+=hz-.06; } }
        gl_FragColor=vec4(pow(clamp(1.-occ/8.*1.55,0.,1.),1.3),dist,0.,1.); }`,
      { tDepth: U(null), uPI: U(new THREE.Matrix4()), uPx: U(new THREE.Vector2()), uPS: U(1) },
    );
    this.mBlur = P(
      `varying vec2 vUv; uniform sampler2D tA; uniform vec2 uD; void main(){ vec2 c=texture2D(tA,vUv).rg; float s=c.r,w=1.; for(int i=-3;i<=3;i++){ if(i==0) continue; vec2 q=texture2D(tA,vUv+uD*float(i)).rg; float k=exp(-float(i*i)*.12)*exp(-abs(q.g-c.g)/(c.g*.012+.03)); s+=q.r*k; w+=k; } gl_FragColor=vec4(s/w,c.g,0.,1.); }`,
      { tA: U(null), uD: U(new THREE.Vector2()) },
    );
    this.mDown = P(
      `varying vec2 vUv; uniform sampler2D tA; uniform vec2 uPx; uniform float uFirst; vec3 S(vec2 o){ vec3 c=texture2D(tA,vUv+o*uPx).rgb; c=min(c,vec3(300.)); return c; } void main(){ vec3 a=S(vec2(-1,-1)),b=S(vec2(1,-1)),c=S(vec2(-1,1)),d=S(vec2(1,1)),e=S(vec2(0)); vec3 f=S(vec2(-2,0)),g=S(vec2(2,0)),h=S(vec2(0,-2)),i=S(vec2(0,2)); if(uFirst>.5){ // Karis average tames fireflies
        #define K(x) (x)/(1.+max(x.r,max(x.g,x.b)))
        vec3 m=(K(a)+K(b)+K(c)+K(d))*.2+K(e)*.2; gl_FragColor=vec4(m/(1.-min(.98,max(m.r,max(m.g,m.b)))),1.); } else gl_FragColor=vec4((a+b+c+d)*.125+e*.2+(f+g+h+i)*.075,1.); }`,
      { tA: U(null), uPx: U(new THREE.Vector2()), uFirst: U(0) },
    );
    this.mUp = P(
      `varying vec2 vUv; uniform sampler2D tA,tB; uniform vec2 uPx; uniform float uK; void main(){ vec3 s=texture2D(tA,vUv).rgb*4.; s+=(texture2D(tA,vUv+vec2(uPx.x,0)).rgb+texture2D(tA,vUv-vec2(uPx.x,0)).rgb+texture2D(tA,vUv+vec2(0,uPx.y)).rgb+texture2D(tA,vUv-vec2(0,uPx.y)).rgb)*2.; s+=texture2D(tA,vUv+uPx).rgb+texture2D(tA,vUv-uPx).rgb+texture2D(tA,vUv+vec2(uPx.x,-uPx.y)).rgb+texture2D(tA,vUv+vec2(-uPx.x,uPx.y)).rgb; gl_FragColor=vec4(mix(texture2D(tB,vUv).rgb,s/16.,uK),1.); }`,
      { tA: U(null), tB: U(null), uPx: U(new THREE.Vector2()), uK: U(0.6) },
    );
    this.mFinal = P(
      `varying vec2 vUv; ${DEPTH} ${NOISE} ${SKYLUT}
      uniform sampler2D tC,tAO,tBloom,tCloud; uniform mat4 uCW; uniform vec3 uCam,uSunC,uMoon,uFogTint; uniform vec4 uOv,uFg; uniform float uExp,uBeta,uHs,uNight,uTime,uBloomK,uAOK,uCloudOn,uRain,uIn,uStar,uMoonPh; uniform vec2 uPx; uniform vec4 uCL[2];
      // Clouds only cover what is beyond them: distance along this ray to the nearest cloud layer
      vec4 cloud(vec3 rd,float dist,bool sky){ vec4 cl=texture2D(tCloud,vUv); if(sky) return cl; float n=1e9; for(int k=0;k<2;k++){ vec4 L=uCL[k]; if(L.z<=.01) continue; float a=(L.x-uCam.y)/rd.y,b=(L.x+L.y-uCam.y)/rd.y; if(max(a,b)>0.) n=min(n,max(0.,min(a,b))); } return mix(vec4(0.,0.,0.,1.),cl,smoothstep(n,n+250.,dist)); }
      vec3 agx(vec3 v){ v=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*v; v=clamp((log2(max(v,1e-10))+12.47393)/(4.026069+12.47393),0.,1.); vec3 x2=v*v,x4=x2*x2; v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232; float l=dot(v,vec3(.2126,.7152,.0722)); v=pow(max(v,0.),vec3(1.18)); v=l+1.32*(v-l); v=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*v; return clamp(v,0.,1.); }
      // Some ground fragments fade into the atmosphere. Apply the same weather
      // to both contributions, with each layer's own depth and coverage.
      vec3 weather(vec3 c, vec3 dir, float dist, bool sky, float coverage) {
        vec4 cl = vec4(0., 0., 0., 1.);
        if (uCloudOn > .5) cl = cloud(dir, dist, sky);
        if (uFg.a > .3) c = c * cl.a + cl.rgb * coverage;
        if (!sky || uFg.a > 0.) {
          // Exponential height fog, coloured by the sky behind it.
          if (sky) dist = min(60000., uHs * 7. / max(dir.y, .002));
          float y0 = max(uCam.y, 0.), dy = dir.y * dist;
          float k = abs(dy) < 1. ? 1. : (1. - exp(-clamp(dy / uHs, -40., 40.))) / (dy / uHs);
          float od = uBeta * exp(-y0 / uHs) * dist * k;
          vec3 T = exp(-od * vec3(.86, 1., 1.22));
          vec3 fd = normalize(vec3(dir.x, max(dir.y, .015) + .03, dir.z));
          vec3 fc = mix(skyLum(fd), uOv.rgb * .92, uOv.a) + uFogTint;
          fc = mix(fc, uFg.rgb + uFogTint, uFg.a);
          c = c * T + fc * (1. - T) * coverage;
        }
        if (uFg.a <= .3) c = c * cl.a + cl.rgb * coverage;
        return c;
      }
      vec3 atmosphere(vec3 c, vec3 dir) {
        c+=skyLum(dir)+uNight*(vec3(.0042,.0033,.0026)*exp(-max(dir.y,0.)*6.)+vec3(.0005,.0007,.0013)); float cs=dot(dir,uSun); if(dir.y>-.02){ c+=uSunC*smoothstep(.99997,.999986,cs)*900.;
            if(uStar>.001){ vec3 sd=dir; float a=uTime*.00007; sd.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*sd.xz; vec3 g=sd*260.,gi=floor(g); float h=h13(gi); vec3 ctr=(gi+.3+.4*vec3(h13(gi+1.),h13(gi+2.),h13(gi+3.)))/260.; float sp=smoothstep(.0016,.0,length(sd-normalize(ctr)*length(ctr)*1.)); c+=step(.9935,h)*sp*uStar*mix(vec3(.7,.8,1.),vec3(1.,.85,.6),h13(gi+9.))*(.2+3.*pow(h13(gi+5.),6.))*.05*smoothstep(0.,.2,dir.y);
              float mc=dot(dir,uMoon); if(mc>.99997) { vec3 mx=normalize(cross(uMoon,vec3(0,1,0))),my=cross(mx,uMoon); vec2 mp=vec2(dot(dir,mx),dot(dir,my))/.0077; float r2=dot(mp,mp); if(r2<1.){ vec3 n=vec3(mp,sqrt(1.-r2)); float lit=smoothstep(-.05,.15,dot(n,vec3(sin(uMoonPh),0.,-cos(uMoonPh)))); c+=lit*(.6+.4*vnoise(mp*4.+3.))*vec3(1.,.96,.88)*uStar*.35; } } c+=vec3(.5,.55,.7)*pow(max(mc,0.),900.)*.01*uStar; } }
        return mix(c, uOv.rgb, uOv.a);
      }
      void main() {
        vec4 scene = texture2D(tC, vUv);
        bool sky = isSky(texture2D(tDepth, vUv).r);
        vec3 dir, c = vec3(0.);
        // Negative alpha is the terrain shader's sky fraction. It never
        // applies to the aircraft being followed, even outside the map.
        float fade = sky ? 1. : clamp(-scene.a, 0., 1.);
        if (sky) {
          vec4 q = uPI * vec4(vUv * 2. - 1., .5, 1.);
          dir = normalize(mat3(uCW) * (q.xyz / q.w));
        } else {
          vec3 ray = mat3(uCW) * vpos(vUv);
          float dist = length(ray);
          dir = ray / dist;
          float ao = texture2D(tAO, vUv).r;
          ao = mix(1., ao, uAOK * (1. - smoothstep(300., 900., dist)));
          float lum = dot(scene.rgb, vec3(.3, .6, .1)) * uExp;
          c = scene.rgb * mix(ao, 1., smoothstep(1.1, 2.8, lum) * .6);
          // Looking back from outside the map, let distant ground features
          // disappear together. Keep the sky clear around high aircraft.
          float haze = smoothstep(24000., 48000., dist) * (1. - smoothstep(600., 1600., uCam.y + ray.y));
          c *= 1. - haze;
          fade = mix(fade, 1., haze);
          c = weather(c, dir, dist, false, 1. - fade);
        }
        if (fade > 0.) {
          vec3 background = atmosphere(sky ? scene.rgb : vec3(0.), dir);
          c += weather(background, dir, 1e6, true, 1.) * fade;
        }
        if(uRain>0.){ vec2 q=vUv*vec2(1./uPx.x,1./uPx.y)/900.; float r=0.; for(int i=0;i<3;i++){ float f=float(i)+1.; vec2 p=q*vec2(34.*f,2.2*f); p.x+=q.y*(3.+f)*1.2; p.y+=uTime*(7.+f*2.); vec2 id=floor(p); float h=h12(id+f*17.); r+=step(1.-.24*uRain,h)*smoothstep(.5,.0,abs(fract(p.x)-.5)*6.)*smoothstep(0.,.3,fract(p.y))*smoothstep(1.,.5,fract(p.y))*.35/f; } c+=r*(skyLum(vec3(0,1,0))+.02)*.4; }
        c=mix(c,texture2D(tBloom,vUv).rgb,uBloomK); c*=uExp; vec2 vv=vUv-.5; c*=1.-dot(vv,vv)*.42; c=agx(c); c=mix(c,c*c*(3.-2.*c),.18); c+=(h12(gl_FragCoord.xy+fract(uTime)*61.)-.5)/200.; gl_FragColor=vec4(pow(max(c,0.),vec3(1./1.0)),1.); }`,
      {
        tC: U(null),
        tDepth: U(null),
        tAO: U(null),
        tBloom: U(null),
        tCloud: U(null),
        uCL: U([new THREE.Vector4(), new THREE.Vector4()]),
        tSky: U(null),
        uPI: U(new THREE.Matrix4()),
        uCW: U(new THREE.Matrix4()),
        uCam: U(new THREE.Vector3()),
        uSun: U(new THREE.Vector3()),
        uSunC: U(new THREE.Vector3()),
        uMoon: U(new THREE.Vector3(0, 1, 0)),
        uFogTint: U(new THREE.Vector3()),
        uOv: U(new THREE.Vector4()),
        uFg: U(new THREE.Vector4()),
        uExp: U(0.3),
        uBeta: U(1e-4),
        uHs: U(1400),
        uNight: U(0),
        uTime: U(0),
        uBloomK: U(0.06),
        uAOK: U(1),
        uCloudOn: U(0),
        uRain: U(0),
        uIn: U(0),
        uStar: U(0),
        uMoonPh: U(0),
        uPx: U(new THREE.Vector2()),
      },
    );
  }
  resize(w, h, dpr) {
    // Cap the actual pixel count, especially on high-DPI panels. Apply dynamic
    // resolution afterwards so a slow frame can always reduce the workload.
    const s = Math.min(dpr, 2, Math.sqrt(graphics.pixels / (w * h))) * this.quality.scale;
    const W = Math.max(16, Math.round(w * s)),
      H = Math.max(16, Math.round(h * s));
    this.cssH = h;
    if (this.W === W && this.H === H) return;
    this.W = W;
    this.H = H;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(W, H, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    for (const k of ['rt', 'ao', 'ao2']) this[k]?.dispose();
    this.bl?.forEach((b) => b.forEach((t) => t.dispose()));
    const o = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    };
    const RT = (a, b, e = {}) =>
      new THREE.WebGLRenderTarget(Math.max(2, a | 0), Math.max(2, b | 0), { ...o, ...e });
    const dt = new THREE.DepthTexture(W, H, THREE.FloatType);
    dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.rt = RT(W, H, { depthBuffer: true, depthTexture: dt, samples: graphics.samples });
    if (!graphics.effects) {
      this.onResize?.(W, H);
      return;
    }
    const ah = W > 2600 ? 2.5 : 2;
    this.ao = RT(W / ah, H / ah);
    this.ao2 = RT(W / ah, H / ah);
    this.bl = [];
    let bw = W / 2,
      bh = H / 2;
    for (let i = 0; i < 7 && bh > 6; i++) {
      this.bl.push([RT(bw, bh), RT(bw, bh)]);
      bw /= 2;
      bh /= 2;
    }
    this.onResize?.(W, H);
  }
  pass(m, t) {
    this.quad.material = m;
    this.renderer.setRenderTarget(t);
    this.renderer.render(this.qs, this.qc);
  }
  // Compile every shader in the background before the first frame. Left to the first frame, a new visitor's browser would freeze for several seconds.
  async warm(extra, tick) {
    const r = this.renderer,
      q = this.quad.material,
      sleep = (ms) => new Promise((f) => setTimeout(f, ms));
    r.debug.checkShaderErrors = false;
    r.setRenderTarget(this.rt);
    r.compile(this.scene, this.camera);
    await sleep(0);
    const one = (m, t) => {
      r.setRenderTarget(t);
      this.quad.material = m;
      r.compile(this.qs, this.qc);
    };
    if (graphics.effects) for (const m of [this.mAO, this.mBlur, this.mDown, this.mUp, ...extra]) one(m, this.ao);
    one(this.mFinal, null);
    this.quad.material = q;
    r.setRenderTarget(null);
    const t0 = performance.now(),
      all = r.info.programs;
    for (;;) {
      const n = all.filter((p) => p.isReady()).length;
      tick(n / all.length);
      if (n === all.length || performance.now() - t0 > 60000) break;
      await sleep(50);
    }
    this.ready = true;
  }
  render(time) {
    if (!this.ready) return;
    const r = this.renderer,
      c = this.camera,
      F = this.mFinal.uniforms;
    r.info.reset();
    this.frame++;
    c.updateMatrixWorld();
    r.setRenderTarget(this.rt);
    r.setClearColor(0, 0);
    r.clear();
    r.render(this.scene, c);
    const u = this.mAO.uniforms;
    r.shadowMap.autoUpdate = false;
    const aut = r.autoClear;
    r.autoClear = false;
    F.uAOK.value = graphics.effects && this.quality.ao ? 1 : 0;
    if (F.uAOK.value) {
      u.tDepth.value = this.rt.depthTexture;
      u.uPI.value.copy(c.projectionMatrixInverse);
      u.uPx.value.set(1 / this.ao.width, 1 / this.ao.height);
      u.uPS.value = 0.5 * c.projectionMatrix.elements[5];
      this.pass(this.mAO, this.ao);
      const b = this.mBlur.uniforms;
      b.tA.value = this.ao.texture;
      b.uD.value.set(1 / this.ao.width, 0);
      this.pass(this.mBlur, this.ao2);
      b.tA.value = this.ao2.texture;
      b.uD.value.set(0, 1 / this.ao.height);
      this.pass(this.mBlur, this.ao);
    }
    if (graphics.effects) this.beforeFinal?.(r, c);
    if (graphics.effects && this.quality.bloom) {
      const d = this.mDown.uniforms;
      let src = this.rt.texture,
        sw = this.W,
        sh = this.H;
      this.bl.forEach(([a], i) => {
        d.tA.value = src;
        d.uPx.value.set(1 / sw, 1 / sh);
        d.uFirst.value = i === 0 ? 1 : 0;
        this.pass(this.mDown, a);
        src = a.texture;
        sw = a.width;
        sh = a.height;
      });
      const p = this.mUp.uniforms;
      for (let i = this.bl.length - 2; i >= 0; i--) {
        p.tA.value = i === this.bl.length - 2 ? this.bl[i + 1][0].texture : this.bl[i + 1][1].texture;
        p.tB.value = this.bl[i][0].texture;
        p.uPx.value.set(1 / this.bl[i + 1][0].width, 1 / this.bl[i + 1][0].height);
        this.pass(this.mUp, this.bl[i][1]);
      }
      F.tBloom.value = this.bl[0][1].texture;
    } else F.uBloomK.value = 0;
    F.tC.value = this.rt.texture;
    F.tDepth.value = this.rt.depthTexture;
    F.tAO.value = this.ao?.texture ?? null;
    F.uPI.value.copy(c.projectionMatrixInverse);
    F.uCW.value.copy(c.matrixWorld);
    F.uCam.value.setFromMatrixPosition(c.matrixWorld);
    F.uTime.value = time;
    F.uPx.value.set(1 / this.W, 1 / this.H);
    this.pass(this.mFinal, null);
    r.shadowMap.autoUpdate = true;
    r.autoClear = aut;
  }
}
