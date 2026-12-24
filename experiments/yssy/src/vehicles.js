import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { Geo, std, lampPatch, patch } from './world.js';
import { bigCaster } from './engine.js';
const V = (...a) => new THREE.Vector3(...a);
// Body shell from cross-sections along z (front = -z). st: [z, bottom, belt, top, halfWidth, halfTop, flags]; flag g = glass in the segment that starts here, w = windscreen (top face is glass too).
function shell(st, crown = 0.035) {
  const paint = [],
    glass = [],
    ring = (s) => {
      const [z, b, h, t, w, wt] = s;
      return [
        [0, b, z],
        [w * 0.9, b, z],
        [w * 0.985, b + 0.1, z],
        [w, b + (h - b) * 0.55, z],
        [w * 0.975, h, z],
        [wt, t - 0.035, z],
        [wt * 0.84, t + crown * 0.5, z],
        [0, t + crown, z],
      ];
    };
  const tri = (A, a, b, c) => A.push(...a, ...b, ...c),
    quad = (A, a, b, c, d) => {
      tri(A, a, b, c);
      tri(A, a, c, d);
    },
    m = (p) => [-p[0], p[1], p[2]];
  for (let i = 0; i + 1 < st.length; i++) {
    const A = ring(st[i]),
      B = ring(st[i + 1]),
      f = st[i][6] || '';
    for (let k = 0; k < 7; k++) {
      const g = (f.includes('g') && k === 4) || (f.includes('w') && k >= 4) ? glass : paint;
      quad(g, A[k], A[k + 1], B[k + 1], B[k]);
      quad(g, m(A[k]), m(B[k]), m(B[k + 1]), m(A[k + 1]));
    }
  }
  for (const [e, fl] of [
    [0, 0],
    [st.length - 1, 1],
  ]) {
    const R = ring(st[e]),
      c = [0, (st[e][1] + st[e][3]) / 2, st[e][0]];
    for (let k = 0; k < 7; k++) {
      fl
        ? (tri(paint, c, R[k], R[k + 1]), tri(paint, c, m(R[k + 1]), m(R[k])))
        : (tri(paint, c, R[k + 1], R[k]), tri(paint, c, m(R[k]), m(R[k + 1])));
    }
  }
  const mk = (a) => {
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((a.length / 3) * 2), 2));
    g.computeVertexNormals();
    const c = toCreasedNormals(g, 0.72);
    return c;
  };
  return [mk(paint), glass.length ? mk(glass) : null];
}
const noIdx = (g) => {
  const o = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k);
  return o;
};
const cat = (l) => mergeGeometries(l.filter(Boolean).map(noIdx));
export function wheelGeo(r, w) {
  const t = new THREE.CylinderGeometry(r, r, w, 26, 1);
  t.rotateZ(Math.PI / 2);
  const t2 = new THREE.TorusGeometry(r * 0.93, r * 0.09, 8, 26);
  t2.rotateY(Math.PI / 2);
  const rims = [],
    n = 5;
  for (const s of [-1, 1]) {
    const d = new THREE.CylinderGeometry(r * 0.64, r * 0.64, 0.02, 24);
    d.rotateZ(Math.PI / 2);
    d.translate(s * (w / 2 + 0.003), 0, 0);
    rims.push(d);
    for (let i = 0; i < n; i++) {
      const b = new THREE.BoxGeometry(0.03, r * 0.6, r * 0.16);
      b.translate(0, r * 0.32, 0);
      b.rotateX((i / n) * 6.283);
      b.translate(s * (w / 2 + 0.02), 0, 0);
      rims.push(b);
    }
  }
  const a = t2.clone();
  a.translate(w * 0.42, 0, 0);
  t2.translate(-w * 0.42, 0, 0);
  return [cat([t, t2, a]), cat(rims)];
}
const box = (sx, sy, sz, x, y, z, rx = 0, ry = 0) => {
  const b = new THREE.BoxGeometry(sx, sy, sz);
  if (rx) b.rotateX(rx);
  if (ry) b.rotateY(ry);
  b.translate(x, y, z);
  return b;
};
const DEF = {
  sedan: () => ({
    n: 'Sports sedan',
    wb: 2.85,
    tr: 0.79,
    wr: 0.35,
    ww: 0.23,
    len: 4.75,
    hw: 0.93,
    mass: 1650,
    top: 68,
    acc: 7.5,
    eye: [0.37, 1.17, 0.12],
    st: [
      [-2.36, 0.34, 0.56, 0.6, 0.74, 0.6],
      [-2.25, 0.24, 0.66, 0.74, 0.87, 0.7],
      [-1.5, 0.2, 0.76, 0.84, 0.92, 0.78],
      [-0.98, 0.2, 0.86, 0.95, 0.93, 0.8, 'gw'],
      [-0.32, 0.2, 0.9, 1.4, 0.93, 0.62, 'g'],
      [0.3, 0.2, 0.92, 1.44, 0.93, 0.62],
      [0.38, 0.2, 0.92, 1.44, 0.93, 0.62, 'g'],
      [1.0, 0.2, 0.94, 1.38, 0.92, 0.61, 'gw'],
      [1.75, 0.22, 0.97, 1.05, 0.9, 0.72],
      [2.22, 0.28, 0.95, 1.03, 0.87, 0.7],
      [2.36, 0.4, 0.8, 0.86, 0.8, 0.62],
    ],
  }),
  suv: () => ({
    n: 'SUV',
    wb: 2.75,
    tr: 0.8,
    wr: 0.37,
    ww: 0.24,
    len: 4.65,
    hw: 0.94,
    mass: 1900,
    top: 55,
    acc: 5.2,
    eye: [0.38, 1.42, 0.1],
    st: [
      [-2.3, 0.42, 0.72, 0.78, 0.76, 0.62],
      [-2.2, 0.3, 0.86, 0.94, 0.9, 0.72],
      [-1.4, 0.26, 0.98, 1.06, 0.94, 0.8],
      [-0.98, 0.26, 1.04, 1.13, 0.94, 0.8, 'gw'],
      [-0.38, 0.26, 1.08, 1.64, 0.94, 0.66, 'g'],
      [0.46, 0.26, 1.1, 1.7, 0.94, 0.67],
      [0.54, 0.26, 1.1, 1.7, 0.94, 0.67, 'g'],
      [1.32, 0.26, 1.11, 1.68, 0.94, 0.66],
      [1.4, 0.26, 1.11, 1.68, 0.94, 0.66, 'g'],
      [1.75, 0.26, 1.12, 1.64, 0.93, 0.65, 'gw'],
      [2.18, 0.32, 1.1, 1.2, 0.9, 0.76],
      [2.3, 0.45, 0.95, 1.0, 0.84, 0.7],
    ],
  }),
  ute: () => ({
    n: 'Airfield safety ute',
    wb: 3.2,
    tr: 0.82,
    wr: 0.4,
    ww: 0.26,
    len: 5.35,
    hw: 0.97,
    mass: 2200,
    top: 50,
    acc: 5,
    eye: [0.4, 1.52, -0.18],
    amber: 1,
    st: [
      [-2.62, 0.5, 0.86, 0.92, 0.8, 0.66],
      [-2.5, 0.36, 1.0, 1.08, 0.94, 0.76],
      [-1.65, 0.32, 1.08, 1.16, 0.97, 0.82],
      [-1.2, 0.32, 1.12, 1.2, 0.97, 0.82, 'gw'],
      [-0.6, 0.32, 1.15, 1.76, 0.97, 0.7, 'g'],
      [0.08, 0.32, 1.16, 1.8, 0.97, 0.7],
      [0.16, 0.32, 1.16, 1.8, 0.97, 0.7, 'g'],
      [0.72, 0.32, 1.16, 1.76, 0.97, 0.7, 'w'],
      [0.84, 0.32, 1.12, 1.18, 0.97, 0.86],
      [0.9, 0.36, 0.6, 0.7, 0.95, 0.9],
    ],
    extra: (p, d) => {
      for (const s of [-1, 1]) {
        p.push(box(0.07, 0.52, 1.78, s * 0.93, 0.93, 1.78));
      }
      p.push(box(1.86, 0.52, 0.07, 0, 0.93, 2.66));
      d.push(
        box(1.84, 0.06, 1.8, 0, 0.7, 1.78),
        box(1.7, 0.3, 0.4, 0, 0.85, 1.1),
        box(1.96, 0.16, 0.2, 0, 0.55, 2.74),
        box(1.7, 0.05, 0.06, 0, 1.42, 0.98),
      );
    },
  }),
  van: () => ({
    n: 'Van',
    wb: 3.0,
    tr: 0.8,
    wr: 0.36,
    ww: 0.23,
    len: 5.1,
    hw: 0.98,
    mass: 2300,
    top: 42,
    acc: 3.5,
    eye: [0.4, 1.6, -1.1],
    st: [
      [-2.5, 0.4, 0.8, 0.88, 0.84, 0.7],
      [-2.4, 0.3, 1.0, 1.1, 0.95, 0.78, 'gw'],
      [-1.65, 0.28, 1.14, 1.92, 0.98, 0.8, 'g'],
      [-0.6, 0.28, 1.16, 2.0, 0.98, 0.82],
      [2.35, 0.28, 1.16, 1.98, 0.98, 0.82],
      [2.5, 0.4, 1.1, 1.8, 0.94, 0.78],
    ],
  }),
  bus: () => ({
    n: 'Airport bus',
    wb: 6.1,
    tr: 1.05,
    wr: 0.5,
    ww: 0.3,
    len: 12.2,
    hw: 1.27,
    mass: 12500,
    top: 27,
    acc: 1.7,
    eye: [0.68, 2.05, -5.0],
    st: [
      [-6.1, 0.4, 1.1, 2.85, 1.16, 1.0],
      [-6.02, 0.3, 1.15, 3.0, 1.26, 1.1, 'g'],
      [-5.0, 0.28, 1.2, 3.05, 1.27, 1.14, 'g'],
      [-2.5, 0.28, 1.2, 3.05, 1.27, 1.14, 'g'],
      [0, 0.28, 1.2, 3.05, 1.27, 1.14, 'g'],
      [2.5, 0.28, 1.2, 3.05, 1.27, 1.14, 'g'],
      [4.6, 0.28, 1.2, 3.05, 1.27, 1.14],
      [6.0, 0.3, 1.2, 3.0, 1.26, 1.1],
      [6.1, 0.45, 1.2, 2.85, 1.18, 1.0],
    ],
    extra: (p, d, g) => {
      g.push(box(2.1, 1.35, 0.03, 0, 1.95, -6.09, -0.04));
      d.push(box(1.5, 0.3, 0.04, 0, 2.78, -6.1));
    },
  }),
  tug: () => ({
    n: 'Pushback tug',
    wb: 3.4,
    tr: 1.12,
    wr: 0.6,
    ww: 0.45,
    len: 7.2,
    hw: 1.5,
    mass: 32000,
    top: 8.6,
    acc: 1.3,
    eye: [0.62, 2.05, -1.9],
    amber: 1,
    st: [
      [-3.6, 0.45, 0.95, 1.0, 1.36, 1.3],
      [-3.5, 0.35, 1.1, 1.16, 1.5, 1.42],
      [3.5, 0.35, 1.1, 1.16, 1.5, 1.42],
      [3.6, 0.5, 0.95, 1.0, 1.36, 1.3],
    ],
    extra: (p, d, g) => {
      p.push(box(2.3, 0.12, 1.7, 0, 2.5, -1.9));
      g.push(box(2.24, 0.95, 1.62, 0, 1.92, -1.9));
      for (const [x, z] of [
        [-1.1, -2.7],
        [1.1, -2.7],
        [-1.1, -1.1],
        [1.1, -1.1],
      ])
        d.push(box(0.09, 1.2, 0.09, x, 1.85, z));
      d.push(
        box(2.4, 0.5, 2.2, 0, 1.35, 1.4),
        box(0.5, 0.22, 0.7, 0, 0.62, -3.9),
        box(0.4, 0.2, 0.5, 0, 0.62, 3.85),
      );
    },
  }),
  tanker: () => ({
    n: 'Fuel tanker',
    wb: 5.2,
    tr: 1.0,
    wr: 0.5,
    ww: 0.32,
    len: 10,
    hw: 1.25,
    mass: 18000,
    top: 24,
    acc: 1.4,
    eye: [0.6, 2.25, -4.0],
    amber: 1,
    axles: [-3.3, 2.4, 3.7],
    st: [
      [-5, 0.5, 1.3, 1.36, 1.14, 1.05],
      [-4.92, 0.42, 1.45, 1.62, 1.22, 1.1, 'gw'],
      [-4.5, 0.42, 1.5, 2.75, 1.25, 1.1, 'g'],
      [-3.1, 0.42, 1.5, 2.8, 1.25, 1.12],
      [-3.0, 0.5, 0.9, 0.95, 1.1, 1.0],
      [4.9, 0.6, 0.9, 0.95, 1.1, 1.0],
    ],
    extra: (p, d, g, w) => {
      const c = new THREE.CylinderGeometry(1.12, 1.12, 7.4, 28);
      c.rotateX(Math.PI / 2);
      c.scale(1.08, 0.86, 1);
      c.translate(0, 1.95, 1.1);
      w.push(c);
      d.push(box(0.5, 0.06, 7, 0, 2.95, 1.1), box(2.3, 0.5, 0.9, 0, 0.85, -2.2));
    },
  }),
  truck: () => ({
    n: 'Catering truck',
    wb: 4.6,
    tr: 1.0,
    wr: 0.46,
    ww: 0.3,
    len: 8.6,
    hw: 1.22,
    mass: 11000,
    top: 25,
    acc: 1.7,
    eye: [0.6, 2.1, -3.2],
    axles: [-2.6, 2.3],
    st: [
      [-4.3, 0.5, 1.2, 1.26, 1.1, 1.0],
      [-4.2, 0.4, 1.35, 1.5, 1.2, 1.08, 'gw'],
      [-3.8, 0.4, 1.4, 2.5, 1.22, 1.08, 'g'],
      [-2.5, 0.4, 1.4, 2.55, 1.22, 1.1],
      [-2.4, 0.5, 0.85, 0.9, 1.1, 1.0],
      [4.2, 0.55, 0.85, 0.9, 1.1, 1.0],
    ],
    extra: (p, d, g, w) => {
      w.push(box(2.46, 2.35, 6.4, 0, 2.2, 1.0));
      d.push(box(2.3, 0.1, 1.4, 0, 3.45, -2.6));
    },
  }),
  bagtug: () => ({
    n: 'Baggage tractor',
    wb: 1.7,
    tr: 0.62,
    wr: 0.3,
    ww: 0.2,
    len: 3,
    hw: 0.72,
    mass: 3000,
    top: 8,
    acc: 1.8,
    eye: [0.2, 1.5, 0.5],
    amber: 1,
    st: [
      [-1.5, 0.3, 0.62, 0.66, 0.62, 0.55],
      [-1.42, 0.22, 0.84, 0.9, 0.72, 0.64],
      [-0.35, 0.2, 0.92, 0.98, 0.72, 0.66],
      [-0.25, 0.2, 0.5, 0.55, 0.72, 0.7],
      [1.3, 0.2, 0.5, 0.55, 0.72, 0.7],
      [1.5, 0.3, 0.5, 0.54, 0.66, 0.6],
    ],
    extra: (p, d) => {
      p.push(box(1.36, 0.07, 1.7, 0, 1.92, 0.5));
      for (const [x, z] of [
        [-0.6, -0.28],
        [0.6, -0.28],
        [-0.6, 1.25],
        [0.6, 1.25],
      ])
        d.push(box(0.05, 1.4, 0.05, x, 1.2, z));
      d.push(box(1.1, 0.14, 0.5, 0, 0.8, 0.6), box(1.1, 0.5, 0.12, 0, 1.1, 0.9));
    },
  }),
};
const cache = {};
const M = {};
const mat = () => {
  if (M.glass) return M;
  M.glass = lampPatch(
    new THREE.MeshStandardMaterial({
      color: 0x0b1216,
      roughness: 0.04,
      metalness: 0.3,
      transparent: true,
      opacity: 0.62,
    }),
  );
  M.glassO = lampPatch(new THREE.MeshStandardMaterial({ color: 0x0a0f12, roughness: 0.06, metalness: 0.4 }));
  M.dark = std({ color: 0x17191b, roughness: 0.75 });
  M.tyre = std({ color: 0x141414, roughness: 0.92 });
  M.rim = std({ color: 0xaeb3b6, roughness: 0.3, metalness: 0.75 });
  M.white = std({ color: 0xe9ebea, roughness: 0.45 });
  M.chrome = std({ color: 0xd4d8da, roughness: 0.16, metalness: 0.95 });
  M.head = new THREE.MeshStandardMaterial({
    color: 0xdfe6ea,
    roughness: 0.1,
    emissive: 0xfff4de,
    emissiveIntensity: 0.3,
  });
  M.tail = new THREE.MeshStandardMaterial({
    color: 0x6b0808,
    roughness: 0.25,
    emissive: 0xff1208,
    emissiveIntensity: 0.25,
  });
  M.amber = new THREE.MeshStandardMaterial({
    color: 0xd97a00,
    roughness: 0.3,
    emissive: 0xff8a00,
    emissiveIntensity: 0.6,
  });
  M.inner = std({ color: 0x24272a, roughness: 0.85 });
  M.seat = std({ color: 0x33373b, roughness: 0.9 });
  return M;
};
export const mats = mat;

// Helicopters build their own geometry. Ground vehicles share their exterior
// parts by kind. Both use some common materials, even inside the cabin.
export function disposeVehicle({ group, kind }) {
  const shared = new Set([...Object.values(M), ...Object.values(cache[kind] ?? {})]);
  const owned = new Set();
  group.traverse(({ geometry, material }) => {
    if (geometry && !shared.has(geometry)) owned.add(geometry);
    if (material && !shared.has(material)) {
      owned.add(material);
      if (material.map) owned.add(material.map);
    }
  });
  for (const resource of owned) resource.dispose();
  group.removeFromParent();
  group.clear();
}

// paint outside, trim fabric inside
export const carPaint = (o) =>
  patch(new THREE.MeshPhysicalMaterial({ ...o, side: THREE.DoubleSide }), 'inner', (s) => {
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\nif(!gl_FrontFacing) diffuseColor.rgb=vec3(.05,.052,.055);',
      )
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nif(!gl_FrontFacing){ metalnessFactor=0.; roughnessFactor=1.; }',
      );
  });
export function vehParts(kind) {
  if (cache[kind]) return cache[kind];
  const d = DEF[kind](),
    [p, g] = shell(d.st),
    P = [p],
    G = g ? [g] : [],
    K = [],
    Wt = [];
  d.extra?.(P, K, G, Wt);
  const f = d.st[0],
    f1 = d.st[1],
    r = d.st[d.st.length - 1],
    r1 = d.st[d.st.length - 2];
  const car = d.len < 7 && kind !== 'bagtug',
    hy = car ? f1[1] + (f1[3] - f1[1]) * 0.7 : (f1[1] + f1[3]) / 2 + 0.12,
    ty = kind === 'ute' ? 0.95 : (r1[1] + r1[3]) / 2 + (d.len > 7 ? -0.35 : 0.14),
    hx = f1[4] * 0.76,
    rz = kind === 'ute' ? 2.7 : r1[0] + (r[0] - r1[0]) * 0.4;
  const H = [],
    T = [];
  for (const s of [-1, 1]) {
    H.push(
      box(
        d.hw * (car ? 0.38 : 0.34),
        car ? 0.085 : 0.13,
        0.1,
        s * hx,
        hy,
        f1[0] - (car ? 0.015 : 0.03),
        0,
        car ? -s * 0.22 : 0,
      ),
    );
    T.push(
      car && kind !== 'ute' && kind !== 'van'
        ? box(d.hw * 0.46, 0.075, 0.07, s * d.hw * 0.66, ty + 0.02, rz + 0.055, 0, s * 0.16)
        : box(d.hw * 0.16, 0.3, 0.08, s * d.hw * 0.86, ty, rz + 0.06),
    );
  }
  if (car) {
    const zr = r[0] + (kind === 'ute' ? 1.86 : 0.012);
    Wt.push(
      box(0.37, 0.12, 0.015, 0, kind === 'ute' ? 0.62 : r[1] + 0.13, kind === 'ute' ? 2.85 : zr),
      box(0.37, 0.11, 0.015, 0, f[1] + 0.1, f[0] - 0.02),
    );
    if (kind !== 'ute')
      K.push(
        box(d.hw * 1.36, 0.15, 0.07, 0, r1[1] + 0.07, r[0] - 0.03),
        box(d.hw * 1.1, 0.02, 0.02, 0, ty + 0.1, r[0] - 0.02),
      );
    for (const s of [-1, 1]) {
      K.push(box(0.012, 0.012, 1.5, s * (d.hw + 0.001), d.eye[1] - 0.42, d.eye[2] + 0.1));
      for (const q of [-0.05, 0.85])
        K.push(box(0.02, 0.03, 0.16, s * d.hw * 0.995, d.eye[1] - 0.33, d.eye[2] + q));
    }
  }
  K.push(box(d.hw * 1.05, 0.2, 0.06, 0, f[1] + 0.14, f[0] + 0.02));
  if (d.len < 7)
    for (const s of [-1, 1]) {
      const mg = new THREE.SphereGeometry(0.1, 14, 10);
      mg.scale(1.05, 0.66, 0.55);
      mg.translate(s * (d.hw + 0.06), d.eye[1] - 0.16, d.eye[2] - 0.76);
      K.push(mg);
      Wt.push(box(0.15, 0.092, 0.006, s * (d.hw + 0.06), d.eye[1] - 0.16, d.eye[2] - 0.706));
    }
  const ax = d.axles || [-d.wb / 2, d.wb / 2];
  const off = kind === 'sedan' ? -0.02 : 0;
  const wh = [];
  for (const z of ax) for (const s of [-1, 1]) wh.push([s * d.tr, d.wr, z + off]); // wheel-arch shadow discs
  for (const [x, y, z] of wh) {
    const c = new THREE.CylinderGeometry(d.wr * 1.16, d.wr * 1.16, 0.02, 24);
    c.rotateZ(Math.PI / 2);
    c.translate(Math.sign(x) * (d.hw * 0.992), d.wr + 0.02, z);
    K.push(c);
  }
  const A = d.amber
    ? [
        box(
          d.len > 6 ? 0.5 : 1.1,
          0.1,
          0.22,
          0,
          d.st.reduce((m, s) => Math.max(m, s[3]), 0) + (kind === 'tug' ? 1.44 : kind === 'bagtug' ? 1.02 : 0.12),
          d.eye[2] + 0.1,
        ),
      ]
    : null;
  const [ty2, rim] = wheelGeo(d.wr, d.ww);
  const tl = new THREE.LatheGeometry(
    [
      [d.wr * 0.6, -d.ww / 2],
      [d.wr * 0.93, -d.ww / 2],
      [d.wr, -d.ww * 0.32],
      [d.wr, d.ww * 0.32],
      [d.wr * 0.93, d.ww / 2],
      [d.wr * 0.6, d.ww / 2],
    ].map((v) => new THREE.Vector2(...v)),
    18,
  );
  tl.rotateZ(Math.PI / 2);
  return (cache[kind] = {
    d,
    paint: cat(P),
    glass: G.length ? cat(G) : null,
    dark: cat(K),
    white: Wt.length ? cat(Wt) : null,
    head: cat(H),
    tail: cat(T),
    amber: A && cat(A),
    tyre: ty2,
    tyreLo: tl,
    rim,
    wheels: wh,
  });
}
export function makeVehicle(kind, color = 0xf2f3f3) {
  // drivable, with cabin
  const m = mat(),
    q = vehParts(kind),
    g = new THREE.Group(),
    d = q.d,
    add = (geo, mt, cast = true) => {
      if (!geo) return null;
      const o = new THREE.Mesh(geo, mt);
      o.castShadow = cast;
      o.receiveShadow = true;
      g.add(o);
      return o;
    };
  const paint = lampPatch(
    carPaint({ color, roughness: 0.32, metalness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.08 }),
  );
  add(q.paint, paint);
  const gl = add(q.glass, m.glass.clone());
  if (gl) {
    lampPatch(gl.material);
    gl.castShadow = false;
    gl.renderOrder = 6;
  }
  add(q.dark, m.dark);
  add(q.white, m.white);
  const hd = add(q.head, m.head.clone(), false),
    tl = add(q.tail, m.tail.clone(), false),
    am = add(q.amber, m.amber.clone(), false);
  const wheels = q.wheels.map(([x, y, z], i) => {
    const s = new THREE.Group(),
      r = new THREE.Group();
    s.position.set(x, y, z);
    const t = new THREE.Mesh(q.tyre, m.tyre),
      k = new THREE.Mesh(q.rim, m.rim);
    t.castShadow = true;
    r.add(t, k);
    s.add(r);
    g.add(s);
    return { steer: s, spin: r, front: i < 2 };
  });
  // cabin: seats, dash, wheel on the right (Australia drives on the left)
  const [ex, ey, ez] = d.eye,
    C = [];
  const S = [];
  for (const s of d.len > 6 ? [1] : [-1, 1]) {
    S.push(
      box(0.5, 0.14, 0.5, s * Math.abs(ex), ey - 0.62, ez + 0.12),
      box(0.48, 0.66, 0.13, s * Math.abs(ex), ey - 0.28, ez + 0.42, 0.18),
      box(0.27, 0.18, 0.09, s * Math.abs(ex), ey + 0.1, ez + 0.5, 0.1),
    );
  }
  C.push(
    box(d.hw * 1.62, 0.3, 0.34, 0, ey - 0.47, ez - 0.72),
    box(d.hw * 1.6, 0.05, 0.4, 0, ey - 0.3, ez - 0.78),
    box(d.hw * 1.7, 0.05, Math.min(2.4, d.len * 0.4), 0, ey - 0.9, ez + 0.1),
  );
  if (d.len < 6) C.push(box(0.2, 0.22, 0.9, 0, ey - 0.66, ez - 0.1));
  add(cat(C), m.inner);
  add(cat(S), m.seat);
  const sw = new THREE.Group();
  const t = new THREE.Mesh(new THREE.TorusGeometry(d.len > 7 ? 0.24 : 0.185, 0.017, 10, 32), m.inner),
    b = new THREE.Mesh(box(0.32, 0.035, 0.02, 0, 0, 0), m.inner),
    b2 = new THREE.Mesh(box(0.12, 0.1, 0.03, 0, -0.01, 0), m.dark);
  sw.add(t, b, b2);
  const sc = new THREE.Group();
  sc.position.set(ex, ey - 0.33, ez - 0.47);
  sc.rotation.x = -0.38;
  sc.add(sw);
  g.add(sc);
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 192;
  const tx = new THREE.CanvasTexture(cv);
  tx.colorSpace = THREE.SRGBColorSpace;
  const scr = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.172),
    new THREE.MeshBasicMaterial({ map: tx, toneMapped: false }),
  );
  scr.position.set(ex, ey - 0.205, ez - 0.62);
  scr.scale.setScalar(0.82);
  scr.rotation.x = -0.2;
  g.add(scr);
  scr.material.color.setScalar(0.8);
  return { kind, d, group: g, wheels, sw, head: hd, tail: tl, amber: am, paint, dash: { cv, tx, scr }, glass: gl };
}
export function drawDash(v, kmh, gear, exp = 1) {
  const g = v.dash.cv.getContext('2d');
  g.fillStyle = '#06090b';
  g.fillRect(0, 0, 512, 192);
  const arc = (x, f, c, t, u) => {
    g.lineWidth = 10;
    g.strokeStyle = '#1d252b';
    g.beginPath();
    g.arc(x, 104, 72, 2.4, 7.02);
    g.stroke();
    g.strokeStyle = c;
    g.beginPath();
    g.arc(x, 104, 72, 2.4, 2.4 + 4.62 * Math.min(1, f));
    g.stroke();
    g.fillStyle = '#f2f5f6';
    g.font = '700 46px Arial';
    g.textAlign = 'center';
    g.fillText(t, x, 116);
    g.fillStyle = '#7d8b94';
    g.font = '18px Arial';
    g.fillText(u, x, 146);
  };
  arc(100, kmh / (v.d.top * 3.6 * 1.1), '#57b7ff', String(Math.round(kmh)), 'km/h');
  arc(412, v.rpm || 0.15, (v.rpm || 0) > 0.88 ? '#ff5a3c' : '#ffc845', gear, 'gear');
  g.fillStyle = '#9fb0ba';
  g.font = '22px Arial';
  g.fillText(
    new Date().toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit', timeZone: 'Australia/Sydney' }),
    256,
    60,
  );
  g.fillText('YSSY', 256, 150);
  v.dash.tx.needsUpdate = true;
  v.dash.scr.material.color.setScalar(0.75 / exp);
}

// ---------------------------------------------------------------- helicopter (light twin, H135 class)
export function makeHeli(col1 = '#d8161d', col2 = '#f3f4f4', cockpit = true) {
  const m = mat(),
    g = new THREE.Group(),
    body = new THREE.Group();
  g.add(body);
  const L = 5.9,
    st = [],
    N = 52,
    NA = 72;
  const prof = (t) => {
    // t 0 nose .. 1 rear of cabin pod
    const hw =
        0.79 *
        Math.pow(Math.sin((Math.min(1, t * 1.9 + 0.0) * Math.PI) / 2), 0.62) *
        (t > 0.62 ? 1 - Math.pow((t - 0.62) / 0.38, 1.8) * 0.72 : 1),
      top =
        -0.18 +
        1.02 * Math.pow(Math.sin((Math.min(1, t * 2.15) * Math.PI) / 2), 0.85) -
        (t > 0.7 ? Math.pow((t - 0.7) / 0.3, 1.5) * 0.06 : 0),
      bot =
        -0.28 -
        0.55 * Math.pow(Math.sin((Math.min(1, t * 2.6) * Math.PI) / 2), 0.7) +
        (t > 0.6 ? Math.pow((t - 0.6) / 0.4, 1.5) * 1.02 : 0);
    return [Math.max(0.02, hw), top, bot];
  };
  const P = [],
    U = [],
    ip = [],
    ig = [],
    iw = [];
  const z0 = -2.35;
  for (let r = 0; r <= N; r++) {
    const t = Math.pow(r / N, 1.25),
      [hw, top, bot] = prof(t);
    for (let c = 0; c <= NA; c++) {
      const a = (c / NA) * Math.PI * 2,
        ca = Math.cos(a),
        sa = Math.sin(a),
        e = 0.82;
      P.push(
        Math.sign(sa) * Math.pow(Math.abs(sa), e) * hw,
        (top + bot) / 2 + (Math.sign(ca) * Math.pow(Math.abs(ca), e) * (top - bot)) / 2,
        z0 + t * L,
      );
      U.push(t, c / NA);
      if (r && c) {
        const k = r * (NA + 1) + c,
          q = [k - NA - 2, k - 1, k - NA - 1, k - NA - 1, k - 1, k];
        const tm = Math.pow((r - 0.5) / N, 1.25),
          am = Math.abs(((((c - 0.5) / NA) * 360 + 180) % 360) - 180);
        const frame = Math.abs(tm - 0.235) < 0.009 || (am < 2.6 && tm < 0.27);
        const gl =
          !frame &&
          ((tm < 0.235 && am > 2 && am < (tm < 0.1 ? 98 : 106)) ||
            (tm > 0.245 && tm < 0.4 && am > 34 && am < 98) ||
            (tm > 0.43 && tm < 0.6 && am > 40 && am < 92)) &&
          tm > 0.025;
        const lowG = tm < 0.13 && tm > 0.03 && am > 118 && am < 160;
        (gl || lowG ? ig : am > 112 || (tm > 0.3 && am > 100) ? iw : ip).push(...q);
      }
    }
  }
  const mkB = (idx) => {
    const o = new THREE.BufferGeometry();
    o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    o.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    o.setIndex([...ip, ...ig, ...iw]);
    o.computeVertexNormals();
    const n = o.attributes.normal;
    for (let r = 0; r <= N; r++) {
      const a = r * (NA + 1),
        b = a + NA;
      const v = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      n.setXYZ(a, v.x, v.y, v.z);
      n.setXYZ(b, v.x, v.y, v.z);
    }
    o.setIndex(idx);
    return o;
  };
  const pr = lampPatch(carPaint({ color: col1, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.06 })),
    pw = lampPatch(carPaint({ color: col2, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.06 })),
    gm = lampPatch(
      new THREE.MeshStandardMaterial({
        color: 0x1a2a30,
        roughness: 0.02,
        metalness: 0.1,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
  const add = (geo, mt, par = body, cast = true) => {
    const o = new THREE.Mesh(geo, mt);
    o.castShadow = cast;
    o.receiveShadow = true;
    par.add(o);
    return o;
  };
  add(mkB(ip), pr);
  add(mkB(iw), pw);
  const gl = add(mkB(ig), gm, body, false);
  gl.renderOrder = 8;
  // engine cowl, boom, fin, fenestron
  const lo = (pts, mt, seg = 20) => {
    const G = new Geo();
    let pv = null;
    for (const [z, y, rx, ry] of pts) {
      const row = [];
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * 6.2832;
        row.push(G.v(Math.sin(a) * rx, y + Math.cos(a) * ry, z, Math.sin(a), Math.cos(a), 0, i / seg, z));
      }
      if (pv) for (let i = 0; i < seg; i++) G.i.push(pv[i], row[i], pv[i + 1], pv[i + 1], row[i], row[i + 1]);
      pv = row;
    }
    return add(G.build(), mt);
  };
  lo(
    [
      [-0.75, 0.84, 0.02, 0.02],
      [-0.6, 0.92, 0.36, 0.16],
      [-0.1, 1.0, 0.5, 0.3],
      [0.9, 1.02, 0.52, 0.34],
      [1.7, 0.92, 0.46, 0.32],
      [2.3, 0.74, 0.3, 0.24],
      [2.75, 0.6, 0.05, 0.1],
    ],
    pr,
  );
  lo(
    [
      [1.9, 0.5, 0.3, 0.34],
      [2.7, 0.52, 0.24, 0.28],
      [4.6, 0.62, 0.17, 0.2],
      [6.3, 0.72, 0.13, 0.15],
      [6.7, 0.74, 0.12, 0.14],
    ],
    pw,
  );
  const finG = new Geo();
  finG.box(0, 1.25, 7.0, 0.1, 1.5, 0.62, 0);
  finG.box(0, 1.95, 7.32, 0.09, 0.5, 0.5, 0);
  add(finG.build(), pr);
  const ring = new THREE.TorusGeometry(0.62, 0.15, 14, 36);
  ring.rotateY(Math.PI / 2);
  ring.translate(0, 0.72, 7.05);
  add(ring, pw);
  const sk = new Geo();
  for (const s of [-1, 1]) {
    sk.box(s * 0.95, 0.62, 5.7, 1.3, 0.06, 0.42);
    sk.box(s * 1.58, 0.72, 5.75, 0.05, 0.55, 0.6);
  }
  add(sk.build(), pw);
  const fen = new THREE.Group();
  fen.position.set(0, 0.72, 7.05);
  const fb = new Geo();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 6.283 + (i % 2) * 0.1;
    fb.quad(
      [0.02, 0, 0],
      [-0.02, Math.cos(a - 0.1) * 0.5, Math.sin(a - 0.1) * 0.5],
      [0.03, Math.cos(a + 0.1) * 0.5, Math.sin(a + 0.1) * 0.5],
      [0.02, 0.01, 0.01],
      [1, 0, 0],
    );
  }
  const dk = m.dark.clone();
  dk.side = THREE.DoubleSide;
  lampPatch(dk);
  fen.add(new THREE.Mesh(fb.build(), dk));
  body.add(fen);
  // skids
  const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), 24, r, 8);
  const sg = [];
  for (const s of [-1, 1])
    sg.push(
      tube(
        [
          [s * 1.03, -1.12, -1.95],
          [s * 1.03, -1.38, -1.6],
          [s * 1.03, -1.4, -1],
          [s * 1.03, -1.4, 1.2],
        ],
        0.045,
      ),
      tube(
        [
          [0, -0.72, -0.95],
          [s * 0.5, -0.76, -0.95],
          [s * 0.92, -1.05, -0.95],
          [s * 1.03, -1.38, -0.95],
        ],
        0.04,
      ),
      tube(
        [
          [0, -0.7, 0.75],
          [s * 0.5, -0.74, 0.75],
          [s * 0.92, -1.05, 0.75],
          [s * 1.03, -1.38, 0.75],
        ],
        0.04,
      ),
      box(0.2, 0.02, 1.5, s * 0.98, -1.02, -0.4),
    );
  add(cat(sg), m.dark);
  // rotor
  const mast = new THREE.CylinderGeometry(0.09, 0.12, 0.5, 12);
  mast.translate(0, 1.5, 0.25);
  add(mast, m.dark);
  const rot = new THREE.Group();
  rot.position.set(0, 1.78, 0.25);
  const bl = new Geo();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2,
      c = Math.cos(a),
      s = Math.sin(a),
      Q = (r, w, y) => [c * r - s * w, y, s * r + c * w];
    bl.quad(Q(0.25, -0.06, 0.02), Q(1.1, -0.14, 0.03), Q(1.1, 0.14, 0.05), Q(0.25, 0.06, 0.04), [0, 1, 0]);
    bl.quad(Q(1.1, -0.14, 0.03), Q(5.1, -0.13, 0.16), Q(5.1, 0.13, 0.19), Q(1.1, 0.14, 0.05), [0, 1, 0]);
  }
  bl.cyl(0, -0.12, 0, 0.26, 0.2, 0.22, 16);
  const bm = m.dark.clone();
  bm.side = THREE.DoubleSide;
  lampPatch(bm);
  const blades = new THREE.Mesh(bl.build(), bm);
  blades.castShadow = true;
  rot.add(blades);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(5.12, 64),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uO: { value: 0 }, uA: { value: 0 } },
      vertexShader:
        'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:
        'varying vec2 vP; uniform float uO,uA; void main(){ float r=length(vP)/5.12,a=atan(vP.y,vP.x)-uA; float b=pow(.5+.5*cos(a*4.),6.); gl_FragColor=vec4(vec3(.035),uO*(.10+.30*b)*smoothstep(.04,.2,r)*smoothstep(1.,.97,r)); }',
    }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.1;
  disc.renderOrder = 9;
  rot.add(disc);
  body.add(rot);
  // cabin
  let panel = null;
  if (cockpit) {
    const S = [];
    for (const x of [-0.38, 0.38])
      for (const z of [-0.72, 0.55])
        S.push(
          box(0.46, 0.12, 0.46, x, -0.42, z),
          box(0.46, 0.72, 0.1, x, -0.06, z + 0.28, 0.12),
          box(0.26, 0.16, 0.08, x, 0.38, z + 0.33),
        );
    add(cat(S), m.seat);
    add(
      cat([
        box(1.4, 0.05, 3.3, 0, -0.62, -0.1),
        box(0.96, 0.045, 0.26, 0, 0.04, -1.55),
        box(0.94, 0.42, 0.12, 0, -0.18, -1.55, -0.2),
        box(0.26, 0.2, 0.6, 0, -0.52, -1.2),
        box(0.03, 0.5, 0.03, 0.38, -0.32, -1.06, 0.15),
        box(0.05, 0.12, 0.05, 0.38, -0.06, -1.02),
        box(0.03, 0.4, 0.03, 0.1, -0.38, -0.75, -0.8),
      ]),
      m.inner,
    );
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 432;
    const tx = new THREE.CanvasTexture(cv);
    tx.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.38),
      new THREE.MeshBasicMaterial({ map: tx, toneMapped: false }),
    );
    s.position.set(0, -0.175, -1.478);
    s.rotation.x = -0.2;
    body.add(s);
    panel = { cv, tx, s };
  }
  for (const o of [body]) o.position.y = 1.44;
  bigCaster(body);
  gl.castShadow = false;
  disc.castShadow = false;
  return {
    group: g,
    body,
    rot,
    blades,
    disc,
    fen,
    panel,
    glass: gl,
    eye: [0.38, 1.44 + 0.36, -0.62],
    skid: 0,
    lights: [
      [-1.6, 2.2, 5.75, 0],
      [1.6, 2.2, 5.75, 1],
      [0, 3.2, 7.6, 2],
      [0, 2.95, 3.0, 3],
      [0, 0.6, -1.6, 5],
    ],
  };
}
export function drawPanel(p, s, exp = 1) {
  // glass cockpit: attitude, airspeed, altitude, heading, torque
  const g = p.cv.getContext('2d'),
    W = 1024,
    H = 432;
  g.fillStyle = '#050708';
  g.fillRect(0, 0, W, H);
  g.save();
  g.beginPath();
  g.rect(12, 12, 480, 408);
  g.clip();
  g.translate(252, 200);
  g.rotate(-s.roll);
  const px = 7.2;
  g.fillStyle = '#1c6fc2';
  g.fillRect(-500, -900 + s.pitch * 57.3 * px, 1000, 900);
  g.fillStyle = '#6a4522';
  g.fillRect(-500, s.pitch * 57.3 * px, 1000, 900);
  g.strokeStyle = '#fff';
  g.fillStyle = '#fff';
  g.lineWidth = 2.5;
  g.font = '16px Arial';
  g.textAlign = 'center';
  for (let d = -40; d <= 40; d += 5) {
    const y = (s.pitch * 57.3 - d) * px;
    const w = d === 0 ? 400 : d % 10 ? 28 : 56;
    g.beginPath();
    g.moveTo(-w, y);
    g.lineTo(w, y);
    g.stroke();
    if (d && d % 10 === 0) {
      g.fillText(Math.abs(d), -w - 16, y + 5);
    }
  }
  g.restore();
  g.strokeStyle = '#ffd23c';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(162, 200);
  g.lineTo(222, 200);
  g.lineTo(236, 214);
  g.moveTo(342, 200);
  g.lineTo(282, 200);
  g.lineTo(268, 214);
  g.stroke();
  g.fillStyle = '#ffd23c';
  g.fillRect(248, 196, 8, 8);
  const tape = (x, v, l, u, st) => {
    g.fillStyle = 'rgba(5,8,10,.72)';
    g.fillRect(x, 12, 92, 408);
    g.fillStyle = '#dfe7ea';
    g.font = '18px Arial';
    g.textAlign = 'center';
    for (let k = Math.floor(v / st) - 5; k <= Math.floor(v / st) + 6; k++) {
      const y = 206 - ((k * st - v) / st) * 40;
      if (y > 20 && y < 415) g.fillText(k * st, x + 46, y);
    }
    g.fillStyle = '#000';
    g.fillRect(x + 4, 178, 84, 40);
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    g.strokeRect(x + 4, 178, 84, 40);
    g.fillStyle = '#5bffa0';
    g.font = '700 26px Arial';
    g.fillText(Math.round(v), x + 46, 207);
    g.fillStyle = '#9fb0ba';
    g.font = '15px Arial';
    g.fillText(l + ' ' + u, x + 46, 32);
  };
  tape(12, s.kt, 'IAS', 'kt', 10);
  tape(400, s.ft, 'ALT', 'ft', 100);
  g.fillStyle = '#0a0f12';
  g.fillRect(516, 12, 496, 408);
  g.save();
  g.translate(690, 220);
  g.strokeStyle = '#3c4a52';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(0, 0, 150, 0, 7);
  g.stroke();
  g.rotate(-s.hdg);
  g.fillStyle = '#e8eef0';
  g.font = '700 22px Arial';
  g.textAlign = 'center';
  for (let d = 0; d < 360; d += 30) {
    g.save();
    g.rotate((d * Math.PI) / 180);
    g.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d] ?? d / 10, 0, -124);
    g.fillRect(-1, -150, 2, 12);
    g.restore();
  }
  for (const [x, z, t] of s.tfc || []) {
    const r = Math.hypot(x, z);
    if (r > 9000) continue;
    g.fillStyle = '#ffc845';
    g.beginPath();
    g.arc((x / 9000) * 150, (z / 9000) * 150, 5, 0, 7);
    g.fill();
  }
  g.restore();
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(690, 205);
  g.lineTo(682, 232);
  g.lineTo(690, 226);
  g.lineTo(698, 232);
  g.fill();
  g.fillStyle = '#5bffa0';
  g.font = '700 28px Arial';
  g.textAlign = 'center';
  g.fillText(String(Math.round((s.hdg * 57.2958 + 360) % 360)).padStart(3, '0') + '°', 690, 52);
  const bar = (y, l, f, c, t) => {
    g.fillStyle = '#9fb0ba';
    g.font = '17px Arial';
    g.textAlign = 'left';
    g.fillText(l, 868, y - 6);
    g.fillStyle = '#1b2429';
    g.fillRect(868, y, 130, 16);
    g.fillStyle = c;
    g.fillRect(868, y, 130 * Math.max(0, Math.min(1, f)), 16);
    g.fillStyle = '#fff';
    g.textAlign = 'right';
    g.fillText(t, 998, y - 6);
  };
  bar(80, 'TRQ', s.trq, s.trq > 0.92 ? '#ff5a3c' : '#5bffa0', Math.round(s.trq * 100) + '%');
  bar(140, 'NR', s.nr, '#5bffa0', Math.round(s.nr * 100) + '%');
  bar(200, 'RALT', s.agl / 300, '#57b7ff', Math.round(s.agl) + ' m');
  bar(260, 'V/S', 0.5 + s.vs / 20, '#ffc845', (s.vs >= 0 ? '+' : '') + s.vs.toFixed(1));
  g.fillStyle = '#9fb0ba';
  g.font = '17px Arial';
  g.textAlign = 'left';
  g.fillText('WIND', 868, 330);
  g.fillStyle = '#fff';
  g.fillText(s.wind, 868, 354);
  p.tx.needsUpdate = true;
  p.s.material.color.setScalar(0.7 / exp);
}
