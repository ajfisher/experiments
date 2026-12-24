// Delayed playback of live reports. Aircraft are drawn a little behind real time, so the reports on both sides of
// the drawn moment are known: positions are interpolated, never guessed. No DOM or three.js here, so it runs in Node.
//   air:    local weighted quadratic fit through positions and velocities (absorbs timestamp jitter, no kinks)
//   ground: reports are matched to the real taxiway and stand centrelines (Viterbi), then the aircraft is steered along
//           that route by its nose wheel with the main gear trailing, so the wheels never slip sideways.
export const wrap = (a) => {
  a = (a + Math.PI) % (2 * Math.PI);
  return a < 0 ? a + Math.PI : a - Math.PI;
};
const D2R = Math.PI / 180,
  KT = 0.514444,
  FT = 0.3048,
  hyp = Math.hypot,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ------------------------------------------------------------------ taxi route graph
export class TaxiGraph {
  constructor(air) {
    this.N = [];
    this.E = [];
    this.cell = 40;
    this.grid = new Map();
    const ids = new Map();
    const node = (x, z) => {
      const k = Math.round(x * 20) + ',' + Math.round(z * 20);
      let i = ids.get(k);
      if (i === undefined) {
        ids.set(k, (i = this.N.length));
        this.N.push({ x, z, e: [] });
      }
      return i;
    };
    const taxi = air.taxi.map((t) => t.p),
      lines = [...taxi, ...air.lead];
    // runways: insert a node wherever a taxiway line touches the centreline
    for (const r of air.runways) {
      const [ax, az] = r.a,
        [bx, bz] = r.b,
        L = hyp(bx - ax, bz - az),
        ux = (bx - ax) / L,
        uz = (bz - az) / L,
        on = [
          [0, ax, az],
          [L, bx, bz],
        ];
      for (const p of taxi)
        for (const [x, z] of p) {
          const s = (x - ax) * ux + (z - az) * uz,
            d = Math.abs((x - ax) * -uz + (z - az) * ux);
          if (d < 1.5 && s > 0 && s < L) on.push([s, x, z]);
        }
      on.sort((a, b) => a[0] - b[0]);
      lines.push(on.map((o) => [o[1], o[2]]));
    }
    const seen = new Set();
    for (const p of lines)
      for (let i = 1; i < p.length; i++) {
        const a = node(...p[i - 1]),
          b = node(...p[i]);
        if (a === b) continue;
        const k = a < b ? a + '_' + b : b + '_' + a;
        if (seen.has(k)) continue;
        seen.add(k);
        this.edge(a, b);
      }
    // join loose ends to a line they nearly touch
    for (let i = 0; i < this.N.length; i++) {
      const n = this.N[i];
      if (n.e.length !== 1) continue;
      let b = null;
      for (const c of this.near(n.x, n.z, 4)) if (c.e !== n.e[0] && (!b || c.d < b.d)) b = c;
      if (!b) continue;
      const E = this.E[b.e],
        to = b.s < 0.5 ? E.a : b.s > E.L - 0.5 ? E.b : this.split(b.e, b.x, b.z);
      if (to !== i && b.d > 0.05) this.edge(i, to);
    }
  }
  edge(a, b) {
    const p = this.N[a],
      q = this.N[b],
      L = hyp(q.x - p.x, q.z - p.z),
      i = this.E.length;
    if (L < 1e-3) return -1;
    this.E.push({ a, b, L, ux: (q.x - p.x) / L, uz: (q.z - p.z) / L });
    p.e.push(i);
    q.e.push(i);
    this.index(i);
    return i;
  }
  index(i) {
    const E = this.E[i],
      p = this.N[E.a],
      c = this.cell,
      put = new Set();
    for (let s = 0; ; s = Math.min(E.L, s + c / 2)) {
      const k = Math.floor((p.x + E.ux * s) / c) + ',' + Math.floor((p.z + E.uz * s) / c);
      if (!put.has(k)) {
        put.add(k);
        (this.grid.get(k) || this.grid.set(k, []).get(k)).push(i);
      }
      if (s >= E.L) break;
    }
  }
  split(i, x, z) {
    const E = this.E[i],
      n = this.N.length,
      old = E.b;
    this.N.push({ x, z, e: [i] });
    const p = this.N[E.a],
      L = hyp(x - p.x, z - p.z);
    E.b = n;
    E.L = L;
    E.ux = (x - p.x) / L;
    E.uz = (z - p.z) / L;
    const q = this.N[old];
    q.e.splice(q.e.indexOf(i), 1);
    this.edge(n, old);
    return n;
  }
  near(x, z, r) {
    const c = this.cell,
      X = Math.floor(x / c),
      Z = Math.floor(z / c),
      out = [],
      got = new Set();
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++)
        for (const e of this.grid.get(X + i + ',' + (Z + j)) || []) {
          if (got.has(e)) continue;
          got.add(e);
          const E = this.E[e],
            p = this.N[E.a],
            s = clamp((x - p.x) * E.ux + (z - p.z) * E.uz, 0, E.L),
            px = p.x + E.ux * s,
            pz = p.z + E.uz * s,
            d = hyp(px - x, pz - z);
          if (d <= r) out.push({ e, s, x: px, z: pz, d });
        }
    return out;
  }
  // shortest routes from one directed position to several others; a state is edge * 2 + (0: a to b, 1: b to a)
  routes(c, targets, lim) {
    const out = new Array(targets.length).fill(null),
      by = new Map();
    targets.forEach((t, i) => {
      if (t.e >= 0) {
        const k = t.e * 2 + t.d1;
        (by.get(k) || by.set(k, []).get(k)).push(i);
      }
    });
    const S0 = c.e * 2 + c.d1,
      from = (st, s) => (st & 1 ? this.E[st >> 1].L - s : s),
      here = from(S0, c.s);
    for (const i of by.get(S0) || []) {
      const d = from(S0, targets[i].s) - here;
      if (d >= 0) out[i] = { len: d, cost: d, via: [] };
      else if (d > -12) out[i] = { len: 0, cost: -d * 2, via: [], stay: 1 };
    }
    const best = new Map(),
      prev = new Map(),
      q = [[this.E[c.e].L - here, S0, this.E[c.e].L - here]];
    let left = by.size * 3,
      guard = 0;
    while (q.length && guard++ < 1500) {
      let m = 0;
      for (let i = 1; i < q.length; i++) if (q[i][0] < q[m][0]) m = i;
      const [co, st, len] = q[m];
      q[m] = q[q.length - 1];
      q.pop();
      if (len > lim) continue;
      const E = this.E[st >> 1],
        n = st & 1 ? E.a : E.b,
        sx = st & 1 ? -E.ux : E.ux,
        sz = st & 1 ? -E.uz : E.uz;
      for (const f of this.N[n].e) {
        if (f === st >> 1) continue;
        const F = this.E[f],
          d1 = F.a === n ? 0 : 1,
          cs = (d1 ? -F.ux : F.ux) * sx + (d1 ? -F.uz : F.uz) * sz;
        if (cs < 0.35) continue;
        const s2 = f * 2 + d1,
          an = Math.acos(Math.min(1, cs)),
          c2 = co + an * an * 14;
        if (best.has(s2) && best.get(s2) <= c2) continue;
        best.set(s2, c2);
        prev.set(s2, st);
        for (const i of by.get(s2) || []) {
          const k = from(s2, targets[i].s);
          if (len + k > lim) continue;
          if (!out[i] || c2 + k < out[i].cost) {
            const via = [];
            let w = s2;
            for (let g = 0; w !== S0 && g < 400; g++) {
              via.push(w);
              w = prev.get(w);
            }
            out[i] = { len: len + k, cost: c2 + k, via: via.reverse() };
            if (--left < 0) guard = 1e9;
          }
        }
        q.push([c2 + F.L, s2, len + F.L]);
      }
    }
    return out;
  }
  enter(st) {
    const E = this.E[st >> 1];
    return this.N[st & 1 ? E.b : E.a];
  }
}

// ------------------------------------------------------------------ local quadratic fit
// obs: [t, value, rate, t2?]; returns [value, rate, acceleration] at time t. Weights fade to zero at the window edge,
// so a report arriving far ahead of the drawn moment never disturbs what is on screen.
export function fit(obs, t, h, ss, sv, sa) {
  let a00 = 1e-9,
    a01 = 0,
    a02 = 0,
    a11 = 1e-9,
    a12 = 0,
    a22 = 1 / (sa * sa),
    b0 = 0,
    b1 = 0,
    b2 = 0;
  const ws = 1 / (ss * ss),
    wv = 1 / (sv * sv);
  for (const o of obs) {
    const d = o[3] !== undefined ? clamp(t, o[0], o[3]) - t : o[0] - t,
      u = Math.abs(d) / h;
    if (u >= 1) continue;
    const w = (1 - u * u * u) ** 3,
      q = (d * d) / 2;
    a00 += w * ws;
    a01 += w * ws * d;
    a02 += w * ws * q;
    a11 += w * (ws * d * d + wv);
    a12 += w * (ws * d * q + wv * d);
    a22 += w * (ws * q * q + wv * d * d);
    b0 += w * ws * o[1];
    b1 += w * (ws * d * o[1] + wv * o[2]);
    b2 += w * (ws * q * o[1] + wv * d * o[2]);
  }
  const c00 = a11 * a22 - a12 * a12,
    c01 = a02 * a12 - a01 * a22,
    c02 = a01 * a12 - a02 * a11,
    D = a00 * c00 + a01 * c01 + a02 * c02;
  if (!(Math.abs(D) > 1e-18)) return null;
  const c11 = a00 * a22 - a02 * a02,
    c12 = a01 * a02 - a00 * a12,
    c22 = a00 * a11 - a01 * a01;
  return [
    (c00 * b0 + c01 * b1 + c02 * b2) / D,
    (c01 * b0 + c11 * b1 + c12 * b2) / D,
    (c02 * b0 + c12 * b1 + c22 * b2) / D,
  ];
}
// window half-width: always reaches the neighbouring reports, however sparse, and varies continuously in time
const widths = (T, lo, hi) => {
  const H = T.map((o, i) =>
    clamp(
      1.35 *
        Math.max(i ? o[0] - (T[i - 1][3] ?? T[i - 1][0]) : 0, i < T.length - 1 ? T[i + 1][0] - (o[3] ?? o[0]) : 0),
      lo,
      hi,
    ),
  );
  for (let i = 1; i < H.length; i++) H[i] = Math.max(H[i], H[i - 1] - 0.8 * (T[i][0] - T[i - 1][0]));
  for (let i = H.length - 2; i >= 0; i--) H[i] = Math.max(H[i], H[i + 1] - 0.8 * (T[i + 1][0] - T[i][0]));
  return H;
};
const widthAt = (T, H, t) => {
  let i = 0;
  while (i < T.length - 1 && T[i + 1][0] <= t) i++;
  if (i === T.length - 1) return H[i];
  const a = T[i][3] ?? T[i][0],
    b = T[i + 1][0];
  return H[i] + (H[i + 1] - H[i]) * clamp((t - a) / Math.max(0.01, b - a), 0, 1);
};

const med = (B) => [...B].sort((a, b) => a - b)[B.length >> 1];

// ------------------------------------------------------------------ one aircraft
export class Track {
  // env: { graph, ground(x, z), stand(x, z), toWorld(lon, lat), qnh() }
  constructor(env, veh) {
    this.env = env;
    this.veh = veh;
    this.S = [];
    this.C = [];
    this.legs = [];
    this.ver = 0;
    this.bad = 0;
    this.air = null;
  }
  get last() {
    return this.S[this.S.length - 1];
  }
  add(a) {
    const l = this.last;
    if (l && a.t <= l.t2 + 40) return false;
    const [x, z] = this.env.toWorld(a.lon, a.lat),
      gs = (a.gs ?? 0) * KT;
    let g = a.gnd ? 1 : 0;
    if (!g && l && l.g && !l.run && a.t - l.t2 < 20000 && gs < l.gs + 1 && (a.vr ?? 0) < 300) g = 1; // a stray airborne flag during the landing roll
    // Transponders switch to "airborne" by speed, at about 80-95 kt, long before the wheels leave the ground. It is still rolling until it climbs.
    let run = null;
    const pa = a.alt === null || a.alt === undefined ? null : a.alt * FT,
      gy = this.env.ground(x, z);
    if (
      !g &&
      l &&
      l.g &&
      pa !== null &&
      gs > 40 * KT &&
      l.gs > 30 * KT &&
      a.t - l.t2 < 15000 &&
      (a.vr ?? 0) < 400 &&
      pa + this.qfe() - gy < 90
    ) {
      const B = l.run || [];
      if (!B.length || pa < med(B) + 15) {
        g = 1;
        run = [...B, pa];
      }
    }
    if (l) {
      const dt = (a.t - l.t2) / 1000,
        d = hyp(x - l.x, z - l.z);
      if (d < 0.01 && gs > 1.6 && dt < 15) return false;
      /* a repeat of an old position */ if (
        d >
        Math.min((Math.max(gs, l.gs) * 1.6 + 6) * dt, 3000 + gs * dt * 2) + 80
      ) {
        const B = this.odd;
        this.odd = { x, z, t: a.t };
        this.bad = B && hyp(x - B.x, z - B.z) < ((gs * 1.6 + 6) * (a.t - B.t)) / 1000 + 40 ? this.bad + 1 : 1;
        if (this.bad < 5) return false;
        /* a wild position: believed only if it persists */ this.S = [];
        this.C = [];
        this.legs = [];
      }
    }
    this.bad = 0;
    this.odd = null;
    let trk = a.trk ?? null;
    if (g && a.hdg !== null && a.hdg !== undefined) trk = a.hdg;
    /* on the ground the broadcast track goes stale; the heading field is the live one */ trk =
      trk === null ? null : trk * D2R;
    let h = a.hdg !== null && a.hdg !== undefined ? a.hdg * D2R : null;
    const still = g && gs < 0.45;
    if (still && this.S.length && l.still && l.g && hyp(x - l.x, z - l.z) < 70) {
      // standing still: positions beside a terminal wander by tens of metres, the aircraft does not
      l.t2 = a.t;
      l.a = a;
      if (h !== null) l.h = h;
      l.n = Math.min(40, (l.n || 1) + 1);
      l.ax = (l.ax ?? l.x) + (x - (l.ax ?? l.x)) / l.n;
      l.az = (l.az ?? l.z) + (z - (l.az ?? l.z)) / l.n;
      if (l.n > 5 && hyp(l.ax - l.x, l.az - l.z) > 7) {
        l.x = l.ax;
        l.z = l.az;
        const c = this.C.pop();
        this.air = null;
        if (c) this.match(l, this.C.length ? this.C[this.C.length - 1].s : null);
      } else this.obsG();
      return true;
    }
    const s = { t: a.t, t2: a.t, x, z, g, gs, trk, h, still, a, y: null, vs: ((a.vr ?? 0) * FT) / 60 };
    if (run) {
      s.run = run;
      this.zero = { v: gy - med(run), t: a.t };
      if (run.length === 3) this.cal(this.zero.v, a.t);
    } // on the runway its height is known exactly, which calibrates the altimeter for the climb
    if (g) {
      s.y = this.env.ground(x, z);
      s.vs = 0;
    } else if (a.alt !== null && a.alt !== undefined) {
      const Z = this.zero,
        w = Z ? clamp((a.t - Z.t - 120000) / 300000, 0, 1) : 1;
      s.y = pa + this.qfe() * w + (Z ? Z.v * (1 - w) : 0);
    } else if (a.geo !== null && a.geo !== undefined) s.y = a.geo * FT - 22.5;
    else s.y = l?.y ?? 300;
    if (g && l && !l.g && gs > 30 * KT) this.touchdown();
    const pv = this.last;
    this.S.push(s);
    this.air = null;
    if (g) this.match(s, pv);
    return true;
  }
  // metres to add to pressure altitude: from the airport pressure report, or better, from aircraft just measured on the runway
  qfe() {
    const c = this.env.cal,
      q = (this.env.qnh() - 1013.25) * 27.3 * FT,
      t = this.last?.t2 ?? 0;
    return c ? q + c.d * clamp(1.5 - Math.abs(t - c.t) / 1.2e6, 0, 1) : q;
  }
  cal(v, t) {
    const d = clamp(v - (this.env.qnh() - 1013.25) * 27.3 * FT, -30, 30),
      c = this.env.cal;
    this.env.cal = { d: c ? c.d + (d - c.d) * 0.4 : d * 0.8, t };
  }
  // The same switch comes late after landing: level, slowing reports just before the first "on ground" one were already on the runway.
  touchdown() {
    const S = this.S,
      b = this.last.a.alt;
    let i = S.length;
    if (b === null || b === undefined) return;
    if (this.last.gs > 40 * KT && this.last.y - this.env.ground(this.last.x, this.last.z) < 60)
      this.cal(this.env.ground(this.last.x, this.last.z) - b * FT, this.last.t);
    while (
      i > 1 &&
      !S[i - 1].g &&
      this.last.t - S[i - 1].t < 25000 &&
      S[i - 1].a.alt !== null &&
      Math.abs(S[i - 1].a.alt - b) <= 25 &&
      Math.abs(S[i - 1].a.vr ?? 0) <= 130 &&
      S[i - 1].y - this.env.ground(S[i - 1].x, S[i - 1].z) < 90
    )
      i--;
    for (; i < S.length; i++) {
      const s = S[i];
      s.g = 1;
      s.y = this.env.ground(s.x, s.z);
      s.vs = 0;
      this.match(s, S[i - 1]);
    }
  }
  prune(t) {
    const S = this.S;
    let n = 0;
    while (n < S.length - 3 && S[n + 2].t2 < t - 50000) n++;
    if (n) {
      const cut = S[n].t;
      S.splice(0, n);
      this.air = null;
      while (this.C.length > 1 && this.C[0].s.t < cut) this.C.shift();
      if (this.C.length && this.C[0].s.g) this.C[0].list.forEach((c) => (c.b = null));
    }
  }
  // ---- map matching
  match(s, l) {
    const G = this.env.graph,
      list = [];
    if (s.still && s.h === null && s.trk === null) s.st = this.env.stand(s.x, s.z)?.h ?? null;
    else if (s.gs < 1.5) {
      const q = this.env.stand(s.x, s.z);
      if (q && Math.abs(wrap(q.h - (s.h ?? s.trk))) < 0.6) s.st = q.h;
    }
    const dir = s.st ?? s.h ?? s.trk;
    if (G && !this.veh) {
      const c = G.near(s.x, s.z, 24)
        .sort((a, b) => a.d - b.d)
        .slice(0, 9);
      for (const k of c)
        for (const d1 of [0, 1]) {
          const E = G.E[k.e],
            hd = Math.atan2(d1 ? -E.ux : E.ux, d1 ? E.uz : -E.uz);
          let co = (k.d * k.d) / 50;
          if (dir !== null && dir !== undefined) {
            const an = Math.abs(wrap(hd - dir)),
              m = Math.min(an, Math.PI - an);
            co += Math.min(8, (m * m) / 0.22) + (an > 1.6 ? 1.2 : 0);
          }
          list.push({ ...k, d1, em: co, hd });
        }
    }
    list.push({ e: -1, x: s.x, z: s.z, em: this.veh ? 0 : s.gs < 2.5 ? 3 : 6, hd: dir ?? 0 });
    const P = this.C[this.C.length - 1],
      cont = P && l && l.g && P.s === l && s.t - l.t2 < 90000;
    if (!cont) this.C = [];
    for (const c of list) {
      c.v = cont ? Infinity : c.em;
      c.b = null;
    }
    if (cont) {
      const dO = hyp(s.x - l.x, s.z - l.z),
        lim = dO * 1.7 + 70,
        dE = (((s.gs + l.gs) / 2) * (s.t - l.t2)) / 1000,
        lo = Math.min(...P.list.map((c) => c.v));
      for (const f of P.list) {
        if (f.v > lo + 18) continue;
        const flips = f.e < 0 ? [f] : [f, { ...f, d1: 1 - f.d1, fl: 1 }];
        list.forEach((c) => {
          if (f.e < 0 || c.e < 0) {
            const d = hyp(c.x - f.x, c.z - f.z),
              v = f.v + c.em + (f.e < 0 && c.e < 0 ? 0 : 3.5) + Math.abs(d - dO) / 8;
            if (v < c.v) {
              c.v = v;
              c.b = { c: f, r: { len: d, via: [] } };
            }
          }
        });
        for (const q of flips)
          if (q.e >= 0) {
            const R = G.routes(q, list, lim);
            R.forEach((r, i) => {
              if (!r) return;
              const c = list[i],
                v =
                  f.v +
                  c.em +
                  (q.fl ? 3.5 : 0) +
                  (Math.abs(r.len - dO) + (r.cost - r.len) * 0.5) / 7 +
                  Math.abs(r.len - dE) / 25;
              if (v < c.v) {
                c.v = v;
                c.b = { c: f, r, fl: q.fl };
              }
            });
          }
      }
      const m = Math.min(...list.map((c) => c.v));
      for (const c of list) c.v -= m;
    }
    this.C.push({ s, list });
    this.build();
  }
  build() {
    const G = this.env.graph,
      n = this.C.length;
    let c = this.C[n - 1].list.reduce((a, b) => (b.v < a.v ? b : a));
    const seq = [];
    for (let i = n - 1; i >= 0; i--) {
      seq.push({ s: this.C[i].s, c, b: c.b });
      if (!c.b) break;
      c = c.b.c;
    }
    seq.reverse();
    const legs = [];
    let L = null;
    const open = (q, x, z) => {
        L = { pts: [[x, z]], obs: [], ss: [], votes: 0 };
        legs.push(L);
        note(q);
      },
      len = () => {
        let d = 0;
        for (let i = 1; i < L.pts.length; i++)
          d += hyp(L.pts[i][0] - L.pts[i - 1][0], L.pts[i][1] - L.pts[i - 1][1]);
        return d;
      },
      note = (q) => {
        L.ss.push([q.s, len()]);
      };
    const push = (x, z) => {
        const p = L.pts[L.pts.length - 1];
        if (hyp(p[0] - x, p[1] - z) > 0.05) L.pts.push([x, z]);
      },
      dirOf = () => {
        const P = L.pts,
          k = P.length - 1;
        return k ? Math.atan2(P[k][0] - P[k - 1][0], -(P[k][1] - P[k - 1][1])) : null;
      };
    seq.forEach((q, i) => {
      if (!i) {
        open(q, q.c.x, q.c.z);
        return;
      }
      const b = q.b,
        pe = L.pts[L.pts.length - 1];
      if (b.fl) open(seq[i - 1], pe[0], pe[1]);
      if (q.c.e < 0 || b.c.e < 0) {
        const d = hyp(q.c.x - pe[0], q.c.z - pe[1]);
        if (d > (this.veh ? 1 : 2.5)) {
          const h1 = Math.atan2(q.c.x - pe[0], -(q.c.z - pe[1])),
            h0 = dirOf();
          if (h0 !== null && Math.abs(wrap(h1 - h0)) > 2.2) open(seq[i - 1], pe[0], pe[1]);
          push(q.c.x, q.c.z);
        }
      } else {
        for (const st of b.r.via) {
          const p = G.enter(st);
          push(p.x, p.z);
        }
        const h = q.c.hd,
          e = L.pts[L.pts.length - 1];
        if ((q.c.x - e[0]) * Math.sin(h) - (q.c.z - e[1]) * Math.cos(h) > 0.05) push(q.c.x, q.c.z);
      }
      note(q);
    });
    for (const k of legs) {
      const P = k.pts;
      k.cum = [0];
      for (let i = 1; i < P.length; i++)
        k.cum.push(k.cum[i - 1] + hyp(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      k.len = k.cum[P.length - 1];
      const s0 = k.ss[0][0],
        hs = s0.st ?? s0.h ?? s0.trk ?? s0.st ?? 0;
      if (k.len < 3) {
        k.one = 1;
        k.d0 = k.d1 = [Math.sin(hs), -Math.cos(hs)];
        k.rev = false;
        if (k.len) {
          k.pts = [P[P.length - 1]];
          k.cum = [0];
          k.len = 0;
          k.ss.forEach((o) => (o[1] = 0));
        }
      } else {
        const m = P.length - 1,
          u = (a, b) => {
            const d = hyp(b[0] - a[0], b[1] - a[1]);
            return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
          };
        k.d0 = u(P[0], P[1]);
        k.d1 = u(P[m - 1], P[m]);
        let v = 0;
        for (const [s, d] of k.ss) {
          const hh = s.h ?? s.trk;
          if (hh === null || s.gs < 0.6) continue;
          const p = this.at(k, d - 2),
            q = this.at(k, d + 2);
          v += (q[0] - p[0]) * Math.sin(hh) - (q[1] - p[1]) * Math.cos(hh);
        }
        const sf = s0.st;
        k.rev =
          sf !== undefined && sf !== null && s0.still
            ? ((e) => (e[0] - P[0][0]) * Math.sin(sf) - (e[1] - P[0][1]) * Math.cos(sf) < -1)(
                this.at(k, Math.min(k.len, 14)),
              )
            : v < 0;
        if (k.rev && (k.ss.some((o) => o[0].gs > 4.5) || !k.ss.some((o) => this.env.stand(o[0].x, o[0].z, 140))))
          k.rev = false; /* only a pushback goes backwards */
      }
    }
    this.legs = legs;
    this.ver++;
    this.obsG();
  }
  obsG() {
    for (const [i, k] of this.legs.entries()) {
      k.obs = k.ss.map(([s, d], j) => [
        s.t / 1000,
        d,
        (j === k.ss.length - 1 && i < this.legs.length - 1) || (j === 0 && i) ? 0 : k.one ? 0 : s.gs,
        s.t2 / 1000,
      ]);
      k.H = widths(k.obs, 7, 45);
      k.t0 = i ? k.ss[0][0].t2 : k.ss[0][0].t;
      const j = i ? -1 : this.S.indexOf(k.ss[0][0]);
      k.pre = j > 0 && !this.S[j - 1].g;
    }
  }
  at(k, s) {
    const P = k.pts,
      C = k.cum,
      n = P.length - 1;
    if (s <= 0) return [P[0][0] + k.d0[0] * s, P[0][1] + k.d0[1] * s];
    if (s >= k.len) return [P[n][0] + k.d1[0] * (s - k.len), P[n][1] + k.d1[1] * (s - k.len)];
    let a = 0,
      b = n;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (C[m] <= s) a = m;
      else b = m;
    }
    const f = (s - C[a]) / (C[b] - C[a] || 1);
    return [P[a][0] + (P[b][0] - P[a][0]) * f, P[a][1] + (P[b][1] - P[a][1]) * f];
  }
  // box-filtered path point: rounds the corners between centreline vertices
  soft(k, s, w) {
    let x = 0,
      z = 0;
    for (let i = -3; i <= 3; i++) {
      const p = this.at(k, s + (i * w) / 3);
      x += p[0];
      z += p[1];
    }
    return [x / 7, z / 7];
  }
  legAt(t) {
    let r = this.legs[0];
    for (const k of this.legs) if (k.t0 <= t) r = k;
    return r;
  }
  // ---- queries at playback time t (ms)
  sampleAt(t) {
    let r = this.S[0];
    for (const s of this.S) {
      if (s.t > t) break;
      r = s;
    }
    return r;
  }
  // reported nose heading at time t, or null when there is nothing trustworthy close by
  nose(t) {
    const S = this.S;
    let i = 0;
    while (i < S.length - 1 && S[i + 1].t <= t) i++;
    const a = S[i],
      b = S[i + 1],
      ha = this.psi(a);
    if (!b || !b.g || t <= a.t2) return t - a.t2 < 4000 ? ha : null;
    const hb = this.psi(b);
    if (ha === null || hb === null) return null;
    const d = wrap(hb - ha),
      G = b.t - a.t2,
      f = clamp((t - a.t2) / G, 0, 1);
    if (G > 9000 && Math.abs(d) > 0.5 && f * G > 3000 && (1 - f) * G > 3000) return null;
    return ha + d * f;
  }
  psi(s) {
    if (!s.g) return null;
    if (s.ps !== undefined) return s.ps;
    let h = s.st ?? s.h;
    if (h === null || h === undefined) {
      h = s.trk;
      if (h !== null && !this.env.stand(s.x, s.z, 160)) h = null;
    }
    return (s.ps = h ?? null);
  }
  // next report of the other kind (ground or air), used for rotation and flare
  nextFlip(t) {
    const c = this.sampleAt(t),
      S = this.S;
    for (let i = 1; i < S.length; i++) if (S[i].t > t && S[i].g !== c.g) return c.g ? this.off(i - 1) : S[i].t;
    return Infinity;
  }
  off(i) {
    const S = this.S;
    return S[i].t2 + Math.min(1500, (S[i + 1].t - S[i].t2) / 2);
  } // wheels leave the ground between the last ground report and the first airborne one
  // wheels-down (dir 1) or lift-off (dir -1) moment nearest to t, when the aircraft is in the air at t; it falls between two reports
  contact(t, dir) {
    const S = this.S;
    let i = 0;
    while (i < S.length - 1 && S[i + 1].t <= t) i++;
    if (S[i].g) return dir < 0 && S[i + 1] && !S[i + 1].g && t >= this.off(i) ? this.off(i) : null;
    if (dir > 0) {
      for (; i < S.length; i++) if (S[i].g) return S[i].t - Math.min(1500, (S[i].t - S[i - 1].t2) / 2);
    } else for (; i >= 0; i--) if (S[i].g) return this.off(i);
    return null;
  }
  // Barometric height is often some metres out, so near the runway it is eased onto the known moment of contact, with a flare.
  height(f, t) {
    const g = this.env.ground(f.x, f.z),
      td = this.contact(t, 1),
      lo = this.contact(t, -1),
      sm = (x) => x * x * (3 - 2 * x);
    if (td !== null && td - t < 28000) {
      const k = (td - t) / 1000,
        e = this.fly(td),
        w = sm(clamp((28 - k) / 16, 0, 1));
      if (e) {
        const h = Math.max(0, f.y - g + (g - e.y) * w);
        if (k < 6) {
          f.y = g + h * (1 - w + (w * Math.max(0, k)) / 12);
          f.vy = Math.min((f.vy * Math.max(0, k)) / 6, 0);
        } else f.y = g + h * (1 - (w * 3) / k);
      }
    } else if (lo !== null && t - lo < 22000) {
      const k = (t - lo) / 1000,
        e = this.fly(lo);
      if (e) f.y = Math.max(g, f.y + (g - e.y) * sm(clamp((22 - k) / 22, 0, 1)));
    }
    return f;
  }
  along(k, t) {
    const T = t / 1000,
      o = k.obs,
      a = o[0],
      b = o[o.length - 1];
    if (k.one) return [0, 0];
    const tc = clamp(T, a[0], b[3]),
      r = fit(o, tc, widthAt(o, k.H, tc), 3.5, 0.8, 0.9) || [a[1], 0];
    // long silence between two reports: a monotone cubic from one to the next, so distance and both speeds agree
    {
      let i = 0;
      while (i < o.length - 1 && o[i + 1][0] <= tc) i++;
      const p = o[i],
        q = o[i + 1];
      if (q && tc > p[3]) {
        const D = Math.max(0, q[1] - p[1]);
        let T0 = p[3],
          T1 = q[0];
        if (p[2] < 0.3 && q[2] > 0.5) T0 = Math.max(T0, T1 - Math.max(5, (D / q[2]) * 1.9));
        else if (q[2] < 0.3 && p[2] > 0.5) T1 = Math.min(T1, T0 + Math.max(5, (D / p[2]) * 1.9));
        /* it waited, then moved (or the reverse) rather than crawling throughout */ const G = T1 - T0,
          w = clamp((q[0] - p[3] - 5) / 6, 0, 1);
        if (w > 0) {
          const lim = (3 * D) / G,
            m0 = Math.min(p[2], lim),
            m1 = Math.min(q[2], lim),
            u = clamp((tc - T0) / G, 0, 1),
            u2 = u * u,
            u3 = u2 * u;
          const s = p[1] + (u3 - 2 * u2 + u) * G * m0 + (3 * u2 - 2 * u3) * D + (u3 - u2) * G * m1,
            v = (3 * u2 - 4 * u + 1) * m0 + ((6 * u - 6 * u2) * D) / G + (3 * u2 - 2 * u) * m1;
          r[0] += (s - r[0]) * w;
          r[1] += (v - r[1]) * w;
        }
      }
    }
    let v = Math.max(0, r[1]);
    if (T > tc) {
      const d = Math.min(T - tc, 5);
      return [r[0] + v * d * (1 - d / 10), T - tc > 5 ? 0 : v * (1 - d / 5)];
    }
    if (T < tc) return k.pre ? [r[0] + v * (T - tc), v] : [r[0], 0];
    return [r[0], v];
  }
  fly(t) {
    if (!this.air) {
      const mk = (f) =>
          this.S.map((s) => {
            const [p, v] = f(s);
            return [s.t / 1000, p, v, s.t2 > s.t ? s.t2 / 1000 : undefined];
          }),
        sn = (s) => Math.sin(s.trk ?? s.h ?? 0),
        cs = (s) => -Math.cos(s.trk ?? s.h ?? 0);
      this.air = {
        x: mk((s) => [s.x, s.gs * sn(s)]),
        z: mk((s) => [s.z, s.gs * cs(s)]),
        y: mk((s) => [s.y, s.vs]),
      };
      this.air.H = widths(this.air.x, 8, 60);
    }
    const A = this.air,
      T = t / 1000,
      o = A.x,
      tc = clamp(T, o[0][0], o[o.length - 1][3] ?? o[o.length - 1][0]),
      h = widthAt(o, A.H, tc),
      ml = this.last.a.mlat ? 4 : 1,
      x = fit(A.x, tc, h, 14 * ml, 1.6 * ml, 4),
      z = fit(A.z, tc, h, 14 * ml, 1.6 * ml, 4),
      y = fit(A.y, tc, h, 6, 1.1, 0.7),
      d = T - tc;
    if (!x || !z || !y) return null;
    return {
      x: x[0] + x[1] * d,
      z: z[0] + z[1] * d,
      y: y[0] + y[1] * clamp(d, -10, 10),
      vx: x[1],
      vz: z[1],
      vy: y[1],
      ax: d ? 0 : x[2],
      az: d ? 0 : z[2],
      ex: d,
    };
  }
}

// ------------------------------------------------------------------ pose integration
// q: { x, z, y, hdg, gs, vs, w } drawn state. geo: { n: nose gear ahead of origin, m: main gear behind origin, r: GPS antenna ahead of origin }
// Reports give the antenna's position, not the aircraft's centre: on an A380 it is some 30 m ahead of the main wheels, so it swings widely in turns.
export const antenna = (type, L) =>
  L *
  ({ DH8D: 0.25, DH8C: 0.25, DH8B: 0.25, SF34: 0.25, A388: 0.42, B738: 0.22, B38M: 0.22, B737: 0.22, B739: 0.22 }[
    type
  ] ?? 0.32); // ahead of the main gear, measured from turning aircraft
export function step(tr, q, t, dt, geo) {
  const s = tr.sampleAt(t);
  q.s = s;
  const down = s.g ? null : tr.contact(t, 1),
    up = !!s.g && tr.contact(t, -1) !== null,
    g = ((!!s.g && !up) || (down !== null && t >= down)) && tr.legs.length > 0;
  q.wait = t < tr.S[0].t - 200;
  if (!g) {
    let f = tr.fly(t);
    if (!f) return q;
    f = tr.height(f, t);
    const v = hyp(f.vx, f.vz);
    let th = v > 3 ? Math.atan2(f.vx, -f.vz) : (s.trk ?? s.h ?? q.hdg ?? 0);
    q.trk = th;
    const cr = s.h !== null && s.trk !== null && v > 20 ? clamp(wrap(s.h - s.trk), -0.35, 0.35) : 0;
    q.cr = q.on ? (q.cr || 0) + (cr - (q.cr || 0)) * (1 - Math.exp(-dt / 3)) : cr;
    th += q.cr;
    if (!q.on || q.mode !== 'air' || q.fver !== tr.last.t) {
      /* new data: absorb any change of the fitted path instead of jumping */ const f0 = q.on
        ? ((e) => (e ? tr.height(e, t - dt * 1000) : f))(tr.fly(t - dt * 1000))
        : f;
      const R = geo.r || 0,
        ax = q.on ? q.x + Math.sin(q.hdg) * R : 0,
        az = q.on ? q.z - Math.cos(q.hdg) * R : 0;
      q.ox = q.on ? ax - f0.x : 0;
      q.oy = q.on ? q.y - (q.mode === 'gnd' ? f : f0).y : 0;
      q.oz = q.on ? az - f0.z : 0;
      if (hyp(q.ox, q.oz) > 400) q.ox = q.oy = q.oz = 0;
      q.fver = tr.last.t;
    }
    const k = Math.exp(-dt / 2.2);
    q.ox *= k;
    q.oy *= k;
    q.oz *= k;
    q.rx = f.x + q.ox;
    q.rz = f.z + q.oz;
    q.y = f.y + q.oy;
    q.hdg = q.on ? q.hdg + clamp(wrap(th - q.hdg) * (1 - Math.exp(-dt / 0.45)), -dt, dt) : th;
    q.gs = v;
    q.vs = f.vy;
    q.w = v > 15 ? (f.vx * f.az - f.vz * f.ax) / (v * v) : 0;
    q.ex = f.ex;
    q.x = q.rx - Math.sin(q.hdg) * (geo.r || 0);
    q.z = q.rz + Math.cos(q.hdg) * (geo.r || 0);
    q.mode = 'air';
    q.on = 1;
    q.leg = null;
    return q;
  }
  const k = tr.legAt(t),
    n = geo.n,
    m = geo.m,
    r = geo.r || 0,
    wb = n + m,
    ant = r + m,
    [S, V] = tr.along(k, t),
    W = tr.veh
      ? 2.5
      : 5 + Math.max(0, V - 15) * 0.7 /* smooth over small kinks in the mapped centreline at speed */,
    lead = k.rev ? 0 : n - r,
    tgt = (S2) => tr.soft(k, S2 + lead, W),
    ps = tr.veh ? null : tr.nose(t);
  const place = (x, z) => {
    q.mx = x - Math.sin(q.hdg) * (k.rev ? ant : wb);
    q.mz = z + Math.cos(q.hdg) * (k.rev ? ant : wb);
  }; // main gear from the guided point (nose wheel forwards, antenna in reverse)
  if (!q.on) {
    const p = tgt(S),
      p2 = tr.soft(k, S + lead - 4, W);
    let h = k.one
      ? Math.atan2(k.d0[0], -k.d0[1])
      : Math.atan2(p[0] - p2[0], -(p[1] - p2[1])) + (k.rev ? Math.PI : 0);
    if (ps !== null && Math.abs(wrap(ps - h)) > 0.4) h = ps;
    q.hdg = h;
    q.gs = V;
    q.vs = 0;
    q.w = 0;
    q.S = S;
    q.fx = q.fz = 0;
    if (!k.rev && !k.one) {
      const c = tr.soft(k, S, W);
      q.mx = c[0] - Math.sin(h) * ant;
      q.mz = c[1] + Math.cos(h) * ant;
      q.fx = q.mx + Math.sin(h) * wb - p[0];
      q.fz = q.mz - Math.cos(h) * wb - p[1];
    } else place(...p);
  } else {
    let sn = Math.sin(q.hdg),
      cs = Math.cos(q.hdg);
    if (q.mode !== 'gnd') {
      q.mx = q.x - sn * m;
      q.mz = q.z + cs * m;
    }
    const gx = () => q.mx + Math.sin(q.hdg) * (k.rev ? ant : wb),
      gz = () => q.mz - Math.cos(q.hdg) * (k.rev ? ant : wb);
    if (q.leg !== k || q.mode !== 'gnd') {
      // route changed or refined: carry on from where the wheels are, and merge as it rolls
      const [S1] = tr.along(k, t - dt * 1000);
      q.S = S1;
      const p = tgt(S1);
      q.fx = gx() - p[0];
      q.fz = gz() - p[1];
      if (hyp(q.fx, q.fz) > 90 && q.mode === 'gnd') {
        q.on = 0;
        return step(tr, q, t, dt, geo);
      }
    }
    const er = S - q.S - V * dt,
      mx = V * 0.3 + (er > 1.2 ? 0.35 : 0);
    let ds = V * dt + clamp(er * 0.9, -mx, mx) * dt;
    if (ds < 0 || V < 0.12) ds = 0;
    q.S += ds;
    if (ds > 0) {
      const D = Math.max(tr.veh ? 6 : 14, 3 * hyp(q.fx, q.fz), V * 1.5),
        e = Math.exp(-ds / D),
        p = tgt(q.S);
      q.fx *= e;
      q.fz *= e;
      const nx = p[0] + q.fx,
        nz = p[1] + q.fz;
      if (k.rev) {
        let th = ps;
        if (th === null) {
          const b = tr.soft(k, q.S - 5, W),
            f = tr.soft(k, q.S + 5, W);
          th = Math.atan2(b[0] - f[0], -(b[1] - f[1]));
        }
        q.hdg += clamp(wrap(th - q.hdg) * (1 - Math.exp(-dt / 0.9)), -0.2 * dt, 0.2 * dt); // roll straight back along its own axis, drifting gently onto the reported positions
        const ox = q.mx - Math.sin(q.hdg) * ds,
          oz = q.mz + Math.cos(q.hdg) * ds;
        place(p[0], p[1]);
        const ex = q.mx - ox,
          ez = q.mz - oz,
          el = hyp(ex, ez) || 1,
          g = Math.min(1, ((0.12 + el * 0.012) * ds) / el);
        q.mx = ox + ex * g;
        q.mz = oz + ez * g;
        q.fx = gx() - p[0];
        q.fz = gz() - p[1];
      } else {
        const dx = nx - q.mx,
          dz = nz - q.mz,
          d = hyp(dx, dz) || 1,
          h1 = Math.atan2(dx, -dz),
          dh = wrap(h1 - q.hdg); // the main gear trails the nose wheel
        if (Math.abs(dh) < 0.5) {
          q.hdg = h1;
          q.mx = nx - (dx / d) * wb;
          q.mz = nz - (dz / d) * wb;
        } else {
          q.hdg += clamp(dh, -0.35 * dt, 0.35 * dt);
          place(nx, nz);
        }
        if (ps !== null) {
          const e2 = wrap(ps - q.hdg),
            o = Math.abs(e2) - 0.2;
          if (o > 0) {
            q.hdg += clamp(Math.sign(e2) * o * (1 - Math.exp(-dt / 1.1)), -0.25 * dt, 0.25 * dt);
            q.fx = gx() - p[0];
            q.fz = gz() - p[1];
          }
        }
      }
    }
    q.gs = dt > 0 ? q.gs + (ds / dt - q.gs) * (1 - Math.exp(-dt / 0.35)) : q.gs;
    if (q.gs < 0.03) q.gs = 0;
    q.vs = 0;
    q.w = 0;
  }
  q.px = q.mx + Math.sin(q.hdg) * wb;
  q.pz = q.mz - Math.cos(q.hdg) * wb;
  q.rx = q.mx + Math.sin(q.hdg) * ant;
  q.rz = q.mz - Math.cos(q.hdg) * ant;
  q.x = q.mx + Math.sin(q.hdg) * m;
  q.z = q.mz - Math.cos(q.hdg) * m;
  q.y = null;
  q.trk = q.hdg + (k.rev ? Math.PI : 0);
  q.rev = k.rev;
  q.mode = 'gnd';
  q.on = 1;
  q.leg = k;
  q.ex = 0;
  return q;
}
