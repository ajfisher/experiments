// One mesh per kind of surface, including for long strings of lamps. Keep the
// design in tree coordinates, so it can move rooms or grow without resampling.
function createDecor(scene, height, low, pieces, { model = false } = {}) {
  const T = THREE,
    V = T.Vector3,
    D = Design,
    tau = D.turn,
    scale = height / 2.44;
  const root = new T.Group();
  root.scale.setScalar(scale);
  if (!model) scene.add(root);
  // Slightly uneven silvering beneath a smooth layer of coloured glass.
  function silvering() {
    let seed = 8;
    const pixels = new Uint8Array(128 * 64 * 4);
    for (let i = 0; i < pixels.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const grain = seed >>> 24;
      pixels[i] = grain < 5 ? 32 : 160 + (grain >> 3);
      pixels[i + 1] = grain < 5 ? 255 : 89 + (grain >> 2);
      pixels[i + 2] = 245;
      pixels[i + 3] = 255;
    }
    const tex = new T.DataTexture(pixels, 128, 64);
    tex.magFilter = T.LinearFilter;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.generateMipmaps = tex.needsUpdate = true;
    return tex;
  }
  const patina = silvering();
  const bauble = low
    ? new T.MeshStandardMaterial({ metalness: 0.72, roughness: 0.13, envMapIntensity: 1.85 })
    : new T.MeshPhysicalMaterial({
        metalness: 0.78,
        roughness: 0.28,
        roughnessMap: patina,
        bumpMap: patina,
        bumpScale: 0.004,
        clearcoat: 0.93,
        clearcoatRoughness: 0.095,
        envMapIntensity: 2.15,
      });
  const glass = new T.MeshStandardMaterial({ metalness: 0.81, roughness: 0.18, envMapIntensity: 1.85 });
  if (!low) {
    for (const material of [bauble, glass]) {
      material.defines.FIR_GLASS = 1;
      material.onBeforeCompile = roomReflections;
    }
  }
  const satin = new T.MeshStandardMaterial({ metalness: 0.29, roughness: 0.43 });
  const foil = new T.MeshStandardMaterial({
    metalness: 0.87,
    roughness: 0.17,
    envMapIntensity: 2.55,
    side: T.DoubleSide,
    vertexColors: true,
  });
  const luminous = new T.MeshBasicMaterial({ toneMapped: false });
  const gilded = new T.MeshStandardMaterial({
    metalness: 0.81,
    roughness: 0.22,
    emissive: 0xff8e16,
    emissiveIntensity: 0.23,
    envMapIntensity: 1.72,
  });
  // Curved enamel, warm central filament and a much dimmer outer rim. The
  // individual bulb power is carried in the instance colours, in linear light.
  const bulb = new T.ShaderMaterial({
    toneMapped: false,
    vertexShader: `
      varying vec3 tint;
      varying vec3 facing;
      varying vec3 eye;
      void main() {
        mat3 m=mat3(instanceMatrix);
        vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
        vec3 scaleSq=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
        facing=normalMatrix*m*(normal/scaleSq);
        eye=-p.xyz;
        tint=instanceColor;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec3 tint;
      varying vec3 facing;
      varying vec3 eye;
      void main() {
        vec3 n=normalize(facing);
        vec3 v=normalize(eye);
        float facingEye=max(0.,dot(n,v));
        float power=max(tint.r,max(tint.g,tint.b));
        float filament=pow(facingEye,12.);
        float gleam=pow(max(0.,dot(reflect(-v,n),normalize(vec3(-.7,.7,.5)))),22.);
        vec3 enamel=tint*(.18+facingEye*1.34+filament*1.81);
        vec3 core=vec3(1.,.81,.47)*filament*power*power*2.2;
        gl_FragColor=vec4(enamel+core+vec3(.46,.37,.26)*gleam,1.);
        #include <colorspace_fragment>
      }`,
  });
  const batches = new Map(),
    picks = [],
    lamps = [],
    lampMeshes = [],
    reflectors = [],
    radiant = [];
  const ball = new T.SphereGeometry(1, low ? 12 : 32, low ? 8 : 20);
  const bead = new T.SphereGeometry(1, 8, 6);
  const crystal = new T.IcosahedronGeometry(1, 2);
  const box = new T.BoxGeometry(),
    loop = new T.TorusGeometry(1, 0.17, 6, 16);
  const neck = new T.CylinderGeometry(0.83, 1, 1, 12);
  function lathe(profile, segments) {
    return new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      segments,
    );
  }
  const c7 = lathe(
    [
      [0, -0.92],
      [0.48, -0.92],
      [0.65, -0.72],
      [0.92, -0.52],
      [1, -0.23],
      [0.92, 0.18],
      [0.67, 0.6],
      [0.29, 0.94],
      [0, 1.05],
    ],
    low ? 8 : 12,
  );
  const cap = lathe(
    [
      [0, -0.66],
      [1, -0.66],
      [0.9, 0.45],
      [0.73, 0.7],
      [0, 0.7],
    ],
    low ? 16 : 32,
  );
  const rim = cap.attributes.position;
  for (let i = 0; i < rim.count; i += 5) {
    const fold = (i / 5) % 2;
    rim.setXYZ(
      i + 1,
      rim.getX(i + 1) * (1 - fold * 0.19),
      -0.72 + fold * 0.28,
      rim.getZ(i + 1) * (1 - fold * 0.19),
    );
  }
  cap.computeVertexNormals();
  const bell = lathe(
    [
      [0, 0.84],
      [0.28, 0.72],
      [0.37, 0.36],
      [0.48, 0.14],
      [0.68, 0.01],
      [0.73, 0],
      [0.75, 0.016],
      [0.75, 0.033],
      [0.72, 0.046],
      [0.65, 0.054],
      [0.56, 0.13],
      [0.53, 0.18],
      [0.55, 0.19],
      [0.55, 0.206],
      [0.51, 0.215],
      [0.47, 0.34],
      [0.44, 0.57],
      [0.4, 0.72],
      [0.31, 0.81],
      [0.17, 0.87],
      [0.12, 0.88],
      [0.14, 0.911],
      [0.11, 0.93],
      [0, 0.93],
    ],
    low ? 14 : 32,
  );
  const line = new T.CylinderGeometry(1, 1, 1, 5);
  // The return of the hook runs back into the bough, above the pendulum.
  const hook = new T.TubeGeometry(
    new T.CatmullRomCurve3([
      new V(0, -0.002, 0),
      new V(0, 0.01, -0.01),
      new V(0, 0.006, -0.032),
      new V(0, -0.009, -0.06),
      new V(0, -0.034, -0.093),
    ]),
    low ? 6 : 12,
    0.001,
    5,
    false,
  );
  function paintedMap(draw) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    draw(canvas.getContext('2d'));
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = low ? 1 : 4;
    return map;
  }
  const gilding = paintedMap((ctx) => {
    ctx.fillStyle = '#ffc963';
    for (const y of [9, 22, 102, 115]) ctx.fillRect(0, y, 512, 4);
    for (let j = 0; j < 12; j++) {
      const x = ((j + 0.5) * 512) / 12;
      ctx.fillStyle = j % 2 ? '#ffe9ba' : '#ffd783';
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i * tau) / 16;
        const r = i % 2 ? 4 : i % 4 ? 8 : 14;
        ctx.lineTo(x + Math.sin(a) * r, 64 + Math.cos(a) * r * 2.45);
      }
      ctx.fill();
      ctx.fillRect(x + 19, 59, 4, 10);
    }
  });
  const stripe = new T.MeshStandardMaterial({
    map: gilding,
    alphaTest: 0.36,
    roughness: 0.32,
    metalness: 0.45,
    envMapIntensity: 1.45,
  });
  const band = new T.SphereGeometry(1.009, low ? 16 : 32, 10, 0, tau, Math.PI * 0.355, Math.PI * 0.29);
  const twists = paintedMap((ctx) => {
    ctx.fillStyle = '#fff1ca';
    ctx.fillRect(0, 0, 512, 128);
    ctx.transform(1, 0, 0.5, 1, 0, 0);
    ctx.fillStyle = '#d50d22';
    for (let i = -64; i < 512; i += 64) {
      ctx.fillRect(i, 0, 21, 128);
      ctx.fillRect(i + 33, 0, 5, 128);
    }
  });
  const sugar = new T.MeshStandardMaterial({ map: twists, roughness: 0.26 });
  const canePath = [new V(-0.021, -0.074, 0)];
  for (let i = 0; i <= 14; i++) {
    const a = (Math.PI * i) / 14;
    canePath.push(new V(0.007 - Math.cos(a) * 0.028, 0.035 + Math.sin(a) * 0.028, 0));
  }
  canePath.push(new V(0.035, 0.019, 0));
  const cane = new T.TubeGeometry(new T.CatmullRomCurve3(canePath), low ? 20 : 40, 0.011, 9, false);

  // Slit metallised film wound around a core. Each foil strip gets a
  // half-twist and a crease, with darker undersides near the wire.
  const fringe = new T.BufferGeometry();
  const foilPositions = [],
    facets = [],
    foilShades = [];
  const strips = low ? 8 : 17;
  for (let i = 0; i < strips; i++) {
    const a = i * 2.4;
    const reach = 0.022 + 0.004 * Math.sin(3.15 * i + 1) + 0.003 * Math.sin(i * 1.81);
    const width = low ? 0.002 : 0.0012;
    const luster = 0.73 + 0.29 * Math.sin(i * 5.23);
    for (const t of [0, 0.57, 1]) {
      const bend = a + 0.24 * Math.sin(2.12 * i) * t;
      const twist = a * 1.32 + t * (1.85 + 0.59 * Math.cos(i));
      const y = 0.008 * (i / strips - 0.5) + 0.009 * t * Math.sin(i * 3.62);
      const shade = (0.38 + t * 0.76) * luster;
      for (const sign of [-1, 1]) {
        const offset = sign * width * Math.cos(twist);
        foilPositions.push(
          Math.cos(bend) * reach * t - Math.sin(bend) * offset,
          y + sign * width * Math.sin(twist),
          Math.sin(bend) * reach * t + Math.cos(bend) * offset,
        );
        foilShades.push(shade, shade, shade);
      }
      if (t > 0) {
        const j = foilPositions.length / 3 - 4;
        facets.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
      }
    }
  }
  fringe.setAttribute('position', new T.Float32BufferAttribute(foilPositions, 3));
  fringe.setAttribute('color', new T.Float32BufferAttribute(foilShades, 3));
  fringe.setIndex(facets);
  fringe.computeVertexNormals();
  const point = (a, h, r = 0) => {
    const y = h * 2.44,
      radius = firRadius(y, 2.44) + r;
    return new V(Math.sin(a) * radius, y, Math.cos(a) * radius);
  };
  function starShape() {
    const g = new T.BufferGeometry(),
      pos = [];
    function tip(i) {
      const a = (i * tau) / 10,
        r = i % 2 ? 0.436 : 1;
      return [-Math.sin(a) * r, Math.cos(a) * r, 0];
    }
    for (let i = 0; i < 10; i++)
      pos.push(0, 0, 0.31, ...tip(i), ...tip(i + 1), 0, 0, -0.31, ...tip(i + 1), ...tip(i));
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  }
  const star = starShape();
  const heartPath = new T.Shape();
  heartPath.moveTo(0, -1);
  heartPath.bezierCurveTo(-2, 0.4, -0.65, 1.58, 0, 0.49);
  heartPath.bezierCurveTo(0.65, 1.58, 2, 0.4, 0, -1);
  const heart = new T.ExtrudeGeometry(heartPath, {
    depth: 0.1,
    bevelSize: 0.09,
    bevelThickness: 0.16,
    bevelSegments: 3,
  });
  const gold = '#ffca69',
    cream = '#fff5d6';
  // Fold the ribbon across its width as well as around the loop. The gathers
  // tighten at the centre, and a line of glossy thread runs down each edge.
  const clothOptions = {
    roughness: 0.76,
    side: T.DoubleSide,
    envMapIntensity: 0.64,
    vertexColors: true,
  };
  const velvet = low
    ? new T.MeshStandardMaterial(clothOptions)
    : new T.MeshPhysicalMaterial({
        ...clothOptions,
        sheen: 0.54,
        sheenColor: 0xe7b2a7,
        sheenRoughness: 0.65,
      });
  const ribbon = new T.BufferGeometry();
  const cloth = [],
    nap = [],
    seams = [];
  function fabric(rows, cols, surface) {
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j <= cols; j++) {
        const [x, y, z, value] = surface(i / rows, (2 * j) / cols - 1);
        const idx = cloth.length / 3;
        cloth.push(x, y, z);
        nap.push(value, value, value);
        if (i && j) {
          const prior = idx - cols - 1;
          seams.push(prior - 1, prior, idx - 1, idx - 1, prior, idx);
        }
      }
    }
  }
  for (const sign of [-1, 1]) {
    fabric(low ? 10 : 20, low ? 4 : 10, (u, v) => {
      const span = Math.sin(u * Math.PI) ** 0.71;
      const gather = Math.sin(v * 5.8 + 0.49 + sign * u) * (0.0065 - span * 0.005);
      return [
        sign * span * (0.078 + 0.005 * v - 0.004 * v * v),
        span * (0.022 + sign * 0.003) + v * (0.011 + span * 0.021),
        0.018 * Math.sin(u * tau) + v * span * 0.006 + gather,
        (1.12 - u * 0.72) * (Math.abs(v) === 1 ? 1.58 : 1),
      ];
    });
    fabric(low ? 6 : 12, low ? 4 : 8, (u, v) => {
      const fold = Math.sin(4 * v + 1.04 + 3 * u) * (0.006 - u * 0.003);
      return [
        sign * (u * 0.042 + v * (0.012 + 0.007 * u) + 0.007 * Math.sin(tau * u)),
        -(0.092 + 0.005 * sign) * u + v * 0.004 + (1 - Math.abs(v)) * 0.018 * u ** 4,
        -0.016 * Math.cos(5.3 * u + sign * 0.41) + v * 0.005 + fold,
        (0.53 + 0.51 * u) * (Math.abs(v) === 1 ? 1.65 : 1),
      ];
    });
  }
  // A rolled centre knot covers both seams.
  fabric(low ? 10 : 18, low ? 4 : 8, (u, v) => {
    const radius = 0.022 - 0.003 * v * v + Math.cos(v * 8) * 0.0016;
    return [
      0.014 * v + Math.sin(u * tau) * 0.002,
      Math.sin(u * tau) * radius,
      Math.cos(u * tau) * radius + 0.004,
      1 - 0.31 * v * v,
    ];
  });
  ribbon.setAttribute('position', new T.Float32BufferAttribute(cloth, 3));
  ribbon.setAttribute('color', new T.Float32BufferAttribute(nap, 3));
  ribbon.setIndex(seams);
  ribbon.computeVertexNormals();
  const local = new T.Object3D(),
    pivot = new T.Object3D();
  // Keep each decoration's local parts together for 3D editors. The game
  // instead batches them by surface and geometry for instanced drawing.
  const objects = model ? [] : null;
  let swing,
    current,
    parent = null;
  function part(geometry, material, tint, x, y, z, w, h = w, d = w, rz = 0, rx = 0, ry = 0) {
    local.position.set(x, y, z);
    local.scale.set(w, h, d);
    local.rotation.set(rx, ry, rz);
    local.updateMatrix();
    if (model) {
      const entry = { geometry, material, tint: new T.Color(tint), matrix: local.matrix.clone() };
      objects.at(-1).parts.push(entry);
      return entry;
    }
    if (!batches.has(geometry)) batches.set(geometry, new Map());
    const kinds = batches.get(geometry);
    if (!kinds.has(material)) kinds.set(material, []);
    const matrix = local.matrix.clone();
    const rest = parent && current === swing ? matrix.clone() : null;
    if (parent) matrix.premultiply(parent.matrix);
    const entry = { matrix, tint: new T.Color(tint), rest };
    kinds.get(material).push(entry);
    return entry;
  }
  function bar(a, b, thick, tint, material = satin) {
    const delta = b.clone().sub(a),
      len = delta.length();
    if (len < 0.00001) return;
    const centre = a.clone().lerp(b, 0.5);
    const entry = part(line, material, tint, centre.x, centre.y, centre.z, thick, len, thick);
    local.quaternion.setFromUnitVectors(new V(0, 1, 0), delta.normalize());
    local.updateMatrix();
    entry.matrix.copy(local.matrix);
  }
  function ornament(p) {
    const top = p.type === 'top';
    const [, kind, color] = (top ? D.toppers : D.ornaments)[p.item];
    const seed = top ? 0 : Math.sin(p.at[0] * 1.764 + p.at[1] * 2.401);
    const radius = 0.056 + 0.006 * seed;
    const round = kind === 'ball' || kind === 'band' || kind === 'disco';
    const centre = top ? new V(0, 2.554, 0) : point(D.angle(p.at), p.at[1] / 255 - 0.043, 0.023);
    picks.push({ p, point: centre.clone().multiplyScalar(scale), radius: (top ? 0.19 : 0.083) * scale });
    parent = pivot;
    pivot.position.copy(centre);
    pivot.position.y += top ? 0 : 0.105;
    pivot.rotation.set(0, top ? 0.13 : D.angle(p.at) + 0.22 * seed, 0);
    pivot.scale.setScalar(top ? 2.35 : 1);
    pivot.updateMatrix();
    const y = top ? 0 : -0.105;
    if (!top) {
      // Attach the eyelet to the top of this particular shape. The bow is
      // tied at its knot and the heart hangs from the cleft between lobes.
      const crown = round
        ? radius + 0.009
        : {
            bow: 0.017,
            bell: 0.055,
            cane: 0.071,
            heart: 0.034,
            star: 0.084,
            snow: 0.072,
            fir: 0.067,
            drop: 0.08,
          }[kind];
      const eye = y + crown + 0.008;
      const cord = eye + 0.009;
      part(hook, glass, '#cd9e54', 0, 0, 0, 1);
      part(neck, glass, gold, 0, cord / 2, 0, 0.001, -cord, 0.001);
      part(loop, glass, gold, 0, eye, 0, 0.007, 0.01, 0.007);
    } else {
      part(neck, glass, gold, 0, -0.048, 0, 0.009, 0.065, 0.009);
      radiant.push({ at: centre, color: new T.Color(color), size: 0.87 });
    }
    if (kind === 'star') {
      part(star, top ? gilded : satin, color, 0, y, 0, 0.088);
      if (top) {
        // Raised brass ridges, a central glass jewel and a line of tiny
        // backlit perforations along each fold of the pressed metal star.
        for (const sign of [-1, 1]) {
          part(crystal, glass, gold, 0, 0, sign * 0.028, 0.014, 0.014, 0.009);
          part(loop, glass, gold, 0, 0, sign * 0.026, 0.014, 0.014, 0.011);
          for (let i = 0; i < 5; i++) {
            const a = (i * tau) / 5;
            const x = Math.sin(a),
              v = Math.cos(a);
            for (let n = 0; n < 5; n++) {
              const r = 0.021 + n * 0.013;
              const z = sign * (0.028 - 0.31 * r);
              part(
                bead,
                n % 2 ? glass : luminous,
                n % 2 ? gold : cream,
                x * r,
                v * r,
                z,
                0.0038 - 0.00048 * n,
              );
            }
            for (const s of [-1, 1]) {
              const b = a + (s * tau) / 10;
              const dx = 0.0384 * Math.sin(b) - 0.088 * x,
                dy = 0.0384 * Math.cos(b) - 0.088 * v;
              part(
                neck,
                glass,
                gold,
                x * 0.088 + dx / 2,
                v * 0.088 + dy / 2,
                sign * 0.001,
                0.0012,
                Math.hypot(dx, dy),
                0.0012,
                -Math.atan2(dx, dy),
              );
            }
          }
        }
      } else part(star, glass, gold, 0, y, 0, 0.074, 0.074, 0.101);
    } else if (kind === 'bow') {
      part(ribbon, velvet, color, 0, y, 0, 1, 1, 1, seed * 0.15);
    } else if (kind === 'snow') {
      for (let i = 0; i < 6; i++) {
        const a = (i * tau) / 6,
          x = Math.sin(a),
          dy = Math.cos(a);
        part(box, top ? luminous : glass, color, x * 0.034, y + dy * 0.034, 0, 0.009, 0.08, 0.009, -a);
        for (const s of [-1, 1])
          part(
            box,
            glass,
            color,
            x * 0.05 + s * dy * 0.009,
            y + dy * 0.05 - s * x * 0.009,
            0,
            0.007,
            0.031,
            0.009,
            -a + s * 0.74,
          );
      }
      part(crystal, glass, cream, 0, y, 0, 0.019);
    } else if (kind === 'fir') {
      part(box, satin, color, 0, y - 0.033, 0, 0.024, 0.09, 0.019);
      for (let i = 0; i < 3; i++)
        part(neck, satin, color, 0, y + 0.04 - i * 0.034, 0, 0.026 + i * 0.015, 0.055, 0.023);
    } else if (kind === 'heart') {
      part(heart, satin, color, 0, y, 0, 0.067);
    } else if (kind === 'cane') {
      part(cane, sugar, '#fffdf2', 0, y, 0, 1, 1, 1, seed * 0.17);
    } else if (kind === 'bell') {
      part(bell, glass, color, 0, y - 0.037, 0, 0.077, 0.099, 0.077);
      part(neck, glass, '#ad7533', 0, y, 0, 0.003, 0.083, 0.003);
      part(ball, glass, '#d49b3b', 0, y - 0.04, 0, 0.014);
    } else {
      const drop = kind === 'drop';
      part(
        kind === 'disco' ? crystal : ball,
        bauble,
        color,
        0,
        y,
        0,
        drop ? 0.038 : radius,
        drop ? 0.076 : radius,
        drop ? 0.038 : radius,
      );
      part(cap, glass, gold, 0, y + (drop ? 0.071 : radius), 0, 0.015, 0.014, 0.015);
      if (round) reflectors.push({ centre, radius, p });
      if (drop) {
        part(neck, glass, color, 0, y - 0.079, 0, 0.013, 0.068, 0.013, Math.PI);
        part(bead, glass, gold, 0, y - 0.109, 0, 0.009);
      }
      if (kind === 'band') part(band, stripe, '#ffffff', 0, y, 0, radius);
    }
    parent = null;
  }

  const up = new V(0, 1, 0);
  function hangLamp(p, n, origin, wire, drop) {
    const style = p.style;
    const palette = D.lights[p.palette][1];
    const tint = new T.Color(palette[n % palette.length]);
    const phase = 2.4 * n;
    const spread = style === 3 ? 0.15 : 0.64 + 0.46 * Math.cos(phase * 1.63);
    const angle = Math.atan2(origin.x, origin.z) + 0.77 * Math.sin(phase);
    const direction = new V(
      Math.sin(angle) * spread,
      -0.72 + 0.61 * Math.sin(phase),
      Math.cos(angle) * spread,
    ).normalize();
    const r = [0.0085, 0.022, 0.0145, 0.007][style];
    const half = [0.013, 0.022, 0.029, 0.011][style];
    const socket = [0.011, 0.014, 0.016, 0.008][style];
    function aligned(shape, surface, color, at, width, height) {
      const piece = part(shape, surface, color, at.x, at.y, at.z, width, height, width);
      local.quaternion.setFromUnitVectors(up, direction);
      local.updateMatrix();
      piece.matrix.copy(local.matrix);
      return piece;
    }
    const base = origin.clone().addScaledVector(direction, socket / 2);
    aligned(neck, satin, wire, base, Math.min(0.01, r * 0.73), socket);
    const at = origin.clone().addScaledVector(direction, socket + half * 0.82);
    const entry = aligned(style === 2 ? c7 : bead, bulb, cream, at, r, half);
    const lamp = { at, color: tint, size: 0.164 + r * 6.3, entry, p, n };
    if (drop) picks.push({ p, point: at.clone().multiplyScalar(scale), radius: 0.04 * scale });
    lamps.push(lamp);
    radiant.push(lamp);
  }
  function string(p) {
    if (p.points.length < 2) return;
    const light = p.type === 'light',
      pearl = !light && p.style === 2;
    const color = light ? '#46573e' : D.tinsel[p.style][1];
    let n = 0,
      remaining = 0;
    const spacing = light ? [0.102, 0.14, 0.156, 0.195][p.style] : pearl ? 0.033 : low ? 0.013 : 0.008;
    let last = point(D.angle(p.points[0]), p.points[0][1] / 255, 0.013);
    function segment(end) {
      bar(last, end, light ? 0.00125 : pearl ? 0.002 : 0.003, color);
      const len = end.distanceTo(last);
      const tangent = light || pearl ? null : end.clone().sub(last).normalize();
      picks.push({
        p,
        point: last.clone().multiplyScalar(scale),
        end: end.clone().multiplyScalar(scale),
        radius: 0.039 * scale,
      });
      for (; remaining < len; remaining += spacing) {
        const v = last.clone().lerp(end, remaining / len);
        if (light) {
          const drops = p.style === 3 ? 2 + (n % 3) : 1;
          if (drops > 1) {
            const below = new V(v.x * (1 + 0.024 * drops), v.y - 0.052 * drops, v.z * (1 + 0.024 * drops));
            bar(v, below, 0.0011, color);
            for (let m = 1; m <= drops; m++) hangLamp(p, n, v.clone().lerp(below, m / drops), color, true);
          } else hangLamp(p, n, v, color, false);
        } else if (pearl) part(bead, glass, color, v.x, v.y, v.z, 0.015);
        else {
          const size = 1 + 0.11 * Math.sin(n * 0.64);
          const tuft = part(fringe, foil, color, v.x, v.y, v.z, size);
          local.quaternion.setFromUnitVectors(up, tangent);
          local.rotateY(n * 2.4);
          local.updateMatrix();
          tuft.matrix.copy(local.matrix);
        }
        n++;
      }
      remaining -= len;
      last = end;
    }
    for (let j = 1; j < p.points.length; j++) {
      const a = p.points[j - 1],
        b = p.points[j],
        next = p.points[j + 1];
      for (let k = 1; k <= 14; k++) {
        const end = point(...D.drape(a, b, k / 14), 0.013);
        if (light && k === 14 && next) {
          // Curve the cable over the twig. Limit the trimmed length on
          // either side to keep even a tight bend within the pin's radius.
          const after = point(...D.drape(b, next, 1 / 14), 0.013);
          const d = Math.min(0.023, 0.8 * last.distanceTo(end), 0.8 * after.distanceTo(end));
          const incoming = last.clone().sub(end).setLength(d).add(end);
          const outgoing = after.sub(end).setLength(d).add(end);
          segment(incoming);
          segment(incoming.clone().lerp(outgoing, 0.5).lerp(end, 0.5));
          segment(outgoing);
        } else segment(end);
      }
    }
  }
  const animated = [];
  for (const p of pieces) {
    current = p;
    if (model) objects.push({ piece: p, parts: [] });
    if (p.points) string(p);
    else {
      if (p === pieces.at(-1) && p.type === 'ornament') swing = p;
      ornament(p);
      if (model) objects.at(-1).matrix = pivot.matrix.clone();
    }
  }
  if (model) {
    // Store the selected brightness without freezing a twinkle mid-cycle.
    for (const lamp of lamps) lamp.entry.tint.copy(lamp.color).multiplyScalar(lamp.p.power / 100);
    return objects;
  }
  for (const [geometry, kinds] of batches)
    for (const [material, parts] of kinds) {
      const mesh = new T.InstancedMesh(geometry, material, parts.length);
      mesh.receiveShadow = !low && [bauble, glass, stripe, velvet, satin, sugar, foil].includes(material);
      if (material === bulb) lampMeshes.push(mesh);
      parts.forEach((entry, i) => {
        mesh.setMatrixAt(i, entry.matrix);
        mesh.setColorAt(i, entry.tint);
        if (entry.rest || material === bulb) Object.assign(entry, { mesh, i });
        if (entry.rest) animated.push(entry);
      });
      root.add(mesh);
    }

  // The room reflection omits the tree. Approximate nearby light reflections
  // with the same point batch as the halos. Bound the search on long strands.
  if (!low && lamps.length) {
    const step = Math.ceil(lamps.length / 512);
    for (const { centre, radius, p } of reflectors) {
      const close = [];
      for (let i = 0; i < lamps.length; i += step) {
        const lamp = lamps[i];
        const d = lamp.at.distanceTo(centre);
        if (d < radius || d > 0.58 || (close.length === 10 && d >= close[9].d)) continue;
        close.push({ lamp, d });
        close.sort((a, b) => a.d - b.d);
        if (close.length > 10) close.pop();
      }
      for (const { lamp, d } of close) {
        radiant.push({
          at: centre,
          color: lamp.color,
          source: lamp,
          swinging: p === swing,
          mirror: lamp.at
            .clone()
            .sub(centre)
            .multiplyScalar((radius * scale) / d),
          size: D.clamp((lamp.size * radius * 0.34) / d, 0.012, 0.032),
        });
      }
    }
  }
  const halo = new T.BufferGeometry(),
    rgb = new T.Float32BufferAttribute(new Float32Array(radiant.length * 3), 3);
  halo.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      radiant.flatMap((l) => l.at.toArray()),
      3,
    ),
  );
  halo.setAttribute(
    'diameter',
    new T.Float32BufferAttribute(
      radiant.map((l) => l.size * scale),
      1,
    ),
  );
  halo.setAttribute('color', rgb);
  halo.setAttribute(
    'mirror',
    new T.Float32BufferAttribute(
      radiant.flatMap((l) => (l.mirror ? l.mirror.toArray() : [0, 0, 0])),
      3,
    ),
  );
  const glow = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { resolution: { value: 1 } },
    vertexShader: `
      uniform float resolution;
      attribute float diameter;
      attribute vec3 color;
      attribute vec3 mirror;
      varying vec3 shade;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        float radius=length(mirror);
        if(radius>0.){
          // A sphere normal at the reflected highlight bisects the directions
          // to the light and to the camera. Recompute it as the player moves.
          vec3 bisector=mat3(viewMatrix)*mirror/radius-normalize(v.xyz);
          v.xyz+=bisector*(radius*1.05/max(.001,length(bisector)));
        } else {
          v.xyz-=normalize(v.xyz)*min(.085, diameter*.22);
        }
        gl_PointSize=max(1.,diameter*resolution*projectionMatrix[1][1]*.5/max(.1,-v.z));
        gl_Position=projectionMatrix*v;
        shade=color;
      }`,
    fragmentShader: `
      varying vec3 shade;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float halo=max(0.,1.-r);
        float light=pow(halo,3.)*.46+pow(halo,11.)*1.25+pow(halo,34.)*2.7;
        gl_FragColor=vec4(shade*light,1.);
      }`,
  });
  const points = new T.Points(halo, glow);
  points.frustumCulled = false;
  if (radiant.length) root.add(points);
  const lights = Array.from({ length: low ? 1 : 4 }, () => {
    const node = new T.PointLight('#ffc052', 0, 0.65 * scale, 2);
    root.add(node);
    return node;
  });
  const base = new T.Color();
  function update(t, resolution, age) {
    glow.uniforms.resolution.value = resolution;
    radiant.forEach((l, i) => {
      // Reflections follow their lamp, which precedes them in this batch.
      const power = l.source ? l.source.power : l.p ? D.lightLevel(l.p, l.n, t) : 0.68;
      base.copy(l.color).convertLinearToSRGB();
      const haloPower = l.mirror ? power * (l.swinging && age < 1.9 ? 0 : 1.02) : power;
      rgb.setXYZ(i, base.r * haloPower, base.g ** 1.68 * haloPower, base.b ** 1.84 * haloPower);
      if (l.entry) {
        l.power = power;
        base.copy(l.color).multiplyScalar(power + 0.017);
        l.entry.mesh.setColorAt(l.entry.i, base);
      }
    });
    rgb.needsUpdate = true;
    if (lamps.length) {
      for (const mesh of lampMeshes) mesh.instanceColor.needsUpdate = true;
      lights.forEach((node, i) => {
        const l = lamps[Math.floor(((i + 0.53) / lights.length) * lamps.length)];
        node.color.copy(l.color);
        node.position.copy(l.at);
        node.position.x *= 1.12;
        node.position.z *= 1.12;
        node.intensity = 0.076 * scale * scale * l.power * Math.min(1, lamps.length / lights.length);
      });
    }
    if (animated.length && age < 3) {
      pivot.rotation.z = Math.sin(age * 12) * Math.exp(-age * 2.3) * 0.55;
      pivot.updateMatrix();
      for (const e of animated) {
        e.mesh.setMatrixAt(e.i, e.matrix.multiplyMatrices(pivot.matrix, e.rest));
        e.mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }
  function dispose() {
    scene.remove(root);
    for (const mesh of root.children) if (mesh.isInstancedMesh) mesh.dispose();
    for (const item of [
      patina,
      bauble,
      gilding,
      stripe,
      band,
      twists,
      sugar,
      cane,
      velvet,
      ribbon,
      cap,
      c7,
      foil,
      fringe,
      glass,
      satin,
      bulb,
      luminous,
      gilded,
      halo,
      glow,
      ball,
      bead,
      box,
      neck,
      bell,
      hook,
      loop,
      line,
      star,
      heart,
      crystal,
    ])
      item.dispose();
  }
  return { picks, lamps, reflectors, update, dispose };
}
