import * as THREE from 'three';
import {
  world,
  Geo,
  groundH,
  rawH,
  std,
  patch,
  sdf,
  addWall,
  addRoof,
  addDeck,
  G_U,
  NOISE,
  rng,
  LAMP,
  WP_V,
  cells,
} from './world.js';
import { LAYER_BIG, bigCaster } from './engine.js';
// Paint, lights, signs, jet bridges, towers, masts and other airfield furniture.
const V3 = THREE.Vector3;
export function paintMaterial() {
  const m = new THREE.MeshStandardMaterial({
    roughness: 0.75,
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -12,
  });
  return patch(
    m,
    'paint',
    (s) => {
      WP_V(s);
      s.fragmentShader = s.fragmentShader
        .replace('varying vec3 vWP;', 'varying vec3 vWP;\n' + LAMP + NOISE)
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n{ float d=length(vViewPosition); float w=fbm(vWP.xz*1.7)*.6+vnoise(vWP.xz*9.)*.4; float cr=smoothstep(.30,.36,w); diffuseColor.rgb*=mix(.32,1.,cr)*(.82+.25*vnoise(vWP.xz*.6)); }',
        )
        .replace(
          '#include <lights_fragment_end>',
          '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse+=material.diffuseColor*lampIrr(vWP,vec3(0.,1.,0.));',
        );
    },
    G_U,
  );
}
const WHITE = [0.72, 0.72, 0.7],
  YEL = [0.66, 0.45, 0.035],
  BLK = [0.02, 0.02, 0.02],
  RED = [0.5, 0.03, 0.02];
const DIG = {
  0: ['11111', '10001', '10001', '10001', '10001', '10001', '11111'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['11111', '00001', '00001', '11111', '10000', '10000', '11111'],
  3: ['11111', '00001', '00001', '01111', '00001', '00001', '11111'],
  4: ['10001', '10001', '10001', '11111', '00001', '00001', '00001'],
  5: ['11111', '10000', '10000', '11111', '00001', '00001', '11111'],
  6: ['11111', '10000', '10000', '11111', '10001', '10001', '11111'],
  7: ['11111', '00001', '00010', '00010', '00100', '00100', '00100'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
};
class Paint extends Geo {
  constructor() {
    super({ color: 3 });
  }
  q(pts, col, up = 0.02) {
    const k = this.p.length / 3;
    for (const [x, z] of pts) this.v(x, groundH(x, z) + up, z, 0, 1, 0, x, z, { color: col });
    const a =
      (pts[1][0] - pts[0][0]) * (pts[2][1] - pts[0][1]) - (pts[1][1] - pts[0][1]) * (pts[2][0] - pts[0][0]);
    if (a < 0) this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    else this.i.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  line(p, w, col, up, dash) {
    let acc = 0;
    for (let i = 0; i + 1 < p.length; i++) {
      const a = p[i],
        b = p[i + 1],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.02) continue;
      const dx = (b[0] - a[0]) / L,
        dz = (b[1] - a[1]) / L,
        n = Math.max(1, Math.ceil(L / (dash ? dash : 9)));
      for (let k = 0; k < n; k++) {
        if (dash && (acc + k) & 1) continue;
        const s = (k / n) * L - 0.04,
          e = ((k + 1) / n) * L + 0.04,
          o = w / 2;
        this.q(
          [
            [a[0] + dx * s - dz * o, a[1] + dz * s + dx * o],
            [a[0] + dx * e - dz * o, a[1] + dz * e + dx * o],
            [a[0] + dx * e + dz * o, a[1] + dz * e - dx * o],
            [a[0] + dx * s + dz * o, a[1] + dz * s - dx * o],
          ],
          col,
          up,
        );
      }
      if (dash) acc += n;
    }
  }
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export function buildAirfield(scene, eng) {
  const A = world.air,
    group = new THREE.Group();
  scene.add(group);
  const P = new Paint(),
    lights = [],
    S = new Geo(),
    mk = (...a) => lights.push(a); // light: x,y,z, colour, intensity, dirX, dirZ, spread, kind
  const signs = [];
  const L_W = [1, 0.95, 0.85],
    L_Y = [1, 0.75, 0.3],
    L_R = [1, 0.06, 0.03],
    L_G = [0.05, 1, 0.35],
    L_B = [0.08, 0.2, 1];
  for (const r of A.runways) {
    const dx = (r.b[0] - r.a[0]) / r.len,
      dz = (r.b[1] - r.a[1]) / r.len,
      at = (al, ac) => [r.a[0] + dx * al - dz * ac, r.a[1] + dz * al + dx * ac];
    const R = (a0, a1, c0, c1, col) => {
      const n = Math.max(1, Math.ceil((a1 - a0) / 15));
      for (let i = 0; i < n; i++) {
        const s = a0 + ((a1 - a0) * i) / n,
          e = a0 + ((a1 - a0) * (i + 1)) / n;
        P.q([at(s, c0), at(e, c0), at(e, c1), at(s, c1)], col, 0.018);
      }
    };
    const t0 = r.disp[0],
      t1 = r.len - r.disp[1];
    for (const s of [-1, 1]) R(0, r.len, s * 22.1 - 0.45, s * 22.1 + 0.45, WHITE);
    for (let a = t0 + 90; a < t1 - 90; a += 50) R(a, a + 30, -0.45, 0.45, WHITE);
    const E = (sgn, th, id) => {
      const F = (a0, a1, c0, c1, col = WHITE) => {
        const x = th + sgn * a0,
          y = th + sgn * a1;
        R(Math.min(x, y), Math.max(x, y), Math.min(c0, c1), Math.max(c0, c1), col);
      };
      F(0, 1.8, -22.5, 22.5);
      for (let i = 0; i < 6; i++)
        for (const s of [-1, 1]) {
          const c = s * (2.7 + i * 3.4);
          F(6, 36, c - 0.9, c + 0.9);
        }
      const txt = id.replace(/^0/, '0'),
        num = txt.slice(0, 2),
        let_ = txt.slice(2);
      const glyph = (ch, a, c, w, h) =>
        DIG[ch].forEach((row, y) => {
          for (let x = 0; x < 5; x++)
            if (row[x] === '1') {
              let e = x;
              while (e + 1 < 5 && row[e + 1] === '1') e++;
              const cy = a + ((6 - y) / 7) * h,
                x0 = (x / 5 - 0.5) * w,
                x1 = ((e + 1) / 5 - 0.5) * w;
              F(cy, cy + h / 7 + 0.02, (c + x0) * sgn, (c + x1) * sgn);
              x = e;
            }
        });
      let a = 48;
      if (let_) {
        glyph(let_, a, 0, 6, 9);
        a += 15;
      }
      glyph(num[0], a, -4, 5.4, 9);
      glyph(num[1], a, 4, 5.4, 9);
      for (const s of [-1, 1]) {
        F(400, 460, s * 9, s * 18);
        for (const [d, n] of [
          [150, 3],
          [300, 3],
          [600, 2],
          [750, 1],
          [900, 1],
        ]) {
          if (d === 300) {
            for (let i = 0; i < 1; i++) F(d, d + 22.5, s * 9, s * 12);
            continue;
          }
          for (let i = 0; i < n; i++) F(d, d + 22.5, s * (9 + i * 3.4), s * (10.9 + i * 3.4));
        }
      }
      if (th !== 0 && th !== r.len) {
        const d = Math.abs(th - (sgn > 0 ? 0 : r.len));
        for (let q = 14; q < d - 6; q += 30) {
          const g = (a0, a1, c0, c1) => {
            const u = th - sgn * a0,
              v = th - sgn * a1;
            R(Math.min(u, v), Math.max(u, v), c0, c1, WHITE);
          };
          g(q, q + 14, -0.45, 0.45);
          for (const s of [-1, 1]) {
            const tip = th - sgn * (q - 4),
              n = 4;
            for (let i = 0; i < n; i++) {
              const c0 = s * (i * 0.6),
                c1 = s * ((i + 1) * 0.6);
              P.q(
                [
                  at(tip - sgn * i * 1.4, c0),
                  at(tip - sgn * (i * 1.4 + 1.5), c0),
                  at(tip - sgn * ((i + 1) * 1.4 + 1.5), c1),
                  at(tip - sgn * (i + 1) * 1.4, c1),
                ],
                WHITE,
                0.018,
              );
            }
          }
        }
      }
      // threshold / end / approach lights and PAPI
      for (let c = -21; c <= 21; c += 3) {
        const [x, z] = at(th - sgn * 1.5, c);
        mk(x, 0.25, z, L_G, 1.3, -sgn * dx, -sgn * dz, 0.2);
        mk(x, 0.25, z, L_R, 1.1, sgn * dx, sgn * dz, 0.2);
      }
      const al = id === '16R' || id === '34L' || id === '07' ? 900 : 420;
      for (let q = 30; q <= al; q += 30) {
        for (const c of [-2, -1, 0, 1, 2]) {
          const [x, z] = at(th - sgn * q, c * 0.9);
          mk(x, Math.max(0.4, 1.2 - groundH(x, z) * 0.0) + q * 0.004, z, L_W, 2.4, -sgn * dx, -sgn * dz, 0.35);
          if (c === 0 && q > r.disp[sgn > 0 ? 0 : 1] + 20)
            S.cyl(
              x,
              Math.max(-0.5, rawH(x, z)),
              z,
              0.06,
              0.06,
              1.2 + q * 0.004 + Math.max(0, 0.2 - rawH(x, z)),
              5,
            );
        }
        if (q === 300)
          for (let c = -15; c <= 15; c += 1.5) {
            const [x, z] = at(th - sgn * q, c);
            mk(x, 1.6, z, L_W, 2, -sgn * dx, -sgn * dz, 0.35);
          }
      }
      const side = id === '34L' || id === '16R' || id === '07' || id === '25' ? [-1, 1] : [-1];
      for (const s of side)
        for (let i = 0; i < 4; i++) {
          const [x, z] = at(th + sgn * 420, s * sgn * (37 + i * 9) * 1);
          const y = 0.55;
          S.box(x, groundH(x, z) + y, z, 0.9, 0.45, 0.8, Math.atan2(dx, dz));
          for (const o of [-0.3, 0.3]) S.cyl(x + dz * o, groundH(x, z), z - dx * o, 0.04, 0.04, 0.4, 5);
          mk(x, y, z, L_W, 6, -sgn * dx, -sgn * dz, 0.25, 10 + (s > 0 ? 3 - i : 3 - i), Math.atan(1) * 0 + th);
        }
    };
    E(1, t0, r.ids[0]);
    E(-1, t1, r.ids[1]);
    for (let a = 0; a <= r.len; a += 60)
      for (const s of [-1, 1]) {
        const [x, z] = at(a, s * 24.2);
        mk(x, 0.32, z, a > r.len - 600 || a < 600 ? L_Y : L_W, 1.2, 0, 0, 0);
        S.cyl(x, groundH(x, z), z, 0.07, 0.05, 0.3, 6);
      }
    for (let a = t0 + 15; a < t1; a += 15) {
      const [x, z] = at(a, 0);
      mk(x, 0.06, z, L_W, 0.8, 0, 0, 0);
    }
    for (const [th, sg] of [
      [t0, 1],
      [t1, -1],
    ])
      for (let a = 30; a <= 900; a += 30)
        for (const s of [-1, 1])
          for (const o of [9, 10.5, 12]) {
            const [x, z] = at(th + sg * a, s * o);
            mk(x, 0.06, z, L_W, 0.8, -sg * dx, -sg * dz, 0.1);
          }
  }
  // taxiway centrelines, lead-ins, holding points
  const clear = (x, z) => sdf(0, x, z) > 1;
  const run = (p, w, col, up, bord) => {
    let seg = [];
    const flush = () => {
      if (seg.length > 1) {
        if (bord) P.line(seg, w * 2.4, BLK, up - 0.004);
        P.line(seg, w, col, up);
      }
      seg = [];
    };
    for (let i = 0; i < p.length; i++) {
      seg.push(p[i]);
      if (i + 1 < p.length) {
        const L = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]),
          n = Math.floor(L / 12);
        for (let k = 1; k <= n; k++) {
          const t = k / (n + 1);
          seg.push([p[i][0] + (p[i + 1][0] - p[i][0]) * t, p[i][1] + (p[i + 1][1] - p[i][1]) * t]);
        }
      }
    }
    flush();
  };
  for (const t of A.taxi) {
    run(t.p, 0.26, YEL, 0.03, true);
    let acc = 0;
    for (let i = 0; i + 1 < t.p.length; i++) {
      const a = t.p[i],
        b = t.p[i + 1],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let s = (18 - (acc % 18)) % 18; s < L; s += 18) {
        const x = a[0] + ((b[0] - a[0]) * s) / L,
          z = a[1] + ((b[1] - a[1]) * s) / L;
        mk(x, 0.06, z, L_G, 0.75, 0, 0, 0);
        if (t.w > 15 && clear(x, z) && sdf(2, x, z) > 6)
          for (const q of [-1, 1]) {
            const ex = x - ((b[1] - a[1]) / L) * q * (t.w / 2 + 1),
              ez = z + ((b[0] - a[0]) / L) * q * (t.w / 2 + 1);
            if (sdf(1, ex, ez) > 0.3 && sdf(0, ex, ez) > 2) {
              mk(ex, 0.3, ez, L_B, 0.7, 0, 0, 0);
              if ((s | 0) % 36 < 18) S.cyl(ex, groundH(ex, ez), ez, 0.06, 0.05, 0.28, 5);
            }
          }
      }
      acc += L;
    }
  }
  for (const l of A.lead) run(l, 0.2, YEL, 0.034, true);
  for (const h of A.holds) {
    const [dx, dz] = h.d,
      hw = 10.8,
      bar = (a, w, dash) => {
        const c = [h.x + dx * a, h.z + dz * a];
        P.line(
          [
            [c[0] - dz * hw, c[1] + dx * hw],
            [c[0] + dz * hw, c[1] - dx * hw],
          ],
          w,
          YEL,
          0.036,
          dash,
        );
      };
    if (h.rw) {
      P.q(
        [
          [h.x - dx * 0.4 - dz * hw, h.z - dz * 0.4 + dx * hw],
          [h.x + dx * 2.1 - dz * hw, h.z + dz * 2.1 + dx * hw],
          [h.x + dx * 2.1 + dz * hw, h.z + dz * 2.1 - dx * hw],
          [h.x - dx * 0.4 + dz * hw, h.z - dz * 0.4 - dx * hw],
        ],
        BLK,
        0.03,
      );
      bar(0, 0.3);
      bar(0.6, 0.3);
      bar(1.2, 0.3, 0.9);
      bar(1.8, 0.3, 0.9);
      for (let i = -5; i <= 5; i += 1) mk(h.x - dz * i * 2, 0.06, h.z + dx * i * 2, L_R, 0.8, -dx, -dz, 0.1);
      let bd = 1e9,
        rw;
      for (const r of A.runways) {
        const ex = (r.b[0] - r.a[0]) / r.len,
          ez = (r.b[1] - r.a[1]) / r.len,
          al = (h.x - r.a[0]) * ex + (h.z - r.a[1]) * ez,
          ac = Math.abs(-(h.x - r.a[0]) * ez + (h.z - r.a[1]) * ex);
        if (al > -100 && al < r.len + 100 && ac < bd) {
          bd = ac;
          rw = r;
        }
      }
      if (rw && bd < 190) {
        const right = dx * -(rw.b[1] - rw.a[1]) + dz * (rw.b[0] - rw.a[0]);
        for (const s of [-1, 1])
          signs.push([h.x - dz * s * 17, h.z + dx * s * 17, Math.atan2(-dx, -dz), rw.ids[0] + '-' + rw.ids[1], 1]);
      }
    } else bar(0, 0.3, 1);
  }
  {
    const seen = new Set();
    for (const t of A.taxi)
      if (/^[A-Z]\d?$/.test(t.r)) {
        for (const f of [0.12, 0.88]) {
          const i = Math.min(t.p.length - 2, Math.floor(f * (t.p.length - 1))),
            a = t.p[i],
            b = t.p[i + 1],
            L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
            dx = (b[0] - a[0]) / L,
            dz = (b[1] - a[1]) / L,
            x = a[0] - dz * 18,
            z = a[1] + dx * 18,
            k = Math.round(x / 70) + ',' + Math.round(z / 70);
          if (seen.has(k) || sdf(1, x, z) < 4 || sdf(0, x, z) < 14 || sdf(2, x, z) < 2) continue;
          seen.add(k);
          signs.push([x, z, Math.atan2(-dx, -dz), t.r, 0]);
        }
      }
  }
  // stands: nose-wheel stop bars, number boxes, safety envelope
  const wing = 20;
  for (const s of A.stands) {
    const sx = Math.sin(s.h),
      sz = -Math.cos(s.h),
      px = -sz,
      pz = sx,
      at = (f, r) => [s.x + sx * f + px * r, s.z + sz * f + pz * r];
    P.line([at(0, -1.6), at(0, 1.6)], 0.35, WHITE, 0.04);
    P.line([at(-3, -1.1), at(-3, 1.1)], 0.25, WHITE, 0.04);
    P.line([at(-6, -1.1), at(-6, 1.1)], 0.25, WHITE, 0.04);
    const w = 18;
    P.line([at(5, -w), at(-30, -w), at(-52, -w - 3)], 0.14, RED, 0.036);
    P.line([at(5, w), at(-30, w), at(-52, w + 3)], 0.14, RED, 0.036);
    P.line([at(5, -w), at(5, w)], 0.14, RED, 0.036);
  }
  for (const h of A.helipads) {
    const [x, z] = h.c;
    const n = 28,
      c = [...Array(n + 1)].map((_, i) => [
        x + Math.cos((i / n) * 6.2832) * 6,
        z + Math.sin((i / n) * 6.2832) * 6,
      ]);
    P.line(c, 0.4, WHITE, 0.06);
    P.line(
      [
        [x - 1.6, z - 2.4],
        [x - 1.6, z + 2.4],
      ],
      0.5,
      WHITE,
      0.06,
    );
    P.line(
      [
        [x + 1.6, z - 2.4],
        [x + 1.6, z + 2.4],
      ],
      0.5,
      WHITE,
      0.06,
    );
    P.line(
      [
        [x - 1.6, z],
        [x + 1.6, z],
      ],
      0.5,
      WHITE,
      0.06,
    );
  }
  const pm = new THREE.Mesh(P.build(), paintMaterial());
  pm.receiveShadow = true;
  pm.renderOrder = 2;
  group.add(cells(pm, 600));
  // signs
  {
    const cols = 8,
      rows = Math.ceil(new Set(signs.map((s) => s[3] + s[4])).size / cols) + 1,
      tex = canvasTex(1024, rows * 64, (g, w, h) => {
        g.fillStyle = '#222';
        g.fillRect(0, 0, w, h);
      }),
      g2 = tex.image.getContext('2d'),
      M = new Map(),
      G = new Geo(),
      Bk = new Geo();
    let n = 0;
    for (const [x, z, a, t, red] of signs) {
      const k = t + red;
      if (!M.has(k)) {
        const cx = (n % cols) * 128,
          cy = Math.floor(n / cols) * 64;
        g2.fillStyle = red ? '#b3120f' : '#0b0b0b';
        g2.fillRect(cx, cy, 128, 64);
        g2.strokeStyle = red ? '#fff' : '#f2b705';
        g2.lineWidth = 3;
        if (!red) g2.strokeRect(cx + 5, cy + 5, 118, 54);
        g2.fillStyle = red ? '#fff' : '#f2b705';
        g2.font = `bold ${t.length > 4 ? 30 : 46}px Arial, sans-serif`;
        g2.textAlign = 'center';
        g2.textBaseline = 'middle';
        g2.fillText(t, cx + 64, cy + 35);
        M.set(k, n++);
      }
      const id = M.get(k),
        u0 = (id % cols) / cols,
        v1 = 1 - Math.floor(id / cols) / rows,
        u1 = u0 + 1 / cols,
        v0 = v1 - 1 / rows,
        w = red ? 2.6 : 1.9,
        h = 1,
        c = Math.cos(a),
        s = Math.sin(a),
        y = groundH(x, z) + 0.3,
        Q = (r, q, f) => [x + c * r + s * f, y + q, z - s * r + c * f];
      G.quad(
        Q(-w / 2, 0, 0.13),
        Q(w / 2, 0, 0.13),
        Q(w / 2, h, 0.13),
        Q(-w / 2, h, 0.13),
        [s, 0, c],
        [u0, v0, u1, v0, u1, v1, u0, v1],
      );
      Bk.box(x, y + h / 2, z, w + 0.08, h + 0.08, 0.22, a);
      for (const r of [-w * 0.35, w * 0.35]) {
        const p = Q(r, 0, 0);
        Bk.cyl(p[0], y - 0.3, p[2], 0.04, 0.04, 0.3, 5);
      }
    }
    tex.needsUpdate = true;
    const sm = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0xffffff,
      emissiveIntensity: 0,
      roughness: 0.5,
    });
    group.add(new THREE.Mesh(G.build(), sm));
    const bk = new THREE.Mesh(Bk.build(), std({ color: 0x3a3a38, roughness: 0.7 }));
    bk.castShadow = true;
    group.add(bk);
    group.userData.sign = sm;
  }
  // jet bridges
  const JB = new Geo({ color: 3 }),
    JG = new Geo();
  const LG = [0.62, 0.64, 0.65],
    DG = [0.2, 0.21, 0.22];
  for (const b of A.bridges) {
    const p = b.p;
    if (p.length < 2) continue;
    let t0 = 1e9;
    for (const q of [p[0], p[p.length - 1]]) t0 = Math.min(t0, sdf(6, q[0], q[1]));
    if (sdf(6, ...p[0]) > sdf(6, ...p[p.length - 1])) p.reverse();
    const y = 4.9;
    let len = 0;
    for (let i = 0; i + 1 < p.length; i++) {
      const a = p[i],
        c = p[i + 1],
        L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (L < 0.6) continue;
      len += L;
      const rot = Math.atan2(c[0] - a[0], c[1] - a[1]),
        mx = (a[0] + c[0]) / 2,
        mz = (a[1] + c[1]) / 2,
        g = groundH(mx, mz);
      const last = i === p.length - 2;
      JB.box(mx, g + y, mz, 3, 2.9, L, rot, { color: LG });
      JB.box(mx, g + y + 1.52, mz, 3.2, 0.14, L + 0.1, rot, { color: DG });
      JB.box(mx, g + y - 1.5, mz, 2.4, 0.25, L, rot, { color: DG });
      for (const s of [-1, 1]) {
        const ox = Math.cos(rot) * s * 1.52,
          oz = -Math.sin(rot) * s * 1.52;
        const A0 = [a[0] + ox, g + y - 0.3, a[1] + oz],
          B0 = [c[0] + ox, g + y - 0.3, c[1] + oz];
        const [q0, q1] = s > 0 ? [B0, A0] : [A0, B0];
        JG.quad(
          q0,
          q1,
          [q1[0], q1[1] + 1.2, q1[2]],
          [q0[0], q0[1] + 1.2, q0[2]],
          [Math.cos(rot) * s, 0, -Math.sin(rot) * s],
          [0, 0, L, 0, L, 1, 0, 1],
        );
      }
      addWall(a[0], a[1], c[0], c[1], g + y - 1.6, g + y + 1.6);
      if (i > 0 || p.length === 2) {
        JB.cyl(a[0], g, a[1], 0.45, 0.45, y - 1.4, 10, { color: LG });
        JB.cyl(a[0], g + y - 1.6, a[1], 2.1, 2.1, 3.3, 16, { color: LG });
      }
      if (last) {
        JB.box(c[0], g + y, c[1], 4, 3.2, 3.6, rot, { color: DG });
        const wx = a[0] + (c[0] - a[0]) * 0.82,
          wz = a[1] + (c[1] - a[1]) * 0.82;
        for (const s of [-1, 1]) {
          JB.box(wx + Math.cos(rot) * s * 1.9, g + 2.2, wz - Math.sin(rot) * s * 1.9, 0.35, 3.6, 0.35, rot, {
            color: DG,
          });
          JB.box(wx + Math.cos(rot) * s * 1.9, g + 0.55, wz - Math.sin(rot) * s * 1.9, 0.5, 1.1, 1.1, rot, {
            color: [0.03, 0.03, 0.03],
          });
        }
        JB.box(wx, g + 0.8, wz, 3.8, 0.3, 0.4, rot, { color: [0.7, 0.5, 0.05] });
        addWall(
          wx - Math.cos(rot) * 2,
          wz + Math.sin(rot) * 2,
          wx + Math.cos(rot) * 2,
          wz - Math.sin(rot) * 2,
          g,
          g + 3.6,
        );
      }
    }
  }
  {
    const m = std({ vertexColors: true, roughness: 0.55, metalness: 0.1 });
    const o = bigCaster(new THREE.Mesh(JB.build(), m));
    o.receiveShadow = true;
    group.add(cells(o, 250));
    const gm = new THREE.MeshStandardMaterial({
      color: 0x0c1418,
      roughness: 0.06,
      metalness: 0.3,
      emissive: 0xffd9a0,
      emissiveIntensity: 0,
    });
    group.add(new THREE.Mesh(JG.build(), gm));
    group.userData.jg = gm;
  }
  // apron floodlight masts between stands and the terminal line
  const masts = [];
  for (const s of A.stands) {
    const sx = Math.sin(s.h),
      sz = -Math.cos(s.h),
      x = s.x + sx * 11 - sz * 21,
      z = s.z + sz * 11 + sx * 21;
    if (
      sdf(6, x, z) < 1.5 ||
      sdf(1, x, z) < 14 ||
      sdf(0, x, z) < 14 ||
      masts.some((m) => Math.hypot(m[0] - x, m[1] - z) < 62)
    )
      continue;
    const ok = (X, Z) => sdf(3, X, Z) > 1.2 && sdf(7, X, Z) > 1.2 && sdf(6, X, Z) > 1 && sdf(1, X, Z) > 13;
    let at = ok(x, z) ? [x, z] : null;
    for (let r = 1.5; !at && r < 13; r += 1.5)
      for (let k = 0; k < 12 && !at; k++) {
        const a = (k * Math.PI) / 6,
          X = x + Math.cos(a) * r,
          Z = z + Math.sin(a) * r;
        if (ok(X, Z)) at = [X, Z];
      }
    if (at) masts.push([...at, s.h + Math.PI]);
  } // never in a service road
  const FL = new Geo();
  for (const [x, z, h] of masts) {
    const g = groundH(x, z),
      H = 24;
    S.cyl(x, g, z, 0.32, 0.16, H, 10);
    S.box(x, g + H, z, 4.6, 0.3, 0.5, -h);
    const fx = Math.sin(h),
      fz = -Math.cos(h);
    for (let i = -2; i <= 2; i++) {
      const ox = -fz * i * 0.95,
        oz = fx * i * 0.95;
      FL.box(x + ox + fx * 0.3, g + H - 0.1, z + oz + fz * 0.3, 0.7, 0.12, 0.55, -h);
      mk(x + ox + fx * 0.4, H - 0.3, z + oz + fz * 0.4, [1, 0.95, 0.84], 5, 0, 0, 0, 2);
    }
    addWall(x - 0.3, z, x + 0.3, z, g, g + H);
  }
  {
    const m = new THREE.MeshStandardMaterial({ color: 0x8a8c8c, emissive: 0xfff0d8, emissiveIntensity: 0 });
    group.add(new THREE.Mesh(FL.build(), m));
    group.userData.fl = m;
  }
  for (let i = 0; i < world.misc.lamps.length; i += 2) {
    const x = world.misc.lamps[i],
      z = world.misc.lamps[i + 1],
      g = groundH(x, z);
    S.cyl(x, g, z, 0.09, 0.06, 8.5, 6);
    mk(x, 8.4, z, [1, 0.85, 0.6], 2.5, 0, 0, 0, 2);
  }
  {
    const o = new THREE.Mesh(S.build(), std({ color: 0xa3a6a6, roughness: 0.5, metalness: 0.4 }));
    o.castShadow = o.receiveShadow = true;
    group.add(o);
  }
  // control tower (Airservices tower, south-west of the field) and the radar tower
  const T = new Geo(),
    TG = new Geo();
  const tower = (x, z, H) => {
    const g = groundH(x, z);
    T.cyl(x, g - 1, z, 3.6, 2.7, H - 10, 24);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283;
      T.box(x + Math.cos(a) * 3.2, g + (H - 10) / 2, z + Math.sin(a) * 3.2, 0.5, H - 10, 0.5, -a);
    }
    T.cyl(x, g + H - 11, z, 2.7, 6.4, 3.2, 32, undefined, false);
    T.cyl(x, g + H - 7.8, z, 6.4, 6.4, 1.6, 32);
    T.cyl(x, g + H - 6.2, z, 7.1, 7.1, 0.3, 32);
    const ring = (y0, r0, y1, r1, n) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.2832,
          b = ((i + 1) / n) * 6.2832,
          A = [x + Math.cos(a) * r0, y0, z + Math.sin(a) * r0],
          B = [x + Math.cos(b) * r0, y0, z + Math.sin(b) * r0],
          C = [x + Math.cos(b) * r1, y1, z + Math.sin(b) * r1],
          D = [x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1],
          m = (a + b) / 2;
        TG.quad(B, A, D, C, [Math.cos(m), -0.25, Math.sin(m)]);
        T.box(A[0] * 0.5 + D[0] * 0.5, (y0 + y1) / 2, A[2] * 0.5 + D[2] * 0.5, 0.12, y1 - y0, 0.12, -a);
      }
    };
    ring(g + H - 5.9, 5.6, g + H - 2.1, 6.7, 16);
    T.cyl(x, g + H - 2.1, z, 7.4, 7.2, 0.7, 32);
    T.cyl(x, g + H - 1.4, z, 3, 2.6, 1.2, 20);
    T.cyl(x, g + H - 0.2, z, 0.12, 0.05, 9, 6);
    for (const o of [-1.5, 1.5]) T.cyl(x + o, g + H - 0.2, z + 1, 0.05, 0.03, 5, 5);
    for (let i = 0; i < 90; i++) {
      const a = i * 0.42,
        y = g + (i * (H - 13)) / 90,
        r = 5.1;
      T.box(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 2.6, 0.08, 1.5, -a);
      if (i % 2 === 0) T.cyl(x + Math.cos(a) * 6.3, y, z + Math.sin(a) * 6.3, 0.03, 0.03, 1.1, 4);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283;
      T.cyl(x + Math.cos(a) * 6.45, g, z + Math.sin(a) * 6.45, 0.12, 0.12, H - 11, 6);
    }
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * 6.2832,
        b = ((i + 1) / 20) * 6.2832;
      addWall(
        x + Math.cos(a) * 6.5,
        z + Math.sin(a) * 6.5,
        x + Math.cos(b) * 6.5,
        z + Math.sin(b) * 6.5,
        g,
        g + H - 6.4,
      );
    }
    addRoof(
      [...Array(20)].flatMap((_, i) => [
        x + Math.cos((i / 20) * 6.283) * 7.1,
        z + Math.sin((i / 20) * 6.283) * 7.1,
      ]),
      g + H - 5.9,
    );
    mk(x, H + 8.9, z, L_R, 5, 0, 0, 0, 3);
    return g + H;
  };
  const cab = tower(-760, 212, 45);
  group.userData.cab = new V3(-760, cab - 3.6, 212);
  {
    const x = 348,
      z = -72,
      g = groundH(x, z);
    for (const [a, b] of [
      [-4, -4],
      [4, -4],
      [4, 4],
      [-4, 4],
    ])
      T.cyl(x + a, g, z + b, 0.35, 0.3, 46, 8);
    for (let y = 6; y < 46; y += 6.5) {
      T.box(x, g + y, z - 4, 8, 0.3, 0.3);
      T.box(x, g + y, z + 4, 8, 0.3, 0.3);
      T.box(x - 4, g + y, z, 0.3, 0.3, 8);
      T.box(x + 4, g + y, z, 0.3, 0.3, 8);
    }
    T.cyl(x, g + 46, z, 6, 6, 3.4, 24);
    mk(x, 54, z, L_R, 4, 0, 0, 0, 3);
    const rg = new Geo();
    rg.box(0, 0.9, 0, 9.5, 1.7, 0.25);
    rg.box(0, 0, 0.7, 1, 1, 1.4);
    rg.box(0, 1.2, 1.5, 0.5, 0.5, 0.5);
    const rm = bigCaster(new THREE.Mesh(rg.build(), std({ color: 0xc8553a, roughness: 0.5 })));
    rm.position.set(x, g + 50.3, z);
    group.add(rm);
    group.userData.radar = rm;
    addWall(x - 4, z - 4, x + 4, z - 4, g, g + 46);
    addWall(x - 4, z + 4, x + 4, z + 4, g, g + 46);
    addWall(x - 4, z - 4, x - 4, z + 4, g, g + 46);
    addWall(x + 4, z - 4, x + 4, z + 4, g, g + 46);
  }
  // glide-slope masts + localiser arrays at each runway end
  for (const r of A.runways) {
    const dx = (r.b[0] - r.a[0]) / r.len,
      dz = (r.b[1] - r.a[1]) / r.len,
      rot = Math.atan2(dx, dz);
    for (const [o, f] of [
      [r.a, -1],
      [r.b, 1],
    ]) {
      const d = r.ids[0] === '07' ? 130 : 215,
        x = o[0] + dx * d * f,
        z = o[1] + dz * d * f;
      if (rawH(x, z) < 0.5) continue;
      for (let i = -7; i <= 7; i++) {
        const px = x - dz * i * 2.2,
          pz = z + dx * i * 2.2;
        T.cyl(px, groundH(px, pz), pz, 0.05, 0.05, 2.2, 5);
        T.box(px, groundH(px, pz) + 2.1, pz, 0.1, 0.1, 2.8, rot);
      }
      const gx = o[0] - dx * 330 * f + dz * 120,
        gz = o[1] - dz * 330 * f - dx * 120;
      if (rawH(gx, gz) > 0.8 && sdf(1, gx, gz) > 14 && sdf(0, gx, gz) > 14) {
        T.cyl(gx, groundH(gx, gz), gz, 0.3, 0.2, 15, 6);
        T.box(gx, groundH(gx, gz) + 1.3, gz + 4, 3, 2.6, 2.4, rot);
        for (const y of [5, 9.5, 14]) T.box(gx, groundH(gx, gz) + y, gz, 1.8, 0.5, 0.4, rot);
      }
    }
  }
  {
    const o = bigCaster(new THREE.Mesh(T.build(), std({ color: 0xd6d5cf, roughness: 0.75 })));
    o.receiveShadow = true;
    group.add(cells(o, 600));
    const gm = new THREE.MeshStandardMaterial({
      color: 0x11262a,
      roughness: 0.05,
      metalness: 0.5,
      side: THREE.DoubleSide,
      emissive: 0x203028,
      emissiveIntensity: 0,
    });
    group.add((group.userData.glass = new THREE.Mesh(TG.build(), gm)));
  }
  // perimeter fence
  {
    const F = new Geo(),
      fm = new THREE.MeshStandardMaterial({
        color: 0x9aa0a0,
        roughness: 0.6,
        metalness: 0.5,
        side: THREE.DoubleSide,
        alphaTest: 0.35,
        transparent: false,
      });
    const step = (p) => {
      for (let i = 0; i + 1 < p.length; i++) {
        const a = p[i],
          b = p[i + 1],
          L = Math.hypot(b[0] - a[0], b[1] - a[1]),
          n = Math.max(1, Math.ceil(L / 4));
        for (let k = 0; k < n; k++) {
          const x0 = a[0] + ((b[0] - a[0]) * k) / n,
            z0 = a[1] + ((b[1] - a[1]) * k) / n,
            x1 = a[0] + ((b[0] - a[0]) * (k + 1)) / n,
            z1 = a[1] + ((b[1] - a[1]) * (k + 1)) / n,
            m = [(x0 + x1) / 2, (z0 + z1) / 2];
          if (
            [[x0, z0], m, [x1, z1]].some(
              (q) =>
                rawH(...q) < 0.3 ||
                sdf(7, ...q) < 0.5 ||
                sdf(3, ...q) < 0.3 ||
                sdf(6, ...q) < 0.3 ||
                sdf(4, ...q) < 1,
            )
          )
            continue;
          const g0 = groundH(x0, z0),
            g1 = groundH(x1, z1),
            nx = (-(z1 - z0) * n) / L,
            nz = ((x1 - x0) * n) / L,
            l = L / n;
          F.quad(
            [x0, g0, z0],
            [x1, g1, z1],
            [x1, g1 + 2.7, z1],
            [x0, g0 + 2.7, z0],
            [nx, 0, nz],
            [0, 0, l, 0, l, 2.7, 0, 2.7],
          );
          addWall(x0, z0, x1, z1, Math.min(g0, g1), Math.max(g0, g1) + 2.7);
        }
      }
    };
    step([...A.adrm, A.adrm[0]]);
    patch(fm, 'fence', (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vF;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=uv;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vF;')
        .replace(
          '#include <map_fragment>',
          'vec2 q=vec2(vF.x+vF.y,vF.x-vF.y)*14.; vec2 w=fwidth(q); vec2 l=abs(fract(q)-.5); float a=max(smoothstep(.40-w.x*.5,.47,l.x),smoothstep(.40-w.y*.5,.47,l.y)); float far=smoothstep(.35,1.2,max(w.x,w.y)); a=mix(a,step(.62,fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453)),far); float po=step(fract(vF.x/3.),.022)+step(2.62,vF.y); a=max(a,po); diffuseColor.a=a;',
        )
        .replace('#include <map_pars_fragment>', '');
    });
    const o = new THREE.Mesh(F.build(), fm);
    o.castShadow = false;
    o.receiveShadow = true;
    group.add(o);
    group.userData.fence = o;
  }
  // windsocks
  const socks = [];
  {
    const c = canvasTex(64, 16, (g, w, h) => {
      for (let i = 0; i < 5; i++) {
        g.fillStyle = i % 2 ? '#f4f4f0' : '#f06a1c';
        g.fillRect((i * w) / 5, 0, w / 5 + 1, h);
      }
    });
    const sg = new THREE.CylinderGeometry(0.45, 0.22, 3.6, 14, 8, true);
    sg.rotateZ(Math.PI / 2);
    sg.translate(1.8, 0, 0);
    const sm = std({ map: c, side: THREE.DoubleSide, roughness: 0.9 });
    const pg = new Geo();
    pg.cyl(0, 0, 0, 0.09, 0.06, 6.4, 8);
    const pgb = pg.build(),
      pmm = std({ color: 0xf2f2ee });
    const uv = sg.attributes.uv,
      po = sg.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, po.getX(i) / 3.6, 0.5);
    const spots = A.windsocks.length ? A.windsocks : [[-300, -900]];
    for (const [x, z] of spots) {
      if (Math.abs(x) > 2500 || Math.abs(z) > 3500) continue;
      const o = new THREE.Group();
      o.position.set(x, groundH(x, z), z);
      const p = new THREE.Mesh(pgb, pmm),
        s = new THREE.Mesh(sg, sm);
      p.castShadow = s.castShadow = true;
      s.position.y = 6.2;
      s.rotation.order = 'YZX';
      o.add(p, s);
      group.add(o);
      socks.push(s);
    }
  }
  // light sprites
  const N = lights.length,
    pos = new Float32Array(N * 3),
    col = new Float32Array(N * 3),
    dir = new Float32Array(N * 4),
    sz = new Float32Array(N * 2);
  lights.forEach((l, i) => {
    const [x, y, z, c, I, dx, dz, sp, kind = 0] = l;
    pos.set([x, groundH(x, z) + y, z], i * 3);
    col.set(c, i * 3);
    dir.set([dx, dz, sp, kind], i * 4);
    sz.set([I, (i * 0.618) % 1], i * 2);
  });
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  lg.setAttribute('aC', new THREE.BufferAttribute(col, 3));
  lg.setAttribute('aD', new THREE.BufferAttribute(dir, 4));
  lg.setAttribute('aS', new THREE.BufferAttribute(sz, 2));
  const lu = {
    uFogB: G_U.uFogB,
    uH: { value: 1080 },
    uOn: G_U.uLamp,
    uLow: { value: 0 },
    uTime: G_U.uTime,
    uExpI: { value: 1 },
  };
  const lm = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: lu,
    vertexShader: `attribute vec3 aC; attribute vec4 aD; attribute vec2 aS; uniform float uH,uOn,uLow,uTime,uExpI,uFogB; varying vec3 vC; void main(){ vec4 mv=viewMatrix*vec4(position,1.); float d=length(mv.xyz); vec3 toC=normalize(cameraPosition-position); float k=max(uOn,uLow); vec3 c=aC; float kind=aD.w; if(kind>9.5){ float an=degrees(asin(toC.y)); float set=2.5+(kind-10.)*.33; float w=smoothstep(set-.03,set+.03,an); c=mix(vec3(1.,.02,.01),vec3(1.,.95,.9),w); k=max(k,.55); } if(kind>2.5&&kind<9.5) k=max(k,.25)*(.35+.65*smoothstep(.2,.9,sin(uTime*2.6))); if(aD.x!=0.||aD.y!=0.){ float f=dot(toC.xz/max(length(toC.xz),.001),aD.xy); k*=smoothstep(aD.z-.1,aD.z+.35,f); } float r=(kind>1.5&&kind<2.5?.5:.14)*(1.+.4*aS.x); float px=r*uH*projectionMatrix[1][1]/d*3.; float mn=2.1*uH/1080.; float s=max(px,mn); vC=c*aS.x*k*uExpI*min(1.,(px*px)/(mn*mn)*9.+.10)*(d<2.?0.:1.)*exp(-d*uFogB); gl_PointSize=min(s*1.6,90.); mv.xyz*=1.-min(1.5,d*.3)/d; gl_Position=projectionMatrix*mv; /* drawn slightly nearer, so the ground does not slice the glow in half */ if(k<.01) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p); if(r>1.) discard; float g=exp(-r*5.)+2.*smoothstep(.22,.0,r); gl_FragColor=vec4(vC*g*1.6,1.); }`,
  });
  const pts = new THREE.Points(lg, lm);
  pts.frustumCulled = false;
  pts.renderOrder = 20;
  group.add(pts);
  console.log('airfield lights', N, 'signs', signs.length, 'masts', masts.length);
  return {
    group,
    masts,
    update(t, wx, lamp, eng) {
      const wa = ((wx.wdir + 180) * Math.PI) / 180,
        sp = Math.min(1, wx.wspd / 15);
      lu.uH.value = eng.H;
      lu.uLow.value = wx.vis < 6000 ? 0.7 : 0;
      lu.uExpI.value = (0.32 / Math.max(0.3, eng.mFinal.uniforms.uExp.value)) * 1.5;
      socks.forEach((s, i) => {
        s.rotation.y = -wa + Math.PI / 2 + Math.sin(t * 1.3 + i) * 0.09;
        s.rotation.z = -(1 - sp) * 1.15 + Math.sin(t * 5 + i * 2) * 0.05 * sp;
      });
      if (group.userData.radar) group.userData.radar.rotation.y = -t * 1.5;
      group.userData.sign.emissiveIntensity = lamp * 0.55;
      group.userData.fl.emissiveIntensity = lamp * 9;
      group.userData.jg.emissiveIntensity = lamp * 0.35;
    },
  };
}
