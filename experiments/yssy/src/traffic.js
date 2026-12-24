import * as THREE from 'three';
import { graphics } from './graphics.js';

import { world, groundH, sdf, std, lampPatch, rng, G_U } from './world.js';
import { vehParts, mats, carPaint } from './vehicles.js';
import { merge, TYPES, airframe } from './planes.js';
import { LAYER_BIG } from './engine.js';

const roadVehicles = Math.round(170 * graphics.traffic);
const airsideVehicles = Math.round(34 * graphics.traffic);
const initialAttempts = Math.round(260 * graphics.traffic);
const nearShadow = (o, n) => {
  o.onBeforeShadow = () => {
    o.userData.full = o.count;
    o.count = Math.min(o.count, n());
  };
  o.onAfterShadow = () => {
    o.count = o.userData.full;
  };
};
const V3 = THREE.Vector3,
  KINDS = ['sedan', 'suv', 'ute', 'van', 'bus', 'truck', 'tug', 'tanker', 'bagtug'];
const PAINT = [
  '#f2f3f3',
  '#e4e6e7',
  '#b9bec2',
  '#7c8287',
  '#3a3f44',
  '#15181a',
  '#1c1f22',
  '#8e1b1f',
  '#1d3f73',
  '#254b3c',
  '#c4bfae',
  '#274a86',
  '#a9adb0',
  '#f7f7f6',
];
// Instanced renderer for every non-player vehicle.
class Fleetlet {
  constructor(scene, cap) {
    const M = mats();
    this.k = {};
    this.cap = cap;
    for (const k of KINDS) {
      const p = vehParts(k),
        n = cap[k] || 20,
        set = [];
      const add = (g, m, c) => {
        if (!g) return null;
        const o = new THREE.InstancedMesh(g, m, n * (c || 1));
        o.count = 0;
        o.frustumCulled = false;
        o.castShadow = true;
        o.receiveShadow = true;
        scene.add(o);
        set.push(o);
        nearShadow(o, () => this.k[k].near * (c || 1));
        return o;
      };
      const paint = add(
        p.paint,
        lampPatch(carPaint({ roughness: 0.34, metalness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.1 })),
      );
      paint.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      const o = {
        p,
        n,
        paint,
        set,
        i: 0,
        body: [
          paint,
          add(p.glass, M.glassO),
          add(p.dark, M.dark),
          add(p.white, M.white),
          add(p.head, M.head),
          add(p.tail, M.tail),
          add(p.amber, M.amber),
        ].filter(Boolean),
        tyre: add(p.tyreLo, M.tyre, p.wheels.length),
        rim: add(p.rim, M.rim, p.wheels.length),
      };
      o.rim.castShadow = false;
      this.k[k] = o;
    }
    this.m = new THREE.Matrix4();
    this.w = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler(0, 0, 0, 'YXZ');
    this.s = new V3(1, 1, 1);
    this.t = new THREE.Matrix4();
  }
  begin() {
    for (const k of KINDS) this.k[k].i = this.k[k].near = 0;
  }
  mark() {
    for (const k of KINDS) this.k[k].near = this.k[k].i;
  } // everything drawn so far is close enough to cast a visible shadow
  put(k, pos, hdg, pitch, color, spin = 0, steer = 0) {
    const o = this.k[k];
    if (o.i >= o.n) return;
    const i = o.i++;
    this.e.set(pitch, -hdg, 0);
    this.q.setFromEuler(this.e);
    this.m.compose(pos, this.q, this.s);
    for (const b of o.body) b.setMatrixAt(i, this.m);
    o.paint.instanceColor.setXYZ(i, color.r, color.g, color.b);
    const W = o.p.wheels;
    for (let j = 0; j < W.length; j++) {
      this.t.makeRotationY(j < 2 ? steer : 0);
      this.w.makeRotationX(-spin);
      this.t.multiply(this.w);
      this.t.setPosition(W[j][0], W[j][1], W[j][2]);
      this.w.multiplyMatrices(this.m, this.t);
      o.tyre.setMatrixAt(i * W.length + j, this.w);
      o.rim.setMatrixAt(i * W.length + j, this.w);
    }
  }
  end() {
    for (const k of KINDS) {
      const o = this.k[k];
      for (const b of o.body) {
        b.count = o.i;
        b.instanceMatrix.needsUpdate = true;
      }
      o.paint.instanceColor.needsUpdate = true;
      o.tyre.count = o.rim.count = o.i * o.p.wheels.length;
      o.tyre.instanceMatrix.needsUpdate = o.rim.instanceMatrix.needsUpdate = true;
    }
  }
}
const SPEED = {
  motorway: 25,
  motorway_link: 17,
  trunk: 18,
  trunk_link: 13,
  primary: 16,
  primary_link: 12,
  secondary: 14.5,
  tertiary: 13,
  residential: 9.5,
  service: 5.5,
  unclassified: 11,
  living_street: 5,
};
export class Traffic {
  constructor(eng, fleet) {
    this.eng = eng;
    this.fleet = fleet;
    this.on = true;
    this.r = rng(777);
    this.fl = new Fleetlet(eng.scene, {
      sedan: 90,
      suv: 80,
      ute: 60,
      van: 40,
      bus: 14,
      truck: 24,
      tug: 60,
      tanker: 40,
      bagtug: 80,
    });
    this.cars = [];
    this.cell = new Map();
    this.J = new Map();
    this.acc = 0;
    // graph: every road becomes a polyline with cumulative length; junction ids link them
    this.R = world.roads.map((r, id) => {
      const n = r.p.length / 3,
        L = [0];
      for (let i = 1; i < n; i++)
        L.push(L[i - 1] + Math.hypot(r.p[i * 3] - r.p[i * 3 - 3], r.p[i * 3 + 1] - r.p[i * 3 - 2]));
      const o = { id, r, n, L, len: L[n - 1], j: [], v: r.a ? 6.5 : SPEED[r.c] || 10, sig: 0 };
      for (let i = 0; i < r.j.length; i += 2) {
        const q = { i: r.j[i], s: L[r.j[i]], id: r.j[i + 1] };
        o.j.push(q);
        let a = this.J.get(q.id);
        if (!a) this.J.set(q.id, (a = []));
        a.push([o, q]);
      }
      o.j.sort((a, b) => a.s - b.s);
      const C = 300;
      for (let i = 0; i < n; i += 4) {
        const k = Math.floor(r.p[i * 3] / C) + ',' + Math.floor(r.p[i * 3 + 1] / C);
        let a = this.cell.get(k);
        if (!a) this.cell.set(k, (a = []));
        a.push([o, L[i]]);
      }
      return o;
    });
    this.gse = [];
    this.crew = new Crew(eng.scene);
    this.cones(eng.scene);
    this.lastG = new V3(1e9, 0, 0);
    this.P = new V3();
    this.blockers = [];
  }
  at(o, s, dir, off, out) {
    const { L, r } = o;
    let a = 0,
      b = o.n - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (L[m] > s) b = m;
      else a = m;
    }
    const f = Math.min(1, Math.max(0, (s - L[a]) / (L[b] - L[a] || 1))),
      p = r.p;
    const dx = p[b * 3] - p[a * 3],
      dz = p[b * 3 + 1] - p[a * 3 + 1],
      d = Math.hypot(dx, dz) || 1;
    let tx = dx / d,
      tz = dz / d;
    out.hdg = Math.atan2(tx * dir, -tz * dir);
    out.x = p[a * 3] + dx * f - Math.cos(out.hdg) * off;
    out.z = p[a * 3 + 1] + dz * f - Math.sin(out.hdg) * off;
    out.y = p[a * 3 + 2] + (p[b * 3 + 2] - p[a * 3 + 2]) * f;
    out.pitch = Math.atan2((p[b * 3 + 2] - p[a * 3 + 2]) * dir, d);
    out.el = out.y - groundH(out.x, out.z);
    if (Math.abs(out.el) < 0.35 && !r.b && !r.t) out.y = Math.max(out.y, groundH(out.x, out.z));
    out.y += 0.05;
    return out;
  }
  laneOff(o, dir, lane) {
    const { w, l, o: ow } = o.r;
    const usable = w - (o.r.a || w < 7 ? 0.6 : 1.2),
      lw = usable / Math.max(1, l);
    if (ow) return (l / 2 - 0.5 - Math.min(lane, l - 1)) * lw;
    const h = Math.max(1, Math.floor(l / 2));
    return l < 2 ? w * 0.22 : (h - 0.5 - Math.min(lane, h - 1)) * lw;
  } // left-hand traffic: positive offset = left of travel
  spawn(p, R0, R1, airside) {
    const r = this.r;
    for (let tries = 0; tries < 14; tries++) {
      const a = r() * 6.283,
        d = R0 + (R1 - R0) * Math.sqrt(r()),
        k = Math.floor((p.x + Math.sin(a) * d) / 300) + ',' + Math.floor((p.z + Math.cos(a) * d) / 300),
        c = this.cell.get(k);
      if (!c) continue;
      const [o, s] = c[(r() * c.length) | 0];
      if (!!o.r.a !== airside || o.len < 14) continue;
      if (!airside && (/service|living/.test(o.r.c) ? r() < 0.88 : /residential/.test(o.r.c) ? r() < 0.7 : false))
        continue;
      const dir = o.r.o ? 1 : r() < 0.5 ? 1 : -1,
        lane = (r() * o.r.l) | 0;
      const t = this.at(o, s, dir, 0, {}),
        dist = Math.hypot(t.x - p.x, t.z - p.z);
      if (dist < R0 * 0.7 || dist > R1) continue;
      if (this.cars.some((q) => Math.hypot(q.x - t.x, q.z - t.z) < 14)) continue;
      const q = r();
      const kind = airside
        ? q < 0.34
          ? 'bagtug'
          : q < 0.6
            ? 'ute'
            : q < 0.74
              ? 'van'
              : q < 0.86
                ? 'tanker'
                : q < 0.94
                  ? 'truck'
                  : 'tug'
        : q < 0.4
          ? 'sedan'
          : q < 0.72
            ? 'suv'
            : q < 0.84
              ? 'ute'
              : q < 0.92
                ? 'van'
                : q < 0.96
                  ? 'truck'
                  : 'bus';
      return {
        o,
        s,
        dir,
        lane,
        kind,
        v: o.v * 0.7,
        color: new THREE.Color(
          airside
            ? kind === 'bagtug'
              ? '#e9c22c'
              : kind === 'ute'
                ? '#f1d21f'
                : '#f0f1f1'
            : kind === 'bus'
              ? '#2f6fb0'
              : PAINT[(r() * PAINT.length) | 0],
        ),
        sp: 0.85 + r() * 0.28,
        spin: 0,
        x: t.x,
        y: t.y,
        z: t.z,
        hdg: t.hdg,
        pitch: 0,
        off: this.laneOff(o, dir, lane),
        len: vehParts(kind).d.len,
        a: airside,
        dol: airside && kind === 'bagtug' ? 1 + ((r() * 3) | 0) : 0,
        tr: [],
      };
    }
    return null;
  }
  next(c, q) {
    const L = (this.J.get(q.id) || []).filter(([o]) => !!o.r.a === !!c.a && o.len > 5);
    const opt = [];
    for (const [o, j] of L)
      for (const dir of [1, -1]) {
        if (o.r.o && dir < 0) continue;
        const room = dir > 0 ? o.len - j.s : j.s;
        if (room < 7) continue;
        if (o === c.o && dir !== c.dir) continue;
        const t = this.at(o, j.s + dir * 3, dir, 0, {});
        let dh = t.hdg - c.hdg;
        while (dh > Math.PI) dh -= 6.2832;
        while (dh < -Math.PI) dh += 6.2832;
        if (Math.abs(dh) > 2.4) continue;
        const minor = /service|living|residential/.test(o.r.c) && !o.r.a;
        opt.push([o, j, dir, (Math.abs(dh) < 0.5 ? 5 : 1.4) * (minor ? 0.22 : 1), dh]);
      }
    if (!opt.length) return null;
    let t = opt.reduce((s, o) => s + o[3], 0) * this.r();
    for (const o of opt) {
      t -= o[3];
      if (t <= 0) return o;
    }
    return opt[0];
  }
  update(dt, cam, player, time, lamp) {
    const p = cam.position;
    if (this.lp && this.lp.distanceTo(p) > 350) this.warm = false;
    (this.lp ||= new V3()).copy(p);
    if (this.on) {
      const agl = p.y - groundH(p.x, p.z),
        R1 = 700 + Math.min(700, agl * 2);
      for (let i = this.cars.length - 1; i >= 0; i--) {
        const c = this.cars[i];
        if (c.dead || Math.hypot(c.x - p.x, c.z - p.z) > R1 * 1.2) this.cars.splice(i, 1);
      }
      let na = 0,
        nr = 0;
      for (const c of this.cars) c.a ? na++ : nr++;
      const first = !this.warm;
      for (let i = 0; i < (first ? initialAttempts : 3); i++) {
        if (nr < roadVehicles) {
          const c = this.spawn(p, first ? 15 : Math.min(260, R1 * 0.4), R1, false);
          if (c) {
            this.cars.push(c);
            nr++;
          }
        }
        if (na < airsideVehicles) {
          const c = this.spawn(p, first ? 30 : 160, R1, true);
          if (c) {
            this.cars.push(c);
            na++;
          }
        }
      }
      this.warm = true;
    } else this.cars.length = 0;
    // neighbours by coarse hash for following distance
    const H = new Map(),
      hk = (x, z) => ((x / 30) | 0) * 9973 + ((z / 30) | 0);
    for (const c of this.cars) {
      const k = hk(c.x, c.z);
      let a = H.get(k);
      if (!a) H.set(k, (a = []));
      a.push(c);
    }
    const T = {};
    const blk = player ? [player] : [];
    for (const f of this.fleet.map.values())
      if (f.gnd && f.gs > 0.5 && f.dist < 2500 && f.model)
        blk.push({ x: f.pos.x, z: f.pos.z, y: f.pos.y, r: f.type === 'VEH' ? 2.5 : 34 });
    for (const c of this.cars) {
      let lim = c.o.v * c.sp;
      const fx = Math.sin(c.hdg),
        fz = -Math.cos(c.hdg);
      const look = 8 + c.v * 1.5;
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          for (const q of H.get(hk(c.x + i * 30, c.z + j * 30)) || []) {
            if (q === c || Math.abs(q.y - c.y) > 3) continue;
            const dx = q.x - c.x,
              dz = q.z - c.z,
              f = dx * fx + dz * fz;
            if (f < 0.5 || f > look + 14) continue;
            const l = Math.abs(dx * fz - dz * fx);
            const same = Math.cos(q.hdg - c.hdg);
            if (l > (same > 0.5 ? 1.5 : 1.2 + f * 0.06) || same < -0.5) continue;
            const gap = f - (c.len + q.len) / 2 - 1.6 - (q.dol || 0) * 3.4;
            lim = Math.min(lim, Math.max(0, same > 0.3 ? q.v * 0.96 + gap * 0.55 : gap * 0.4));
          }
      for (const b of blk) {
        if (Math.abs(b.y - c.y) > 4) continue;
        const dx = b.x - c.x,
          dz = b.z - c.z,
          f = dx * fx + dz * fz,
          l = Math.abs(dx * fz - dz * fx),
          R = b.r || 2.2;
        if (f > 0 && f < look + R + 8 && l < R + 0.6)
          lim = Math.min(lim, Math.max(0, (f - R - c.len / 2 - 2) * 0.5));
      }
      if (c.turn) lim = Math.min(lim, 6.5);
      c.stuck = lim < 0.4 ? (c.stuck || 0) + dt : 0;
      if (c.stuck > 14 && !(Math.hypot(c.x - p.x, c.z - p.z) < 120)) c.dead = 1;
      c.brk = lim < c.v - 0.6;
      c.v += Math.max(-7 * dt, Math.min(2.4 * dt, lim - c.v));
      if (c.v < 0) c.v = 0;
      const s0 = c.s;
      c.s += c.v * dt * c.dir;
      if (c.turn) {
        if (!c.pend || (c.s - c.pend[1].s) * c.dir >= 0) c.turn = 0;
      }
      if (!c.plan) {
        let b = null;
        for (const q of c.o.j) {
          const f = (q.s - s0) * c.dir;
          if (f > 0.01 && (!b || f < b.f)) b = { q, f };
        }
        if (b) {
          const end = c.dir > 0 ? c.o.len - b.q.s < 1 : b.q.s < 1;
          if (end || this.r() < 0.3) c.plan = { q: b.q, n: this.next(c, b.q), end };
          else c.plan = { q: b.q, n: null, pass: 1 };
        } else c.plan = { none: 1 };
      }
      const pl = c.plan;
      if (pl.q && (c.s - pl.q.s) * c.dir >= 0) {
        const over = Math.abs(c.s - pl.q.s);
        c.plan = null;
        if (pl.n && !pl.pass) {
          const [o, j, dir, , dh] = pl.n;
          if (o !== c.o || dir !== c.dir) {
            c.o = o;
            c.dir = dir;
            c.s = j.s + dir * over;
            c.lane = Math.min(c.lane, o.r.l - 1);
            if (Math.abs(dh) > 0.5) c.v = Math.min(c.v, 6);
          }
        } else if (pl.end) c.dead = 1;
      } else if (pl.q && pl.n && Math.abs(pl.n[4]) > 0.5) {
        const f = Math.abs(pl.q.s - c.s);
        if (f < 28) c.v = Math.min(c.v, Math.max(4.5, 4.5 + f * 0.35));
      }
      if (c.s < 0 || c.s > c.o.len) {
        c.dead = 1;
        c.s = Math.max(0, Math.min(c.o.len, c.s));
      }
      c.off += (this.laneOff(c.o, c.dir, c.lane) - c.off) * Math.min(1, dt * 1.6);
      this.at(c.o, c.s, c.dir, c.off, T);
      const k = 1 - Math.exp(-dt * Math.max(2.5, c.v * 0.55));
      const jump = Math.hypot(T.x - c.x, T.z - c.z);
      if (jump > 25) {
        c.x = T.x;
        c.z = T.z;
        c.y = T.y;
      }
      const ox = c.x,
        oz = c.z;
      c.x += (T.x - c.x) * k + 0;
      c.z += (T.z - c.z) * k;
      c.y += (T.y - c.y) * Math.min(1, dt * 9);
      let dh = T.hdg - c.hdg;
      while (dh > Math.PI) dh -= 6.2832;
      while (dh < -Math.PI) dh += 6.2832;
      c.hdg += dh * Math.min(1, dt * Math.max(1.5, c.v * 0.38));
      c.steer = Math.max(-0.5, Math.min(0.5, -dh * 0.8));
      c.pitch += (T.pitch - c.pitch) * Math.min(1, dt * 5);
      c.spin += Math.hypot(c.x - ox, c.z - oz) / 0.36;
    }
    this.draw(cam, time, lamp, dt);
  }
  draw(cam, time, lamp, dt) {
    const F = this.fl;
    F.begin();
    const P = this.P,
      f = this.fleet,
      M = mats();
    M.head.emissiveIntensity = lamp > 0.2 ? 9 : 0.5;
    M.tail.emissiveIntensity = lamp > 0.2 ? 2.2 : 0.2;
    M.amber.emissiveIntensity = (time * 1.4) % 1 < 0.35 ? 7 : 0.3;
    this.dn = 0;
    const cx = cam.position.x,
      cz = cam.position.z,
      close = (o) => Math.abs(o.x - cx) < 150 && Math.abs(o.z - cz) < 150,
      near = [],
      far = [];
    for (const c of this.cars) (close(c) ? near : far).push(c);
    this.ground(cam.position);
    const nC = near.length,
      gN = [],
      gF = [];
    for (const g of this.gse) (close(g) ? gN : gF).push(g);
    const gse = (L) => {
      for (const g of L) {
        P.set(g.x, g.y, g.z);
        if (g.k === 'dolly') this.dolly(g.x, g.y, g.z, g.h);
        else F.put(g.k, P, g.h, 0, g.c, 0, 0);
      }
    };
    gse(gN);
    near.push(...far);
    let ci = 0;
    if (!nC) F.mark();
    for (const c of near) {
      P.set(c.x, c.y, c.z);
      F.put(c.kind, P, c.hdg, c.pitch, c.color, c.spin, c.steer);
      const d = Math.hypot(c.x - cam.position.x, c.z - cam.position.z);
      if (c.dol) {
        let px = c.x - Math.sin(c.hdg) * 1.6,
          pz = c.z + Math.cos(c.hdg) * 1.6;
        for (let i = 0; i < c.dol; i++) {
          const t = (c.tr[i] ||= { x: px - Math.sin(c.hdg) * 2.9, z: pz + Math.cos(c.hdg) * 2.9 });
          const dx = px - t.x,
            dz = pz - t.z,
            l = Math.hypot(dx, dz) || 1;
          t.x = px - (dx / l) * 2.9;
          t.z = pz - (dz / l) * 2.9;
          this.dolly((px + t.x) / 2, c.y, (pz + t.z) / 2, Math.atan2(dx, -dz));
          px = t.x;
          pz = t.z;
        }
      }
      if (lamp > 0.15 && d < 1800) {
        const s = Math.sin(c.hdg),
          k = Math.cos(c.hdg),
          L = c.len / 2,
          hw = 0.68;
        for (const w of [-hw, hw]) {
          f.light(
            c.x + s * (L + 0.1) + k * w,
            c.y + 0.72,
            c.z - k * (L + 0.1) + s * w,
            7,
            6.6,
            5.6,
            0.5,
            s,
            -0.02,
            -k,
            0.35,
          );
          f.light(
            c.x - s * (L + 0.1) + k * w,
            c.y + 0.8,
            c.z + k * (L + 0.1) + s * w,
            c.brk ? 6 : 1.7,
            0.05,
            0.03,
            0.26,
            -s,
            0,
            k,
            0.1,
          );
        }
      } else if (c.brk && d < 250) {
        const s = Math.sin(c.hdg),
          k = Math.cos(c.hdg),
          L = c.len / 2;
        for (const w of [-0.68, 0.68])
          f.light(
            c.x - s * (L + 0.1) + k * w,
            c.y + 0.8,
            c.z + k * (L + 0.1) + s * w,
            3.4,
            0.05,
            0.03,
            0.22,
            -s,
            0,
            k,
            0.1,
          );
      }
      if (vehParts(c.kind).amber && (time * 1.4 + c.sp * 5) % 1 < 0.2 && d < 1500)
        f.light(c.x, c.y + (c.len > 6 ? 2.9 : 2), c.z, 5, 2.4, 0.1, 0.3);
      if (++ci === nC) F.mark();
    }
    gse(gF);
    F.end();
    this.dol.count = this.dolW.count = this.dn;
    this.dol.instanceMatrix.needsUpdate = this.dolW.instanceMatrix.needsUpdate = true;
    this.crew.update(time, cam);
  }
  dolly(x, y, z, h) {
    if (this.dn >= 260) return;
    const m = (this._dm ||= new THREE.Matrix4());
    m.makeRotationY(-h);
    m.setPosition(x, y, z);
    this.dol.setMatrixAt(this.dn, m);
    this.dolW.setMatrixAt(this.dn++, m);
  }
  cones(scene) {
    const b = (sx, sy, sz, x, y, z) => {
      const g = new THREE.BoxGeometry(sx, sy, sz);
      g.translate(x, y, z);
      return g;
    };
    const d = merge([
      b(1.45, 0.1, 2.5, 0, 0.5, 0),
      b(1.4, 0.95, 0.05, 0, 1, 1.2),
      b(1.4, 0.95, 0.05, 0, 1, -1.2),
      b(1.2, 0.75, 2.1, 0, 0.95, 0),
    ]);
    const w = [];
    for (const X of [-0.6, 0.6])
      for (const Z of [-0.9, 0.9]) {
        const c = new THREE.CylinderGeometry(0.2, 0.2, 0.14, 12);
        c.rotateZ(1.5708);
        c.translate(X, 0.2, Z);
        w.push(c);
      }
    this.dol = new THREE.InstancedMesh(d, std({ color: 0x8b8378, roughness: 0.8 }), 260);
    this.dolW = new THREE.InstancedMesh(merge(w), mats().tyre, 260);
    for (const o of [this.dol, this.dolW]) {
      o.frustumCulled = false;
      o.castShadow = o.receiveShadow = true;
      o.count = 0;
      scene.add(o);
    }
    const c = new THREE.CylinderGeometry(0.03, 0.16, 0.68, 14);
    c.translate(0, 0.37, 0);
    const base = b(0.4, 0.04, 0.4, 0, 0.02, 0);
    this.cone = new THREE.InstancedMesh(merge([c, base]), std({ color: 0xff5a12, roughness: 0.6 }), 600);
    this.cone.frustumCulled = false;
    this.cone.castShadow = true;
    this.cone.count = 0;
    scene.add(this.cone);
    // belt loader and ground power unit
    const bl = merge([
        b(1.9, 0.55, 4.6, 0, 0.72, 0),
        b(1.7, 0.5, 1.1, -0.0, 1.2, 1.7),
        (() => {
          const g = new THREE.BoxGeometry(1.05, 0.22, 7.4);
          g.rotateX(0.27);
          g.translate(0.2, 2.0, -0.6);
          return g;
        })(),
      ]),
      bw = [];
    for (const X of [-0.85, 0.85])
      for (const Z of [-1.5, 1.5]) {
        const q = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 16);
        q.rotateZ(1.5708);
        q.translate(X, 0.36, Z);
        bw.push(q);
      }
    this.belt = new THREE.InstancedMesh(bl, std({ color: 0xe8eaea, roughness: 0.5 }), 90);
    this.beltW = new THREE.InstancedMesh(merge(bw), mats().tyre, 90);
    this.gpu = new THREE.InstancedMesh(
      merge([b(1.7, 1.5, 3, 0, 1.15, 0), b(1.5, 0.3, 3.3, 0, 0.35, 0)]),
      std({ color: 0xd8b21c, roughness: 0.55 }),
      60,
    );
    for (const o of [this.belt, this.beltW, this.gpu]) {
      o.frustumCulled = false;
      o.castShadow = o.receiveShadow = true;
      o.count = 0;
      scene.add(o);
    }
  }
  // turnaround equipment and people around every parked aircraft near the viewer
  ground(p) {
    const key = this.fleet.scenery.length + this.fleet.map.size;
    if (p.distanceTo(this.lastG) < 60 && key === this.gk && (this.gt = (this.gt || 0) + 1) < 240) return;
    this.lastG.copy(p);
    this.gk = key;
    this.gt = 0;
    const L = [];
    for (const s of this.fleet.scenery)
      if (!s.hide && this.fleet.showScenery) L.push([s.pos, s.h, s.type, s.model.seed]);
    for (const f of this.fleet.map.values())
      if (
        f.init &&
        f.gnd &&
        f.gs < 0.6 &&
        f.type !== 'HELI' &&
        TYPES[f.type]?.L > 18 &&
        this.fleet.stand(f.rx, f.rz)
      )
        L.push([f.pos, f.hdg, f.type, f.hex]);
    const g = (this.gse = []),
      cones = [],
      belts = [],
      gpus = [],
      crew = [];
    const wht = new THREE.Color('#eef0f0'),
      yel = new THREE.Color('#e9c22c'),
      M4 = () => new THREE.Matrix4();
    for (const [pos, h, type, seed] of L) {
      if (Math.hypot(pos.x - p.x, pos.z - p.z) > 900) continue;
      const T = TYPES[type],
        G = airframe(type),
        q = rng([...String(seed)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7));
      const W = (r, f) => {
        const x = pos.x + Math.cos(h) * r + Math.sin(h) * f,
          z = pos.z + Math.sin(h) * r - Math.cos(h) * f;
        return [x, groundH(x, z), z];
      };
      const free = (a) => sdf(6, a[0], a[2]) > 2.5;
      const L2 = T.L / 2,
        nose = -(G.noseGear ?? -L2 * 0.8),
        hw = T.D / 2,
        big = T.L > 50;
      const add = (k, r, f, dh, c = wht) => {
        const a = W(r, f);
        if (free(a)) g.push({ k, x: a[0], y: a[1] + 0.02, z: a[2], h: h + dh, c });
      };
      const inst = (A, r, f, dh) => {
        const a = W(r, f);
        if (!free(a)) return;
        const m = M4().makeRotationY(-(h + dh));
        m.setPosition(a[0], a[1] + 0.02, a[2]);
        A.push(m);
      };
      const man = (r, f, dh, pose) => {
        const a = W(r, f);
        if (free(a)) crew.push([a[0], a[1] + 0.02, a[2], h + dh, pose, q()]);
      };
      if (q() < 0.55) add('tug', 0, nose + 7.4, Math.PI, wht);
      const st = L2 * 0.42;
      inst(belts, hw + 3.6, st, -Math.PI / 2);
      if (big) inst(belts, hw + 3.8, -L2 * 0.45, -Math.PI / 2);
      add('bagtug', hw + 9.4, st + 5, 0, yel);
      for (let i = 0; i < (big ? 4 : 3); i++) add('dolly', hw + 9.4, st + 1.4 - i * 2.95, 0);
      if (q() < 0.7) add('truck', -hw * 0 + hw + 6.5, -L2 * 0.62, -Math.PI / 2, wht);
      if (q() < 0.6) add('tanker', big ? T.b * 0.3 : T.b * 0.3, -T.L * 0.03 + (big ? 4 : 2), 0.1, wht);
      if (q() < 0.8) add('ute', -(T.b / 2 + 4), nose - 2, 0.4, new THREE.Color('#f1d21f'));
      inst(gpus, hw + 3, nose + 1.6, 0.2);
      for (const s of [-1, 1]) {
        for (const [r, f] of [
          [T.b / 2 + 1.2, -T.L * 0.1],
          [T.eng?.[0] ? T.eng[0].y + 1.6 : 4, T.L * 0.16],
          [2, -L2 - 1.5],
        ]) {
          const a = W(s * r, f);
          if (!free(a)) continue;
          const m = M4();
          m.setPosition(a[0], a[1], a[2]);
          cones.push(m);
        }
      }
      man(hw + 5.6, st + 1.2, -1.6, 0);
      man(hw + 7.8, st - 1.6, 1.4, 1);
      if (q() < 0.8) man(1.8, nose + 3.4, 2.9, 0);
      if (q() < 0.6) man(-(T.b * 0.28), nose - T.L * 0.3, 0.5, 2);
      if (big) man(hw + 6, -L2 * 0.45 + 1.5, -1.2, 1);
    }
    const fill = (o, A) => {
      o.count = Math.min(A.length, o.instanceMatrix.count);
      for (let i = 0; i < o.count; i++) o.setMatrixAt(i, A[i]);
      o.instanceMatrix.needsUpdate = true;
    };
    fill(this.cone, cones);
    fill(this.belt, belts);
    fill(this.beltW, belts);
    fill(this.gpu, gpus);
    this.crew.ground(crew, p);
  }
}
// ---------------------------------------------------------------- people
function humanGeo(pose, part) {
  const b = (sx, sy, sz, x, y, z, rx = 0) => {
    const g = new THREE.CapsuleGeometry(Math.min(sx, sz) / 2, Math.max(0.01, sy - Math.min(sx, sz)), 4, 9);
    g.scale(sx / Math.min(sx, sz), 1, sz / Math.min(sx, sz));
    if (rx) {
      g.translate(0, -sy / 2, 0);
      g.rotateX(rx);
      g.translate(0, sy / 2, 0);
    }
    g.translate(x, y, z);
    return g;
  };
  const w = pose === 1 ? 0.42 : pose === 2 ? 0.5 : 0.05;
  if (part === 'legs')
    return merge([
      b(0.17, 0.88, 0.18, -0.1, 0.44, 0, w),
      b(0.17, 0.88, 0.18, 0.1, 0.44, 0, -w),
      b(0.13, 0.1, 0.28, -0.1, 0.06, -w * 0.8 - 0.05),
      b(0.13, 0.1, 0.28, 0.1, 0.06, w * 0.8 - 0.05),
    ]);
  if (part === 'vest') return merge([b(0.44, 0.66, 0.25, 0, 1.13, 0)]);
  if (part === 'arms')
    return merge([
      b(0.11, 0.62, 0.12, -0.27, 1.12, 0, -w * 0.9 - (pose === 0 ? 0.5 : 0)),
      b(0.11, 0.62, 0.12, 0.27, 1.12, 0, w * 0.9),
    ]);
  const h = new THREE.SphereGeometry(0.115, 14, 10);
  h.scale(0.92, 1.15, 1);
  h.translate(0, 1.61, 0);
  const n = new THREE.CylinderGeometry(0.055, 0.06, 0.14, 8);
  n.translate(0, 1.46, 0);
  if (part === 'skin') return merge([h, n]);
  const c = new THREE.SphereGeometry(0.128, 14, 8, 0, 6.3, 0, 1.45);
  c.scale(0.95, 1.1, 1.05);
  c.translate(0, 1.635, 0.008);
  return c;
}
class Crew {
  constructor(scene) {
    this.max = 240;
    this.sets = [0, 1, 2].map((p) =>
      ['legs', 'vest', 'arms', 'skin', 'cap'].map((k) => {
        const o = new THREE.InstancedMesh(
          humanGeo(p, k),
          std({
            color: { legs: 0x1c2430, arms: 0x27364a, skin: 0xa9744f, cap: 0x20242a, vest: 0xffffff }[k],
            roughness: 0.85,
          }),
          this.max,
        );
        o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3).fill(1), 3);
        o.count = 0;
        o.frustumCulled = false;
        o.castShadow = o.receiveShadow = true;
        o.userData.k = k;
        scene.add(o);
        return o;
      }),
    );
    this.list = [];
    this.land = null;
  }
  terminals() {
    const r = rng(31),
      out = [];
    for (const g of world.air.gates) void g;
    const spots = [];
    for (const o of world.roads)
      if (!o.a && !o.t && o.p.length > 6 && /service|unclassified|tertiary|secondary|primary/.test(o.c))
        for (let i = 0; i < o.p.length; i += 3) {
          const x = o.p[i],
            z = o.p[i + 1];
          if (Math.abs(o.p[i + 2] - groundH(x, z)) > 0.3) continue;
          const d = sdf(6, x, z);
          if (
            d > 3 &&
            d < 12 &&
            ((x < -900 && z > -1500 && z < -300) || (x > 200 && x < 1100 && z < -1300 && z > -2300))
          )
            spots.push([x, z, o.w]);
        }
    for (let i = 0; i < 150 && spots.length; i++) {
      const [x, z, w] = spots[(r() * spots.length) | 0];
      let gx = 0,
        gz = 0;
      for (let k = 0; k < 8; k++) {
        const a = k * 0.785,
          d = sdf(6, x + Math.sin(a) * 4, z + Math.cos(a) * 4);
        gx -= Math.sin(a) * d;
        gz -= Math.cos(a) * d;
      }
      const l = Math.hypot(gx, gz) || 1,
        off = w / 2 + 1 + r() * 2;
      const X = x + (gx / l) * off + (r() - 0.5) * 8,
        Z = z + (gz / l) * off + (r() - 0.5) * 8;
      if (sdf(6, X, Z) < 0.6 || sdf(7, X, Z) < 0.5) continue;
      out.push([X, groundH(X, Z) + 0.02, Z, r() * 6.28, (r() * 3) | 0, r(), 1]);
    }
    return out;
  }
  ground(l) {
    this.land ||= this.terminals();
    this.list = [...l, ...this.land];
    this.dirty = true;
  }
  update(t, cam) {
    const n = [0, 0, 0],
      m = (this._m ||= new THREE.Matrix4()),
      q = new THREE.Quaternion(),
      e = new THREE.Euler(),
      s = new V3(),
      P = new V3(),
      c = new THREE.Color(),
      civ = ['#33475e', '#7b2f36', '#c9c4b8', '#2d5a45', '#1f2124', '#8a8f94', '#b57b3a'];
    for (const a of this.list) {
      const d = Math.hypot(a[0] - cam.position.x, a[2] - cam.position.z);
      if (d > 420) continue;
      const k = a[4],
        i = n[k];
      if (i >= this.max) continue;
      n[k]++;
      e.set(0, -a[3] + Math.sin(t * 0.4 + a[5] * 9) * 0.25, Math.sin(t * 1.1 + a[5] * 20) * 0.012);
      q.setFromEuler(e);
      s.setScalar(0.95 + a[5] * 0.12);
      P.set(a[0], a[1], a[2]);
      m.compose(P, q, s);
      for (const o of this.sets[k]) {
        o.setMatrixAt(i, m);
        if (o.userData.k === 'vest') {
          c.set(a[6] ? civ[((a[5] * 97) | 0) % 7] : a[5] < 0.7 ? '#d8f21a' : '#ff6a13');
          o.instanceColor.setXYZ(i, c.r, c.g, c.b);
        } else if (o.userData.k === 'skin') {
          const v = 0.55 + a[5] * 0.85;
          o.instanceColor.setXYZ(i, v, v, v);
        }
      }
    }
    this.sets.forEach((S, k) =>
      S.forEach((o) => {
        o.count = n[k];
        o.instanceMatrix.needsUpdate = true;
        o.instanceColor.needsUpdate = true;
      }),
    );
  }
}
