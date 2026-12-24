import * as THREE from 'three';
import { isVeh } from './feed.js';
import { toWorld } from './geo.js';
import { profile } from './graphics.js';
import { world, groundH, sdf, G_U, lampPatch, WP_V, rng } from './world.js';
import { TYPES, resolveType, airframe } from './planes.js';
import { AIR, airlineFor, carrierCode, liveryMats, regDecal } from './liveries.js';
import { disposeVehicle, makeHeli, makeVehicle } from './vehicles.js';
import { LAYER_BIG } from './engine.js';
import { TaxiGraph, Track, step, antenna } from './track.js';
// Live aircraft: network state -> smooth motion -> articulated models.
const D2R = Math.PI / 180,
  KT = 0.514444,
  FT = 0.3048,
  wrapA = (a) => {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  },
  damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-dt / k));
let shared;
const mats = () =>
  (shared ||= (() => {
    const s = {
      metal: lampPatch(new THREE.MeshStandardMaterial({ color: 0xc7ccd0, roughness: 0.22, metalness: 0.92 })),
      dark: lampPatch(new THREE.MeshStandardMaterial({ color: 0x1b1d1f, roughness: 0.8, side: THREE.DoubleSide })),
      tyre: lampPatch(new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.9 })),
      strut: lampPatch(new THREE.MeshStandardMaterial({ color: 0xbfc4c7, roughness: 0.4, metalness: 0.55 })),
      blade: lampPatch(
        new THREE.MeshStandardMaterial({
          color: 0x3a3f44,
          roughness: 0.35,
          metalness: 0.7,
          side: THREE.DoubleSide,
        }),
      ),
      prop: lampPatch(new THREE.MeshStandardMaterial({ color: 0x202224, roughness: 0.5, side: THREE.DoubleSide })),
      disc: new THREE.MeshBasicMaterial({
        color: 0x202428,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    };
    return s;
  })());
const fanGeo = (() => {
  let g;
  return () => {
    if (g) return g;
    const P = [],
      I = [],
      n = 22;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832,
        k = P.length / 3;
      for (let j = 0; j <= 4; j++) {
        const r = 0.3 + (0.7 * j) / 4,
          tw = 0.95 - (0.55 * j) / 4,
          w = 0.16 + (0.05 * j) / 4,
          a2 = a + (0.12 * j) / 4;
        for (const s of [-1, 1]) {
          const da = (s * w * Math.cos(tw) * 0.62) / r;
          P.push(Math.cos(a2 + da) * r, Math.sin(a2 + da) * r, s * w * Math.sin(tw) * 0.5);
        }
        if (j) {
          const q = k + j * 2;
          I.push(q - 2, q - 1, q, q - 1, q + 1, q);
        }
      }
    }
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
    g.setIndex(I);
    g.computeVertexNormals();
    return g;
  };
})();
const spinner = (() => {
  let g;
  return () =>
    (g ||= (() => {
      const c = new THREE.ConeGeometry(0.33, 0.5, 20);
      c.rotateX(-Math.PI / 2);
      c.translate(0, 0, -0.2);
      return c;
    })());
})();
const propGeo = {};
const propG = (n) =>
  (propGeo[n] ||= (() => {
    const P = [],
      I = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832,
        k = P.length / 3;
      for (let j = 0; j <= 5; j++) {
        const r = 0.1 + (0.9 * j) / 5,
          w = 0.09 + 0.06 * Math.sin((j / 5) * 2.6),
          tw = 1.1 - (0.8 * j) / 5;
        for (const s of [-1, 1]) {
          const x = s * w * Math.cos(tw);
          P.push(Math.cos(a) * r - Math.sin(a) * x, Math.sin(a) * r + Math.cos(a) * x, s * w * Math.sin(tw));
        }
        if (j) {
          const q = k + j * 2;
          I.push(q - 2, q - 1, q, q - 1, q + 1, q);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
    g.setIndex(I);
    g.computeVertexNormals();
    return g;
  })());
export class Model {
  constructor(type, air, seed, reg) {
    this.type = type;
    this.air = air;
    this.seed = seed;
    this.reg = reg;
    this.g = new THREE.Group();
    // The airframe, livery and engine parts are cached across flights. Only
    // register resources allocated for this particular aircraft, at either LOD.
    this.owned = [];
    this.lod = -1;
    this.T = TYPES[type];
  }
  build(hi) {
    const M = mats(),
      wrap = lampPatch,
      G = airframe(this.type, !hi),
      lm = liveryMats(this.type, this.air, this.seed, hi, wrap);
    const o = new THREE.Group();
    const add = (geo, m, par = o) => {
      if (!geo) return null;
      const q = new THREE.Mesh(geo, m);
      q.castShadow = q.receiveShadow = true;
      if (par === o) q.layers.enable(LAYER_BIG);
      par.add(q);
      return q;
    };
    add(G.body, lm.body);
    add(G.wing, lm.wing);
    add(G.fin, lm.fin);
    add(G.nac, lm.nac);
    const r = { o, fans: [], props: [], gear: [], flaps: [] };
    if (!hi) {
      for (const [x, y, z, R] of G.props) {
        const d = new THREE.Mesh(new THREE.CircleGeometry(R, 24), M.disc);
        this.owned.push(d.geometry);
        d.position.set(x, y, z);
        o.add(d);
      }
      return r;
    }
    add(G.metal, M.metal);
    add(G.duct, M.dark);
    for (const [x, y, z, R] of G.fans) {
      const f = new THREE.Group();
      f.position.set(x, y, z);
      f.scale.setScalar(R);
      const b = new THREE.Mesh(fanGeo(), M.blade),
        s = new THREE.Mesh(spinner(), M.dark);
      f.add(b, s);
      o.add(f);
      r.fans.push(f);
    }
    for (const [x, y, z, R, n] of G.props) {
      const p = new THREE.Group();
      p.position.set(x, y, z);
      p.scale.setScalar(R);
      const b = add(propG(n), M.prop, p),
        s = new THREE.Mesh(spinner(), lm.nac);
      s.scale.setScalar(0.45);
      p.add(s);
      const d = new THREE.Mesh(new THREE.CircleGeometry(1, 40), M.disc);
      this.owned.push(d.geometry);
      p.add(d);
      o.add(p);
      r.props.push([p, b, d]);
    }
    for (const [g, piv, ...mv] of G.flaps) {
      const f = new THREE.Group();
      f.position.set(...piv);
      add(g, lm.wing, f);
      o.add(f);
      r.flaps.push([f, piv, ...mv]);
    }
    for (const k of G.gear) {
      const p = new THREE.Group();
      p.position.set(k.x, k.y, k.z);
      const q = new THREE.Group();
      q.position.y = -k.y;
      p.add(q);
      add(k.tyre, M.tyre, q);
      add(k.strut, M.strut, q);
      o.add(p);
      r.gear.push([p, k.side]);
    }
    if (this.reg) {
      const d = regDecal(this.reg, G, wrap);
      this.owned.push(d.geometry, d.material.map, d.material);
      d.receiveShadow = true;
      o.add(d);
    }
    return r;
  }
  setLod(l) {
    if (l === this.lod) return;
    const k = l === 0 ? 'hi' : 'lo';
    if (!this[k]) {
      this[k] = this.build(l === 0);
      this.g.add(this[k].o);
    }
    if (this.hi) this.hi.o.visible = l === 0;
    if (this.lo) this.lo.o.visible = l === 1;
    this.lod = l;
  }
  animate(dt, s) {
    const h = this.hi;
    if (!h || this.lod) return;
    this.fa = (this.fa || 0) + s.eng * 34 * dt;
    h.fans.forEach((f, i) => (f.rotation.z = this.fa + i));
    h.props.forEach(([p, b, d], i) => {
      p.rotation.z = this.fa * 0.9 + i;
      d.visible = s.eng > 0.3;
      b.visible = s.eng < 0.75;
    });
    h.flaps.forEach(([f, piv, hinge, back, drop]) => {
      const e = 1 - (1 - s.flap) ** 2.2;
      /* slides out first, then droops */ f.position.set(piv[0], piv[1] - drop * e, piv[2] + back * e);
      f.quaternion.setFromAxisAngle(hinge, s.flap * 0.62);
    });
    h.gear.forEach(([p, sd]) => {
      const k = 1 - s.gear;
      p.visible = s.gear > 0.03;
      if (sd === 0) {
        p.rotation.x = -k * 1.55;
        p.children[0].rotation.y = -(s.steer || 0);
      } else p.rotation.z = -sd * k * 1.5;
    });
  }
  dispose() {
    for (const resource of this.owned) resource.dispose();
    this.owned.length = 0;
    this.g.removeFromParent();
  }
}
class HeliModel {
  constructor(air) {
    const c = { POL: ['#12326b', '#f3f4f4'], AM: ['#c8102e', '#f3f4f4'], RFR: ['#4b524c', '#4b524c'] }[air] || [
      ['#17324f', '#a81c22', '#e0e3e4', '#15803d', '#d97a12'][(Math.random() * 5) | 0],
      '#eceeee',
    ];
    this.h = makeHeli(c[0], c[1], false);
    this.g = this.h.group;
    this.T = { L: 10, b: 10, n: 'Helicopter', yc: 1.5, D: 2 };
    this.lod = 0;
    this.heli = 1;
    this.a = 0;
  }
  setLod() {}
  animate(dt, s) {
    this.a += dt * 41 * s.eng;
    this.h.rot.rotation.y = this.a;
    this.h.fen.rotation.x = this.a * 3;
    this.h.disc.material.uniforms.uO.value = s.eng;
  }
  dispose() {
    disposeVehicle(this.h);
  }
}
// Airport vehicles that carry their own ADS-B transponders (safety cars, tugs, runway inspection)
class VehModel {
  constructor(cs) {
    const tug = /TUG|TOW|PUSH/i.test(cs);
    this.v = makeVehicle(tug ? 'tug' : 'ute', new THREE.Color(tug ? '#f0f1f1' : '#f1d21f'));
    this.g = this.v.group;
    this.lod = 0;
    this.veh = 1;
    this.s = 0;
  }
  setLod() {}
  animate(dt, s) {
    this.s += (s.gs * dt) / this.v.d.wr;
    for (const w of this.v.wheels) w.spin.rotation.x = -this.s;
    if (this.v.amber)
      this.v.amber.material.emissiveIntensity = ((performance.now() / 1000) * 1.4) % 1 < 0.35 && s.run ? 8 : 0.3;
  }
  dispose() {
    disposeVehicle(this.v);
  }
}
const TYPICAL = {
  JST: 'A320',
  QFA: 'B738',
  QLK: 'DH8D',
  RXA: 'SF34',
  VOZ: 'B738',
  UAE: 'A388',
  SIA: 'A359',
  ANZ: 'A21N',
  CPA: 'A359',
  QTR: 'B77W',
  UAL: 'B789',
  DAL: 'A359',
  AAL: 'B789',
  THA: 'A359',
  MAS: 'A333',
  CSN: 'A333',
  CES: 'A332',
  CCA: 'A333',
  FJI: 'B38M',
  ETD: 'B789',
  ANA: 'B789',
  JAL: 'B789',
  KAL: 'B77W',
  AAR: 'A359',
}; // fallback when a transponder sends no usable type
// Begin buffering before the world has loaded. The worker needs no Three.js
// dependencies and only publishes positions after Fleet can consume them.
export function startFlights() {
  let worker, fleet;
  const visibility = () => worker?.postMessage({ hidden: document.hidden });
  const close = () => {
    document.removeEventListener('visibilitychange', visibility);
    worker?.terminate();
    worker = null;
    if (fleet) fleet.unavailable = true;
  };
  try {
    worker = new Worker(new URL('./live.js', import.meta.url), { type: 'module' });
    worker.onerror = close;
    worker.onmessage = ({ data }) => {
      if (data.save) {
        try {
          localStorage.yssyParked = data.save;
        } catch {
          /* Storage may be disabled. */
        }
      } else fleet.receive(data);
    };
    let parked = [];
    try {
      parked = JSON.parse(localStorage.yssyParked || '[]');
    } catch {
      /* Start fresh. */
    }
    worker.postMessage({ parked, hidden: document.hidden });
    document.addEventListener('visibilitychange', visibility);
  } catch {
    close();
  }
  return {
    attach(target) {
      fleet = target;
      if (worker) worker.postMessage({ ready: true });
      else fleet.unavailable = true;
    },
    enableLookups() {
      worker?.postMessage({ extraFeeds: true });
    },
    close,
  };
}

const detail = profile === 'low' ? 0.4 : profile === 'laptop' ? 0.75 : 1;
export class Fleet {
  constructor(eng, flights) {
    this.eng = eng;
    this.map = new Map();
    this.group = new THREE.Group();
    eng.scene.add(this.group);
    this.scenery = [];
    this.showScenery = true;
    this.dirtyScenery = true;
    this.sources = [];
    this.offset = this.lastMsg = this.pt = this.since = 0;
    this.delay = 30;
    try {
      const delay = Number(localStorage.yssyDelay);
      if ([10, 20, 30, 60].includes(delay)) this.delay = delay;
    } catch {
      /* Use the default. */
    }
    this.env = {
      graph: new TaxiGraph(world.air),
      ground: groundH,
      stand: (x, z, R) => this.stand(x, z, R),
      toWorld,
      qnh: () => this.qnh || 1013,
    };
    this.initLights();
    this.initPuffs();
    flights.attach(this);
  }
  receive(data) {
    this.lastMsg = performance.now();
    this.offset = Date.now() - data.now;
    if (data.since && data.since !== this.since) this.pt = 0;
    this.since = data.since;
    this.sources = data.sources;
    this.ingest(data);
  }
  get feedState() {
    const source = this.sources[0];
    if (this.unavailable) return 'unavailable';
    if (!source) return 'connecting';
    const age = source.age + performance.now() - this.lastMsg;
    if (source.err || source.age === null || age > 30000) return 'offline';
    return age > 12000 ? 'slow' : 'live';
  }
  // Everything is drawn `delay` seconds behind the feed, so there is always a later report to steer towards (see track.js).
  setDelay(s) {
    this.delay = s;
    try {
      localStorage.yssyDelay = s;
    } catch {}
    this.pt = 0;
  }
  clock(dt) {
    if (!this.lastMsg) return false;
    const now = Date.now() - this.offset,
      span = Math.max(3, (now - (this.since || now)) / 1000 - 2),
      goal = Math.min(this.delay, span);
    if (!this.pt) this.lag = goal;
    else this.lag += Math.max(-0.15 * dt, Math.min(0.15 * dt, goal - this.lag));
    const want = now - this.lag * 1000,
      e = want - this.pt;
    if (!this.pt || Math.abs(e) > 4000) {
      this.pt = want;
      return true;
    }
    this.pt += dt * 1000 + Math.max(-0.2 * dt * 1000, Math.min(0.2 * dt * 1000, e * dt * 0.7));
    return false;
  }
  ingest(d) {
    const seen = new Set(),
      H = d.hist ? d.hist.sort((a, b) => a.t - b.t) : [];
    const take = (a, old) => {
      if (a.type === 'TWR') return;
      if (
        !a.gnd &&
        (a.gs ?? 99) < 40 &&
        !/^A7/.test(a.cat || '') &&
        resolveType(a.type, a.cat)[0] !== 'HELI' &&
        (a.alt == null || a.alt < 700)
      ) {
        a.gnd = 1;
        a.fixG = 1;
      }
      /* parked, but the transponder still says airborne */ if (!old) seen.add(a.hex);
      let p = this.map.get(a.hex);
      if (!p) {
        p = this.create(a);
        this.map.set(a.hex, p);
      }
      if (!old) {
        this.identify(p, a);
        // Track drops duplicate fixes. A stationary aircraft can still gain
        // its registration or callsign without broadcasting a new position.
        const last = p.tr?.last?.a;
        if (last?.t === a.t) {
          for (const key of ['cs', 'reg', 'type', 'op', 'desc', 'cat']) last[key] ||= a[key];
        }
        p.gone = false;
      }
      p.tr ||= new Track(this.env, isVeh(a));
      p.park = a.parked ? a : null;
      p.tr.add(a.parked ? { ...a, gs: 0 } : a);
    };
    for (const a of H) take(a, 1);
    for (const a of d.ac) take(a);
    for (const a of d.parked) take(a);
    for (const [h, p] of this.map) if (!seen.has(h)) p.gone = true;
    this.dirtyScenery = true;
  }
  create(a) {
    return {
      hex: a.hex,
      a,
      q: {},
      pos: new THREE.Vector3(0, -500, 0),
      vel: new THREE.Vector3(),
      hdg: 0,
      pitch: 0,
      roll: 0,
      gear: 1,
      flap: 0,
      eng: 0.3,
      gs: 0,
      vs: 0,
      trk: 0,
      init: false,
      air: null,
      type: '',
    };
  }
  addModel(p) {
    p.model =
      p.type === 'HELI'
        ? new HeliModel(p.air)
        : p.type === 'VEH'
          ? new VehModel(p.a.cs)
          : new Model(p.type, p.air, p.a.reg || p.hex, p.a.reg);
    this.group.add(p.model.g);
    p.model.g.rotation.order = 'YXZ';
  }
  identify(p, a) {
    const air = airlineFor(a.cs, a.op);
    const id = [a.type, a.cat, air, a.reg, isVeh(a)].join('|');
    if (id !== p.id) {
      p.id = id;
      const [t, ex] = isVeh(a) ? ['VEH', 'near'] : resolveType(a.type, a.cat);
      // A reported category is better evidence than an airline's usual fleet.
      p.type = (ex === false && !a.cat && TYPICAL[air]) || t;
      p.exact = ex;
      p.air = air;
      p.model?.dispose();
      p.model = null;
      const G = TYPES[p.type] ? airframe(p.type) : null;
      p.geo =
        p.type === 'VEH'
          ? { n: 1.45, m: 1.45 }
          : G
            ? {
                n: Math.max(1.5, -(G.noseGear ?? -8)),
                m: Math.max(0.2, G.mainGear ?? 1),
                r: antenna(p.type, TYPES[p.type].L) - Math.max(0.2, G.mainGear ?? 1),
              }
            : { n: 2, m: 1 };
    }
    // A substitute model or paint scheme is never evidence of identity.
    if (p.type === 'VEH') p.name = 'Airport vehicle';
    else if (p.exact === true) p.name = TYPES[p.type].n;
    else p.name = a.desc || a.type || (p.type === 'HELI' ? 'Helicopter' : 'Type unknown');
    const operator = p.type === 'VEH' ? null : carrierCode(a.cs);
    p.airName = AIR[operator]?.n || a.op || '';
  }
  stand(x, z, R = 45) {
    let b = R,
      r = null;
    for (const s of world.air.stands) {
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < b) {
        b = d;
        r = s;
      }
    }
    return r;
  }
  update(dt, cam, wx, time) {
    this.qnh = wx.qnh;
    const rn = performance.now(),
      rd = dt > 0 ? Math.min(2, Math.max(0, (rn - (this.rn ?? rn)) / 1000)) : 0;
    this.rn = rn;
    /* true elapsed time: the scene's dt is capped, the traffic's must not be */ const jump = this.clock(rd),
      pt = this.pt,
      L = this.L;
    L.n = 0;
    this.time = time;
    this.tk = (this.tk || 0) + 1;
    if (this.dirtyScenery) {
      this.dirtyScenery = false;
      this.placeScenery();
    }
    for (const p of this.map.values()) {
      const tr = p.tr,
        last = tr?.last;
      if (!last) continue;
      const over = pt - last.t2;
      if (p.gone && over > (last.g ? 25000 : 18000)) {
        p.model?.dispose();
        p.model = null;
        this.map.delete(p.hex);
        continue;
      }
      if (pt < tr.S[0].t - 400 || (!last.g && over > 18000)) {
        p.init = false;
        p.q.on = 0;
        if (p.model) p.model.g.visible = false;
        continue;
      }
      if (jump) p.q.on = 0;
      const fresh = !p.init || !p.q.on,
        q = step(tr, p.q, pt, rd, p.geo),
        was = p.gnd,
        px = p.pos.x,
        py = p.pos.y,
        pz = p.pos.z;
      if (!q.mode) continue;
      if ((this.tk + parseInt(p.hex, 16)) % 240 === 0) tr.prune(pt);
      p.a = p.park && over > 25000 ? p.park : q.s.a;
      p.gnd = q.mode === 'gnd' ? 1 : 0;
      if (p.gnd) p.lastG = pt;
      const g = groundH(q.x, q.z);
      if (p.gnd) {
        if (q.rev && q.gs > 0.3) p.push = this.pt;
        if (fresh) p.yo = 0;
        else if (!was) {
          p.landT = this.pt;
          p.lined = p.push = 0;
          p.yo = p.pos.y - g;
          if (q.gs > 30) this.puff(p);
        }
        p.yo *= Math.exp(-dt / 0.45);
        p.pos.set(q.x, g + Math.max(0, p.yo), q.z);
      } else p.pos.set(q.x, Math.max(g, q.y), q.z);
      q.y = p.pos.y;
      p.gs = q.gs;
      p.vs = q.vs;
      p.trk = q.trk;
      p.w = q.w;
      const h0 = p.hdg;
      p.hdg = q.hdg;
      p.init = true;
      if (p.gnd) p.y0 = p.lo = undefined;
      else {
        p.y0 = Math.max(p.y0 ?? -1e9, p.lo === undefined || p.lo > p.pos.y - 5 ? p.pos.y : -1e9);
        p.lo = Math.min(p.lo ?? 1e9, p.pos.y);
      }
      const agl = (p.agl = p.pos.y - g);
      p.dist = p.pos.distanceTo(cam.position);
      if (rd > 0 && !fresh) p.vel.set((p.pos.x - px) / rd, (p.pos.y - py) / rd, (p.pos.z - pz) / rd);
      else p.vel.set(0, 0, 0);
      p.steer = damp(
        p.steer || 0,
        p.gnd && rd > 0 && p.gs > 0.3 && !fresh
          ? Math.max(
              -1.1,
              Math.min(1.1, Math.atan((wrapA(p.hdg - h0) / rd / p.gs) * (p.geo.n + p.geo.m)) * (q.rev ? -1 : 1)),
            )
          : p.steer || 0,
        0.35,
        dt,
      );
      const onG = agl < 0.6,
        gkt = p.gs / KT,
        fpa = onG ? 0 : Math.atan2(p.vs || 0, Math.max(40, p.gs));
      const heavy = !/^(C172|C208|BE20|PC12|SW4)$/.test(p.type);
      let pi = onG
        ? 0
        : fpa + (gkt < 260 ? (1 - Math.min(1, Math.max(0, (gkt - 130) / 130))) * (heavy ? 5.6 : 2.5) + 1.6 : 2) * D2R;
      if (!onG && agl < 16 && (p.vs || 0) < 0) pi += 2.2 * D2R;
      if (onG && p.gs > 45 && tr.nextFlip(pt) - pt < 2600 && p.gnd) pi = 7 * D2R;
      /* the next report is airborne: rotate */ if (p.type === 'VEH') {
        pi = 0;
        p.gear = 1;
      }
      if (p.type === 'HELI') pi = onG ? 0 : -Math.min(0.14, p.gs / 420);
      p.pitch = fresh ? pi : damp(p.pitch, pi, onG ? 1.2 : 1.6, dt);
      const rl = Math.max(-0.7, Math.min(0.7, onG ? 0 : Math.atan(((p.w || 0) * p.gs) / 9.81)));
      p.roll = fresh ? rl : damp(p.roll, rl, 0.7, dt);
      const desc = (p.vs || 0) < -1.2;
      const gd = onG || agl < 45 || (agl < 640 && (p.vs || 0) <= 0.8) ? 1 : 0;
      if (fresh) p.gear = gd;
      p.gear += Math.sign(gd - p.gear) * Math.min(Math.abs(gd - p.gear), dt / 7);
      const fl = onG
        ? p.gs > 30
          ? 1
          : p.gs > 2
            ? 0.35
            : 0
        : agl < 700 && (p.vs || 0) <= 0.8
          ? 1
          : agl < 1300 && desc
            ? 0.5
            : agl < 420
              ? 0.35
              : 0;
      if (fresh) p.flap = fl;
      p.flap += Math.sign(fl - p.flap) * Math.min(Math.abs(fl - p.flap), dt / 9);
      p.run = !p.a.parked && !(onG && p.gs < 0.4 && over > 20000);
      /* thrust: the next reports are already known, so engines spool up before the aircraft starts to roll */ const jl =
          onG && p.landT && pt - p.landT < 40000,
        go = onG && !jl && (p.gs > 25 || tr.sampleAt(pt + 5000).gs > p.gs + 7);
      p.rev = damp(p.rev || 0, jl && pt - p.landT > 1500 && p.gs > 33 ? 1 : 0, 0.8, dt);
      p.eng = damp(
        p.eng,
        !p.run
          ? 0
          : onG
            ? go
              ? 0.98
              : p.rev > 0.3
                ? 0.84
                : 0.42
            : (p.vs || 0) > 2
              ? agl < 500
                ? 1
                : 0.93
              : (p.vs || 0) < -3 && agl > 900
                ? 0.5
                : 0.64,
        go ? 2 : 2.5,
        dt,
      );
      const near = (160 + (TYPES[p.type]?.L || 14) * 12) * detail,
        lod = p.dist < near ? 0 : 1;
      if (!p.model && p.dist < 42000) this.addModel(p);
      if (!p.model) continue;
      p.model.g.visible = p.dist < 42000;
      if (lod === 1 || !p.model.hi || p.model.lod !== 0)
        p.model.setLod(p.model.lod === 0 && p.dist < near * 1.12 ? 0 : lod);
      const m = p.model.g;
      m.position.copy(p.pos);
      m.rotation.set(p.pitch, -p.hdg, -p.roll);
      p.model.animate(dt, p);
      if (p.pitch > 0.01 && onG) m.position.y += 0;
      this.lightsFor(p, time);
    }
    for (const s of this.scenery) {
      const d = s.pos.distanceTo(cam.position);
      s.dist = d;
      s.model.g.visible = this.showScenery && !s.hide && d < 12000;
      if (s.model.g.visible) {
        const near = (160 + (TYPES[s.type]?.L || 14) * 12) * detail,
          l = d < near * (s.model.lod === 0 ? 1.12 : 1) ? 0 : 1;
        s.model.setLod(l);
        if (!s.done && l === 0) {
          s.model.animate(0, { eng: 0, gear: 1, flap: 0 });
          s.done = 1;
        }
      }
    }
    this.flushLights();
    this.updPuffs(dt);
  }
  placeScenery() {
    // Optional static dressing for empty stands: never labelled, never counted as live.
    const live = [...this.map.values()].filter((p) => p.init && (p.gnd || p.a.parked));
    if (!this.scenery.length) {
      const r = rng(20261),
        S = world.air.stands.filter((s) => s.wall < 75);
      const used = [];
      const pick = (l) => l[(r() * l.length) | 0];
      for (const s of S) {
        const near = world.air.stands
          .filter((o) => o !== s && Math.hypot(o.x - s.x, o.z - s.z) < 60 && Math.abs(wrapA(o.h - s.h)) < 0.4)
          .map((o) => Math.abs((o.x - s.x) * Math.cos(s.h) + (o.z - s.z) * Math.sin(s.h)))
          .filter((v) => v > 12);
        const gap = near.length ? Math.min(...near) : 60;
        const T1 = s.x < -500 && s.z > -1450,
          frt = s.x < -500 && s.z <= -1450,
          jet = s.z < -1560 && s.x > -200;
        if (r() > (T1 ? 0.52 : 0.6)) continue;
        let ty, al;
        if (gap < 27 || s.x > 480) {
          if (s.x > 480 && r() < 0.6) continue;
          [ty, al] = pick(
            s.x > 480
              ? [
                  ['BE20', null],
                  ['GLF6', null],
                  ['C56X', null],
                  ['PC12', null],
                  ['SF34', 'RXA'],
                ]
              : [
                  ['DH8D', 'QFA'],
                  ['SF34', 'RXA'],
                  ['DH8C', 'QFA'],
                ],
          );
        } else if (gap < 47)
          [ty, al] = T1
            ? pick([
                ['A21N', 'JST'],
                ['B738', 'VOZ'],
                ['A20N', 'ANZ'],
                ['A21N', 'BTK'],
                ['B38M', 'FJI'],
              ])
            : s.z > -1400
              ? pick([
                  ['A320', 'JST'],
                  ['A21N', 'JST'],
                  ['B738', 'VOZ'],
                  ['B738', 'VOZ'],
                  ['B38M', 'VOZ'],
                ])
              : pick([
                  ['B738', 'QFA'],
                  ['B738', 'QFA'],
                  ['A21N', 'QFA'],
                  ['BCS3', 'QFA'],
                ]);
        else
          [ty, al] = T1
            ? pick([
                ['A388', 'QFA'],
                ['B789', 'QFA'],
                ['A388', 'UAE'],
                ['A359', 'SIA'],
                ['B77W', 'ANZ'],
                ['A333', 'CES'],
                ['B789', 'ANA'],
                ['A35K', 'QTR'],
                ['A359', 'CPA'],
                ['B789', 'JST'],
                ['A333', 'CSN'],
                ['A35K', 'QTR'],
                ['B789', 'UAL'],
                ['A359', 'THA'],
              ])
            : frt
              ? pick([
                  ['B763', 'DHK'],
                  ['B77L', 'FDX'],
                  ['B748', 'UPS'],
                  ['A332', 'QFA'],
                  ['B744', 'SOO'],
                ])
              : pick([
                  ['A332', 'QFA'],
                  ['B738', 'QFA'],
                  ['B789', 'QFA'],
                ]);
        const G = airframe(ty),
          off = (G.noseGear ?? -10) * 1,
          half = TYPES[ty].b / 2,
          x = s.x - Math.sin(s.h) * -off,
          z = s.z + Math.cos(s.h) * -off;
        const cx = s.x + Math.sin(s.h) * off,
          cz = s.z - Math.cos(s.h) * off;
        const lim = Math.min(half, 40);
        if (used.some((u) => Math.hypot(u[0] - cx, u[1] - cz) < u[2] + lim + 2.5)) continue;
        const side = [
          [-1, 0.15],
          [1, 0.15],
          [-0.6, 0.2],
          [0.6, 0.2],
          [0, 0.5],
          [0, -0.42],
        ].some(([a, b]) => {
          const qx = cx + Math.cos(s.h) * a * half - Math.sin(s.h) * b * TYPES[ty].L,
            qz = cz + Math.sin(s.h) * a * half + Math.cos(s.h) * b * TYPES[ty].L;
          return sdf(6, qx, qz) < 1.5 || sdf(1, qx, qz) < -6 || sdf(0, qx, qz) < 8;
        });
        if (side) continue;
        used.push([cx, cz, lim]);
        const m = new Model(ty, al, 'S' + s.ref + used.length, null);
        m.g.rotation.order = 'YXZ';
        m.g.position.set(cx, groundH(cx, cz), cz);
        m.g.rotation.y = -s.h;
        this.group.add(m.g);
        this.scenery.push({ model: m, pos: m.g.position, r: lim, L: TYPES[ty].L, h: s.h, type: ty, stand: s });
      }
    }
    for (const s of this.scenery)
      s.hide = live.some(
        (p) =>
          Math.hypot(p.pos.x - s.pos.x, p.pos.z - s.pos.z) < s.r + (p.type === 'VEH' ? 2 : TYPES[p.type]?.b || 20) / 2,
      );
  }
  // ---- aircraft lights (one draw call for the whole fleet)
  initLights() {
    const N = 1400,
      g = new THREE.BufferGeometry();
    this.L = { n: 0, N, p: new Float32Array(N * 3), c: new Float32Array(N * 4), d: new Float32Array(N * 4), g };
    g.setAttribute('position', new THREE.BufferAttribute(this.L.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(this.L.c, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aD', new THREE.BufferAttribute(this.L.d, 4).setUsage(THREE.DynamicDrawUsage));
    this.lu = { uFogB: G_U.uFogB, uH: { value: 1080 }, uE: { value: 1 } };
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.lu,
      vertexShader: `attribute vec4 aC,aD; uniform float uH,uE,uFogB; varying vec3 vC; varying float vS; void main(){ vec4 mv=viewMatrix*vec4(position,1.); float d=length(mv.xyz); float k=1.; if(aD.w>-1.){ vec3 t=normalize(cameraPosition-position); float f=dot(t,aD.xyz); k=smoothstep(aD.w,mix(aD.w,1.,.8),f); k*=k; } float px=aC.a*uH*projectionMatrix[1][1]/d*1.5; float mn=2.6*uH/1080.; float s=max(px,mn); float cap=uH*.16; vC=aC.rgb*k*exp(-d*uFogB)*uE*min(1.,.18+px*px/(mn*mn)); vS=clamp(s/60.,0.,1.); gl_PointSize=min(s*1.7,cap); gl_Position=projectionMatrix*mv; if(k<.01) gl_Position=vec4(2.); }`,
      fragmentShader: `varying vec3 vC; varying float vS; void main(){ vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p); if(r>1.) discard; float g=exp(-r*7.)*.6+2.4*smoothstep(.12,0.,r)+vS*.2*exp(-abs(p.y)*22.)*(1.-abs(p.x)); gl_FragColor=vec4(vC*g*(1.-r),1.); }`,
    });
    this.pts = new THREE.Points(g, m);
    this.pts.frustumCulled = false;
    this.pts.renderOrder = 21;
    this.eng.scene.add(this.pts);
  }
  light(x, y, z, r, g, b, size, dx = 0, dy = 0, dz = 0, cone = -2) {
    const L = this.L,
      i = L.n;
    if (i >= L.N) return;
    L.n++;
    L.p.set([x, y, z], i * 3);
    L.c.set([r, g, b, size], i * 4);
    L.d.set([dx, dy, dz, cone], i * 4);
  }
  lightsFor(p, time) {
    if (p.dist > 45000 || !p.run) return;
    if (p.model.veh) {
      if (G_U.uLamp.value > 0.15) {
        const s = Math.sin(p.hdg),
          k = Math.cos(p.hdg);
        for (const w of [-0.7, 0.7])
          this.light(
            p.pos.x + s * 2.7 + k * w,
            p.pos.y + 0.95,
            p.pos.z - k * 2.7 + s * w,
            7,
            6.6,
            5.6,
            0.5,
            s,
            -0.02,
            -k,
            0.35,
          );
      }
      if ((time * 1.4) % 1 < 0.2) this.light(p.pos.x, p.pos.y + 2, p.pos.z, 5, 2.4, 0.1, 0.35);
      return;
    }
    const m = p.model.g;
    m.updateMatrixWorld();
    const e = m.matrixWorld.elements,
      ls = p.model.heli ? p.model.h.lights : airframe(p.type).lights,
      ph = (parseInt(p.hex, 16) % 97) / 97,
      fx = -e[8],
      fy = -e[9],
      fz = -e[10],
      rx = e[0],
      rz = e[2];
    const st = (time * 0.9 + ph) % 1,
      strobe = (st < 0.05 || (st > 0.12 && st < 0.17)) && !(p.gnd && p.gs < 12 && !this.onRw(p)),
      bc = (time * 0.8 + ph * 3) % 1 < 0.12;
    for (const [x, y, z, k] of ls) {
      const X = e[0] * x + e[4] * y + e[8] * z + e[12],
        Y = e[1] * x + e[5] * y + e[9] * z + e[13],
        Z = e[2] * x + e[6] * y + e[10] * z + e[14];
      if (k === 0) this.light(X, Y, Z, 2.2, 0.05, 0.03, 0.22, (fx - rx) * 0.7, 0, (fz - rz) * 0.7, -0.35);
      else if (k === 1) this.light(X, Y, Z, 0.05, 2.1, 0.45, 0.22, (fx + rx) * 0.7, 0, (fz + rz) * 0.7, -0.35);
      else if (k === 2) this.light(X, Y, Z, 1.6, 1.6, 1.5, 0.2, -fx, 0, -fz, -0.2);
      else if (k === 3) {
        if (bc) this.light(X, Y, Z, 5, 0.12, 0.08, 0.5);
      } else if (k === 4) {
        if (strobe) this.light(X, Y, Z, 11, 11.4, 12.6, 0.22 + 0.4 * G_U.uLamp.value);
      } else if (k === 5) {
        if ((!p.gnd && p.pos.y < 3100) || p.gs > 30)
          this.light(X, Y, Z, 22, 21, 18.5, 0.55 + 0.75 * G_U.uLamp.value, fx, fy - 0.05, fz, 0.72);
      } else if (k === 6 && p.gear > 0.9 && (p.gs > 1.5 || !p.gnd))
        this.light(X, Y, Z, 10, 9.6, 8.6, 0.8, fx, fy - 0.03, fz, 0.66);
    }
  }
  onRw(p) {
    return sdf(0, p.pos.x, p.pos.z) < 4;
  }
  flushLights() {
    const L = this.L;
    this.extraLights?.();
    this.lu.uH.value = this.eng.H;
    this.lu.uE.value = (0.3 / Math.max(0.25, this.eng.mFinal.uniforms.uExp.value)) * 1.4;
    for (const k of ['position', 'aC', 'aD']) L.g.attributes[k].needsUpdate = true;
    L.g.setDrawRange(0, L.n);
  }
  // ---- touchdown tyre smoke
  initPuffs() {
    const n = 160;
    this.pf = { n, i: 0, a: [] };
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uL: { value: new THREE.Vector3(1, 1, 1) } },
      vertexShader:
        'attribute vec2 aP; varying vec2 vU; varying float vA; void main(){ vU=uv*2.-1.; vec3 c=instanceMatrix[3].xyz; float s=aP.x; vA=aP.y; vec4 mv=viewMatrix*vec4(c,1.); mv.xy+=position.xy*s; gl_Position=projectionMatrix*mv; }',
      fragmentShader:
        'varying vec2 vU; varying float vA; uniform vec3 uL; void main(){ float r=dot(vU,vU); if(r>1.) discard; gl_FragColor=vec4(uL,vA*pow(1.-r,1.6)); }',
    });
    const g = new THREE.PlaneGeometry(1, 1);
    this.pfA = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
    g.setAttribute('aP', this.pfA);
    this.pfm = new THREE.InstancedMesh(g, m, n);
    this.pfm.frustumCulled = false;
    this.pfm.renderOrder = 15;
    this.eng.scene.add(this.pfm);
    for (let i = 0; i < n; i++) this.pf.a.push({ l: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 1 });
  }
  puff(p) {
    if (!TYPES[p.type]) return;
    const G = airframe(p.type),
      T = G.T;
    for (let k = 0; k < 26; k++) {
      const q = this.pf.a[this.pf.i++ % this.pf.n],
        s = k % 2 ? 1 : -1;
      q.l = 1;
      q.s = 1 + Math.random();
      q.p
        .set(s * T.gy + (Math.random() - 0.5), 0.3, (G.mainGear || 0) + Math.random() * 4)
        .applyMatrix4(new THREE.Matrix4().makeRotationY(-p.hdg))
        .add(p.pos);
      q.p.y = groundH(q.p.x, q.p.z) + 0.4;
      q.v.set(
        Math.sin(p.trk) * p.gs * 0.25 * Math.random(),
        0.8 + Math.random(),
        -Math.cos(p.trk) * p.gs * 0.25 * Math.random(),
      );
    }
  }
  updPuffs(dt) {
    const M = (this._m ||= new THREE.Matrix4());
    let any = false;
    this.pf.a.forEach((q, i) => {
      if (q.l > 0) {
        any = true;
        q.l -= dt / 3.2;
        q.p.addScaledVector(q.v, dt);
        q.v.multiplyScalar(Math.exp(-dt * 1.4));
        q.s += dt * 3.6;
      }
      M.makeTranslation(q.p.x, q.p.y, q.p.z);
      this.pfm.setMatrixAt(i, M);
      this.pfA.setXY(i, q.s, Math.max(0, q.l) ** 1.5 * 0.42);
    });
    this.pfm.visible = any;
    if (any) {
      this.pfm.instanceMatrix.needsUpdate = true;
      this.pfA.needsUpdate = true;
    }
    const s = this.sunL || 1;
    this.pfm.material.uniforms.uL.value.setScalar(s);
  }
}
