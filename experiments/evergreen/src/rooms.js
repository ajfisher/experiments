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
function createRoom(scene, room, low, bakes) {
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
  const glassTree = { value: null },
    glassExtent = { value: new T.Vector3() };
  const windowGlass = new T.ShaderMaterial({
    defines: { HORIZON: room ? 0.716 : 0.485, ARCH: room, MIRROR: bakes ? 1 : 0, DETAIL: low ? 0 : 1 },
    uniforms: { clock, daylight, glassTree, glassExtent, vista: { value: skyMap }, snow: { value: snow } },
    vertexShader: `
      varying vec2 glass;
      varying vec3 ray, facing;
      void main() {
        glass = uv;
        ray = position - cameraPosition;
        facing = normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 glass;
      varying vec3 ray, facing;
      uniform sampler2D vista, snow;
      uniform float clock, daylight;
      #if MIRROR
        uniform highp sampler3D glassTree;
        uniform vec3 glassExtent;
        // Reuse the animated fir lighting. Reflect the view ray at the pane,
        // and only sample a short segment where it crosses the tree.
        vec3 reflection(vec3 dir) {
          vec3 p = ray + cameraPosition;
          vec3 bounce = reflect(dir,facing);
          vec3 centre = vec3(0., glassExtent.y*.5, 0.);
          vec3 nearest = p + bounce*dot(centre-p,bounce) - centre;
          if(glassExtent.x==0. || length(nearest) > glassExtent.y*.59) return vec3(0.);
          vec3 sum = vec3(0.);
          for(int i=0;i<20;i++) {
            vec3 uv = .5 + (nearest + bounce * (float(i)-9.5) * .053 * glassExtent.y) / glassExtent;
            if (all(lessThan(abs(uv-.5), vec3(.5)))) sum += texture(glassTree,uv).rgb;
          }
          return sum;
        }
      #endif
      #if DETAIL
        float ice(vec2 st) {
          vec2 cell = floor(st);
          vec2 t=fract(st);
          t=t*t*(3.-2.*t);
          vec4 grain = fract(52.982 * fract(dot(cell,vec2(.06711,.005837)) +
                                      vec4(0.,.06711,.005837,.072947)));
          return mix(mix(grain.x,grain.y,t.x),mix(grain.z,grain.w,t.x),t.y);
        }
      #endif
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
        #if DETAIL
          // Condensation collects along the putty, heaviest at the sill.
          vec2 pane = glass * vec2(5.,3.);
          #if ARCH
            pane.x = (glass.x - (glass.x>.5 ? .535 : .015)) * (3./.45);
            pane.y = min(glass.y*4.,3.5);
          #endif
          vec2 bevel = .5-abs(fract(pane)-.5);
          float d = min(bevel.x,bevel.y);
          float crystal = .50*ice(glass*35.) + .31*ice(glass*112.) + .19*ice(glass*356.);
          float rime = 1.-smoothstep(.0,.145,d+.32*(.55-crystal)-.073*exp(-16.*glass.y));
          col = mix(col, vec3(.46,.62,.77)*(.46+.36*daylight), rime * (.09 + .44*crystal));
          col += .018*vec3(.54,.7,1.)*crystal;
        #endif
        #if MIRROR
          col += reflection(dir)*(.09-.07*daylight);
        #endif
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
    roughness: low ? 0.65 : 0.43,
    envMapIntensity: low ? 0.11 : 0.53,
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
        shade = Math.max(0.23, 1 - 0.34 * Math.max(0, side - 3.72));
        if (mat === floor) shade *= 1 - 0.285 * Math.max(0, Math.abs(v.x) - 3, Math.abs(v.z) - 3);
        else if (mat !== rug) shade *= Math.min(1, 0.48 + v.y * 0.62, 0.23 + (height - v.y) * 0.48);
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
    // Two cords sag between the hook and the knot. The cut fringe isn't
    // perfectly level, even when viewed straight on.
    const knot = tie - sign * 0.117;
    const silk = room ? '#d5ac68' : '#b18b53';
    for (const offset of [-1, 1]) {
      const cord = new T.CatmullRomCurve3([
        new T.Vector3(tie + sign * 0.298, level + 0.033, 0.36),
        new T.Vector3(tie + sign * 0.241, level, 0.476),
        new T.Vector3(tie + 0.017 * sign, level - 0.055 + offset * 0.019, 0.5),
        new T.Vector3(knot, level - 0.043, 0.51),
        new T.Vector3(tie - sign * 0.253, level - 0.012 + offset * 0.012, 0.478),
        new T.Vector3(tie - sign * 0.26, level + 0.01, 0.39),
      ]);
      add(new T.TubeGeometry(cord, low ? 10 : 24, 0.014, 5), velvet, silk, 0, 0, 0, 1, 1, 1);
      const u = knot + offset * 0.022,
        drop = 0.153 + offset * 0.033;
      add(post, velvet, silk, u, level - drop / 2, 0.511, 0.009, drop, 0.009);
      add(ball, brass, gold, u, level - drop, 0.511, 0.026, 0.04, 0.026);
      add(post, velvet, silk, u, level - drop - 0.041, 0.511, 0.038, 0.019, 0.038);
      if (low)
        add(
          new T.CylinderGeometry(0.014, 0.046, 0.124, 8),
          velvet,
          silk,
          u,
          level - drop - 0.105,
          0.511,
          1,
          1,
          1,
        );
      else
        for (let i = -6; i <= 6; i++) {
          const length = 0.112 + 0.014 * Math.sin(17 * i);
          add(
            cube,
            velvet,
            i % 2 ? silk : '#edc07c',
            u + i * 0.005,
            level - drop - 0.047 - length / 2,
            0.51 + 0.003 * (i % 3),
            0.006,
            length,
            0.023,
            i * 0.04,
          );
        }
    }
    add(ball, brass, gold, knot, level - 0.043, 0.513, 0.046, 0.036, 0.029);
    for (let i = 0; i <= 6; i++)
      add(ring, brass, gold, x + width * (i / 6 - 0.5 - sign * 0.125), 4.209, 0.403, 1, 1, 1, 0, 0, pi / 2);
    contact(x, 0.32, 1.91, 0.99);
    recess(x, y, width * 2.7, h * 1.68);
  }

  // A folded paper lantern. Each point is made of two pleats with a row of
  // tiny punched holes. The cord ends at the finial on the topmost point.
  function lantern(x, y, size, top) {
    const pos = [],
      uv = [];
    const points = 7;
    for (let i = 0; i < points; i++) {
      const a = (i * tau) / points;
      for (const s of [-1, 1]) {
        const b = a + (s * pi) / points;
        pos.push(0, 0, 0.33, Math.sin(a), Math.cos(a), 0, 0.37 * Math.sin(b), 0.37 * Math.cos(b), 0.04);
        uv.push(0.05, 0.5, 0.98, 0.5, 0.37, s > 0 ? 0.94 : 0.06);
      }
    }
    const paper = new T.BufferGeometry();
    paper.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    paper.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    paper.computeVertexNormals();
    const z = 0.304;
    box('#624725', x, (y + size + top) / 2, z, 0.005, top - y - size, 0.005);
    add(ball, brass, gold, x, y + size, z, 0.012, 0.019, 0.012);
    add(paper, parchment, 0xffffff, x, y, z, size, size, size, 0, 0, 0.14);
    glow('#ff9b39', x, y, z + size * 0.36, size * 3.3);
  }
  const parchment = emit({
    side: T.DoubleSide,
    map: paint(128, 128, (c, w) => {
      const shade = c.createLinearGradient(0, 0, w, 0);
      for (const [s, color] of [
        [0, '#fff5b5'],
        [0.38, '#fab357'],
        [1, '#b14a1d'],
      ])
        shade.addColorStop(s, color);
      c.fillStyle = shade;
      c.fillRect(0, 0, w, w);
      c.fillStyle = '#75190459';
      c.fillRect(0, 64, w, 64);
      c.fillStyle = '#fffbd9';
      for (const s of [-1, 1]) {
        for (let j = 0; j < 8; j++) {
          c.beginPath();
          c.arc(28 + 11 * j, 64 + s * (j < 2 ? 10 : 21 - j * 2.1), 3 - j * 0.19, 0, tau);
          c.fill();
        }
        for (let j = 0; j < 4; j++) {
          c.beginPath();
          c.ellipse(37 + j * 11, 64 + s * (31 - 3 * j), 4, 2, -s * 0.55, 0, tau);
          c.fill();
        }
      }
    }),
  });
  function windowCandles(x) {
    const y = 0.855;
    beam('#a03829', x, y + 0.042, 0.241, 1.01, 0.077, 0.122);
    for (let i = -3; i <= 3; i++) {
      const u = x + i * 0.146,
        h = 0.31 - 0.077 * Math.abs(i);
      add(post, wood, walnut, u, y + 0.077 + h / 2, 0.241, 0.047, h, 0.047);
      add(post, brass, gold, u, y + 0.077 + h, 0.241, 0.085, 0.035, 0.085);
      add(post, stone, warm, u, y + 0.196 + h, 0.241, 0.043, 0.213, 0.043);
      add(ball, bulb, warm, u, y + 0.326 + h, 0.241, 0.016, 0.038, 0.016);
      glow('#f9a043', u, y + 0.336 + h, 0.269, 0.258);
    }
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
    if (room) {
      if (side === -1) lantern(x, 2.72, 0.37, top);
      else windowCandles(x);
    } else {
      // Interleave the fairy lights with a spray of evergreen. Vary the
      // height of the suspended stars so they clear the horizontal bars.
      if (!low) {
        for (let j = 0; j < 170; j++) {
          const u = (j + 0.5) / 170,
            t = (u * 3) % 1;
          const px = x + width * (u - 0.5),
            py = top + 0.049 - 0.2 * Math.sin(pi * t);
          add(
            plane,
            needles,
            j % 3 ? '#c0d1a5' : '#e7dbb2',
            px,
            py,
            0.204 + random() * 0.046,
            0.112,
            0.21,
            1,
            (t > 0.5 ? -1 : 1) * (0.96 + random() * 1.5),
            random() - 0.5,
            random() - 0.5,
          );
          if (j % 28 === 0) berries(px, py, 0.256, tau * u);
        }
      }
      lantern(x - width * 0.28, 3.29, 0.167, top - 0.06);
      lantern(x + width * 0.29, 3.18, 0.202, top - 0.06);
      for (let i = 0; i < 31; i++) {
        const u = i / 30,
          px = x + width * (u - 0.5),
          py = top - 0.03 - 0.22 * Math.sin(pi * ((u * 3) % 1));
        box(iron, px, py + 0.023, 0.222, width / 29, 0.01, 0.01, -0.48 * Math.cos(pi * ((u * 3) % 1)));
        add(ball, bulb, warm, px, py, 0.308, 0.014, 0.023, 0.014);
        glow('#ed9138', px, py, 0.329, 0.208);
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
    for (const [dy, r] of [
      [0.145, 0.209],
      [-0.145, 0.33],
    ])
      add(post, brass, gold, x, y + dy, 0.31, r, 0.012, r);
    add(ball, brass, walnut, x, y - 0.258, 0.189, 0.036, 0.058, 0.032);
    add(ball, brass, gold, x, y - 0.359, 0.31, 0.023, 0.046, 0.023);
    glow('#a55529', x, y, 0.49, 0.74);
    if (!bakes) glow('#9a4520', x, y + 0.34, 0.195, 2);
  }
  // Recessed doors share the same beading and brass knobs on the media
  // cabinet and lower shelves. The grain follows each rail and stile.
  function door(board, finish, x, y, z, w, h, opening) {
    board(finish, x, y, z, w, h, 0.042);
    if (!low) {
      box(iron, x, y, z + 0.022, w - 0.112, h - 0.112, 0.005);
      board(finish, x, y, z + 0.025, w - 0.124, h - 0.124, 0.016);
      for (const sign of [-1, 1]) {
        board(finish, x + sign * (w / 2 - 0.031), y, z + 0.027, h, 0.052, 0.029, pi / 2);
        board(finish, x, y + sign * (h / 2 - 0.043), z + 0.026, w - 0.112, 0.029, 0.031);
      }
    }
    const handle = x + opening * (w / 2 - 0.035);
    add(post, brass, gold, handle, y + 0.05, z + 0.039, 0.028, 0.033, 0.028, 0, pi / 2);
    add(ball, brass, gold, handle, y + 0.05, z + 0.064, 0.022, 0.022, 0.019);
  }

  // A painted wooden train with a brass boiler band, red wheels and
  // a wagon of presents runs along the top of the long bookcase.
  function toyTrain(x, y) {
    const red = '#b42626',
      green = '#256358';
    const z = 0.384;
    for (const side of [-1, 1]) beam(walnut, x, y + 0.012, z + side * 0.103, 2.61, 0.024, 0.032);
    for (let i = -1; i <= 1; i++) {
      const u = x + 0.758 * i;
      beam('#cb8658', u, y + 0.133, z, 0.698, 0.063, 0.178);
      if (i < 1) gilt(u + 0.379, y + 0.124, z, 0.077, 0.022, 0.028);
      for (const side of [-1, 1]) {
        for (const offset of [-0.22, 0.22]) {
          add(post, stone, red, u + offset, y + 0.111, z + side * 0.105, 0.174, 0.036, 0.174, 0, pi / 2);
          if (side > 0)
            add(post, brass, gold, u + offset, y + 0.111, z + 0.124, 0.052, 0.012, 0.052, 0, pi / 2);
        }
      }
    }
    const engine = x - 0.758;
    add(post, stone, green, engine - 0.119, y + 0.247, z, 0.201, 0.47, 0.201, pi / 2);
    for (const dx of [-0.347, 0.087])
      add(post, brass, gold, engine + dx, y + 0.247, z, 0.217, 0.026, 0.217, pi / 2);
    add(post, stone, iron, engine - 0.203, y + 0.387, z, 0.078, 0.135, 0.078);
    add(post, brass, gold, engine - 0.203, y + 0.446, z, 0.115, 0.042, 0.115);
    box(red, engine + 0.221, y + 0.303, z, 0.226, 0.287, 0.203);
    box(iron, engine + 0.221, y + 0.449, z, 0.295, 0.045, 0.279);
    box(gold, engine + 0.221, y + 0.35, z + 0.103, 0.113, 0.108, 0.01);
    for (let i = 0; i < 3; i++) {
      const u = x + (i - 1) * 0.213;
      const h = [0.159, 0.225, 0.133][i];
      box([red, warm, green][i], u, y + 0.164 + h / 2, z, 0.199, h, 0.184);
      gilt(u, y + 0.164 + h / 2, z, 0.029, h + 0.005, 0.189);
    }
    box(green, x + 0.758, y + 0.264, z, 0.649, 0.201, 0.176);
    box(red, x + 0.758, y + 0.38, z, 0.685, 0.035, 0.209);
    for (let j = -2; j <= 2; j++) box(warm, x + 0.758 + 0.12 * j, y + 0.284, z, 0.093, 0.097, 0.18);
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
    const doors = width > 2 ? 4 : 2;
    const doorWidth = (width - 0.082) / doors;
    const doorHeight = (h - 0.19) / 3 - 0.082;
    for (let i = 0; i < doors; i++) {
      const u = x + (i + 0.5 - doors / 2) * doorWidth;
      door(shelf, finish, u, 0.2 + doorHeight / 2, 0.553, doorWidth - 0.012, doorHeight, i % 2 ? -1 : 1);
    }
    for (let i = 2; i <= 6; i++) {
      const y = 0.19 + (i * (h - 0.19)) / 6;
      shelf(finish, x, y, 0.29, width, 0.063, 0.58);
      if (i === 6) break;
      const end = i === 2 || i === 4 ? 0.511 : 0.167;
      for (let u = 0.066; u < width - end;) {
        const w = 0.047 + random() * 0.073,
          z = 0.418 + random() * 0.077;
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
        if (!low && w > 0.063) {
          gilt(middle, y + 0.069, z + 0.002, w, 0.005, 0.005);
          gilt(middle, y + tall - 0.015, z + 0.002, w, 0.008, 0.005);
          if (w > 0.084) {
            box(iron, middle, y + 0.68 * tall, z + 0.003, w * 0.91, 0.064, 0.008);
            for (let j = 0; j < 3; j++)
              gilt(
                middle,
                y + 0.68 * tall + 0.013 * (j - 1),
                z + 0.008,
                w * (j === 0 ? 0.65 : 0.37),
                0.004,
                0.003,
              );
          }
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
    if (!low && width > 2) toyTrain(x, h + 0.139);
    if (!low) {
      // Shaded library lights over the spines and the little train.
      for (let n = 0; n < (width > 2 ? 2 : 1); n++) {
        const u = x + (width > 2 ? ((n - 0.5) * width) / 2 : 0);
        gilt(u, h + 0.04, 0.716, 0.027, 0.036, 0.248);
        rod(u, h + 0.04, 0.841, 0.516, 0.043);
        add(plane, bulb, '#ffcc82', u, h + 0.019, 0.844, 0.467, 0.028, 1, 0, pi / 2);
      }
    }
  }
  const turned = (profile) =>
    new T.LatheGeometry(
      profile.map(([r, y]) => new T.Vector2(r, y)),
      low ? 10 : 28,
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
  // A two-colour wool pattern. Draw a single V for each stitch so the
  // ivory stars and the red ground both have a visible knit at arm's length.
  const knit = low
    ? tartan
    : matte({
        side: T.DoubleSide,
        map: paint(384, 384, (c) => {
          c.fillStyle = '#63111d';
          c.fillRect(0, 0, 384, 384);
          c.lineWidth = 3.5;
          c.lineCap = 'round';
          for (let row = 0; row < 48; row++) {
            for (let col = 0; col < 48; col++) {
              const x = Math.abs((col % 24) - 11.5),
                y = Math.abs((row % 24) - 11.5);
              const arms = Math.min(x, y) + Math.abs(Math.max(x, y) - 5) < 4.5;
              const petals = Math.abs(x - y) < 2 && x + y < 13;
              const border = y === 10.5 || (x > 8 && y > 7 && x + y === 19);
              c.strokeStyle = arms || petals || border ? '#ffebc7' : row % 2 ? '#bd2330' : '#cb2b34';
              c.beginPath();
              c.moveTo(8 * col + 1, 8 * row);
              c.lineTo(8 * col + 4, 8 * row + 6);
              c.lineTo(8 * col + 7, 8 * row);
              c.stroke();
            }
          }
        }),
      });
  function sofa(x, width, fabric) {
    const seat = (color, ...args) => add(cushion, velvet, color, ...args);
    contact(x, 0.75, width * 1.66, 2.15);
    contact(x, 1.02, width * 1.36, 1.194);
    for (const s of [-1, 1]) {
      for (const z of [0.39, 1.08]) add(foot, wood, walnut, x + s * (width / 2 - 0.19), 0, z, 1, 1, 1);
      contact(x + s * (width / 2 - 0.19), 1.08, 0.59, 0.615);
      contact(x + s * (width / 2 - 0.19), 1.08, 0.253, 0.244);
      const u = x + s * (width / 2 - 0.109);
      seat(fabric, u, 0.523, 0.73, 0.25, 0.4, 0.95);
      add(post, velvet, fabric, u, 0.693, 0.73, 0.303, 0.95, 0.303, 0, pi / 2);
      add(ring, velvet, fabric, u, 0.693, 1.205, 2.78, 2.78, 1);
      add(ball, brass, gold, u, 0.693, 1.21, 0.017, 0.017, 0.009);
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
      if (!low) add(post, velvet, fabric, u, 0.536, 1.209, 0.012, w * 0.86, 0.012, pi / 2);
      add(padded, velvet, fabric, u, 0.716, 0.371, w, 0.768, 0.247, 0, -0.16);
      for (const s of [-1, 1]) add(ball, velvet, fabric, u + s * w * 0.25, 0.829, 0.464, 0.018, 0.018, 0.015);
    }
    const direction = x > 0 ? -1 : 1;
    const plaid = width > 2.8 || width < 2;
    for (const s of [-1, 1]) {
      const u = x + s * (width / 2 - 0.468);
      const accent = s === direction;
      const textile = accent ? (plaid ? knit : tartan) : velvet;
      const tilt = -s * (accent ? 0.29 : 0.14);
      add(
        padded,
        textile,
        accent ? 0xffffff : cloth,
        u,
        0.756,
        0.68,
        0.417,
        0.402,
        0.16,
        tilt,
        -0.38,
        -s * 0.24,
      );
      if (!low) add(plane, shadow, iron, u, 0.576, 0.698, 0.684, 0.523, 1, 0, -pi / 2);
    }
    // Curl the blanket over one seat. Give each row a little slack,
    // and attach the fringe to the actual displaced edge of the cloth.
    const cols = low ? 12 : 30;
    const throwCloth = new T.PlaneGeometry(1, 1, cols, low ? 12 : 20);
    const points = throwCloth.attributes.position;
    const folds = [];
    const place = x - direction * (count === 3 ? 0.376 : 0.112);
    for (let i = 0; i < points.count; i++) {
      const u = points.getX(i),
        v = 0.5 - points.getY(i);
      const fold = 0.012 * Math.sin(u * 19 + v * 1.8) + 0.005 * Math.sin(u * 43 - 2 * v);
      const bend = (Math.min(1, Math.max(0, (v - 0.49) * 5)) * pi) / 2;
      throwCloth.attributes.uv.setY(i, (1 - v) * 2);
      folds.push(0.79 + fold * 12);
      points.setXYZ(
        i,
        0.544 * u + v * direction * 0.072,
        0.596 - 0.107 * (1 - Math.cos(bend)) - Math.max(0, v - 0.69) * (0.96 + direction * u * 0.19) + fold,
        0.615 + Math.min(0.49, v) * 1.08 + 0.114 * Math.sin(bend) + fold,
      );
    }
    throwCloth.setAttribute('ambient', new T.Float32BufferAttribute(folds, 1));
    throwCloth.computeVertexNormals();
    add(throwCloth, plaid ? tartan : knit, 0xffffff, place, 0, 0, 1, 1, 1);
    for (let i = points.count - cols - 1; i < points.count; i++)
      box(
        '#edcd8f',
        place + points.getX(i),
        points.getY(i) - 0.022,
        points.getZ(i),
        0.008,
        0.047,
        0.007,
        0.11 * Math.sin(i),
      );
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
  // Cream glazed porcelain with a trailing, hand-painted berry motif.
  const china = low
    ? plaster
    : new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.26,
        map: paint(512, 256, (c, w, h) => {
          c.fillStyle = '#deceb0';
          c.fillRect(0, 0, w, h);
          c.fillStyle = room ? '#214969' : '#1e4636';
          for (const y of [6, 13, 40, 44, 207, 212, 248]) c.fillRect(0, y, w, 3);
          for (let n = 0; n < 8; n++) {
            c.save();
            c.translate(n * 64 + 32, 141);
            c.scale(1, n % 2 ? 1 : -1);
            c.strokeStyle = c.fillStyle;
            c.lineWidth = 2;
            c.beginPath();
            c.moveTo(-31, 0);
            c.bezierCurveTo(6, -66, -2, 66, 32, 0);
            c.stroke();
            for (let i = -2; i <= 2; i++) {
              c.beginPath();
              c.ellipse(i * 10, -25 + 10 * Math.cos(i * 2), 6, 15, -i * 0.72, 0, tau);
              c.fill();
            }
            c.fillStyle = '#91372b';
            for (let i = 0; i < 3; i++) {
              c.beginPath();
              c.arc(-5 + i * 6, 6 - (i % 2) * 8, 5, 0, tau);
              c.fill();
            }
            c.restore();
          }
        }),
      });
  const roundTop = low ? post : new T.CylinderGeometry(0.5, 0.5, 1, 48);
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
    // Leave clearance behind the shade for the gathered curtains.
    wall.multiply(new T.Matrix4().makeTranslation(0, 0, 0.21));
    contact(x, 0.754, 1.91, 1.97);
    contact(x, 0.754, 0.85, 0.84);
    add(pedestal, wood, '#c59469', x, 0, 0.75, 1, 1, 1);
    add(roundTop, wood, '#c39a77', x, 0.59, 0.75, 0.807, 0.093, 0.807);
    add(roundTop, wood, walnut, x, 0.578, 0.75, 0.831, 0.026, 0.831);
    add(post, brass, gold, x, 0.665, 0.693, 0.241, 0.057, 0.241);
    if (!low) {
      for (const [z, w, d] of [
        [0.698, 0.557, 0.521],
        [0.97, 0.499, 0.314],
      ])
        add(plane, shadow, '#190a02', x, 0.637, z, w, d, 1, 0, -pi / 2);
      add(roundTop, brass, gold, x, 0.629, 0.75, 0.807, 0.006, 0.807);
    }
    add(vase, china, '#c5b795', x, 0.698, 0.693, 1, 1, 1);
    for (const [y, r] of [
      [0.713, 0.217],
      [0.749, 0.235],
      [0.956, 0.162],
      [1.006, 0.104],
    ])
      add(post, brass, gold, x, y, 0.693, r, 0.015, r);
    add(post, brass, gold, x, 1.049, 0.693, 0.042, 0.124, 0.042);
    const shade = new T.CylinderGeometry(0.134, 0.283, 0.336, low ? 24 : 64);
    if (!low) {
      const p = shade.attributes.position;
      for (let i = 1; i < 65; i += 2) {
        for (const j of [i, 65 + i]) p.setXYZ(j, p.getX(j) * 0.964, p.getY(j), p.getZ(j) * 0.964);
      }
      shade.computeVertexNormals();
    }
    add(shade, shadeCloth, 0xffffff, x, 1.24, 0.693, 1, 1, 1);
    add(ball, brass, gold, x, 1.441, 0.693, 0.026, 0.042, 0.026);
    for (const [y, r] of [
      [1.077, 0.571],
      [1.401, 0.281],
    ])
      add(roundTop, brass, gold, x, y, 0.693, r, 0.013, r);
    for (let i = 0; i < 2; i++) {
      box(i ? '#774735' : '#213227', x + i * 0.042, 0.655 + i * 0.04, 0.974, 0.249, 0.039, 0.154);
      box('#bc9d69', x + i * 0.042, 0.655 + i * 0.04, 1.051, 0.237, 0.026, 0.006);
      if (!low) {
        box('#c39c63', x + i * 0.042, 0.675 + i * 0.04, 0.974, 0.178, 0.002, 0.104);
        box(i ? '#572b26' : '#153428', x + i * 0.042, 0.676 + i * 0.04, 0.974, 0.17, 0.002, 0.096);
        for (let j = 0; j < 3; j++)
          gilt(x + i * 0.042, 0.6775 + i * 0.04, 0.957 + j * 0.017, 0.107 - j * 0.021, 0.002, 0.006);
      }
    }
    if (!low) {
      // Hot cocoa, a loop handle and three little marshmallows.
      const side = x < 0 ? -1 : 1;
      const u = x + side * 0.241;
      const glaze = x < -1 ? '#b02d33' : '#286156';
      add(plane, shadow, iron, u, 0.637, 0.838, 0.227, 0.208, 1, 0, -pi / 2);
      add(post, stone, glaze, u, 0.693, 0.838, 0.112, 0.112, 0.112);
      add(ring, stone, glaze, u + side * 0.053, 0.693, 0.838, 0.77, 0.872, 0.84);
      add(post, stone, warm, u, 0.749, 0.838, 0.113, 0.006, 0.113);
      add(post, stone, '#5f3927', u, 0.752, 0.838, 0.099, 0.002, 0.099);
      for (const dz of [-0.022, 0, 0.019])
        add(
          cushion,
          stone,
          warm,
          u + (dz ? 0.012 : -0.009),
          0.756,
          0.838 + dz,
          0.018,
          0.013,
          0.017,
          0,
          0,
          dz * 12,
        );
    }
    glow('#8f481d', x, 1.25, 1.03, 0.97);
    if (!bakes) {
      add(plane, lightPool, '#9a4f1a', x, 1.176, 0.182, 2.263, 3.03, 1);
      add(plane, lightPool, '#632d0e', x, 0.003, 0.951, 2.89, 2.311, 1, 0, -pi / 2);
    }
    wall.multiply(new T.Matrix4().makeTranslation(0, 0, -0.21));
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
      door(beam, '#c59e76', u, 0.389, 0.978, 0.637, 0.407, -s);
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
    box('#0b1614', x + 0.179, 0.488, 0.956, 0.142, 0.044, 0.01);
    // The unset VCR clock reads twelve. Segments share the bulb batch.
    const digit = (u, v, w, h) => add(plane, bulb, '#70dcb1', x + u, 0.488 + v, 0.962, w, h, 1);
    for (const v of [-0.005, 0.005]) digit(0.179, v, 0.003, 0.003);
    digit(0.146, 0, 0.002, 0.024);
    digit(0.167, 0, 0.011, 0.002);
    for (const side of [-1, 1]) {
      digit(0.167, side * 0.011, 0.011, 0.002);
      digit(0.167 + side * 0.0055, side * 0.006, 0.002, 0.01);
      for (const u of [0.192, 0.211]) {
        digit(u, side * 0.011, 0.011, 0.002);
        digit(u + side * 0.0055, 0, 0.002, 0.021);
      }
    }
    box('#100f0f', x, 0.656, 0.58, 1.176, 0.012, 0.634);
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
    if (!low) {
      // Cards pegged to a length of twine between the two wall lights.
      const line = (u) => 1.935 - 0.182 * (1 - u * u);
      for (let i = -12; i < 12; i++) {
        const u = (i + 0.5) / 12;
        box('#dbc199', 2.584 + 1.935 * u, line(u), 0.193, 0.168, 0.005, 0.005, Math.atan(0.188 * u));
        if (i % 2 === 0 || i === 11) continue;
        const w = i % 3 === 0 ? 0.193 : 0.156,
          h = i % 3 === 0 ? 0.14 : 0.204;
        const px = 2.584 + u * 1.935,
          py = line(u),
          a = 0.18 * u + 0.064 * Math.sin(i * 18);
        const cx = px + Math.sin(a) * h * 0.5,
          cy = py - Math.cos(a) * h * 0.5;
        const paper = [warm, '#8e2231', '#21624b', '#d13827', '#caaa62'][(i + 12) % 5];
        box(paper, cx, cy, 0.198, w, h, 0.004, a);
        beam('#ffcf89', px, py, 0.206, 0.044, 0.011, 0.012, a + pi / 2);
        if (i % 3 === 0)
          add(prints[((i + 12) / 3) % 3], art, 0xffffff, cx, cy, 0.202, w * 0.85, h * 0.8, 1, a);
        else if ((i + 12) % 4 === 1) add(plane, tartan, 0xffffff, cx, cy, 0.202, w * 0.78, h * 0.78, 1, a);
        else {
          for (let j = 0; j < 3; j++)
            add(
              plane,
              stone,
              paper === warm ? '#994534' : warm,
              cx,
              cy,
              0.202,
              0.092,
              0.008,
              1,
              a + (j * pi) / 3,
            );
        }
        recess(cx, cy - 0.087, 0.42, 0.42);
      }
      for (let j = 0; j < 3; j++) {
        const u = x - 1.041 + j * 0.154;
        const h = j === 1 ? 0.221 : 0.177;
        const y = 0.652 + (h * Math.cos(0.24)) / 2;
        const z = j === 1 ? 0.66 : 0.795;
        const offset = (h * Math.sin(0.24)) / 2;
        for (const side of [-1, 1])
          box([warm, '#b8232a', '#245339'][j], u, y, z + side * offset, 0.139, h, 0.003, 0, -side * 0.24);
        add(prints[j], art, 0xffffff, u, y, z + offset + 0.003, 0.115, h * 0.49, 1, 0, -0.24);
      }
    }
  }
  // Three winter prints and matching folded Christmas cards share a single
  // atlas. The photos are different crops of the panorama outside.
  const views = [
    [463, 308, 631, 493],
    [1491, 440, 787, 539],
    [1910, 551, 549, 421],
  ];
  const art = matte({
    map: paint(low ? 768 : 1536, low ? 192 : 384, (c) => {
      if (low) c.scale(0.5, 0.5);
      views.forEach((crop, i) => c.drawImage(document.getElementById('snow'), ...crop, i * 512, 0, 512, 384));
    }),
  });
  const prints = views.map((_, i) => {
    const print = plane.clone();
    const uv = print.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setX(j, (i + 0.01 + uv.getX(j) * 0.98) / 3);
    return print;
  });
  function picture(x, y, w, h) {
    recess(x, y - 0.12, w * 1.93, h * 1.99);
    box(iron, x, y, 0.068, w + 0.19, h + 0.19, 0.11);
    gilt(x, y, 0.112, w + 0.121, h + 0.121, 0.05);
    box(warm, x, y, 0.14, w + 0.08, h + 0.08, 0.021);
    const view = x < 0 ? 0 : w < 1.8 ? 1 : 2;
    box(iron, x, y, 0.151, w - 0.089, h - 0.089, 0.008);
    add(prints[view], art, '#f3dfc9', x, y, 0.16, w - 0.103, h - 0.103, 1);
    for (const sign of [-1, 1]) {
      beam(walnut, x, y + (sign * (h + 0.143)) / 2, 0.143, w + 0.19, 0.042, 0.068);
      beam(walnut, x + (sign * (w + 0.143)) / 2, y, 0.143, h + 0.099, 0.042, 0.068, pi / 2);
      gilt(x + sign * w * 0.163, y + h / 2 + 0.164, 0.137, 0.021, 0.027, 0.256);
    }
    rod(x, y + h / 2 + 0.164, 0.27, w * 0.53, 0.046);
    add(plane, bulb, '#ffd693', x, y + h / 2 + 0.143, 0.27, w * 0.465, 0.02, 1, 0, pi / 2);
    if (!bakes) add(plane, lightPool, '#7d451c', x, y + h / 2 - 0.096, 0.187, w * 0.914, 0.921, 1);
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
        // Occasional sparks break loose from the logs in the updraft.
        for (int i=0; i<9; i++) {
          float id=float(i)*2.79;
          float t=clock*(.54+.135*sin(id)) + id;
          float age=fract(t);
          float shift=wind(vec2(floor(t), id));
          vec2 lift=vec2(.74*shift+.028*sin(13.*age+id),.22+age*(.55+.15*cos(id)));
          vec2 d=(vec2(x,y)-lift)*vec2(535.,116.);
          col += vec3(1.,.44,.115)*(1.-age)*smoothstep(.0,.2,age)/(1.+dot(d,d));
        }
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
  // Fold the holly along its midrib so adjacent leaves catch different
  // amounts of light. Tiny bunches of berries sit just proud of the needles.
  const holly = new T.PlaneGeometry(1, 1, 2, 8);
  const leaf = holly.attributes.position;
  for (let i = 0; i < leaf.count; i++) {
    const u = leaf.getX(i),
      t = leaf.getY(i) + 0.5;
    const width = Math.sin(t * pi) ** 0.51 * (i % 6 < 3 ? 0.74 : 1);
    leaf.setXYZ(i, u * width, t, t * (1 - t) - Math.abs(u) * width * 0.29);
  }
  holly.computeVertexNormals();
  const berry = new T.IcosahedronGeometry(1, 0);
  function berries(x, y, z, angle) {
    if (!low) {
      for (const s of [-1, 1]) {
        add(holly, velvet, '#42703a', x, y, z, 0.077, 0.151, 0.106, angle + s * 0.54, random() * 0.6 - 0.3);
      }
    }
    for (let j = 0; j < (low ? 3 : 6); j++) {
      const a = angle + j * 2.4,
        r = Math.sqrt(j) * 0.022;
      add(
        berry,
        stone,
        j % 2 ? '#ae1821' : '#dc322b',
        x + Math.cos(a) * r,
        y + Math.sin(a) * r,
        z + 0.032 + random() * 0.013,
        0.021,
        0.022,
        0.021,
      );
    }
  }
  function garland(x) {
    const count = low ? 92 : 246;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const u = x + (t - 0.5) * 2.61;
      const y = 1.443 - 0.152 * Math.abs(Math.sin(t * pi * 3)) - 0.204 * (2 * t - 1) ** 18;
      const a = (t > 0.5 ? -1 : 1) * (0.86 + 1.76 * random() + 0.89 * (2 * t - 1) ** 10);
      add(
        plane,
        needles,
        ['#dde7b6', '#88965d', '#d1bf72', '#bbd2b6'][i % 4],
        u,
        y + random() * 0.086,
        1.018 + random() * 0.101,
        0.163,
        0.237 + random() * 0.12,
        1,
        a,
        random() - 0.5,
        random() - 0.5,
      );
      if (i % (low ? 11 : 30) === 2) berries(u, y + 0.026, 1.125, a);
      if (i % (low ? 6 : 12) === 4) {
        const v = y - 0.024 + random() * 0.139;
        add(ball, bulb, warm, u, v, 1.161, 0.011, 0.015, 0.011);
        glow('#ee9b42', u, v, 1.178, 0.171);
      }
    }
  }
  function wreath(x, y, z) {
    // Sample the existing soft falloff across an annulus. The chimney
    // remains visible through the centre even when standing at the hearth.
    const halo = new T.RingGeometry(0.13, 0.87, 36, 12);
    const { position, uv } = halo.attributes;
    for (let j = 0; j < position.count; j++) {
      const r = Math.hypot(position.getX(j), position.getY(j));
      uv.setXY(j, (r - 0.13) / 0.74, 0.5);
    }
    add(halo, shadow, '#180b04', x, y - 0.063, z - 0.093, 1, 1, 1);
    add(new T.TorusGeometry(0.502, 0.104, 8, 36), stone, '#163320', x, y, z, 1, 1, 1);
    const sprigs = low ? 116 : 296;
    for (let j = 0; j < sprigs; j++) {
      const angle = ((j + random()) * tau) / sprigs;
      const r = 0.391 + random() * 0.211;
      add(
        plane,
        needles,
        ['#e6cc8d', '#8f9b72', '#cad7e1', '#e2efb8'][j % 4],
        x + Math.cos(angle) * r,
        y + Math.sin(angle) * r,
        z + 0.048 + random() * 0.096,
        0.14,
        0.233 + random() * 0.121,
        1,
        angle + random() * 1.65 - 0.99,
        random() * 1.31 - 0.48,
        random() - 0.5,
      );
    }
    for (let i = 0; i < 38; i++) {
      const a = ((i + random() * 0.38) * tau) / 38,
        r = 0.428 + random() * 0.146;
      const u = x + Math.cos(a) * r,
        v = y + Math.sin(a) * r;
      if (v < y - 0.38 && Math.abs(u - x) < 0.23) continue;
      if (i % 4 === 1) berries(u, v, z + 0.167, a - 0.46);
      else if (i % 4 === 3) {
        const radius = 0.036 + random() * 0.034;
        add(ball, brass, i % 3 ? '#bc1a1f' : gold, u, v, z + 0.157, radius, radius, radius);
      } else {
        add(ball, bulb, warm, u, v, z + 0.182, 0.012, 0.012, 0.012);
        glow('#efa149', u, v, z + 0.197, 0.178);
      }
    }
    // A gathered velvet bow with open loops and forked, curling tails.
    const red = room ? '#92202c' : '#b51b23';
    const braid = matte({
      side: T.DoubleSide,
      map: paint(128, 128, (c, w) => {
        c.fillStyle = red;
        c.fillRect(0, 0, w, w);
        c.fillStyle = '#dea854';
        for (const i of [3, 9, 117, 123]) c.fillRect(i, 0, 2, w);
        c.fillStyle = '#f8d09826';
        for (let j = 0; j < w; j += 3) c.fillRect(0, j, w, 1);
      }),
    });
    for (const s of [-1, 1]) {
      for (const loop of [true, false]) {
        const ribbon = new T.PlaneGeometry(1, 1, low ? 4 : 10, low ? 10 : 20);
        const p = ribbon.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const u = p.getX(i) * 2,
            t = 0.5 - p.getY(i);
          const reach = Math.sin(t * pi) ** 0.72;
          const fold = Math.sin(5.5 * u - s + t * 2.1);
          if (loop) {
            p.setXYZ(
              i,
              s * reach * (0.249 + u * 0.018 - u * u * 0.011),
              reach * (0.057 + s * 0.012) + u * (0.043 + 0.066 * reach),
              0.073 * Math.sin(t * tau) + fold * (0.025 - 0.019 * reach) + u * reach * 0.024,
            );
          } else {
            p.setXYZ(
              i,
              s * (0.195 * t + 0.035 * Math.sin(t * tau + 0.2 * s) + u * 0.067),
              -t * (0.321 + s * 0.023) + (1 - Math.abs(u)) * t ** 5 * 0.071,
              0.041 * Math.sin(7.4 * t - 1.2) + fold * 0.017,
            );
          }
        }
        ribbon.computeVertexNormals();
        add(ribbon, braid, '#ffffff', x, y - 0.49, z + 0.23, 1, 1, 1, 0.038);
      }
    }
    add(cushion, velvet, red, x, y - 0.49, z + 0.248, 0.119, 0.137, 0.129, -0.124);
  }
  function candle(x, y, z, h) {
    const base = y + 0.06,
      tip = base + h;
    add(post, brass, gold, x, y + 0.015, z, 0.153, 0.02, 0.153);
    add(ball, brass, gold, x, y + 0.052, z, 0.058, 0.036, 0.058);
    add(post, brass, gold, x, base + 0.02, z, 0.113, 0.014, 0.113);
    add(post, stone, '#f7ddab', x, base + h / 2, z, 0.09, h, 0.09);
    if (!low) {
      for (let i = 0; i < 8; i++) {
        const a = tau * random(),
          drop = 0.006 + random() ** 3 * 0.038;
        add(
          ball,
          stone,
          '#fff1c9',
          x + Math.cos(a) * 0.042,
          tip - drop + 0.003,
          z + Math.sin(a) * 0.042,
          0.007,
          drop,
          0.007,
        );
      }
    }
    add(post, stone, '#301a10', x, tip + 0.009, z, 0.006, 0.022, 0.006);
    add(ball, bulb, warm, x, tip + 0.042, z, 0.013, 0.035, 0.013, x * 0.043 - 0.128);
    glow('#ff983b', x, tip + 0.021, z + 0.048, 0.415);
  }
  // Snow-covered ceramic cottages with tiny pierced windows. Rotate each
  // roof half around the eaves and fill the gable with a diamond of clay.
  function village(x) {
    const snow = '#ffefce';
    for (const [offset, w, h, colour] of [
      [-0.36, 0.167, 0.127, '#904233'],
      [-0.103, 0.192, 0.173, '#dbc799'],
      [0.255, 0.181, 0.11, '#637963'],
      [0.471, 0.144, 0.159, '#ae5245'],
    ]) {
      const u = x + offset,
        bottom = 1.465,
        eave = bottom + h,
        z = 0.89;
      const side = w / Math.SQRT2;
      add(cushion, stone, snow, u, 1.46, z, w + 0.044, 0.03, 0.201);
      box(colour, u, bottom + h / 2, z, w, h, 0.149);
      box(colour, u, eave, z, side, side, 0.148, pi / 4);
      for (const s of [-1, 1]) {
        const a = (-s * pi) / 4;
        box('#563326', u + s * w * 0.28, eave + w * 0.235, z, side * 1.15, 0.014, 0.184, a);
        add(cushion, stone, snow, u + s * w * 0.28, eave + w * 0.25, z, side * 1.18, 0.022, 0.191, a);
        const wx = u + s * w * 0.322;
        add(cube, bulb, '#ffda7d', wx, bottom + 0.102, z + 0.075, 0.031, 0.043, 0.003);
        box('#6e3521', wx, bottom + 0.102, z + 0.078, 0.034, 0.004, 0.005);
        box('#6e3521', wx, bottom + 0.102, z + 0.078, 0.004, 0.043, 0.005);
      }
      box('#643125', u + 0.047, eave + 0.063, z - 0.013, 0.028, 0.087, 0.03);
      box('#4b2720', u, bottom + 0.042, z + 0.076, 0.036, 0.083, 0.008);
      add(ball, bulb, warm, u, eave + 0.019, z + 0.075, 0.016, 0.016, 0.002);
      glow('#f5ab46', u, bottom + 0.111, z + 0.098, 0.203);
    }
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
        c.fillStyle = '#eed4ac';
        c.fillRect(0, 157, w, 4);
        c.fillRect(0, 166, w, 2);
        c.fillRect(0, 222, w, 34);
        // Tiny chevron stitches over the dyed wool and the embroidery.
        for (let i = 0; i < 2; i++) {
          c.lineWidth = 1.65;
          c.strokeStyle = i ? '#f4e1b131' : '#0f080c42';
          c.beginPath();
          for (let x = 0; x < w; x += 7) {
            for (let y = 0; y < 254; y += 5) {
              c.moveTo(x + i * 6, y);
              c.lineTo(x + 3, y + 5);
            }
          }
          c.stroke();
        }
        c.restore();
      }
    }),
  });
  function stocking(x, angle, length, green = false) {
    // Knit around a shaped tube which bulges at the heel and gathers into
    // diagonal folds below the cuff. The embroidery follows the same folds.
    const sock = new T.PlaneGeometry(1, 1, low ? 12 : 24, low ? 16 : 28);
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
      uv.setY(i, (green ? 0.5 : 1) - (0.004 + t * 0.492));
    }
    sock.computeVertexNormals();
    add(sock, knitted, 0xffffff, x, 1.231, 1.034, 1, 1, 1, angle);
    add(cushion, velvet, '#ead8b7', x, 1.197, 1.088, 0.257, 0.128, 0.136, angle);
    if (!low) {
      for (let j = -7; j <= 7; j++) {
        const dx = j * 0.0155;
        add(
          ball,
          velvet,
          j % 3 ? '#f4dfba' : '#e8cfac',
          x + dx * Math.cos(angle),
          1.197 + dx * Math.sin(angle),
          1.149 - 0.006 * (j / 7) ** 4,
          0.011,
          0.061,
          0.013,
          angle,
        );
      }
    }
    add(ring, velvet, green ? '#22492f' : '#7f1e24', x + 0.063, 1.273, 1.086, 0.529, 1.615, 0.882);
    add(ball, brass, gold, x + 0.063, 1.333, 1.106, 0.021, 0.021, 0.021);
  }
  // Stacked firewood in an iron cradle. Uneven end grain and a few radial
  // splits break up the round faces of the birch logs closest to the viewer.
  function firewood(x) {
    contact(x, 0.762, 1.41, 1.31);
    box(iron, x, 0.116, 0.74, 0.724, 0.021, 0.492);
    for (const s of [-1, 1]) {
      const u = x + s * 0.347;
      for (const z of [0.537, 0.938]) {
        box(iron, u, 0.277, z, 0.029, 0.554, 0.036);
        add(ball, brass, gold, u, 0.557, z, 0.028, 0.028, 0.028);
      }
      add(post, brass, gold, u, 0.53, 0.734, 0.026, 0.411, 0.026, 0, pi / 2);
    }
    const cut = matte({
      map: paint(128, 128, (c, w) => {
        c.fillStyle = '#ebc598';
        c.fillRect(0, 0, w, w);
        c.translate(54, 69);
        for (let i = 0; i < 23; i++) {
          c.strokeStyle = i > 17 ? '#2815068f' : '#87563270';
          c.lineWidth = i > 17 ? 7 : 0.8 + random();
          c.beginPath();
          c.ellipse(0, 0, 3.34 * i + 1, 3.06 * i + 1, -0.32, 0, tau);
          c.stroke();
        }
        c.fillStyle = '#442918';
        for (let i = 0; i < 9; i++) {
          c.rotate(0.39 + random());
          c.beginPath();
          c.moveTo(random() * 47, 0);
          c.lineTo(68, -2);
          c.lineTo(68, 1);
          c.fill();
        }
      }),
    });
    const end = new T.CircleGeometry(0.5, 12);
    for (let row = 0; row < 4; row++) {
      const n = 5 - row;
      for (let i = 0; i < n; i++) {
        const u = x + (i - (n - 1) / 2) * 0.13,
          y = 0.193 + row * 0.114;
        const z = 0.709 + random() * 0.103,
          d = 0.121 + 0.027 * random();
        add(post, wood, i % 3 ? '#654632' : '#ad8665', u, y, z, d, 0.566, d, 0, pi / 2);
        add(end, cut, row > 1 ? '#dbb999' : '#bb977d', u, y, z + 0.284, d, d, 1, random() * tau);
      }
    }
  }
  function fireplace(x) {
    const stonework = ['#807e7c', '#76716e', '#847d76', '#9b9691', '#696668'];
    const mantel = room ? '#c6af8b' : '#d3a278';
    recess(x, 2.62, 4.66, 11);
    box('#392c24', x, 2.71, 0.217, 2.38, 5.42, 0.432);
    box('#140e0b', x, 0.697, 0.511, 1.613, 0.984, 0.246);
    if (!low) {
      // Blackened firebricks laid in running bond behind the grate.
      for (let row = 0; row < 8; row++) {
        for (let j = 0; j < 6 + (row % 2); j++) {
          const u = (j - 2.5 - (row % 2) / 2) * 0.264;
          const half = Math.abs(u) > 0.7;
          box(
            ['#241813', '#301d15', '#2a1b15'][(row * 5 + j) % 3],
            x + (half ? u * 0.9167 : u),
            0.26 + row * 0.107,
            0.638,
            half ? 0.126 : 0.257,
            0.098,
            0.011,
          );
        }
      }
    }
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
    const slab = room ? '#b7a07e' : '#685447';
    add(cube, granite, slab, x, 0.087, 0.568, 2.649, 0.173, 1.13);
    for (let i = -2; i <= 2; i++) add(block, granite, slab, x + i * 0.536, 0.173, 0.6, 0.535, 0.073, 1.181);
    box(iron, x, 0.126, 1.136, 2.646, 0.017, 0.024);
    box('#1a1211', x, 0.211, 0.826, 1.535, 0.022, 0.418);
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
    if (!low) {
      firewood(x - 1.894);
      village(x);
      for (let i = 0; i < 52; i++) {
        const d = 0.014 + random() * 0.034;
        add(
          berry,
          embers,
          '#ffffff',
          x + random() * 1.328 - 0.664,
          0.236,
          0.74 + random() * 0.254,
          d,
          d * 0.67,
          d * 1.3,
          random() * pi,
        );
      }
    }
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
      const u = x + s * 0.628;
      add(post, brass, '#99703a', u, 0.431, 1.051, 0.046, 0.376, 0.046);
      add(ball, brass, '#d19a4b', u, 0.626, 1.051, 0.052, 0.061, 0.052);
      for (const y of [0.27, 0.494, 0.549]) add(post, brass, gold, u, y, 1.051, 0.079, 0.016, 0.079);
      for (const leg of [-1, 1]) {
        box(iron, u + leg * 0.043, 0.267, 1.051, 0.031, 0.133, 0.055, leg * 0.66);
      }
      candle(x + s * 1.045, 1.442, 0.795, 0.349);
      candle(x + s * 0.862, 1.442, 0.818, 0.202);
    }
    stocking(x - 0.853, -0.188, 0.487);
    stocking(x - 0.477, -0.095, 0.438, true);
    stocking(x + 0.952, -0.242, 0.511);
    wreath(x, 2.504, room ? 0.608 : 0.852);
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
    furnish(room, i, { windowBay, fireplace, sofa, table, bookcase, sconce, television, picture });
    if (i === 0 && !room) beam(walnut, 0.782, height / 2, 0.112, height, 0.231, 0.216, pi / 2);
  }

  const bounce = bakes && roomLight(bakes, room);
  if (bounce) textures.push(bounce.texture);
  for (const [mat, b] of batches) {
    if (bounce && (mat.isMeshLambertMaterial || mat.isMeshStandardMaterial)) bounce.apply(mat);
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
    reflectLights(spill, height) {
      glassTree.value = spill?.volume ?? null;
      if (spill) glassExtent.value.copy(spill.extent).multiplyScalar(height / 2.44);
      else glassExtent.value.setScalar(0);
    },
    update(time, day, fire, brightness) {
      clock.value = time;
      daylight.value = day === 2 ? 1 : -day;
      const sun = day === 2 ? 1 : day === 1 ? 0.08 : 0.43;
      sky.intensity = 0.21 + 0.48 * sun + 0.67 * brightness;
      key.intensity = 0.06 + 2.26 * brightness + 0.39 * sun;
      rim.intensity = 0.42 + 2.03 * sun;
      hearth.intensity = fire ? 4.31 + 0.26 * Math.sin(time * 15) + 0.387 * Math.cos(time * 8.72) : 0;
      bounce?.update(sun, brightness, hearth.intensity / 4.31);
      flames.visible = fire;
      embers.uniforms.burning.value = fire ? 1 : 0;
      const glow = 0.32 + brightness * 0.8;
      lightPool.color.setScalar(glow);
      bulb.color.setScalar(glow);
      shadeCloth.color.setScalar(glow);
      parchment.color.setScalar(glow);
    },
    dispose() {
      scene.remove(group);
      for (const obj of group.children) if (obj.geometry) obj.geometry.dispose();
      key.shadow.dispose();
      for (const item of [...materials, ...textures]) item.dispose();
    },
  };
}
