import * as THREE from 'three';
import { NOISE } from './world.js';
// What a fast jet does to the air around it: afterburner flames, vapour in hard turns and near the speed of sound, vortex and vapour trails.
const V3 = THREE.Vector3,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  sm = (a, b, v) => {
    v = clamp((v - a) / (b - a), 0, 1);
    return v * v * (3 - 2 * v);
  },
  ease = (k, dt) => 1 - Math.exp(-dt / k),
  CG = 10.9;
const BILL =
  'varying vec2 vU; varying float vA,vK; attribute vec3 aP; void main(){ vU=uv*2.-1.; vA=aP.y; vK=aP.z; vec4 mv=viewMatrix*vec4(instanceMatrix[3].xyz,1.); mv.xy+=position.xy*aP.x; gl_Position=projectionMatrix*mv; }';
// A ribbon that always faces the camera, laid down behind a moving point
class Trail {
  constructor(scene, n, w0, w1, life) {
    this.n = n;
    this.w0 = w0;
    this.w1 = w1;
    this.life = life;
    this.a = [];
    const g = (this.geo = new THREE.BufferGeometry());
    this.P = new Float32Array(n * 6);
    this.A = new Float32Array(n * 4);
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aA', new THREE.BufferAttribute(this.A, 2).setUsage(THREE.DynamicDrawUsage));
    const I = [];
    for (let i = 0; i + 1 < n; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(I);
    this.m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uL: { value: 1 } },
      vertexShader:
        'attribute vec2 aA; varying vec2 vA; void main(){ vA=aA; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader:
        'varying vec2 vA; uniform float uL; void main(){ float e=1.-vA.y*vA.y; gl_FragColor=vec4(vec3(uL),vA.x*e*e); }',
    });
    this.o = new THREE.Mesh(g, this.m);
    this.o.frustumCulled = false;
    this.o.renderOrder = 14;
    this.o.visible = false;
    scene.add(this.o);
  }
  clear() {
    this.a.length = 0;
    this.o.visible = false;
  }
  // points are laid at a fixed spacing; the newest one rides on the emitter so there is never a gap
  update(dt, p, k, gap, cam) {
    const a = this.a;
    for (const q of a) q.t += dt;
    while (a.length && a[a.length - 1].t > this.life) a.pop();
    if (k > 0.01 || a.some((q) => q.k > 0.01)) {
      if (a.length < 2 || a[1].p.distanceToSquared(p) > gap * gap) {
        a.unshift({ p: p.clone(), t: 0, k });
        if (a.length > this.n) a.pop();
      } else {
        a[0].p.copy(p);
        a[0].k = k;
        a[0].t = 0;
      }
    }
    const n = a.length;
    this.o.visible = n > 2 && a.some((q) => q.k > 0.01);
    if (!this.o.visible) return;
    const d = (Trail.d ||= new V3()),
      s = (Trail.s ||= new V3()),
      v = (Trail.v ||= new V3());
    for (let i = 0; i < n; i++) {
      const q = a[i],
        b = a[Math.min(n - 1, i + 1)],
        c = a[Math.max(0, i - 1)],
        f = q.t / this.life;
      d.copy(b.p).sub(c.p);
      v.copy(q.p).sub(cam.position);
      s.crossVectors(d, v);
      const l = s.length() || 1,
        w = (this.w0 + (this.w1 - this.w0) * Math.sqrt(f)) / 2;
      s.multiplyScalar(w / l);
      this.P.set([q.p.x + s.x, q.p.y + s.y, q.p.z + s.z, q.p.x - s.x, q.p.y - s.y, q.p.z - s.z], i * 6);
      const al = q.k * (1 - f) ** 1.5 * Math.min(1, i / 2) * clamp((q.p.distanceTo(cam.position) - 4) / 16, 0, 1);
      this.A.set([al, 1, al, -1], i * 4);
    }
    this.geo.setDrawRange(0, (n - 1) * 6);
    this.geo.attributes.position.needsUpdate = this.geo.attributes.aA.needsUpdate = true;
  }
}
export class JetFx {
  constructor(eng, H) {
    this.eng = eng;
    this.H = H;
    const sc = eng.scene;
    this.t = 0;
    this.U = {
      uT: { value: 0 },
      uK: { value: 0 },
      uL: { value: 1 },
      uV: { value: 0 },
      uC: { value: 0 },
      uS: { value: 0 },
    };
    // afterburner: a hollow, fast-flickering cone with shock diamonds down the core
    const flame = (r0, r1, L, core) => {
      const g = new THREE.CylinderGeometry(r1, r0, L, 28, 24, true);
      g.rotateX(Math.PI / 2);
      g.translate(0, 0, L / 2);
      const m = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: this.U,
        vertexShader: `uniform float uT,uK; varying float vZ,vF; void main(){ vZ=position.z/${L.toFixed(2)}; vec3 p=position; float w=1.+.05*sin(uT*61.+vZ*19.)*vZ+.03*sin(uT*97.-vZ*33.); p.xy*=w; p.z*=.35+.65*uK*(.94+.06*sin(uT*47.)); vec4 mv=modelViewMatrix*vec4(p,1.); vec3 n=normalize(normalMatrix*vec3(position.xy,0.)); vF=abs(dot(n,normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }`,
        fragmentShader: `uniform float uT,uK; varying float vZ,vF; void main(){ float d=pow(max(0.,.5+.499*cos(vZ*30.-1.2)),${core ? '5.' : '2.'}); float a=uK*pow(max(0.,1.-vZ),${core ? '1.5' : '1.25'})*smoothstep(0.,.04,vZ)*pow(clamp(vF,0.,1.),${core ? '1.2' : '1.7'}); vec3 c=${core ? 'mix(vec3(1.,.66,.36),vec3(.62,.42,1.),smoothstep(.1,.8,vZ))*(.35+3.4*d*(1.-vZ))' : 'mix(vec3(1.,.42,.14),vec3(.42,.3,.95),smoothstep(.0,.6,vZ))*(.55+.45*d)'}; gl_FragColor=vec4(c*a*${core ? '5.5' : '2.2'},1.); }`,
      });
      return new THREE.Mesh(g, m);
    };
    this.fl = [];
    for (const [x, y, z] of H.nozzle) {
      const o = new THREE.Group();
      o.position.set(x, y, z - 0.55);
      o.add(flame(0.4, 0.2, 7.2, 0), flame(0.24, 0.05, 6, 1));
      o.children.forEach((c) => {
        c.renderOrder = 16;
        c.frustumCulled = false;
      });
      H.group.add(o);
      this.fl.push(o);
    }
    // vapour: a sheet that boils off the wing roots under g, and a shock cone near Mach 1
    const vapM = (body, col = '') =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: this.U,
        vertexShader:
          'varying vec2 vU; varying vec3 vO,vN,vE; void main(){ vU=uv; vO=position; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vE=-mv.xyz; gl_Position=projectionMatrix*mv; }',
        fragmentShader: `${NOISE} varying vec2 vU; varying vec3 vO,vN,vE; uniform float uT,uV,uC,uL,uS; void main(){ ${body} gl_FragColor=vec4(vec3(uL)*${col || '1.'},clamp(a,0.,.92)); }`,
      });
    const sheet = (lift) => {
      const n = 24,
        m = 28,
        g = new THREE.PlaneGeometry(1, 1, m, n),
        p = g.attributes.position;
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= m; j++) {
          const v = i / n,
            u = (j / m) * 2 - 1,
            x = Math.sign(u) * Math.abs(u) ** 1.1 * (1.3 + 3.6 * sm(0, 0.5, v)),
            s = 6.2 + v * 8.2 + Math.abs(x) * 0.5;
          const r = Math.abs(x);
          p.setXYZ(
            i * (m + 1) + j,
            x,
            2.35 -
              2 +
              lift * sm(0, 0.35, v) * (0.45 + 0.55 * Math.exp(-((r - 1.9) ** 2) / 1.6)) +
              (r < 1 ? 0.55 : 0.1),
            s - CG,
          );
        }
      g.computeVertexNormals();
      return g;
    };
    this.vap = [0.18, 0.5, 0.85].map((l, i) => {
      const o = new THREE.Mesh(
        sheet(l),
        vapM(
          `float r=abs(vO.x),e=smoothstep(.0,.16,vU.y)*smoothstep(1.,.5,vU.y),q=1.-vU.y; float n=fbm(vec2(vO.x*1.7+${i}.7,vO.z*.75-uT*26.)),n2=vnoise(vec2(vO.x*5.,vO.z*2.-uT*60.)); float root=exp(-pow((r-1.7)/1.15,2.)),wing=smoothstep(5.,3.2,r)*smoothstep(.9,1.4,r); float a=uV*(root*1.25+wing*.45*smoothstep(.6,1.,uV))*smoothstep(.62-.4*uV,.95,n+.28*n2)*smoothstep(0.,.18,q)*smoothstep(1.,.55,q)*.8;`,
        ),
      );
      o.renderOrder = 15;
      o.frustumCulled = false;
      H.group.add(o);
      return o;
    });
    {
      const g = new THREE.CylinderGeometry(5.4, 1.15, 3.6, 72, 14, true);
      g.rotateX(Math.PI / 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const k = (p.getZ(i) + 1.8) / 3.6,
          r = Math.hypot(p.getX(i), p.getY(i)),
          R = 1.1 + 4.4 * k ** 0.55,
          y = (p.getY(i) / r) * R;
        p.setXYZ(i, (p.getX(i) / r) * R * 1.05, y * 0.86 + 0.15, p.getZ(i));
      }
      g.computeVertexNormals();
      this.cone = new THREE.Mesh(
        g,
        vapM(
          'float k=(vO.z+1.8)/3.6, an=atan(vO.x,vO.y); float n=fbm(vec2(an*7.,k*3.-uT*9.)),f=1.-abs(dot(normalize(vN),normalize(vE))); float a=uC*smoothstep(0.,.22,k)*smoothstep(1.,.82,k)*(.32+.68*k)*(.45+.75*n)*(.3+.85*f);',
        ),
      );
      this.cone.position.set(0, 0.2, 1.9);
      this.cone.renderOrder = 15;
      this.cone.frustumCulled = false;
      H.group.add(this.cone);
    }
    this.tips = H.tips.map(() => new Trail(sc, 90, 0.05, 0.3, 1.3));
    this.con = H.nozzle.map(() => new Trail(sc, 170, 0.7, 9, 34));
    this.p = new V3();
    // fireball and smoke
    const N = 46,
      g = new THREE.PlaneGeometry(1, 1);
    this.bA = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
    g.setAttribute('aP', this.bA);
    this.bm = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: this.U,
        vertexShader: BILL,
        fragmentShader: `${NOISE} varying vec2 vU; varying float vA,vK; uniform float uL; void main(){ float r=length(vU)+(.4*fbm(vU*2.3+vK*17.)-.2); if(r>1.) discard; vec3 f=mix(vec3(1.,.28,.05),vec3(1.,.78,.36),1.-r)*7.*pow(vK,2.2),s=vec3(.11,.105,.1)*uL; gl_FragColor=vec4(f+s,vA*smoothstep(1.,.45,r)); }`,
      }),
      N,
    );
    this.bm.frustumCulled = false;
    this.bm.renderOrder = 17;
    this.bm.visible = false;
    sc.add(this.bm);
    this.b = [];
  }
  clear() {
    this.tips?.forEach((t) => t.clear());
    this.con?.forEach((t) => t.clear());
  }
  touch(v) {
    this.tyre?.(v);
  }
  boom(v) {
    const r = Math.random;
    this.b = Array.from({ length: 46 }, (_, i) => ({
      p: v.pos.clone().add(new V3((r() - 0.5) * 7, 1.5 + r() * 3, (r() - 0.5) * 7)),
      v: new V3((r() - 0.5) * 26, 3 + r() * 20, (r() - 0.5) * 26),
      s: 3 + r() * 6,
      l: 1,
      d: i < 22 ? 0.8 + r() * 0.7 : 3 + r() * 3.5,
      k: i < 22 ? 0.8 + r() * 0.5 : 0.25 + r() * 0.3,
    }));
    this.clear();
  }
  update(dt, v) {
    const U = this.U,
      cam = this.eng.camera,
      live = !v.dead && v.running;
    this.t += dt;
    U.uT.value = this.t % 100;
    U.uK.value = live ? v.ab : 0;
    this.fl.forEach((f) => (f.visible = U.uK.value > 0.02));
    U.uL.value = this.light ?? 1;
    const damp = this.humid ?? 0.6,
      qk = sm(110, 190, v.V) * sm(5000, 2500, v.pos.y),
      va = live && !v.ground ? sm(4.3 - damp, 7.4 - damp, v.nz) * qk : 0;
    U.uV.value += (va - U.uV.value) * ease(0.12, dt);
    this.vap.forEach((o) => (o.visible = U.uV.value > 0.02));
    const co =
      live && !v.ground
        ? sm(0.925, 0.97, v.mach) * sm(1.035, 1.0, v.mach) * sm(3800, 1800, v.pos.y) * (0.55 + 0.45 * damp)
        : 0;
    U.uC.value +=
      (co * (0.75 + 0.25 * Math.sin(this.t * 7.3) * Math.sin(this.t * 3.1)) - U.uC.value) * ease(0.18, dt);
    this.cone.visible = U.uC.value > 0.02;
    v.g.updateMatrixWorld();
    const tk =
      live && !v.ground ? Math.max(sm(2.6, 5.2, v.nz) * qk * 0.7, 0.22 * sm(0.15, 0.2, v.alpha) * v.flap) : 0;
    this.tips.forEach((t, i) =>
      t.update(
        dt,
        this.p.set(...this.H.tips[i]).applyMatrix4(v.g.matrixWorld),
        tk,
        Math.max(1.2, v.V * 0.018),
        cam,
      ),
    );
    const ck = live && !v.ground ? sm(7600, 9000, v.pos.y) * 0.5 : 0;
    this.con.forEach((t, i) => {
      const [x, y, z] = this.H.nozzle[i];
      t.update(dt, this.p.set(x, y, z + 22).applyMatrix4(v.g.matrixWorld), ck, v.V * 0.2 + 1, cam);
    });
    for (const t of [...this.tips, ...this.con]) t.m.uniforms.uL.value = U.uL.value;
    if (this.b.length) {
      const M = (this._m ||= new THREE.Matrix4());
      let on = false;
      this.b.forEach((q, i) => {
        if (q.l > 0) {
          on = true;
          q.l -= dt / q.d;
          q.k *= Math.exp(-dt * 1.9);
          q.p.addScaledVector(q.v, dt);
          q.v.multiplyScalar(Math.exp(-dt * 1.7));
          q.v.y += dt * 2.4;
          q.s += dt * (3 + 5 * q.l);
        }
        M.makeTranslation(q.p.x, q.p.y, q.p.z);
        this.bm.setMatrixAt(i, M);
        this.bA.setXYZ(i, q.s, clamp(q.l * 1.5, 0, 0.85), q.k);
      });
      this.bm.visible = on;
      this.bm.instanceMatrix.needsUpdate = this.bA.needsUpdate = true;
      if (!on) this.b.length = 0;
    }
  }
}
