// One mesh per kind of surface, including for long strings of lamps. Keep the
// design in tree coordinates, so it can move rooms or grow without resampling.
function createDecor(scene, height, low, pieces) {
  const T = THREE,
    V = T.Vector3,
    D = Design,
    tau = D.turn,
    scale = height / 2.44;
  const root = new T.Group();
  root.scale.setScalar(scale);
  scene.add(root);
  const glass = new T.MeshStandardMaterial({ metalness: 0.61, roughness: 0.17, envMapIntensity: 1.6 });
  const satin = new T.MeshStandardMaterial({ metalness: 0.29, roughness: 0.43 });
  const luminous = new T.MeshBasicMaterial({ toneMapped: false });
  const gilded = new T.MeshStandardMaterial({
    metalness: 0.54,
    roughness: 0.28,
    emissive: 0xff9614,
    emissiveIntensity: 0.63,
  });
  const bulb = new T.MeshBasicMaterial({ toneMapped: false });
  const batches = new Map(),
    picks = [],
    lamps = [],
    radiant = [];
  const ball = new T.SphereGeometry(1, low ? 12 : 24, low ? 8 : 16);
  const bead = new T.SphereGeometry(1, 8, 6);
  const crystal = new T.IcosahedronGeometry(1, 2);
  const box = new T.BoxGeometry(),
    loop = new T.TorusGeometry(1, 0.17, 6, 16);
  const neck = new T.CylinderGeometry(0.83, 1, 1, 12);
  const bell = new T.LatheGeometry(
    [
      [0, 0.94],
      [0.33, 0.8],
      [0.43, 0.58],
      [0.49, 0.25],
      [0.72, 0.04],
      [0.72, 0],
      [0, 0],
    ].map((v) => new T.Vector2(...v)),
    20,
  );
  const line = new T.CylinderGeometry(1, 1, 1, 5);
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
  const local = new T.Object3D(),
    pivot = new T.Object3D();
  let swing,
    current,
    parent = null;
  function part(geometry, material, tint, x, y, z, w, h = w, d = w, rz = 0, rx = 0, ry = 0) {
    local.position.set(x, y, z);
    local.scale.set(w, h, d);
    local.rotation.set(rx, ry, rz);
    local.updateMatrix();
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
    const centre = top ? new V(0, 2.554, 0) : point(D.angle(p.at), p.at[1] / 255 - 0.043, 0.023);
    picks.push({ p, point: centre.clone().multiplyScalar(scale), radius: (top ? 0.19 : 0.083) * scale });
    parent = pivot;
    pivot.position.copy(centre);
    pivot.position.y += top ? 0 : 0.105;
    pivot.rotation.set(0, top ? 0.13 : D.angle(p.at), 0);
    pivot.scale.setScalar(top ? 2.35 : 1);
    pivot.updateMatrix();
    const y = top ? 0 : -0.105;
    if (!top) {
      part(neck, glass, gold, 0, -0.021, 0, 0.002, 0.048, 0.002);
      part(loop, glass, gold, 0, -0.031, 0, 0.011, 0.013, 0.011);
    } else {
      part(neck, glass, gold, 0, -0.048, 0, 0.009, 0.065, 0.009);
      radiant.push({ at: centre, color: new T.Color(color), size: 0.87 });
    }
    if (kind === 'star') {
      part(star, top ? gilded : satin, color, 0, y, 0, 0.088);
      part(star, glass, top ? cream : gold, 0, y, 0.005, 0.075);
    } else if (kind === 'bow') {
      for (const s of [-1, 1]) {
        part(ball, satin, color, 0.042 * s, y + 0.008, 0, 0.052, 0.039, 0.02, 0.23 * s);
        part(ball, satin, '#60071b', 0.052 * s, y + 0.003, 0.012, 0.026, 0.019, 0.01, 0.23 * s);
        part(box, satin, color, 0.031 * s, y - 0.042, -0.003, 0.036, 0.1, 0.009, 0.54 * s);
      }
      part(ball, glass, gold, 0, y, 0.013, 0.021, 0.025, 0.017);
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
      for (let i = 0; i < 32; i++) {
        const a = Math.min(1, i / 13) * Math.PI;
        part(
          bead,
          glass,
          i % 6 < 3 ? color : cream,
          0.028 * Math.cos(a) + 0.007,
          y + 0.035 + 0.028 * Math.sin(a) - Math.max(0, i - 13) * 0.006,
          0,
          0.012,
        );
      }
    } else if (kind === 'bell') {
      part(bell, glass, color, 0, y - 0.037, 0, 0.077, 0.099, 0.077);
      part(bead, glass, gold, 0, y - 0.039, 0, 0.017);
      part(loop, glass, gold, 0, y - 0.032, 0, 0.054, 0.054, 0.019, 0, Math.PI / 2);
    } else {
      const drop = kind === 'drop';
      part(
        kind === 'disco' ? crystal : ball,
        glass,
        color,
        0,
        y,
        0,
        drop ? 0.038 : 0.06,
        drop ? 0.076 : 0.06,
        drop ? 0.038 : 0.06,
      );
      part(neck, glass, gold, 0, y + 0.061, 0, 0.015, 0.014, 0.015);
      if (drop) {
        part(neck, glass, color, 0, y - 0.079, 0, 0.013, 0.068, 0.013, Math.PI);
        part(bead, glass, gold, 0, y - 0.109, 0, 0.009);
      }
      if (kind === 'band')
        for (let i = -1; i <= 1; i++) {
          part(
            loop,
            glass,
            i ? gold : cream,
            0,
            y + i * 0.019,
            0,
            i ? 0.056 : 0.059,
            i ? 0.056 : 0.059,
            i ? 0.015 : 0.051,
            0,
            Math.PI / 2,
          );
        }
    }
    parent = null;
  }

  function string(p) {
    const light = p.type === 'light',
      pearl = !light && p.style === 2;
    const color = light ? '#233629' : D.tinsel[p.style][1];
    let n = 0,
      remaining = 0;
    const spacing = light ? [0.102, 0.14, 0.156, 0.195][p.style] : pearl ? 0.033 : low ? 0.019 : 0.011;
    for (let j = 1; j < p.points.length; j++) {
      const a = p.points[j - 1],
        b = p.points[j];
      let last = point(...D.drape(a, b, 0), 0.013);
      for (let k = 1; k <= 14; k++) {
        const end = point(...D.drape(a, b, k / 14), 0.013);
        bar(last, end, light ? 0.0021 : pearl ? 0.002 : 0.011, color);
        const len = end.distanceTo(last);
        picks.push({
          p,
          point: last.clone().multiplyScalar(scale),
          end: end.clone().multiplyScalar(scale),
          radius: 0.039 * scale,
        });
        for (; remaining < len; remaining += spacing) {
          const v = last.clone().lerp(end, remaining / len);
          if (light) {
            const [, colors] = D.lights[p.palette];
            const tint = new T.Color(colors[n % colors.length]);
            const r = [0.011, 0.026, 0.018, 0.0095][p.style];
            const drops = p.style === 3 ? 2 + (n % 3) : 1;
            if (drops > 1) {
              const below = new V(v.x * (1 + 0.024 * drops), v.y - 0.052 * drops, v.z * (1 + 0.024 * drops));
              bar(v, below, 0.0015, color);
            }
            for (let m = 0; m < drops; m++) {
              const at = v.clone().add(new V(0, drops > 1 ? -0.052 * (m + 1) : -0.014, 0));
              at.x *= 1 + 0.024 * (1 + m);
              at.z *= 1 + 0.024 * (1 + m);
              part(neck, satin, color, at.x, at.y + r, at.z, r * 0.56, r, r * 0.56);
              const entry = part(bead, bulb, cream, at.x, at.y, at.z, r, p.style === 2 ? r * 1.94 : r * 1.06, r);
              const lamp = { at, color: tint, size: 0.195 + r * 4, entry, p, n };
              if (drops > 1) picks.push({ p, point: at.clone().multiplyScalar(scale), radius: 0.04 * scale });
              lamps.push(lamp);
              radiant.push(lamp);
            }
          } else if (pearl) part(bead, glass, color, v.x, v.y, v.z, 0.015);
          else {
            const tint = n % 5 === 0 ? cream : color;
            part(box, glass, tint, v.x, v.y, v.z, 0.009, 0.051, 0.008, n * 2.53, n * 1.79, n * 1.348);
            if (!low) part(box, glass, color, v.x, v.y, v.z, 0.006, 0.056, 0.008, n * 1.11, n * 2.52, n * 0.98);
          }
          n++;
        }
        remaining -= len;
        last = end;
      }
    }
  }
  const animated = [];
  for (const p of pieces) {
    current = p;
    if (p.points) string(p);
    else {
      if (p === pieces.at(-1) && p.type === 'ornament') swing = p;
      ornament(p);
    }
  }
  for (const [geometry, kinds] of batches)
    for (const [material, parts] of kinds) {
      const mesh = new T.InstancedMesh(geometry, material, parts.length);
      parts.forEach((entry, i) => {
        mesh.setMatrixAt(i, entry.matrix);
        mesh.setColorAt(i, entry.tint);
        if (entry.rest || material === bulb) Object.assign(entry, { mesh, i });
        if (entry.rest) animated.push(entry);
      });
      root.add(mesh);
    }

  // Additive sprites give bulbs a soft penumbra without a full-screen blur pass.
  // A small, fixed pool of real lights also illuminates the surrounding needles.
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
  const glow = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { resolution: { value: 1 } },
    vertexShader: `
      uniform float resolution;
      attribute float diameter;
      attribute vec3 color;
      varying vec3 shade;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        gl_PointSize=diameter*resolution*projectionMatrix[1][1]*.5/max(.1,-v.z);
        v.xyz-=normalize(v.xyz)*min(.085, diameter*.3);
        gl_Position=projectionMatrix*v;
        shade=color;
      }`,
    fragmentShader: `
      varying vec3 shade;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float halo=max(0.,1.-r);
        float light=pow(halo,3.)*.62+pow(halo,12.)*1.4+pow(halo,42.)*3.;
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
      const power = l.p ? D.lightLevel(l.p, l.n, t) : 0.77;
      base.copy(l.color).convertLinearToSRGB();
      rgb.setXYZ(i, base.r * power, base.g ** 1.55 * power, base.b ** 1.7 * power);
      if (l.entry) {
        base
          .copy(l.color)
          .multiplyScalar(power * 2.55 + 0.026)
          .addScalar(power ** 2 * 0.37);
        l.entry.mesh.setColorAt(l.entry.i, base);
      }
    });
    rgb.needsUpdate = true;
    if (lamps.length) {
      lamps[0].entry.mesh.instanceColor.needsUpdate = true;
      lights.forEach((node, i) => {
        const l = lamps[Math.floor(((i + 0.53) / lights.length) * lamps.length)];
        node.color.copy(l.color);
        node.position.copy(l.at);
        node.position.x *= 1.12;
        node.position.z *= 1.12;
        node.intensity = 0.155 * scale * scale * D.lightLevel(l.p, l.n, t);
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
      loop,
      line,
      star,
      heart,
      crystal,
    ])
      item.dispose();
  }
  return { picks, update, dispose };
}
