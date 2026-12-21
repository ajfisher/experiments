'use strict';

// Intersect the reflected ray with the room, then look up that point from
// the probe. A low ornament reflects the carpet and the floor picks up the
// windows at grazing angles. Both use Three's roughness-filtered cubemap.
function roomReflections(shader) {
  shader.vertexShader =
    'varying vec3 vFitting;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
     vec4 fitting = vec4(transformed,1.);
     #ifdef USE_INSTANCING
       fitting = instanceMatrix * fitting;
     #endif
     vFitting = (modelMatrix * fitting).xyz;`,
    );
  const environment = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
    'vec4 envMapColor = textureCubeUV( envMap, reflectVec, roughness );',
    `vec3 wall = mix(vec3(-6.,0.,-6.), vec3(6.,5.4,6.), step(vec3(0.),reflectVec));
     vec3 hit = abs(wall - vFitting) / max(abs(reflectVec), vec3(.0001));
     vec3 roomPoint = vFitting + min(hit.x,min(hit.y,hit.z)) * reflectVec;
     vec3 probeRay = normalize(roomPoint - vec3(0.,1.57,0.));
     vec4 envMapColor = textureCubeUV(envMap,probeRay,roughness);
     #ifdef FIR_GLASS
       // Suppress sky reflections where the ray enters the tree.
       vec3 outward = normalize(vec3(vFitting.x, .38 * length(vFitting.xz) + .001, vFitting.z));
       float exposure = smoothstep(-.48,.1,dot(reflectVec,outward));
       envMapColor.rgb *= mix(vec3(.12,.23,.145),vec3(1.),exposure);
     #endif`,
  );
  shader.fragmentShader =
    'varying vec3 vFitting;\n' +
    shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>', environment);
}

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
  function surface(id, w, h) {
    const image = document.getElementById(id);
    return paint(w, h, (c) => c.drawImage(image, 0, 0, w, h));
  }

  // Kerman-inspired rosettes with a faded wool nap, minor borders and a
  // central medallion. All the rings share a pile direction.
  function carpet(c, w) {
    c.translate(w / 2, w / 2);
    c.scale(w / 1024, w / 1024);
    const madder = room ? '#324f53' : '#823632';
    const ink = '#1e2a37',
      moss = '#66816e',
      gold = '#bf8c4e',
      cream = '#dbc498',
      rust = '#ab5240';
    function ellipse(x, y, a, b, fill, rotation = 0) {
      c.fillStyle = fill;
      c.beginPath();
      c.ellipse(x, y, a, b, rotation, 0, tau);
      c.fill();
    }
    function repeat(n, r, draw) {
      for (let j = 0; j < n; j++) {
        c.save();
        c.rotate((j * tau) / n);
        c.translate(r, 0);
        draw(j);
        c.restore();
      }
    }
    for (const [r, fill] of [
      [512, ink],
      [509, cream],
      [504, rust],
      [500, ink],
      [483, gold],
      [479, cream],
      [474, ink],
      [401, cream],
      [396, madder],
      [379, gold],
      [375, ink],
      [368, madder],
      [206, ink],
      [186, gold],
      [180, ink],
    ])
      ellipse(0, 0, r, r, fill);
    for (const r of [491, 387]) {
      repeat(124, r, (j) => {
        ellipse(0, 0, 3, 12, j % 2 ? moss : cream, j % 2 ? 0.42 : -0.42);
        ellipse(0, 0, 3, 3, rust);
      });
    }
    function flower(size, petals, centre) {
      repeat(8, size * 0.57, () => {
        ellipse(0, 0, size * 0.47, size * 0.225, petals);
        ellipse(-size * 0.1, 0, size * 0.25, size * 0.1, centre);
      });
      ellipse(0, 0, size * 0.38, size * 0.38, centre);
      ellipse(0, 0, size * 0.21, size * 0.21, gold);
    }
    repeat(40, 437, (j) => {
      flower(j % 2 ? 17 : 27, j % 2 ? rust : cream, j % 2 ? cream : madder);
      for (const sign of [-1, 1]) {
        ellipse(sign * 21, 30, 5, 13, moss, sign * 0.79);
        ellipse(sign * 9, 35, 3, 6, gold, -sign * 0.62);
      }
    });
    repeat(16, 286, (j) => {
      for (const sign of [-1, 1]) {
        c.beginPath();
        c.moveTo(-113, sign * 16);
        c.bezierCurveTo(-33, sign * 99, 22, sign * 17, 78, 0);
        c.strokeStyle = cream;
        c.lineWidth = 4;
        c.stroke();
        for (let n = -2; n <= 2; n++)
          ellipse(n * 24, sign * (37 - n * 8), 16, 5, n % 2 ? moss : gold, sign * 0.6);
      }
      ellipse(-21, 0, 63, 30, ink);
      flower(28, j % 2 ? cream : rust, moss);
      c.translate(51, 0);
      flower(19, gold, ink);
    });
    repeat(24, 175, () => flower(18, rust, cream));
    flower(150, gold, madder);
    const pile = c.getImageData(0, 0, w, w);
    for (let y = 0; y < w; y++) {
      const weft = 0.88 + random() * 0.22 + (y % 2) * 0.08;
      for (let x = 0; x < w; x++) {
        const offset = (y * w + x) * 4;
        const tint = weft + (random() - 0.5) * 0.38;
        for (let k = offset; k < offset + 3; k++) pile.data[k] *= tint;
      }
    }
    c.putImageData(pile, 0, 0);
  }

  // Wrap the panorama continuously across all window bays.
  const skyMap = surface('snow', low ? 1536 : 3072, low ? 768 : 1536);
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
    defines: { HORIZON: room ? 0.716 : 0.485 },
    uniforms: { clock, daylight, vista: { value: skyMap }, snow: { value: snow } },
    vertexShader: `
      varying vec2 glass;
      varying vec3 ray;
      void main() {
        glass = uv;
        ray = position - cameraPosition;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 glass;
      varying vec3 ray;
      uniform sampler2D vista, snow;
      uniform float clock, daylight;
      void main() {
        // One continuous equirectangular view, including around the back of the tree.
        vec3 dir = normalize(ray);
        vec2 p = vec2(HORIZON + atan(dir.x, -dir.z) / 6.2831853, .480 + asin(dir.y) * .40);
        vec3 view = texture2D(vista, p).rgb;
        vec3 col = view * vec3(.41,.67,1.07) + vec3(.008,.017,.041);
        col = mix(col, col * vec3(.092,.135,.22), max(-daylight,0.));
        col = mix(col, view * 1.57 + vec3(.060,.076,.092), max(daylight,0.));
        float flakes = texture2D(snow, glass * 1.6 + vec2(.029,.083) * clock).a;
        flakes += texture2D(snow, glass + vec2(.013*sin(clock),.079*clock)).a;
        vec2 edge = min(glass, 1. - glass);
        float glare = 1. - smoothstep(.0,.30,abs(glass.x - .56*glass.y - .24 + dir.x*.21));
        col += vec3(.21,.42,.74) * (.07 * exp(-24.*min(edge.x,edge.y)) + .034*glare);
        col += flakes * (.13 + daylight * .08);
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const oak = document.getElementById('wood');
  const woodMap = paint(1024, 128, (c) => {
    // Isolate a board so narrow mouldings don't show seams.
    c.translate(0, 128);
    c.rotate(-pi / 2);
    c.drawImage(oak, 14, 0, 66, 1024, 0, 0, 128, 1024);
  });
  const boards = paint(1024, 1024, (c) => {
    c.translate(0, 1024);
    c.rotate(-pi / 2);
    c.drawImage(oak, 0, 0);
  });
  const floorMap = surface('wood', 1024, 1024);
  floorMap.repeat.set(6.4, 6.4);
  boards.repeat.set(2.45, 1.8);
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
    roughness: low ? 0.65 : 0.38,
    envMapIntensity: low ? 0.11 : 0.83,
  });
  if (!low) floor.onBeforeCompile = roomReflections;
  const rug = matte({ map: rugMap });
  const brass = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.72 });
  const plaster = matte({ map: stoneMap });
  const wallpaper = matte({
    map: paint(256, 256, (c, w) => {
      c.fillStyle = '#adbfb4';
      c.fillRect(0, 0, w, w);
      c.fillStyle = '#6f847e';
      for (const x of [6, 11, 126, 131, 245, 250]) c.fillRect(x, 0, 2, w);
      for (const [x, y] of [
        [65, 60],
        [65, 188],
        [192, -4],
        [192, 124],
        [192, 252],
      ]) {
        for (const s of [-1, 1]) {
          c.save();
          c.translate(x, y);
          c.scale(s, 1);
          c.beginPath();
          c.moveTo(0, -50);
          c.bezierCurveTo(36, -13, -21, 6, 24, 35);
          c.bezierCurveTo(-18, 24, 6, 10, 0, -50);
          c.fill();
          c.beginPath();
          c.moveTo(0, 16);
          c.bezierCurveTo(19, -21, 51, -12, 35, 7);
          c.bezierCurveTo(38, -2, 12, -1, 0, 16);
          c.fill();
          c.restore();
        }
      }
    }),
  });
  wallpaper.map.repeat.set(21, 9.45);
  const velvet = matte({
    side: T.DoubleSide,
    map: paint(256, 256, (c, w) => {
      const tex = c.createImageData(w, w);
      for (let y = 0; y < w; y++) {
        const nap = 224 + 11 * Math.sin(y * 4) + random() * 14;
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const stripe = 16 * Math.sin(((x + (y % 16 < 8 ? y : -y)) * pi) / 4);
          tex.data[i] = tex.data[i + 1] = tex.data[i + 2] = nap + stripe - random() * 39;
          tex.data[i + 3] = 255;
        }
      }
      c.putImageData(tex, 0, 0);
    }),
  });
  const tartan = matte({
    side: T.DoubleSide,
    map: paint(256, 256, (c, w) => {
      c.fillStyle = '#ad483b';
      c.fillRect(0, 0, w, w);
      for (let axis = 0; axis < 2; axis++) {
        for (let i = 0; i < w; i += 64) {
          c.fillStyle = '#102f28cb';
          c.fillRect(i, 0, 30, w);
          c.fillStyle = '#dfb86c';
          c.fillRect(i + 15, 0, 2, w);
          c.fillStyle = '#d8be9f';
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
  const lightPool = emit({
    transparent: true,
    depthWrite: false,
    map: vignette,
    blending: T.AdditiveBlending,
  });
  const shadow = emit({ transparent: true, depthWrite: false, map: vignette, opacity: 0.86 });
  const warm = '#fff2c5',
    gold = '#e8a74c',
    iron = '#241b18',
    walnut = '#98654a';
  const trim = room ? '#bda885' : '#613c2a',
    cloth = room ? '#893139' : '#2b5541';

  const cube = new T.BoxGeometry(),
    plane = new T.PlaneGeometry(),
    ball = new T.SphereGeometry(1, 10, 7);
  const post = new T.CylinderGeometry(0.5, 0.5, 1, 12);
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
        shade = Math.max(0.13, 1 - 0.39 * Math.max(0, side - 3.72));
        if (mat === floor) shade *= 1 - 0.285 * Math.max(0, Math.abs(v.x) - 3, Math.abs(v.z) - 3);
        else if (mat !== rug) shade *= Math.min(1, 0.38 + v.y * 0.69, 0.23 + (height - v.y) * 0.48);
        if (a.ambient) shade *= a.ambient.getX(i);
      }
      if (mat === granite) {
        shade *=
          1 - 2.8 * Math.max(0, Math.abs(a.position.getX(i)) - 0.36, Math.abs(a.position.getY(i)) - 0.36);
        if (shape === block) shade *= 0.28 + 0.72 * Math.max(0, a.normal.getZ(i));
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

  // Darken indirect light at the perimeter, including the specular lobe on
  // the boards. This avoids a second render pass or lights per fitting.
  const perimeter = emit({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetUnits: -2,
    map: paint(256, 256, (c, w) => {
      for (let side = 0; side < 4; side++) {
        const shade = c.createLinearGradient(0, 0, 0, w * 0.265);
        shade.addColorStop(0, '#140908ee');
        shade.addColorStop(0.14, '#12090896');
        shade.addColorStop(0.51, '#16090740');
        shade.addColorStop(1, '#190f0900');
        c.fillStyle = shade;
        c.fillRect(0, 0, w, w);
        c.translate(w, 0);
        c.rotate(pi / 2);
      }
    }),
  });
  add(new T.PlaneGeometry(1, 1, 32, 32), floor, '#e3c29e', 0, 0, 0, 12, 12, 1, 0, -pi / 2);
  add(plane, perimeter, 0xffffff, 0, 0.001, 0, 12, 12, 1, 0, -pi / 2);
  add(new T.CircleGeometry(1, 96), rug, 0xffffff, 0, 0.002, 0, 1.75, 1.75, 1, 0, -pi / 2);
  add(plane, shadow, '#120802', 0, 0.001, 0, 4.67, 4.67, 1, 0, -pi / 2);
  add(
    new T.PlaneGeometry(1, 1, 8, 8),
    room ? plaster : panelling,
    room ? '#e8d8be' : '#b28c71',
    0,
    height,
    0,
    12,
    12,
    1,
    0,
    pi / 2,
  );

  // A loop of cord draws the velvet folds together. Dimming the inside of
  // each pleat preserves the depth on the sides facing away from the key.
  const ring = new T.TorusGeometry(0.044, 0.007, 4, 10);
  function curtain(x, y, width, h, sign) {
    const folds = new T.PlaneGeometry(1, 1, low ? 36 : 60, 19);
    const points = folds.attributes.position;
    const shade = [];
    for (let i = 0; i < points.count; i++) {
      const u = points.getX(i),
        v = points.getY(i);
      const gather = Math.exp(-(((v + 0.15) * 5.4) ** 2));
      const s = Math.sin(39 * u + 0.67 * Math.sin(5 * v) + u * v);
      const wave = 0.081 * s + 0.025 * Math.cos(78 * u - 2 * v);
      const flare = 1 + Math.max(0, -0.28 - v) * 0.68;
      shade.push(0.38 + 0.74 * (s + 1) * 0.5 - 0.16 * gather);
      points.setXYZ(
        i,
        u * flare * (1 - 0.52 * gather) + sign * (0.28 * gather - 0.125),
        v - 0.006 * s - 0.013 * (1 - v) * Math.abs(u),
        wave * (1 - 0.52 * gather),
      );
      folds.attributes.uv.setY(i, v * 4.2);
    }
    folds.setAttribute('ambient', new T.Float32BufferAttribute(shade, 1));
    folds.computeVertexNormals();
    add(folds, velvet, cloth, x, y, 0.41, width, h, 1);
    const tie = x + sign * width * 0.154;
    const level = y - 0.15 * h;
    add(cushion, velvet, '#9a702e', tie, level, 0.413, width * 0.6, 0.087, 0.146);
    for (const offset of [-1, 1])
      add(cushion, brass, gold, tie, level + offset * 0.029, 0.418, width * 0.6, 0.013, 0.151);
    const knot = tie - sign * 0.121;
    add(ball, brass, gold, knot, level, 0.504, 0.039, 0.036, 0.033);
    gilt(knot, level - 0.073, 0.497, 0.011, 0.146, 0.012);
    add(
      new T.CylinderGeometry(0.014, 0.052, 0.142, 8),
      velvet,
      '#e3b157',
      knot,
      level - 0.178,
      0.495,
      1,
      1,
      1,
    );
    for (let i = 0; i <= 6; i++)
      add(ring, brass, gold, x + width * (i / 6 - 0.5 - sign * 0.125), 4.209, 0.403, 1, 1, 1, 0, 0, pi / 2);
    contact(x, 0.32, 1.91, 0.99);
    recess(x, y, width * 2.7, h * 1.68);
  }

  function casement(x, width, side) {
    const sill = 0.79,
      h = room ? 3.24 : 3.1,
      top = sill + h,
      y = sill + h / 2;
    const frame = room ? '#b4a58c' : '#50352b';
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
      const px = x - width / 2 + (width * i) / panes;
      box(
        room ? '#d4bd94' : '#916546',
        px,
        sill + w / 2,
        trim ? 0.202 : 0.125,
        trim ? 0.062 : 0.017,
        w,
        0.019,
      );
      if (i === 1 || i === panes - 1) {
        gilt(px, sill + w * 0.29, 0.148, 0.041, 0.082, 0.026);
        gilt(px, sill + w * 0.29, 0.189, 0.024, 0.149, 0.033);
      }
    }
    for (let j = 1; j <= 3; j++)
      box(frame, x, sill + (w * j) / 3, 0.1, width + 0.04, j === 3 ? 0.117 : 0.044, 0.103);
    box(frame, x, sill, 0.14, width + 0.34, 0.114, 0.298);
    box(trim, x, sill - 0.095, 0.11, width + 0.2, 0.078, 0.207);
    box(trim, x, sill + 0.045, 0.176, width + 0.36, 0.038, 0.331);
    box('#574637', x, sill - 0.069, 0.159, width + 0.313, 0.018, 0.181);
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
    rod(x, 4.21, 0.403, width + 1.56, 0.047);
    for (const s of [-1, 1]) curtain(x + s * (width / 2 + 0.22), 2.14, 1.014, 4.086, s);
    if (room) {
      const drape = new T.PlaneGeometry(1, 1, 72, 9);
      const p = drape.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i),
          v = 0.5 - p.getY(i);
        const droop = Math.abs(Math.cos(3 * pi * u));
        const wave = Math.sin(v * 17 + 1.3 * droop);
        p.setXYZ(i, u, -(0.099 + droop * 0.233) * v, wave * 0.028);
      }
      drape.computeVertexNormals();
      add(drape, velvet, cloth, x, 4.2, 0.539, width + 0.46, 1, 1);
    }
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
    const covers = ['#633532', '#35443e', '#7c5c40', '#343942', '#4d271c', '#392726', '#907546'];
    contact(x, 0.25, width * 1.84, 1.84);
    recess(x, h / 2, width * 1.96, h * 1.7);
    box('#301f1a', x, h / 2, 0.085, width, h, 0.17);
    for (const s of [-1, 1]) shelf(finish, x + (s * width) / 2, h / 2, 0.27, 0.083, h, 0.55);
    for (let i = 0; i <= 6; i++) {
      const y = 0.19 + (i * (h - 0.19)) / 6;
      shelf(finish, x, y, 0.29, width, 0.063, 0.58);
      if (i === 6) break;
      const end = i === 2 || i === 4 ? 0.479 : 0.16;
      for (let u = 0.066; u < width - end;) {
        const w = 0.047 + random() * 0.073,
          z = 0.4 + random() * 0.095;
        const tall = ((h - 0.19) / 6) * (0.48 + random() * 0.35);
        const middle = x + u - width / 2 + w / 2;
        box(
          covers[Math.floor(random() * covers.length)],
          middle,
          y + 0.03 + tall / 2,
          z - 0.12,
          w,
          tall,
          0.24,
        );
        if (!low) {
          gilt(middle, y + 0.069, z + 0.003, w, 0.009, 0.01);
          gilt(middle, y + tall - 0.015, z + 0.003, w, 0.015, 0.01);
        }
        u += w + 0.005;
      }
      if (end > 0.2) {
        for (let j = 0; j < 4; j++) {
          const u = x + width / 2 - 0.241 + random() * 0.03;
          box(covers[i + (j % 2)], u, y + 0.051 + j * 0.043, 0.342, 0.291, 0.042, 0.264);
          box('#b99873', u, y + 0.051 + j * 0.043, 0.473, 0.275, 0.031, 0.012);
        }
      }
      shelf(finish, x, y - 0.048, 0.538, width, 0.038, 0.058);
      add(plane, shadow, '#0a0704', x, y - 0.028, 0.514, width * 2.64, 0.392, 1);
    }
    shelf(finish, x, 0.102, 0.276, width + 0.13, 0.19, 0.58);
    shelf(finish, x, h + 0.06, 0.292, width + 0.22, 0.112, 0.615);
    shelf(finish, x, h + 0.121, 0.302, width + 0.281, 0.036, 0.651);
    for (const s of [-1, 1]) gilt(x + (s * width) / 2, h / 2, 0.548, 0.012, h, 0.012);
  }
  const turned = (profile) =>
    new T.LatheGeometry(
      profile.map(([r, y]) => new T.Vector2(r, y)),
      low ? 10 : 16,
    );
  const foot = turned([
    [0.04, 0],
    [0.061, 0.02],
    [0.05, 0.056],
    [0.034, 0.075],
    [0.068, 0.107],
    [0.077, 0.169],
    [0.06, 0.198],
    [0.081, 0.256],
  ]);
  const padded = new T.BoxGeometry(1, 1, 1, low ? 8 : 16, low ? 8 : 16, 2);
  const pads = padded.attributes.position;
  const fabricShade = [];
  for (let i = 0; i < pads.count; i++) {
    const u = pads.getX(i),
      v = pads.getY(i);
    const seam = Math.min(0.5 - Math.abs(u), 0.5 - Math.abs(v));
    const dent = Math.exp(-122 * ((Math.abs(u) - 0.25) ** 2 + (v - 0.125) ** 2));
    const z = pads.getZ(i) * (1.206 - 0.48 * Math.exp(-25 * seam) - 0.36 * dent);
    pads.setXYZ(i, u * (1 - 0.016 * v ** 4 * 64), v * (1 - 0.025 * u ** 4 * 64), z);
    fabricShade.push(1 - 0.43 * dent - 0.303 * Math.exp(-18 * seam));
  }
  padded.setAttribute('ambient', new T.Float32BufferAttribute(fabricShade, 1));
  padded.computeVertexNormals();
  function sofa(x, width, fabric) {
    const seat = (color, ...args) => add(cushion, velvet, color, ...args);
    contact(x, 0.75, width * 1.66, 2.15);
    contact(x, 1.02, width * 1.36, 1.194);
    for (const s of [-1, 1]) {
      for (const z of [0.39, 1.08]) add(foot, wood, walnut, x + s * (width / 2 - 0.19), 0, z, 1, 1, 1);
      contact(x + s * (width / 2 - 0.19), 1.08, 0.59, 0.615);
      const u = x + s * (width / 2 - 0.109);
      seat(fabric, u, 0.523, 0.73, 0.25, 0.4, 0.95);
      add(post, velvet, fabric, u, 0.693, 0.73, 0.303, 0.95, 0.303, 0, pi / 2);
      add(ring, velvet, fabric, u, 0.693, 1.218, 2.78, 2.78, 1);
      add(ball, brass, gold, u, 0.693, 1.223, 0.017, 0.017, 0.009);
    }
    seat(fabric, x, 0.32, 0.7, width, 0.2, 0.97);
    beam('#b18c6f', x, 0.231, 0.719, width - 0.079, 0.077, 0.88);
    if (!low)
      for (let n = 0; n <= 26; n++)
        add(ball, brass, gold, x + (n / 26 - 0.5) * (width - 0.235), 0.309, 1.186, 0.009, 0.009, 0.009);
    const count = width > 2.2 ? 3 : 2;
    const w = (width - 0.48) / count;
    for (let i = 0; i < count; i++) {
      const u = x + (i + 0.5 - count / 2) * w;
      seat(fabric, u, 0.49, 0.844, w - 0.005, 0.17, 0.742);
      add(padded, velvet, fabric, u, 0.716, 0.371, w, 0.768, 0.247, 0, -0.16);
      for (const s of [-1, 1]) add(ball, velvet, fabric, u + s * w * 0.25, 0.829, 0.464, 0.018, 0.018, 0.015);
    }
    for (const s of [-1, 1]) {
      const u = x + s * (width / 2 - 0.444);
      if (s < 0) add(padded, velvet, cloth, u, 0.748, 0.685, 0.39, 0.433, 0.182, 0.42, -0.36);
      else add(cushion, tartan, '#dbb491', u, 0.748, 0.685, 0.43, 0.43, 0.172, -0.42, -0.36);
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
  const pedestal = turned([
    [0.24, 0.002],
    [0.261, 0.036],
    [0.241, 0.067],
    [0.2, 0.093],
    [0.142, 0.12],
    [0.071, 0.157],
    [0.132, 0.24],
    [0.106, 0.31],
    [0.072, 0.358],
    [0.073, 0.452],
    [0.128, 0.481],
    [0.185, 0.521],
    [0.321, 0.559],
  ]);
  const vase = turned([
    [0.087, 0],
    [0.118, 0.06],
    [0.144, 0.146],
    [0.141, 0.199],
    [0.116, 0.23],
    [0.051, 0.27],
    [0.044, 0.305],
    [0.053, 0.32],
  ]);
  function table(x) {
    contact(x, 0.754, 1.91, 1.97);
    contact(x, 0.754, 0.85, 0.84);
    add(pedestal, wood, '#c59469', x, 0, 0.75, 1, 1, 1);
    add(post, wood, '#c39a77', x, 0.59, 0.75, 0.807, 0.093, 0.807);
    add(post, wood, walnut, x, 0.578, 0.75, 0.831, 0.026, 0.831);
    add(post, brass, gold, x, 0.665, 0.693, 0.241, 0.057, 0.241);
    add(vase, plaster, '#ecd2a6', x, 0.698, 0.693, 1, 1, 1);
    for (const [y, r] of [
      [0.713, 0.217],
      [0.811, 0.289],
      [0.841, 0.294],
      [1.006, 0.104],
    ])
      add(post, brass, gold, x, y, 0.693, r, 0.015, r);
    add(post, brass, gold, x, 1.049, 0.693, 0.042, 0.124, 0.042);
    add(new T.CylinderGeometry(0.134, 0.283, 0.336, 24), shadeCloth, 0xffffff, x, 1.24, 0.693, 1, 1, 1);
    add(ball, brass, gold, x, 1.441, 0.693, 0.026, 0.042, 0.026);
    for (const [y, r] of [
      [1.077, 0.571],
      [1.401, 0.281],
    ])
      add(post, brass, gold, x, y, 0.693, r, 0.013, r);
    for (let i = 0; i < 2; i++) {
      box(i ? '#774735' : '#213227', x + i * 0.042, 0.655 + i * 0.04, 0.974, 0.249, 0.039, 0.154);
      box('#bc9d69', x + i * 0.042, 0.655 + i * 0.04, 1.051, 0.237, 0.026, 0.006);
    }
    glow('#ac5c24', x, 1.25, 1.03, 1.19);
    add(plane, lightPool, '#9a4f1a', x, 1.176, 0.182, 2.263, 3.03, 1);
    add(plane, lightPool, '#632d0e', x, 0.003, 0.951, 2.89, 2.311, 1, 0, -pi / 2);
  }

  // The glass bows out from a thick surround. Faint reflected window panes
  // stay visible with the set switched off, above a row of tape sleeves.
  function television(x) {
    const veneer = '#dab08b';
    contact(x, 0.57, 4.15, 2.19);
    contact(x, 0.87, 3.39, 0.97);
    recess(x, 0.84, 4.19, 3.68);
    beam(walnut, x, 0.092, 0.573, 2.361, 0.159, 0.78);
    box('#180f0c', x, 0.398, 0.437, 2.258, 0.439, 0.42);
    for (const s of [-1, 1]) {
      const u = x + s * 0.793;
      beam(veneer, u, 0.389, 0.569, 0.693, 0.434, 0.786);
      beam('#aa8668', u, 0.389, 0.954, 0.595, 0.344, 0.052);
      add(ball, brass, gold, u - s * 0.229, 0.407, 0.994, 0.027, 0.027, 0.027);
    }
    for (const y of [0.392, 0.623]) beam(veneer, x, y, 0.569, 2.351, 0.058, 0.821);
    for (let j = 0; j < 24; j++) {
      const left = x - 0.415 + j * 0.036;
      box(j % 5 === 1 ? '#5b3933' : '#1e1a19', left, 0.265, 0.787, 0.033, 0.184, 0.285);
      box(j % 3 ? '#c4b8a2' : '#8a735b', left, 0.25, 0.931, 0.026, 0.121, 0.007);
    }
    box('#2e2b2d', x, 0.473, 0.775, 0.705, 0.105, 0.353);
    box('#0a0b0c', x - 0.117, 0.478, 0.955, 0.353, 0.062, 0.011);
    for (let j = 0; j < 6; j++) box('#655f56', x + j * 0.034 + 0.094, 0.448, 0.964, 0.027, 0.013, 0.014);
    add(cube, bulb, '#329e73', x + 0.179, 0.485, 0.963, 0.069, 0.013, 0.003);
    box('#282526', x, 1.064, 0.58, 1.23, 0.812, 0.681);
    box('#101115', x, 1.082, 0.917, 1.016, 0.718, 0.063);
    const glass = new T.MeshStandardMaterial({
      color: '#282c2b',
      roughness: 0.18,
      metalness: 0.28,
      envMapIntensity: 0.58,
    });
    add(cushion, glass, 0xffffff, x, 1.082, 0.949, 0.94, 0.668, 0.134);
    for (const s of [-1, 1]) {
      for (let j = 0; j < 18; j++) box('#100f0f', x + s * 0.56, 0.934 + j * 0.019, 0.923, 0.066, 0.01, 0.009);
    }
    add(cube, bulb, '#dd4429', x + 0.407, 0.696, 0.925, 0.022, 0.009, 0.007);
    for (let j = 0; j < 5; j++) box('#494549', x - 0.394 + j * 0.042, 0.697, 0.93, 0.034, 0.023, 0.03);
    for (let j = 0; j < 4; j++) {
      box(
        j % 2 ? '#53585b' : '#c7b794',
        x + 0.818 + j * 0.019,
        0.673 + j * 0.044,
        0.717,
        0.287,
        0.042,
        0.169,
      );
    }
  }
  const art = matte({
    map: paint(512, 384, (c) => {
      c.drawImage(document.getElementById('snow'), 1130, 470, 1190, 756, 0, 0, 512, 384);
    }),
  });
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
  // The fissures stay fixed to the grain. Only the heat under the bark moves.
  const embers = new T.ShaderMaterial({
    uniforms: { clock, field: { value: noise }, burning: { value: 0 } },
    vertexShader: `
      varying vec2 bark;
      varying float facing;
      void main() {
        bark = uv.yx + position.zy * .17;
        facing = normal.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 bark;
      varying float facing;
      uniform sampler2D field;
      uniform float clock, burning;
      float grain(vec2 p) {
        return texture2D(field, p / 128.).r;
      }
      void main() {
        vec2 p = bark * vec2(13.,22.);
        float ash = grain(p * vec2(3.,8.)) * .6 + grain(p * vec2(9.,17.)) * .4;
        float shell = grain(p) + .24 * grain(p*2.) + .18 * ash;
        float fissure = 1. - smoothstep(.008,.061,abs(shell-.7));
        float coals = grain(p * .48 + vec2(0., clock * .16));
        float heat = smoothstep(.27,.95,coals + .12*facing + .19*ash);
        float red = burning * (heat * (.09 + fissure) + .12 * max(facing,0.));
        vec3 colour = vec3(.043,.029,.021) * (.1 + ash * ash) * (.7 + .6*facing);
        colour += vec3(1.22,.054,.004) * red * red;
        colour += vec3(.4,.49,.045) * pow(red,6.);
        gl_FragColor = vec4(colour,1.);
        #include <colorspace_fragment>
      }`,
  });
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
        float curl = .69 * wind(uv) + .42 * wind(2.2*uv) + .28 * wind(4.6*uv) + .12 * wind(11.*uv);
        float side = 1. - smoothstep(.24, .5, abs(x));
        float heat = (.51 + .83*curl) * side - y;
        vec3 col = vec3(1.59,.21,.002) * smoothstep(-.108,.076,heat);
        col += vec3(1.,.78,.21) * smoothstep(.04,.31,heat);
        col += vec3(.53,.038,.003) * max(0.,1. - 1.05*y) * side * side;
        col *= smoothstep(0.,.1,y) * (1. - smoothstep(.73,.99,y));
        gl_FragColor = vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
  const needles = matte({
    side: T.DoubleSide,
    alphaTest: 0.37,
    map: paint(128, 256, (c) => {
      c.fillStyle = '#72583a';
      c.fillRect(62, 34, 4, 222);
      for (let i = 0; i < 126; i++) {
        const tip = i / 126;
        const sign = i % 2 ? 1 : -1;
        const y = 247 - 201 * tip;
        c.strokeStyle = ['#8f9b52', '#3b6846', '#205537', '#548459'][i % 4];
        c.lineWidth = 2 + random() * 3;
        c.beginPath();
        c.moveTo(64, y);
        c.quadraticCurveTo(
          64 + sign * 11,
          y - 18,
          64 + sign * (31 + random() * 29) * (1 - tip ** 3),
          y - 16 - random() * 28,
        );
        c.stroke();
      }
    }),
  });
  function garland(x) {
    const count = low ? 92 : 197;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const u = x + (t - 0.5) * 2.61;
      const y = 1.463 - 0.13 * Math.abs(Math.sin(t * pi * 3));
      const a = (t > 0.5 ? -1 : 1) * (1.07 + 1.65 * random());
      add(
        plane,
        needles,
        i % 3 ? '#e6dbb6' : '#a0a074',
        u,
        y + random() * 0.071,
        1.018 + random() * 0.064,
        0.132,
        0.237 + random() * 0.12,
        1,
        a,
        random() - 0.5,
      );
      if (i % (low ? 9 : 19) === 0) {
        for (let j = 0; j < 3; j++)
          add(ball, brass, '#a32519', u + j * 0.029, y + (j % 2) * 0.04, 1.128, 0.023, 0.021, 0.023);
      }
      if (i % (low ? 6 : 13) === 3) {
        add(ball, bulb, warm, u, y + 0.053, 1.12, 0.012, 0.016, 0.012);
        glow('#d67c34', u, y + 0.053, 1.135, 0.208);
      }
    }
  }
  function wreath(x, y, z) {
    add(plane, shadow, '#180b04', x, y - 0.083, z - 0.059, 2.09, 2.09, 1);
    add(new T.TorusGeometry(0.453, 0.088, 8, 36), stone, '#163320', x, y, z, 1, 1, 1);
    for (let j = 0; j < (low ? 112 : 234); j++) {
      const angle = random() * tau;
      const r = 0.372 + random() * 0.161;
      add(
        plane,
        needles,
        j % 2 ? '#eee4d7' : '#bec398',
        x + Math.cos(angle) * r,
        y + Math.sin(angle) * r,
        z + 0.035 + random() * 0.091,
        0.133,
        0.233 + random() * 0.066,
        1,
        angle + random() * 1.93 - 1.1,
        random() * 0.64,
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
    const red = '#af3027';
    for (const s of [-1, 1]) {
      add(cushion, velvet, red, x + s * 0.117, y - 0.456, z + 0.195, 0.22, 0.166, 0.114, s * 0.32);
      const ribbon = new T.PlaneGeometry(1, 1, 4, 12);
      const p = ribbon.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i),
          v = p.getY(i) - 0.5;
        p.setXYZ(
          i,
          u * 0.099 + s * v * -0.174,
          v * 0.358 + Math.abs(u) * v ** 6 * -0.093,
          0.027 * Math.sin(v * 9 + u * 2.1),
        );
      }
      ribbon.computeVertexNormals();
      add(ribbon, velvet, red, x, y - 0.445, z + 0.187, 1, 1, 1);
    }
    add(ball, velvet, red, x, y - 0.466, z + 0.228, 0.075, 0.08, 0.061);
  }
  function candle(x, y, z, h) {
    add(post, brass, gold, x, y + 0.034, z, 0.134, 0.06, 0.134);
    add(post, stone, '#fff5ca', x, y + 0.05 + h / 2, z, 0.09, h, 0.09);
    add(ball, bulb, warm, x, y + 0.1 + h, z, 0.017, 0.05, 0.017);
    glow('#ff9940', x, y + 0.1 + h, z + 0.038, 0.54);
  }
  const knitted = matte({
    side: T.DoubleSide,
    map: paint(512, 512, (c, w) => {
      for (let row = 0; row < 2; row++) {
        c.save();
        c.translate(0, row * 256);
        c.fillStyle = row ? '#245641' : '#922132';
        c.fillRect(0, 0, w, 256);
        c.lineWidth = 3;
        c.strokeStyle = '#e8d4b5';
        for (const y of [66, 82]) {
          c.beginPath();
          for (let i = 0; i <= 64; i++) c.lineTo(i * 8, y + (i % 2 ? 6 : 0));
          c.stroke();
        }
        for (let i = 0; i < 6; i++) {
          c.save();
          c.translate((0.25 + (i - 1) / 6) * w, 121);
          for (let j = 0; j < 8; j++) {
            c.fillStyle = '#ecd7b5';
            c.fillRect(-1.6, 0, 3.2, 21);
            c.rotate(pi / 4);
          }
          c.restore();
        }
        for (let i = 0; i < 5000; i++) {
          c.fillStyle = i % 2 ? '#f4e1b121' : '#0f080c28';
          c.fillRect(random() * w, random() * 254, 2, 2);
        }
        c.restore();
      }
    }),
  });
  function stocking(x, angle, length, green = false) {
    // Knit around a shaped tube which bulges at the heel and gathers into
    // diagonal folds below the cuff. The embroidery follows the same folds.
    const sock = new T.PlaneGeometry(1, 1, 24, 28);
    const p = sock.attributes.position,
      uv = sock.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const a = uv.getX(i) * tau,
        t = 1 - uv.getY(i);
      const toe = Math.exp(-(((t - 0.829) / 0.148) ** 2));
      const heel = Math.exp(-(((t - 0.728) / 0.128) ** 2));
      const taper = Math.sqrt(Math.min(1, (1 - t) * 8));
      const fold = Math.sin(32 * t + Math.cos(a) * 1.6 + x);
      const width = 0.099 + 0.051 * toe + 0.023 * heel + 0.006 * fold;
      const u = -0.008 * t - 0.096 * toe - Math.max(0, t - 0.85) * 0.84;
      p.setXYZ(
        i,
        u - Math.cos(a) * width * taper,
        -t * length - 0.009 * Math.cos(a + 5 * t),
        0.039 + Math.sin(a) * (0.058 + 0.012 * fold) * taper,
      );
      uv.setY(i, (green ? 0.5 : 1) - t * 0.5);
    }
    sock.computeVertexNormals();
    add(sock, knitted, 0xffffff, x, 1.231, 1.034, 1, 1, 1, angle);
    add(cushion, velvet, '#ead8b7', x, 1.197, 1.088, 0.257, 0.128, 0.136, angle);
    add(ring, brass, gold, x + 0.063, 1.273, 1.044, 0.529, 1.615, 0.882);
  }
  function fireplace(x) {
    const stonework = ['#807e7c', '#76716e', '#847d76', '#9b9691', '#696668'];
    const mantel = room ? '#c6af8b' : '#d3a278';
    recess(x, 2.62, 4.66, 11);
    box('#392c24', x, 2.71, 0.217, 2.38, 5.42, 0.432);
    box('#1b1412', x, 0.697, 0.511, 1.613, 0.984, 0.246);
    if (room) {
      add(cube, plaster, '#c4bca3', x, 3.313, 0.45, 2.47, 4.256, 0.11);
      add(wallFace, plaster, '#dcd1b8', x, 3.441, 0.508, 2.207, 3.91, 1);
      for (const y of [1.597, 3.477, 3.609, 5.046]) {
        box('#806853', x, y - 0.025, 0.522, 1.901, 0.046, 0.027);
        box(mantel, x, y, 0.544, 1.881, 0.046, 0.055);
      }
      for (const y of [5.122, 5.2, 5.282]) box(mantel, x, y, 0.498, 2.54, 0.077, 0.175 + (y - 5.122) * 0.93);
      for (const s of [-1, 1]) {
        const u = x + s * 1.032;
        box(mantel, x + s * 0.922, 3.324, 0.544, 0.046, 3.479, 0.055);
        box(mantel, u, 0.678, 0.536, 0.453, 1.23, 0.55);
        box(mantel, u, 2.71, 0.52, 0.127, 5.42, 0.067);
        for (let i = -2; i <= 2; i++) box(mantel, u + i * 0.066, 0.712, 0.825, 0.042, 0.835, 0.071);
        for (const y of [0.262, 1.154]) box(mantel, u, y, 0.579, 0.478, 0.137, 0.575);
      }
      box(mantel, x, 1.179, 0.651, 2.275, 0.203, 0.356);
      gilt(x, 1.178, 0.84, 2.382, 0.037, 0.062);
    } else {
      // Bring the mortar just behind the stone faces. The cool rim light
      // should not pick out a bright return between courses of masonry.
      box('#1e1715', x, 3.216, 0.517, 2.447, 4.427, 0.267);
      for (const s of [-1, 1]) box('#1e1715', x + s * 1.011, 0.514, 0.517, 0.409, 1.03, 0.267);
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
            w,
            h,
            0.412 + random() * 0.078,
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
    add(cube, granite, room ? '#b7a07e' : '#57483f', x, 0.113, 0.55, 2.649, 0.192, 1.09);
    box(iron, x, 0.149, 0.554, 2.646, 0.017, 1.105);
    const shelf = room ? box : beam;
    shelf(mantel, x, 1.421, 0.587, 2.83, 0.055, 0.895);
    shelf(mantel, x, 1.373, 0.561, 2.779, 0.047, 0.879);
    shelf(mantel, x, 1.284, 0.538, 2.704, 0.124, 0.817);
    shelf(mantel, x, 1.202, 0.524, 2.648, 0.045, 0.879);
    shelf(mantel, x, 1.159, 0.507, 2.59, 0.042, 0.804);
    for (let j = -16; j <= 16; j++) shelf(mantel, x + j * 0.08, 1.303, 0.958, 0.037, 0.074, 0.059);
    gilt(x, 1.383, 1.002, 2.746, 0.012, 0.014);
    gilt(x, 1.236, 0.951, 2.654, 0.01, 0.011);
    if (!room)
      for (const s of [-1, 1]) {
        const u = x + s * 1.06;
        beam(mantel, u, 0.714, 0.777, 0.934, 0.146, 0.179, pi / 2);
        for (const y of [0.286, 1.086]) beam(mantel, u, y, 0.786, 0.223, 0.162, 0.239);
      }
    garland(x);
    add(plane, flames, 0xffffff, x, 0.644, 0.768, 1.565, 0.84, 1);
    for (let j = 0; j < 4; j++) {
      add(
        post,
        embers,
        0xffffff,
        x + 0.104 * (j % 2 ? 1 : -1),
        0.296 + j * 0.039,
        0.894 - 0.04 * j,
        0.154,
        1.027,
        0.147,
        pi / 2 + (j % 2 ? 0.11 : -0.09),
      );
    }
    for (let j = -4; j <= 4; j++) {
      box(iron, x + 0.16 * j, 0.365, 0.988, 0.022, 0.276, 0.041);
    }
    for (const y of [0.272, 0.467]) box(iron, x, y, 1, 1.327, 0.026, 0.044);
    for (const s of [-1, 1]) {
      candle(x + s * 1.045, 1.442, 0.795, 0.349);
      candle(x + s * 0.862, 1.442, 0.818, 0.202);
    }
    stocking(x - 0.853, -0.188, 0.487);
    stocking(x - 0.477, -0.095, 0.438, true);
    stocking(x + 0.952, -0.242, 0.511);
    wreath(x, 2.453, room ? 0.608 : 0.852);
  }

  const wallFace = new T.PlaneGeometry(1, 1, 18, 10);
  for (let i = 0; i < 4; i++) {
    wall.makeRotationY((-i * pi) / 2).multiply(new T.Matrix4().makeTranslation(0, 0, -radius));
    add(
      wallFace,
      room ? wallpaper : panelling,
      room ? '#7b907d' : '#b39b84',
      0,
      height / 2,
      0,
      12,
      height,
      1,
    );
    if (room) {
      for (let j = -8; j <= 8; j++) {
        const x = j * 0.708;
        beam('#cca98c', x, 0.437, 0.026, 0.708, 0.624, 0.05);
        beam('#f5d2a7', x, 0.437, 0.052, 0.575, 0.421, 0.022);
        for (const s of [-1, 1]) {
          beam('#d6b088', x + s * 0.297, 0.437, 0.065, 0.439, 0.023, 0.035, pi / 2);
          beam('#c2a180', x, 0.437 + s * 0.213, 0.065, 0.599, 0.022, 0.036);
        }
        beam('#b28b6a', x + 0.35, 0.437, 0.069, 0.58, 0.077, 0.071, pi / 2);
      }
      for (const y of [0.711, 4.926, 5.225, 5.347]) {
        for (const s of [-1, 1]) {
          beam('#d5ae86', 3 * s, y, 0.068, 6, 0.098, 0.128);
          beam('#dab893', 3 * s, y + 0.058, 0.092, 6, 0.036, 0.176);
          beam('#9e7454', 3 * s, y - 0.056, 0.085, 6, 0.021, 0.162);
        }
      }
    } else {
      for (const u of [-5.825, 5.825]) beam(walnut, u, height / 2, 0.165, height, 0.277, 0.33, pi / 2);
      for (const y of [4.521, 5.228]) beam(walnut, 0, y, 0.111, 12, 0.264, 0.273);
      if (i === 0)
        for (let j = -2; j <= 2; j++) {
          const start = j === 1 ? 0.6 : 0;
          beam('#8c6851', j * 2.17, 5.062, 6 + start / 2, 0.209, 0.34, 12 - start);
        }
    }
    for (const s of [-1, 1]) {
      beam('#895b41', 3 * s, 0.092, 0.078, 6, 0.184, 0.162);
      beam('#c39167', 3 * s, 0.192, 0.075, 6, 0.039, 0.177);
      beam('#653e27', 3 * s, 0.023, 0.098, 6, 0.046, 0.201);
    }
    if (i === 0) {
      windowBay(-2.261, 3.817);
      fireplace(2.422);
      sofa(-2.291, 2.688, room ? '#935a4f' : '#ad704b');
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
      if (i === 3) {
        television(2.421);
        picture(2.422, 2.637, 1.694, 1.186);
        sconce(4.519, 2.227);
      } else {
        windowBay(-2.41, 3.48);
        sofa(-2.391, 1.878, '#aa855f');
      }
      picture(s * 2.481, 2.443, 1.931, 1.507);
      sofa(s * 2.443, 2.639, room ? '#806349' : '#2f5548');
      table(s * 0.465);
      sconce(s * 4.228, 2.23);
      if (i === 3) sconce(0.649, 2.23);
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
      embers.uniforms.burning.value = fire ? 1 : 0;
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
