'use strict';

// Shared by the decorator's picking surface and the growing tips of the boughs.
function firRadius(y, height) {
  const depth = Math.min(1, Math.max(0, (height - y) / (0.86 * height)));
  return 0.34 * height * Math.pow(depth, 0.91);
}

function createFir(scene, height, low) {
  const V = THREE.Vector3;
  const up = new V(0, 1, 0);
  const tau = Math.PI * 2;
  const H = 2.44;
  const root = new THREE.Group();
  root.scale.setScalar(height / H);
  root.position.y = 0.004;
  scene.add(root);

  // Independent streams keep the same branch tips on both detail settings.
  function random(seed) {
    return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  }
  const roll = random(871),
    detail = random(94),
    paint = random(12);
  const radial = (angle, radius = 1, y = 0) => new V(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
  const mix = (a, b, t) => a.clone().lerp(b, t);
  const color = (hex) => new THREE.Color(hex);

  function texture(w, h, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d'));
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = low ? 1 : 4;
    return map;
  }

  // Build one indexed mesh per surface. In particular, there are no per-needle,
  // per-branch or per-package scene objects.
  function batch(name, options, shadows = true) {
    const xyz = [],
      colors = [],
      uv = [],
      faces = [];
    function vertex(p, c, u = 0, v = 0) {
      xyz.push(p.x, p.y, p.z);
      colors.push(c.r, c.g, c.b);
      uv.push(u, v);
    }
    function join() {
      const j = xyz.length / 3 - 4;
      faces.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
    }
    function finish(shapeNormals) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.setIndex(faces);
      geometry.computeVertexNormals();
      if (shapeNormals) shapeNormals(geometry.attributes);
      const material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        ...options,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = name;
      mesh.castShadow = shadows && !low;
      mesh.receiveShadow = !low;
      root.add(mesh);
      xyz.length = colors.length = uv.length = faces.length = 0;
    }
    return { vertex, join, finish };
  }

  // Two variants of a fir shoot viewed through its axis. Three ranks of
  // needles overlap the woody core. Paint each tip separately to catch light.
  const needles = texture(512, 512, (ctx) => {
    for (let variant = 0; variant < 2; variant++) {
      ctx.save();
      ctx.translate(128 + 256 * variant, 0);
      const stem = (t) => (variant ? -1 : 1) * 7 * Math.sin(4 * t);
      ctx.beginPath();
      ctx.moveTo(0, 510);
      for (let i = 0; i <= 20; i++) ctx.lineTo(stem(i / 20), 490 - 21 * i);
      ctx.strokeStyle = '#9e7953';
      ctx.lineWidth = 9;
      ctx.stroke();
      for (let rank = 0; rank < 3; rank++) {
        for (let i = 0; i < 144; i++) {
          const t = (i + paint()) / 144;
          const splay =
            (i % 2 ? 1 : -1) *
            (1.04 + paint() * 0.49 - 0.25 * t - 0.27 * rank) *
            Math.min(1, (variant ? 3.4 : 6.3) * (1 - t) + 0.09);
          const length = (67 + 47 * paint()) * (1 - rank * 0.15 - t * 0.14);
          const value = Math.round(149 + 65 * paint() + 12 * rank + 16 * t);
          ctx.save();
          ctx.translate(stem(t), 489 - 408 * t);
          ctx.rotate(splay);
          const tint = ctx.createLinearGradient(0, 0, 0, -length);
          tint.addColorStop(0, 'rgb(110,139,129)');
          tint.addColorStop(0.66, 'rgb(' + [value * 0.87, value, value * 0.96].join(',') + ')');
          tint.addColorStop(1, 'rgb(225,251,226)');
          ctx.fillStyle = tint;
          ctx.beginPath();
          ctx.moveTo(-2, 0);
          ctx.quadraticCurveTo(-5, -length * 0.55, 0, -length);
          ctx.quadraticCurveTo(5, -length * 0.5, 2, 0);
          ctx.fill();
          if (rank > 0) {
            ctx.beginPath();
            ctx.moveTo(1, -length * 0.23);
            ctx.lineTo(0, -length * 0.96);
            ctx.strokeStyle = 'rgba(239,255,234,0.38)';
            ctx.lineWidth = 1.3;
            ctx.stroke();
          }
          ctx.restore();
        }
      }
      ctx.restore();
    }
  });
  const leaf = batch('Fraser fir • needle sprays', {
    map: needles,
    alphaTest: 0.31,
    roughness: 0.78,
    envMapIntensity: 0.37,
  });
  const wood = batch('Bark', { roughness: 1, envMapIntensity: 0.13 });
  const trim = batch('Brass and satin', { roughness: 0.34, metalness: 0.56 });
  const gold = color(0xecad4e);

  function tube(mesh, a, b, ra, rb, n, tint, bark = false) {
    const axis = b.clone().sub(a).normalize();
    const right = new V().crossVectors(axis, Math.abs(axis.y) > 0.9 ? new V(1, 0, 0) : up).normalize();
    const front = new V().crossVectors(axis, right);
    for (let i = 0; i <= n; i++) {
      const theta = (i * tau) / n;
      const normal = right.clone().multiplyScalar(Math.cos(theta)).addScaledVector(front, Math.sin(theta));
      const c = bark ? tint.clone().multiplyScalar(0.4 + detail()) : tint;
      mesh.vertex(b.clone().addScaledVector(normal, rb), c);
      mesh.vertex(a.clone().addScaledVector(normal, ra), c);
      if (i) mesh.join();
    }
  }
  const bark = color(0x603d24);
  tube(wood, new V(), new V(0, H - 0.055, 0), 0.063, 0.004, 21, bark, true);

  // Pitch, twist and bend each spray. The two intersecting strips preserve
  // volume at grazing angles. Light falls off towards the trunk and shoot base.
  function shoot(base, end, outer = true) {
    const axis = end.clone().sub(base);
    const len = axis.length();
    if (len < 0.024) return;
    axis.normalize();
    const right = new V().crossVectors(axis, up);
    if (right.lengthSq() < 0.00001) right.set(1, 0, 0);
    right.normalize().applyAxisAngle(axis, (detail() - 0.5) * 1.4);
    const radius = Math.hypot(end.x, end.z);
    const light = Math.min(1, radius / Math.max(firRadius(end.y, H), 0.005));
    const tint = color(0x36aa87).lerp(color(0x94c955), detail() * 0.74);
    tint.multiplyScalar((0.72 + detail() * 0.86) * (0.42 + 0.58 * light * light));
    const width = len * (0.245 + detail() * 0.113);
    const curl = len * (detail() * 0.18 - 0.04);
    const count = low && !outer ? 1 : 2;
    for (let k = 0; k < count; k++) {
      const u = detail() < 0.5 ? 0 : 0.5;
      for (let i = 0; i < 3; i++) {
        const p = mix(base, end, i / 2);
        if (i === 1) p.y -= curl;
        const c = tint.clone().multiplyScalar([0.41, 0.92, 1.34][i]);
        leaf.vertex(p.clone().addScaledVector(right, -width), c, u, i / 2);
        leaf.vertex(p.addScaledVector(right, width), c, u + 0.5, i / 2);
        if (i) leaf.join();
      }
      right.applyAxisAngle(axis, 1.32 + detail() * 0.5);
    }
  }

  // Paired lateral sprays branch off a woody secondary stem.
  function frond(a, b) {
    const len = a.distanceTo(b);
    if (len > 0.13) tube(wood, a, mix(a, b, 0.87), 0.003, 0.001, 4, bark);
    shoot(mix(a, b, Math.max(0, 1 - (0.155 + 0.077 * detail()) / len)), b);
    const count = Math.floor(len / (low ? 0.079 : 0.062));
    for (let i = 0; i < count; i++) {
      for (const sign of [-1, 1]) {
        const t = ((i + detail() * 0.5) * 0.84) / count;
        const start = mix(a, b, t);
        const dir = b
          .clone()
          .sub(a)
          .normalize()
          .applyAxisAngle(up, sign * (0.46 + 0.49 * detail()));
        dir.y += detail() * 1.03 - 0.34;
        const reach = Math.min(0.119 + detail() * 0.08, len * (1 - t) * 1.13);
        shoot(start, start.clone().addScaledVector(dir.normalize(), reach), false);
      }
    }
  }

  // Each whorl has its own bearing. Leading stems droop under their weight
  // then lift again near the ends, with shorter forks towards the tips.
  for (let ring = 0; ring < 17; ring++) {
    const level = H * (0.151 + 0.8 * (1 - Math.pow(1 - ring / 16, 1.15)));
    const branches = Math.round(4.5 + firRadius(level, H) * 15);
    for (let j = 0; j < branches; j++) {
      const angle = ring * 2.4 + (tau * (j + roll() * 0.37)) / branches;
      const y = level + (roll() - 0.5) * 0.068;
      const r = firRadius(y, H) * (0.904 + 0.15 * roll());
      const turn = (roll() - 0.5) * 0.24;
      const rise = (0.1 + 0.21 * roll()) * r;
      const dip = 0.045 * r;
      function stem(t) {
        return radial(angle + turn * t, r * t, y + rise * (1 - t) ** 2 - 4 * dip * t * (1 - t));
      }
      for (let k = 0; k < 4; k++) {
        tube(wood, stem(k / 4), stem((k + 1) / 4), r * (5 - k) * 0.003, r * (4 - k) * 0.003, 5, bark);
      }
      frond(stem(Math.max(0, 1 - 0.18 / r)), stem(1));
      const pairs = Math.ceil(r / 0.092);
      for (let i = 0; i < pairs; i++) {
        const t = (i + 0.64) / (pairs + 0.5);
        for (const sign of [-1, 1]) {
          const start = stem(t + (roll() - 0.5) * 0.055);
          const heading = angle + turn * t + sign * (0.56 + roll() * 0.49);
          const len = Math.min(0.32, r * (1 - t) * (0.91 + roll() * 0.21));
          const tip = start.clone().add(radial(heading, len, len * (roll() * 0.53 - 0.15)));
          frond(start, tip);
        }
        const point = stem(t);
        const needle = radial(angle + roll() - 0.5, Math.min(r * (1 - t), 0.125), 0.035 + 0.088 * roll());
        shoot(point, point.clone().add(needle), false);
      }
    }
  }
  for (let i = 0; i < 16; i++) {
    const top = H - i * 0.013;
    shoot(new V(0, top - 0.14, 0), radial(i * 2.4, firRadius(top, H), top));
  }
  // Shade the cross-section like a rounded tuft. The bent normals soften the
  // lighting transition between intersecting strips without extra triangles.
  leaf.finish(({ position, normal }) => {
    const right = new V(),
      tip = new V(),
      n = new V();
    for (let i = 0; i < position.count; i += 6) {
      const base = n.fromBufferAttribute(position, i);
      right
        .fromBufferAttribute(position, i + 1)
        .sub(base)
        .normalize();
      tip
        .fromBufferAttribute(position, i + 4)
        .sub(base)
        .normalize();
      for (let j = 0; j < 6; j++) {
        n.fromBufferAttribute(normal, i + j).addScaledVector(right, j % 2 ? 0.71 : -0.71);
        if (j >= 4) n.addScaledVector(tip, 0.54);
        n.normalize();
        normal.setXYZ(i + j, n.x, n.y, n.z);
      }
    }
  });

  // Flared enamel stand, foot, and brass rims.
  const enamel = color(0x37725b);
  for (const [a, b, ra, rb, material, tint] of [
    [0.01, 0.06, 0.233, 0.221, trim, enamel],
    [0.06, 0.2, 0.221, 0.132, trim, enamel],
    [0.2, 0.21, 0.132, 0.06, trim, enamel],
    [0.038, 0.054, 0.231, 0.226, trim, gold],
    [0.086, 0.092, 0.207, 0.204, trim, gold],
    [0.182, 0.204, 0.146, 0.136, trim, gold],
  ])
    tube(material, new V(0, a, 0), new V(0, b, 0), ra, rb, 36, tint);
  wood.finish();

  const cloth = batch('Pleated velvet skirt', { roughness: 0.94 });
  function pleat(angle, r) {
    const ripple = Math.sin(17 * angle + r * 1.7);
    return radial(angle, r * (1 + 0.009 * ripple), 0.013 + 0.007 * ripple + 0.036 * Math.exp(-r * 4));
  }
  const velvet = color(0x77182a);
  const bands = [0.08, 0.37, 0.685, 0.693, 0.732, 0.75, 0.77];
  for (let k = 1; k < bands.length; k++) {
    const band = k === 3 || k === 5;
    const surface = band ? trim : cloth;
    for (let i = 0; i <= 136; i++) {
      const angle = (i * tau) / 136;
      surface.vertex(pleat(angle, bands[k]), band ? gold : velvet);
      surface.vertex(pleat(angle, bands[k - 1]), band ? gold : velvet);
      if (i) surface.join();
    }
  }
  cloth.finish();

  // Soft occlusion on the rug and under the parcels also works without shadows.
  const shade = texture(128, 128, (ctx) => {
    const blur = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    blur.addColorStop(0, '#000');
    blur.addColorStop(0.53, '#0009');
    blur.addColorStop(1, '#0000');
    ctx.fillStyle = blur;
    ctx.fillRect(0, 0, 128, 128);
  });
  const shadowGeometry = new THREE.PlaneGeometry(1, 1);
  const shadowMaterial = new THREE.MeshBasicMaterial({
    map: shade,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  function shadow(x, y, z, w, d, angle = 0) {
    const blob = new THREE.Mesh(shadowGeometry, shadowMaterial);
    blob.rotation.set(-Math.PI / 2, angle, 0, 'YXZ');
    blob.position.set(x, y, z);
    blob.scale.set(w, d, 1);
    root.add(blob);
  }
  shadow(0, 0, 0, 2.86, 2.86);

  const wrapping = texture(768, 256, (ctx) => {
    ['#8c1321', '#1a5140', '#ead2a3'].forEach((bg, index) => {
      ctx.save();
      ctx.translate(256 * index, 0);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = index === 2 ? '#a63228' : '#e8bd71';
      for (let i = 0; i < 8; i++) {
        for (let j = 0; j < 8; j++) {
          ctx.save();
          ctx.translate(i * 32 + 16, j * 32 + 16);
          ctx.beginPath();
          if ((i + j) % 2) ctx.arc(0, 0, 2.5, 0, tau);
          else {
            for (let k = 0; k < 12; k++) {
              const r = k % 2 ? 3 : 10;
              ctx.lineTo(r * Math.cos((k * tau) / 12), r * Math.sin((k * tau) / 12));
            }
          }
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    });
  });
  const paper = batch('Star print paper', { map: wrapping, roughness: 0.66 });
  const white = color(0xffffff);
  function gift(x, z, width, depth, h, angle, pattern) {
    const y = 0.027;
    const satin = pattern === 2 ? color(0xbe1c24) : gold;
    const point = (u, v, w) => new V(u, v, w).applyAxisAngle(up, angle).add(new V(x, y, z));
    shadow(x, y - 0.001, z, width * 1.94, depth * 1.94, angle);
    function wrap(a, b, bottom, top, material, tint) {
      const corners = [
        [-a, b],
        [a, b],
        [a, -b],
        [-a, -b],
      ];
      const vertex = (idx, v, s, t) => {
        const [u, w] = corners[idx % 4];
        material.vertex(point(u, v, w), tint, (pattern + 0.02 + 0.96 * s) / 3, t);
      };
      for (let j = 0; j < 4; j++) {
        vertex(j, bottom, 0, 0);
        vertex(j + 1, bottom, 1, 0);
        vertex(j, top, 0, 1);
        vertex(j + 1, top, 1, 1);
        material.join();
      }
      vertex(0, top, 0, 0);
      vertex(1, top, 1, 0);
      vertex(3, top, 0, 1);
      vertex(2, top, 1, 1);
      material.join();
    }
    const a = width / 2,
      b = depth / 2;
    const r = Math.min(a, b) * 0.177;
    wrap(a, b, -0.026, h, paper, white);
    wrap(a + 0.002, r, -0.025, h + 0.002, trim, satin);
    wrap(r, b + 0.002, -0.025, h + 0.003, trim, satin);
    for (const sign of [-1, 1]) {
      for (let j = 0; j <= 18; j++) {
        const t = (Math.PI * j) / 18;
        const u = sign * a * 0.55 * Math.sin(t);
        const v = h + 0.007 + Math.sin(t) * (0.32 + 0.26 * Math.cos(t)) * b;
        for (const side of [-1, 1]) trim.vertex(point(u, v, u * 0.36 + r * side * 0.8), satin);
        if (j) trim.join();
      }
    }
    wrap(r * 0.69, r * 0.9, h + 0.002, h + r * 1.1, trim, satin);
  }
  gift(-0.65, 0.46, 0.39, 0.28, 0.27, 0.32, 0);
  gift(-0.49, 0.8, 0.23, 0.21, 0.16, -0.24, 2);
  gift(-0.2, 0.69, 0.24, 0.24, 0.19, 0.34, 1);
  gift(0.63, 0.45, 0.34, 0.32, 0.28, -0.41, 1);
  gift(0.41, 0.79, 0.32, 0.23, 0.13, 0.23, 0);
  gift(0.13, -0.76, 0.37, 0.31, 0.24, 0.25, 2);
  gift(-0.24, -0.74, 0.21, 0.25, 0.17, -0.27, 0);
  paper.finish();
  trim.finish();

  return {
    dispose() {
      scene.remove(root);
      for (const geometry of new Set(root.children.map((mesh) => mesh.geometry))) geometry.dispose();
      for (const material of new Set(root.children.map((mesh) => mesh.material))) {
        material.map?.dispose();
        material.dispose();
      }
    },
  };
}
