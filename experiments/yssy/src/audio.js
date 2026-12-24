import { TYPES } from './planes.js';
import { EngineSound, engineOf, fanSpeed, limiter } from './engines.js';
// The airliner sample and procedural voices share the spatial mix and master volume.
const C = 343,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export class Sfx {
  constructor() {
    this.on = false;
    this.vol = 0.7;
    this.muted = false;
    try {
      this.muted = localStorage.sydMute === '1';
    } catch {}
  }
  start() {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    const x = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    this.on = true;
    const comp = limiter(x, x.destination);
    this.master = x.createGain();
    this.master.gain.value = this.muted ? 0 : this.vol;
    this.master.connect(comp);
    const mk = (f) => {
      const b = x.createBuffer(1, x.sampleRate * 4, x.sampleRate),
        d = b.getChannelData(0);
      f(d);
      const n = 4000;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        d[i] = d[i] * k + d[d.length - n + i] * (1 - k);
      }
      return b;
    };
    this.white = mk((d) => {
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    });
    this.brown = mk((d) => {
      let l = 0;
      for (let i = 0; i < d.length; i++) {
        l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        d[i] = l * 3.5;
      }
    });
    const src = (b, dest) => {
        const s = x.createBufferSource();
        s.buffer = b;
        s.loop = true;
        s.loopStart = 0;
        s.loopEnd = 3.9;
        s.start(0, Math.random() * 3);
        s.connect(dest);
        return s;
      },
      flt = (t, f, q = 0.7) => {
        const o = x.createBiquadFilter();
        o.type = t;
        o.frequency.value = f;
        o.Q.value = q;
        return o;
      },
      gain = (g, dest) => {
        const o = x.createGain();
        o.gain.value = g;
        o.connect(dest);
        return o;
      },
      osc = (t, f, dest) => {
        const o = x.createOscillator();
        o.type = t;
        o.frequency.value = f;
        o.connect(dest);
        o.start();
        return o;
      };
    // aircraft voices
    this.es = new EngineSound(x);
    this.jets = Array.from({ length: 7 }, () => this.es.voice(this.master));
    this.es.loadTurbofan(this.jets);
    this.own = this.es.voice(this.master);
    {
      const o = (this.car = { out: gain(0, this.master) }),
        lp = (o.lp = flt('lowpass', 700, 1.2));
      lp.connect(o.out);
      o.a = osc('sawtooth', 50, gain(0.22, lp));
      o.b = osc('square', 25, gain(0.12, lp));
      o.c = osc('sawtooth', 51, gain(0.16, lp));
      o.road = gain(0, this.master);
      o.rf = flt('bandpass', 420, 0.4);
      o.rf.connect(o.road);
      src(this.white, o.rf);
      o.skid = gain(0, this.master);
      const f = flt('bandpass', 1150, 5);
      f.connect(o.skid);
      src(this.white, f);
      o.sk = osc('triangle', 870, o.skid);
    }
    {
      const o = (this.heli = { out: gain(0, this.master) }),
        lp = (o.lp = flt('lowpass', 2600));
      lp.connect(o.out);
      o.chop = gain(0.35, lp);
      const bf = flt('lowpass', 320);
      bf.connect(o.chop);
      src(this.brown, gain(3.2, bf));
      src(this.white, gain(0.2, bf));
      const d = gain(0.62, o.chop.gain);
      o.lfo = osc('sawtooth', 26, d);
      o.tg = gain(0.012, lp);
      o.t1 = osc('sine', 1480, o.tg);
      o.t2 = osc('sawtooth', 2230, gain(0.35, o.tg));
      o.n = gain(0.05, lp);
      const hf = flt('bandpass', 1800, 0.5);
      hf.connect(o.n);
      src(this.white, hf);
    }
    {
      const o = (this.amb = {});
      o.wind = gain(0, this.master);
      o.wf = flt('lowpass', 420, 0.8);
      o.wf.connect(o.wind);
      src(this.brown, o.wf);
      o.rain = gain(0, this.master);
      const f = flt('highpass', 1800);
      f.connect(o.rain);
      src(this.white, f);
      o.cic = gain(0, this.master);
      const cf = flt('bandpass', 5200, 7),
        cg = gain(0.6, o.cic);
      cf.connect(cg);
      src(this.white, cf);
      osc('sine', 41, gain(0.4, cg.gain));
      o.city = gain(0, this.master);
      const yf = flt('lowpass', 190);
      yf.connect(o.city);
      src(this.brown, yf);
      o.apu = gain(0, this.master);
      const af = flt('bandpass', 620, 0.8);
      af.connect(o.apu);
      src(this.white, af);
    }
    this.src = src;
    this.flt = flt;
    this.gain = gain;
    this.osc = osc;
  }
  setVol(v) {
    this.vol = v;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : v, this.ctx.currentTime, 0.05);
  }
  setMute(m) {
    this.muted = m;
    try {
      localStorage.sydMute = m ? '1' : '0';
    } catch {}
    this.setVol(this.vol);
  }
  burst(buf, type, f, q, g, dur, delay = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const x = this.ctx,
      t = x.currentTime + delay,
      s = x.createBufferSource(),
      fl = this.flt(type, f, q),
      o = x.createGain();
    s.buffer = buf;
    o.gain.setValueAtTime(g, t);
    o.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(fl);
    fl.connect(o);
    o.connect(this.master);
    s.start(t, Math.random() * 3, dur + 0.05);
  }
  step(k, run) {
    if (!this.ctx) return;
    const g = run ? 0.3 : 0.16;
    if (k === 2) this.burst(this.white, 'bandpass', 900, 0.6, g, 0.22);
    else if (k === 1) {
      this.burst(this.white, 'bandpass', 1500 + Math.random() * 500, 1.2, g * 0.6, 0.05);
      this.burst(this.brown, 'lowpass', 260, 0.7, g * 2, 0.09);
    } else this.burst(this.white, 'bandpass', 700 + Math.random() * 300, 0.7, g * 0.75, 0.11);
  }
  door() {
    if (!this.ctx) return;
    this.burst(this.brown, 'lowpass', 300, 0.8, 1, 0.16);
    this.burst(this.white, 'bandpass', 2100, 2, 0.2, 0.05, 0.02);
  }
  thud(v) {
    if (this.ctx) {
      this.burst(this.brown, 'lowpass', 420, 0.7, clamp(v * 0.3, 0.3, 2), 0.32);
      this.burst(this.white, 'bandpass', 1700, 0.8, clamp(v * 0.05, 0.05, 0.4), 0.16);
    }
  }
  chirp(d) {
    if (this.ctx && d < 2500)
      for (let i = 0; i < 2; i++)
        this.burst(this.white, 'bandpass', 1250, 7, 1.4 / (1 + (d / 90) ** 1.4), 0.4, d / C + i * 0.12);
  }
  horn(big) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const f of big ? [185, 233] : [392, 494]) {
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.02);
      g.gain.setValueAtTime(0.12, t + 0.38);
      g.gain.linearRampToValueAtTime(0, t + 0.45);
      g.connect(this.master);
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(g);
      o.start(t);
      o.stop(t + 0.5);
    }
  }
  update(dt, pl, fleet, wx, sky, agl) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime,
      S = (p, v, k = 0.08) => p.setTargetAtTime(v, t, k),
      cam = pl.cam,
      e = cam.matrixWorld.elements,
      px = cam.position.x,
      py = cam.position.y,
      pz = cam.position.z;
    const cv = (this.cv ||= { x: 0, y: 0, z: 0, l: [px, py, pz] });
    if (dt > 0) {
      const f = Math.min(1, dt * 6);
      ['x', 'y', 'z'].forEach((k, i) => {
        const v = ([px, py, pz][i] - cv.l[i]) / dt;
        cv[k] += (clamp(v, -120, 120) - cv[k]) * f;
      });
      cv.l = [px, py, pz];
    }
    const inside = pl.mode !== 'walk' && (pl.mode === 'watch' ? pl.wview > 0 && pl.wview < 3 : pl.view === 1),
      now = performance.now() / 1000,
      L = [];
    for (const f of fleet.map.values()) {
      if (!f.init || !f.model || f.type === 'VEH') continue;
      const H = (f.snd ||= []),
        q0 = H[H.length - 1];
      if (f.eng < 0.03 && (!q0 || q0.e < 0.03)) {
        H.length = 0;
        continue;
      }
      if (!q0 || now - q0.t > 0.06) {
        H.push({
          t: now,
          x: f.pos.x,
          y: f.pos.y,
          z: f.pos.z,
          vx: f.vel.x,
          vy: f.vel.y,
          vz: f.vel.z,
          h: f.hdg,
          e: f.eng,
          r: f.rev || 0,
          a: f.gnd ? 0 : 1,
          v: f.gs,
          f: f.flap,
          agl: f.agl || 0,
        });
        while (H.length > 2 && now - H[0].t > 14) H.shift();
      }
      const own = pl.mode === 'watch' && inside && pl.watch === f;
      let q = H[H.length - 1]; // sound is heard from where the aircraft was when it left: 3 seconds ago at 1 km
      if (!own)
        for (let n = 0; n < 2; n++) {
          const tr = now - Math.hypot(q.x - px, q.y - py, q.z - pz) / C;
          let i = H.length - 1;
          while (i > 0 && H[i].t > tr) i--;
          const a = H[i],
            b = H[i + 1];
          if (b && tr > a.t) {
            const k = (tr - a.t) / (b.t - a.t);
            q = {
              ...a,
              x: a.x + (b.x - a.x) * k,
              y: a.y + (b.y - a.y) * k,
              z: a.z + (b.z - a.z) * k,
              e: a.e + (b.e - a.e) * k,
            };
          } else q = a;
        }
      const T = f.type === 'HELI' ? { L: 12 } : TYPES[f.type],
        d = own ? 30 : Math.max(9, Math.hypot(q.x - px, q.y - py, q.z - pz)),
        sz = f.type === 'HELI' ? 0.8 : clamp(T.L / 45, 0.3, 1.45),
        n1 = fanSpeed(q.e),
        g = (sz / (1 + (d / 75) ** 1.32)) * (1 + 2.6 * clamp((0.58 - n1) / 0.34, 0, 1));
      /* idling engines are lifted so a busy apron can be heard */ L.push([
        g * (0.05 + n1 ** 3),
        f,
        d,
        own,
        q,
        g,
        T.L,
      ]);
    }
    L.sort((a, b) => b[0] - a[0]);
    const top = L.filter((q) => q[0] > 0.00005).slice(0, this.jets.length),
      used = new Set();
    for (const j of this.jets) {
      const k = top.findIndex((q) => q[1] === j.id);
      if (k >= 0) used.add(j);
      else j.id = null;
    }
    for (const [, f, d, own, q, g, len] of top) {
      let j = this.jets.find((v) => v.id === f),
        k = 0.08;
      if (!j) {
        j = this.jets.find((v) => v.id === null && !used.has(v));
        if (!j) continue;
        j.id = f;
        used.add(j);
        k = 0.02;
      }
      const dx = q.x - px,
        dy = q.y + 3 - py,
        dz = q.z - pz,
        D = Math.hypot(dx, dy, dz) || 1,
        vr = own ? 0 : ((q.vx - cv.x) * dx + (q.vy - cv.y) * dy + (q.vz - cv.z) * dz) / D;
      this.es.set(
        j,
        engineOf(f.type, len),
        {
          level: g * (inside ? 0.45 : 1) * 0.55,
          eng: q.e,
          th: Math.acos(clamp(-(dx * Math.sin(q.h) - dz * Math.cos(q.h)) / D, -1, 1)),
          d,
          dop: clamp(C / (C + vr), 0.6, 1.8),
          pan: own ? 0 : clamp(((dx * e[0] + dy * e[1] + dz * e[2]) / D) * 0.85, -1, 1),
          inside,
          own,
          hs: q.agl + 2.5,
          hl: Math.max(1.6, agl),
          v: q.v,
          air: q.a,
          dirty: q.f,
          rev: q.r,
        },
        t,
        k,
      );
    }
    for (const j of this.jets) if (j.id === null) S(j.out.gain, 0, 0.1);
    const v = pl.mode === 'drive' ? pl.veh : null,
      c = this.car;
    if (v) {
      const big = v.d.len > 6,
        f = (big ? 24 : 34) + v.rpm * (big ? 95 : 200);
      S(c.a.frequency, f, 0.04);
      S(c.b.frequency, f / 2, 0.04);
      S(c.c.frequency, f * 1.503, 0.04);
      S(c.lp.frequency, (inside ? 260 : 420) + v.rpm * (inside ? 700 : 1700) * (0.4 + 0.6 * v.thr));
      S(c.out.gain, (0.1 + 0.2 * v.rpm * (0.45 + 0.55 * v.thr)) * (inside ? 0.75 : 1));
      const s = Math.abs(v.u);
      S(c.road.gain, Math.min(0.35, s * s * 0.00038 + s * 0.002) * (v.paved ? 1 : 1.9));
      S(c.rf.frequency, (v.paved ? 320 : 200) + s * 14);
      S(c.skid.gain, v.air || !v.paved ? 0 : clamp((v.slip - 0.8) * 0.2, 0, 0.22), 0.05);
      S(c.sk.frequency, 780 + s * 6);
    } else {
      S(c.out.gain, 0);
      S(c.road.gain, 0);
      S(c.skid.gain, 0);
    }
    let hv = null,
      hd = 1e9;
    for (const q of pl.vehicles)
      if (q.kind === 'heli' && q.nr > 0.02) {
        const d = Math.hypot(q.pos.x - px, q.pos.y - py, q.pos.z - pz);
        if (d < hd) {
          hd = d;
          hv = q;
        }
      }
    const h = this.heli;
    if (hv) {
      S(h.lfo.frequency, 2 + hv.nr * 24.5);
      S(
        h.out.gain,
        (hv.nr * (0.5 + 0.55 * hv.trq) * (inside && pl.veh === hv ? 0.5 : 1)) / (1 + Math.max(0, hd - 14) / 60),
      );
      S(h.lp.frequency, inside && pl.veh === hv ? 750 : 3200 * Math.exp(-hd / 900));
      S(h.t1.frequency, 300 + 1250 * hv.nr + hv.trq * 60);
      S(h.t2.frequency, 460 + 1840 * hv.nr + hv.trq * 90);
    } else S(h.out.gain, 0);
    // the F/A-18: heard from where the camera is, with the afterburner as a much deeper, louder, crackling exhaust
    const j = pl.vehicles.find((q) => q.kind === 'jet'),
      o = this.own;
    if (j && j.n1 > 0.02 && !(j.dead > 0)) {
      const mine = pl.mode === 'fly' && pl.veh === j,
        cab = mine && inside,
        chase = mine && pl.view !== 3,
        dx = j.pos.x - px,
        dy = j.pos.y + 2 - py,
        dz = j.pos.z - pz,
        D = Math.max(6, Math.hypot(dx, dy, dz)),
        vr = chase ? 0 : ((j.vel.x - cv.x) * dx + (j.vel.y - cv.y) * dy + (j.vel.z - cv.z) * dz) / D,
        e0 = clamp(0.42 + ((j.n1 - 0.3) / 0.7) * 0.58, 0, 1),
        n = fanSpeed(e0),
        near = chase ? 34 : D,
        thx = Math.sin(j.hdg),
        thz = -Math.cos(j.hdg);
      this.es.set(
        o,
        engineOf('F18'),
        {
          level:
            (1 / (1 + (near / 95) ** 1.3)) *
            (cab ? 0.3 : 0.62) *
            (0.55 + 0.45 * n + 0.75 * j.ab) *
            (1 + 1.4 * clamp((0.5 - n) / 0.3, 0, 1)),
          eng: e0,
          th: Math.acos(clamp(-(dx * thx + dz * thz) / D, -1, 1)),
          d: near,
          dop: clamp(C / (C + vr), 0.6, 1.9),
          pan: chase ? 0 : clamp(((dx * e[0] + dy * e[1] + dz * e[2]) / D) * 0.85, -1, 1),
          inside: cab,
          own: chase,
          hs: j.agl + 2.5,
          hl: Math.max(1.6, agl),
          v: Math.min(110, j.V * 0.42),
          air: j.V > 30,
          dirty: j.gearP,
        },
        t,
      );
      const b = j.ab;
      S(o.rG.gain, (2.5 * n ** 4 + 0.07) * (chase ? 0.55 : 0.8) * (1 + 1.5 * b));
      S(o.rP.frequency, 96 - 34 * b);
      S(o.cG.gain, (cab ? 0.12 : 0.4) * clamp((n - 0.8) / 0.18, 0, 1) * (1 + 2.2 * b));
    } else S(o.out.gain, 0, 0.15);
    const sp = Math.hypot(cv.x, cv.z),
      a = this.amb,
      wd = (wx.wspd || 0) * 0.514;
    const gust = 0.75 + 0.35 * Math.sin(t * 0.31) + 0.25 * Math.sin(t * 0.83 + 1);
    S(
      a.wind.gain,
      inside
        ? 0.02
        : clamp(
            wd * 0.008 * gust +
              agl * 0.00025 +
              (pl.mode === 'fly' ? (pl.veh.kind === 'jet' ? Math.min(0.1, sp * 0.0009) : sp * 0.003) : 0),
            0,
            0.32,
          ),
      0.4,
    );
    S(a.wf.frequency, 240 + wd * 22 * gust + sp * 6, 0.4);
    S(a.rain.gain, wx.rain * (inside ? 0.05 : 0.12));
    const day = clamp((sky.el + 2) / 8, 0, 1) * clamp((wx.temp - 21) / 7, 0, 1) * (1 - wx.rain);
    S(a.cic.gain, inside ? 0 : day * 0.02 * (this.leafy || 0) * (0.6 + 0.4 * Math.sin(t * 0.37)), 0.5);
    S(a.city.gain, inside ? 0.01 : 0.05 * Math.exp(-agl / 500), 0.5);
    S(a.apu.gain, inside ? 0 : (this.apron || 0) * 0.016, 0.5);
  }
}
