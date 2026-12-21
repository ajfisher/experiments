function world(canvas, onQuality) {
  const T = THREE,
    V = T.Vector3,
    D = Design,
    clamp = D.clamp;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const lens = createLens(renderer);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(44, 1, 0.035, 28);
  const ladder = createLadder();
  scene.add(ladder);
  const ray = new T.Raycaster(),
    keys = new Set(),
    stick = new T.Vector2();
  const pointer = new T.Vector2();
  const target = new T.Object3D();
  target.rotation.order = 'YXZ';
  let data,
    room,
    fir,
    decor,
    spill,
    visiblePieces,
    height,
    mode,
    oldRoom,
    viewAngle = 0,
    zoom = 1,
    paused = false;
  let stowed = false,
    circling = false,
    climbed = false,
    floorView,
    startSwing = -10,
    time = 0,
    frames = 0,
    elapsed = 0,
    last = 0;
  const constrained = !!(
    navigator.deviceMemory <= 4 ||
    navigator.hardwareConcurrency <= 4 ||
    !renderer.capabilities.isWebGL2
  );
  let quality = 'auto',
    low = constrained;
  let width = innerWidth,
    screen = innerHeight,
    switching = 0,
    autoScale = 1;

  // Capture the windows, mantel and lamps when the room or its lighting changes.
  // Filtering happens once, outside the draw loop. Exclude the tree and ladder.
  function reflect() {
    const hdr = !low && renderer.extensions.has('EXT_color_buffer_float');
    const texture = new T.WebGLCubeRenderTarget(low ? 64 : 256, {
      type: hdr ? T.HalfFloatType : T.UnsignedByteType,
    });
    const capture = new T.CubeCamera(0.1, 15, texture);
    capture.position.y = 1.57;
    const filter = new T.PMREMGenerator(renderer);
    const previous = scene.children.map((obj) => obj.visible);
    scene.children.forEach((obj) => {
      if (obj !== room.group) obj.visible = false;
    });
    // The cached shadow map may still contain the tree or ladder.
    const shadows = renderer.shadowMap.enabled;
    renderer.shadowMap.enabled = false;
    try {
      capture.update(renderer, scene);
      return filter.fromCubemap(texture.texture);
    } finally {
      renderer.shadowMap.enabled = shadows;
      scene.children.forEach((obj, i) => (obj.visible = previous[i]));
      texture.dispose();
      filter.dispose();
    }
  }
  let reflections, probeDay, probeFire, probeBrightness;
  function rebuild(force = false) {
    if (force || oldRoom !== data.room) {
      room?.dispose();
      oldRoom = data.room;
      room = createRoom(scene, data.room, low, !low && renderer.capabilities.isWebGL2 ? bakedRooms : null);
      probeDay = undefined;
    }
    if (data.day !== probeDay || data.fire !== probeFire || data.brightness !== probeBrightness) {
      probeDay = data.day;
      probeFire = data.fire;
      probeBrightness = data.brightness;
      reflections?.dispose();
      scene.environment = null;
      room.update(time, data.day, data.fire, data.brightness / 100);
      room.reflectLights(null);
      reflections = reflect();
      scene.environment = reflections.texture;
    }
    if (force || height !== D.sizes[data.size]) {
      height = D.sizes[data.size];
      fir?.dispose();
      spill?.dispose();
      fir = createFir(scene, height, low);
      spill = !low && renderer.capabilities.isWebGL2 ? illuminateBranches(fir.foliage) : null;
    }
    room.reflectLights(spill, height);
    renderer.shadowMap.enabled = !low;
    renderer.shadowMap.needsUpdate = true;
    onQuality(low);
  }
  function decorate(pieces = data.pieces, swing = false) {
    decor?.dispose();
    visiblePieces = pieces;
    decor = createDecor(scene, height, low, pieces);
    spill?.arrange(decor);
    startSwing = swing ? time : -10;
  }
  function setQuality(value) {
    quality = value;
    const next = value === 'low' || (value === 'auto' && constrained);
    frames = elapsed = 0;
    autoScale = 1;
    if (low !== next) {
      low = next;
      rebuild(true);
      decorate(visiblePieces);
    }
    resize();
  }
  const mobile = () => width <= 680 && screen > width;
  function frame() {
    const setup = mode === 'setup',
      playing = mode === 'play',
      portrait = mobile();
    const distance = clamp(height * 1.79, 2.4, 4.43);
    const eye = playing ? 1.575 : height * 0.61;
    let span = height > 3 ? 0.635 : 0.683;
    let centreX = setup ? 0.673 : 0.5,
      centreY = 0.465;
    if (portrait && setup) {
      const form = document.getElementById('setup').getBoundingClientRect();
      span = clamp((form.top / screen) * 0.78, 0.26, 0.52);
      centreX = 0.5;
      centreY = span * 0.55 + 0.052;
    } else if (setup && width < 980) {
      centreX = 0.728;
      span = Math.min(span, (0.55 * width) / screen);
    }
    if (playing) {
      const bottom = document.getElementById('dock').getBoundingClientRect().height;
      const space = screen - bottom - 78;
      span = clamp((space / screen) * 0.8, 0.32, 0.66);
      centreY = (space * 0.5 + 49) / screen;
      if (width > screen && screen <= 580) {
        centreY = 0.51;
        centreX = 0.4;
        span = 0.6;
      }
    }
    span = Math.min(span, (0.99 * width) / screen);
    target.position.set(Math.sin(viewAngle) * distance, eye, Math.cos(viewAngle) * distance);
    target.lookAt(0, height * 0.534, 0);
    // Object3D and cameras have opposite forward axes.
    target.rotateY(Math.PI);
    camera.fov = T.MathUtils.radToDeg(2 * Math.atan(height / (2 * span * distance)));
    camera.setViewOffset(width, screen, (0.5 - centreX) * width, (0.5 - centreY) * screen, width, screen);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  }
  function parkLadder() {
    // Tuck it against the far wall, beyond the circle swept by the camera.
    ladder.position.set(4.23, 0, -3.45);
    ladder.rotation.y = -0.54;
    ladder.visible = mode === 'play' && !stowed;
    renderer.shadowMap.needsUpdate = true;
  }
  function reset() {
    climbed = false;
    viewAngle = 0;
    zoom = 1;
    parkLadder();
    frame();
    switching = 0.5;
  }
  function resize() {
    width = innerWidth;
    screen = innerHeight;
    const density = Math.min(
      devicePixelRatio,
      low ? 1 : 1.65,
      Math.sqrt((low ? 1250000 : 3450000) / (screen * width)),
    );
    renderer.setPixelRatio(density * autoScale);
    renderer.setSize(width, screen, false);
    lens.resize(low ? 0 : canvas.width, canvas.height);
    if (!height) return;
    const pos = target.position.clone(),
      q = target.quaternion.clone();
    frame();
    if (mode === 'play') {
      target.position.copy(pos);
      target.quaternion.copy(q);
    }
  }
  function load(state, nextMode) {
    circling = false;
    mode = nextMode;
    data = state;
    paused = false;
    keys.clear();
    stick.set(0, 0);
    rebuild();
    decorate();
    reset();
    resize();
    camera.position.copy(target.position);
    camera.quaternion.copy(target.quaternion);
    camera.updateMatrixWorld();
  }
  function orbitStep(turnBy, step = 0) {
    const p = target.position;
    const next = D.circle(p, target.rotation.x, height, turnBy, climbed ? 0 : step);
    p.set(next.x, p.y, next.z);
    target.rotation.set(clamp(next.pitch, -1.42, 1.42), next.angle, 0);
    if (climbed) {
      // Bring the ladder along, and step down on the same side afterwards.
      ladder.rotation.y = next.angle;
      ladder.position.set(p.x / 1.14, 0, p.z / 1.14);
      const { x, z } = floorView.pos;
      const r = Math.min(4.48, Math.hypot(x, z));
      floorView.pos.set(Math.sin(next.angle) * r, floorView.pos.y, Math.cos(next.angle) * r);
      floorView.q.setFromEuler(new T.Euler(floorView.pitch, next.angle, 0, 'YXZ'));
    }
  }
  function circleTree(on) {
    if (circling === on) return;
    circling = on;
    if (climbed) {
      ladder.visible = !on;
      renderer.shadowMap.needsUpdate = true;
    }
    if (!on) return;
    const p = target.position;
    const r = Math.hypot(p.x, p.z);
    const aim = p.y + Math.tan(target.rotation.x) * r;
    const facing = (p.x * Math.sin(target.rotation.y) + p.z * Math.cos(target.rotation.y)) / r;
    const recentre = facing < 0.8 || aim < 0.1 * height || aim > height;
    if (recentre) target.rotation.x = Math.atan2(height * (climbed ? 0.83 : 0.53) - p.y, r);
    orbitStep(0);
    switching = recentre || facing < 0.999 || camera.position.distanceTo(p) > 0.01 ? 0.48 : 0;
  }
  function climb() {
    if (!climbed) {
      stowed = false;
      ladder.visible = !circling;
      floorView = {
        pos: target.position.clone(),
        q: target.quaternion.clone(),
        pitch: target.rotation.x,
        zoom,
      };
      const a = Math.atan2(target.position.x, target.position.z);
      ladder.rotation.y = a;
      const r = height * 0.46 + 0.61;
      ladder.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
      target.position.copy(ladder.position).multiplyScalar(1.14);
      target.position.y = 1.575 + clamp(Math.round((height - 1.7) / 0.26), 1, 7) * 0.26;
      target.lookAt(0, height * 0.83, 0);
      target.rotateY(Math.PI);
      zoom = 1;
    } else {
      target.position.copy(floorView.pos);
      target.quaternion.copy(floorView.q);
      zoom = floorView.zoom;
      parkLadder();
    }
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    climbed = !climbed;
    renderer.shadowMap.needsUpdate = true;
    switching = 0.85;
    return climbed;
  }
  function move(dt) {
    const down = (a, b) => Number(keys.has(a) || keys.has(b));
    const x = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + stick.x;
    const z = down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp') + stick.y;
    if (!(x || z)) return;
    if (circling) {
      const step = dt / Math.max(Math.hypot(x, z), 1);
      orbitStep(x * step * 0.92, z * step * 1.65);
      return;
    }
    if (climbed) return;
    const p = target.position;
    const move = new V(x, 0, z).applyAxisAngle(new V(0, 1, 0), target.rotation.y);
    p.addScaledVector(move, (dt * 1.87) / Math.max(move.length(), 1));
    const min = height * 0.39 + 0.21;
    const r = Math.hypot(p.x, p.z);
    if (r < min) {
      p.x *= min / r;
      p.z *= min / r;
    }
    const dx = p.x - ladder.position.x,
      dz = p.z - ladder.position.z;
    const space = Math.hypot(dx, dz);
    if (ladder.visible && space < 0.5 && space > 0) {
      p.x = ladder.position.x + (dx * 0.5) / space;
      p.z = ladder.position.z + (dz * 0.5) / space;
    }
    p.x = clamp(p.x, -4.48, 4.48);
    p.z = clamp(p.z, -4.48, 4.48);
  }
  function look(dx, dy) {
    if (mode !== 'play') {
      viewAngle -= dx * 0.006;
      frame();
      return;
    }
    const e = target.rotation,
      speed = 0.004 / zoom;
    if (circling) orbitStep((-dx * Math.max(0.004, 2.7 / width)) / zoom);
    else e.y -= dx * speed;
    e.x = clamp(e.x - dy * speed, -1.42, 1.42);
    e.z = 0;
    target.rotation.copy(e);
  }
  function magnify(delta) {
    zoom = clamp(zoom * Math.exp(-delta * 0.001), 0.74, 2.75);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  }
  // Ray march against the tapered envelope. The nearest entry is always on
  // the visible side, regardless of the foliage detail selected by the GPU.
  function pick(x, y, erase = false, top = false) {
    ray.setFromCamera(pointer.set((2 * x) / width - 1, 1 - (2 * y) / screen), camera);
    const r = ray.ray;
    const v = new V();
    let surface = Infinity,
      anchor = null;
    for (let t = 0; t < 10;) {
      r.at(t, v);
      const gap = Math.max(
        Math.hypot(v.x, v.z) - firRadius(v.y, height) - 0.035 * height,
        height * 0.14 - v.y,
        v.y - height,
      );
      if (gap < 0.003) {
        surface = t;
        anchor = D.anchor(Math.atan2(v.x, v.z), v.y / height);
        break;
      }
      t += gap * 0.8;
    }
    if (erase) {
      // Don't reach through the fir and remove a decoration on the far side.
      let closest = surface + 0.084 * height,
        piece;
      for (const hit of decor.picks) {
        const error = hit.end
          ? r.distanceSqToSegment(hit.point, hit.end, undefined, v)
          : r.distanceSqToPoint(hit.point);
        if (error > hit.radius ** 2) continue;
        const distance = (hit.end ? v : hit.point).distanceTo(r.origin);
        if (distance < closest) {
          closest = distance;
          piece = hit.p;
        }
      }
      return piece;
    }
    if (top && r.distanceSqToPoint(new V(0, height * 1.045, 0)) < (0.083 * height) ** 2) return [0, 255];
    if (!climbed && ladder.visible && ray.intersectObjects(ladder.children, false)[0]?.distance < surface)
      return 'ladder';
    return anchor;
  }
  function project(p) {
    const y = (height * p[1]) / 255,
      a = D.angle(p),
      r = firRadius(y, height) + 0.025;
    const v = new V(Math.sin(a) * r, y, Math.cos(a) * r).project(camera);
    const front = camera.position.x * Math.sin(a) + camera.position.z * Math.cos(a) > r;
    return [width * (0.5 + 0.5 * v.x), screen * (0.5 - 0.5 * v.y), front && v.z > 0 && v.z < 1];
  }
  function render() {
    room.update(time, data.day, data.fire, data.brightness / 100);
    decor.update(time, canvas.height, time - startSwing);
    spill?.update();
    renderer.render(scene, camera);
    if (!low) lens.expose(camera, height, mode === 'play' && !circling);
  }
  function tick(now) {
    const delta = (now - last) / 1000;
    last = now;
    const dt = Math.min(0.067, delta);
    time += dt;
    if (mode === 'orbit' && !paused) {
      viewAngle += dt * 0.123;
      frame();
    }
    if (mode === 'play') move(dt);
    switching -= dt;
    const weight = switching > 0 ? 1 - Math.exp(-dt * 7) : 1;
    camera.position.lerp(target.position, weight);
    camera.quaternion.slerp(target.quaternion, weight);
    render();
    // Ignore suspended tabs and isolated long shader compiles. Step down the
    // pixel budget first, then geometry/shadows only on sustained slow frames.
    if (quality === 'auto' && !document.hidden && delta > 0 && delta < 2) {
      frames++;
      elapsed += Math.min(0.25, delta);
      if (elapsed >= 4) {
        if (frames / elapsed < 24 && !low) {
          if (autoScale === 1) autoScale = 0.74;
          else {
            low = true;
            rebuild(true);
            decorate(visiblePieces);
          }
          resize();
        }
        frames = elapsed = 0;
      }
    }
  }
  return {
    keys,
    stick,
    load,
    decorate,
    resize,
    reset,
    look,
    magnify,
    pick,
    project,
    tick,
    setQuality,
    circleTree,
    get climbed() {
      return climbed;
    },
    climb,
    get stowed() {
      return stowed;
    },
    stow(value) {
      stowed = value;
      if (climbed) climb();
      else parkLadder();
    },
    get paused() {
      return paused;
    },
    pause(value) {
      paused = value;
    },
    refreshRoom: rebuild,
    changeHeight() {
      rebuild();
      decorate(visiblePieces);
      reset();
    },
    photo() {
      // Temporarily remove both the ladder and its cached shadow. Keep the
      // current framing, even when the photographer is standing on a step.
      const visible = ladder.visible;
      if (visible) {
        ladder.visible = false;
        renderer.shadowMap.needsUpdate = true;
      }
      try {
        render();
        return canvas.toDataURL('image/jpeg', 0.96);
      } finally {
        if (visible) {
          ladder.visible = true;
          renderer.shadowMap.needsUpdate = true;
        }
      }
    },
  };
}
