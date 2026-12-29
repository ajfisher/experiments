function valleyView(canvas, onPick, onPan) {
  const T = THREE,
    V = Village;
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  });
  const paint = watercolour(renderer);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(38, 1, 0.06, 200);
  scene.background = new T.Color(0xc6e0e9);
  scene.fog = new T.Fog(0xd7e4dd, 28, 70);
  const sun = new T.DirectionalLight(0xffe1aa, 2.6);
  sun.position.set(-21, 27, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 23, bottom: -23, near: 1, far: 80 });
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.026;
  const sky = new T.HemisphereLight(0xfff9f1, 0xb4b5a4, 1.28);
  scene.add(sun, sky);
  const mat = Landscape.materials();
  // Reuse one light particle field for drifting leaves and winter flurries.
  const weather = new T.BufferGeometry(),
    rng = Land.random(2971);
  const flakes = new Float32Array(2400 * 3);
  const source = Float32Array.from(flakes, () => rng());
  weather.setAttribute('position', new T.BufferAttribute(flakes, 3));
  const drift = new T.Points(weather, new T.PointsMaterial({ transparent: true, depthWrite: false }));
  drift.frustumCulled = false;
  scene.add(drift);
  const ramp = (a, b, t) => T.MathUtils.smoothstep(t, a, b);
  function seasonsEffect(t, clock) {
    const year = t % 60;
    const fall = ramp(34, 41, year) * (1 - ramp(44, 47, year));
    const snow = ramp(45, 50, year) * (1 - ramp(56, 60, year));
    const frost = ramp(45, 54, year) * (1 - ramp(57, 60, year));
    const density = 1 - ramp(36, 47, year) + ramp(56, 60, year);
    const geo = landscape.leaves;
    geo.setDrawRange(0, 6 * Math.floor((geo.index.count * density) / 6));
    mat.ground.emissive.setHex(0x9ba7af).multiplyScalar(frost);
    mat.pine.emissive.setHex(0x748088).multiplyScalar(frost);
    mat.canopy.value.set(
      1 - ramp(10, 17, year) + ramp(56, 60, year),
      ramp(27, 36, year) * (1 - ramp(45, 48, year)),
    );
    const winter = year >= 46;
    const count = Math.round(winter ? snow * 2400 : fall * 430);
    drift.visible = count > 0;
    if (!drift.visible) return;
    drift.material.color.setHex(winter ? 0xfffafa : 0xcd6425);
    drift.material.opacity = winter ? 0.86 : 0.83;
    drift.material.size = winter ? 0.088 : 0.132;
    for (let i = 0; i < count * 3; i += 3) {
      const phase = i + clock * (winter ? 1.35 : 2.4);
      const fraction = (source[i + 1] + clock * (winter ? 0.155 : 0.235)) % 1;
      const x = (source[i] - 0.5) * 40;
      flakes[i] = x + Math.sin(phase) * 0.32 + fraction * 0.91;
      flakes[i + 1] = (1 - fraction) * (winter ? 10 : 4.6) + 0.58;
      flakes[i + 2] = (source[i + 2] - 0.5) * 40 + 0.22 * Math.cos(phase);
    }
    weather.setDrawRange(0, count);
    weather.attributes.position.needsUpdate = true;
  }
  const buildings = new Map(),
    people = new Map();
  let world, landscape, sails, village, focus;
  const ring = new T.Mesh(
    new T.RingGeometry(0.37, 0.425, 48),
    new T.MeshBasicMaterial({ color: 0xffdc74, side: T.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  scene.add(ring);
  const smokeMat = new T.SpriteMaterial({ transparent: true, depthWrite: false, opacity: 0.18 });
  const puff = document.createElement('canvas');
  puff.width = puff.height = 64;
  const ctx = puff.getContext('2d'),
    gray = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gray.addColorStop(0, '#f9f3e6');
  gray.addColorStop(1, '#f9f3e600');
  ctx.fillStyle = gray;
  ctx.fillRect(0, 0, 64, 64);
  smokeMat.map = new T.CanvasTexture(puff);
  function remove(mesh) {
    mesh.removeFromParent();
    mesh.traverse((child) => {
      if (child.isMesh) child.geometry.dispose();
    });
  }
  function sync(v) {
    if (v !== village) {
      if (world) {
        remove(world);
        landscape.water.material.dispose();
        buildings.clear();
        people.clear();
      }
      village = v;
      const high = v.map.kind === 1;
      scene.fog.color.setHex(high ? 0xb0c3ce : 0xd7e4dd);
      scene.background.setHex(high ? 0x9eb9cd : 0xc6e0e9);
      sky.color.setHex(high ? 0xd6e9ff : 0xfff9f1);
      sails = null;
      landscape = Landscape.scenery(v.map, mat);
      world = landscape.group;
      scene.add(world);
      reset(true);
    }
    for (const s of v.map.sites) {
      const stage = v.project?.id === s.id ? Math.floor(v.project.work / 9) : null;
      if (!v.built.includes(s.id) && stage === null) continue;
      if (s.type === 'Woodland') continue;
      const existing = buildings.get(s.id);
      const grave = V.graveAt(v, s.id);
      if (s.type === 'Grave' && !grave) continue;
      const house = v.houses[s.id];
      const keeper = house && V.person(v, house.keeper);
      const wear = house ? V.weathering(v, s) : 0;
      const details = house
        ? [house.keeper, keeper?.trait, house.improved, wear].join(',')
        : grave?.id;
      if (existing?.userData.stage === stage && existing.userData.details === details) continue;
      if (existing) remove(existing);
      const isField = s.type === 'Field' && stage === null;
      const g = isField
        ? Landscape.field(v.map, s, mat)
        : Models.site(s, mat.solid, v.map, stage, house, wear, grave, keeper);
      g.userData.details = details;
      if (!isField) g.position.set(s.x, v.map.ground(s.x, s.z), s.z);
      g.userData.stage = stage;
      if (g.userData.chimney) {
        g.userData.smoke = [];
        for (let j = 0; j < 6; j++) {
          const sprite = new T.Sprite(smokeMat);
          g.add(sprite);
          g.userData.smoke.push(sprite);
        }
      }
      if (g.userData.sails) sails = g.userData.sails;
      buildings.set(s.id, g);
      world.add(g);
    }
    for (const [id, g] of people) {
      const p = V.person(v, id);
      if (
        !p ||
        g.userData.job !== p.job ||
        !!g.userData.rod !== V.hasRod(v, p) ||
        g.userData.stage !== Models.lifeStage(p)
      ) {
        remove(g);
        people.delete(id);
      }
    }
    for (const p of v.people)
      if (p.age >= 3 && !people.has(p.id)) {
        const g = Models.citizen(p, mat.faces, V.role(v, p));
        g.userData.job = p.job;
        if (V.hasRod(v, p)) {
          const pole = new Models.Batch(mat.faces);
          const tip = [0.17, 1.26, 1.13],
            depth = v.map.kind === 2 ? 0.72 : 1.36;
          pole.beam(0x966337, [0.17, 0.4, 0.13], tip, 0.026);
          pole.beam(0xb3ac87, tip, [0.17, -depth, 1.42], 0.006);
          pole.orb(0xce3e2c, 0.17, -depth + 0.04, 1.42, 0.048);
          g.userData.rod = pole.mesh(false);
          g.userData.rod.geometry.translate(-0.17, -0.4, -0.13);
          g.add(g.userData.rod);
        }
        world.add(g);
        people.set(p.id, g);
      }
  }
  const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
  const target = new T.Vector3(0, 1, 0),
    center = target.clone();
  let yaw = -0.32,
    pitch = 0.62,
    zoom = 30,
    radius = 30,
    angle = yaw,
    tilt = pitch;
  function resize() {
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(1.65, devicePixelRatio, 2300 / canvas.clientWidth));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  }
  resize();
  window.addEventListener('resize', resize);
  function reset(instant = false) {
    focus = null;
    target.set(0, 1.03, 0);
    yaw = village?.map.entry ?? -0.42;
    pitch = 0.61;
    zoom = clamp(50 / camera.aspect, 29.8, 42);
    if (instant) {
      radius = zoom;
      angle = yaw;
      tilt = pitch;
      center.copy(target);
    }
  }
  function follow(id) {
    focus = id;
    if (id) {
      pitch = 0.43;
      zoom = 6.4;
    }
  }
  function locate(s) {
    focus = null;
    target.set(s.x, village.map.ground(s.x, s.z) + 0.97, s.z);
    zoom = s.type === 'Grave' ? 4 : s.type === 'Graveyard' ? 9 : 12;
    if (s.type.startsWith('Grave')) target.y -= 0.54;
    if (s.type === 'Fishing pier') {
      zoom = 5.6;
      target.y -= 0.76;
    }
    pitch = s.type === 'Graveyard' ? 0.9 : 0.58;
    yaw = s.angle;
    if (['Smithy', 'Bakehouse', 'Weaver'].includes(s.type)) {
      zoom = 7.3;
      pitch = 0.31;
      yaw -= 0.21;
      target.y += 0.18;
    }
  }
  function pan(dx, dz) {
    if (focus) {
      focus = null;
      onPan();
    }
    const unit = (zoom * 0.72) / canvas.clientHeight;
    const x = target.x + unit * (Math.cos(yaw) * dx + Math.sin(yaw) * dz);
    const z = target.z + unit * (-Math.sin(yaw) * dx + Math.cos(yaw) * dz);
    target.x = clamp(x, -20, 20);
    target.z = clamp(z, -18, 18);
    target.y = Math.max(0.4, village.map.ground(target.x, target.z) + 0.51);
  }
  function magnify(k) {
    zoom = clamp(zoom * k, 2.35, 64);
  }
  function rotate(x, y) {
    yaw += x;
    pitch = clamp(pitch + y, 0.13, 1.47);
  }
  const pointers = new Map(),
    ray = new T.Raycaster();
  function project(pos) {
    const p = pos.clone().project(camera);
    if (p.z > 1 || p.z < -1) return null;
    return { x: ((p.x + 1) * canvas.clientWidth) / 2, y: ((1 - p.y) * canvas.clientHeight) / 2 };
  }
  function tag(id) {
    const g = people.get(id);
    if (!g) return null;
    return project(g.position.clone().add(new T.Vector3(0, 0.99, 0)));
  }
  function pick(x, y) {
    let closest = Infinity,
      result = null;
    for (const [id, g] of people) {
      const p = project(g.position.clone().add(new T.Vector3(0, 0.41, 0)));
      if (!p) continue;
      const d = Math.hypot(p.x - x, (p.y - y) * 0.72);
      if (
        d < Math.max(13, (canvas.clientHeight * 0.32) / camera.position.distanceTo(g.position)) &&
        d < closest
      ) {
        closest = d;
        result = { person: id };
      }
    }
    if (result) return result;
    ray.setFromCamera(
      { x: (x / canvas.clientWidth) * 2 - 1, y: 1 - (y / canvas.clientHeight) * 2 },
      camera,
    );
    const hit = ray
      .intersectObjects(
        [...buildings.values()].filter((g) => g.visible),
        true,
      )
      .find((h) => h.object.isMesh);
    if (hit) {
      let g = hit.object;
      while (g.parent !== world) g = g.parent;
      return { site: g.userData.site };
    }
    return null;
  }
  let dragged = false;
  const pair = () => {
    const [a, b] = [...pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
    dragged = pointers.size > 1;
    canvas.style.cursor = 'grabbing';
  };
  canvas.onpointermove = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) {
      if (!pointers.size && village && e.pointerType === 'mouse')
        canvas.style.cursor = pick(e.clientX, e.clientY) ? 'pointer' : 'grab';
      return;
    }
    const before = pointers.size === 2 ? pair() : null;
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (Math.hypot(p.x - p.startX, p.y - p.startY) > 4) dragged = true;
    if (before) {
      const after = pair();
      magnify(Math.max(1, before.d) / Math.max(1, after.d));
      pan(before.x - after.x, before.y - after.y);
    } else if (e.buttons !== 1 || e.shiftKey) pan(-dx, -dy);
    else if (dragged) rotate(-dx * 0.006, dy * 0.005);
  };
  canvas.onpointercancel = (e) => pointers.delete(e.pointerId);
  canvas.onpointerup = (e) => {
    pointers.delete(e.pointerId);
    canvas.style.cursor = 'grab';
    if (!dragged && e.button === 0) onPick(pick(e.clientX, e.clientY));
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    magnify(Math.exp(clamp(e.deltaY * (e.deltaMode ? 0.048 : 0.00136), -0.45, 0.45)));
  };
  const seasons = [
    [0xffffff, 0xffffff, 0xffffff, 0xffe2b7, 2.66],
    [0xfff4c9, 0xf9eeac, 0xffedbb, 0xffe3b6, 2.42],
    [0xffcfaa, 0xfff0db, 0xffc997, 0xffd091, 2.12],
    [0xd4deec, 0xbbc3bc, 0xcfcdd2, 0xffecd4, 1.73],
  ];
  let lastTick = -1;
  function render(v, t, dt, clock, selection) {
    const changed = v !== village;
    if (changed || lastTick !== v.tick) {
      sync(v);
      lastTick = v.tick;
    }
    const k = 1 - Math.exp(-dt * 9);
    const season = V.seasonAt(t);
    const scheme = seasons[season];
    const fraction = (t % 15) / 15;
    mat.growth.value = [0.16 + 0.59 * fraction, 0.75 + 0.25 * fraction, 1 - 0.88 * fraction, 0.12][
      season
    ];
    mat.crop.color
      .setHex(0xffffff)
      .lerp(new T.Color(0x76ff93), season === 0 ? 1 : season === 1 ? 1 - fraction : 0);
    const transition = changed ? 1 : k * 0.24;
    seasonsEffect(t, clock);
    for (const [i, m] of [mat.ground, mat.leaves, mat.grass, sun].entries())
      m.color.lerp(new T.Color(scheme[i]), transition);
    if (v.map.kind === 1) sun.color.lerp(new T.Color(0xfff5f1), 0.42);
    sun.intensity += (scheme[4] * (v.map.kind === 1 ? 0.88 : 1) - sun.intensity) * k;
    const offsets = new Map();
    // Separate neighbours who share a doorstep or pass on a narrow lane.
    for (const p of v.people) {
      if (p.age < 3) continue;
      const pos = V.position(v, p, t);
      for (const other of offsets.values()) {
        const dx = pos.x - other.x,
          dz = pos.z - other.z,
          d = Math.hypot(dx, dz);
        if (d >= 0.407 || d < 0.0001) continue;
        const push = ((0.407 - d) * 0.5) / d;
        pos.x += dx * push;
        pos.z += dz * push;
        other.x -= dx * push;
        other.z -= dz * push;
      }
      offsets.set(p.id, pos);
    }
    for (const p of v.people) {
      const g = people.get(p.id);
      if (!g) continue;
      const { x, z, angle, moving } = offsets.get(p.id);
      const y = v.map.ground(x, z);
      const partner = offsets.get(p.withId);
      const mourning = !moving && V.graveAt(v, p.to);
      const gathering = V.attending(v, p);
      const site = v.map.sites[p.to];
      const look =
        partner ||
        (mourning || (!moving && site.type === 'Field')
          ? site
          : gathering
            ? v.map.points[site.door]
            : null);
      const working = !moving && p.job === site.id && site.type === 'Field' && !partner && !gathering;
      const phase = t * 10 + p.id;
      g.position.set(x, y + (moving ? Math.abs(Math.sin(phase)) * 0.037 : 0), z);
      const casting = g.userData.rod && !moving && p.to === v.map.fishing && !partner;

      const facing = casting
        ? v.map.kind === 2
          ? -Math.PI / 2
          : 0
        : moving
          ? angle
          : look
            ? Math.atan2(look.x - x, look.z - z)
            : p.id * 2.4 + Math.PI;
      g.rotation.y +=
        Math.atan2(Math.sin(facing - g.rotation.y), Math.cos(facing - g.rotation.y)) *
        (changed ? 1 : k * 1.13);
      const size = p.age < 16 ? 0.54 + p.age * 0.027 : 1;
      const { height, width } = g.userData;
      g.scale.set(width * size, height * size, width * size);
      Models.animate(g, p, clock, { moving, casting, gathering, mourning, working, chatting: !!partner });
    }
    const who = people.get(focus);
    if (who) target.copy(who.position).add(new T.Vector3(0, 0.45, 0));
    center.lerp(target, k);
    radius += (zoom - radius) * k;
    angle += (yaw - angle) * k;
    tilt += (pitch - tilt) * k;
    camera.position.setFromSphericalCoords(radius, Math.PI / 2 - tilt, angle).add(center);
    camera.position.y = Math.max(
      camera.position.y,
      v.map.level(camera.position.x, camera.position.z) + 0.56,
    );
    // Leave the subject above the phone sheet and to the right of a desktop inspector.
    const sheet = canvas.clientWidth <= 520;
    if ((who || selection?.site != null) && (sheet || camera.aspect > 1)) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      camera.setViewOffset(w, h, sheet ? 0 : -Math.min(170, w * 0.19), sheet ? h * 0.244 : 0, w, h);
    } else if (camera.view?.enabled) camera.clearViewOffset();
    camera.lookAt(center);
    camera.updateMatrixWorld();
    // Keep the subject and the road behind it clear, even from overhead.
    // Only the more distant slopes recede into the sky colour.
    scene.fog.near = radius + 5;
    scene.fog.far = radius + 48;
    landscape.water.userData.time.value = clock;
    sails.rotation.z = 0.43 + clock * 0.38;
    landscape.flock.forEach(
      (head, i) => (head.rotation.x = 0.3 + 0.85 * Math.max(0, Math.sin(clock * 0.95 + 5 * i))),
    );
    const selected =
      people.get(selection?.person) ||
      (V.graveAt(v, selection?.site) ? buildings.get(selection.site) : null);
    ring.visible = !!selected;
    if (selected) ring.position.copy(selected.position).add(new T.Vector3(0, 0.045, 0));
    for (const [id, g] of buildings) {
      g.visible = true;
      if (!g.userData.smoke) continue;
      for (const [j, sprite] of g.userData.smoke.entries()) {
        const u = (clock * 0.28 + j / 6 + id * 0.93) % 1;
        const [x, y, z] = g.userData.chimney;
        sprite.position.set(x + u * u * 0.86, y + u * 1.73, z + Math.sin(u * 4 + id) * u * 0.23);
        sprite.scale.setScalar(0.2 + u * 0.74);
      }
    }
    const inspected = v.map.sites[selection?.site];
    const upClose =
      inspected && radius < 13 && Math.hypot(inspected.x - target.x, inspected.z - target.z) < 0.2;
    if (who || upClose) {
      // Check both edges of a shopfront. A roof can miss the centre
      // line but still obscure the oven or anvil.
      const wide = upClose && ['Bakehouse', 'Smithy', 'Weaver'].includes(inspected.type);
      for (const side of wide ? [-1, 0, 1] : [0]) {
        const dir = target.clone();
        if (upClose) dir.y -= 0.6;
        dir.x += side * Math.cos(angle);
        dir.z -= side * Math.sin(angle);
        dir.sub(camera.position);
        ray.set(camera.position, dir.clone().normalize());
        ray.far = dir.length() - 0.15;
        for (const g of buildings.values()) {
          if (!g.visible || (upClose && g.userData.site === inspected.id)) continue;
          if (
            ray.intersectObjects(
              g.children.filter((child) => child.isMesh),
              false,
            ).length
          )
            g.visible = false;
        }
      }
      ray.far = Infinity;
    }
    paint(scene, camera);
    return angle;
  }
  return { render, follow, locate, tag, reset, magnify, rotate, pan };
}
