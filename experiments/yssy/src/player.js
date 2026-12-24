import * as THREE from 'three';
import { world, groundH, rawH, sdf, floorAt, collide, G_U } from './world.js';
import { makeVehicle, makeHeli, drawDash, drawPanel } from './vehicles.js';
import { TYPES, airframe } from './planes.js';
import { Jet, jetCamera, VIEWS } from './jet.js';
import { drawHud, drawScreens } from './jet-hud.js';
const V3 = THREE.Vector3,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  wrap = (a) => {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  },
  ease = (k, dt) => 1 - Math.exp(-dt / k),
  G = 9.81;
export const VEHICLES = {
  sedan: ['Sports sedan', '#a3151b'],
  suv: ['SUV', '#d9dcdd'],
  ute: ['Airfield safety ute', '#f1d21f'],
  van: ['Van', '#eceeee'],
  bus: ['Airport bus', '#2f6fb0'],
  tanker: ['Fuel tanker', '#e9ebeb'],
  tug: ['Pushback tug', '#f0f1f1'],
  bagtug: ['Baggage tractor', '#e9c22c'],
};

// ================================================================ road vehicles
class Car {
  constructor(eng, kind, x, z, hdg) {
    this.v = makeVehicle(kind, new THREE.Color(VEHICLES[kind][1]));
    this.kind = kind;
    this.d = this.v.d;
    this.name = VEHICLES[kind][0];
    this.pos = new V3(x, 0, z);
    this.pos.y = floorAt(x, z, groundH(x, z) + 1, 2).y;
    this.hdg = hdg;
    this.u = 0;
    this.w = 0;
    this.r = 0;
    this.vy = 0;
    this.steer = 0;
    this.pitch = 0;
    this.roll = 0;
    this.bp = 0;
    this.br = 0;
    this.spin = 0;
    this.gear = 1;
    this.rpm = 0.12;
    this.lights = null;
    this.air = 0;
    this.safe = this.pos.clone();
    this.g = this.v.group;
    this.g.rotation.order = 'YXZ';
    eng.scene.add(this.g);
    this.step(0, {}, 0);
  }
  step(dt, c, wet, obst) {
    const d = this.d,
      n = Math.max(1, Math.ceil(dt / 0.008)),
      h = dt / n,
      sp = Math.abs(this.u),
      s = Math.sin(this.hdg),
      k = Math.cos(this.hdg);
    let kind = this.kd || 'ground';
    const paved =
      kind !== 'ground' ||
      sdf(7, this.pos.x, this.pos.z) < 0.5 ||
      sdf(1, this.pos.x, this.pos.z) < 7 ||
      sdf(0, this.pos.x, this.pos.z) < 7 ||
      sdf(2, this.pos.x, this.pos.z) < 1 ||
      sdf(3, this.pos.x, this.pos.z) < 0.5 ||
      Math.abs(this.pos.x) > 2200 ||
      Math.abs(this.pos.z) > 3800;
    this.paved = paved;
    const mu = (paved ? 1.02 : 0.62) * (1 - 0.3 * wet) * (d.len > 6 ? 0.8 : 1);
    // Cornering grip is well above a real tyre's, and holds up on grass and in the wet, so the car goes where it is pointed; hard turns scrub off speed instead of running wide.
    const cg = (paved ? 1.75 : 1.4) * (1 - 0.12 * wet) * (d.len > 6 ? 0.62 : 1),
      maxSt = 0.62 / (1 + sp * sp * 0.0034),
      tgt = clamp(c.steer || 0, -1, 1) * maxSt;
    this.steer += clamp(
      tgt - this.steer,
      -(c.steer * this.steer > 0 ? 2.2 : 4) * dt,
      (c.steer * this.steer > 0 ? 2.2 : 4) * dt,
    );
    this.slip = 0;
    for (let i = 0; i < n && dt > 0; i++) {
      let a = 0;
      const thr = (this.tp = (this.tp || 0) + clamp((c.thr || 0) - (this.tp || 0), -5 * h, 2.8 * h)),
        brk = (this.bk = (this.bk || 0) + clamp((c.brk || 0) - (this.bk || 0), -7 * h, (sp > 14 ? 2.6 : 3.4) * h)),
        v = Math.abs(this.u);
      if (!this.air) {
        if (thr > 0) {
          a +=
            this.u < -0.3
              ? 9 * thr
              : d.acc * thr * Math.max(0, 1 - Math.pow(Math.max(0, this.u) / d.top, 1.6)) * (paved ? 1 : 0.75);
        }
        if (brk > 0) {
          if (this.u > 0.4)
            a -= Math.min(9.6, mu * G) * (0.25 * brk + 0.75 * brk * brk) * Math.min(1, 0.3 + v * 0.28);
          else if (this.u < -0.3 || (this.hold = (this.hold || 0) + h) > 0.35)
            a -= this.u > -7 ? 3 * brk : 0; /* a beat at rest before reverse engages */
        } else this.hold = 0;
        {
          // foot off: engine braking in gear, rolling resistance and air drag bring it down smoothly, easing out to a stop
          const off = 1 - Math.min(1, thr * 1.6),
            eb = off * (0.42 + Math.min(1.15, v * 0.062)) * (d.len > 6 ? 0.8 : 1),
            roll = 0.16 + (paved ? 0 : 0.7),
            air = v * v * 0.00046 * (d.top < 30 ? 2.4 : 1);
          a -= Math.sign(this.u) * (eb + roll) * Math.min(1, 0.3 + v) + Math.sign(this.u) * air;
        }
        a -= G * Math.sin(this.pitch);
        if (c.hand) a -= Math.sign(this.u) * Math.min(Math.abs(this.u) / h, mu * 5.5);
      }
      const lf = d.wb * 0.48,
        lr = d.wb * 0.52;
      if (sp < 4) {
        this.r = (this.u * Math.tan(this.steer)) / d.wb;
        this.w *= Math.exp(-h * 12);
      } else if (!this.air) {
        const U = Math.max(3, Math.abs(this.u)),
          af = Math.atan2(this.w + lf * this.r, U) - this.steer * Math.sign(this.u),
          ar = Math.atan2(this.w - lr * this.r, U),
          F = (al, m) => {
            const x = al * 9.5;
            return -m * G * Math.sin(1.5 * Math.atan(x));
          };
        const ff = F(af, cg) * 0.5,
          fr = F(ar, cg * (c.hand ? 0.3 : 1.12)) * 0.5;
        this.w += (ff * Math.cos(this.steer) + fr - this.u * this.r) * h;
        this.r += ((ff * lf * Math.cos(this.steer) - fr * lr) / (d.wb * d.wb * 0.29)) * h;
        this.r *= Math.exp(-h * 0.5);
        this.slip = Math.max(this.slip, Math.abs(ar) * U * 0.3, Math.abs(af) * U * 0.14);
        a += this.w * this.r * 0.4 - Math.sign(this.u) * Math.max(0, Math.abs(this.u * this.r) - 3) * 0.34;
      }
      const u0 = this.u;
      this.u += a * h;
      if (thr < 0.02 && u0 * this.u < 0 && this.hold < 0.35) this.u = 0;
      if (thr < 0.02 && brk < 0.02 && Math.abs(this.u) < 0.06 && Math.abs(this.pitch) < 0.08) this.u = 0;
      if ((c.hand || 0) && u0 * this.u < 0) this.u = 0;
      this.hdg += this.r * h;
      const S = Math.sin(this.hdg),
        K = Math.cos(this.hdg);
      this.pos.x += (S * this.u + K * this.w) * h;
      this.pos.z += (-K * this.u + S * this.w) * h;
      this.ax = a;
    }
    if (c.hand && sp > 6) this.slip = Math.max(this.slip, 2);
    // walls, traffic and aircraft
    const S = Math.sin(this.hdg),
      K = Math.cos(this.hdg),
      R = d.hw * 1.02,
      reach = d.len / 2 - R;
    this.hit = 0;
    const vel = { x: S * this.u + K * this.w, z: -K * this.u + S * this.w },
      v0 = Math.hypot(vel.x, vel.z);
    let hit = false;
    for (const f of d.len > 6 ? [reach, 0, -reach] : [reach, -reach]) {
      const p = { x: this.pos.x + S * f, z: this.pos.z - K * f },
        ox = p.x,
        oz = p.z;
      if (collide(p, R, this.pos.y + 0.35, this.pos.y + 1.5, vel) | (obst ? obst(p, R, this.pos.y, vel) : 0)) {
        hit = true;
        const dx = p.x - ox,
          dz = p.z - oz;
        this.pos.x += dx;
        this.pos.z += dz;
        if (Math.abs(f) > 0.1) this.hdg += clamp(((dx * K + dz * S) / f) * 0.55, -0.05, 0.05);
      }
    }
    if (hit) {
      this.hit = v0 - Math.hypot(vel.x, vel.z);
      this.u = (S * vel.x - K * vel.z) * 0.985;
      this.w = K * vel.x + S * vel.z;
      this.r *= 0.6;
    }
    // four contact patches
    const hh = [],
      y0 = this.pos.y;
    let wat = 0;
    for (const [fx, fz] of [
      [-d.tr, -d.wb / 2],
      [d.tr, -d.wb / 2],
      [-d.tr, d.wb / 2],
      [d.tr, d.wb / 2],
    ]) {
      const x = this.pos.x + K * fx - S * fz,
        z = this.pos.z + S * fx + K * fz,
        f = floorAt(x, z, y0, 0.75);
      hh.push(
        f.y +
          (f.kind === 'ground' && paved && (sdf(7, x, z) < 0 || sdf(3, x, z) < 0)
            ? 0.055
            : f.kind === 'road' || f.kind === 'tunnel'
              ? 0.05
              : 0),
      );
      if (f.kind === 'water') wat++;
      kind = f.kind;
    }
    this.kd = kind;
    const m = (hh[0] + hh[1] + hh[2] + hh[3]) / 4;
    if (this.pos.y > m + 0.12) {
      this.air = 1;
      this.vy -= G * dt;
      this.pos.y += this.vy * dt;
      if (this.pos.y <= m) {
        this.hit = Math.max(this.hit, -this.vy * 0.5);
        this.pos.y = m;
        this.vy = 0;
        this.air = 0;
      }
    } else {
      const y1 = this.pos.y;
      this.pos.y += (m - this.pos.y) * ease(0.045, dt);
      if (dt) this.vy = clamp((this.pos.y - y1) / dt, -3, 3);
      this.air = 0;
    }
    if (!this.air) {
      const tp = Math.atan2((hh[0] + hh[1] - hh[2] - hh[3]) / 2, d.wb),
        tr = Math.atan2((hh[1] + hh[3] - hh[0] - hh[2]) / 2, d.tr * 2);
      this.pitch += (clamp(tp, -0.5, 0.5) - this.pitch) * ease(0.07, dt);
      this.roll += (clamp(tr, -0.4, 0.4) - this.roll) * ease(0.07, dt);
      if (!wat && !hit) this.safe.copy(this.pos);
    }
    this.wet = wat > 2;
    const lat = this.u * this.r,
      soft = d.len > 6 ? 0.006 : 0.0045;
    this.bp += (clamp((this.ax || 0) * soft, -0.05, 0.04) - this.bp) * ease(0.18, dt);
    this.br += (clamp(-lat * soft * 1.3, -0.07, 0.07) - this.br) * ease(0.2, dt);
    this.spin += (this.u * dt) / d.wr;
    const gs = d.top < 12 ? 2 : 6,
      gt = [0, 0.16, 0.3, 0.46, 0.64, 0.82, 1.1];
    if (this.u < -0.3) this.gear = 'R';
    else {
      let g = 1;
      for (let i = 1; i < gs; i++) if (this.u > d.top * gt[i] * 0.82) g = i + 1;
      if (this.gear === 'R' || g > this.gear || g < this.gear - (c.thr > 0.5 ? 0 : 0)) this.gear = g;
    }
    const top = this.gear === 'R' ? 8 : d.top * gt[this.gear] || d.top;
    const rt = clamp(0.13 + (0.82 * Math.abs(this.u)) / top + (c.thr || 0) * 0.04, 0.13, 1);
    this.rpm += (rt - this.rpm) * ease(0.12, dt);
    this.thr = c.thr || 0;
    this.v.rpm = this.rpm;
    this.g.position.copy(this.pos);
    this.g.rotation.set(this.pitch + this.bp, -this.hdg, -(this.roll + this.br));
    this.v.wheels.forEach((w) => {
      w.spin.rotation.x = -this.spin;
      w.steer.rotation.y = w.front ? -this.steer : 0;
    });
    this.v.sw.rotation.z = -this.steer * 5;
    this.v.tail.material.emissiveIntensity = (c.brk && this.u > 0.4) || c.hand ? 9 : this.on ? 2 : 0.2;
    this.v.head.material.emissiveIntensity = this.on ? 12 : 0.3;
    if (this.v.amber)
      this.v.amber.material.emissiveIntensity = ((performance.now() / 1000) * 1.5) % 1 < 0.35 ? 8 : 0.3;
  }
}
// ================================================================ helicopter
class Heli {
  constructor(eng, x, z, hdg, c1, c2) {
    this.h = makeHeli(c1, c2, true);
    this.name = 'Helicopter';
    this.kind = 'heli';
    this.pos = new V3(x, 0, z);
    this.pos.y = floorAt(x, z, groundH(x, z) + 2, 3).y;
    this.vel = new V3();
    this.hdg = hdg;
    this.pitch = 0;
    this.roll = 0;
    this.yr = 0;
    this.nr = 0;
    this.trq = 0;
    this.ground = true;
    this.running = false;
    this.a = 0;
    this.g = this.h.group;
    this.g.rotation.order = 'YXZ';
    eng.scene.add(this.g);
    this.d = { len: 11 };
    this.assist = true;
    this.step(0, {}, { wdir: 0, wspd: 0 });
  }
  step(dt, c, wx) {
    const tn = this.running ? 1 : 0;
    this.nr += clamp(tn - this.nr, -dt / 9, dt / 7);
    const n2 = this.nr * this.nr,
      fl = floorAt(this.pos.x, this.pos.z, this.pos.y, 1.5);
    this.fk = fl.kind;
    const agl = (this.agl = this.pos.y - fl.y),
      wa = ((wx.wdir + 180) * Math.PI) / 180,
      ws = (wx.wspd || 0) * 0.514 * clamp(agl / 25, 0, 1);
    const gust = Math.sin(performance.now() * 0.0007) * 0.5 + Math.sin(performance.now() * 0.0019) * 0.3,
      WX = Math.sin(wa) * ws * (1 + gust * 0.25),
      WZ = -Math.cos(wa) * ws * (1 + gust * 0.25);
    const S = Math.sin(this.hdg),
      K = Math.cos(this.hdg),
      fwd = this.vel.x * S - this.vel.z * K,
      lat = this.vel.x * K + this.vel.z * S;
    this.fwd = fwd;
    const spd = Math.hypot(this.vel.x, this.vel.z);
    this.ias = Math.hypot(this.vel.x - WX, this.vel.z - WZ);
    let tp = -(c.pitch || 0) * 0.29,
      tr = (c.roll || 0) * 0.5;
    if (this.assist && !this.ground) {
      if (!c.pitch) tp = Math.abs(fwd) < 14 ? clamp(fwd * 0.05, -0.2, 0.2) : -0.0021 * fwd * 0.82;
      if (!c.roll) tr = spd < 16 ? clamp(-lat * 0.05, -0.2, 0.2) : clamp(-lat * 0.012, -0.1, 0.1);
      if (fwd > 66 && c.pitch > 0) tp = -0.2;
    }
    if (this.ground) {
      tp = 0;
      tr = 0;
    }
    const kr = ease(0.42, dt);
    this.pitch += (tp - this.pitch) * kr;
    this.roll += (tr - this.roll) * kr;
    const coord = this.ground ? 0 : clamp(Math.abs(fwd) / 22, 0, 1),
      yt =
        (c.yaw || 0) * (1.5 - 0.85 * coord) +
        coord * ((G * Math.tan(this.roll)) / Math.max(18, Math.abs(fwd)) + clamp(lat * 0.02, -0.4, 0.4));
    this.yr += ((this.ground ? (c.yaw || 0) * 0.5 * n2 : yt) - this.yr) * ease(0.22, dt);
    this.hdg = wrap(this.hdg + this.yr * dt);
    const vt = c.col > 0 ? 9.5 * c.col : c.col < 0 ? (agl < 12 ? 2.2 + agl * 0.28 : 8) * c.col : 0;
    const ge = 1 + 0.14 * Math.exp(-agl / 4.5);
    const cp = Math.cos(this.pitch) * Math.cos(this.roll);
    let T =
      this.ground && !(c.col > 0) ? 0.25 * G : (G + clamp((vt - this.vel.y) * 1.6, -7, 7)) / Math.max(0.6, cp);
    T = Math.min(T, 1.42 * G * ge) * n2;
    if (this.nr < 0.88) T = Math.min(T, 0.8 * G);
    this.trq +=
      (clamp(T / (1.42 * G * ge) + Math.abs(fwd) * 0.0016, 0.08, 1) * this.nr - this.trq) * ease(0.25, dt);
    const ax = T * (Math.sin(this.roll) * K - Math.sin(this.pitch) * S * 1),
      az = T * (Math.sin(this.roll) * S + Math.sin(this.pitch) * K);
    if (!this.ground) {
      this.vel.x += ax * dt;
      this.vel.z += az * dt;
      const rx = this.vel.x - WX * 0.6,
        rz = this.vel.z - WZ * 0.6,
        rs = Math.hypot(rx, rz),
        dr = 0.00052 * rs + 0.008;
      this.vel.x -= rx * dr * dt;
      this.vel.z -= rz * dr * dt;
      const side = lat * (0.18 + Math.abs(fwd) * 0.012) * dt;
      this.vel.x -= K * side;
      this.vel.z -= S * side;
    }
    this.vel.y += (T * cp - G) * dt;
    this.hit = 0;
    if (this.assist && !this.ground && spd < 5 && !c.pitch && !c.roll) {
      const k = ease(1.1, dt);
      this.vel.x -= this.vel.x * k;
      this.vel.z -= this.vel.z * k;
    }
    this.pos.addScaledVector(this.vel, dt);
    if (this.pos.y > 3000) {
      this.pos.y = 3000;
      this.vel.y = Math.min(0, this.vel.y);
    }
    const f2 = floorAt(this.pos.x, this.pos.z, Math.max(this.pos.y, fl.y - 0.1), 1.2);
    if (this.pos.y <= f2.y + 0.02) {
      if (this.vel.y < -3) this.hit = -this.vel.y;
      this.pos.y = f2.y;
      if (this.vel.y < 0) this.vel.y = 0;
      this.ground = true;
      const fr = Math.exp(-dt * 3.2);
      this.vel.x *= fr;
      this.vel.z *= fr;
    } else if (this.pos.y > f2.y + 0.08) this.ground = false;
    const p = { x: this.pos.x, z: this.pos.z },
      vel = { x: this.vel.x, z: this.vel.z },
      v0 = Math.hypot(vel.x, vel.z);
    if (!this.ground && collide(p, 3.6, this.pos.y + 0.4, this.pos.y + 3.2, vel)) {
      this.pos.x = p.x;
      this.pos.z = p.z;
      this.vel.x = vel.x * 0.7;
      this.vel.z = vel.z * 0.7;
      this.hit = Math.max(this.hit, v0 - Math.hypot(vel.x, vel.z));
    }
    this.a = (this.a + this.nr * 41 * dt) % 6.2832;
    const H = this.h;
    H.rot.rotation.y = this.a;
    H.fen.rotation.x = this.a * 5;
    H.disc.material.uniforms.uO.value = clamp((this.nr - 0.25) * 1.6, 0, 1);
    H.disc.material.uniforms.uA.value = this.a;
    H.blades.visible = this.nr < 0.75;
    H.rot.rotation.x = this.pitch * 0.15;
    H.rot.rotation.z = -this.roll * 0.15;
    const vib = this.nr * 0.0011;
    this.g.position.copy(this.pos);
    this.g.rotation.set(
      this.pitch + Math.sin(this.a * 4) * vib,
      -this.hdg,
      -this.roll + Math.cos(this.a * 4) * vib,
    );
  }
}
// ================================================================ player
export class Player {
  constructor(eng, fleet, traffic, sky, sfx) {
    this.eng = eng;
    this.cam = eng.camera;
    this.fleet = fleet;
    this.traffic = traffic;
    this.sky = sky;
    this.sfx = sfx;
    this.mode = 'walk';
    this.pos = new V3();
    this.vel = new V3();
    this.yaw = 0;
    this.pitch = 0;
    this.view = 0;
    this.keys = new Set();
    this.look = { x: 0, y: 0, t: 0 };
    this.vehicles = [];
    this.zoom = 1;
    this.camP = new V3();
    this.camQ = new THREE.Quaternion();
    this.bob = 0;
    this.eye = 1.68;
    this.watch = null;
    this.dist = 70;
    this.fov = 64;
    this.shake = 0;
    this.step = 0;
    this.msg = () => {};
    this.obst = this.obst.bind(this);
  }
  heading() {
    return this.mode === 'walk' || this.mode === 'watch' ? this.yaw : this.veh.hdg;
  }
  focus() {
    return this.mode === 'watch' ? this.cam.position : this.mode === 'walk' ? this.pos : this.veh.pos;
  }
  addVehicle(kind, x, z, hdg, c1, c2) {
    const v =
      kind === 'jet'
        ? new Jet(this.eng, x, z, hdg)
        : kind === 'heli'
          ? new Heli(this.eng, x, z, hdg, c1, c2)
          : new Car(this.eng, kind, x, z, hdg);
    this.vehicles.push(v);
    if (this.vehicles.length > 18) {
      const i = this.vehicles.findIndex((q) => q !== this.veh && q !== v && q.kind !== 'jet');
      const [o] = this.vehicles.splice(i, 1);
      o.g.removeFromParent();
    }
    return v;
  }
  obst(p, r, y, vel) {
    let hit = 0;
    const push = (x, z, R) => {
      const dx = p.x - x,
        dz = p.z - z,
        d = Math.hypot(dx, dz),
        m = r + R;
      if (d < m && d > 1e-4) {
        const nx = dx / d,
          nz = dz / d;
        p.x = x + nx * m;
        p.z = z + nz * m;
        const v = vel.x * nx + vel.z * nz;
        if (v < 0) {
          vel.x -= v * nx * 1.15;
          vel.z -= v * nz * 1.15;
        }
        hit = 1;
        return true;
      }
    };
    const seg = (x, z, h, L, w) => {
      const s = Math.sin(h),
        k = Math.cos(h),
        t = clamp((p.x - x) * s - (p.z - z) * k, -(L / 2 - w), L / 2 - w);
      return push(x + s * t, z - k * t, w);
    };
    for (const c of this.traffic.cars)
      if (Math.abs(c.x - p.x) < 12 && Math.abs(c.z - p.z) < 12 && Math.abs(c.y - y) < 2.5) {
        if (seg(c.x, c.z, c.hdg, c.len, 0.95)) {
          c.v = 0;
          c.stuck = 0;
        }
      }
    for (const c of this.traffic.gse)
      if (Math.abs(c.x - p.x) < 10 && Math.abs(c.z - p.z) < 10 && Math.abs(c.y - y) < 2.5)
        seg(c.x, c.z, c.h, c.k === 'dolly' ? 2.8 : 5, 0.9);
    for (const v of this.vehicles)
      if (
        v !== this.veh &&
        Math.abs(v.pos.x - p.x) < 12 &&
        Math.abs(v.pos.z - p.z) < 12 &&
        Math.abs(v.pos.y - y) < 2.5
      )
        seg(
          v.pos.x,
          v.pos.z,
          v.hdg,
          v.kind === 'heli' ? 4.5 : v.d.len,
          v.kind === 'heli' ? 1.1 : v.kind === 'jet' ? 0.9 : v.d.hw,
        );
    const ac = (pos, h, type) => {
      if (Math.abs(pos.x - p.x) > 45 || Math.abs(pos.z - p.z) > 45 || Math.abs(pos.y - y) > 3 || !TYPES[type])
        return;
      const A = airframe(type),
        s = Math.sin(h),
        k = Math.cos(h);
      for (const g of A.gear) push(pos.x + k * g.x - s * g.z, pos.z + s * g.x + k * g.z, g.side ? 1.1 : 0.7);
      for (const [ex, ey, ez, eR] of A.fans)
        if (ey - eR < 1.4)
          seg(pos.x + k * ex - s * (ez + eR * 0.9), pos.z + s * ex + k * (ez + eR * 0.9), h, eR * 4.6, eR * 1.1);
      if (TYPES[type].yc - TYPES[type].Dh / 2 < 1.5 + r * 0.2)
        seg(pos.x, pos.z, h, TYPES[type].L * 0.8, TYPES[type].D * 0.38);
    };
    for (const f of this.fleet.map.values()) if (f.init) ac(f.pos, f.hdg, f.type);
    if (this.fleet.showScenery) for (const s of this.fleet.scenery) if (!s.hide) ac(s.pos, s.h, s.type);
    return hit;
  }
  near() {
    let b = null,
      d = 1e9;
    for (const v of this.vehicles) {
      const q = Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z) - (v.d.hw || 1.2);
      if (q < 3.4 + (v.d.len > 6 ? 2.4 : 0) && Math.abs(v.pos.y - this.pos.y) < 3 && q < d) {
        d = q;
        b = v;
      }
    }
    return b;
  }
  teleport(x, z, yaw, y) {
    if (this.mode === 'watch') this.stopWatch();
    const f = floorAt(x, z, y ?? groundH(x, z) + 0.5, 1.5);
    if (this.mode === 'walk') {
      this.pos.set(x, f.y, z);
      this.vel.set(0, 0, 0);
      if (yaw !== undefined) this.yaw = yaw;
    } else {
      const v = this.veh;
      if (v.kind === 'jet') {
        const h = yaw ?? v.hdg;
        v.launch(x, f.y + 420, z, h, Math.max(160, Math.min(240, v.V)), 0.55);
        v.hold = v.V;
        this.snap = true;
        return;
      }
      v.pos.set(x, f.y + (v.kind === 'heli' && !v.ground ? Math.max(40, v.agl) : 0), z);
      if (yaw !== undefined) v.hdg = yaw;
      v.u = v.w = v.r = 0;
      v.vel?.set(0, 0, 0);
    }
    this.snap = true;
  }
  enter(v) {
    this.veh = v;
    this.mode = v.kind === 'heli' || v.kind === 'jet' ? 'fly' : 'drive';
    this.view = 0;
    this.look.x = this.look.y = 0;
    this.look.t = 0;
    this.snap = true;
    if (v.kind === 'jet') {
      v.running = true;
      v.say = (m, ms) => {
        if (this.veh === v || m.startsWith('You hit')) this.msg(m, ms);
      };
      this.msg('Hold Space for full power. At 260 km/h hold S to lift off.', 7000);
    } else if (v.kind === 'heli') {
      v.running = true;
      this.msg(
        v.nr < 0.5
          ? 'Starting engines. Hold Space to lift off once rotor speed reaches 100%.'
          : 'Hold Space to climb, Shift to descend.',
      );
    }
    this.sfx?.door();
    this.onMode?.();
  }
  exit() {
    const v = this.veh;
    if (v.kind === 'jet' && (!v.ground || v.V > 1))
      return this.msg(
        v.ground
          ? 'Stop first: hold Shift to brake.'
          : 'Land and stop first. Press R to go straight back to the runway.',
      );
    if (v.kind === 'heli' && !v.ground) return this.msg('Land first: hold Shift to descend.');
    if (Math.abs(v.u || 0) > 3) return this.msg('Slow down before getting out.');
    const s = Math.sin(v.hdg),
      k = Math.cos(v.hdg),
      o = (v.d.hw || 1.1) + (v.kind === 'jet' ? 1.7 : 0.75),
      fo = v.kind === 'jet' ? 6.2 : 0;
    let p = null;
    for (const sd of [1, -1]) {
      const q = { x: v.pos.x + k * o * sd + s * fo, z: v.pos.z + s * o * sd - k * fo };
      if (!collide(q, 0.35, v.pos.y + 0.3, v.pos.y + 1.6)) {
        p = q;
        break;
      }
      p ||= q;
    }
    if (v.kind === 'heli' || v.kind === 'jet') v.running = false;
    else v.on = false;
    v.u = 0;
    v.w = 0;
    this.mode = 'walk';
    this.pos.set(p.x, floorAt(p.x, p.z, v.pos.y + 0.6, 1).y, p.z);
    this.vel.set(0, 0, 0);
    this.yaw = v.hdg;
    this.pitch = 0;
    this.veh = null;
    this.snap = true;
    this.sfx?.door();
    this.onMode?.();
  }
  startWatch(p, view = 0) {
    if (this.mode !== 'watch')
      this.back = { mode: this.mode, veh: this.veh, pos: this.pos.clone(), yaw: this.yaw };
    this.mode = 'watch';
    this.watch = p;
    this.wview = view;
    this.look.x = view === 0 ? 0.7 : 0;
    this.look.y = view === 0 ? -0.16 : 0;
    this.dist = p?.type === 'VEH' ? 14 : Math.max(34, (TYPES[p?.type]?.L || 14) * 1.7);
    this.fly = null;
    this.snap = true;
    this.onMode?.();
  }
  stopWatch() {
    if (this.mode !== 'watch') return;
    const b = this.back;
    this.mode = b.mode;
    this.veh = b.veh;
    this.pos.copy(b.pos);
    this.yaw = b.yaw;
    this.pitch = 0;
    this.look.x = this.look.y = 0;
    this.watch = null;
    this.snap = true;
    this.onMode?.();
  }
  mouse(dx, dy) {
    const k = (0.0021 * this.cam.fov) / 64;
    if (this.mode === 'walk') {
      this.yaw = wrap(this.yaw + dx * k);
      this.pitch = clamp(this.pitch - dy * k, -1.5, 1.5);
    } else {
      this.look.x += dx * k * 1.2;
      this.look.y = clamp(this.look.y - dy * k * 1.2, this.mode === 'watch' ? -1.45 : -1.2, 1.3);
      this.look.t = 2.2;
    }
  }
  wheel(d) {
    if (
      this.mode === 'walk' ||
      (this.mode === 'watch' && this.wview > 0 && this.wview < 5) ||
      (this.view === 1 && this.mode !== 'watch')
    )
      this.zoom = clamp(this.zoom * Math.exp(-d * 0.0012), 1, 9);
    else if (this.mode === 'fly' && this.veh.kind === 'jet') {
      if (this.jc) this.jc.z = clamp(this.jc.z * Math.exp(d * 0.001), 0.55, 5);
    } else this.dist = clamp(this.dist * Math.exp(d * 0.001), 5, 900);
  }
  // A and D point the helicopter where you want to go: they spin it in a hover and bank it at speed. The side arrows slide it sideways, and Q and E are the pedals.
  stick(a, v) {
    const k = clamp((Math.abs(v.fwd || 0) - 9) / 13, 0, 1),
      slide = (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0),
      s = clamp(a.s - slide, -1, 1);
    if (s || a.y) this.spun = true;
    return { pitch: a.f, roll: clamp(s * k + slide, -1, 1), yaw: clamp(a.y + s * (1 - k), -1, 1), col: a.u };
  }
  axis() {
    const k = this.keys,
      p = (this.pd = this.pad()),
      a = (x, y) => (k.has(x) ? 1 : 0) - (k.has(y) ? 1 : 0);
    return {
      f: clamp(a('KeyW', 'KeyS') + a('ArrowUp', 'ArrowDown') + p.f, -1, 1),
      s: clamp(a('KeyD', 'KeyA') + a('ArrowRight', 'ArrowLeft') + p.s, -1, 1),
      y: clamp(a('KeyE', 'KeyQ') + p.y, -1, 1),
      u: clamp(a('Space', 'ShiftLeft') + a('PageUp', 'PageDown') + p.u, -1, 1),
      run: k.has('ShiftLeft') || k.has('ShiftRight') || p.run,
      jump: k.has('Space') || p.jump,
      thr: p.thr,
      brk: p.brk,
      hand: k.has('Space') || p.jump,
    };
  }
  pad() {
    const z = { f: 0, s: 0, y: 0, u: 0, thr: 0, brk: 0 },
      g = navigator.getGamepads?.()[0];
    if (!g) return z;
    const d = (v) => (Math.abs(v) < 0.14 ? 0 : v);
    z.f = -d(g.axes[1] || 0);
    z.s = d(g.axes[0] || 0);
    z.thr = g.buttons[7]?.value || 0;
    z.brk = g.buttons[6]?.value || 0;
    z.u = z.thr - z.brk;
    z.y = (g.buttons[5]?.pressed ? 1 : 0) - (g.buttons[4]?.pressed ? 1 : 0);
    z.run = g.buttons[10]?.pressed;
    z.jump = g.buttons[0]?.pressed;
    const lx = d(g.axes[2] || 0),
      ly = d(g.axes[3] || 0);
    if (lx || ly) this.mouse(lx * 16, ly * 12);
    const now = g.buttons.map((b) => b.pressed);
    if (this.pb) {
      if (now[3] && !this.pb[3]) this.action('KeyF');
      if (now[1] && !this.pb[1]) this.action('KeyC');
    }
    this.pb = now;
    return z;
  }
  action(k) {
    if (k === 'KeyF') {
      if (this.mode === 'watch') this.stopWatch();
      else if (this.mode === 'walk') {
        const v = this.near();
        if (v) this.enter(v);
      } else this.exit();
    } else if (k === 'KeyC') {
      this.snap = true;
      this.zoom = 1;
      if (this.mode === 'watch') {
        this.wview = (this.wview + 1) % 6;
        this.look.x = this.wview === 0 ? 0.7 : 0;
        this.look.y = 0;
        this.fly = null;
        this.msg(['Chase view', 'Flight deck', 'Window seat', 'Wing view', 'Control tower', 'Fly-by'][this.wview]);
      } else if (this.mode !== 'walk') {
        const jet = this.veh.kind === 'jet';
        this.view = (this.view + 1) % (jet ? 4 : 3);
        if (jet) this.msg(VIEWS[this.view], 1600);
        this.look.x = this.look.y = 0;
        this.look.t = 0;
      }
    } else if (k === 'KeyL' && this.mode === 'drive') {
      this.veh.lights = !(this.veh.lights ?? this.sky.lampOn > 0.15);
    } else if (k === 'KeyH' && this.mode === 'drive') this.sfx?.horn(this.veh.d.len > 6);
    else if (k === 'KeyR' && this.mode === 'drive') this.recover();
    else if (k === 'KeyR' && this.mode === 'fly' && this.veh.kind === 'jet') this.onRunway?.();
  }
  recover() {
    const v = this.veh;
    v.pos.copy(v.safe);
    v.u = v.w = v.r = v.vy = 0;
    v.pitch = v.roll = 0;
    let b = null,
      bd = 1e9;
    for (const r of world.roads) {
      if (r.t) continue;
      for (let i = 0; i + 5 < r.p.length; i += 6) {
        const d = Math.hypot(r.p[i] - v.pos.x, r.p[i + 1] - v.pos.z);
        if (d < bd) {
          bd = d;
          b = [r, i];
        }
      }
    }
    if (b && bd < 400) {
      const [r, i] = b;
      v.pos.set(r.p[i], r.p[i + 2] + 0.1, r.p[i + 1]);
      v.hdg = Math.atan2(r.p[i + 3] - r.p[i], -(r.p[i + 4] - r.p[i + 1]));
    }
    this.snap = true;
    this.msg('Moved back to the nearest road.');
  }
  update(dt, t) {
    const wx = this.sky.wx,
      wet = G_U.uWet.value,
      a = this.axis(),
      cam = this.cam;
    if (this.mode === 'watch') {
      this.keys.has('KeyW') && (this.dist = Math.max(8, this.dist * (1 - dt)));
      this.keys.has('KeyS') && (this.dist = Math.min(900, this.dist * (1 + dt)));
    }
    if (this.mode === 'walk') this.walk(dt, a, t);
    const act = this.mode === 'drive' || this.mode === 'fly' ? this.veh : null;
    for (const v of this.vehicles) {
      const mine = v === act;
      if (v.kind === 'jet') {
        v.fx.light = this.fleet.sunL;
        v.fx.humid = this.sky.wx.humid;
        if (mine || !v.ground || v.V > 0 || v.n1 > 0 || v.dead > 0 || v.fx.b.length)
          v.step(dt, mine ? v.stick(this, a) : null, this.obst);
      } else if (v.kind === 'heli') {
        if (mine || v.nr > 0 || !v.ground) v.step(dt, mine ? this.stick(a, v) : {}, wx);
      } else if (mine || Math.abs(v.u) > 0.01 || v.air) {
        let c = {};
        if (mine) {
          const f = a.f,
            thr = a.thr || Math.max(0, f),
            brk = a.brk || Math.max(0, -f);
          c = v.u < -0.4 && f > 0 ? { thr: f, steer: a.s, hand: a.hand } : { thr, brk, steer: a.s, hand: a.hand };
          v.on = v.lights ?? this.sky.lampOn > 0.15;
        }
        v.step(dt, c, wet, this.obst);
        if (mine && v.wet) {
          v.wetT = (v.wetT || 0) + dt;
          if (v.wetT > 0.6) {
            v.wetT = 0;
            this.recover();
          }
        }
      }
      if (mine && v.hit > 1.2) {
        this.shake = Math.min(1, v.hit * 0.09);
        this.sfx?.thud(v.kind === 'jet' && v.dead > 0 ? 40 : v.hit);
        if (v.kind === 'heli' && v.hit > 3) this.msg(`Hard landing: ${v.hit.toFixed(1)} m/s`);
      }
    }
    const HP = G_U.uHP.value,
      HD = G_U.uHD.value;
    HP.w = 0;
    if (act) {
      const s = Math.sin(act.hdg),
        k = Math.cos(act.hdg);
      if (act.kind === 'jet') {
        if (act.gearP > 0.5 && act.running) {
          HP.set(act.pos.x + s * 5.6, act.pos.y + 0.9, act.pos.z - k * 5.6, 60 * this.sky.lampOn);
          HD.set(s * 0.985, -0.17, -k * 0.985, 0.9);
        }
      } else if (act.kind === 'heli') {
        if (act.nr > 0.3) {
          HP.set(act.pos.x + s * 1.6, act.pos.y + 0.7, act.pos.z - k * 1.6, 34 * this.sky.lampOn);
          HD.set(s * 0.94, -0.34, -k * 0.94, 0.84);
        }
      } else if (act.on) {
        HP.set(
          act.pos.x + s * act.d.len * 0.5,
          act.pos.y + 0.8,
          act.pos.z - k * act.d.len * 0.5,
          11 * Math.max(0.25, this.sky.lampOn),
        );
        HD.set(s, -0.045, -k, 0.86);
      }
    } // lights that other people can see
    for (const v of this.vehicles) {
      const F = this.fleet,
        s = Math.sin(v.hdg),
        k = Math.cos(v.hdg);
      if (v.kind === 'heli' || v.kind === 'jet') {
        if (v.kind === 'jet' ? v.running && !(v.dead > 0) : v.nr > 0.1) {
          if (v.kind === 'jet') {
            v.h.strip.emissiveIntensity = this.sky.lampOn * 1.1;
            if (v.ab > 0.05) {
              const f = v.g.matrixWorld.elements;
              for (const [nx, ny, nz] of v.h.nozzle)
                F.light(
                  f[0] * nx + f[4] * ny + f[8] * (nz + 0.4) + f[12],
                  f[1] * nx + f[5] * ny + f[9] * (nz + 0.4) + f[13],
                  f[2] * nx + f[6] * ny + f[10] * (nz + 0.4) + f[14],
                  9 * v.ab,
                  4.6 * v.ab,
                  2.2 * v.ab,
                  1.5,
                  f[8],
                  f[9],
                  f[10],
                  0.1,
                );
            }
          }
          v.g.updateMatrixWorld();
          const e = v.g.matrixWorld.elements;
          for (const [x, y, z, q] of v.h.lights) {
            const X = e[0] * x + e[4] * y + e[8] * z + e[12],
              Y = e[1] * x + e[5] * y + e[9] * z + e[13],
              Z = e[2] * x + e[6] * y + e[10] * z + e[14];
            if (q === 0) F.light(X, Y, Z, 2, 0.05, 0.03, 0.16);
            else if (q === 1) F.light(X, Y, Z, 0.05, 2, 0.4, 0.16);
            else if (q === 2) F.light(X, Y, Z, 1.5, 1.5, 1.4, v.kind === 'jet' ? 0.09 : 0.14);
            else if (q === 3 && t % 1.1 < 0.1) F.light(X, Y, Z, 5, 0.1, 0.06, v.kind === 'jet' ? 0.2 : 0.4);
            else if (q === 5 && !(v.gearP < 0.5)) F.light(X, Y, Z, 16, 15.4, 13.6, 0.8, s, -0.2, -k, 0.7);
          }
        }
      } else if (v.on) {
        const L = v.d.len / 2 + 0.12;
        for (const w of [-v.d.hw * 0.75, v.d.hw * 0.75]) {
          if (this.view !== 1 || v !== act)
            F.light(
              v.pos.x + s * L + k * w,
              v.pos.y + 0.75,
              v.pos.z - k * L + s * w,
              7,
              6.6,
              5.6,
              0.5,
              s,
              -0.02,
              -k,
              0.35,
            );
          F.light(
            v.pos.x - s * L + k * w,
            v.pos.y + 0.85,
            v.pos.z + k * L + s * w,
            1.7,
            0.05,
            0.03,
            0.24,
            -s,
            0,
            k,
            0.1,
          );
        }
      }
    }
    this.camera(dt, t, act);
    const ex = this.eng.mFinal.uniforms.uExp.value;
    if (act?.kind === 'jet') {
      if (this.view === 1 && !(act.dead > 0)) {
        this.pt = (this.pt || 0) + 1;
        if (this.pt % 2) drawHud(act, ex);
        else if (this.pt % 4 === 0) drawScreens(act, this.app, ex);
      }
    } else if (act?.kind === 'heli' && this.view === 1 && (this.pt = (this.pt || 0) + 1) % 2 === 0) {
      const tf = [];
      for (const f of this.fleet.map.values())
        if (f.init && !f.gnd) tf.push([f.pos.x - act.pos.x, f.pos.z - act.pos.z]);
      drawPanel(
        act.h.panel,
        {
          pitch: act.pitch,
          roll: act.roll,
          kt: act.ias / 0.5144,
          ft: act.pos.y / 0.3048,
          hdg: act.hdg,
          trq: act.trq,
          nr: act.nr,
          agl: act.agl,
          vs: act.vel.y,
          wind: `${String(wx.wdir).padStart(3, '0')}°/${wx.wspd} kt`,
          tfc: tf,
        },
        ex,
      );
    } else if (act && act.kind !== 'heli' && this.view === 1 && (this.pt = (this.pt || 0) + 1) % 3 === 0)
      drawDash(act.v, Math.abs(act.u) * 3.6, String(act.gear), ex);
  }
  walk(dt, a, t) {
    const s = Math.sin(this.yaw),
      k = Math.cos(this.yaw),
      sp = a.run ? 6.4 : 2.1,
      l = Math.hypot(a.f, a.s) || 1,
      tx = ((s * a.f + k * a.s) / Math.max(1, l)) * sp,
      tz = ((-k * a.f + s * a.s) / Math.max(1, l)) * sp,
      K = ease(this.gnd ? 0.09 : 0.6, dt);
    this.vel.x += (tx - this.vel.x) * K;
    this.vel.z += (tz - this.vel.z) * K;
    if (this.gnd && a.jump) {
      this.vel.y = 4.4;
      this.gnd = false;
    }
    this.vel.y -= G * dt;
    const n = Math.max(1, Math.ceil((Math.hypot(this.vel.x, this.vel.z) * dt) / 0.2));
    for (let i = 0; i < n; i++) {
      const p = { x: this.pos.x + (this.vel.x * dt) / n, z: this.pos.z + (this.vel.z * dt) / n };
      const f0 = floorAt(p.x, p.z, this.pos.y, 0.55);
      if (f0.y > this.pos.y + 0.55 && f0.kind === 'ground' && f0.y - this.pos.y > 1.2) break;
      collide(p, 0.32, this.pos.y + 0.5, this.pos.y + 1.7, this.vel);
      this.obst(p, 0.32, this.pos.y, this.vel);
      this.pos.x = p.x;
      this.pos.z = p.z;
    }
    this.pos.y += this.vel.y * dt;
    const f = floorAt(this.pos.x, this.pos.z, this.pos.y, 0.55);
    let fy = f.y;
    if (f.kind === 'water') fy = Math.max(rawH(this.pos.x, this.pos.z), -1.05);
    this.fk = f.kind;
    if (this.pos.y <= fy) {
      if (this.vel.y < -7) {
        this.shake = 0.5;
        this.sfx?.thud(3);
      }
      this.pos.y += (fy - this.pos.y) * (fy - this.pos.y > 0.05 ? ease(0.05, dt) : 1);
      if (this.pos.y < fy - 0.5) this.pos.y = fy;
      this.vel.y = 0;
      this.gnd = true;
    } else if (this.pos.y > fy + 0.08) {
      if (this.gnd && this.vel.y <= 0 && this.pos.y - fy < 0.5) {
        this.pos.y = fy;
        this.vel.y = 0;
      } else this.gnd = false;
    }
    const v = Math.hypot(this.vel.x, this.vel.z);
    if (this.gnd && v > 0.3) {
      const b0 = this.bob;
      this.bob += v * dt * (a.run ? 1.05 : 1.75);
      if (Math.floor(b0 / Math.PI) !== Math.floor(this.bob / Math.PI))
        this.sfx?.step(
          f.kind === 'water' ? 2 : sdf(2, this.pos.x, this.pos.z) < 0 || f.kind !== 'ground' ? 1 : 0,
          a.run,
        );
    }
    this.bobA = (this.bobA || 0) + ((this.gnd ? Math.min(1, v / 3) : 0) - (this.bobA || 0)) * ease(0.2, dt);
  }
  camera(dt, t, act) {
    const cam = this.cam,
      P = (this._p ||= new V3()),
      Q = (this._q ||= new THREE.Quaternion()),
      E = (this._e ||= new THREE.Euler(0, 0, 0, 'YXZ'));
    let fov = this.fov,
      sm = 0;
    this.shake *= Math.exp(-dt * 5);
    const L = this.look;
    if (this.mode === 'walk') {
      P.set(this.pos.x, this.pos.y + this.eye + Math.abs(Math.sin(this.bob)) * 0.035 * this.bobA, this.pos.z);
      E.set(this.pitch, -this.yaw, Math.sin(this.bob) * 0.0025 * this.bobA);
      Q.setFromEuler(E);
      fov = this.fov / this.zoom;
    } else if (act?.kind === 'jet') {
      L.t -= dt;
      fov = jetCamera(this, act, dt, P, Q);
    } else if (act) {
      L.t -= dt;
      const v = act,
        heli = v.kind === 'heli';
      if (this.view === 1) {
        const e = heli ? v.h.eye : v.d.eye;
        v.g.updateMatrixWorld();
        P.set(e[0], e[1], e[2]).applyMatrix4(v.g.matrixWorld);
        E.set(L.y - (heli ? 0.1 : 0.04), -L.x, 0);
        Q.setFromEuler(E);
        const q2 = (this._q2 ||= new THREE.Quaternion()).copy(v.g.quaternion);
        Q.premultiply(q2);
        fov = (this.fov + 6) / this.zoom;
        if (L.t < 0 && !heli) {
          L.x *= Math.exp(-dt * 3);
          L.y *= Math.exp(-dt * 3);
        }
      } else {
        if (L.t < 0) {
          L.x = wrap(L.x) * Math.exp(-dt * 2.2);
          L.y *= Math.exp(-dt * 2.2);
        }
        const far = this.view === 2,
          D = (heli ? 15 : v.d.len * 1.05 + 3.1) * (far ? 2.3 : 1),
          H = (heli ? 3.4 : 1.35 + v.d.len * 0.09) * (far ? 2 : 1),
          sp = heli ? Math.hypot(v.vel.x, v.vel.z) : Math.abs(v.u);
        const vh = heli
          ? sp > 8
            ? Math.atan2(v.vel.x, -v.vel.z)
            : v.hdg
          : v.hdg + (sp > 4 ? Math.atan2(v.w, Math.max(4, v.u)) * 0.6 : 0);
        const h0 = heli ? v.hdg + wrap(vh - v.hdg) * 0.4 : vh;
        this.ch = this.snap ? h0 : this.ch + wrap(h0 - this.ch) * ease(heli ? 0.3 : 0.22, dt);
        const y = this.ch + L.x,
          pt = clamp(L.y - 0.12, -1.3, 0.35);
        const tx = v.pos.x,
          ty = v.pos.y + H * 0.72 + (heli ? 1 : 0.35),
          tz = v.pos.z;
        const cp = Math.cos(pt);
        P.set(tx - Math.sin(y) * D * cp, ty - Math.sin(pt) * D, tz + Math.cos(y) * D * cp);
        const fl = floorAt(P.x, P.z, Math.max(P.y, v.pos.y) + 0.2, 1);
        if (P.y < fl.y + 0.5) P.y = fl.y + 0.5;
        for (let i = 1; i < 6; i++) {
          const f = i / 6,
            q = { x: tx + (P.x - tx) * f, z: tz + (P.z - tz) * f },
            yy = ty + (P.y - ty) * f;
          if (collide(q, 0.25, yy - 0.1, yy + 0.1)) {
            const g = Math.max(0.2, (i - 1) / 6);
            P.set(tx + (P.x - tx) * g, ty + (P.y - ty) * g, tz + (P.z - tz) * g);
            break;
          }
        }
        const m = (this._m ||= new THREE.Matrix4()).lookAt(
          P,
          (this._t ||= new V3()).set(tx + Math.sin(y) * 2, ty + (L.t > 0 ? 0 : 0), tz - Math.cos(y) * 2),
          cam.up,
        );
        Q.setFromRotationMatrix(m);
        fov = this.fov + clamp(sp * 0.16, 0, 13);
      }
    } else if (this.mode === 'watch') {
      const p = this.watch;
      const T = TYPES[p?.type] || { L: p?.type === 'VEH' ? 5 : 12, b: 10, D: 2, Dh: 2, yc: 1.6 };
      if (p && this.wview !== 4) {
        const g = p.model?.g;
        const V = this.wview;
        if (V === 0 || !g || ((p.type === 'HELI' || p.type === 'VEH') && V < 4)) {
          const y = p.hdg + L.x,
            pt = clamp(L.y, -1.45, 0.5),
            D = this.dist;
          P.set(
            p.pos.x - Math.sin(y) * D * Math.cos(pt),
            p.pos.y + T.yc - Math.sin(pt) * D,
            p.pos.z + Math.cos(y) * D * Math.cos(pt),
          );
          P.y = Math.max(P.y, groundH(P.x, P.z) + 1.4);
          Q.setFromRotationMatrix(
            (this._m ||= new THREE.Matrix4()).lookAt(
              P,
              (this._t ||= new V3()).set(p.pos.x, p.pos.y + T.yc, p.pos.z),
              cam.up,
            ),
          );
        } else if (V < 4) {
          g.updateMatrixWorld();
          if (V === 1) {
            P.set(-0.45, T.yc + T.Dh * 0.3, -T.L / 2 + T.D * 0.52);
            E.set(L.y - 0.06, -L.x, 0);
          } else if (V === 2) {
            P.set(-T.D * 0.53, T.yc + T.Dh * 0.17, T.L * (T.eng?.[0]?.prop ? 0.16 : T.b < 40 ? 0.02 : -0.02));
            E.set(L.y - 0.1, 1.35 - L.x, 0);
          } else {
            P.set(-T.D * 0.3, T.yc + T.Dh * 0.75, T.L * 0.18);
            E.set(L.y - 0.1, 0.35 - L.x, 0);
          }
          P.applyMatrix4(g.matrixWorld);
          Q.setFromEuler(E).premultiply((this._q2 ||= new THREE.Quaternion()).copy(g.quaternion));
          fov = (this.fov + 4) / this.zoom;
        } else {
          const F = this.fly;
          const s = Math.sin(p.hdg),
            k = Math.cos(p.hdg);
          if (!F || F.distanceTo(p.pos) > Math.max(420, p.gs * 7)) {
            const a = Math.max(90, p.gs * 4),
              o = 26 + T.b * 0.6;
            const f = (this.fly = new V3(p.pos.x + s * a + k * o, 0, p.pos.z - k * a + s * o));
            f.y = Math.max(groundH(f.x, f.z) + 1.8, p.pos.y + (p.vs || 0) * 4 - 8);
          }
          P.copy(this.fly);
          const d = P.distanceTo(p.pos);
          Q.setFromRotationMatrix((this._m ||= new THREE.Matrix4()).lookAt(P, p.pos, cam.up));
          fov = clamp(2 * Math.atan((T.L * 0.85) / d) * 57.3, 3, 64);
        }
      } else {
        const c = this.tower;
        P.copy(c);
        if (p) {
          const d = P.distanceTo(p.pos);
          Q.setFromRotationMatrix(
            (this._m ||= new THREE.Matrix4()).lookAt(
              P,
              (this._t ||= new V3()).copy(p.pos).setY(p.pos.y + T.yc),
              cam.up,
            ),
          );
          E.set(L.y, -L.x, 0);
          Q.multiply((this._q2 ||= new THREE.Quaternion()).setFromEuler(E));
          fov = clamp((2 * Math.atan((T.L * 1.3) / d) * 57.3) / this.zoom, 1.5, 60);
        } else {
          E.set(L.y - 0.06, -(L.x + this.yaw), 0);
          Q.setFromEuler(E);
          fov = this.fov / this.zoom;
        }
        {
          const f = (this._f ||= new V3()).set(0, 0, -1).applyQuaternion(Q),
            l = Math.hypot(f.x, f.z) || 1,
            // Look around from inside the cab. A window post can hide a whole
            // aircraft when zoomed in, so follow flights from outside the
            // glass and clear of the 7.4 m roof.
            r = p ? 7.6 : 4.8;
          P.x += (f.x / l) * r;
          P.z += (f.z / l) * r;
        }
        sm = 0.12;
      }
    }
    if (this.shake > 0.01) {
      P.x += (Math.random() - 0.5) * this.shake * 0.25;
      P.y += (Math.random() - 0.5) * this.shake * 0.25;
    }
    if (sm && !this.snap) cam.quaternion.slerp(Q, ease(sm, dt));
    else cam.quaternion.copy(Q);
    cam.position.copy(P);
    const nf = this.snap ? fov : cam.fov + (fov - cam.fov) * ease(0.12, dt);
    if (Math.abs(nf - cam.fov) > 0.01) {
      cam.fov = nf;
      cam.updateProjectionMatrix();
    }
    if (this.snap) this.eng.forceShadow = true;
    this.snap = false;
  }
}
