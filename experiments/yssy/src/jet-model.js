import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { std, lampPatch, patch, NOISE } from './world.js';
import { bigCaster } from './engine.js';
import { wheelGeo, mats } from './vehicles.js';
// Boeing F/A-18F Super Hornet of No. 1 Squadron, Royal Australian Air Force. Stations were measured from side-on photographs:
// s is metres aft of the nose tip, y is metres above the ground with the gear down, x is metres right of the centreline.
export const CG = 10.9,
  CGY = 2.0,
  LEN = 18.31,
  SPAN = 13.62;
const Z = (s) => s - CG,
  D2R = Math.PI / 180,
  V3 = THREE.Vector3,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---- smooth curves through measured stations (monotone cubic, so nothing overshoots between them)
function table(rows) {
  const n = rows.length,
    m = rows[0].length,
    sl = [];
  for (let k = 1; k < m; k++) {
    const d = [],
      t = [];
    for (let i = 0; i + 1 < n; i++) d.push((rows[i + 1][k] - rows[i][k]) / (rows[i + 1][0] - rows[i][0]));
    for (let i = 0; i < n; i++)
      t.push(
        i === 0
          ? d[0]
          : i === n - 1
            ? d[n - 2]
            : d[i - 1] * d[i] <= 0
              ? 0
              : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]),
      );
    sl[k] = t;
  }
  return (s) => {
    let i = 0;
    while (i < n - 2 && s > rows[i + 1][0]) i++;
    const a = rows[i],
      b = rows[i + 1],
      h = b[0] - a[0],
      t = clamp((s - a[0]) / h, 0, 1),
      t2 = t * t,
      t3 = t2 * t,
      o = [s];
    for (let k = 1; k < m; k++)
      o[k] =
        (2 * t3 - 3 * t2 + 1) * a[k] +
        (t3 - 2 * t2 + t) * h * sl[k][i] +
        (3 * t2 - 2 * t3) * b[k] +
        (t3 - t2) * h * sl[k][i + 1];
    return o;
  };
}
// [s, bottom, widest, top, half width, roundness above, roundness below]  (roundness 2 = ellipse, higher = squarer)
const BODY = table([
  [0, 1.565, 1.58, 1.595, 0.015, 2, 2],
  [0.1, 1.517, 1.59, 1.66, 0.072, 2, 2],
  [0.3, 1.452, 1.6, 1.755, 0.152, 2, 2],
  [0.65, 1.385, 1.63, 1.882, 0.25, 2, 2],
  [1.15, 1.325, 1.675, 2.035, 0.352, 2, 2],
  [1.7, 1.285, 1.725, 2.18, 0.44, 2, 2.05],
  [2.4, 1.225, 1.78, 2.4, 0.565, 2.05, 2.3],
  [3.35, 1.165, 1.86, 2.63, 0.7, 2.25, 2.7],
  [4.4, 1.14, 1.9, 2.69, 0.775, 2.5, 3],
  [5.7, 1.13, 1.9, 2.72, 0.8, 2.6, 3.2],
  [7.1, 1.12, 1.9, 2.93, 0.81, 2.4, 3.4],
  [8, 1.11, 1.9, 3.08, 0.82, 2.2, 3.6],
  [9.2, 1.1, 1.9, 3.03, 0.86, 2.2, 4],
  [10.8, 1.1, 1.92, 2.92, 0.92, 2.2, 4],
  [12.7, 1.12, 1.95, 2.8, 0.95, 2.3, 3.6],
  [14.4, 1.27, 1.98, 2.67, 0.88, 2.6, 3],
  [15.6, 1.5, 2.01, 2.54, 0.5, 2.6, 2.6],
  [16.25, 1.68, 2.04, 2.44, 0.17, 2.6, 2.6],
  [16.9, 1.88, 2.06, 2.28, 0.13, 2.4, 2.4],
  [17.35, 1.99, 2.07, 2.17, 0.08, 2.2, 2.2],
]);
// [s, bottom, widest, top, centre x, half width, roundness]
const NAC = table([
  [8.2, 1.1, 1.56, 2.06, 1.315, 0.405, 9],
  [9.4, 1.08, 1.6, 2.2, 1.29, 0.46, 8],
  [10.8, 1.08, 1.7, 2.34, 1.17, 0.58, 6],
  [12.4, 1.12, 1.82, 2.48, 0.98, 0.73, 4],
  [14, 1.22, 1.93, 2.56, 0.84, 0.79, 3],
  [15.4, 1.42, 2, 2.57, 0.73, 0.66, 2.4],
  [16.35, 1.53, 2.05, 2.565, 0.665, 0.53, 2],
]);
const ring = (hw, dn, up, ym, xc, nu, nl, a) => {
  const c = Math.cos(a),
    s = Math.sin(a),
    n = c >= 0 ? nu : nl;
  return [
    xc + hw * Math.sign(s) * Math.abs(s) ** (2 / n),
    ym + (c >= 0 ? up : dn) * Math.sign(c) * Math.abs(c) ** (2 / n),
  ];
};
const bodyAt = (s, a) => {
    const [, b, m, t, w, nu, nl] = BODY(s);
    return ring(w, m - b, t - m, m, 0, nu, nl, a);
  },
  nacAt = (s, a, k = 1) => {
    const [, b, m, t, x, w, n] = NAC(s);
    return ring(w * k, (m - b) * k, (t - m) * k, m, x, n, n, a);
  };
const sideX = (T, nac) => (s, y) => {
  const q = T(s),
    [b, m, t] = [q[1], q[2], q[3]],
    [xc, w, nu, nl] = nac ? [q[4], q[5], q[6], q[6]] : [0, q[4], q[5], q[6]],
    n = y > m ? nu : nl,
    k = clamp(y > m ? (y - m) / (t - m) : (m - y) / (m - b), 0, 0.999);
  return xc + w * (1 - k ** n) ** (1 / n);
};
const bodySide = sideX(BODY),
  nacSide = sideX(NAC, 1);

// ---- geometry helpers. Every painted piece keeps its original position (oP) so panel lines stay put when a surface moves.
function grid(rows, cols, f, skip) {
  const P = new Float32Array(rows * cols * 3),
    U = new Float32Array(rows * cols * 2),
    I = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const q = f(r, c),
        k = r * cols + c;
      P.set([q[0], q[1], q[2]], k * 3);
      U[k * 2] = q[3] ?? c / (cols - 1);
      U[k * 2 + 1] = q[4] ?? r / (rows - 1);
      if (r && c && !skip?.(r, c)) {
        const a = k - cols - 1,
          b = k - cols,
          d = k - 1;
        I.push(a, d, b, b, d, k);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}
// Turn a surface so it faces out, then give it smooth normals that break at sharp edges
function done(g, out, crease = 0.62) {
  const p = g.attributes.position,
    i = g.index.array,
    a = new V3(),
    b = new V3(),
    c = new V3();
  let s = 0;
  for (let k = 0; k < i.length; k += 3) {
    a.fromBufferAttribute(p, i[k]);
    b.fromBufferAttribute(p, i[k + 1]);
    c.fromBufferAttribute(p, i[k + 2]);
    const o = out(a.x + (b.x + c.x - 2 * a.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3);
    s += b.sub(a).cross(c.sub(a)).dot(o);
  }
  if (s < 0)
    for (let k = 0; k < i.length; k += 3) {
      const t = i[k + 1];
      i[k + 1] = i[k + 2];
      i[k + 2] = t;
    }
  const q = toCreasedNormals(g, crease);
  q.setAttribute('oP', q.attributes.position.clone());
  return q;
}
const mirror = (g) => {
  const q = g.clone();
  for (const k of ['position', 'normal', 'oP']) {
    const a = q.attributes[k].array;
    for (let i = 0; i < a.length; i += 9)
      for (let v = 0; v < 3; v++) {
        a[i + v * 3] *= -1;
      }
    for (let i = 0; i < a.length; i += 9)
      for (let j = 0; j < 3; j++) {
        const t = a[i + 3 + j];
        a[i + 3 + j] = a[i + 6 + j];
        a[i + 6 + j] = t;
      }
  }
  const u = q.attributes.uv.array;
  for (let i = 0; i < u.length; i += 6)
    for (let j = 0; j < 2; j++) {
      const t = u[i + 2 + j];
      u[i + 2 + j] = u[i + 4 + j];
      u[i + 4 + j] = t;
    }
  return q;
};
const both = (g) => [g, mirror(g)],
  cat = (l) => mergeGeometries(l);
const prim = (g) => {
  const q = g.index ? g.toNonIndexed() : g;
  q.setAttribute('oP', q.attributes.position.clone());
  return q;
};
const box = (sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) => {
  const b = new THREE.BoxGeometry(sx, sy, sz);
  b.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
  return prim(b);
};
const rod = (a, b, r0, r1 = r0, seg = 10) => {
  const A = new V3(...a),
    B = new V3(...b),
    d = B.clone().sub(A),
    g = new THREE.CylinderGeometry(r1, r0, d.length(), seg, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()));
  g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return prim(g);
};
const lathe = (pts, x, y, s0, seg = 28) =>
  done(
    grid(pts.length, seg + 1, (r, c) => {
      const a = (c / seg) * Math.PI * 2;
      return [x + Math.sin(a) * pts[r][1], y + Math.cos(a) * pts[r][1], Z(s0 + pts[r][0])];
    }),
    (X, Y) => new V3(X - x, Y - y, 0),
  );
const thick = (x) => 5 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
// aerofoil loft. st: {o:[x,y] position, n:[x,y] thickness direction, le, te, t}; x0..x1 is the part of the chord to build
function foil(st, x0 = 0, x1 = 1, n = 11) {
  const X = [];
  for (let i = 0; i <= n; i++) X.push([x1 - (x1 - x0) * (0.5 - 0.5 * Math.cos((i / n) * Math.PI)), 1]);
  for (let i = 0; i <= n; i++) X.push([x0 + (x1 - x0) * (0.5 - 0.5 * Math.cos((i / n) * Math.PI)), -1]);
  X.push(X[0]);
  const f = (q, [x, sd]) => {
    const c = q.te - q.le,
      h = (thick(x) * q.t * c + 0.004) * sd * (x0 > 0 && x === x0 ? 0 : 1),
      xx = x0 > 0 && x === x0 ? x - 0.012 : x;
    return [q.o[0] + q.n[0] * h, q.o[1] + q.n[1] * h, Z(q.le + xx * c)];
  };
  const cap = (q, r) =>
      X.map(([x]) => {
        const c = q.te - q.le;
        return [q.o[0], q.o[1], Z(q.le + x * c)];
      }),
    rows = [cap(st[0]), ...st.map((q) => X.map((p) => f(q, p))), cap(st[st.length - 1])];
  const N = st[0].n,
    O = st.reduce((s, q) => [s[0] + q.o[0] / st.length, s[1] + q.o[1] / st.length], [0, 0]),
    dir = [N[1], -N[0]],
    base = (x, y) => {
      const t = (x - O[0]) * dir[0] + (y - O[1]) * dir[1];
      return (x - O[0] - dir[0] * t) * N[0] + (y - O[1] - dir[1] * t) * N[1];
    };
  return done(
    grid(rows.length, X.length, (r, c) => rows[r][c]),
    (x, y) => {
      const s = Math.sign(base(x, y));
      return new V3(N[0] * s, N[1] * s, 0);
    },
    0.5,
  );
}
const WY = (x) => 2.27 - Math.max(0, x - 2.3) * 0.052,
  LE = (x) => (x < 4.55 ? 9.35 + (x - 2.3) * 0.5 : 9.35 + (x - 2.3) * 0.5 - 0.2),
  TE = (x) => 13.6 - (x - 1.6) * 0.085,
  wst = (x) => ({ o: [x, WY(x)], n: [0, 1], le: LE(x), te: TE(x), t: 0.052 - (x - 1.6) * 0.002 });
const wingY = (x, s, up) => {
  const q = wst(x),
    c = q.te - q.le;
  return q.o[1] + (up ? 1 : -1) * (thick(clamp((s - q.le) / c, 0, 1)) * q.t * c + 0.004);
};
const CANT = 20 * D2R,
  FIN0 = 12.6,
  fst = (h) => ({
    o: [1.4 + Math.sin(CANT) * h, 2.5 + Math.cos(CANT) * h],
    n: [Math.cos(CANT), -Math.sin(CANT)],
    le: FIN0 + (2.1 * h) / 2.52,
    te: 15.45 + (0.55 * h) / 2.52,
    t: 0.045,
  });
const LEX = table([
  [4.62, 0.7],
  [5.2, 0.92],
  [6, 1.22],
  [7, 1.62],
  [8, 2],
  [8.8, 2.2],
  [9.35, 2.3],
  [9.8, 2.36],
]);

// ---- artwork
const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};
const tex = (c, srgb = true) => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
const INK = '#454c52';
function roo(g, x, y, r, flip) {
  // the leaping kangaroo of the RAAF roundel, low-visibility version
  g.save();
  g.translate(x, y);
  g.strokeStyle = INK;
  g.lineWidth = r * 0.24;
  g.beginPath();
  g.arc(0, 0, r * 0.88, 0, 7);
  g.stroke();
  g.scale((flip ? -1 : 1) * r * 0.0122, r * 0.0122);
  g.translate(-52, -55);
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(7, 43);
  g.quadraticCurveTo(10, 35, 18, 33);
  g.lineTo(19, 21);
  g.lineTo(25, 31);
  g.quadraticCurveTo(32, 36, 38, 36);
  g.quadraticCurveTo(54, 30, 66, 39);
  g.quadraticCurveTo(75, 47, 84, 51);
  g.quadraticCurveTo(92, 53, 99, 49);
  g.quadraticCurveTo(94, 60, 82, 60);
  g.quadraticCurveTo(75, 60, 70, 57);
  g.quadraticCurveTo(70, 66, 60, 70);
  g.lineTo(70, 77);
  g.lineTo(84, 82);
  g.lineTo(83, 86);
  g.lineTo(66, 83);
  g.lineTo(48, 72);
  g.quadraticCurveTo(50, 64, 44, 61);
  g.quadraticCurveTo(38, 60, 33, 56);
  g.lineTo(29, 64);
  g.lineTo(20, 67);
  g.lineTo(19, 63);
  g.lineTo(25, 60);
  g.lineTo(26, 51);
  g.quadraticCurveTo(24, 47, 20, 45);
  g.quadraticCurveTo(13, 47, 7, 43);
  g.fill();
  g.restore();
}
const stencil = (g, t, x, y, px, w) => {
  g.font = `700 ${px}px "Arial Narrow", "Helvetica Neue", Arial`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = INK;
  g.fillText(t, x, y, w);
};
// Fin: 1 Squadron's lightning flash, the national flag in grey, and the last three digits. u runs nose to tail for the left-hand view.
const FW = 1024,
  FH = 700,
  FS0 = 12.3,
  FK = 256; // pixels per metre
function finArt(rightView) {
  const [c, g] = canvas(FW, FH);
  const X = (s, h) => {
      const v = (FIN0 + s + 0.2 * h - FS0) * FK;
      return rightView ? FW - v : v;
    },
    Y = (h) => FH - 18 - h * FK,
    P = (l) => {
      g.beginPath();
      for (const [s, h] of l) g.lineTo(X(s, h), Y(h));
      g.closePath();
      g.fill();
    };
  g.fillStyle = INK;
  P([
    [1.93, 1.62],
    [1.1, 1.03],
    [0.7, 0.8],
    [1.12, 0.74],
    [0.52, 0.08],
    [1.46, 0.7],
    [1.8, 0.955],
    [1.42, 0.966],
  ]);
  const cx = X(1.22, 0.854),
    cy = Y(0.854);
  g.fillStyle = '#aab1b6';
  g.beginPath();
  g.arc(cx, cy, 41, 0, 7);
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.beginPath();
  g.arc(cx, cy, 36, 0, 7);
  g.stroke();
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(cx - 23, cy);
  g.lineTo(cx + 23, cy);
  g.moveTo(cx, cy - 23);
  g.lineTo(cx, cy + 23);
  g.stroke();
  g.fillStyle = INK;
  for (const [i, j] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ])
    g.fillRect(cx + i * 23 - (i ? 3 : 10), cy + j * 23 - (j ? 3 : 10), i ? 6 : 20, j ? 6 : 20);
  {
    const s = rightView ? -1 : 1;
    g.beginPath();
    g.moveTo(cx - 14 * s, cy - 11);
    g.quadraticCurveTo(cx - 2 * s, cy - 20, cx + 6 * s, cy - 5);
    g.lineTo(cx + 17 * s, cy + 13);
    g.lineTo(cx + 1 * s, cy + 11);
    g.quadraticCurveTo(cx - 9 * s, cy + 2, cx - 14 * s, cy - 11);
    g.fill();
  }
  {
    const fx = X(2.06, 1.56) - 45,
      fy = Y(1.65),
      W = 90,
      H = 46;
    g.fillStyle = INK;
    g.fillRect(fx, fy, W, H);
    g.strokeStyle = g.fillStyle = '#959da3';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(fx, fy + 11.5);
    g.lineTo(fx + 42, fy + 11.5);
    g.moveTo(fx + 21, fy);
    g.lineTo(fx + 21, fy + 23);
    g.stroke();
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(fx, fy);
    g.lineTo(fx + 42, fy + 23);
    g.moveTo(fx + 42, fy);
    g.lineTo(fx, fy + 23);
    g.stroke();
    for (const [a, b, r] of [
      [21, 35, 5],
      [66, 9, 3],
      [66, 38, 3],
      [57, 21, 3],
      [76, 19, 3],
      [71, 27, 2],
    ]) {
      g.beginPath();
      g.arc(fx + a, fy + b, r, 0, 7);
      g.fill();
    }
  } // the canton is always at the top left as you read it
  stencil(g, '208', X(1.88, 2.24), Y(2.24), 74, 140);
  g.fillStyle = '#8d2f2a';
  g.fillRect(X(1.7, 1.95) - 14, Y(1.95), 28, 10);
  stencil(g, 'NO STEP', X(1.7, 0.06), Y(0.06), 16, 80);
  return tex(c);
}
// Atlas for the fuselage and wing markings
function atlas() {
  const [c, g] = canvas(2048, 1024);
  roo(g, 256, 256, 236);
  stencil(g, '208', 768, 256, 250, 470);
  stencil(g, 'A44-208', 1290, 170, 150, 500);
  stencil(g, 'F/A-18F', 1290, 300, 64, 240);
  stencil(g, '167964', 1290, 370, 84, 300);
  g.strokeStyle = INK;
  g.lineWidth = 20;
  g.beginPath();
  g.moveTo(40, 560);
  g.lineTo(690, 560);
  g.lineTo(560, 860);
  g.closePath();
  g.stroke();
  stencil(g, 'JET INTAKE', 400, 610, 44, 300);
  stencil(g, 'DANGER', 480, 665, 60, 260); // warning triangle at the intake
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(780, 640);
  g.lineTo(900, 580);
  g.lineTo(900, 700);
  g.fill();
  stencil(g, 'RESCUE', 1010, 640, 62, 190);
  stencil(g, 'EMERGENCY CANOPY JETTISON', 960, 740, 30, 360);
  stencil(g, 'NO STEP', 1290, 600, 60, 240);
  return tex(c);
}
// Panel lines, access doors, fasteners and walkways: red = line, green = tone of each panel, blue = dark walkway
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function panels(top) {
  const W = 2048,
    H = top ? 768 : 560,
    K = W / 18.6,
    [c, g] = canvas(W, H);
  g.fillStyle = 'rgb(0,128,0)';
  g.fillRect(0, 0, W, H);
  const X = (s) => s * K,
    Y = top ? (x) => x * K : (y) => H - y * K;
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 230; i++) {
    const s = rnd() * 18,
      w = 0.3 + rnd() * 1.1,
      y = rnd() * (top ? 6.6 : 4),
      h = 0.15 + rnd() * 0.5;
    g.fillStyle = `rgb(0,${(96 + rnd() * 64) | 0},0)`;
    g.fillRect(X(s), Math.min(Y(y), Y(y + h)), w * K, h * K);
  }
  const line = (pts, a = 1, w = 1.5) => {
      g.strokeStyle = `rgba(255,128,0,${a})`;
      g.lineWidth = w;
      g.beginPath();
      for (const [s, y] of pts) g.lineTo(X(s), Y(y));
      g.stroke();
    },
    rect = (s, y, w, h, a = 0.8) =>
      line(
        [
          [s, y],
          [s + w, y],
          [s + w, y + h],
          [s, y + h],
          [s, y],
        ],
        a,
      );
  if (top) {
    g.fillStyle = 'rgba(0,128,255,.8)';
    g.beginPath();
    for (const [s, x] of [
      [5.2, 0.82],
      [6.4, 1.2],
      [8.6, 1.95],
      [9.2, 2],
      [9.2, 1.1],
      [7.2, 0.86],
    ])
      g.lineTo(X(s), Y(x));
    g.fill();
    for (const s of [1.7, 2.45, 3.3, 7.65, 8.7, 9.6, 10.5, 11.4, 12.3, 13.2, 14.2, 15.1, 15.9, 16.35])
      line(
        [
          [s, 0],
          [s, s < 9 ? 1 : 1.72],
        ],
        0.9,
      );
    for (const x of [0.28, 0.62, 1.02])
      line(
        [
          [7.7, x],
          [16.2, x],
        ],
        0.7,
      );
    line(
      [
        [9.35, 2.3],
        [13.6, 1.72],
      ],
      0.5,
    );
    line(
      [
        [4.62, 0.74],
        [9.35, 0.98],
      ],
      0.8,
    );
    for (const x of [2.3, 3.05, 3.75, 4.5, 5.2, 5.8, 6.3])
      line(
        [
          [9.2 + (x - 2.3) * 0.5, x],
          [13.6, x],
        ],
        x === 4.5 ? 1 : 0.55,
        x === 4.5 ? 2.6 : 1.4,
      );
    for (const f of [0.16, 0.36, 0.55, 0.74])
      line(
        [2, 4.5, 6.35].map((x) => [9.35 + (x - 2.3) * 0.5 + f * (TE(x) - LE(x)), x]),
        f === 0.16 || f === 0.74 ? 1 : 0.45,
        f === 0.74 ? 2.4 : 1.4,
      );
    for (const [s, x] of [
      [14.9, 1.4],
      [16, 2.4],
      [16.6, 3],
    ])
      line(
        [
          [s, x],
          [s + 1.7, x + 0.3],
        ],
        0.5,
      );
  } else {
    for (const s of [
      1.7, 2.3, 3.05, 3.9, 4.65, 5.5, 6.4, 7.3, 8.2, 9.3, 10.3, 11.3, 12.3, 13.25, 14.3, 15.2, 16.35,
    ])
      line(
        [
          [s, 0.9],
          [s + (s > 8 && s < 9.4 ? 0.2 : 0), 2.9],
        ],
        0.9,
      );
    for (const y of [1.45, 1.78, 2.12, 2.42])
      line(
        [
          [1.75, y - (y > 2 ? 0.15 : 0)],
          [16.2, y + 0.1],
        ],
        0.6,
      );
  }
  for (let i = 0; i < 46; i++) {
    const s = 1.9 + rnd() * 14,
      y = top ? rnd() * 1.6 : 1.2 + rnd() * 1.3,
      w = 0.12 + rnd() * 0.5,
      h = 0.08 + rnd() * 0.22;
    rect(s, y, w, h, 0.45);
    g.fillStyle = 'rgba(210,128,0,.7)';
    for (const [a, b] of [
      [0.02, 0.02],
      [w - 0.02, 0.02],
      [0.02, h - 0.02],
      [w - 0.02, h - 0.02],
    ])
      g.fillRect(X(s + a) - 1, Y(y + b) - 1, 2, 2);
  }
  g.fillStyle = 'rgba(200,128,0,.45)';
  for (let s = 1.9; s < 16.3; s += 0.075)
    for (const y of top ? [0.3, 0.64, 1.04] : [1.43, 2.14]) g.fillRect(X(s), Y(y), 1.4, 1.4);
  const t = tex(c, false);
  return t;
}
function skinMaterial(tT, tS, art) {
  const m = lampPatch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.08 }));
  return patch(
    m,
    'jetskin' + (art ? 'A' : ''),
    (s) => {
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec3 oP; varying vec3 vOP,vON; varying vec2 vArt;',
        )
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP=oP; vON=normal; vArt=uv;');
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <map_pars_fragment>',
          `#include <map_pars_fragment>\n${NOISE}\nvarying vec3 vOP,vON; varying vec2 vArt; uniform sampler2D tTop,tSide; ${art ? 'uniform sampler2D tArt;' : ''} float jR;
      vec3 jetSkin(){ vec3 n=normalize(vON); float s=vOP.z+${CG.toFixed(2)}; vec3 t=mix(texture2D(tSide,vec2(s/18.6,vOP.y*(2048./18.6)/560.)).rgb,texture2D(tTop,vec2(s/18.6,1.-abs(vOP.x)*(2048./18.6)/768.)).rgb,smoothstep(.5,.78,abs(n.y)));
        vec3 c=mix(vec3(.335,.365,.39),vec3(.235,.262,.288),smoothstep(-.05,.75,n.y)); c=mix(c,vec3(.285,.305,.32),smoothstep(1.72,1.69,s)); c*=.9+.2*t.g; c=mix(c,vec3(.12,.13,.14),t.b*.6*step(0.,n.y)); c*=1.-.5*t.r;
        float st=vnoise(vec2(s*.55,vOP.x*5.+vOP.y*7.)),bl=vnoise(vOP.xz*1.3+vOP.y); c*=.9+.12*st+.08*bl; c*=1.-.32*smoothstep(13.5,17.,s)*(.4+.6*st)*step(vOP.y,2.7); c*=1.-.12*smoothstep(.2,-.9,n.y)*st; jR=.5+.18*bl+.1*t.r; return c; }`,
        )
        .replace(
          '#include <map_fragment>',
          `diffuseColor.rgb=jetSkin(); ${art ? 'vec4 ar=texture2D(tArt,vArt); diffuseColor.rgb=mix(diffuseColor.rgb,ar.rgb*(.9+.1*vnoise(vOP.zy*9.)),ar.a*.94);' : ''}`,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=jR;');
    },
    { tTop: { value: tT }, tSide: { value: tS }, ...(art ? { tArt: { value: art } } : {}) },
  );
}

// ---- the aircraft
export function makeJet() {
  const G = new THREE.Group(),
    B = new THREE.Group();
  B.position.y = -CGY;
  G.add(B);
  const M = mats(),
    tT = panels(true),
    tS = panels(false),
    skin = skinMaterial(tT, tS),
    finL = skinMaterial(tT, tS, finArt(false)),
    finR = skinMaterial(tT, tS, finArt(true));
  const dark = M.dark,
    inner = std({ color: 0x15181a, roughness: 0.9, side: THREE.DoubleSide }),
    burnt = std({ color: 0x3a3532, roughness: 0.42, metalness: 0.75, side: THREE.DoubleSide }),
    white = std({ color: 0xdfe3e4, roughness: 0.5 }),
    seat = std({ color: 0x2c3426, roughness: 0.9 }),
    grey = std({ color: 0x7b858c, roughness: 0.55 });
  const add = (g, m, par = B, cast = true) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = cast;
    o.receiveShadow = true;
    par.add(o);
    return o;
  };
  const hull = [],
    ST = [0, 0.02, 0.05, 0.1, 0.18, 0.3, 0.46, 0.65, 0.9, 1.15, 1.42, 1.69, 1.71];
  for (let s = 1.95; s < 17.3; s += 0.235) ST.push(s);
  ST.push(17.35, 17.36);
  const NA = 52;
  hull.push(
    done(
      grid(
        ST.length,
        NA + 1,
        (r, c) => {
          const [x, y] = r === ST.length - 1 ? [0, 2.08] : bodyAt(ST[r], (c / NA) * 2 * Math.PI);
          return [x, y, Z(ST[r])];
        },
        (r, c) => {
          const s = (ST[r] + ST[r - 1]) / 2,
            a = Math.abs(((((c - 0.5) / NA) * 360 + 180) % 360) - 180);
          return s > 3.72 && s < 7.05 && a < 38;
        },
      ),
      (x, y) => new V3(x, y - 1.95, 0),
      0.75,
    ),
  );
  // engine trunks: slanted intake lips, squared off at the front and round at the nozzles
  const NS = [];
  for (let i = 0; i <= 34; i++) NS.push(8.2 + (8.15 * i) / 34);
  const lip = (s, y) => {
    const k = clamp(1 - (s - 8.2) / 1.6, 0, 1);
    return s + k * clamp((2.06 - y) / 0.96, 0, 1) * 0.82;
  };
  hull.push(
    ...both(
      done(
        grid(NS.length + 1, 41, (r, c) => {
          const s = NS[Math.max(0, r - 1)],
            [x, y] = nacAt(s, (c / 40) * 2 * Math.PI, r ? 1 : 0.93);
          return [x, y, Z(lip(s, y))];
        }),
        (x, y) => new V3(x - 1.1, y - 1.75, 0),
        0.7,
      ),
    ),
  );
  const duct = done(
    grid(9, 41, (r, c) => {
      const [x, y] = nacAt(8.2, (c / 40) * 2 * Math.PI, r === 8 ? 0.02 : 0.93 - r * 0.025),
        s = 8.2 + r * 0.32;
      return [x - r * 0.02, y + r * 0.02, Z(r > 6 ? 10.5 : lip(s, y))];
    }),
    (x, y) => new V3(x - 1.3, y - 1.6, 0),
  );
  add(cat(both(duct)), inner);
  // leading-edge extensions, blended up into the fuselage
  {
    const n = 30,
      m = 9;
    const rows = (s) => {
      const o = LEX(s)[1],
        y0 = 2.36 - (s - 4.6) * 0.02,
        i = 0.55,
        t = 0.17 * Math.min(1, (s - 4.55) / 1.2);
      return [i, o, y0, t];
    };
    hull.push(
      ...both(
        done(
          grid(n + 1, m * 2 + 1, (r, c) => {
            const s = 4.62 + ((9.8 - 4.62) * r) / n,
              [i, o, y0, t] = rows(s),
              u = c <= m ? c / m : 1 - (c - m) / m,
              x = i + (o - i) * u;
            return [x, y0 + (c <= m ? t * (1 - u ** 1.5) + 0.012 : -0.07 * (1 - u ** 3) - 0.012) - 0.01, Z(s)];
          }),
          (x, y, z) => {
            const s = z + CG,
              [, , y0] = rows(s);
            return new V3(0, y > y0 - 0.01 ? 1 : -1, 0);
          },
          0.5,
        ),
      ),
    );
  }
  // wings: a fixed box with separate flaps and ailerons
  const wings = foil([1.5, 2.3, 3.4, 4.54].map(wst), 0, 0.745),
    outer = foil([4.56, 5.4, 6.35].map(wst), 0, 0.745),
    fill = [foil([1.5, 1.78].map(wst), 0.745, 1), foil([6.24, 6.35].map(wst), 0.745, 1)];
  hull.push(...[wings, outer, ...fill].flatMap(both));
  const hinge = (g, a, b, mat = skin) => {
    const A = new V3(...a),
      C = new V3(...b),
      mid = A.clone().add(C).multiplyScalar(0.5),
      o = new THREE.Group();
    o.position.copy(mid);
    g.translate(-mid.x, -mid.y, -mid.z);
    add(g, mat, o);
    B.add(o);
    return { o, ax: C.sub(A).normalize() };
  };
  const hp = (x, k) => [x, WY(x), Z(LE(x) + k * (TE(x) - LE(x)))],
    surf = {};
  const flap = foil([1.8, 3.1, 4.48].map(wst), 0.75, 1),
    ail = foil([4.62, 5.5, 6.22].map(wst), 0.75, 1);
  surf.flapR = hinge(flap.clone(), hp(1.8, 0.75), hp(4.48, 0.75));
  surf.flapL = hinge(mirror(flap), [-1.8, ...hp(1.8, 0.75).slice(1)], [-4.48, ...hp(4.48, 0.75).slice(1)]);
  surf.ailR = hinge(ail.clone(), hp(4.62, 0.75), hp(6.22, 0.75));
  surf.ailL = hinge(mirror(ail), [-4.62, ...hp(4.62, 0.75).slice(1)], [-6.22, ...hp(6.22, 0.75).slice(1)]);
  // wing-tip rails with AIM-9X, and the centreline tank these aircraft usually carry
  const stores = [];
  {
    const y = WY(6.35),
      t = [];
    t.push(
      box(0.12, 0.13, 2.9, 6.44, y, Z(12.15)),
      rod([6.6, y, Z(10.55)], [6.6, y, Z(13.45)], 0.064, 0.064, 12),
      rod([6.6, y, Z(10.32)], [6.6, y, Z(10.55)], 0.02, 0.064, 12),
    );
    for (const a of [45, 135, 225, 315]) {
      const c = Math.cos(a * D2R),
        s = Math.sin(a * D2R);
      t.push(
        box(0.16, 0.012, 0.3, 6.6 + c * 0.11, y + s * 0.11, Z(13.28), 0, 0, a * D2R),
        box(0.09, 0.01, 0.16, 6.6 + c * 0.09, y + s * 0.09, Z(11.5), 0, 0, a * D2R),
      );
    }
    stores.push(...t.flatMap(both));
  }
  hull.push(
    lathe(
      [
        [0, 0.01],
        [0.2, 0.1],
        [0.6, 0.22],
        [1.2, 0.315],
        [1.9, 0.345],
        [2.8, 0.345],
        [3.5, 0.3],
        [4.1, 0.19],
        [4.5, 0.06],
        [4.56, 0.01],
      ],
      0,
      0.8,
      6.05,
    ),
    box(0.13, 0.24, 2.3, 0, 1.12, Z(8.5)),
  );
  add(cat(hull), skin);
  add(cat(stores), grey);
  // fins and rudders. Each face carries its own artwork so the lettering always reads the right way round.
  const split = (g, side) => {
    const n = g.attributes.normal,
      p = g.attributes.oP,
      u = g.attributes.uv,
      L = [],
      R = [];
    for (let i = 0; i < n.count; i += 3) {
      const right = n.getX(i) + n.getX(i + 1) + n.getX(i + 2) > 0;
      (right ? R : L).push(i);
      for (let k = i; k < i + 3; k++) {
        const h = (p.getY(k) - 2.5) / Math.cos(CANT),
          v = ((p.getZ(k) + CG - FS0) * FK) / FW;
        u.setXY(k, right ? 1 - v : v, (h * FK + 18) / FH);
      }
    }
    const pick = (l) => {
      const o = new THREE.BufferGeometry();
      for (const k in g.attributes) {
        const a = g.attributes[k],
          z = a.itemSize,
          A = new Float32Array(l.length * 3 * z);
        l.forEach((i, j) => A.set(a.array.subarray(i * z, (i + 3) * z), j * 3 * z));
        o.setAttribute(k, new THREE.BufferAttribute(A, z));
      }
      return o;
    };
    return [pick(L), pick(R)];
  };
  {
    const main = foil([-0.12, 0.4, 1, 1.72].map(fst), 0, 0.7),
      topF = foil(
        [1.715, 2.1, 2.46, 2.52].map((h, i) => {
          const q = fst(h);
          if (i === 3) {
            q.t *= 0.3;
            q.le += 0.12;
          }
          return q;
        }),
        0,
        1,
      ),
      rud = foil([0.1, 0.9, 1.7].map(fst), 0.705, 1);
    const pods = [1.82, 1.98, 2.14].map((h, i) => {
      const q = fst(h);
      return rod([q.o[0], q.o[1], Z(q.te - 0.75)], [q.o[0], q.o[1], Z(q.te + 0.16 - i * 0.02)], 0.052, 0.02, 10);
    });
    for (const sd of [1, -1]) {
      const m = (q) => (sd > 0 ? q.clone() : mirror(q));
      for (const f of [main, topF]) {
        const [l, r] = split(m(f));
        add(l, finL);
        add(r, finR);
      }
      const h0 = fst(0.1),
        h1 = fst(1.7),
        H = (q) => [sd * q.o[0], q.o[1], Z(q.le + 0.705 * (q.te - q.le))];
      const [l, r] = split(m(rud));
      const o = hinge(l, H(h0), H(h1), finL);
      r.translate(-o.o.position.x, -o.o.position.y, -o.o.position.z);
      add(r, finR, o.o);
      surf[sd > 0 ? 'rudR' : 'rudL'] = o;
      add(cat(pods.map(m)), skin);
    }
  }
  // all-moving tailplanes
  {
    const T = (x, le, te) => ({ o: [x, 2.12 - (x - 1.3) * 0.03], n: [0, 1], le, te, t: 0.045 }),
      g = foil([T(1.3, 14.75, 16.95), T(2.4, 15.85, 17.62), T(3.5, 16.95, 18.31), T(3.56, 17.1, 18.29)], 0, 1);
    surf.stabR = hinge(g.clone(), [1.3, 2.12, Z(16.3)], [3.5, 2.05, Z(16.3)]);
    surf.stabL = hinge(mirror(g), [-1.3, 2.12, Z(16.3)], [-3.5, 2.05, Z(16.3)]);
  }
  // nozzles: overlapping petals that open in afterburner
  const blade = (x, y, s, h, c) =>
    foil(
      [
        [0, 1, 0.1],
        [0.6, 0.82, 0.1],
        [1, 0.55, 0.1],
      ].map(([k, w, t]) => ({
        o: [x, y + h * k],
        n: [1, 0],
        le: s + Math.abs(h) * k * 0.55,
        te: s + Math.abs(h) * k * 0.55 + c * w,
        t,
      })),
      0,
      1,
      7,
    );
  const petals = (r0, r1, L, w) => {
    const n = 24,
      seg = n * 4;
    return done(
      grid(5, seg + 1, (r, c) => {
        const t = r / 4,
          a = (c / seg) * Math.PI * 2,
          k = c % 4,
          R = r0 + (r1 - r0) * t ** 1.5 + (k === 0 ? -0.012 : 0.006);
        return [Math.sin(a) * R, Math.cos(a) * R, t * L];
      }),
      (x, y) => new V3(x, y, 0),
      0.3,
    );
  };
  const noz = [],
    cans = [];
  const heat = new THREE.MeshBasicMaterial({ color: 0, toneMapped: false });
  for (const sd of [-1, 1]) {
    const n = new THREE.Group();
    n.position.set(sd * 0.665, 2.045, Z(16.3));
    add(petals(0.525, 0.43, 0.92), burnt, n);
    add(petals(0.5, 0.41, 0.9), inner, n);
    const h = new THREE.Mesh(new THREE.CircleGeometry(0.44, 28), heat);
    h.position.z = -0.25;
    n.add(h);
    B.add(n);
    noz.push(n);
    cans.push(h);
  }
  // small fittings: pitot probes, gun muzzle, aerials, tail hook, boundary-layer fences
  add(
    cat([
      ...both(rod([0.42, 1.36, Z(1.95)], [0.56, 1.28, Z(1.5)], 0.018, 0.008, 6)),
      box(0.09, 0.04, 0.42, 0, 2.285, Z(1.98), 0.18),
      rod([0, 1.4, Z(14.6)], [0, 1.52, Z(16.7)], 0.04, 0.035, 8),
      box(0.1, 0.1, 0.16, 0, 1.5, Z(16.75)),
    ]),
    dark,
  );
  add(
    cat([blade(0, 2.88, 10.3, 0.3, 0.34), blade(0, 1.18, 2.75, -0.24, 0.26), blade(0, 1.12, 13.4, -0.22, 0.26)]),
    skin,
  );
  // ---- glass: bubble canopy with a gold-tinted windscreen
  const CAN = table([
      [3.3, 2.6, 0.3, 0.02],
      [3.7, 2.63, 0.43, 0.24],
      [4.38, 2.66, 0.55, 0.54],
      [5, 2.68, 0.6, 0.69],
      [5.7, 2.69, 0.62, 0.75],
      [6.4, 2.72, 0.6, 0.67],
      [7, 2.8, 0.53, 0.47],
      [7.5, 2.92, 0.4, 0.23],
      [7.9, 3.02, 0.2, 0.06],
    ]),
    canAt = (s, a, k = 0) => {
      const [, y, w, h] = CAN(s);
      return [Math.sin(a) * (w + k), y + Math.cos(a) * Math.max(0.001, h + k)];
    };
  const glass = (tint, op, k) =>
      patch(
        lampPatch(
          new THREE.MeshPhysicalMaterial({
            color: tint,
            roughness: 0.04,
            metalness: 0.55,
            transparent: true,
            opacity: op,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        ),
        'jetglass' + k,
        (q) => {
          q.fragmentShader = q.fragmentShader.replace(
            '#include <opaque_fragment>',
            'diffuseColor.a=mix(diffuseColor.a,.8,pow(1.-abs(dot(normalize(vViewPosition),normal)),2.2));\n#include <opaque_fragment>',
          );
        },
        {},
      ),
    gm = [glass(0x8a7230, 0.26, 1), glass(0x6d6a58, 0.22, 2)];
  const glasses = [];
  for (const [a, b, m] of [
    [3.3, 4.36, gm[0]],
    [4.42, 7.9, gm[1]],
  ]) {
    const o = add(
      done(
        grid(19, 25, (r, c) => {
          const s = a + ((b - a) * r) / 18,
            [x, y] = canAt(s, (c / 24 - 0.5) * Math.PI);
          return [x, y, Z(s)];
        }),
        (x, y) => new V3(x, y - 2.4, 0),
        2,
      ),
      m,
      B,
      false,
    );
    o.renderOrder = 7;
    glasses.push(o);
  }
  const bow = (s, w, d) =>
    done(
      grid(5, 65, (r, c) => {
        const a = (c / 64 - 0.5) * Math.PI,
          k = [
            [-w, 0],
            [-w, d],
            [w, d],
            [w, 0],
            [-w, 0],
          ][r],
          [x, y] = canAt(s, a, k[1] - d * 0.5);
        return [x, y, Z(s + k[0])];
      }),
      (x, y) => new V3(x, y - 2.5, 0),
      0.4,
    );
  const frames = [bow(4.39, 0.013, 0.02), bow(5.72, 0.02, 0.028)];
  const rail = done(
    grid(26, 5, (r, c) => {
      const s = 3.3 + (4.6 * r) / 25,
        [x, y] = canAt(s, Math.PI / 2, 0.012);
      const k = clamp((s - 3.25) / 0.7, 0.1, 1);
      return [x + [0, 0.014, 0.02, -0.03, 0][c] * k, y + [0.045, 0.03, -0.05, -0.05, 0.045][c] * k, Z(s)];
    }),
    (x) => new V3(1, 0, 0),
    0.5,
  );
  add(cat(frames), dark);
  add(cat(both(rail)), skin);
  // cockpit tub, seats, consoles, crew
  add(
    cat([
      box(1.02, 0.05, 3.0, 0, 1.92, Z(5.6)),
      ...both(box(0.05, 0.82, 2.9, 0.53, 2.3, Z(5.63))),
      box(1.06, 0.85, 0.05, 0, 2.3, Z(7.08)),
      box(1.02, 0.7, 0.05, 0, 2.25, Z(4.19)),
      ...both(box(0.26, 0.07, 1.0, 0.4, 2.4, Z(4.85))),
      ...both(box(0.26, 0.07, 1.0, 0.4, 2.44, Z(6.2))),
      box(0.76, 0.06, 0.62, 0, 2.735, Z(4.03), 0.06),
      box(1.06, 0.05, 0.16, 0, 2.715, Z(4.24)),
      ...both(box(0.14, 0.05, 0.9, 0.5, 2.67, Z(4.7))),
      box(0.8, 0.05, 0.42, 0, 2.86, Z(5.62), 0.1),
      box(0.8, 0.4, 0.05, 0, 2.62, Z(5.8), -0.15),
      box(0.9, 0.3, 0.9, 0, 2.55, Z(6.95), 0.1),
    ]),
    inner,
  );
  const chair = (s) => [
    box(0.44, 0.14, 0.44, 0, 2.2, Z(s)),
    box(0.44, 0.86, 0.12, 0, 2.64, Z(s + 0.3), 0.24),
    box(0.3, 0.22, 0.16, 0, 3.0, Z(s + 0.4), 0.2),
  ];
  add(cat([...chair(5.0), ...chair(6.38)]), seat);
  add(
    cat([
      rod([0, 1.95, Z(4.55)], [0, 2.2, Z(4.62)], 0.016),
      box(0.045, 0.12, 0.055, 0, 2.24, Z(4.63)),
      box(0.09, 0.06, 0.12, -0.4, 2.47, Z(4.72)),
    ]),
    dark,
  );
  const helmet = std({ color: 0x8d9597, roughness: 0.4 }),
    visor = std({ color: 0x0c0d10, roughness: 0.08, metalness: 0.5 }),
    suit = std({ color: 0x4a5238, roughness: 0.95 });
  const crew = (s) => {
    const c = new THREE.Group(),
      h = new THREE.SphereGeometry(0.145, 18, 14);
    h.scale(1, 1.08, 1.12);
    h.translate(0, 2.93, Z(s + 0.06));
    const v = new THREE.SphereGeometry(0.15, 18, 10, 0, 6.3, 0.9, 0.75);
    v.scale(0.98, 1, 1);
    v.rotateX(-0.15);
    v.translate(0, 2.94, Z(s + 0.02));
    add(prim(h), helmet, c);
    add(prim(v), visor, c);
    add(
      cat([
        box(0.4, 0.46, 0.24, 0, 2.6, Z(s + 0.13), 0.15),
        box(0.12, 0.13, 0.14, 0, 2.89, Z(s - 0.1)),
        ...both(rod([0.2, 2.72, Z(s + 0.1)], [0.25, 2.46, Z(s - 0.22)], 0.055, 0.045)),
        ...both(rod([0.12, 2.32, Z(s)], [0.15, 2.36, Z(s - 0.45)], 0.08, 0.07)),
      ]),
      suit,
      c,
    );
    B.add(c);
    return c;
  };
  const pilot = crew(5.0),
    wso = crew(6.38);
  // head-up display and instrument panel
  const [hc] = canvas(1024, 1024),
    [pc] = canvas(1280, 832),
    ht = tex(hc),
    pt = tex(pc);
  const hud = new THREE.Mesh(
      new THREE.PlaneGeometry(0.44, 0.44),
      new THREE.MeshBasicMaterial({
        map: ht,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    ),
    EYE = [0, 2.955, Z(5.04)];
  hud.position.set(0, EYE[1], EYE[2] - 0.62);
  hud.renderOrder = 20;
  hud.visible = false;
  B.add(hud);
  const scr = new THREE.Mesh(
    new THREE.PlaneGeometry(0.86, 0.559),
    new THREE.MeshBasicMaterial({ map: pt, toneMapped: false }),
  );
  scr.position.set(0, 2.435, Z(4.36));
  scr.rotation.x = -0.16;
  B.add(scr); // the combiner glass and its frame
  const comb = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.2),
    new THREE.MeshBasicMaterial({ color: 0x3a5a48, transparent: true, opacity: 0.07, depthWrite: false }),
  );
  comb.position.set(0, 2.92, Z(4.25));
  comb.rotation.x = -0.5;
  comb.renderOrder = 8;
  B.add(comb);
  add(
    cat([
      ...both(rod([0.105, 2.77, Z(4.3)], [0.105, 3.0, Z(4.2)], 0.006)),
      box(0.24, 0.1, 0.24, 0, 2.76, Z(4.25)),
    ]),
    dark,
  );
  // ---- undercarriage. Each leg pivots at its top; the group is hidden once folded.
  const leg = (x, y, s, parts, wheels) => {
    const o = new THREE.Group();
    o.position.set(x, y, Z(s));
    const sh = (g) => {
      g.translate(-x, -y, -Z(s));
      return g;
    };
    add(sh(cat(parts)), white, o);
    const W = [];
    for (const [wx, wy, ws, r, w] of wheels) {
      const [t, k] = wheelGeo(r, w),
        q = new THREE.Group();
      q.position.set(wx - x, wy - y, Z(ws) - Z(s));
      add(t, M.tyre, q);
      add(k, white, q);
      o.add(q);
      W.push([q, r]);
    }
    B.add(o);
    return { o, W };
  };
  const gear = [
    leg(
      0,
      1.35,
      5.55,
      [
        rod([0, 1.35, Z(5.55)], [0, 0.6, Z(5.52)], 0.085),
        rod([0, 0.62, Z(5.52)], [0, 0.29, Z(5.5)], 0.055),
        rod([-0.2, 0.29, Z(5.5)], [0.2, 0.29, Z(5.5)], 0.04),
        rod([0, 0.72, Z(5.55)], [0, 1.3, Z(6.6)], 0.045),
        rod([0, 0.5, Z(5.4)], [0, 0.62, Z(4.7)], 0.03),
        box(0.12, 0.1, 0.14, 0.17, 0.95, Z(5.4)),
        box(0.12, 0.1, 0.14, -0.17, 0.95, Z(5.4)),
      ],
      [
        [-0.175, 0.29, 5.5, 0.28, 0.16],
        [0.175, 0.29, 5.5, 0.28, 0.16],
      ],
    ),
    ...[1, -1].map((d) =>
      leg(
        d * 1.05,
        1.3,
        11.1,
        [
          rod([d * 1.05, 1.35, Z(11.1)], [d * 1.3, 0.82, Z(11.15)], 0.1),
          rod([d * 1.3, 0.84, Z(11.05)], [d * 1.36, 0.4, Z(11.5)], 0.08),
          rod([d * 1.08, 1.3, Z(11.7)], [d * 1.36, 0.5, Z(11.5)], 0.05),
          rod([d * 1.34, 0.385, Z(11.5)], [d * 1.6, 0.385, Z(11.5)], 0.06),
        ],
        [[d * 1.57, 0.385, 11.5, 0.385, 0.28]],
      ),
    ),
  ];
  const doors = [
    [0, box(0.03, 0.42, 1.3, 0.34, 0.98, Z(5.8), 0, 0, 0.12)],
    [0, box(0.03, 0.42, 1.3, -0.34, 0.98, Z(5.8), 0, 0, -0.12)],
    [1, box(0.03, 0.5, 1.5, 0.62, 0.92, Z(11.6), 0, 0, 0.1)],
    [2, box(0.03, 0.5, 1.5, -0.62, 0.92, Z(11.6), 0, 0, -0.1)],
  ].map(([, g]) => add(g, skin));
  const well = (f, a0, a1, s0, s1) =>
      done(
        grid(9, 9, (i, j) => {
          const s = s0 + ((s1 - s0) * i) / 8,
            [x, y] = f(s, Math.PI + a0 + ((a1 - a0) * j) / 8);
          return [x, y - 0.006, Z(s)];
        }),
        () => new V3(0, -1, 0),
      ),
    wells = add(cat([well(bodyAt, -0.34, 0.34, 5.1, 6.6), ...both(well(nacAt, -0.5, 0.5, 10.75, 12.35))]), inner);
  // ---- markings laid onto the curved skin
  const AT = atlas(),
    dm = lampPatch(
      new THREE.MeshStandardMaterial({
        map: AT,
        transparent: true,
        roughness: 0.6,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
        side: THREE.DoubleSide,
      }),
    ),
    decals = [];
  const uv = (r, u, v) => [(r[0] + (r[2] - r[0]) * u) / 2048, 1 - (r[1] + (r[3] - r[1]) * v) / 1024],
    sticker = (r, s0, s1, y1, y0, sd, f, face) => {
      const n = 10;
      decals.push(
        prim(
          done(
            grid(n + 1, n + 1, (i, j) => {
              const u = j / n,
                v = i / n,
                s = s0 + (s1 - s0) * u,
                y = y1 + (y0 - y1) * v;
              return [sd * (f(s, y) + 0.007), y, Z(s), ...uv(r, sd < 0 || face ? u : 1 - u, v)];
            }),
            () => new V3(sd, 0, 0),
            2,
          ),
        ),
      );
    };
  const flat = (r, x0, x1, s0, s1, up, turn) => {
    const n = 8;
    decals.push(
      prim(
        done(
          grid(n + 1, n + 1, (i, j) => {
            const u = j / n,
              v = i / n,
              x = x0 + (x1 - x0) * u,
              s = s0 + (s1 - s0) * v;
            return [x, wingY(Math.abs(x), s, up) + (up ? 0.007 : -0.007), Z(s), ...uv(r, up ? u : 1 - u, v)];
          }),
          () => new V3(0, up ? 1 : -1, 0),
          2,
        ),
      ),
    );
  };
  const R = {
    roo: [10, 10, 502, 502],
    num: [520, 110, 1016, 400],
    ser: [1030, 80, 1550, 440],
    tri: [20, 540, 710, 880],
    res: [760, 560, 1120, 770],
  };
  for (const sd of [-1, 1]) {
    sticker(R.roo, 4.56, 5.04, 2.05, 1.57, sd, bodySide, 1);
    sticker(R.num, 3.05, 3.72, 2.42, 2.03, sd, bodySide);
    sticker(R.res, 3.86, 4.42, 2.5, 2.24, sd, bodySide);
    sticker(R.ser, 13.35, 14.3, 2.0, 1.38, sd, nacSide);
    sticker(R.tri, sd < 0 ? 9.15 : 9.15, 10.45, 1.98, 1.4, sd, nacSide, 1);
  }
  flat(R.roo, -5.45, -4.75, 11.35, 12.05, true);
  flat(R.roo, 4.75, 5.45, 11.35, 12.05, true);
  flat(R.roo, -5.45, -4.75, 11.35, 12.05, false);
  flat(R.roo, 4.75, 5.45, 11.35, 12.05, false);
  const dc = add(cat(decals), dm, B, false);
  dc.renderOrder = 2;
  // formation strips: pale yellow by day, faintly glowing at night
  const strip = new THREE.MeshStandardMaterial({
      color: 0xb9b06a,
      roughness: 0.5,
      emissive: 0xc8d84a,
      emissiveIntensity: 0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
      side: THREE.DoubleSide,
    }),
    sg = [];
  const lay = (s0, s1, y, h, f) => {
    for (const sd of [-1, 1])
      sg.push(
        prim(
          done(
            grid(3, 9, (i, j) => {
              const s = s0 + ((s1 - s0) * j) / 8,
                yy = y + h * (i / 2 - 0.5);
              return [sd * (f(s, yy) + 0.007), yy, Z(s)];
            }),
            () => new V3(sd, 0, 0),
            2,
          ),
        ),
      );
  };
  lay(2.1, 2.72, 1.78, 0.055, bodySide);
  lay(13.5, 14.3, 2.18, 0.055, nacSide);
  for (const sd of [-1, 1])
    for (const face of [-1, 1]) {
      const a = fst(0.55),
        b = fst(1.33),
        k = (q, s) => [sd * (q.o[0] + q.n[0] * face * 0.062), q.o[1] + q.n[1] * face * 0.062, Z(s)];
      const g = grid(2, 2, (i, j) => {
        const q = i ? b : a,
          s = FIN0 + (i ? 2.08 : 1.61) + j * 0.035;
        return k(q, s);
      });
      sg.push(prim(done(g, () => new V3(sd * face, 0, 0), 2)));
    }
  add(cat(sg), strip, B, false);
  bigCaster(B);
  for (const o of [...glasses, hud, scr, comb, dc, ...cans]) o.castShadow = false;
  hud.layers.set(0);
  const lights = [
    [-6.5, WY(6.35), Z(10.9), 0],
    [6.5, WY(6.35), Z(10.9), 1],
    [-2.25, 4.75, Z(16.05), 2],
    [2.25, 4.75, Z(16.05), 3],
    [0, 3.12, Z(10.4), 3],
    [0, 0.95, Z(5.3), 5],
  ].map(([x, y, z, k]) => [x, y - CGY, z, k]);
  return {
    group: G,
    body: B,
    surf,
    noz,
    heat,
    gear,
    doors,
    wells,
    pilot,
    wso,
    hud: { m: hud, cv: hc, tx: ht },
    panel: { m: scr, cv: pc, tx: pt },
    comb,
    strip,
    glasses,
    lights,
    eye: [EYE[0], EYE[1] - CGY, EYE[2]],
    tips: [
      [-6.6, WY(6.35) - CGY, Z(13.3)],
      [6.6, WY(6.35) - CGY, Z(13.3)],
    ],
    nozzle: [
      [-0.665, 2.045 - CGY, Z(17.2)],
      [0.665, 2.045 - CGY, Z(17.2)],
    ],
  };
}
