import * as THREE from 'three';
import { graphics, profile } from './graphics.js';
import { world, groundH, rawH, sdf, std, lampPatch, patch, Geo, rng, G_U, LAMP, addWall, cells } from './world.js';
import { LAYER_BIG, bigCaster } from './engine.js';
import { toWorld } from './geo.js';
import { merge } from './planes.js';
import { buildRail } from './rail.js';
const V3 = THREE.Vector3;

// ================================================================ trees
// Four species as real meshes near the camera; the same meshes are baked to an atlas and drawn as lit billboards further out.
function leafTexture(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d'),
    r = rng(kind * 77 + 5);
  g.clearRect(0, 0, 256, 256);
  const pal = [
    ['#4d5c33', '#66754a', '#3a4a2a', '#7c8a5e'],
    ['#2f4a22', '#42602f', '#22371a', '#5a7a3e'],
    ['#2b4426', '#36542f', '#1f351c', '#44643a'],
    ['#4a6a2c', '#5f8238', '#3a5524', '#7b9a4c'],
  ][kind];
  if (kind === 2) {
    for (let i = 0; i < 110; i++) {
      const x = 4 + i * 2.2,
        l = 100 * (1 - Math.abs(i - 50) / 82) * (0.75 + r() * 0.3);
      g.strokeStyle = pal[(r() * 4) | 0];
      g.lineWidth = 3;
      g.lineCap = 'round';
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(x, 128);
        g.quadraticCurveTo(x + 14, 128 + s * l * 0.5, x + 26, 128 + s * l * 0.75);
        g.stroke();
      }
    }
    g.strokeStyle = '#4a3b2a';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(0, 128);
    g.lineTo(250, 128);
    g.stroke();
    return tex(c);
  }
  if (kind === 3) {
    g.strokeStyle = '#6f7d3a';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(0, 128);
    g.lineTo(256, 128);
    g.stroke();
    for (let i = 0; i < 62; i++) {
      const x = 4 + i * 4,
        l = 108 * Math.sin(Math.min(1, (i + 6) / 40) * 1.57) * (i > 44 ? 1 - (i - 44) / 22 : 1);
      g.strokeStyle = pal[(r() * 4) | 0];
      g.lineWidth = 4.5;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(x, 128);
        g.lineTo(x + 26, 128 + s * l);
        g.stroke();
      }
    }
    return tex(c);
  }
  const n = kind ? 330 : 210;
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283,
      d = Math.pow(r(), 0.62) * 108,
      x = 128 + Math.cos(a) * d,
      y = 128 + Math.sin(a) * d;
    g.save();
    g.translate(x, y);
    g.rotate(kind ? r() * 6.28 : 1.2 + r() * 0.9);
    g.fillStyle = pal[(r() * 4) | 0];
    g.beginPath();
    g.ellipse(0, 0, kind ? 12 : 15, kind ? 6.5 : 4.2, 0, 0, 7);
    g.fill();
    g.restore();
  }
  return tex(c);
}
const tex = (c) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
// unit trees: height 1 at scale 1 (scaled per instance)
function treeGeo(kind) {
  const r = rng(kind * 991 + 17),
    W = new Geo({ color: 3 }),
    L = new Geo({ color: 3 });
  const limb = (a, b, r0, r1, col) => {
    const d = new V3().subVectors(b, a),
      l = d.length();
    d.normalize();
    const s = new V3(0, 1, 0).cross(d);
    if (s.lengthSq() < 1e-4) s.set(1, 0, 0);
    s.normalize();
    const t = d.clone().cross(s),
      k = W.p.length / 3;
    for (let i = 0; i <= 6; i++) {
      const q = (i / 6) * 6.283,
        n = s.clone().multiplyScalar(Math.cos(q)).addScaledVector(t, Math.sin(q));
      for (const [p, R] of [
        [a, r0],
        [b, r1],
      ])
        W.v(p.x + n.x * R, p.y + n.y * R, p.z + n.z * R, n.x, n.y, n.z, 0, 0, { color: col });
    }
    for (let i = 0; i < 6; i++) {
      const q = k + i * 2;
      W.i.push(q, q + 1, q + 2, q + 2, q + 1, q + 3);
    }
  };
  const C = new V3(0, 0.62, 0);
  const card = (p, sz, yaw, pitch, roll = 0, asp = 1, off = 0) => {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')),
      u = new V3(1, 0, 0).applyMatrix4(m).multiplyScalar(sz),
      v = new V3(0, 1, 0).applyMatrix4(m).multiplyScalar(sz * asp);
    const n = p.clone().sub(C);
    n.y = n.y * 1.1 + 0.16;
    n.normalize();
    const ao =
      0.5 +
      0.5 *
        Math.min(1, p.clone().sub(C).length() / 0.33) *
        (0.75 + 0.25 * Math.min(1, Math.max(0, (p.y - 0.3) / 0.5)));
    const k = L.p.length / 3;
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const q = p
        .clone()
        .addScaledVector(u, a * 0.5 + off)
        .addScaledVector(v, b * 0.5);
      const nn = n.clone().addScaledVector(q.clone().sub(p).normalize(), 0.35).normalize();
      L.v(q.x, q.y, q.z, nn.x, nn.y, nn.z, (a + 1) / 2, (b + 1) / 2, { color: [ao, ao, ao] });
    }
    L.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  if (kind === 0) {
    const col = [0.62, 0.57, 0.5],
      top = new V3(0.03, 0.5, 0.02);
    limb(new V3(0, -0.05, 0), top, 0.02, 0.012, col);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + r(),
        h = 0.32 + r() * 0.2,
        e = new V3(Math.cos(a) * (0.13 + r() * 0.14), h + 0.2 + r() * 0.22, Math.sin(a) * (0.13 + r() * 0.14));
      limb(new V3(0, h, 0), e, 0.009, 0.004, col);
      for (let k = 0; k < 9; k++)
        card(
          e.clone().add(new V3((r() - 0.5) * 0.2, (r() - 0.4) * 0.15, (r() - 0.5) * 0.2)),
          0.17 + r() * 0.09,
          r() * 6.28,
          (r() - 0.5) * 1.4,
        );
    }
    for (let k = 0; k < 14; k++)
      card(new V3((r() - 0.5) * 0.22, 0.72 + r() * 0.2, (r() - 0.5) * 0.22), 0.18, r() * 6.28, (r() - 0.5) * 1.5);
  } else if (kind === 1) {
    const col = [0.33, 0.28, 0.22];
    limb(new V3(0, -0.05, 0), new V3(0, 0.34, 0), 0.036, 0.026, col);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257;
      limb(new V3(0, 0.28, 0), new V3(Math.cos(a) * 0.22, 0.55, Math.sin(a) * 0.22), 0.018, 0.007, col);
    }
    for (let k = 0; k < 96; k++) {
      const a = r() * 6.283,
        y = Math.pow(r(), 0.7),
        R = 0.42 * Math.sqrt(1 - y * y * 0.8) * (0.72 + 0.3 * r());
      card(
        new V3(Math.cos(a) * R, 0.4 + y * 0.52, Math.sin(a) * R),
        0.22 + r() * 0.1,
        r() * 6.28,
        (r() - 0.5) * 1.7,
      );
    }
  } else if (kind === 2) {
    limb(new V3(0, -0.05, 0), new V3(0, 0.98, 0), 0.019, 0.003, [0.3, 0.25, 0.2]);
    for (let t = 0; t < 15; t++) {
      const y = 0.13 + t * 0.057,
        R = 0.235 * Math.pow(1 - (y - 0.08) / 0.95, 0.85) + 0.012,
        n = 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + t * 0.5;
        card(new V3(0, y, 0), R * 1.05, a, 0, 0.12, 0.5, 0.5);
        const m = L.p.length / 3;
        card(new V3(0, y, 0), R * 1.05, a, 1.4, 0.12, 0.5, 0.5);
      }
    }
  } else {
    limb(new V3(0, -0.05, 0), new V3(0.02, 0.8, 0.01), 0.021, 0.015, [0.45, 0.4, 0.34]);
    const top = new V3(0.02, 0.8, 0.01);
    for (let i = 0; i < 20; i++) {
      const a = i * 2.4,
        el = 0.75 - i * 0.075;
      let p = top.clone();
      const n = 3;
      for (let k = 0; k < n; k++) {
        const q = el - k * 0.45,
          d = new V3(Math.cos(a) * Math.cos(q), Math.sin(q), Math.sin(a) * Math.cos(q)).multiplyScalar(0.11),
          e = p.clone().add(d),
          s = new V3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.055),
          kk = L.p.length / 3,
          c = [0.75 + k * 0.1, 0.75 + k * 0.1, 0.75 + k * 0.1];
        for (const [Q, u] of [
          [p, k / n],
          [e, (k + 1) / n],
        ])
          for (const S of [-1, 1])
            L.v(Q.x + s.x * S, Q.y - 0.012, Q.z + s.z * S, d.x * 0.5, 0.8, d.z * 0.5, u, (S + 1) / 2, {
              color: c,
            });
        L.i.push(kk, kk + 1, kk + 2, kk + 2, kk + 1, kk + 3);
        p = e;
      }
    }
  }
  return [W.build(), L.build()];
}
const SP = [
  { w: 1.0, h: 1, sh: 0.95 },
  { w: 1.12, h: 1, sh: 1 },
  { w: 0.62, h: 1.02, sh: 0.5 },
  { w: 0.8, h: 1, sh: 0.8 },
];
class Trees {
  constructor(eng) {
    this.group = new THREE.Group();
    eng.scene.add(this.group);
    const T = world.trees,
      n = T.length / 3,
      r = rng(4242);
    this.R = graphics.treeDetail;
    this.cells = new Map();
    const CS = 500;
    this.leaf = [0, 1, 2, 3].map(leafTexture);
    const geos = [0, 1, 2, 3].map(treeGeo);
    this.max = [900, 900, 160, 200];
    this.wood = lampPatch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    this.near = geos.map(([w, l], k) => {
      const m = lampPatch(
        new THREE.MeshStandardMaterial({
          map: this.leaf[k],
          color: new THREE.Color(1.3, 1.3, 1.25),
          vertexColors: true,
          alphaTest: 0.42,
          side: THREE.DoubleSide,
          roughness: 0.8,
          alphaToCoverage: true,
        }),
      );
      this.wind(m);
      const a = new THREE.InstancedMesh(w, this.wood, this.max[k]),
        b = new THREE.InstancedMesh(l, m, this.max[k]);
      b.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.max[k] * 3).fill(1), 3);
      for (const o of [a, b]) {
        o.count = 0;
        o.frustumCulled = false;
        o.castShadow = o.receiveShadow = true;
        this.group.add(o);
      }
      return [a, b];
    });
    this.bake(eng, geos);
    let used = 0;
    for (let i = 0; i < n; i += graphics.treeStep) {
      const x = T[i * 3],
        z = T[i * 3 + 1],
        kd = T[i * 3 + 2];
      const q = r();
      if (sdf(5, x, z) < -4 && (sdf(1, x, z) < 22 || sdf(0, x, z) < 40)) continue;
      if (rawH(x, z) < 0.4) continue;
      const bay = x < -1500 && z > 300;
      let k = q < 0.58 ? 0 : q < 0.9 ? 1 : 2;
      if (k === 2 && !bay && r() < 0.8) k = 1;
      if (bay && r() < 0.1) k = 3;
      const h =
        (k === 0 ? 9 + r() * 10 : k === 1 ? 6 + r() * 6.5 : k === 2 ? 12 + r() * 12 : 6 + r() * 5) *
        (kd ? 1.05 : 0.88);
      const key = Math.floor(x / CS) + ',' + Math.floor(z / CS);
      let c = this.cells.get(key);
      if (!c)
        this.cells.set(
          key,
          (c = { cx: (Math.floor(x / CS) + 0.5) * CS, cz: (Math.floor(z / CS) + 0.5) * CS, t: [] }),
        );
      c.t.push(x, groundH(x, z) - 0.1, z, h, k, r());
      used++;
    }
    this.count = used;
    const quad = new THREE.PlaneGeometry(1, 1);
    quad.translate(0, 0.5, 0);
    const bm = (this.bm = new THREE.MeshStandardMaterial({
      map: this.atlas.texture,
      alphaTest: 0.4,
      roughness: 0.85,
      alphaToCoverage: true,
    }));
    this.bu = { uNC: { value: new THREE.Vector4(0, 0, 0, this.R) } };
    patch(
      bm,
      'treeBB',
      (s) => {
        s.vertexShader = s.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nattribute vec4 aT; attribute vec2 aK; uniform vec4 uNC; varying float vTint; varying vec3 vWP;',
          )
          .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=vec2((uv.x+aK.x)*.25,uv.y);')
          .replace(
            '#include <beginnormal_vertex>',
            'vec3 vd=cameraPosition-aT.xyz; vec3 rt=normalize(vec3(vd.z,0.,-vd.x)); vec3 fw=normalize(vec3(vd.x,0.,vd.z)); vec3 objectNormal=normalize(rt*(uv.x-.5)*1.5+vec3(0.,.25+uv.y*.75,0.)+fw*.55);',
          )
          .replace(
            '#include <begin_vertex>',
            'float near=step(length(aT.xz-uNC.xy),uNC.w); float ws=aK.x<.5?1.:aK.x<1.5?1.12:aK.x<2.5?.62:.8; vec3 transformed=aT.xyz+(rt*position.x*ws*(aK.y>.5?1.:-1.)+vec3(0.,position.y,0.))*aT.w*(1.-near); vTint=fract(aK.y*7.3); vWP=transformed;',
          );
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vTint; varying vec3 vWP;\n' + LAMP)
          .replace(
            '#include <map_fragment>',
            '#include <map_fragment>\ndiffuseColor.rgb*=mix(vec3(.58,.62,.55),vec3(.84,.8,.7),vTint);',
          )
          .replace(
            '#include <lights_fragment_end>',
            '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse+=material.diffuseColor*lampIrr(vWP,vec3(0.,1.,0.));',
          );
      },
      { ...G_U, ...this.bu },
    );
    for (const c of this.cells.values()) {
      const m = c.t.length / 6,
        g = new THREE.InstancedBufferGeometry();
      g.index = quad.index;
      g.attributes.position = quad.attributes.position;
      g.attributes.normal = quad.attributes.normal;
      g.attributes.uv = quad.attributes.uv;
      const A = new Float32Array(m * 4),
        K = new Float32Array(m * 2);
      let y0 = 1e9,
        y1 = -1e9;
      for (let i = 0; i < m; i++) {
        A.set(c.t.slice(i * 6, i * 6 + 4), i * 4);
        K[i * 2] = c.t[i * 6 + 4];
        K[i * 2 + 1] = c.t[i * 6 + 5];
        y0 = Math.min(y0, A[i * 4 + 1]);
        y1 = Math.max(y1, A[i * 4 + 1] + A[i * 4 + 3]);
      }
      g.setAttribute('aT', new THREE.InstancedBufferAttribute(A, 4));
      g.setAttribute('aK', new THREE.InstancedBufferAttribute(K, 2));
      g.instanceCount = m;
      g.boundingSphere = new THREE.Sphere(new V3(c.cx, (y0 + y1) / 2, c.cz), 370 + (y1 - y0) / 2);
      const o = (c.mesh = new THREE.Mesh(g, bm));
      o.receiveShadow = false;
      o.matrixAutoUpdate = false;
      this.group.add(o);
    }
    this.last = new V3(1e9, 0, 0);
  }
  wind(m) {
    patch(
      m,
      'leafwind',
      (s) => {
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec2 uWind;')
          .replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n{ float ph=0.;\n#ifdef USE_INSTANCING\nph=instanceMatrix[3].x*.13+instanceMatrix[3].z*.17;\n#endif\nfloat w=min(1.,length(uWind)*.07); transformed.xz+=vec2(sin(uTime*1.7+ph+position.y*5.),cos(uTime*1.3+ph))*w*.018*position.y; transformed.y+=sin(uTime*6.+ph+position.x*40.)*.0025*w; }',
          );
      },
      G_U,
    );
  }
  bake(eng, geos) {
    const size = 512 / graphics.treeStep;
    const r = eng.renderer,
      RT = (this.atlas = new THREE.WebGLRenderTarget(4 * size, size, {
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        colorSpace: THREE.SRGBColorSpace,
        samples: graphics.samples,
      }));
    RT.texture.colorSpace = THREE.SRGBColorSpace;
    RT.texture.anisotropy = 4;
    const s = new THREE.Scene();
    geos.forEach(([w, l], k) => {
      const a = new THREE.Mesh(w, new THREE.MeshBasicMaterial({ vertexColors: true })),
        b = new THREE.Mesh(
          l,
          new THREE.MeshBasicMaterial({
            map: this.leaf[k],
            vertexColors: true,
            alphaTest: 0.4,
            side: THREE.DoubleSide,
          }),
        );
      a.position.x = b.position.x = k * 10;
      a.frustumCulled = b.frustumCulled = false;
      s.add(a, b);
    });
    const cam = new THREE.OrthographicCamera(-0.5, 0.5, 1, 0, 0.1, 20);
    const old = r.getRenderTarget(),
      ca = r.getClearColor(new THREE.Color()),
      al = r.getClearAlpha(),
      sh = r.shadowMap.enabled;
    r.setRenderTarget(RT);
    r.setClearColor(0x4a5a38, 0);
    r.clear();
    r.autoClear = false;
    for (let k = 0; k < 4; k++) {
      const w = SP[k].w / 2;
      cam.left = -w;
      cam.right = w;
      cam.top = 1;
      cam.bottom = 0;
      cam.position.set(k * 10, 0, 5);
      cam.lookAt(k * 10, 0, 0);
      cam.updateProjectionMatrix();
      RT.viewport.set(k * size, 0, size, size);
      RT.scissor.set(k * size, 0, size, size);
      RT.scissorTest = true;
      r.setRenderTarget(RT);
      r.render(s, cam);
    }
    RT.scissorTest = false;
    RT.viewport.set(0, 0, 4 * size, size);
    r.autoClear = true;
    r.setRenderTarget(old);
    r.setClearColor(ca, al);
    r.shadowMap.enabled = sh;
  }
  update(p, far = graphics.treeRange) {
    for (const c of this.cells.values()) {
      const d = Math.hypot(c.cx - p.x, c.cz - p.z);
      c.mesh.visible = d < far;
    }
    if (Math.hypot(p.x - this.last.x, p.z - this.last.z) < 14 && Math.abs(p.y - this.last.y) < 40) return;
    this.last.copy(p);
    const hi = p.y - groundH(p.x, p.z),
      R = Math.max(1, Math.sqrt(Math.max(0, this.R ** 2 - Math.max(0, hi - 20) ** 2)));
    this.bu.uNC.value.set(p.x, p.z, 0, R);
    const n = [0, 0, 0, 0],
      M = new THREE.Matrix4(),
      Q = new THREE.Quaternion(),
      S = new V3(),
      P = new V3(),
      Y = new V3(0, 1, 0);
    let full = false;
    for (const c of this.cells.values()) {
      if (Math.hypot(c.cx - p.x, c.cz - p.z) > R + 360) continue;
      const t = c.t;
      for (let i = 0; i < t.length; i += 6) {
        const dx = t[i] - p.x,
          dz = t[i + 2] - p.z;
        if (dx * dx + dz * dz > R * R) continue;
        const k = t[i + 4],
          j = n[k];
        if (j >= this.max[k]) {
          full = true;
          continue;
        }
        n[k]++;
        P.set(t[i], t[i + 1], t[i + 2]);
        Q.setFromAxisAngle(Y, t[i + 5] * 6.283);
        S.setScalar(t[i + 3]);
        M.compose(P, Q, S);
        this.near[k][0].setMatrixAt(j, M);
        this.near[k][1].setMatrixAt(j, M);
        const v = (t[i + 5] * 7.3) % 1;
        this.near[k][1].instanceColor.setXYZ(j, 0.82 + 0.34 * v, 0.86 + 0.24 * v, 0.78 + 0.2 * v);
      }
    }
    this.near.forEach(([a, b], k) => {
      a.count = b.count = n[k];
      a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = b.instanceColor.needsUpdate = true;
    });
    this.full = full;
  }
}

// ================================================================ industrial and city landmarks
const col = (h) => new THREE.Color(h).toArray();
function beam(G, a, b, w, c, h = w) {
  const d = new V3().subVectors(b, a),
    l = d.length();
  d.normalize();
  const s = Math.abs(d.y) > 0.98 ? new V3(1, 0, 0) : new V3(0, 1, 0).cross(d).normalize(),
    t = d.clone().cross(s);
  const P = (e, i, j) => {
    const q = (e ? b : a)
      .clone()
      .addScaledVector(s, (i * w) / 2)
      .addScaledVector(t, (j * h) / 2);
    return [q.x, q.y, q.z];
  };
  const E = { color: c };
  for (const [i, j, k, m, n] of [
    [1, -1, 1, 1, s],
    [-1, 1, -1, -1, s.clone().negate()],
    [1, 1, -1, 1, t],
    [-1, -1, 1, -1, t.clone().negate()],
  ])
    G.quad(P(0, i, j), P(1, i, j), P(1, k, m), P(0, k, m), [n.x, n.y, n.z], undefined, E);
}
const xf = (x, z, y, rot) => {
  const c = Math.cos(rot),
    s = Math.sin(rot);
  return (a, b, d) => new V3(x + a * c + d * s, y + b, z - a * s + d * c);
};
export function buildScenery(scene, eng) {
  const detailed = profile === 'high';
  const trees = new Trees(eng),
    group = new THREE.Group();
  scene.add(group);
  const r = rng(99);
  const mat = std({ vertexColors: true, roughness: 0.62, metalness: 0.1, side: THREE.DoubleSide });
  const G = new Geo({ color: 3 }),
    M = world.misc;
  // ship-to-shore container cranes, boom facing the water
  const cr = M.cranes.map(([x, z]) => {
    let bx = 0,
      bz = 0;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.283;
      for (const d of [35, 55, 75])
        if (rawH(x + Math.sin(a) * d, z + Math.cos(a) * d) < 0) {
          bx += Math.sin(a);
          bz += Math.cos(a);
        }
    }
    return { x, z, a: Math.atan2(bx, bz), w: Math.hypot(bx, bz) };
  });
  const blue = col('#2b5fa6'),
    red = col('#b8342b'),
    wht = col('#d9dcdd'),
    gry = col('#8b9094');
  cr.forEach(({ x, z, a, w }, i) => {
    if (w < 1) return;
    const y = groundH(x, z),
      P = xf(x, z, y, a),
      c = x > 2300 && z > 2200 ? (i % 3 ? blue : red) : i % 2 ? red : blue;
    for (const sx of [-9, 9]) {
      for (const sz of [-15, 15]) {
        beam(G, P(sx, 0, sz), P(sx, 44, sz), 1.5, c);
        G.box(P(sx, 0.8, sz).x, y + 0.8, P(sx, 0.8, sz).z, 3.5, 1.6, 2, a, { color: gry });
      }
      beam(G, P(sx, 14, -15), P(sx, 14, 15), 1.3, c);
      beam(G, P(sx, 40, -15), P(sx, 40, 15), 1.3, c);
      beam(G, P(sx, 14, -15), P(sx, 40, 15), 0.7, c);
      beam(G, P(sx, 40, -15), P(sx * 0.5, 66, 6), 0.8, c);
      beam(G, P(sx, 44, 15), P(sx * 0.5, 66, 6), 1, c);
      beam(G, P(sx * 0.3, 42, -32), P(sx * 0.3, 42, 60), 1.2, c, 2);
      beam(G, P(sx * 0.5, 66, 6), P(sx * 0.3, 43, 52), 0.35, gry);
      beam(G, P(sx * 0.5, 66, 6), P(sx * 0.3, 43, 30), 0.35, gry);
      beam(G, P(sx * 0.5, 66, 6), P(sx * 0.3, 43, -30), 0.35, gry);
    }
    for (const h of [14, 40]) for (const sz of [-15, 15]) beam(G, P(-9, h, sz), P(9, h, sz), 1.2, c);
    beam(G, P(-4.5, 66, 6), P(4.5, 66, 6), 1, c);
    for (let k = -30; k < 60; k += 9) beam(G, P(-2.7, 42, k), P(2.7, 42, k), 0.5, c);
    const h = P(0, 46, -22);
    G.box(h.x, h.y, h.z, 7, 5, 12, a, { color: wht });
    const cb = P(0, 38.5, 4 + (i % 4) * 9);
    G.box(cb.x, cb.y, cb.z, 3, 3, 3, a, { color: wht });
  });
  // tanks with roof rails
  for (const [x, z, R, h] of M.tanks) {
    const y = groundH(x, z),
      H = Math.max(6, h),
      c = { color: R > 9 ? wht : col('#c9cdcb') };
    G.cyl(x, y - 0.5, z, R, R, H + 0.5, detailed ? (R > 8 ? 36 : 20) : 12, c);
    G.cyl(x, y + H, z, R, R * 0.15, R * 0.09, detailed ? 24 : 12, c);
    G.cyl(x, y + H - 0.35, z, R + 0.12, R + 0.12, 0.3, detailed ? (R > 8 ? 36 : 20) : 12, { color: gry });
    if (detailed && R > 6)
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * 4.4,
          b = ((i + 1) / 26) * 4.4;
        beam(
          G,
          new V3(x + Math.cos(a) * (R + 0.5), y + (i / 26) * H, z + Math.sin(a) * (R + 0.5)),
          new V3(x + Math.cos(b) * (R + 0.5), y + ((i + 1) / 26) * H, z + Math.sin(b) * (R + 0.5)),
          0.12,
          gry,
          0.7,
        );
      }
    if (Math.abs(x) < 3000 && Math.abs(z) < 4500)
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.283,
          b = ((i + 1) / 10) * 6.283;
        addWall(x + Math.cos(a) * R, z + Math.sin(a) * R, x + Math.cos(b) * R, z + Math.sin(b) * R, y - 1, y + H);
      }
  }
  // lattice pylons and radio masts
  for (const [x, z, h, t] of M.masts) {
    const y = groundH(x, z);
    const st = col('#9aa0a2');
    if (profile !== 'low' && (t === 'pylon' || h > 24)) {
      const w = Math.min(6, h * 0.16),
        n = 6,
        c = (k, i) => {
          const f = 1 - 0.82 * Math.min(1, k / (n * 0.8)),
            a = (i * Math.PI) / 2 + 0.785;
          return new V3(x + Math.cos(a) * w * f * 0.7, y + (h * k) / n, z + Math.sin(a) * w * f * 0.7);
        };
      for (let k = 0; k < n; k++)
        for (let i = 0; i < 4; i++) {
          beam(G, c(k, i), c(k + 1, i), 0.2, st);
          beam(G, c(k, i), c(k + 1, (i + 1) % 4), 0.1, st);
        }
      if (t === 'pylon')
        for (const q of [0.72, 0.84, 0.96])
          beam(G, new V3(x - h * 0.16, y + h * q, z), new V3(x + h * 0.16, y + h * q, z), 0.3, st);
    } else beam(G, new V3(x, y, z), new V3(x, y + h, z), 0.35, st);
  }
  // containers stacked behind the cranes
  if (profile !== 'low') {
    const pos = [],
      cc = ['#a63a2a', '#1f5c93', '#c8641b', '#2f7d4d', '#8d9296', '#d5d8d9', '#6a2430', '#24406e', '#c9a227'];
    const seen = new Set();
    cr.forEach(({ x, z, a, w }) => {
      if (w < 1) return;
      const P = xf(x, z, 0, a);
      for (let row = 0; row < 7; row++)
        for (let i = -4; i < 4; i++) {
          const q = P(i * 6.6 * 1.95, 0, -48 - row * 21);
          for (let s = 0; s < 6; s++) {
            const p = xf(q.x, q.z, 0, a)(0, 0, -s * 2.6),
              kx = Math.round(p.x / 7) + ',' + Math.round(p.z / 2.7);
            if (seen.has(kx) || rawH(p.x, p.z) < 1.2 || sdf(6, p.x, p.z) < 1 || sdf(7, p.x, p.z) < 2) continue;
            seen.add(kx);
            const hgt = (r() * 5) | 0;
            for (let l = 0; l < hgt; l++)
              pos.push([p.x, groundH(p.x, p.z) + 1.3 + l * 2.6, p.z, a, cc[(r() * cc.length) | 0]]);
          }
        }
    });
    if (pos.length) {
      const g = new THREE.BoxGeometry(12.2, 2.59, 2.44);
      const m = std({ roughness: 0.6, metalness: 0.25 });
      patch(m, 'corr', (s) => {
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vLP;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP=position;');
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vLP;')
          .replace(
            '#include <map_fragment>',
            'float cw=fwidth(vLP.x)*5.; diffuseColor.rgb*=.86+.2*sin(vLP.x*22.)*max(0.,1.-cw); diffuseColor.rgb*=mix(1.,.55,step(5.98,abs(vLP.x))+step(1.2,abs(vLP.y))*.6);',
          );
      });
      const I = new THREE.InstancedMesh(g, m, pos.length),
        o = new THREE.Object3D();
      pos.forEach(([x, y, z, a, c], i) => {
        o.position.set(x, y, z);
        o.rotation.y = a;
        o.updateMatrix();
        I.setMatrixAt(i, o.matrix);
        I.setColorAt(i, new THREE.Color(c));
      });
      I.castShadow = I.receiveShadow = true;
      I.layers.enable(LAYER_BIG);
      I.computeBoundingSphere();
      group.add(I);
    }
  }
  // berthed container ships
  const quay = cr.filter((c) => c.w > 1 && c.x > 1500);
  const placed = [];
  for (const c of quay) {
    const P = xf(c.x, c.z, 0, c.a),
      q = P(0, 0, 44);
    if (placed.some((p) => Math.hypot(p.x - q.x, p.z - q.z) < 330) || placed.length >= 3) continue;
    let ok = true;
    for (let k = -120; k <= 120; k += 20)
      for (const w of [-6, 16]) {
        const t = xf(q.x, q.z, 0, c.a)(k, 0, w);
        if (rawH(t.x, t.z) >= -0.2) ok = false;
      }
    if (!ok) continue;
    placed.push(q);
    const S = xf(q.x, q.z, 0, c.a),
      hull = col(['#1c2f55', '#7a1f1f', '#12474a'][placed.length - 1]),
      L = 125,
      W = 17;
    const rib = (t) => {
      const f = t > 0.8 ? 1 - Math.pow((t - 0.8) / 0.2, 2) : t < 0.06 ? 0.8 : 1;
      return W * f;
    };
    for (let i = 0; i < 24; i++) {
      const t0 = i / 24,
        t1 = (i + 1) / 24,
        x0 = -L + 2 * L * t0,
        x1 = -L + 2 * L * t1;
      for (const s of [-1, 1]) {
        const A = (x, t, y, k = 1) => {
          const p = S(x, y, s * rib(t) * k);
          return [p.x, p.y, p.z];
        };
        const n = S(0, 0, s).sub(S(0, 0, 0));
        G.quad(A(x0, t0, -1, 0.9), A(x1, t1, -1, 0.9), A(x1, t1, 1.6), A(x0, t0, 1.6), [n.x, 0, n.z], undefined, {
          color: col('#7c2620'),
        });
        G.quad(A(x0, t0, 1.6), A(x1, t1, 1.6), A(x1, t1, 13), A(x0, t0, 13), [n.x, 0, n.z], undefined, {
          color: hull,
        });
      }
      const p = (x, t, s) => {
        const v = S(x, 13, s * rib(t));
        return [v.x, v.y, v.z];
      };
      G.quad(p(x0, t0, -1), p(x1, t1, -1), p(x1, t1, 1), p(x0, t0, 1), [0, 1, 0], undefined, {
        color: col('#5b3a34'),
      });
    }
    const st = S(-L + 34, 27, 0);
    G.box(st.x, st.y, st.z, 13, 30, 30, c.a, { color: wht });
    const fn = S(-L + 20, 25, 0);
    G.box(fn.x, fn.y, fn.z, 8, 24, 10, c.a, { color: hull });
    const pal = ['#a63a2a', '#1f5c93', '#c8641b', '#2f7d4d', '#8d9296', '#d5d8d9', '#24406e'].map(col);
    for (let b = 0; b < 13; b++) {
      const bx = -L + 58 + b * 13.6;
      if (bx > L - 38) break;
      for (let k = 0; k < 12; k++) {
        const hh = 2 + ((r() * 5) | 0),
          v = S(bx, 13 + hh * 1.3, (k - 5.5) * 2.5);
        G.box(v.x, v.y, v.z, 12.2, hh * 2.6, 2.4, c.a, { color: pal[(r() * 7) | 0] });
      }
    }
  }
  const main = bigCaster(new THREE.Mesh(G.build(), mat));
  main.receiveShadow = true;
  group.add(cells(main, 700));
  if (profile !== 'low') buildRail(group);
  group.add(landmarks(mat));
  return {
    group,
    trees,
    update(p) {
      trees.update(p);
    },
  };
}
function landmarks(mat) {
  const g = new THREE.Group(),
    G = new Geo({ color: 3 });
  const st = col('#8d9498'),
    stone = col('#b9a98c'),
    gold = col('#c79a3a'),
    wh = col('#ece6d6'),
    dk = col('#4b4f52');
  {
    // Sydney Tower, 309 m
    const [x, z] = toWorld(151.2089, -33.8704),
      y = groundH(x, z);
    G.cyl(x, y, z, 3.4, 3.4, 225, 16, { color: wh });
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * 6.283,
        b = a + 1.6;
      beam(
        G,
        new V3(x + Math.cos(a) * 15, y + 60, z + Math.sin(a) * 15),
        new V3(x + Math.cos(b) * 7, y + 226, z + Math.sin(b) * 7),
        0.25,
        st,
      );
    }
    G.cyl(x, y + 222, z, 7, 14, 8, 32, { color: gold });
    G.cyl(x, y + 230, z, 15, 15, 9, 32, { color: gold });
    G.cyl(x, y + 239, z, 15, 12, 6, 32, { color: gold });
    G.cyl(x, y + 245, z, 9, 9, 7, 24, { color: dk });
    G.cyl(x, y + 252, z, 3, 1.4, 27, 12, { color: wh });
    G.cyl(x, y + 279, z, 0.6, 0.2, 30, 8, { color: wh });
  }
  {
    // Sydney Harbour Bridge: 503 m arch, 134 m high, deck 52 m above the water
    const [ax, az] = toWorld(151.20985, -33.85405),
      [bx, bz] = toWorld(151.2119, -33.85018);
    const cx = (ax + bx) / 2,
      cz = (az + bz) / 2,
      rot = Math.atan2(bx - ax, bz - az),
      P = xf(cx, cz, 0, rot),
      S = 251.5,
      n = 28;
    const lo = (t) => 10 + 106 * (1 - t * t),
      hi = (t) => 66 + 68 * (1 - Math.pow(Math.abs(t), 1.9));
    for (const sx of [-15, 15])
      for (let i = 0; i < n; i++) {
        const t0 = -1 + (2 * i) / n,
          t1 = -1 + (2 * (i + 1)) / n,
          A = P(sx, lo(t0), t0 * S),
          B = P(sx, lo(t1), t1 * S),
          C = P(sx, hi(t0), t0 * S),
          D = P(sx, hi(t1), t1 * S);
        beam(G, A, B, 2.2, st, 3);
        beam(G, C, D, 1.8, st, 2.4);
        beam(G, A, C, 1.1, st);
        if (i < n / 2) beam(G, C, B, 1, st);
        else beam(G, A, D, 1, st);
        if (i === n - 1) beam(G, B, D, 1.1, st);
        if (lo(t0) > 53) beam(G, A, P(sx, 52, t0 * S), 0.7, st);
        else beam(G, A, P(sx, 52, t0 * S), 0.9, st);
      }
    for (let i = 0; i <= n; i++) {
      const t = -1 + (2 * i) / n;
      beam(G, P(-15, hi(t), t * S), P(15, hi(t), t * S), 1, st);
      if (i < n) {
        const u = -1 + (2 * (i + 1)) / n;
        beam(G, P(-15, hi(t), t * S), P(15, hi(u), u * S), 0.7, st);
        beam(G, P(15, hi(t), t * S), P(-15, hi(u), u * S), 0.7, st);
      }
      if (lo(t) < 45 || lo(t) > 62) beam(G, P(-15, lo(t), t * S), P(15, lo(t), t * S), 1, st);
    }
    const dk0 = P(0, 51, -560),
      dk1 = P(0, 51, 560);
    beam(G, dk0, dk1, 49, dk, 3);
    for (const sx of [-24, 24]) beam(G, P(sx, 53.4, -560), P(sx, 53.4, 560), 0.5, st, 2);
    for (const sz of [-1, 1]) {
      for (const sx of [-26, 26]) {
        const p = P(sx, 0, sz * 268);
        G.box(p.x, 26, p.z, 14, 62, 26, rot, { color: stone });
        G.box(p.x, 70, p.z, 11, 34, 20, rot, { color: stone });
        G.box(p.x, 88.5, p.z, 12.5, 3, 21.5, rot, { color: stone });
      }
      for (let k = 1; k < 6; k++)
        for (const sx of [-16, 16]) {
          const p = P(sx, 0, sz * (268 + k * 55));
          G.box(p.x, 24, p.z, 4, 52, 7, rot, { color: stone });
        }
    }
  }
  {
    // Sydney Opera House: shells cut from a common sphere, on the Bennelong podium
    const [x, z] = toWorld(151.21525, -33.85685),
      rot = Math.PI - 0.2,
      P = xf(x, z, 0, rot),
      pod = col('#b39a86');
    const q = P(0, 5, 8);
    G.box(q.x, 5, q.z, 95, 11, 178, rot, { color: pod });
    const s2 = P(0, 5, -92);
    G.box(s2.x, 3.5, s2.z, 86, 7, 30, rot, { color: pod });
    const shell = (cx, cz, yaw, w, h, d, dir) => {
      const Q = xf(
        P(cx, 0, 0).x + P(0, 0, cz).x - P(0, 0, 0).x,
        P(cx, 0, 0).z + P(0, 0, cz).z - P(0, 0, 0).z,
        11,
        rot + yaw,
      );
      const nu = 12,
        nv = 9;
      for (const s of [-1, 1]) {
        const rows = [];
        for (let i = 0; i <= nu; i++) {
          const u = i / nu,
            ridge = [
              0,
              (h * Math.sin(u * 1.45)) / Math.sin(1.45),
              (dir * d * (1 - Math.cos(u * 1.45))) / (1 - Math.cos(1.45)) - dir * d * 0.35,
            ];
          const row = [];
          for (let j = 0; j <= nv; j++) {
            const v = j / nv,
              bl = Math.sin(v * Math.PI) * w * 0.2;
            row.push([
              s * (w * v + bl * (0.4 + 0.6 * u)),
              ridge[1] * (1 - v) + Math.sin(v * 3.14) * h * 0.06,
              ridge[2] * (1 - v) + bl * dir * 0.1 * u,
            ]);
          }
          rows.push(row);
        }
        for (let i = 0; i < nu; i++)
          for (let j = 0; j < nv; j++) {
            const a = rows[i][j],
              b = rows[i + 1][j],
              c = rows[i + 1][j + 1],
              e = rows[i][j + 1],
              W = (p) => {
                const t = Q(...p);
                return [t.x, t.y, t.z];
              };
            const A = W(a),
              B = W(b),
              C = W(c),
              E = W(e);
            const n = new V3(...C).sub(new V3(...A)).cross(new V3(...E).sub(new V3(...B)));
            const ctr = Q(0, h * 0.2, 0);
            if (n.dot(new V3(...A).sub(ctr)) < 0) n.negate();
            n.normalize();
            G.quad(A, B, C, E, [n.x, n.y, n.z], undefined, { color: wh });
          }
      }
    };
    shell(-21, 62, 0, 21, 46, 34, 1);
    shell(-21, 34, 0, 23, 55, 36, 1);
    shell(-21, 4, 0, 21, 42, 34, 1);
    shell(-21, -26, 0, 17, 26, 26, -1);
    shell(24, 52, 0.09, 17, 36, 28, 1);
    shell(23, 27, 0.09, 19, 43, 30, 1);
    shell(22, 2, 0.09, 17, 33, 28, 1);
    shell(21, -22, 0.09, 14, 21, 22, -1);
    shell(-34, -62, -0.1, 10, 17, 15, 1);
    shell(-33, -76, -0.1, 9, 13, 13, -1);
  }
  {
    // Anzac Bridge: two A-frame pylons, 120 m, with stay cables
    const [ax, az] = toWorld(151.1822, -33.8694),
      [bx, bz] = toWorld(151.1893, -33.8687),
      rot = Math.atan2(bx - ax, bz - az),
      P = xf((ax + bx) / 2, (az + bz) / 2, 0, rot),
      cc = col('#c9c6bd');
    beam(G, P(0, 27, -330), P(0, 27, 330), 32, dk, 2);
    for (const s of [-1, 1]) {
      const z = s * 172;
      for (const w of [-1, 1]) {
        beam(G, P(w * 19, 0, z), P(w * 19, 30, z), 6, cc);
        beam(G, P(w * 19, 30, z), P(0, 112, z), 5, cc);
      }
      beam(G, P(0, 104, z), P(0, 122, z), 5, cc);
      for (let k = 1; k <= 14; k++)
        for (const w of [-15.5, 15.5])
          for (const d of [-1, 1]) beam(G, P(0, 80 + k * 2.6, z), P(w, 28, z + d * k * 11.4), 0.18, cc);
    }
  }
  const m = bigCaster(new THREE.Mesh(G.build(), mat));
  m.receiveShadow = true;
  m.frustumCulled = false;
  g.add(m);
  return g;
}
