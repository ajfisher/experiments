'use strict';

// Coordinates for the fittings are relative to a wall. Positive z points into
// the room. Merge the fittings by material so even the books, wreath needles
// and individual masonry blocks cost only a handful of draw calls.
function createRoom(scene, room, low) {
  const T = THREE,
    pi = Math.PI,
    tau = 2 * pi,
    radius = 6,
    height = 5.4;
  const group = new T.Group();
  scene.add(group);
  const batches = new Map(),
    textures = [],
    materials = [];
  let seed = 4663;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function paint(w, h, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d'), w, h);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = low ? 1 : 4;
    textures.push(map);
    return map;
  }
  function radial(c, x, y, r, stops) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach(([t, color]) => g.addColorStop(t, color));
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  function planks(rows, seams) {
    return paint(1024, 512, (c, w, h) => {
      const step = h / rows;
      for (let j = 0; j < rows; j++) {
        const y = j * step,
          knot = w * random(),
          centre = y + (random() * 0.6 + 0.2) * step;
        c.fillStyle = 'hsl(29 43% ' + (47 + random() * 13) + '%)';
        c.fillRect(0, y, w, step);
        for (let i = 0; i < step * 3; i++) {
          const yy = y + random() * step,
            k = (centre - yy) / step;
          c.beginPath();
          for (let x = 0; x <= w; x += 8) {
            const ripple = Math.sin(x * 0.013 + k * 5) + Math.sin(x * 0.029 + j);
            const warp = k * Math.exp(-20 * k * k - (x - knot) ** 2 / 5000);
            c.lineTo(x, yy - step * warp + ripple * 0.65 + random() * 0.7);
          }
          c.strokeStyle = random() < 0.37 ? 'rgba(255,221,167,.17)' : 'rgba(44,11,3,.14)';
          c.lineWidth = 0.24 + random() * 1.4;
          c.stroke();
        }
        if (seams) {
          const start = Math.floor(random() * w);
          c.fillStyle = 'rgba(255,227,187,.40)';
          c.fillRect(0, y + 2, w, 1);
          c.fillRect(start + 2, y, 1, step);
          c.fillStyle = '#412615';
          c.fillRect(0, y, w, 2);
          c.fillRect(start, y, 2, step);
        }
      }
    });
  }
  function carpet(c, w) {
    c.translate(w / 2, w / 2);
    c.scale(w / 1024, w / 1024);
    const base = room ? '#254142' : '#7f1c1b',
      dark = '#2c2322',
      gold = '#bc8749',
      ivory = '#e6c88e';
    for (const [r, tint] of [
      [512, dark],
      [507, gold],
      [499, base],
      [479, ivory],
      [475, dark],
      [464, gold],
      [460, base],
      [386, gold],
      [379, dark],
      [362, ivory],
      [356, dark],
      [350, base],
      [330, gold],
      [324, base],
    ]) {
      c.fillStyle = tint;
      c.beginPath();
      c.arc(0, 0, r, 0, tau);
      c.fill();
    }
    function medallions(n, r, size) {
      for (let j = 0; j < n; j++) {
        c.save();
        c.rotate((j * tau) / n);
        c.translate(r, 0);
        c.rotate(pi / 4);
        for (const [scale, tint] of [
          [1, gold],
          [0.83, dark],
          [0.63, ivory],
          [0.44, base],
          [0.24, gold],
        ]) {
          const s = scale * size;
          c.fillStyle = tint;
          c.fillRect(-s, -s, s * 2, s * 2);
        }
        c.restore();
      }
    }
    medallions(48, 423, 22);
    medallions(20, 258, 37);
    medallions(10, 134, 32);
    for (let i = 0; i < 16000; i++) {
      c.fillStyle = i % 2 ? '#ffeecc30' : '#21140844';
      c.fillRect(random() * 1024 - 512, random() * 1024 - 512, 2 + random() * 6, 1);
    }
  }

  // Separate mountain ranges, an illuminated village, then fir silhouettes.
  // Compose in a larger frame than the window to allow for head movement.
  function landscape(c, w) {
    c.scale(w / 1024, w / 1024);
    const sky = c.createLinearGradient(0, 80, 0, 590);
    for (const [p, col] of [
      [0, '#11244a'],
      [0.53, '#456cab'],
      [0.79, '#9fbad7'],
      [1, '#ffd5b5'],
    ])
      sky.addColorStop(p, col);
    c.fillStyle = sky;
    c.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 250; i++) {
      c.fillStyle = '#fffcec99';
      c.fillRect(random() * 1024, random() * 450, 1.6, 1.6);
    }
    function ridge(x, y, end, bottom, inertia) {
      if (end - x < 4) {
        c.lineTo(end, bottom);
        return;
      }
      const m = (y + bottom) / 2 + (random() - 0.5) * (end - x) * inertia;
      const centre = (x + end) / 2;
      ridge(x, y, centre, m, inertia);
      ridge(centre, m, end, bottom, inertia);
    }
    for (const [layer, colour] of ['#91a6c2', '#607fa5', '#415d83', '#253f61'].entries()) {
      let y = 446 + layer * 61;
      c.fillStyle = colour;
      c.beginPath();
      c.moveTo(0, 1024);
      c.lineTo(0, y);
      for (let x = 0; x < 1024; x += 128) {
        const next = 408 + layer * 59 + random() * 109;
        ridge(x, y, x + 128, next, 0.46);
        y = next;
      }
      c.lineTo(1024, 1024);
      c.fill();
    }
    function fir(x, y, size, shade) {
      c.save();
      c.translate(x, y);
      c.scale(size, -size);
      c.fillStyle = shade;
      c.beginPath();
      c.moveTo(0, 1);
      for (const sign of [1, -1]) {
        for (let i = 1; i < 24; i++) {
          const t = sign > 0 ? i / 24 : 1 - i / 24;
          const reach = sign * t * (0.18 + random() * 0.16);
          c.lineTo(reach, 1 - t);
          c.lineTo(reach * 0.43, 1 - t + 0.035 * sign);
        }
      }
      c.fill();
      c.restore();
    }
    for (let i = 0; i < 260; i++) {
      const x = random() * 1024;
      fir(x, 658 + Math.sin(x * 0.015) * 35, 20 + random() * 86, '#264363');
    }
    c.fillStyle = '#789bc0';
    c.fillRect(0, 681, 1024, 360);
    for (let i = 0; i < (room ? 13 : 9); i++) {
      const x = i * (room ? 83 : 115),
        y = room ? 493 + random() * 104 : 615 + random() * 51;
      const size = room ? 84 : 43;
      c.fillStyle = '#263454';
      c.fillRect(x, y, size, 92);
      c.fillRect(x + 7, y - 29, size * 0.085, 42);
      c.fillStyle = '#bdcfe1';
      c.beginPath();
      c.moveTo(x - 6, y);
      c.lineTo(x + size * 0.47, y - size * 0.41);
      c.lineTo(x + size + 6, y);
      c.fill();
      for (let dy = 9; dy < (room ? 89 : 28); dy += 26) {
        for (let dx = 7; dx < size - 7; dx += size * 0.24) {
          if (random() < 0.44) continue;
          radial(c, x + dx, y + dy, 19, [
            [0, '#ffb9558a'],
            [1, '#ffa44900'],
          ]);
          c.fillStyle = '#ffda88';
          c.fillRect(x + dx, y + dy, size * 0.077, size * 0.133);
        }
      }
    }
    for (let i = 0; i < 74; i++) {
      const x = random() * 1024;
      fir(x, 811 + random() * 187, 100 + Math.abs(x - 545) * 0.53 + 170 * random(), '#142c49');
    }
  }
  const skyMap = paint(low ? 512 : 1024, low ? 512 : 1024, landscape);
  const snow = paint(512, 512, (c, w) => {
    for (let j = 0; j < 215; j++) {
      c.fillStyle = j % 3 ? '#fff7ed99' : '#fffefacc';
      c.beginPath();
      c.arc(w * random(), w * random(), 0.7 + random() * 1.28, 0, tau);
      c.fill();
    }
  });
  const clock = { value: 0 },
    daylight = { value: 0 };
  const windowGlass = new T.ShaderMaterial({
    uniforms: { clock, daylight, vista: { value: skyMap }, snow: { value: snow } },
    vertexShader: `
      varying vec2 glass, eye;
      varying float moon;
      void main() {
        glass = uv;
        moon = max(normal.z, 0.);
        vec3 delta = cameraPosition - position;
        eye = vec2(dot(delta, cross(vec3(0.,1.,0.), normal)), delta.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 glass, eye;
      varying float moon;
      uniform sampler2D vista, snow;
      uniform float clock, daylight;
      void main() {
        vec2 p = .16 + glass * .68 - clamp(eye * .019, -.15, .15);
        vec3 col = texture2D(vista, p).rgb;
        col = mix(col, col * vec3(.14,.23,.35), max(-daylight,0.));
        col = mix(col, col * 1.32 + vec3(.17,.21,.22), max(daylight,0.));
        float r = length((p - vec2(.403,.687)) * vec2(1.22,1.));
        float halo = .23 * exp(-r * 29.) + 1. - smoothstep(.023,.026,r);
        col += moon * (1. - max(daylight,0.)) * halo * vec3(1.,.89,.65);
        float flakes = texture2D(snow, p * 1.8 + vec2(.05,.082) * clock).a;
        flakes += texture2D(snow, glass + vec2(.013*sin(clock),.079*clock)).a;
        vec2 edge = min(glass, 1. - glass);
        float glare = 1. - smoothstep(.0,.30,abs(glass.x - .56*glass.y - .24 - eye.x*.018));
        col += vec3(.21,.42,.74) * (.07 * exp(-24.*min(edge.x,edge.y)) + .034*glare);
        col += flakes * .54;
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const woodMap = planks(1, false);
  const boards = planks(7, true);
  const floorMap = planks(9, true);
  floorMap.repeat.set(3.5, 6.5);
  boards.repeat.set(2.45, 2.8);
  const rugMap = paint(low ? 512 : 1024, low ? 512 : 1024, carpet);
  const vignette = paint(128, 128, (c) => {
    radial(c, 64, 64, 64, [
      [0, '#ffffffff'],
      [0.35, '#ffffff70'],
      [1, '#ffffff00'],
    ]);
  });
  const matte = (options) => new T.MeshLambertMaterial({ vertexColors: true, ...options });
  const wood = matte({ map: woodMap }),
    stone = matte(),
    panelling = matte({ map: boards });
  const stoneMap = paint(256, 256, (c, w) => {
    // Several scales of mottling, from mineral deposits down to chips.
    const field = c.createImageData(w, w);
    const values = new Float32Array(w * w);
    for (let size = 64; size >= 1; size /= 2) {
      const n = w / size;
      const grains = Float32Array.from({ length: n * n }, () => random() - 0.5);
      const sample = (x, y) => grains[(y % n) * n + (x % n)];
      for (let j = 0; j < w; j++) {
        const y = Math.floor(j / size),
          v = j / size - y;
        for (let i = 0; i < w; i++) {
          const x = Math.floor(i / size),
            u = i / size - x;
          const a = sample(x, y) * (1 - u) + sample(x + 1, y) * u;
          const b = sample(x, y + 1) * (1 - u) + sample(x + 1, y + 1) * u;
          values[j * w + i] += (a * (1 - v) + b * v) * (size === 1 ? 60 : 40);
        }
      }
    }
    for (let i = 0; i < values.length; i++) {
      field.data[i * 4] = field.data[i * 4 + 1] = field.data[i * 4 + 2] = 209 + values[i];
      field.data[i * 4 + 3] = 255;
    }
    c.putImageData(field, 0, 0);
  });
  const granite = new T.MeshStandardMaterial({
    vertexColors: true,
    map: stoneMap,
    bumpMap: stoneMap,
    bumpScale: 0.007,
    roughness: 0.89,
    envMapIntensity: 0.14,
  });
  const floor = new T.MeshStandardMaterial({
    vertexColors: true,
    map: floorMap,
    bumpMap: floorMap,
    bumpScale: 0.003,
    roughness: 0.62,
    envMapIntensity: 0.18,
  });
  const rug = matte({ map: rugMap });
  const brass = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.72 });
  const velvet = matte({ side: T.DoubleSide });
  const tartan = matte({
    side: T.DoubleSide,
    map: paint(256, 256, (c, w) => {
      c.fillStyle = '#c94031';
      c.fillRect(0, 0, w, w);
      for (let axis = 0; axis < 2; axis++) {
        for (let i = 0; i < w; i += 64) {
          c.fillStyle = '#102f28cb';
          c.fillRect(i, 0, 30, w);
          c.fillStyle = '#dfb86c';
          c.fillRect(i + 15, 0, 2, w);
          c.fillStyle = '#ffeecc';
          c.fillRect(i + 44, 0, 4, w);
          c.fillRect(i + 51, 0, 2, w);
        }
        c.translate(w, 0);
        c.rotate(pi / 2);
      }
    }),
  });
  const emit = (opts) => new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, ...opts });
  const bulb = emit();
  const shadeCloth = emit({
    map: paint(128, 128, (c, w) => {
      const fade = c.createLinearGradient(0, 0, 0, w);
      for (const [t, stop] of [
        [0, '#9e622a'],
        [0.07, '#f6c27e'],
        [0.53, '#fff7c7'],
        [0.94, '#ffcb76'],
        [1, '#9e622a'],
      ])
        fade.addColorStop(t, stop);
      c.fillStyle = fade;
      c.fillRect(0, 0, w, w);
      c.fillStyle = '#97521d38';
      for (let j = 0; j < w; j += 4) c.fillRect(j, 0, 1, w);
    }),
  });
  const lightPool = emit({ transparent: true, depthWrite: false, map: vignette, blending: T.AdditiveBlending });
  const shadow = emit({ transparent: true, depthWrite: false, map: vignette, opacity: 0.86 });
  const warm = '#fff2c5',
    gold = '#e8a74c',
    iron = '#241b18',
    walnut = '#98654a';
  const trim = room ? '#e4cfad' : '#623a29',
    cloth = room ? '#9f3c36' : '#145144';

  const cube = new T.BoxGeometry(),
    plane = new T.PlaneGeometry(),
    ball = new T.SphereGeometry(1, 10, 7);
  const post = new T.CylinderGeometry(0.5, 0.5, 1, 12);
  const thorn = new T.ConeGeometry(0.5, 1, 3, 1, true);
  const cushion = new T.SphereGeometry(0.5, 12, 8);
  // Superellipsoid for sewn upholstery, rounded stonework and book spines.
  const p = cushion.attributes.position;
  const squash = (n) => 0.5 * Math.sign(n) * Math.abs(n * 2) ** 0.31;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, squash(p.getX(i)), squash(p.getY(i)), squash(p.getZ(i)));
  cushion.computeVertexNormals();
  // Irregular chamfers on the hearth blocks catch the firelight.
  const block = new T.BoxGeometry(1, 1, 1, low ? 4 : 6, 4, 3);
  const edge = new T.Vector3(),
    corner = new T.Vector3();
  const corners = block.attributes.position;
  for (let i = 0; i < corners.count; i++) {
    edge.fromBufferAttribute(corners, i);
    corner.copy(edge).clampScalar(-0.38, 0.38);
    const chip = 0.121 + 0.019 * Math.sin(31 * edge.x + 13 * edge.y + 11 * edge.z);
    edge.sub(corner).setLength(chip).add(corner);
    corners.setXYZ(i, edge.x, edge.y, edge.z);
  }
  block.computeVertexNormals();
  const wall = new T.Matrix4(),
    model = new T.Matrix4(),
    normal = new T.Matrix3();
  const v = new T.Vector3(),
    euler = new T.Euler(),
    tint = new T.Color();
  function add(shape, mat, color, x, y, z, w, h, depth, rz = 0, rx = 0, ry = 0) {
    if (!batches.has(mat)) batches.set(mat, { position: [], normal: [], color: [], uv: [], index: [] });
    const b = batches.get(mat);
    model.makeRotationFromEuler(euler.set(rx, ry, rz));
    model
      .scale(v.set(w, h, depth))
      .setPosition(x, y, z)
      .premultiply(wall);
    normal.getNormalMatrix(model);
    const a = shape.attributes,
      start = b.position.length / 3;
    tint.set(color);
    for (let i = 0; i < a.position.count; i++) {
      v.fromBufferAttribute(a.position, i).applyMatrix4(model);
      b.position.push(v.x, v.y, v.z);
      let shade = 1;
      if (mat.isMeshLambertMaterial || mat === floor) {
        const side = Math.min(Math.abs(v.x), Math.abs(v.z));
        shade = 1 - 0.46 * Math.max(0, side - 4.4);
        if (mat === floor) shade *= 1 - 0.29 * Math.max(0, Math.abs(v.x) - 3, Math.abs(v.z) - 3);
        else if (mat !== rug) shade *= Math.min(1, 0.6 + v.y * 0.62, 0.4 + (height - v.y) * 0.57);
      }
      if (mat === granite) {
        shade *= 1 - 2.8 * Math.max(0, Math.abs(a.position.getX(i)) - 0.36, Math.abs(a.position.getY(i)) - 0.36);
        // Project the grain in metres to avoid stretching it along the longer stones.
        b.uv.push(v.x + v.z * 0.36, v.y + v.z * 0.52);
      } else b.uv.push(a.uv.getX(i), a.uv.getY(i));
      b.color.push(shade * tint.r, shade * tint.g, shade * tint.b);
      v.fromBufferAttribute(a.normal, i).applyNormalMatrix(normal);
      b.normal.push(v.x, v.y, v.z);
    }
    const indices = shape.index;
    for (let i = 0; i < (indices ? indices.count : a.position.count); i++)
      b.index.push(start + (indices ? indices.getX(i) : i));
  }
  const box = (color, ...args) => add(cube, stone, color, ...args);
  const beam = (color, ...args) => add(cube, wood, color, ...args);
  const gilt = (...args) => add(cube, brass, gold, ...args);
  const glow = (tint, x, y, z, size) => add(plane, lightPool, tint, x, y, z, size, size, 1);
  const contact = (x, z, w, d) => add(plane, shadow, '#120802', x, 0.002, z, w, d, 1, 0, -pi / 2);
  const recess = (x, y, w, h) => add(plane, shadow, '#130c09', x, y, 0.053, w, h, 1);
  function rod(x, y, z, length, r) {
    add(post, brass, gold, x, y, z, r, length, r, pi / 2);
    for (const s of [-1, 1]) add(ball, brass, gold, x + (s * length) / 2, y, z, r, r, r);
  }

  add(new T.PlaneGeometry(1, 1, 32, 32), floor, '#f8d4b2', 0, 0, 0, 12, 12, 1, 0, -pi / 2);
  add(new T.CircleGeometry(1, 96), rug, 0xffffff, 0, 0.002, 0, 1.75, 1.75, 1, 0, -pi / 2);
  add(plane, room ? stone : panelling, room ? '#f2d5af' : '#795849', 0, height, 0, 12, 12, 1, 0, pi / 2);

  function curtain(x, y, width, h, sign) {
    const folds = new T.PlaneGeometry(1, 1, 36, 12);
    const points = folds.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const u = points.getX(i),
        v = points.getY(i);
      const gather = Math.exp(-(((v + 0.15) * 6) ** 2));
      points.setXYZ(
        i,
        u * (1 - 0.48 * gather) + sign * (0.24 * gather - 0.12),
        v - 0.007 * Math.sin(u * 28),
        Math.sin(u * 29) * 0.056 * (1 - 0.47 * gather),
      );
    }
    folds.computeVertexNormals();
    add(folds, velvet, cloth, x, y, 0.31, width, h, 1);
    add(cushion, brass, gold, x + sign * 0.12 * width, y - 0.15 * h, 0.31, width * 0.6, 0.077, 0.14);
  }
  function casement(x, width, side) {
    const sill = 0.79,
      h = room ? 3.24 : 3.1,
      top = sill + h,
      y = sill + h / 2;
    const frame = room ? '#e4d6ba' : '#513124';
    let glass = plane,
      spring = top;
    if (room) {
      const outline = new T.Shape();
      outline.moveTo(-0.5, -0.5);
      outline.lineTo(0.5, -0.5);
      outline.lineTo(0.5, 0.25);
      outline.absellipse(0, 0.25, 0.5, 0.25, 0, pi);
      outline.closePath();
      glass = new T.ShapeGeometry(outline);
      const uv = glass.attributes.uv;
      // Both arches share one view so the skyline continues across the pier.
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + 0.26 * side + 0.45 * uv.getX(i), uv.getY(i) + 0.5);
      spring = sill + 0.75 * h;
      for (let j = 0; j < 24; j++) {
        const a = ((j + 0.5) * pi) / 24,
          dx = width / 2,
          dy = h / 4;
        box(
          frame,
          x + dx * Math.cos(a),
          spring + dy * Math.sin(a),
          0.116,
          Math.hypot(dx * Math.sin(a), dy * Math.cos(a)) * 0.142,
          0.092,
          0.138,
          Math.atan2(-dy * Math.cos(a), dx * Math.sin(a)),
        );
      }
      for (let j = 1; j < 6; j++) {
        const dx = (width / 2) * Math.cos((j * pi) / 6),
          dy = (h / 4) * Math.sin((j * pi) / 6);
        box(frame, x + dx / 2, spring + dy / 2, 0.092, 0.032, Math.hypot(dx, dy), 0.038, -Math.atan2(dx, dy));
      }
    }
    add(glass, windowGlass, 0xffffff, x, y, 0.061, width, h, 1);
    const w = spring - sill;
    const panes = room ? 3 : 5;
    for (let i = 0; i <= panes; i++) {
      const trim = i === 0 || i === panes;
      box(
        frame,
        x - width / 2 + (width * i) / panes,
        sill + w / 2,
        trim ? 0.12 : 0.09,
        trim ? 0.118 : 0.045,
        w + 0.08,
        trim ? 0.16 : 0.058,
      );
    }
    for (let j = 1; j <= 3; j++)
      box(frame, x, sill + (w * j) / 3, 0.1, width + 0.04, j === 3 ? 0.117 : 0.044, 0.103);
    box(frame, x, sill, 0.14, width + 0.34, 0.114, 0.298);
    box(trim, x, sill - 0.095, 0.11, width + 0.2, 0.078, 0.207);
    // Fine points of light across the lintel.
    if (!room) {
      for (let i = 0; i < 31; i++) {
        const u = i / 30,
          px = x + width * (u - 0.5),
          py = top - 0.03 - 0.22 * Math.sin(pi * ((u * 3) % 1));
        box(iron, px, py + 0.023, 0.222, width / 29, 0.01, 0.01, -0.48 * Math.cos(pi * ((u * 3) % 1)));
        add(ball, bulb, warm, px, py, 0.236, 0.019, 0.028, 0.019);
        glow('#ed9138', px, py, 0.245, 0.268);
      }
    }
  }
  function windowBay(x, width) {
    recess(x, 2.36, width * 1.82, 5.97);
    if (room) {
      for (const sign of [-1, 1]) casement(x + sign * width * 0.26, width * 0.45, sign);
    } else casement(x, width);
    rod(x, 4.21, 0.32, width + 1.34, 0.046);
    for (const s of [-1, 1]) curtain(x + s * (width / 2 + 0.21), 2.16, 0.79, 4.08, s);
  }
  function sconce(x, y) {
    const shade = new T.CylinderGeometry(0.102, 0.164, 0.29, 12);
    add(ball, brass, gold, x, y - 0.24, 0.075, 0.106, 0.21, 0.055);
    gilt(x, y - 0.27, 0.2, 0.032, 0.033, 0.275);
    add(post, brass, gold, x, y - 0.19, 0.311, 0.052, 0.22, 0.052);
    add(shade, shadeCloth, 0xffffff, x, y, 0.31, 1, 1, 1);
    glow('#e48038', x, y, 0.49, 0.85);
    glow('#9a4520', x, y + 0.34, 0.195, 2);
  }
  function bookcase(x, width) {
    const h = room ? 3.14 : 2.7;
    const finish = room ? '#586454' : '#9e755e';
    const shelf = room ? box : beam;
    const covers = ['#803223', '#26463e', '#a76c42', '#32516b', '#4d271c', '#3e3134', '#af8a50'];
    contact(x, 0.25, width * 1.84, 1.84);
    recess(x, h / 2, width * 1.96, h * 1.7);
    box('#301f1a', x, h / 2, 0.085, width, h, 0.17);
    for (const s of [-1, 1]) shelf(finish, x + (s * width) / 2, h / 2, 0.27, 0.083, h, 0.55);
    for (let i = 0; i <= 6; i++) {
      const y = 0.19 + (i * (h - 0.19)) / 6;
      shelf(finish, x, y, 0.29, width, 0.063, 0.58);
      if (i === 6) break;
      for (let u = 0.066; u < width - 0.16;) {
        const w = 0.047 + random() * 0.073,
          z = 0.4 + random() * 0.095;
        const tall = ((h - 0.19) / 6) * (0.48 + random() * 0.35);
        const middle = x + u - width / 2 + w / 2;
        box(covers[Math.floor(random() * covers.length)], middle, y + 0.03 + tall / 2, z - 0.12, w, tall, 0.24);
        if (!low) {
          gilt(middle, y + 0.069, z + 0.003, w, 0.009, 0.01);
          gilt(middle, y + tall - 0.015, z + 0.003, w, 0.015, 0.01);
        }
        u += w + 0.005;
      }
    }
    shelf(finish, x, 0.102, 0.276, width + 0.13, 0.19, 0.58);
    shelf(finish, x, h + 0.06, 0.292, width + 0.22, 0.112, 0.615);
  }
  function sofa(x, width, fabric) {
    const seat = (color, ...args) => add(cushion, stone, color, ...args);
    contact(x, 0.75, width * 1.66, 2.15);
    contact(x, 1.02, width * 1.36, 1.194);
    for (const s of [-1, 1]) {
      for (const z of [0.39, 1.08]) box('#3d2118', x + s * (width / 2 - 0.19), 0.15, z, 0.107, 0.3, 0.113);
      contact(x + s * (width / 2 - 0.19), 1.08, 0.59, 0.615);
      seat(fabric, x + s * (width / 2 - 0.109), 0.523, 0.73, 0.25, 0.4, 0.95);
    }
    seat(fabric, x, 0.32, 0.7, width, 0.2, 0.97);
    const count = width > 2.2 ? 3 : 2;
    const w = (width - 0.48) / count;
    for (let i = 0; i < count; i++) {
      const u = x + (i + 0.5 - count / 2) * w;
      seat(fabric, u, 0.49, 0.844, w - 0.005, 0.17, 0.742);
      seat(fabric, u, 0.698, 0.367, w - 0.005, 0.763, 0.264, 0, -0.16);
      for (const s of [-1, 1]) add(ball, brass, gold, u + s * w * 0.21, 0.785, 0.49, 0.014, 0.014, 0.014);
    }
    for (const s of [-1, 1]) {
      const u = x + s * (width / 2 - 0.444);
      seat(s < 0 ? cloth : '#be883e', u, 0.748, 0.685, 0.43, 0.43, 0.172, -s * 0.42, -0.36);
    }
    // Wool blanket curled around the front of the seat.
    const throwCloth = new T.PlaneGeometry(1, 1, 14, 14);
    const points = throwCloth.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const u = points.getX(i),
        v = 0.5 - points.getY(i);
      const fold = 0.014 * Math.sin(u * 19 + v * 1.8);
      const bend = (Math.min(1, Math.max(0, (v - 0.49) * 5)) * pi) / 2;
      points.setXYZ(
        i,
        0.53 * u + v * 0.043,
        0.58 - 0.102 * (1 - Math.cos(bend)) - Math.max(0, v - 0.69) * 0.99 + fold,
        0.615 + Math.min(0.49, v) * 1.08 + 0.107 * Math.sin(bend) + fold,
      );
    }
    throwCloth.computeVertexNormals();
    add(throwCloth, tartan, 0xffffff, x - 0.373, 0, 0, 1, 1, 1);
    for (let i = 0; i < 14; i++) {
      const wave = Math.sin((i / 14 - 0.5) * 19 + 1.8);
      box('#edcd8f', x - 0.587 + 0.038 * i, 0.154 + wave * 0.014, 1.252 + wave * 0.014, 0.009, 0.047, 0.009);
    }
  }
  function table(x) {
    contact(x, 0.754, 1.55, 1.38);
    add(post, wood, walnut, x, 0.59, 0.75, 0.807, 0.093, 0.807);
    add(post, wood, walnut, x, 0.29, 0.75, 0.142, 0.55, 0.142);
    add(post, wood, walnut, x, 0.071, 0.75, 0.561, 0.135, 0.561);
    add(post, brass, gold, x, 0.69, 0.75, 0.246, 0.105, 0.246);
    add(post, brass, gold, x, 0.894, 0.75, 0.052, 0.438, 0.052);
    add(new T.CylinderGeometry(0.146, 0.247, 0.33, 18), shadeCloth, 0xffffff, x, 1.24, 0.75, 1, 1, 1);
    glow('#c47128', x, 1.25, 1.03, 1.38);
    glow('#b7682f', x, 1.12, 0.194, 2.25);
  }
  const art = matte({ map: skyMap });
  function picture(x, y, w, h) {
    recess(x, y - 0.12, w * 1.93, h * 1.99);
    box(iron, x, y, 0.068, w + 0.19, h + 0.19, 0.11);
    gilt(x, y, 0.112, w + 0.121, h + 0.121, 0.05);
    box(warm, x, y, 0.14, w + 0.08, h + 0.08, 0.021);
    add(plane, art, '#ecd8bd', x, y, 0.16, w, h, 1);
    rod(x, y + h / 2 + 0.164, 0.27, w * 0.53, 0.046);
  }

  // A turbulent plume with a hotter, smaller core, behind the iron grate.
  const noise = paint(128, 128, (c, w) => {
    const field = c.createImageData(w, w);
    for (let i = 0; i < field.data.length; i += 4) {
      field.data[i] = 255 * random();
      field.data[i + 3] = 255;
    }
    c.putImageData(field, 0, 0);
  });
  noise.colorSpace = T.NoColorSpace;
  noise.generateMipmaps = false;
  noise.minFilter = T.LinearFilter;
  const flames = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { clock, field: { value: noise } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D field;
      uniform float clock;
      varying vec2 vUv;
      float wind(vec2 p) {
        return texture2D(field, p / 128.).r - .5;
      }
      void main() {
        float x = vUv.x - .5;
        float y = vUv.y;
        vec2 uv = vec2(9.*x, 3.*y - 2.9*clock);
        uv.x += .8 * wind(uv * .64) + .5*sin(3.*clock - 5.*y);
        float curl = .79 * wind(uv) + .47 * wind(2.2*uv) + .26 * wind(4.6*uv);
        float side = 1. - smoothstep(.24, .5, abs(x));
        float heat = (.51 + .83*curl) * side - y;
        vec3 col = vec3(1.8,.29,.004) * smoothstep(-.08,.04,heat);
        col += vec3(1.,.91,.28) * smoothstep(.09,.33,heat);
        col += vec3(.53,.038,.003) * max(0.,1. - 1.05*y) * side * side;
        col *= smoothstep(0.,.1,y) * (1. - smoothstep(.73,.99,y));
        gl_FragColor = vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
  function wreath(x, y, z) {
    const holly = ['#17452c', '#316848', '#275635', '#0f3624'];
    add(new T.TorusGeometry(0.453, 0.093, 8, 36), stone, holly[0], x, y, z, 1, 1, 1);
    for (let j = 0; j < (low ? 150 : 470); j++) {
      const angle = random() * tau,
        r = 0.39 + random() * 0.136;
      add(
        thorn,
        stone,
        holly[j % 4],
        x + Math.cos(angle) * r,
        y + Math.sin(angle) * r,
        z + random() * 0.143,
        0.063,
        0.212,
        0.055,
        angle + random() * 2.2 - 1.1,
        0.29,
      );
    }
    for (let i = 0; i < 28; i++) {
      const a = (i * tau) / 28,
        r = 0.395 + random() * 0.113;
      const u = x + Math.cos(a) * r,
        v = y + Math.sin(a) * r;
      if (i % 2) add(ball, brass, i % 3 ? '#ce2421' : gold, u, v, z + 0.142, 0.052, 0.052, 0.052);
      else {
        add(ball, bulb, warm, u, v, z + 0.173, 0.016, 0.016, 0.016);
        glow('#ffb14b', u, v, z + 0.19, 0.221);
      }
    }
    const red = '#b52021';
    for (const s of [-1, 1]) {
      add(cushion, stone, red, x + s * 0.09, y - 0.462, z + 0.19, 0.159, 0.14, 0.088, s * 0.32);
      box(red, x + s * 0.073, y - 0.576, z + 0.18, 0.084, 0.27, 0.048, s * 0.45);
    }
    add(ball, stone, red, x, y - 0.466, z + 0.2, 0.062, 0.071, 0.054);
  }
  function candle(x, y, z, h) {
    add(post, brass, gold, x, y + 0.034, z, 0.134, 0.06, 0.134);
    add(post, stone, '#fff5ca', x, y + 0.05 + h / 2, z, 0.09, h, 0.09);
    add(ball, bulb, warm, x, y + 0.1 + h, z, 0.017, 0.05, 0.017);
    glow('#ff9940', x, y + 0.1 + h, z + 0.038, 0.54);
  }
  function stocking(x, color) {
    const wool = '#ffedcb';
    add(cushion, stone, color, x - 0.041, 1.033, 0.982, 0.177, 0.388, 0.086, -0.18);
    add(cushion, stone, color, x - 0.141, 0.896, 0.986, 0.311, 0.168, 0.092, -0.32);
    add(cushion, stone, wool, x - 0.007, 1.202, 0.99, 0.228, 0.118, 0.105, -0.17);
    for (let i = -1; i <= 1; i++) box(wool, x + 0.045 * i - 0.024, 1.087, 1.028, 0.032, 0.032, 0.01, 0.62);
    gilt(x + 0.054, 1.284, 0.966, 0.012, 0.072, 0.018);
  }
  function fireplace(x) {
    const stonework = ['#807e7c', '#76716e', '#847d76', '#9b9691', '#696668'];
    const mantel = room ? '#ecd4ad' : '#8c552e';
    recess(x, 2.62, 4.66, 11);
    box('#392c24', x, 2.71, 0.217, 2.38, 5.42, 0.432);
    box('#1b1412', x, 0.697, 0.511, 1.613, 0.984, 0.246);
    if (room) {
      box('#e4d3b7', x, 3.313, 0.45, 2.47, 4.256, 0.11);
      for (const s of [-1, 1]) {
        const u = x + s * 1.032;
        box(mantel, u, 0.678, 0.536, 0.453, 1.23, 0.55);
        box(mantel, u, 2.71, 0.52, 0.127, 5.42, 0.067);
        for (let i = -2; i <= 2; i++) box(mantel, u + i * 0.066, 0.712, 0.825, 0.042, 0.835, 0.071);
        for (const y of [0.262, 1.154]) box(mantel, u, y, 0.579, 0.478, 0.137, 0.575);
      }
      box(mantel, x, 1.179, 0.651, 2.275, 0.203, 0.356);
      gilt(x, 1.178, 0.84, 2.382, 0.037, 0.062);
    } else {
      function masonry(left, right, y, h, half) {
        while (left < right - 0.001) {
          const interval = half ? 0.246 : 0.412 + random() * 0.182;
          const w = right - left < interval + 0.21 ? right - left : interval;
          add(
            block,
            granite,
            stonework[Math.floor(random() * stonework.length)],
            x + left + w / 2,
            y,
            0.49,
            w - 0.005,
            h - 0.003,
            0.431 + random() * 0.124,
            (random() - 0.5) * 0.035,
          );
          left += w;
          half = false;
        }
      }
      for (let j = 0; j < 4; j++) {
        masonry(-1.23, -0.79, 0.125 + j * 0.25, 0.25);
        masonry(0.79, 1.23, 0.125 + j * 0.25, 0.25);
      }
      for (let bottom = 1, j = 0; bottom < height; j++) {
        const h = [0.273, 0.182, 0.264, 0.338, 0.23][j % 5];
        masonry(-1.23, 1.23, bottom + h / 2, h, j % 2);
        bottom += h;
      }
    }
    contact(x, 0.675, 4.32, 2.265);
    contact(x, 0.995, 3.797, 0.796);
    box(room ? '#b7a07e' : '#574133', x, 0.113, 0.55, 2.649, 0.192, 1.09);
    box(mantel, x, 1.347, 0.509, 2.741, 0.187, 0.922);
    box(mantel, x, 1.254, 0.555, 2.579, 0.114, 0.687);
    gilt(x, 1.383, 0.972, 2.733, 0.012, 0.014);
    add(plane, flames, 0xffffff, x, 0.644, 0.768, 1.565, 0.84, 1);
    for (let j = 0; j < 4; j++) {
      add(
        post,
        wood,
        '#4d2b17',
        x + 0.104 * (j % 2 ? 1 : -1),
        0.296 + j * 0.039,
        0.894 - 0.04 * j,
        0.154,
        1.027,
        0.147,
        pi / 2 + (j % 2 ? 0.11 : -0.09),
      );
    }
    for (let j = -4; j <= 4; j++) box(iron, x + 0.16 * j, 0.365, 0.988, 0.022, 0.276, 0.041);
    for (const y of [0.272, 0.467]) box(iron, x, y, 1, 1.327, 0.026, 0.044);
    for (const s of [-1, 1]) {
      candle(x + s * 1.045, 1.442, 0.651, 0.349);
      candle(x + s * 0.862, 1.442, 0.764, 0.202);
    }
    stocking(x - 0.853, '#b21520');
    stocking(x - 0.477, '#225943');
    stocking(x + 0.952, '#b21520');
    wreath(x, 2.373, room ? 0.608 : 0.852);
  }

  const wallFace = new T.PlaneGeometry(1, 1, 18, 10);
  for (let i = 0; i < 4; i++) {
    wall.makeRotationY((-i * pi) / 2).multiply(new T.Matrix4().makeTranslation(0, 0, -radius));
    add(wallFace, room ? stone : panelling, room ? '#4e6354' : '#ba9380', 0, height / 2, 0, 12, height, 1);
    if (room) {
      box(trim, 0, 0.542, 0.024, 12, 1.083, 0.048);
      for (let j = -8; j <= 8; j++) box(trim, j * 0.702, 0.56, 0.066, 0.044, 0.903, 0.058);
      for (const y of [1.058, 4.926, 5.225, 5.347]) box(trim, 0, y, 0.079, 12, 0.104, 0.165);
    } else {
      for (const u of [-5.825, 5.825]) beam(walnut, u, height / 2, 0.165, height, 0.277, 0.33, pi / 2);
      for (const y of [4.521, 5.228]) beam(walnut, 0, y, 0.111, 12, 0.264, 0.273);
      if (i === 0) for (let j = -2; j <= 2; j++) beam('#8c6851', j * 2.17, 5.062, 6, 0.209, 0.34, 12);
    }
    box(trim, 0, 0.127, 0.078, 12, 0.254, 0.162);
    if (i === 0) {
      windowBay(-2.261, 3.817);
      fireplace(2.422);
      sofa(-2.291, 2.688, room ? '#7c4533' : '#8a4829');
      table(-4.476);
      bookcase(4.669, 1.445);
      if (!room) beam(walnut, 0.782, height / 2, 0.112, height, 0.231, 0.216, pi / 2);
    } else if (i === 2) {
      windowBay(1.72, 4.1);
      sofa(1.71, 2.937, room ? '#c49b66' : '#77332a');
      table(-0.597);
      bookcase(-3.241, 2.835);
      sconce(4.871, 2.176);
    } else {
      const s = i === 1 ? 1 : -1;
      windowBay(-s * 2.41, 3.48);
      picture(s * 2.481, 2.443, 1.931, 1.507);
      sofa(s * 2.443, 2.639, room ? '#806349' : '#2f5548');
      table(s * 0.465);
      sconce(s * 4.228, 2.23);
      sconce(s * 0.82, 2.23);
    }
  }

  for (const [mat, b] of batches) {
    const geom = new T.BufferGeometry();
    for (const name of ['position', 'normal', 'uv', 'color'])
      geom.setAttribute(name, new T.Float32BufferAttribute(b[name], name === 'uv' ? 2 : 3));
    geom.setIndex(b.index);
    const mesh = new T.Mesh(geom, mat);
    mesh.receiveShadow = mat === floor || mat === rug;
    group.add(mesh);
    materials.push(mat);
  }
  batches.clear();

  const key = new T.DirectionalLight('#ffda96');
  key.position.set(3.27, 5.08, 2.63);
  key.castShadow = !low;
  if (!low) {
    key.shadow.mapSize.set(1536, 1536);
    Object.assign(key.shadow.camera, { near: 0.15, far: 13, left: -4, right: 4, top: 4, bottom: -4 });
    key.shadow.normalBias = 0.009;
    key.shadow.bias = -0.00018;
  }
  const rim = new T.DirectionalLight('#a0cdff');
  rim.position.set(-3, 3.67, -4.99);
  const sky = new T.HemisphereLight('#ffe2bd', '#a06549');
  const hearth = new T.PointLight('#ff8f33', 1, 5.6, 2);
  hearth.position.set(2.422, 0.812, -4.736);
  group.add(sky, key, rim, hearth);

  return {
    group,
    update(time, day, fire, brightness) {
      clock.value = time;
      daylight.value = day === 2 ? 1 : -day;
      const sun = day === 2 ? 1 : day === 1 ? 0.08 : 0.43;
      sky.intensity = 0.21 + 0.48 * sun + 0.67 * brightness;
      key.intensity = 0.06 + 2.26 * brightness + 0.39 * sun;
      rim.intensity = 0.42 + 2.03 * sun;
      hearth.intensity = fire ? 4.31 + 0.26 * Math.sin(time * 15) + 0.387 * Math.cos(time * 8.72) : 0;
      flames.visible = fire;
      const glow = 0.32 + brightness * 0.8;
      lightPool.color.setScalar(glow);
      bulb.color.setScalar(glow);
      shadeCloth.color.setScalar(glow);
    },
    dispose() {
      scene.remove(group);
      for (const obj of group.children) if (obj.geometry) obj.geometry.dispose();
      key.shadow.dispose();
      for (const item of [...materials, ...textures]) item.dispose();
    },
  };
}
