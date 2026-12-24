import * as THREE from 'three';
import { world, groundH, floorAt, collide } from './world.js';
import { makeJet } from './jet-model.js';
import { JetFx } from './jet-fx.js';
// Flight model for the F/A-18F. The state is a flight-path frame (nose along the velocity, up along the lift) plus speed, so the
// stick asks for g and roll rate the way the real fly-by-wire does, and with hands off the aircraft holds the path it is on.
const V3 = THREE.Vector3,
  G = 9.81,
  D2R = Math.PI / 180,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  ease = (k, dt) => 1 - Math.exp(-dt / k),
  wrap = (a) => {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  },
  sm = (a, b, v) => {
    v = clamp((v - a) / (b - a), 0, 1);
    return v * v * (3 - 2 * v);
  };
const MASS = 17500,
  WT = MASS * G,
  S = 46.5,
  NMAX = 7.5,
  EDGE = 30000,
  CEIL = 15000,
  UP = new V3(0, 1, 0);

// ---- every modelled building, for hitting at speed (the walking and driving collision walls stop 4.5 km from the airport)
let BG = null;
const BC = 120,
  bk = (i, j) => (i + 4096) * 8192 + j + 4096;
function buildingAt(x, y, z) {
  if (!BG) {
    BG = new Map();
    for (const b of world.buildings) {
      const p = b[6];
      let x0 = 1e9,
        x1 = -1e9,
        z0 = 1e9,
        z1 = -1e9;
      for (let i = 0; i < p.length; i += 2) {
        x0 = Math.min(x0, p[i]);
        x1 = Math.max(x1, p[i]);
        z0 = Math.min(z0, p[i + 1]);
        z1 = Math.max(z1, p[i + 1]);
      }
      for (let i = Math.floor(x0 / BC); i <= Math.floor(x1 / BC); i++)
        for (let j = Math.floor(z0 / BC); j <= Math.floor(z1 / BC); j++) {
          const k = bk(i, j);
          let a = BG.get(k);
          if (!a) BG.set(k, (a = []));
          a.push(b);
        }
    }
  }
  for (const b of BG.get(bk(Math.floor(x / BC), Math.floor(z / BC))) || []) {
    if (y > b[3] + b[1] || y < b[3] + (b[2] || 0)) continue;
    const p = b[6];
    let c = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
      if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i])
        c = !c;
    if (c) return b;
  }
  return null;
}

export class Jet {
  constructor(eng, x, z, hdg) {
    this.kind = 'jet';
    this.name = 'F/A-18F Super Hornet';
    this.h = makeJet();
    this.g = this.h.group;
    this.d = { len: 17, hw: 1.1 };
    eng.scene.add(this.g);
    this.fx = new JetFx(eng, this.h);
    this.pos = new V3();
    this.vel = new V3();
    this.W = new THREE.Quaternion();
    this.fw = new V3(0, 0, -1);
    this.lift = new V3(0, 1, 0);
    this.side = new V3(1, 0, 0);
    this.a = { q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ') };
    this.say = () => {};
    this.view = 0;
    this.place(x, z, hdg);
  }
  // On the ground, stopped, engines at idle
  place(x, z, hdg, on = true) {
    this.pos.set(x, floorAt(x, z, groundH(x, z) + 2, 2).y, z);
    this.hdg = hdg;
    this.V = 0;
    this.ground = true;
    this.running = on;
    this.thr = 0;
    this.abOn = false;
    this.over = 0;
    this.gearT = this.gearP = 1;
    this.flapT = this.flap = 0.5;
    this.reset();
    if (on) this.n1 = 0.3;
    this.aim(0);
    this.pose(0);
  }
  // In the air, wings level
  launch(x, y, z, hdg, V = 170, thr = 0.6) {
    this.pos.set(x, y, z);
    this.hdg = hdg;
    this.V = V;
    this.ground = false;
    this.running = true;
    this.thr = thr;
    this.n1 = thr;
    this.abOn = false;
    this.over = 0;
    this.gearT = this.gearP = this.flapT = this.flap = 0;
    this.reset();
    this.alpha = 0.05;
    this.aim(0);
    this.pose(0);
  }
  reset() {
    this.vel.set(0, 0, 0);
    this.p = 0;
    this.nz = 1;
    this.sp = 0;
    this.alpha = 0;
    this.rot = 0;
    this.gt = 0;
    this.free = false;
    this.ab = 0;
    this.sb = 0;
    this.dead = 0;
    this.home = 0;
    this.hold = 0;
    this.hit = 0;
    this.pitch = this.roll = 0;
    this.yaw = 0;
    this.steer = 0;
    this.slope = 0;
    this.n1 ??= 0;
    this.mach = 0;
    this.agl = 0;
    this.warn = '';
    this.dV = 0;
    this.fx.clear();
  }
  aim(gamma) {
    this.W.setFromEuler(this.a.e.set(gamma, -this.hdg, 0));
    this.axes();
    this.vel.copy(this.fw).multiplyScalar(this.V);
  }
  axes() {
    this.fw.set(0, 0, -1).applyQuaternion(this.W);
    this.lift.set(0, 1, 0).applyQuaternion(this.W);
    this.side.set(1, 0, 0).applyQuaternion(this.W);
  }
  get ias() {
    return this.V;
  }
  // Keyboard and pad to stick. A and D fly a coordinated turn at constant height; the side arrows roll freely and hold whatever attitude they leave.
  stick(pl, a) {
    const k = pl.keys,
      b = (x, y) => (k.has(x) ? 1 : 0) - (k.has(y) ? 1 : 0);
    return {
      turn: clamp(b('KeyD', 'KeyA') + (pl.pd?.s || 0), -1, 1),
      roll: b('ArrowRight', 'ArrowLeft'),
      pull: -a.f,
      yaw: a.y,
      up: a.u,
    };
  }
  step(dt, c, obst) {
    this.hit = 0;
    if (dt <= 0) return;
    this.dt = dt;
    if (this.dead > 0) {
      this.dead -= dt;
      if (this.dead <= 0) this.revive();
      this.fx.update(dt, this);
      return;
    }
    if (!c) c = this.ground ? { turn: 0, roll: 0, pull: 0, yaw: 0, up: -1 } : this.circle();
    if (!this.ground) c = this.guard(this.bounds(c));
    // throttle: a full lever for a moment lights the afterburners
    if (c.up > 0) {
      this.hold = 0;
      this.thr = Math.min(1, this.thr + 0.62 * dt * c.up);
      if (this.thr >= 1) {
        this.over += dt;
        if (this.over > 0.3) this.abOn = true;
      }
    } else {
      this.over = 0;
      if (c.up < 0) {
        this.hold = 0;
        if (this.abOn) {
          this.abOn = false;
          this.lock = 0.3;
        } else if ((this.lock = Math.max(0, (this.lock || 0) - dt)) <= 0)
          this.thr = Math.max(0, this.thr + 0.7 * dt * c.up);
      }
    }
    if (this.hold) {
      const e = this.hold - this.V;
      this.thr = clamp(this.thr + clamp(e * 0.05 - this.dV * 0.25, -0.6, 0.6) * dt, 0, 1);
      this.abOn = this.hold > 250 && e > 12 && this.thr > 0.97;
    }
    if (!this.running) {
      this.thr = 0;
      this.abOn = false;
    }
    const tn = this.running ? 0.3 + 0.7 * this.thr : 0;
    this.n1 += clamp(tn - this.n1, -dt * (this.running ? 0.5 : 0.12), dt * (this.n1 < 0.28 ? 0.09 : 0.42));
    this.ab += ((this.abOn && this.n1 > 0.93 ? 1 : 0) - this.ab) * ease(0.28, dt);
    this.sbT = c.up < 0 && this.thr <= 0.01 && !this.abOn ? 1 : 0;
    this.sb += clamp(this.sbT - this.sb, -1.6 * dt, 1.6 * dt);
    this.yaw += (c.yaw - this.yaw) * ease(0.15, dt);
    const V0 = this.V,
      n = clamp(Math.ceil((this.V * dt) / 3), 1, 14),
      h = dt / n;
    for (let i = 0; i < n && !this.dead; i++) this.ground ? this.roll2(h, c, obst) : this.fly(h, c);
    this.dV += ((this.V - V0) / dt - this.dV) * ease(0.25, dt);
    this.gearP += clamp(this.gearT - this.gearP, -dt / 2.6, dt / 2.6);
    this.flap += clamp(this.flapT - this.flap, -dt / 2.2, dt / 2.2);
    if (!this.dead) this.pose(dt, c);
    this.fx.update(dt, this);
  }
  air() {
    const y = Math.max(0, this.pos.y),
      sig = Math.exp(-y / 9500 - (y / 26000) ** 2);
    return { sig, rho: 1.225 * sig, a: Math.max(295, 340.3 - 0.0041 * y) };
  }
  thrust(A) {
    const k = A.sig ** 0.72 * (1 + 0.12 * this.mach);
    return (
      (4000 + 120000 * clamp((this.n1 - 0.3) / 0.7, 0, 1) ** 1.35 + 72000 * this.ab) * (this.running ? 1 : 0) * k
    );
  }
  drag(q, cl) {
    const M = this.mach,
      wave = 0.034 * sm(0.88, 1.06, M) - 0.012 * sm(1.1, 1.8, M);
    return q * S * (0.0225 + 0.1 * cl * cl + 0.02 * this.gearP + 0.045 * this.flap + 0.075 * this.sb + wave);
  }
  fly(h, c) {
    const A = this.air(),
      V = Math.max(30, this.V),
      q = 0.5 * A.rho * V * V;
    this.mach = this.V / A.a;
    const nAv = Math.min(NMAX, (q * S * (1.7 + 0.6 * this.flap)) / WT),
      nNeg = -Math.min(3, (q * S * 0.9) / WT);
    const f = this.fw,
      u = this.lift,
      r = this.side,
      ga = Math.asin(clamp(f.y, -1, 1)),
      cg = Math.cos(ga),
      ph = Math.atan2(-r.y, u.y),
      slow = this.gearP > 0.5;
    if (c.roll) this.free = true;
    if (c.turn) this.free = false;
    if (!c.turn !== !this.wasT) {
      this.wasT = c.turn ? 1 : 0;
      if (c.turn && Math.abs(c.pull) < 0.1) this.gt = ga;
    }
    this.sp += clamp(
      c.pull - this.sp,
      -(c.pull * this.sp > 0 || !this.sp ? 1.7 : 6) * h,
      (c.hard ? 5 : c.pull * this.sp >= 0 && c.pull ? 1.7 : 6) * h,
    );
    // roll
    let p = 0;
    const steep = Math.abs(ga) > 72 * D2R;
    if (c.roll) p = c.roll * (2.2 + 1.2 * sm(80, 200, V));
    else if (c.turn && steep) p = c.turn * 2;
    else if (!this.free && !steep && !(this.sp > 0.1 && u.y < 0.2 && !c.turn)) {
      const lim = Math.min(
        (slow ? 38 : this.sp > 0.25 ? 81.5 : 70) * D2R,
        Math.acos(clamp(1 / Math.max(1.02, nAv * 0.93), 0, 1)),
      );
      p = clamp(wrap(c.turn * lim - ph) * 3, -3, 3) * sm(35, 90, V);
    }
    this.p += (p - this.p) * ease(0.11, h);
    // lift: g on demand, or whatever holds the present climb angle
    const tight = c.turn && c.pull > 0;
    let nz;
    if (Math.abs(c.pull) > 0.02 && !tight) {
      nz = u.y + this.sp * (this.sp > 0 ? Math.min(6.4, (0.42 * V) / G) : 3.4) * (slow ? 0.3 : 1);
      this.gt = ga;
    } else if (this.free || Math.cos(ph) < 0.11 || steep) {
      nz = u.y;
      this.gt = ga;
    } else {
      if (Math.abs(this.gt) < 3 * D2R && !slow && !c.turn && Math.abs(this.sp) < 0.05)
        this.gt *= Math.exp(-h * 1.5);
      const gt = Math.min(this.gt, (CEIL - this.pos.y) / 5000);
      nz = (cg + (V / G) * clamp((gt - ga) * 1.4, -0.12, 0.12)) / Math.cos(ph);
    }
    if (this.pos.y > CEIL && f.y > 0) nz = Math.min(nz, u.y - 0.6);
    this.stall = nz > nAv + 0.05 && nAv < 1.25;
    nz = clamp(nz, nNeg, nAv);
    this.nz += (nz - this.nz) * ease(0.14, h);
    const cl = (this.nz * WT) / (q * S);
    this.alpha += (clamp((cl - 0.5 * this.flap) / 4.6, -0.16, 0.5) - this.alpha) * ease(0.1, h);
    const T = this.thrust(A),
      aV = (T * Math.cos(this.alpha) - this.drag(q, cl)) / MASS - G * f.y,
      aU = G * (this.nz - u.y),
      aR = -G * r.y + this.yaw * 3;
    this.V = Math.max(12, this.V + aV * h);
    this.p = clamp(this.p, -3.6, 3.6);
    this.W.multiply(this.a.q.setFromEuler(this.a.e.set((aU * h) / V, (-aR * h) / V, -this.p * h))).normalize();
    this.axes();
    this.vel.copy(f).multiplyScalar(this.V);
    this.pos.addScaledVector(this.vel, h);
    // what is underneath, and in front
    const x = this.pos.x,
      y = this.pos.y,
      z = this.pos.z,
      near = y < 700,
      fl = floorAt(x, z, y + 1, 1.5);
    this.agl = y - fl.y;
    if (near) {
      const lo = Math.min(y + (this.gearP > 0.9 ? 0 : 1.05), y + 2 - 6.5 * Math.abs(r.y));
      if (lo <= fl.y) {
        const ok =
          this.gearP > 0.9 && u.y > 0.92 && fl.kind !== 'water' && this.vel.y > -9.5 && fl.kind !== 'roof';
        if (ok) return this.land(fl);
        return this.crash(
          fl.kind === 'water'
            ? 'the water'
            : fl.kind === 'roof'
              ? 'a building'
              : this.gearP < 0.5 && this.vel.y > -9.5 && u.y > 0.92
                ? 'the ground with the wheels up'
                : this.vel.y < -9.5
                  ? 'the ground too hard'
                  : 'the ground',
        );
      }
      for (const o of [0, -6, 6])
        if (buildingAt(x + r.x * o, y + 2 + r.y * o, z + r.z * o)) return this.crash('a building');
    }
    // wheels and flaps look after themselves
    const vy = this.vel.y;
    if (this.gearT) {
      if (this.V > 145 || (vy > 2.5 && this.agl > 14 && (this.thr > 0.75 || this.agl > 400))) this.gearT = 0;
    } else if (this.V < 122 && this.agl < 600 && vy < 2.5 && this.thr < 0.75) this.gearT = 1;
    this.flapT = this.gearT && this.V < 135 ? 1 : this.V < 135 ? 0.5 : 0;
    this.hdg = Math.abs(f.y) < 0.985 ? Math.atan2(f.x, -f.z) : this.hdg;
    this.warn = this.save ? 'Auto pull-up' : this.stall ? 'Too slow: add power' : '';
  }
  land(fl) {
    const v = -this.vel.y;
    this.pos.y = fl.y;
    this.ground = true;
    this.hdg = Math.atan2(this.fw.x, -this.fw.z);
    this.rot = clamp(this.alpha + Math.asin(this.fw.y), 0, 0.2);
    this.p = 0;
    this.nz = 1 + v * 0.3;
    this.hit = v > 3 ? v * 0.8 : 0;
    this.fx.touch(this);
    this.V = Math.hypot(this.vel.x, this.vel.z);
    this.landed = v;
    this.say(
      v > 6 ? `Down, firmly: ${v.toFixed(1)} m/s. Hold Shift to brake.` : 'Touchdown. Hold Shift to brake.',
    );
  }
  // rolling: steering, brakes, rotation and lift-off
  roll2(h, c, obst) {
    const A = this.air(),
      V = this.V,
      q = 0.5 * A.rho * V * V;
    this.mach = V / A.a;
    const st = (clamp(c.turn + c.roll + this.yaw, -1, 1) * 0.95) / (1 + V * V * 0.011);
    this.steer += clamp(st - this.steer, -2.2 * h, 2.2 * h);
    this.hdg = wrap(
      this.hdg + clamp((V * Math.tan(this.steer)) / 6, -4.5 / Math.max(1, V), 4.5 / Math.max(1, V)) * h,
    );
    const want = V > 60 && c.pull > 0 ? 0.19 * c.pull : V > 96 && this.thr > 0.8 ? 0.13 : 0;
    this.rot += clamp(want - this.rot, -0.09 * h, 0.13 * h);
    const cl = 0.12 + 0.5 * this.flap + 4.6 * this.rot,
      L = q * S * cl,
      sn = Math.sin(this.hdg),
      cs = Math.cos(this.hdg);
    const T = this.thrust(A),
      N = Math.max(0, WT - L),
      brk = this.sbT && V > 0.05 ? 4.4 * clamp(N / WT, 0.2, 1) : 0;
    let a = (T - this.drag(q, cl)) / MASS - (V > 0.05 ? (0.026 * G * N) / WT : 0) - brk - G * Math.sin(this.slope);
    if (V < 0.4 && this.thr < 0.03) a = Math.min(0, a) - 0.5;
    if (!this.running && V < 0.3) a = -9;
    this.V = Math.max(0, V + a * h);
    this.pos.x += sn * this.V * h;
    this.pos.z -= cs * this.V * h;
    const vel = { x: sn * this.V, z: -cs * this.V },
      v0 = this.V;
    let hit = false;
    for (const [fo, si, R] of [
      [7.5, 0, 0.7],
      [0, 0, 1.6],
      [-4.5, 0, 1.6],
      [-1.2, 5.6, 0.7],
      [-1.2, -5.6, 0.7],
    ]) {
      const p = { x: this.pos.x + sn * fo + cs * si, z: this.pos.z - cs * fo + sn * si },
        ox = p.x,
        oz = p.z,
        y0 = this.pos.y + (si ? 1.6 : 0.6);
      if (collide(p, R, y0, this.pos.y + 2.6, vel) | (obst && !si ? obst(p, R, this.pos.y, vel) : 0)) {
        hit = true;
        this.pos.x += p.x - ox;
        this.pos.z += p.z - oz;
      }
    }
    if (hit) {
      const v1 = Math.max(0, sn * vel.x - cs * vel.z);
      if (v0 - v1 > 14) return this.crash('an obstacle');
      this.hit = Math.max(this.hit, v0 - v1);
      this.V = Math.min(this.V, v1);
    }
    const y = this.pos.y,
      F = (d, s = 0) => floorAt(this.pos.x + sn * d + cs * s, this.pos.z - cs * d + sn * s, y, 0.9),
      nw = F(5.4),
      mw = F(-0.6);
    if (mw.kind === 'water' && nw.kind === 'water') {
      if (V > 25) return this.crash('the water');
      this.say('That is the end of the dry land. Press R to go back to the runway.');
      this.V = 0;
    }
    const gy = mw.y + (nw.y - mw.y) * 0.1;
    this.slope += (clamp(Math.atan2(nw.y - mw.y, 6), -0.12, 0.12) - this.slope) * ease(0.12, h);
    this.bump = (this.bump || 0) * Math.exp(-h * 9);
    if (y > gy + 1.2 && V > 45) {
      this.ground = false;
      this.W.setFromEuler(this.a.e.set(0, -this.hdg, 0));
      this.axes();
      this.alpha = this.rot;
      this.gt = 0;
      return;
    }
    this.pos.y += (gy - y) * ease(0.05, h);
    this.agl = 0;
    this.vel.set(sn * this.V, 0, -cs * this.V);
    this.nz += (1 - this.nz) * ease(0.2, h);
    this.alpha = this.rot;
    this.p = 0;
    this.flapT = 0.5;
    this.gearT = 1;
    this.warn = '';
    if (L > WT && this.rot > 0.05) {
      this.ground = false;
      this.W.setFromEuler(this.a.e.set(0.012, -this.hdg, 0));
      this.axes();
      this.gt = 8 * D2R;
      this.sp = Math.max(0, c.pull) * 0.2;
      this.pos.y += 0.05;
    }
  }
  // Out past the hills the ground runs out, so the jet turns itself round well before that
  bounds(c) {
    const R = Math.hypot(this.pos.x, this.pos.z),
      err = wrap(Math.atan2(-this.pos.x, this.pos.z) - this.hdg),
      out = this.pos.x * this.fw.x + this.pos.z * this.fw.z > 0;
    if (!this.home && R > EDGE - Math.max(0, this.V - 300) * 14 && out) {
      this.home = 1;
      this.free = false;
      this.gt = clamp(this.fw.y, 0, 0.1);
      this.say('That is the edge of the map. Turning back towards the airport.', 6000);
    }
    if (this.home) {
      if (Math.abs(err) < 0.25) {
        this.home = 0;
        this.say('You have control.');
        return c;
      }
      const low = this.agl < 400;
      return {
        ...c,
        roll: 0,
        yaw: 0,
        pull: low && Math.abs(this.roll) < 1.2 ? 0.15 : 0,
        turn:
          (this.tdir = Math.abs(err) > 2.6 && this.tdir ? this.tdir : Math.sign(err)) *
          clamp(Math.abs(err) * 2.5, 0.1, 1),
      };
    }
    this.tdir = 0;
    return c;
  }
  // Automatic ground-collision avoidance: if the present path would end in the ground or a hill, roll upright and pull. It stays out of the way with the wheels down.
  guard(c) {
    const f = this.fw,
      V = this.V,
      ga = Math.asin(clamp(f.y, -1, 1)),
      sink = -this.vel.y;
    if (this.gearP > 0.3) {
      this.save = 0;
      return c;
    }
    const g0 = groundH(this.pos.x, this.pos.z),
      h = this.pos.y - g0;
    let go = false;
    if (sink > 0) {
      const R = (V * V) / (G * Math.max(1, Math.min(6, 0.000165 * V * V) - 1)),
        need = R * (1 - Math.cos(ga)) * 1.12 + sink * (0.75 + Math.abs(this.roll) / 3.2) + 9;
      if (h < need) go = true;
    }
    for (const t of [0.8, 1.6, 2.5])
      if (
        this.pos.y + this.vel.y * t - groundH(this.pos.x + this.vel.x * t, this.pos.z + this.vel.z * t) < 7 ||
        (Math.abs(this.roll) < 0.6 &&
          h < 420 &&
          buildingAt(this.pos.x + this.vel.x * t, this.pos.y + this.vel.y * t - 5, this.pos.z + this.vel.z * t))
      )
        go = true;
    if (go) {
      this.save = 0.35;
      this.climb = 1;
    } else this.save = Math.max(0, (this.save || 0) - this.dt);
    if (!this.save) {
      if (this.climb) {
        this.climb = 0;
        this.gt = Math.max(this.gt, 0.1);
      }
      return c;
    }
    this.free = false;
    const steep = Math.abs(ga) > 1.25,
      up = Math.cos(this.roll) > 0.3;
    return { turn: 0, roll: 0, yaw: 0, up: c.up, pull: steep || up ? 1 : 0, hard: 1 };
  }
  // Nobody at the controls: a gentle climbing circle
  circle() {
    this.free = false;
    if (!this.hold) this.hold = 170;
    this.gt = clamp((900 - this.agl) / 2500, -0.06, 0.2);
    return { turn: 0.45, roll: 0, pull: 0, yaw: 0, up: 0 };
  }
  crash(what) {
    this.dead = 1.7;
    this.why = what;
    this.hit = 14;
    this.fx.boom(this);
    this.g.visible = false;
    this.V = 0;
    this.vel.set(0, 0, 0);
    this.crashed = true;
    this.say(`You hit ${what}.`);
  }
  revive() {
    let x = this.pos.x,
      z = this.pos.z,
      top = 0;
    const h = this.hdg;
    for (let d = 0; d < 5000; d += 100) top = Math.max(top, groundH(x + Math.sin(h) * d, z - Math.cos(h) * d));
    this.g.visible = true;
    this.launch(x, top + 420, z, h, 180, 0.55);
    this.hold = 180;
    this.crashed = false;
    this.save = 0;
    this.jump = true;
    this.say('Back in the air, 400 m up. Press R if you would rather start on the runway.', 5000);
  }
  // ---- everything you can see move
  pose(dt, c) {
    const H = this.h,
      e = this.a.e,
      q = this.a.q,
      s = H.surf;
    if (this.ground) {
      this.g.quaternion.setFromEuler(e.set(this.rot + this.slope, -this.hdg, 0));
      this.pitch = this.rot + this.slope;
      this.roll = 0;
    } else {
      this.g.quaternion.copy(this.W).multiply(q.setFromEuler(e.set(this.alpha, -this.yaw * 0.05, 0)));
      this.pitch = Math.asin(clamp(this.fw.y, -1, 1)) + this.alpha;
      this.roll = Math.atan2(-this.side.y, this.lift.y);
    }
    this.g.position.set(this.pos.x, this.pos.y + 2, this.pos.z);
    if (this.ground && this.rot) {
      const k = Math.sin(this.rot);
      this.g.position.y += k * 0.6;
    }
    const pc = clamp(this.sp * 0.22 + (this.nz - 1) * 0.012, -0.3, 0.35),
      rc = clamp(this.p * 0.09 + (this.ground && c ? c.turn * 0.15 : 0), -0.35, 0.35),
      set = (o, a) => o.o.quaternion.setFromAxisAngle(o.ax, a),
      k = (this.k ||= { pc: 0, rc: 0 });
    k.pc += (pc - k.pc) * ease(0.07, dt || 1);
    k.rc += (rc - k.rc) * ease(0.06, dt || 1);
    set(s.stabR, -k.pc + k.rc * 0.5 - 0.02);
    set(s.stabL, k.pc + k.rc * 0.5 + 0.02);
    const fd = this.flap * 0.62 + this.sb * 0.1;
    set(s.flapR, fd - k.rc * 0.4);
    set(s.flapL, -fd - k.rc * 0.4);
    set(s.ailR, this.flap * 0.4 - k.rc);
    set(s.ailL, -this.flap * 0.4 - k.rc);
    const y = this.yaw * 0.4,
      toe = this.sb * 0.35;
    set(s.rudR, y + toe);
    set(s.rudL, y - toe);
    const g = this.gearP;
    H.gear.forEach((l, i) => {
      l.o.visible = g > 0.03;
      l.o.rotation.set((1 - g) * (i ? -1.7 : 1.75), i ? 0 : -this.steer * g, 0);
      for (const [w, r] of l.W) w.rotation.x -= this.ground ? (this.V * dt) / r : 0;
    });
    H.wells.visible = g > 0.02;
    H.doors.forEach((d) => (d.visible = g > 0.02));
    const open = this.ab > 0.05 ? 1.04 : 1 - 0.16 * sm(0.3, 0.95, this.n1);
    for (const o of H.noz) o.scale.set(open, open, 1);
    const hot = this.running ? 0.02 + 0.5 * this.n1 ** 5 : 0;
    H.heat.color.setRGB(hot * 1.5 + this.ab * 9, hot * 0.42 + this.ab * 4.6, hot * 0.1 + this.ab * 2.4);
    if (this.running && this.g.visible && !this.quiet) {
      const b = this.ground
        ? Math.min(0.003, this.V * 0.00005)
        : 0.0012 * sm(4, 7, this.nz) + 0.001 * sm(0.93, 0.98, this.mach) * sm(1.06, 1, this.mach);
      if (b) this.g.position.y += (Math.random() - 0.5) * b * 14;
    }
    this.g.updateMatrixWorld();
  }
}

// ================================================================ cameras: chase, cockpit, wide, fly-by
export const VIEWS = ['Chase view', 'Cockpit', 'Wide view', 'Fly-by'];
export function jetCamera(pl, v, dt, P, Q) {
  const c = (pl.jc ||= {
      f: new V3(0, 0, -1),
      u: new V3(0, 1, 0),
      t: new V3(),
      a: new V3(),
      b: new V3(),
      q: new THREE.Quaternion(),
      m: new THREE.Matrix4(),
      e: new THREE.Euler(0, 0, 0, 'YXZ'),
      lag: 0,
      z: 1,
    }),
    L = pl.look,
    view = pl.view,
    H = v.h;
  if (v.jump) {
    pl.snap = true;
    v.jump = false;
  }
  const inside = view === 1 && !v.dead;
  H.pilot.visible = !inside;
  H.hud.m.visible = inside;
  H.glasses.forEach((g) => (g.visible = !inside));
  v.quiet = false;
  if (L.t < 0) {
    L.x = wrap(L.x) * Math.exp(-dt * (inside ? 2.6 : 2));
    L.y *= Math.exp(-dt * (inside ? 2.6 : 2));
  }
  if (inside) {
    v.g.updateMatrixWorld();
    P.set(...H.eye).applyMatrix4(v.g.matrixWorld);
    Q.setFromEuler(c.e.set(L.y - 0.015, -L.x, 0)).premultiply(v.g.quaternion);
    c.fl = null;
    return (pl.fov + 8) / pl.zoom;
  }
  const T = c.t.set(v.pos.x, v.pos.y + 2, v.pos.z);
  if (view === 3) {
    const F = c.fl;
    if (!F || F.distanceTo(T) > Math.max(260, v.V * 4.2) || pl.snap) {
      const a = Math.max(60, v.V * 2.4),
        sd = (c.sd = -(c.sd || 1)),
        o = 22 + v.V * 0.035;
      const n = (c.fl = new V3().copy(T).addScaledVector(v.vel, a / Math.max(20, v.V)));
      n.x += Math.cos(v.hdg) * o * sd;
      n.z += Math.sin(v.hdg) * o * sd;
      n.y = Math.max(floorAt(n.x, n.z, n.y + 400, 1).y + 1.8, n.y - 6);
    }
    P.copy(c.fl);
    Q.setFromRotationMatrix(c.m.lookAt(P, T, UP));
    return clamp(2 * Math.atan(13 / P.distanceTo(T)) * 57.3, 4, 62);
  }
  c.fl = null;
  const fT = c.a;
  if (v.ground || v.V < 15) fT.set(Math.sin(v.hdg), 0, -Math.cos(v.hdg));
  else fT.copy(v.fw);
  if (pl.snap) {
    c.f.copy(fT);
    c.u.copy(UP).addScaledVector(c.f, -c.f.y).normalize();
    c.lag = 0;
    c.bk = 0;
  } else {
    c.b.copy(c.f);
    c.f.lerp(fT, ease(0.17, dt)).normalize();
    c.u.applyQuaternion(c.q.setFromUnitVectors(c.b, c.f));
  }
  c.u.addScaledVector(c.f, -c.u.dot(c.f)).normalize();
  if (Math.abs(c.f.y) < 0.96 && !(v.sp > 0.1 && c.u.y < 0.3)) {
    const w = c.b.copy(UP).addScaledVector(c.f, -c.f.y).normalize(),
      an = Math.atan2(c.a.crossVectors(c.u, w).dot(c.f), c.u.dot(w));
    c.u.applyAxisAngle(c.f, an * ease(0.55, dt)).normalize();
  }
  c.lag += (clamp(v.dV * 0.42, -4, 7) - c.lag) * ease(0.5, dt);
  c.bk =
    (c.bk || 0) +
    ((v.ground ? 0 : clamp(v.roll, -1.4, 1.4) * 0.2 * sm(0, 0.7, v.lift.y)) - (c.bk || 0)) * ease(0.25, dt);
  const far = view === 2,
    D = (far ? 58 : 23.5) * c.z + c.lag * c.z,
    up = (far ? 10 : 4.6) * c.z;
  const R = c.a.crossVectors(c.f, c.u).normalize(),
    dir = c.b.copy(c.f).applyAxisAngle(c.u, -L.x);
  R.applyAxisAngle(c.u, -L.x);
  dir.applyAxisAngle(R, L.y);
  P.copy(T)
    .addScaledVector(dir, -D)
    .addScaledVector(c.u, up * Math.cos(L.x) ** 2);
  const fl = floorAt(P.x, P.z, Math.max(P.y, v.pos.y) + 0.5, 1);
  if (P.y < fl.y + 1.2) P.y = fl.y + 1.2;
  T.addScaledVector(c.u, 1.6 + (far ? 1 : 0)).addScaledVector(dir, 6);
  Q.setFromRotationMatrix(c.m.lookAt(P, T, c.u));
  Q.multiply(c.q.setFromEuler(c.e.set(0, 0, -c.bk)));
  const sh =
    (v.ab * 0.035 +
      0.05 * sm(0.94, 0.985, v.mach) * sm(1.04, 1, v.mach) +
      0.03 * sm(5, 7.5, v.nz) +
      (v.agl < 120 ? 0.02 * sm(150, 300, v.V) : 0) +
      (v.ground ? 0.012 * sm(20, 70, v.V) : 0)) *
    c.z;
  if (sh > 0.001) {
    P.x += (Math.random() - 0.5) * sh;
    P.y += (Math.random() - 0.5) * sh;
  }
  return pl.fov + clamp((v.V - 60) * 0.055, 0, 14) + v.ab * 2;
}
