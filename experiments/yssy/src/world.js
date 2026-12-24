import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { assetBase } from './geo.js';
import { graphics } from './graphics.js';
// World data, height queries, collision surfaces and the shared material patching used for night lighting.
export const world = { ready: false };
const FN = 3001,
  FS = 6,
  FH = 9000,
  CN = 1601,
  CS = 50,
  CH = 40000;
let hf, hc;
const bil = (A, n, s, h, k, x, z) => {
  const u = (x + h) / s,
    v = (z + h) / s,
    i = Math.max(0, Math.min(n - 2, u | 0)),
    j = Math.max(0, Math.min(n - 2, v | 0)),
    fx = Math.min(1, Math.max(0, u - i)),
    fy = Math.min(1, Math.max(0, v - j)),
    q = j * n + i;
  return ((A[q] * (1 - fx) + A[q + 1] * fx) * (1 - fy) + (A[q + n] * (1 - fx) + A[q + n + 1] * fx) * fy) * k;
};
export const rawH = (x, z) =>
  Math.abs(x) < FH - 12 && Math.abs(z) < FH - 12
    ? bil(hf, FN, FS, FH, 0.01, x, z)
    : bil(hc, CN, CS, CH, 0.05, x, z);
export const groundH = (x, z) => Math.max(0, rawH(x, z)); // the sea surface counts as ground
export async function loadWorld(progress) {
  // Decode in pairs to bound transient memory on laptops. The large masks
  // are never both in flight at once. These are gzip files, not HTTP encoding.
  async function get(name) {
    const r = await fetch(assetBase + 'world/' + name + '.gz', { signal: AbortSignal.timeout(60000) });
    if (r.status === 404 && ['localhost', '127.0.0.1'].includes(location.hostname)) {
      throw new Error(
        'For map data and live aircraft run make -C experiments/yssy preview and open the preview URL.',
      );
    }
    if (!r.ok) throw new Error('Could not load ' + name + ' (HTTP ' + r.status + '). Reload to try again.');
    const payload = new Response(r.body.pipeThrough(new DecompressionStream('gzip')));
    const result = await (name.endsWith('.json') ? payload.json() : payload.arrayBuffer());
    progress?.();
    return result;
  }
  const [a, b] = await Promise.all([get('height-fine.bin'), get('height-coarse.bin')]);
  const [c, d] = await Promise.all([get('airfield.json'), get('surface.bin')]);
  const [e, h] = await Promise.all([get('surface2.bin'), get('trees.bin')]);
  const [f, kb] = await Promise.all([get('roads.json'), get('kerbs.bin')]);
  const [g, i] = await Promise.all([get('buildings.json'), get('misc.json')]);
  const [lm, pr] = await Promise.all([get('lamps.bin'), get('piers.bin')]);
  hf = new Int16Array(a);
  hc = new Int16Array(b);
  Object.assign(world, {
    air: c,
    roads: f,
    buildings: g,
    trees: new Float32Array(h),
    misc: i,
    kerbs: new Float32Array(kb),
    lamps: new Float32Array(lm),
    piers: new Float32Array(pr),
    s1: new Uint8Array(d),
    s2: new Uint8Array(e),
  });
  // Share the reduced network with the traffic simulator and the map. Keep
  // bridges, cuttings, tunnels and airport service roads at every detail level.
  if (Number.isFinite(graphics.localRoads)) {
    world.roads = world.roads.filter((road) => {
      if (
        road.b ||
        road.t ||
        road.a ||
        road.dk ||
        road.pg ||
        !/^(residential|service|living_street|unclassified)$/.test(road.c)
      )
        return true;
      for (let i = 0; i < road.p.length; i += 3) {
        if (
          Math.max(Math.abs(road.p[i]), Math.abs(road.p[i + 1])) <= graphics.localRoads ||
          sdf(4, road.p[i], road.p[i + 1]) < 6
        )
          return true;
      }
      return false;
    });
  }
  world.tS1 = surfaceTexture(world.s1, c.sdf);
  world.tS2 = surfaceTexture(world.s2, c.sdf);
  world.ready = true;
}

// Keep the original distance fields for exact collision and placement queries.
// The renderer samples a smaller copy, saving both GPU memory and mipmap work.
function surfaceTexture(source, { px, py }) {
  const step = graphics.surfaceStep;
  const width = Math.ceil(px / step),
    height = Math.ceil(py / step);
  let data = source;
  if (step > 1) {
    data = new Uint8Array(width * height * 4);
    // Bilinear sample at the centre of each texel, preserving signed distances.
    const half = step / 2 - 1;
    for (let y = 0; y < height; y++) {
      const row = Math.min(py - 2, y * step + half) * px;
      for (let x = 0; x < width; x++) {
        const start = 4 * (row + Math.min(px - 2, x * step + half));
        const out = 4 * (y * width + x);
        for (let c = 0; c < 4; c++) {
          const a = start + c,
            b = a + 4 * px;
          data[out + c] = (source[a] + source[a + 4] + source[b] + source[b + 4] + 2) >> 2;
        }
      }
    }
  }
  const t = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8 / step;
  t.needsUpdate = true;
  return t;
}
// signed distance lookup: c 0..3 runway, taxiway, apron, airside road | 4..7 cutting, aerodrome, building, public road
export function sdf(c, x, z) {
  const S = world.air.sdf,
    i = Math.floor(((x - S.x0) / S.w) * S.px),
    j = Math.floor(((z - S.z0) / S.h) * S.py);
  if (i < 0 || j < 0 || i >= S.px || j >= S.py) return 16;
  const A = c < 4 ? world.s1 : world.s2;
  return (A[(j * S.px + i) * 4 + (c & 3)] / 255 - 0.5) * 32;
}

// ---- walkable/drivable surfaces above or below the terrain, and solid walls -----------------------------------------
const G = 24,
  key = (i, j) => (i + 4096) * 8192 + j + 4096;
export const surf = new Map(),
  walls = new Map(),
  roofs = new Map();
const put = (m, x0, z0, x1, z1, o) => {
  for (let i = Math.floor(x0 / G); i <= Math.floor(x1 / G); i++)
    for (let j = Math.floor(z0 / G); j <= Math.floor(z1 / G); j++) {
      const k = key(i, j);
      let a = m.get(k);
      if (!a) m.set(k, (a = []));
      a.push(o);
    }
};
export function addDeck(ax, ay, az, bx, by, bz, w, tun, bored) {
  const o = { ax, ay, az, bx, by, bz, hw: w / 2, tun, bored, L: Math.hypot(bx - ax, bz - az) || 1 };
  put(surf, Math.min(ax, bx) - w, Math.min(az, bz) - w, Math.max(ax, bx) + w, Math.max(az, bz) + w, o);
}
export function addWall(ax, az, bx, bz, y0, y1) {
  put(walls, Math.min(ax, bx) - 0.5, Math.min(az, bz) - 0.5, Math.max(ax, bx) + 0.5, Math.max(az, bz) + 0.5, [
    ax,
    az,
    bx,
    bz,
    y0,
    y1,
  ]);
}
export function addRoof(poly, y, holes) {
  let x0 = 1e9,
    x1 = -1e9,
    z0 = 1e9,
    z1 = -1e9;
  for (let i = 0; i < poly.length; i += 2) {
    x0 = Math.min(x0, poly[i]);
    x1 = Math.max(x1, poly[i]);
    z0 = Math.min(z0, poly[i + 1]);
    z1 = Math.max(z1, poly[i + 1]);
  }
  put(roofs, x0, z0, x1, z1, { p: poly, y, holes });
}
const pip = (x, z, p) => {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i])
      c = !c;
  return c;
};
// Highest surface at or below y+step. Returns {y, kind}; terrain is ignored where a road cutting has been carved out.
export function floorAt(x, z, y, step = 0.9) {
  let best = -1e9,
    kind = 'ground',
    low = null,
    bored = 0;
  const lim = y + step,
    k = key(Math.floor(x / G), Math.floor(z / G));
  let cut = sdf(4, x, z) < -0.1;
  for (const s of surf.get(k) || []) {
    const dx = s.bx - s.ax,
      dz = s.bz - s.az,
      t = ((x - s.ax) * dx + (z - s.az) * dz) / (s.L * s.L);
    if (t < -0.03 || t > 1.03) continue;
    const d = Math.abs((x - s.ax) * dz - (z - s.az) * dx) / s.L;
    if (d > s.hw + 0.3) continue;
    const h = s.ay + (s.by - s.ay) * Math.min(1, Math.max(0, t));
    if (s.tun && (low === null || h < low)) low = h;
    if (h <= lim && h > best) {
      best = h;
      kind = s.tun ? 'tunnel' : 'road';
      bored = s.bored;
    }
  }
  for (const r of roofs.get(k) || [])
    if (r.y <= lim && r.y > best && pip(x, z, r.p) && !r.holes?.some((h) => pip(x, z, h))) {
      best = r.y;
      kind = 'roof';
    }
  const g = groundH(x, z);
  if (
    !cut &&
    (g <= lim || best < -1e8) &&
    g > best &&
    !(kind === 'tunnel' && (g > lim || y - best < (bored ? Math.max(1.4, g - y) : g - y)))
  ) {
    best = g;
    kind = rawH(x, z) < 0 ? 'water' : 'ground';
  }
  if (best < -1e8) {
    best = low ?? g;
  }
  return { y: best, kind };
}
// Main roads stay open: drop any barrier or building wall that would cross the lane at road height, such as where ramps merge on a bridge.
export const opened = []; // every solid wall that had to be opened because it stood in a lane: each one is a drawing fault worth fixing at its source
export function openRoads() {
  const dead = new Set();
  opened.length = 0;
  for (const r of world.roads) {
    const sv = r.a || /service|busway/.test(r.c);
    if (sv && r.t) continue;
    const p = r.p,
      O = sv ? [-0.9, 0, 0.9] : [-1.1, 0, 1.1];
    if (Math.hypot(p[0], p[1]) > 5500) continue;
    let J0 = 0,
      J1 = 0;
    for (let i = 0; i < (r.j?.length || 0); i += 2) {
      if (r.j[i] === 0) J0 = 1;
      if (r.j[i] === p.length / 3 - 1) J1 = 1;
    }
    for (let i = 0; i + 5 < p.length; i += 3) {
      const dx = p[i + 3] - p[i],
        dz = p[i + 4] - p[i + 1],
        l = Math.hypot(dx, dz);
      if (l < 0.05) continue;
      const e0 = i === 0 && !J0,
        e1 = i + 6 >= p.length && !J1;
      /* a lane that ends at a wall leaves the wall alone */ for (const o of O) {
        const ax = p[i] - (dz / l) * o,
          az = p[i + 1] + (dx / l) * o;
        for (let gi = Math.floor(Math.min(ax, ax + dx) / G); gi <= Math.floor(Math.max(ax, ax + dx) / G); gi++)
          for (let gj = Math.floor(Math.min(az, az + dz) / G); gj <= Math.floor(Math.max(az, az + dz) / G); gj++)
            for (const w of walls.get(key(gi, gj)) || []) {
              if (dead.has(w)) continue;
              const ex = w[2] - w[0],
                ez = w[3] - w[1],
                q = dx * ez - dz * ex;
              if (Math.abs(q) < 1e-6) continue;
              const t = ((w[0] - ax) * ez - (w[1] - az) * ex) / q,
                u = ((w[0] - ax) * dz - (w[1] - az) * dx) / q;
              if (t < -0.02 || t > 1.02 || u < 0 || u > 1 || (e0 && t * l < 1.2) || (e1 && (1 - t) * l < 1.2))
                continue;
              const y = p[i + 2] + (p[i + 5] - p[i + 2]) * t;
              if (w[4] < y + 1.4 && w[5] > y + 0.3) {
                dead.add(w);
                opened.push({ x: p[i] + dx * t, z: p[i + 1] + dz * t, y, w, r });
              }
            }
      }
    }
  }
  if (dead.size)
    for (const [k, a] of walls)
      if (a.some((w) => dead.has(w)))
        walls.set(
          k,
          a.filter((w) => !dead.has(w)),
        );
  return dead.size;
}
// Push a vertical capsule out of walls. Returns true when something was hit.
export function collide(p, r, y0, y1, vel) {
  let hit = false;
  const i0 = Math.floor((p.x - r) / G),
    i1 = Math.floor((p.x + r) / G),
    j0 = Math.floor((p.z - r) / G),
    j1 = Math.floor((p.z + r) / G);
  for (let i = i0; i <= i1; i++)
    for (let j = j0; j <= j1; j++)
      for (const w of walls.get(key(i, j)) || []) {
        if (w[5] < y0 || w[4] > y1) continue;
        const dx = w[2] - w[0],
          dz = w[3] - w[1],
          L = dx * dx + dz * dz || 1;
        let t = ((p.x - w[0]) * dx + (p.z - w[1]) * dz) / L;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = p.x - w[0] - dx * t,
          ez = p.z - w[1] - dz * t,
          d = Math.hypot(ex, ez);
        if (d < r && d > 1e-5) {
          const nx = ex / d,
            nz = ez / d;
          p.x += nx * (r - d);
          p.z += nz * (r - d);
          if (vel) {
            const v = vel.x * nx + vel.z * nz;
            if (v < 0) {
              vel.x -= v * nx;
              vel.z -= v * nz;
            }
          }
          hit = true;
        }
      }
  return hit;
}

// ---- material patching ----------------------------------------------------------------------------------------------
export const G_U = {
  uFogB: { value: 0 },
  uTime: { value: 0 },
  uLamp: { value: 0 },
  uWet: { value: 0 },
  uWind: { value: new THREE.Vector2(1, 0) },
  tS1: { value: null },
  tS2: { value: null },
  uSR: { value: new THREE.Vector4() },
  tLamp: { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) },
  uHP: { value: new THREE.Vector4() },
  uHD: { value: new THREE.Vector4(0, 0, -1, 0.9) },
};
export const setSurfaceUniforms = () => {
  const S = world.air.sdf;
  G_U.tS1.value = world.tS1;
  G_U.tS2.value = world.tS2;
  G_U.uSR.value.set(S.x0, S.z0, S.w, S.h);
};
export const LAMP = /* glsl */ `uniform sampler2D tS1,tS2,tLamp; uniform vec4 uSR; uniform float uLamp,uTime,uWet; uniform vec2 uWind; uniform vec4 uHP,uHD;
vec3 beam(vec3 p,vec3 n){ vec3 d=p-uHP.xyz; float l=length(d); d/=max(l,.01); float c=smoothstep(uHD.w,mix(uHD.w,1.,.6),dot(d,uHD.xyz)); return vec3(1.,.95,.84)*uHP.w*c*max(.2,-dot(d,n))/(1.+l*l*.012)*smoothstep(.6,2.5,l); }
vec3 lampIrr0(vec3 p,vec3 n){ if(uLamp<.01) return vec3(0.); vec2 u=(p.xz-uSR.xy)/uSR.zw; float up=.55+.45*n.y; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) return vec3(.05,.042,.032)*uLamp*up; vec4 a=(textureLod(tS1,u,1.5)-.5)*32.,b=(textureLod(tS2,u,1.5)-.5)*32.; float h=exp(-max(0.,p.y-9.)/22.); vec3 lp=textureLod(tLamp,u,0.).rgb; vec3 c=lp*(.45+.75*lp)*1.05+vec3(1.,.93,.82)*.05*smoothstep(15.,-6.,a.b)+vec3(1.,.86,.66)*.17*smoothstep(13.5,1.,b.b); return (c*h+vec3(.013,.0125,.0125))*uLamp*up; }
vec3 lampIrr(vec3 p,vec3 n){ return lampIrr0(p,n)+(uHP.w>.001?beam(p,n):vec3(0.)); }`;
// Chainable onBeforeCompile helper: patch(material, key, shader => {...})
// Kept outside material.userData on purpose: material.clone() copies userData through JSON, and these uniforms hold 80 MB of map data (about a second per clone).
const PATCH = new WeakMap();
export function patch(m, key, fn, uniforms = {}) {
  let L = PATCH.get(m);
  if (!L) PATCH.set(m, (L = []));
  L.push([key, fn, uniforms]);
  m.onBeforeCompile = (s, r) => {
    for (const [, f, u] of L) {
      Object.assign(s.uniforms, u);
      f(s, r);
    }
  };
  m.customProgramCacheKey = () => L.map((p) => p[0]).join('|');
  return m;
}
export const WP_V = (s) => {
  if (!s.vertexShader.includes('vWP=')) {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n{ vec4 wp4=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp4=instanceMatrix*wp4;\n#endif\nvWP=(modelMatrix*wp4).xyz; }',
      );
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;');
  }
};
export const lampPatch = (m) =>
  patch(
    m,
    'lamp',
    (s) => {
      WP_V(s);
      s.fragmentShader = s.fragmentShader
        .replace('varying vec3 vWP;', 'varying vec3 vWP;\n' + LAMP)
        .replace(
          '#include <lights_fragment_end>',
          '#include <lights_fragment_end>\n{ vec3 wn=inverseTransformDirection(normal,viewMatrix); reflectedLight.indirectDiffuse+=material.diffuseColor*lampIrr(vWP,wn); }',
        );
    },
    G_U,
  );
export const std = (o, lamp = true) => {
  const m = new THREE.MeshStandardMaterial(o);
  return lamp ? lampPatch(m) : m;
};
export { NOISE };
// geometry accumulator for merged static meshes
export class Geo {
  constructor(ex = {}) {
    this.p = [];
    this.n = [];
    this.u = [];
    this.i = [];
    this.ex = ex;
    this.x = Object.fromEntries(Object.keys(ex).map((k) => [k, []]));
  }
  v(x, y, z, nx, ny, nz, u = 0, v = 0, e) {
    this.p.push(x, y, z);
    this.n.push(nx, ny, nz);
    this.u.push(u, v);
    for (const k in this.ex) {
      const a = e?.[k];
      for (let q = 0; q < this.ex[k]; q++) this.x[k].push(a ? (a[q] ?? 0) : 0);
    }
    return this.p.length / 3 - 1;
  }
  quad(a, b, c, d, n, uv = [0, 0, 1, 0, 1, 1, 0, 1], e) {
    const k = this.p.length / 3;
    [a, b, c, d].forEach((q, i) => this.v(q[0], q[1], q[2], n[0], n[1], n[2], uv[i * 2], uv[i * 2 + 1], e));
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  box(cx, cy, cz, sx, sy, sz, rot = 0, e, col) {
    const c = Math.cos(rot),
      s = Math.sin(rot),
      P = (x, y, z) => [cx + x * c + z * s, cy + y, cz - x * s + z * c],
      N = (x, y, z) => [x * c + z * s, y, -x * s + z * c],
      a = sx / 2,
      b = sy / 2,
      d = sz / 2;
    const q = (p0, p1, p2, p3, n, w, h) =>
      this.quad(P(...p0), P(...p1), P(...p2), P(...p3), N(...n), [0, 0, w, 0, w, h, 0, h], e);
    q([-a, -b, d], [a, -b, d], [a, b, d], [-a, b, d], [0, 0, 1], sx, sy);
    q([a, -b, -d], [-a, -b, -d], [-a, b, -d], [a, b, -d], [0, 0, -1], sx, sy);
    q([a, -b, d], [a, -b, -d], [a, b, -d], [a, b, d], [1, 0, 0], sz, sy);
    q([-a, -b, -d], [-a, -b, d], [-a, b, d], [-a, b, -d], [-1, 0, 0], sz, sy);
    q([-a, b, d], [a, b, d], [a, b, -d], [-a, b, -d], [0, 1, 0], sx, sz);
    q([-a, -b, -d], [a, -b, -d], [a, -b, d], [-a, -b, d], [0, -1, 0], sx, sz);
  }
  cyl(cx, y0, cz, r0, r1, h, seg = 12, e, cap = true) {
    const k = this.p.length / 3;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * 6.28318,
        c = Math.cos(a),
        s = Math.sin(a);
      this.v(cx + c * r0, y0, cz + s * r0, c, 0, s, (i / seg) * 6.28 * r0, 0, e);
      this.v(cx + c * r1, y0 + h, cz + s * r1, c, 0, s, (i / seg) * 6.28 * r0, h, e);
    }
    for (let i = 0; i < seg; i++) {
      const a = k + i * 2;
      this.i.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
    if (cap && r1 > 0.01) {
      const c0 = this.v(cx, y0 + h, cz, 0, 1, 0, 0, 0, e),
        b = this.p.length / 3;
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * 6.28318;
        this.v(cx + Math.cos(a) * r1, y0 + h, cz + Math.sin(a) * r1, 0, 1, 0, 0, 0, e);
      }
      for (let i = 0; i < seg; i++) this.i.push(c0, b + i + 1, b + i);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    for (const k in this.ex) g.setAttribute(k, new THREE.Float32BufferAttribute(this.x[k], this.ex[k]));
    g.setIndex(
      this.p.length / 3 > 65535
        ? new THREE.Uint32BufferAttribute(this.i, 1)
        : new THREE.Uint16BufferAttribute(this.i, 1),
    );
    g.computeBoundingSphere();
    return g;
  }
  get empty() {
    return !this.p.length;
  }
}
export const rng = (s) => () => {
  s |= 0;
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Split a big merged mesh into square cells that share its vertex buffers, so each cell can be culled on its own.
export function cells(mesh, size = 500) {
  const g = mesh.geometry,
    P = g.attributes.position.array,
    I = g.index.array,
    M = new Map();
  for (let i = 0; i < I.length; i += 3) {
    const x = P[I[i] * 3],
      z = P[I[i] * 3 + 2],
      k = Math.floor(x / size) + ',' + Math.floor(z / size);
    (M.get(k) || M.set(k, []).get(k)).push(I[i], I[i + 1], I[i + 2]);
  }
  const out = new THREE.Group();
  for (const L of M.values()) {
    const q = new THREE.BufferGeometry();
    for (const n in g.attributes) q.setAttribute(n, g.attributes[n]);
    q.setIndex(
      new THREE.BufferAttribute(g.attributes.position.count > 65535 ? new Uint32Array(L) : new Uint16Array(L), 1),
    );
    const b = new THREE.Box3(),
      v = new THREE.Vector3();
    for (const i of L) b.expandByPoint(v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]));
    q.boundingBox = b;
    q.boundingSphere = b.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(q, mesh.material);
    m.castShadow = mesh.castShadow;
    m.receiveShadow = mesh.receiveShadow;
    m.layers.mask = mesh.layers.mask;
    m.matrixAutoUpdate = false;
    m.renderOrder = mesh.renderOrder;
    m.customDepthMaterial = mesh.customDepthMaterial;
    out.add(m);
  }
  return out;
}
