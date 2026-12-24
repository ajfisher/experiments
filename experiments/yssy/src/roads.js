import * as THREE from 'three';
import { world, groundH, addDeck, addWall, patch, WP_V, LAMP, NOISE, G_U, Geo, std, sdf } from './world.js';
import { graphics, profile, sceneCells } from './graphics.js';
import { LAYER_BIG } from './engine.js';
// Road ribbons (lane markings in the shader), viaduct decks with parapets and piers, and lit tunnel boxes.
// Half width at each point: a wider road narrows over 24 m where it carries on as a narrower one.
const halfWidths = (r, L) => {
  const e = L[L.length - 1],
    [a, b] = r.tp || [0, 0];
  return L.map((l) => {
    let h = r.w / 2;
    if (a) h = Math.min(h, a / 2 + ((r.w - a) / 2) * Math.min(1, l / 24));
    if (b) h = Math.min(h, b / 2 + ((r.w - b) / 2) * Math.min(1, (e - l) / 24));
    return h;
  });
};
const CELL = 700;
// Build one spatial cell at a time. Only that cell's scratch arrays need
// to coexist with the finished typed buffers, even on the full road network.
function roadCells() {
  const cells = new Map();
  const cell = (x, z) => {
    const key = Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
    if (!cells.has(key)) cells.set(key, { roads: [], piers: [] });
    return cells.get(key);
  };
  for (const road of world.roads) {
    const mid = ((road.p.length / 3) >> 1) * 3;
    cell(road.p[mid], road.p[mid + 1]).roads.push(road);
  }
  const q = world.piers;
  for (let i = 0; i < q.length; i += 5) cell(q[i], q[i + 1]).piers.push(i);
  return cells.values();
}

function buildCell({ roads, piers }, g, deck, T) {
  for (const r of roads) {
    const n = r.p.length / 3;
    if (n < 2) continue;
    const hw = r.w / 2,
      P = (i) => [r.p[i * 3], r.p[i * 3 + 2], r.p[i * 3 + 1]];
    const jn = new Set();
    for (let i = 0; i < r.j.length; i += 2) jn.add(r.j[i]);
    const nw = r.nw && new Set(r.nw),
      ct = r.ct && new Map(),
      ALL = [[0, 1]],
      NONE = [],
      parts = (i, s) => {
        const k = i * 2 + (s > 0 ? 1 : 0);
        return nw?.has(k) ? NONE : ct?.get(k) || ALL;
      };
    if (ct)
      for (let i = 0; i < r.ct.length; i += 3)
        (ct.get(r.ct[i]) || ct.set(r.ct[i], []).get(r.ct[i])).push([r.ct[i + 1] / 1000, r.ct[i + 2] / 1000]);
    const lw = r.lw && new Map();
    if (lw)
      for (let i = 0; i < r.lw.length; i += 3)
        (lw.get(r.lw[i]) || lw.set(r.lw[i], []).get(r.lw[i])).push([r.lw[i + 1] / 1000, r.lw[i + 2] / 1000]);
    const upright = (i, s) => {
      const o = parts(i, s),
        l = lw?.get(i * 2 + (s > 0 ? 1 : 0));
      if (!l) return o;
      const q = [];
      for (const [a, b] of o) {
        let c = a;
        for (const [u, v] of l) {
          const x = Math.max(c, u),
            y = Math.min(b, v);
          if (y <= x) continue;
          if (x > c + 0.01) q.push([c, x]);
          q.push([x, y, 1]);
          c = y;
        }
        if (b > c + 0.01) q.push([c, b]);
      }
      return q;
    };
    const L = [0],
      X = [];
    for (let i = 0; i < n; i++) {
      const a = P(Math.max(0, i - 1)),
        b = P(Math.min(n - 1, i + 1)),
        l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      X.push([-(b[2] - a[2]) / l, (b[0] - a[0]) / l]);
      if (i) {
        const p = P(i - 1),
          q = P(i);
        L.push(L[i - 1] + Math.hypot(q[0] - p[0], q[2] - p[2]));
      }
    }
    let pg;
    if (r.pg) {
      pg = new Map();
      for (let i = 0; i < r.pg.length; i += 5)
        (pg.get(r.pg[i]) || pg.set(r.pg[i], []).get(r.pg[i])).push([
          r.pg[i + 1],
          r.pg[i + 2] / 1000,
          r.pg[i + 3] / 1000,
          r.pg[i + 4] / 100,
        ]);
    }
    const HW = halfWidths(r, L),
      lp = (p, q, t) => (t <= 0 ? p : t >= 1 ? q : p.map((v, k) => v + (q[k] - v) * t));
    let tuck;
    if (r.e) {
      tuck = new Map();
      for (let i = 0; i < r.e.length; i += 2) tuck.set(r.e[i], r.e[i + 1] / 100);
    }
    const jl = [...jn].map((i) => L[i]);
    const surface = !r.b && !r.t;
    const TH = r.c === 'service' && !r.a ? 3.5 : 5.4;
    const cls = r.a
      ? 2
      : /motorway|trunk/.test(r.c)
        ? 1
        : r.c === 'service'
          ? 3
          : /residential|living/.test(r.c)
            ? 4
            : 0;
    let pv;
    const elev = [];
    for (let i = 0; i < n; i++) {
      const p = P(i),
        hw = HW[i],
        [nx, nz] = X[i],
        gy = groundH(p[0], p[2]),
        up = p[1] - gy;
      elev.push(up);
      let jd = 99;
      for (const j of jl) jd = Math.min(jd, Math.abs(L[i] - j));
      const row = [];
      for (const s of [-1, 0, 1]) {
        const x = p[0] + nx * hw * s,
          z = p[2] + nz * hw * s;
        let y = p[1];
        const tk = tuck?.get(i * 3 + s + 1);
        if (tk !== undefined) y += tk;
        else if (surface && Math.abs(up) < 0.35) y = Math.min(Math.max(y, groundH(x, z)), y + hw * 0.035);
        row.push(
          g.v(x, y + 0.045 + (cls === 1 ? 0.012 : cls === 0 ? 0.008 : 0), z, 0, 1, 0, s * hw, L[i], {
            aR: [hw, r.l, r.o, cls],
            aJ: [jd],
          }),
        );
      }
      if (pv) for (let k = 0; k < 2; k++) g.i.push(pv[k], pv[k + 1], row[k], row[k], pv[k + 1], row[k + 1]);
      pv = row;
    }
    const para = (i) => {
      const u = Math.max(elev[i], (elev[i - 1] ?? 0) - 0.5, (elev[i + 1] ?? 0) - 0.5),
        t = Math.min(1, Math.max(0, (u - 0.7) / 0.9));
      return t * t * (3 - 2 * t);
    }; // barrier height grows smoothly with the drop beside the road
    for (let i = 0; i + 1 < n; i++) {
      const a = P(i),
        b = P(i + 1),
        ua = elev[i],
        ub = elev[i + 1],
        [ax, az] = X[i],
        [bx, bz] = X[i + 1];
      const ex = i === 0 ? 0.4 : 0,
        ey = i === n - 2 ? 0.4 : 0,
        sl = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1,
        tx = (b[0] - a[0]) / sl,
        tz = (b[2] - a[2]) / sl;
      /* bridge sections overlap slightly where two mapped roads meet */ const wa = HW[i],
        wb = HW[i + 1],
        E = (s) => [
          [a[0] + ax * wa * s, a[1], a[2] + az * wa * s],
          [b[0] + bx * wb * s, b[1], b[2] + bz * wb * s],
        ];
      if (
        r.t ||
        r.b ||
        Math.max(Math.abs(ua), Math.abs(ub)) > 0.3 ||
        sdf(4, a[0], a[2]) < 6 ||
        sdf(4, b[0], b[2]) < 6
      )
        addDeck(a[0], a[1], a[2], b[0], b[1], b[2], r.w, r.t || Math.min(ua, ub) < -0.3, r.t);
      const len = L[i + 1] - L[i];
      if (pg)
        for (const [s, t0, t1, h] of pg.get(i) || []) {
          // passage through a building: ceiling, or one side wall
          const q = (t, k, y) => {
              const w = (wa + (wb - wa) * t + 0.3) * k,
                nx = ax + (bx - ax) * t,
                nz = az + (bz - az) * t;
              return [
                a[0] + (b[0] - a[0]) * t + nx * w,
                a[1] + (b[1] - a[1]) * t + y,
                a[2] + (b[2] - a[2]) * t + nz * w,
              ];
            },
            e0 = Math.max(0, t0 - 0.02),
            e1 = Math.min(1, t1 + 0.02),
            l0 = L[i] + len * e0,
            l1 = L[i] + len * e1;
          if (s === 2)
            T.quad(
              q(e0, -1, h),
              q(e0, 1, h),
              q(e1, 1, h),
              q(e1, -1, h),
              [0, -1, 0],
              [-hw, l0, hw, l0, hw, l1, -hw, l1],
              { aK: [1] },
            );
          else {
            const k = s ? 1 : -1,
              u = q(k > 0 ? t1 : t0, k, -0.4),
              v = q(k > 0 ? t0 : t1, k, -0.4);
            T.quad(
              u,
              v,
              [v[0], v[1] + h + 0.4, v[2]],
              [u[0], u[1] + h + 0.4, u[2]],
              [-ax * k, 0, -az * k],
              [0, 0, len, 0, len, h, 0, h],
              { aK: [2] },
            );
            addWall(u[0], u[2], v[0], v[2], Math.min(u[1], v[1]), Math.max(u[1], v[1]) + h);
          }
        }
      if (r.t) {
        // tunnel box
        for (const s of [-1, 1])
          for (const [t0, t1] of parts(i, s)) {
            const [p_, q_] = E(s),
              p = lp(p_, q_, t0),
              q = lp(p_, q_, t1),
              nn = [-ax * s, 0, -az * s],
              h = TH;
            T.quad(
              s > 0 ? q : p,
              s > 0 ? p : q,
              [s > 0 ? p[0] : q[0], (s > 0 ? p[1] : q[1]) + h, s > 0 ? p[2] : q[2]],
              [s > 0 ? q[0] : p[0], (s > 0 ? q[1] : p[1]) + h, s > 0 ? q[2] : p[2]],
              nn,
              [L[i], 0, L[i + 1], 0, L[i + 1], h, L[i], h],
              { aK: [0] },
            );
            addWall(p[0], p[2], q[0], q[2], Math.min(p[1], q[1]) - 1, Math.max(p[1], q[1]) + h);
          }
        const [l0, l1] = E(-1),
          [r0, r1] = E(1),
          h = TH;
        T.quad(
          [l0[0], l0[1] + h, l0[2]],
          [r0[0], r0[1] + h, r0[2]],
          [r1[0], r1[1] + h, r1[2]],
          [l1[0], l1[1] + h, l1[2]],
          [0, -1, 0],
          [-hw, L[i], hw, L[i], hw, L[i + 1], -hw, L[i + 1]],
          { aK: [1] },
        );
        const cover = Math.min(-ua, -ub),
          sh = (s) => r.sh?.includes(i * 2 + (s > 0 ? 1 : 0)),
          O = (v, k, s) => [
            v[0] + X[k][0] * 0.45 * s,
            v[1] + h + 0.9,
            v[2] + X[k][1] * 0.45 * s,
          ]; /* outside wall and roof where the tunnel stands out of the ground */
        for (const s of [-1, 1])
          if (sh(s)) {
            const [p, q] = E(s),
              A = O(p, i, s),
              B = O(q, i + 1, s),
              a0 = Math.min(groundH(A[0], A[2]), p[1]) - 0.6,
              b0 = Math.min(groundH(B[0], B[2]), q[1]) - 0.6,
              U = [A[0], a0, A[2]],
              V = [B[0], b0, B[2]];
            T.quad(...(s > 0 ? [U, V, B, A] : [V, U, A, B]), [ax * s, 0, az * s], [0, 0, len, 0, len, 3, 0, 3], {
              aK: [2],
            });
          }
        if (cover < TH + 1.2 || sh(-1) || sh(1)) {
          const R = (v, k, s) => (sh(s) ? O(v, k, s) : [v[0], v[1] + h + 0.9, v[2]]);
          T.quad(R(l1, i + 1, -1), R(r1, i + 1, 1), R(r0, i, 1), R(l0, i, -1), [0, 1, 0], undefined, { aK: [2] });
        }
        if (i === 0 || i === n - 2) {
          const e = i === 0 ? 0 : 1,
            l = e ? l1 : l0,
            q = e ? r1 : r0,
            end = P(e ? n - 1 : 0);
          if (-(e ? ub : ua) < 6.5) {
            const f = e ? 1 : -1,
              dx = ((b[0] - a[0]) / len) * f,
              dz = ((b[2] - a[2]) / len) * f;
            const A = [l[0] - X[i][0] * 1.4, 0, l[2] - X[i][1] * 1.4],
              B = [q[0] + X[i][0] * 1.4, 0, q[2] + X[i][1] * 1.4];
            const y0 = end[1] + h - 0.1,
              y1 = end[1] + h + 1.7;
            const o = e ? [A, B] : [B, A];
            T.quad(
              [o[0][0] + dx * 0.2, y0, o[0][2] + dz * 0.2],
              [o[1][0] + dx * 0.2, y0, o[1][2] + dz * 0.2],
              [o[1][0] + dx * 0.2, y1, o[1][2] + dz * 0.2],
              [o[0][0] + dx * 0.2, y1, o[0][2] + dz * 0.2],
              [dx, 0, dz],
              undefined,
              { aK: [2] },
            );
          }
        }
      } else if (Math.max(ua, ub) > 0.45) {
        const d = deck,
          br = r.b || r.dk?.includes(i),
          th = br ? 1.3 : 99; // deck or retained embankment
        if (!br && r.da)
          for (const e of [0, 1])
            if (r.da.includes(i * 2 + e)) {
              const f = e ? 1 : -1,
                l = E(-1)[e],
                m = E(1)[e],
                [u, v] = f > 0 ? [m, l] : [l, m],
                y = Math.min(l[1] - 0.4, groundH(l[0], l[2]) - 0.5, groundH(m[0], m[2]) - 0.5);
              d.quad(
                [u[0], y, u[2]],
                [v[0], y, v[2]],
                [v[0], v[1] + 0.02, v[2]],
                [u[0], u[1] + 0.02, u[2]],
                [tx * f, 0, tz * f],
                [0, 0, wa * 2, 0, wa * 2, 3, 0, 3],
              );
            } // abutment where the embankment gives way to the deck
        for (const s of [-1, 1])
          for (const [t0, t1] of parts(i, s)) {
            const oa = (wa + 0.35) * s,
              ob = (wb + 0.35) * s,
              p_ = [a[0] + ax * oa - tx * ex, a[1], a[2] + az * oa - tz * ex],
              q_ = [b[0] + bx * ob + tx * ey, b[1], b[2] + bz * ob + tz * ey],
              p = lp(p_, q_, t0),
              q = lp(p_, q_, t1),
              pu = para(i),
              pv_ = para(i + 1),
              u0 = pu + (pv_ - pu) * t0,
              u1 = pu + (pv_ - pu) * t1;
            const lo = (v) => (br ? v[1] - th : Math.min(v[1] - 0.4, groundH(v[0], v[2]) - 0.4)),
              hi = (v, u) => v[1] + 0.14 + 0.81 * u;
            const nn = [ax * s, 0, az * s];
            const A = s > 0 ? p : q,
              B = s > 0 ? q : p,
              uA = s > 0 ? u0 : u1,
              uB = s > 0 ? u1 : u0;
            d.quad(
              [A[0], lo(A), A[2]],
              [B[0], lo(B), B[2]],
              [B[0], hi(B, uB), B[2]],
              [A[0], hi(A, uA), A[2]],
              nn,
              [0, 0, len, 0, len, 2, 0, 2],
            );
            const I = (v) => [v[0] - ax * s * 0.3, v[1], v[2] - az * s * 0.3],
              iA = I(A),
              iB = I(B);
            d.quad(
              [iB[0], B[1] - 0.1, iB[2]],
              [iA[0], A[1] - 0.1, iA[2]],
              [iA[0], hi(A, uA), iA[2]],
              [iB[0], hi(B, uB), iB[2]],
              [-nn[0], 0, -nn[2]],
              [0, 0, len, 0, len, 1, 0, 1],
            );
            d.quad(
              [A[0], hi(A, uA), A[2]],
              [B[0], hi(B, uB), B[2]],
              [iB[0], hi(B, uB), iB[2]],
              [iA[0], hi(A, uA), iA[2]],
              [0, 1, 0],
            );
            for (const [v, u, f, open] of [
              [p, u0, -1, t0 > 0 || i === 0 || !parts(i - 1, s).some((k) => k[1] === 1)],
              [q, u1, 1, t1 < 1 || i === n - 2 || !parts(i + 1, s).some((k) => k[0] === 0)],
            ])
              if (open) {
                const w = I(v),
                  [l, m] = f * s < 0 ? [w, v] : [v, w];
                d.quad(
                  [l[0], lo(l), l[2]],
                  [m[0], lo(m), m[2]],
                  [m[0], hi(v, u), m[2]],
                  [l[0], hi(v, u), l[2]],
                  [tx * f, 0, tz * f],
                  [0, 0, 0.3, 0, 0.3, 1, 0, 1],
                );
              } // closed end where the barrier stops
            if (Math.min(ua, ub) > 1.2)
              addWall(p[0], p[2], q[0], q[2], Math.min(p[1], q[1]) - 0.5, Math.max(p[1], q[1]) + 1);
          }
        if (br) {
          {
            const U = (p, x, s, e, w) => [
              p[0] + x[0] * (w + 0.35) * s + tx * e,
              p[1] - th,
              p[2] + x[1] * (w + 0.35) * s + tz * e,
            ];
            d.quad(
              U(b, X[i + 1], -1, ey, wb),
              U(b, X[i + 1], 1, ey, wb),
              U(a, X[i], 1, -ex, wa),
              U(a, X[i], -1, -ex, wa),
              [0, -1, 0],
            );
          } /* underside, facing down */
        }
      } else if (Math.min(ua, ub) < -0.3 && !r.t)
        for (const s of [-1, 1])
          for (const [t0, t1, low] of upright(i, s)) {
            const [p_, q_] = E(s),
              p = lp(p_, q_, t0),
              q = lp(p_, q_, t1),
              o = 0.35,
              A = s > 0 ? q : p,
              B = s > 0 ? p : q;
            const top = (v, u = v === p ? ua : ub) =>
              Math.max(
                v[1] + 0.1,
                groundH(v[0], v[2]) + (low ? -0.04 : 0.5 + 0.4 * Math.min(1, Math.max(0, (-u - 0.8) / 0.8))),
              );
            /* deep cuttings get a safety barrier along the top */ T.quad(
              [A[0], A[1] - 0.3, A[2]],
              [B[0], B[1] - 0.3, B[2]],
              [B[0], top(B), B[2]],
              [A[0], top(A), A[2]],
              [-ax * s, 0, -az * s],
              [0, 0, len, 0, len, 3, 0, 3],
              { aK: [2] },
            );
            const AO = [A[0] + ax * s * 0.6, 0, A[2] + az * s * 0.6],
              BO = [B[0] + ax * s * 0.6, 0, B[2] + az * s * 0.6];
            T.quad(
              [A[0], top(A), A[2]],
              [B[0], top(B), B[2]],
              [BO[0], top(B), BO[2]],
              [AO[0], top(A), AO[2]],
              [0, 1, 0],
              undefined,
              { aK: [2] },
            );
            if (Math.min(ua, ub) < -0.9)
              addWall(
                p[0],
                p[2],
                q[0],
                q[2],
                Math.min(p[1], q[1]) - 1,
                Math.max(top(p), top(q)) - (low ? 0.3 : 0),
              );
          }
    }
  }
  // piers stand where the world builder found clear ground between the lanes below
  const q = world.piers;
  for (const i of piers) {
    const x = q[i],
      z = q[i + 1],
      y = q[i + 2],
      gy = groundH(x, z);
    if (sdf(7, x, z) <= 0.5 && Math.abs(x) <= 1700) continue;
    const d = deck,
      th = 1.3;
    d.cyl(x, gy - 1, z, 0.85, 0.85, y - gy - th + 0.3, 10);
    d.box(x, y - th - 0.5, z, 1.5, 1, q[i + 3] * 0.82, q[i + 4]);
  }
}

export async function buildRoads(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const M = new THREE.MeshStandardMaterial({
    roughness: 0.88,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -6,
  });
  patch(
    M,
    'road',
    (s) => {
      WP_V(s);
      s.vertexShader = s.vertexShader
        .replace(
          'varying vec3 vWP;',
          'varying vec3 vWP; attribute vec4 aR; attribute float aJ; varying vec4 vR; varying vec3 vRU;',
        )
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=aR; vRU=vec3(uv,aJ);');
      s.fragmentShader = s.fragmentShader
        .replace(
          'varying vec3 vWP;',
          'varying vec3 vWP; varying vec4 vR; varying vec3 vRU;\n' +
            LAMP +
            NOISE +
            `float pl(float d,float hw){ float w=max(fwidth(d),.004); return smoothstep(hw+w,hw,abs(d))*min(1.,2.*hw/w); }`,
        )
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
      { vec2 q=vWP.xz; float dist=length(vViewPosition),nr=1.-smoothstep(20.,120.,dist); float u=vRU.x,v=vRU.y,hw=vR.x,n=vR.y,ow=vR.z,cl=vR.w; float mid=fbm(q*.21),fi=nr>0.?vnoise(q*9.)*.5+vnoise(q*41.)*.5:.5; vec3 c=mix(vec3(.066,.067,.07),vec3(.095,.093,.09),fbm(q*.03)); if(cl>2.5) c*=1.18; c*=.84+.3*mid; c*=.78+.44*fi; float pat=step(.86,h12(floor(vec2(u/1.9+20.,v/7.)))); c*=1.-.22*pat*smoothstep(.4,.6,mid+.2);
        float lw=(2.*hw-(cl>.5&&cl<1.5?1.6:cl>2.5?0.:.6))/n; float wt=0.; for(int k=0;k<2;k++){} float lp=mod(u+n*lw*.5,lw)-lw*.5; c*=1.-.14*exp(-pow((abs(lp)-.8)/.32,2.))*step(cl,2.);
        float jf=smoothstep(7.,11.,vRU.z); float e=hw-abs(u); vec3 wh=vec3(.6,.6,.58)*(.72+.3*fi); float dash=smoothstep(.0,.02,fract(v/12.))*smoothstep(.27,.25,fract(v/12.));
        if(cl<2.5){ if(n>1.5){ if(ow>.5){ for(float i=1.;i<n;i+=1.){ wt=max(wt,pl(u+n*lw*.5-i*lw,.06)*dash); } } else { float half_=floor(n*.5); wt=max(wt,max(pl(u-.11,.05),pl(u+.11,.05))*(n>2.5?1.:dash)); for(float i=1.;i<half_+.5;i+=1.){ wt=max(wt,pl(abs(u)-i*lw,.06)*dash*step(i*lw,hw-1.)); } } } if(cl>.5&&cl<1.5||cl>1.5) wt=max(wt,pl(e-(cl>1.5?.22:.75),.07)); }
        c=mix(c,wh,wt*jf*.88); if(cl<.5||cl>3.5) c=mix(c,vec3(.33,.32,.3)*(.8+.3*mid),smoothstep(.32,.28,e)*jf*nr); diffuseColor.rgb=c*(1.-.35*uWet); }`,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.88,.3,uWet);')
        .replace(
          '#include <lights_fragment_end>',
          '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse+=material.diffuseColor*lampIrr(vWP,vec3(0.,1.,0.));',
        );
    },
    G_U,
  );
  const list = [];
  const conc = std({ color: 0x9a978f, roughness: 0.92 });
  patch(conc, 'conc', (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('varying vec3 vWP;', 'varying vec3 vWP;\n' + NOISE)
      .replace(
        '#include <map_fragment>',
        'diffuseColor.rgb*=.72+.5*fbm(vWP.xz*.3+vWP.y*.7)*(.7+.6*vnoise(vec2((vWP.x+vWP.z)*2.,vWP.y*.4)));',
      );
  });
  const tunnel = std({ color: 0xffffff, roughness: 0.5, side: THREE.DoubleSide }, false);
  patch(tunnel, 'tunnel', (s) => {
    WP_V(s);
    s.vertexShader = s.vertexShader
      .replace('varying vec3 vWP;', 'varying vec3 vWP; attribute float aK; varying float vK; varying vec2 vTU;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=aK; vTU=uv;');
    s.fragmentShader = s.fragmentShader
      .replace('varying vec3 vWP;', 'varying vec3 vWP; varying float vK; varying vec2 vTU;\n' + NOISE)
      .replace(
        '#include <map_fragment>',
        `float tl=0.; { vec3 c; if(vK<.5){ vec2 t=fract(vTU/vec2(1.2,.6)); float j=step(.02,t.x)*step(.03,t.y); c=mix(vec3(.3),vec3(.68,.68,.64),j)*(vTU.y>3.6?.35:1.)*(vTU.y<.9?.4:1.); c*=.8+.3*fbm(vWP.xz*.4+vWP.y); } else if(vK<1.5){ c=vec3(.09); tl=step(abs(abs(vTU.x)-1.9),.16)*step(.25,fract(vTU.y/6.)); } else c=vec3(.42,.41,.385)*(.65+.6*fbm(vWP.xz*.35+vWP.y*.8)); diffuseColor.rgb=c; }`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>\n if(vK<1.5){ reflectedLight.indirectDiffuse+=material.diffuseColor*vec3(1.1,1.,.84)*.62; reflectedLight.indirectDiffuse+=tl*vec3(1.,.93,.78)*7.; }`,
      );
  });
  function add(buffer, material, range) {
    if (buffer.empty) return;
    const mesh = new THREE.Mesh(buffer.build(), material);
    mesh.receiveShadow = true;
    mesh.castShadow = material !== M;
    if (material === conc) mesh.layers.enable(LAYER_BIG);
    if (material === M) mesh.renderOrder = 1;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    list.push([mesh, range]);
  }
  for await (const cell of sceneCells(roadCells())) {
    const ribbon = new Geo({ aR: 4, aJ: 1 }),
      deck = new Geo(),
      box = new Geo({ aK: 1 });
    buildCell(cell, ribbon, deck, box);
    add(ribbon, M, profile === 'low' ? 1500 : 2600);
    add(deck, conc, 9000);
    add(box, tunnel, 9000);
  }
  // Raised kerbs, built a block at a time as they come into range.
  const K = new Map(),
    KC = 240,
    KR = 420,
    kq = world.kerbs;
  for (let i = 0; i < kq.length; i += 7) {
    if (Math.max(Math.abs(kq[i]), Math.abs(kq[i + 2])) > graphics.localRoads) continue;
    const k = Math.floor(kq[i] / KC) + ',' + Math.floor(kq[i + 2] / KC);
    let g = K.get(k);
    if (!g)
      K.set(
        k,
        (g = {
          i: [],
          x: (Math.floor(kq[i] / KC) + 0.5) * KC,
          z: (Math.floor(kq[i + 2] / KC) + 0.5) * KC,
          m: null,
        }),
      );
    g.i.push(i);
  }
  const kerbM = std({ color: 0xb4b0a6, roughness: 0.9 });
  patch(kerbM, 'kerb', (s) => {
    s.fragmentShader = s.fragmentShader
      .replace('varying vec3 vWP;', 'varying vec3 vWP;\n' + NOISE)
      .replace('#include <map_fragment>', 'diffuseColor.rgb*=(.7+.4*fbm(vWP.xz*.6))*(.82+.3*vnoise(vWP.xz*14.));');
  });
  const kerb = (c) => {
    const n = c.i.length,
      P = new Float32Array(n * 36),
      Q = new Float32Array(n * 36),
      I = new Uint32Array(n * 18);
    let p = 0,
      q = 0;
    const W = 0.19,
      up = 0.15,
      dn = -0.1;
    for (const i of c.i) {
      const s = kq[i + 6],
        dx = kq[i + 3] - kq[i],
        dz = kq[i + 5] - kq[i + 2],
        l = Math.hypot(dx, dz) || 1,
        nx = (-dz / l) * s,
        nz = (dx / l) * s,
        A = [kq[i], kq[i + 1], kq[i + 2]],
        B = [kq[i + 3], kq[i + 4], kq[i + 5]];
      const face = (o0, y0, o1, y1, N) => {
        const v = p / 3;
        for (const [E, o, y] of [
          [A, o0, y0],
          [B, o0, y0],
          [B, o1, y1],
          [A, o1, y1],
        ]) {
          P[p] = E[0] + nx * o;
          P[p + 1] = E[1] + y;
          P[p + 2] = E[2] + nz * o;
          Q[p] = N[0];
          Q[p + 1] = N[1];
          Q[p + 2] = N[2];
          p += 3;
        }
        if (s > 0) I.set([v, v + 1, v + 2, v, v + 2, v + 3], q);
        else I.set([v, v + 2, v + 1, v, v + 3, v + 2], q);
        q += 6;
      };
      face(0, dn, 0.03, up, [-nx, 0.2, -nz]);
      face(0.03, up, W, up, [0, 1, 0]);
      face(W, up, W, dn, [nx, 0, nz]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Q, 3));
    g.setIndex(new THREE.BufferAttribute(I, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, kerbM);
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    group.add(m);
    return m;
  };
  const kerbs = (p) => {
    let made = 0;
    for (const c of K.values()) {
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      const near = d < KR && p.y < 260;
      if (near && !c.m && made < 2) {
        c.m = kerb(c);
        made++;
      }
      if (!c.m) continue;
      c.m.visible = near;
      if (d > KR * 2) {
        group.remove(c.m);
        c.m.geometry.dispose();
        c.m = null;
      }
    }
  };
  return {
    group,
    update(p) {
      kerbs(p);
      for (const [m, d] of list) {
        const s = m.geometry.boundingSphere;
        m.visible = Math.hypot(s.center.x - p.x, s.center.y - p.y, s.center.z - p.z) - s.radius < d;
      }
    },
  };
}
