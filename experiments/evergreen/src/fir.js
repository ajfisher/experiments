'use strict';

// Shared by the decorator's picking surface and the growing tips of the boughs.
function firRadius(y, height) {
  const depth = Math.min(1, Math.max(0, (height - y) / (0.86 * height)));
  return 0.34 * height * Math.pow(depth, 0.91);
}

function createFir(scene, height, low, { treeOnly = false } = {}) {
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
    tips = random(371),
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
    function blade(a, b, tip, tint, highlight) {
      const i = xyz.length / 3;
      vertex(a, tint);
      vertex(b, tint);
      vertex(tip, highlight);
      faces.push(i, i + 1, i + 2);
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
      return material;
    }
    return { vertex, join, blade, finish };
  }

  // Each shoot has a mix of old needles and shorter new growth. Paint a
  // matching relief map so each blade catches its own sliver of light.
  const variants = low ? 2 : 4;
  let relief;
  const normalMap = low
    ? null
    : texture(256 * variants, 512, (ctx) => {
        relief = ctx;
        ctx.fillStyle = '#8080ff';
        ctx.fillRect(0, 0, ctx.canvas.width, 512);
      });
  if (normalMap) normalMap.colorSpace = THREE.NoColorSpace;
  const needles = texture(256 * variants, 512, (ctx) => {
    for (let variant = 0; variant < variants; variant++) {
      ctx.save();
      ctx.translate(128 + 256 * variant, 0);
      const stem = (t) => (variant % 2 ? -1 : 1) * (6 + variant * 1.7) * Math.sin(4 * t);
      ctx.beginPath();
      ctx.moveTo(0, 510);
      for (let i = 0; i <= 20; i++) ctx.lineTo(stem(i / 20), 490 - 21 * i);
      ctx.strokeStyle = '#9e7953';
      ctx.lineWidth = 6;
      ctx.stroke();
      const count = [142, 110, 129, 117][variant];
      const profile = [5.4, 3.3, 4.7, 6.2][variant];
      for (let rank = 0; rank < 2; rank++) {
        for (let i = 0; i < count; i++) {
          const t = (i + paint()) / count;
          const sign = i % 2 ? 1 : -1;
          const fan = Math.cos(16 * t + sign * variant);
          const splay =
            sign *
            (0.94 + paint() * 0.57 - 0.24 * t - 0.34 * rank + 0.13 * fan) *
            Math.min(1, profile * (1 - t) + 0.1);
          const length = (72 + 35 * paint() + 5 * fan) * (1 - rank * 0.17 - t * 0.12);
          const value = Math.round(146 + 66 * paint() + 13 * rank + 14 * t);
          const curve = (paint() - 0.5) * 14 - sign * 3;
          const blade = new Path2D();
          blade.moveTo(-1.5, 0);
          blade.quadraticCurveTo(curve - 3.5, -length * 0.56, -1.25, 1 - length);
          blade.quadraticCurveTo(0, -length - 3, 1.25, 1 - length);
          blade.quadraticCurveTo(curve + 3.5, -length * 0.56, 1.5, 0);
          ctx.save();
          ctx.translate(stem(t), 489 - 408 * t);
          ctx.rotate(splay);
          const tint = ctx.createLinearGradient(0, 0, 0, -length);
          tint.addColorStop(0, 'rgb(112,124,110)');
          tint.addColorStop(0.66, 'rgb(' + [value * 0.98, value, value * 0.95].join(',') + ')');
          tint.addColorStop(1, 'rgb(219,228,206)');
          ctx.fillStyle = tint;
          ctx.fill(blade);
          if (rank > 0) {
            ctx.beginPath();
            ctx.moveTo(0.5, 0);
            ctx.quadraticCurveTo(curve, -length * 0.56, 0, -length);
            ctx.strokeStyle = 'rgba(224,241,233,0.31)';
            ctx.lineWidth = 1.1;
            ctx.stroke();
          }
          if (relief) {
            relief.setTransform(ctx.getTransform());
            // Tangent Y points up the texture, opposite canvas Y.
            const slope = Math.cos(i * 2.4 + variant) * 0.81;
            const nx = 128 + 126 * Math.cos(splay) * slope;
            const ny = 128 - 126 * Math.sin(splay) * slope;
            const nz = 128 + 126 * Math.sqrt(1 - slope * slope);
            relief.fillStyle = 'rgb(' + [nx, ny, nz].join(',') + ')';
            relief.fill(blade);
          }
          ctx.restore();
        }
      }
      ctx.restore();
    }
  });
  const leaf = batch('Fraser fir • needle sprays', {
    map: needles,
    normalMap,
    normalScale: new THREE.Vector2(0.73, 0.73),
    alphaTest: low ? 0.27 : 0.33,
    roughness: 0.65,
    envMapIntensity: 0.34,
  });
  const bristles = batch('Individual fir needles', { roughness: 0.52, envMapIntensity: 0.34 }, false);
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
    const tint = color(0x559576).lerp(color(0x9ebb65), detail() * 0.81);
    tint.multiplyScalar((0.8 + detail() * 0.62) * (0.4 + 0.6 * light * light));
    const width = len * (0.237 + detail() * 0.109);
    const curl = len * (detail() * 0.22 - 0.065);
    // On exposed shoots, give the silhouette real needles spiralling around
    // the bent twig. These share one batch, including when seen from below.
    if (!low && len > 0.071 && (outer ? light > 0.74 : light > 0.95)) {
      const cross = new V(),
        side = new V();
      const dark = tint.clone().multiplyScalar(0.26);
      const bright = tint.clone().multiplyScalar(1.26);
      const blades = outer ? 36 : 12;
      for (let j = 0; j < blades; j++) {
        const t = (j + tips()) / (blades + 1);
        const p = mix(base, end, t);
        p.y -= curl * (1 - Math.abs(t * 2 - 1));
        cross.copy(right).applyAxisAngle(axis, 2.4 * j + tips());
        side.crossVectors(axis, cross).multiplyScalar(0.00075 + 0.00059 * tips());
        const tip = p
          .clone()
          .addScaledVector(cross, width * (0.43 + 0.58 * tips()) * (1 - t ** 8))
          .addScaledVector(axis, len * (0.07 + 0.12 * tips()));
        bristles.blade(p.clone().sub(side), p.add(side), tip, dark, bright);
      }
    }
    const count = low && !outer ? 1 : 2;
    for (let k = 0; k < count; k++) {
      const u = Math.floor(detail() * variants) / variants;
      for (let i = 0; i < 3; i++) {
        const p = mix(base, end, i / 2);
        if (i === 1) p.y -= curl;
        const spread = width * [0.88, 1.06, 0.79][i];
        const c = tint.clone().multiplyScalar([0.43, 0.98, 1.29][i]);
        leaf.vertex(p.clone().addScaledVector(right, -spread), c, u, i / 2);
        leaf.vertex(p.addScaledVector(right, spread), c, u + 1 / variants, i / 2);
        if (i) leaf.join();
        if (i < 2) right.applyAxisAngle(axis, k ? 0.15 : -0.15);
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
    const level = H * (0.16 + 0.79 * (1 - Math.pow(1 - ring / 16, 1.15)));
    const branches = Math.round(4.5 + firRadius(level, H) * 15);
    for (let j = 0; j < branches; j++) {
      const angle = ring * 2.4 + (tau * (j + roll() * 0.37)) / branches;
      const y = level + (roll() - 0.5) * 0.098;
      // Broad and recessed tiers, with a different leading side at each level.
      const growth = 0.044 * Math.cos(ring * 2.7) + 0.042 * Math.sin(angle * 3 + ring * 1.2);
      const r = firRadius(y, H) * (0.885 + 0.187 * roll() + growth);
      const turn = (roll() - 0.5) * 0.34;
      const rise = (0.12 + 0.26 * roll()) * r;
      const dip = (0.042 + 0.034 * Math.cos(angle * 4 + ring)) * r;
      // Some leaders have an extra season's growth. Restrict it to the
      // ends, so the ornament anchors still sit inside the denser boughs.
      const long = Math.sin(2.32 * ring + 0.83 * j) + 0.32 * Math.cos(5 * angle) > 0.52;
      const reach = long ? Math.min(0.147, r * 0.36) * (0.54 + 0.46 * Math.sin(j) ** 2) : 0;
      const bend = 0.15 + 0.52 * Math.cos(angle + ring * 1.8);
      function stem(t) {
        const extra = reach * t ** 3;
        return radial(
          angle + turn * t,
          r * t + extra,
          y + rise * (1 - t) ** 2 - 4 * dip * t * (1 - t) + extra * bend,
        );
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
          const tip = start.clone().add(radial(heading, len, len * (roll() * 0.54 - 0.21)));
          frond(start, tip);
        }
        const point = stem(t);
        const needle = radial(angle + roll() - 0.5, Math.min(r * (1 - t), 0.139), 0.013 + 0.095 * roll());
        shoot(point, point.clone().add(needle), false);
      }
    }
  }
  for (let i = 0; i < 16; i++) {
    const top = H - i * 0.013;
    shoot(new V(0, top - 0.14, 0), radial(i * 2.4, firRadius(top, H), top));
  }
  const foliage = [];
  if (!low) foliage.push(bristles.finish());
  // Shade the cross-section like a rounded tuft. The bent normals soften the
  // lighting transition between intersecting strips without extra triangles.
  const sprays = leaf.finish(({ position, normal }) => {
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

  foliage.push(sprays);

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

  // Finish the brass rims before the shared trim batch gains ribbons and gifts.
  if (treeOnly) {
    trim.finish();
    return { root, foliage, dispose };
  }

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
  // Match the contact patch to a box footprint. A tight dark edge merges
  // into the wider, softer falloff over the pile of the rug.
  const contact = texture(128, 128, (ctx) => {
    const mask = ctx.createImageData(128, 128);
    for (let i = 0; i < 128 * 128; i++) {
      const dx = Math.max(0, Math.abs((i % 128) - 63.5) - 34);
      const dy = Math.max(0, Math.abs(Math.floor(i / 128) - 63.5) - 34);
      const dist = Math.hypot(dx, dy);
      mask.data[i * 4 + 3] = 140 * Math.exp(-dist / 4.5) + 115 * Math.exp((-dist * dist) / 230);
    }
    ctx.putImageData(mask, 0, 0);
  });
  const packageShadow = new THREE.MeshBasicMaterial({
    map: contact,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  function shadow(x, y, z, w, d, angle = 0, material = shadowMaterial) {
    const blob = new THREE.Mesh(shadowGeometry, material);
    blob.rotation.set(-Math.PI / 2, angle, 0, 'YXZ');
    blob.position.set(x, y, z);
    blob.scale.set(w, d, 1);
    root.add(blob);
  }
  shadow(0, 0, 0, 2.86, 2.86);

  const wrapping = texture(768, 512, (ctx) => {
    ['#8c1423', '#174139', '#e9daba'].forEach((bg, index) => {
      ctx.save();
      ctx.translate(256 * index, 0);
      ctx.beginPath();
      ctx.rect(0, 0, 256, 256);
      ctx.clip();
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 256, 256);
      if (index === 1) {
        // Two directions of the weave are just visible in the tartan checks.
        ctx.translate(128, 128);
        for (let axis = 0; axis < 2; axis++) {
          ctx.rotate(Math.PI / 2);
          for (let i = -128; i <= 128; i += 64) {
            ctx.fillStyle = '#77121ebd';
            ctx.fillRect(i - 10, -128, 20, 256);
            ctx.fillStyle = '#160c18a6';
            ctx.fillRect(i + 15, -128, 6, 256);
            ctx.fillRect(i - 21, -128, 6, 256);
            ctx.fillStyle = '#edb855';
            ctx.fillRect(i + 30, -128, 2, 256);
            ctx.fillStyle = '#e6ddc288';
            ctx.fillRect(i - 1, -128, 2, 256);
          }
        }
      } else {
        for (let i = 0; i < 6; i++) {
          for (let j = 0; j < 6; j++) {
            ctx.save();
            ctx.translate(((i + 0.5) * 256) / 6, ((j + 0.5) * 256) / 6);
            ctx.rotate(((i + j) * Math.PI) / 2);
            if (index === 2) {
              for (const sign of [-1, 1]) {
                ctx.fillStyle = sign > 0 ? '#206045' : '#1b4132';
                ctx.beginPath();
                ctx.moveTo(0, 4);
                ctx.quadraticCurveTo(0, -7, 16 * sign, -11);
                ctx.quadraticCurveTo(14 * sign, 2, 0, 4);
                ctx.fill();
              }
              ctx.fillStyle = '#b52021';
              for (const [x, y] of [
                [-4, 5],
                [4, 4],
                [1, 11],
              ]) {
                ctx.beginPath();
                ctx.arc(x, y, 4, 0, tau);
                ctx.fill();
              }
            } else {
              ctx.fillStyle = '#e8bd71';
              ctx.beginPath();
              if ((i + j) % 2) ctx.arc(0, 0, 2.5, 0, tau);
              else {
                for (let k = 0; k < 12; k++) {
                  const r = k % 2 ? 3 : 11;
                  ctx.lineTo(r * Math.cos((k * tau) / 12), r * Math.sin((k * tau) / 12));
                }
              }
              ctx.fill();
            }
            ctx.restore();
          }
        }
      }
      ctx.restore();
    });
    ctx.fillStyle = '#fff3d20c';
    for (let i = 0; i < 768; i += 3) ctx.fillRect(i, 0, 1, 256);
    // The second row is the same paper tucked in at the two parcel ends.
    ctx.drawImage(ctx.canvas, 0, 0, 768, 256, 0, 256, 768, 256);
    for (let j = 0; j < 3; j++) {
      ctx.save();
      ctx.translate(128 + j * 256, 384);
      for (let side = 0; side < 2; side++) {
        ctx.rotate(Math.PI);
        ctx.beginPath();
        ctx.moveTo(-126, -124);
        ctx.lineTo(-9, 0);
        ctx.lineTo(-126, 124);
        ctx.fillStyle = '#1b080522';
        ctx.fill();
        ctx.strokeStyle = '#110a064d';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.translate(2, 0);
        ctx.strokeStyle = '#ffffdf66';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
    }
  });
  const paper = batch('Printed wrapping paper', { map: wrapping, roughness: 0.53 });
  const white = color(0xffffff);
  function gift(x, z, width, depth, h, angle, pattern) {
    const satin = pattern === 2 ? color(0xd52031) : color(pattern ? 0xe8aa4a : 0xffda83);
    const origin = new V(x, 0, z);
    const point = (u, v, w) => new V(u, v, w).applyAxisAngle(up, angle).add(origin);
    // Rest shadow and paper on the same plane so the shadow never cuts a
    // dark stripe across the front of the box when seen at a low angle.
    shadow(x, 0, z, width * 1.88, depth * 1.88, angle, packageShadow);
    const r = Math.min(width, depth) * 0.082;
    function wrap(a, b, top, material, tint) {
      const half = top / 2;
      const bevel = material === paper ? 0.004 : 0.0014;
      const max = new V(a - bevel, half - bevel, b - bevel);
      const min = max.clone().negate();
      function face(w, d, position, folded = false) {
        // Bend the outer edge of each face around the same inset box.
        const across = [-w, -w + bevel, w - bevel, w];
        const down = [-d, -d + bevel, d - bevel, d];
        for (let j = 1; j < down.length; j++) {
          for (let i = 0; i < across.length; i++) {
            for (const y of [down[j], down[j - 1]]) {
              const x = across[i];
              const p = position(x, y);
              const centre = p.clone().clamp(min, max);
              p.sub(centre).setLength(bevel).add(centre);
              const v = p.y + half;
              const shade = 0.47 + 0.53 * Math.min(1, v / 0.065);
              const s = (pattern + 0.5 + (0.48 * x) / w) / 3;
              const t = (folded ? 0.25 : 0.75) + (0.24 * y) / d;
              material.vertex(point(p.x, v, p.z), tint.clone().multiplyScalar(shade), s, t);
            }
            if (i) material.join();
          }
        }
      }
      for (const s of [-1, 1]) {
        if (material === paper || a === r) face(a, half, (x, y) => new V(s * x, y, s * b));
        if (material === paper || b === r) face(b, half, (x, y) => new V(s * a, y, -s * x), true);
      }
      face(a, b, (x, y) => new V(x, half, -y));
    }
    const a = width / 2,
      b = depth / 2;
    const lid = h + 0.026;
    wrap(a, b, lid, paper, white);
    wrap(a + 0.001, r, lid + 0.001, trim, satin);
    wrap(r, b + 0.001, lid + 0.002, trim, satin);

    // A folded satin rosette. Each loop twists as it emerges from the
    // knot, bows over and returns underneath, catching the light on the fold.
    const petals = low ? 4 : 7;
    const steps = low ? 8 : 17;
    for (let i = 0; i < petals; i++) {
      const heading = (i * tau) / petals + 0.46 * pattern;
      const size = r * (i % 2 ? 3.1 : 3.9);
      for (let j = 0; j <= steps; j++) {
        const t = (Math.PI * j) / steps;
        const reach = size * Math.sin(t);
        const lift = Math.sin(t) * (0.61 + 0.46 * Math.cos(t));
        const roll = Math.sin(t * 2 + i) * 0.64;
        for (const side of [-1, 1]) {
          const cross = side * r * (0.28 + 0.54 * Math.sin(t));
          const u = reach * Math.cos(heading) - cross * Math.sin(heading);
          const w = reach * Math.sin(heading) + cross * Math.cos(heading);
          const v = lid + r * 0.56 + lift * size + cross * roll;
          trim.vertex(point(u, v, w), satin);
        }
        if (j) trim.join();
      }
    }
    const knot = lid + r + 0.001;
    tube(trim, point(-r * 0.68, knot, 0), point(r * 0.68, knot, 0), r, r, 14, satin);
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

  return { root, foliage, dispose };
  function dispose() {
    scene.remove(root);
    for (const geometry of new Set(root.children.map((mesh) => mesh.geometry))) geometry.dispose();
    for (const material of new Set(root.children.map((mesh) => mesh.material))) {
      material.map?.dispose();
      material.normalMap?.dispose();
      material.dispose();
    }
  }
}
