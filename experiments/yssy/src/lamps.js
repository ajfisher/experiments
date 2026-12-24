import * as THREE from 'three';
import { profile } from './graphics.js';
import { world, sdf, G_U, std } from './world.js';
// Streetlights along every public road, plus a baked top-down map of where artificial light actually lands at night.
export function buildLamps(scene, eng, masts) {
  const S = world.air.sdf,
    W = profile === 'low' ? 600 : 1200,
    H = Math.round((W * S.h) / S.w),
    k = W / S.w,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  g.setTransform(k, 0, 0, k, -S.x0 * k, -S.z0 * k);
  const P = [],
    pool = (x, z, r, col, a) => {
      const q = g.createRadialGradient(x, z, 0, x, z, r);
      for (const [t, v] of [
        [0, 1],
        [0.18, 0.8],
        [0.38, 0.42],
        [0.62, 0.15],
        [0.82, 0.04],
        [1, 0],
      ])
        q.addColorStop(t, `rgba(${col},${a * v})`);
      g.fillStyle = q;
      g.fillRect(x - r, z - r, r * 2, r * 2);
    };
  for (const [x, z, h] of masts) {
    const fx = Math.sin(h),
      fz = -Math.cos(h);
    pool(x + fx * 16, z + fz * 16, 66, '255,238,208', 0.5);
    pool(x + fx * 38, z + fz * 38, 58, '255,238,208', 0.26);
  }
  // positions come from the world builder, which tests each post against every road so none stands in a lane
  for (let i = 0, q = world.lamps; i < q.length; i += 6) {
    const [X, y, Z, h, ht, big] = q.subarray(i, i + 6),
      fx = Math.sin(h),
      fz = -Math.cos(h);
    if (profile === 'low' && !big && Math.max(Math.abs(X), Math.abs(Z)) > 2000) continue;
    if (sdf(1, X, Z) < 4) continue;
    P.push([X, y, Z, h, ht, big]);
    if (X > S.x0 && Z > S.z0 && X < S.x0 + S.w && Z < S.z0 + S.h)
      pool(X + fx * 3.4, Z + fz * 3.4, big ? 27 : 20, big ? '255,214,160' : '255,190,120', big ? 0.46 : 0.32);
  }
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  t.colorSpace = THREE.NoColorSpace;
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  G_U.tLamp.value = t;
  // glow points for the whole network
  const n = P.length,
    a = new Float32Array(n * 3),
    b = new Float32Array(n * 2);
  P.forEach(([x, y, z, h, ht, big], i) => {
    a.set([x + Math.sin(h) * 1.9, y + ht - 0.12, z - Math.cos(h) * 1.9], i * 3);
    b[i * 2] = big;
    b[i * 2 + 1] = (i * 0.618) % 1;
  });
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(a, 3));
  pg.setAttribute('aB', new THREE.BufferAttribute(b, 2));
  const U = { uFogB: G_U.uFogB, uH: { value: 1000 }, uE: { value: 1 }, uLamp: G_U.uLamp };
  const pm = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: U,
    vertexShader:
      'attribute vec2 aB; uniform float uH,uE,uLamp,uFogB; varying vec3 vC; void main(){ vec4 mv=viewMatrix*vec4(position,1.); float d=length(mv.xyz); float px=.42*uH*projectionMatrix[1][1]/d,mn=1.7*uH/1080.; float s=max(px,mn); vC=mix(vec3(1.,.62,.3),aB.y>.55?vec3(1.,.9,.74):vec3(1.,.74,.42),.35+.65*aB.x)*3.2*uE*min(1.,.05+px*px/(mn*mn))*uLamp*exp(-d*uFogB); gl_PointSize=min(s*2.2,uH*.05); gl_Position=projectionMatrix*mv; if(uLamp<.02) gl_Position=vec4(2.); }',
    fragmentShader:
      'varying vec3 vC; void main(){ vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p); if(r>1.) discard; gl_FragColor=vec4(vC*(exp(-r*6.)*.5+1.8*smoothstep(.16,0.,r))*(1.-r),1.); }',
  });
  const pts = new THREE.Points(pg, pm);
  pts.frustumCulled = false;
  pts.renderOrder = 19;
  scene.add(pts);
  // poles near the viewer
  const M = profile === 'low' ? 120 : 420,
    tube = new THREE.CylinderGeometry(0.055, 0.1, 1, 8);
  tube.translate(0, 0.5, 0);
  const arm = new THREE.BoxGeometry(0.07, 0.06, 1.9);
  arm.translate(0, 0, -0.95);
  const hd = new THREE.BoxGeometry(0.28, 0.1, 0.62);
  hd.translate(0, -0.02, -1.95);
  const mt = std({ color: 0x8f9699, roughness: 0.5, metalness: 0.5 }),
    hm = new THREE.MeshStandardMaterial({ color: 0xb9bec0, roughness: 0.4, emissive: 0xffd9a0 });
  const I = [
    [tube, mt],
    [arm, mt],
    [hd, hm],
  ].map(([q, m]) => {
    const o = new THREE.InstancedMesh(q, m, M);
    o.count = 0;
    o.frustumCulled = false;
    o.castShadow = true;
    scene.add(o);
    return o;
  });
  const last = new THREE.Vector3(1e9, 0, 0),
    m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    Y = new THREE.Vector3(0, 1, 0),
    s = new THREE.Vector3(),
    v = new THREE.Vector3();
  const grid = new Map();
  P.forEach((p) => {
    const key = Math.floor(p[0] / 200) + ',' + Math.floor(p[2] / 200);
    (grid.get(key) || grid.set(key, []).get(key)).push(p);
  });
  return {
    count: n,
    update(cam) {
      U.uH.value = eng.H;
      U.uE.value = (0.32 / Math.max(0.3, eng.mFinal.uniforms.uExp.value)) * 1.5;
      hm.emissiveIntensity = G_U.uLamp.value * 7;
      const p = cam.position;
      if (p.distanceTo(last) < 25) return;
      last.copy(p);
      let i = 0;
      const cx = Math.floor(p.x / 200),
        cz = Math.floor(p.z / 200),
        near = [];
      for (let x = cx - 3; x <= cx + 3; x++)
        for (let z = cz - 3; z <= cz + 3; z++)
          for (const o of grid.get(x + ',' + z) || []) near.push([Math.hypot(o[0] - p.x, o[2] - p.z), o]);
      near.sort((a, b) => a[0] - b[0]);
      for (const [d, o] of near) {
        if (i >= M || d > 650) break;
        q.setFromAxisAngle(Y, -o[3]);
        m.compose(v.set(o[0], o[1] - 0.1, o[2]), q, s.set(1, o[4], 1));
        I[0].setMatrixAt(i, m);
        m.compose(v.set(o[0], o[1] + o[4] - 0.12, o[2]), q, s.set(1, 1, 1));
        I[1].setMatrixAt(i, m);
        I[2].setMatrixAt(i, m);
        i++;
      }
      for (const o of I) {
        o.count = i;
        o.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
