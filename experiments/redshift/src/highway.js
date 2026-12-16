// Every carriageway has its own slab, parapets and height. The two
// traversals of the Bolte interchange are part of the same continuous mesh.
function deck(mesh, p, a, b, d, end, width, edge) {
  const near = (x, y = 0) => relative(a, x, y),
    far = (x, y = 0) => relative(b, x, y);
  const slab = 1.15;
  mesh.quad(near(-width), near(width), far(width), far(-width), p.asphalt[1], 4, -width, d, width, end);
  mesh.quad(near(-width, -slab), near(width, -slab), far(width, -slab), far(-width, -slab), p.side);
  for (const side of [-1, 1]) {
    const x = side * width;
    mesh.quad(near(x, -slab), near(x, 0.74), far(x, 0.74), far(x, -slab), p.rail, 6, 0, d, 1, end);
    mesh.quad(near(x, 0.74), near(x - side * 0.24, 0.74), far(x - side * 0.24, 0.74), far(x, 0.74), edge);
  }
}

// Secondary roads have simple 3D control points. Their alignment is scenic,
// independent of the mapped, playable centreline.
function sideRoad(mesh, p, points, width, piers = false, path) {
  let prev,
    length = 0,
    nextPier = 24;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(0, i - 1)],
      b = points[i],
      c = points[i + 1],
      e = points[Math.min(points.length - 1, i + 2)];
    const steps = Math.ceil(Math.hypot(c[0] - b[0], c[2] - b[2]) / 10);
    for (let j = i ? 1 : 0; j <= steps; j++) {
      const t = j / steps;
      const [x, y, z] = b.map(
        (v, k) => mix(v, c[k], ease(t)) + 0.5 * t * (1 - t) * ((1 - t) * (c[k] - a[k]) - t * (e[k] - v)),
      );
      const pt = { x, y, z };
      if (prev) {
        const span = Math.hypot(x - prev.x, z - prev.z);
        pt.dx = (x - prev.x) / span;
        pt.dz = (z - prev.z) / span;
        if (prev.dx === undefined) Object.assign(prev, { dx: pt.dx, dz: pt.dz });
        deck(mesh, p, prev, pt, length, length + span, width, p.glass);
        length += span;
        if (piers && length >= nextPier) {
          mesh.box(x, 0, z, 2.6, y - 0.6, 2.6, p.rail);
          nextPier += 48;
        }
      }
      path?.push([length, pt]);
      prev = pt;
    }
  }
}

function cityscape(mesh, leg, p, express = []) {
  if (leg.id !== 'mel') return;
  const road = (points, width = 6.25, piers = true) => sideRoad(mesh, p, points, width, piers);
  // Port land, Victoria Harbour and the channel under the bridge.
  mesh.quad([-8500, -1, -3000], [5000, -1, -3000], [5000, -1, 11000], [-8500, -1, 11000], p.land);
  mesh.quad([-4160, 0, 1460], [-2250, 0, 1460], [-2250, 0, 2080], [-4160, 0, 2080], p.glass, 5);
  mesh.quad([-6200, 0, 1480], [-4160, 0, 1570], [-4160, 0, 1860], [-6200, 0, 1790], p.glass, 5);
  mesh.quad([-2250, 0, 1460], [-1200, 0, 1250], [-1200, 0, 1360], [-2250, 0, 1610], p.glass, 5);
  // Street grid below the viaduct. These are flat streets with no parapets.
  for (const line of melbourne.streets) {
    const path = [];
    let length = 0;
    for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i - 1],
        [u, v] = line[i];
      const span = Math.hypot(u - x, v - z);
      if (!span) continue;
      const a = { x, y: 0.22, z, dx: (u - x) / span, dz: (v - z) / span };
      const b = { ...a, x: u, z: v };
      mesh.quad(relative(a, -4), relative(a, 4), relative(b, 4), relative(b, -4), p.asphalt[1], 4, -6, 0, 2, span);
      if (!path.length) path.push([0, a]);
      length += span;
      path.push([length, b]);
    }
    if (length > 190) {
      for (let i = 1; i < path.length; i++) {
        const [a, pt] = path[i - 1],
          [b, end] = path[i];
        for (const side of [-1, 1]) {
          const x = side * 4;
          mesh.quad(relative(pt, x), relative(pt, x + side * 1.2), relative(end, x + side * 1.2), relative(end, x), p.rail);
        }
        if (Math.floor(a / 36) !== Math.floor(b / 36)) {
          const [x, y, z] = relative(pt, 5);
          mesh.box(x, y, z, 0.2, 5, 0.2, p.rail);
          mesh.box(x, y + 5, z, 1, 0.45, 1, p.lamp);
        }
      }
    }
    if (length > 320) express.push({ path, direction: 1, lanes: 1 });
  }
  const branch = (link, points) => {
    const node = connections(leg).find((j) => j.link === link);
    const path = [];
    sideRoad(mesh, p, points, node.branchHalf, false, path);
    express.push({ path, node });
  };
  const joint = (link, away = 0, out = 0) => {
    const j = connections(leg).find((j) => j.link === link);
    return relative(station(leg, j.d + (j.entry ? -away : away)), j.branchX + j.side * out);
  };
  branch('city', [
    joint('city'),
    joint('city', 6, 0.9),
    joint('city', 16, 2.3),
    [-703, 2.7, 736],
    [-719, 2.6, 765],
    [-823, 2, 892],
    [-1020, 2, 1120],
    [-1350, 4, 1480],
  ]);
  // M1 decks emerge parallel on the right. Through lanes stay west when
  // Ramp N peels off to the left. Both pass beneath the returning loop.
  for (const [shift, height] of [
    [0, 0],
    [16, -1],
  ]) {
    const path = [];
    express.push({ path, direction: shift ? -1 : 1 });
    sideRoad(
      mesh,
      p,
      [
        [-360, 4, 865],
        [-625, 10, 815],
        [-838, 11, 798],
        [-1130, 11, 737],
        [-1370, 12, 773],
        [-1660, 11, 850],
        [-1950, 11, 912],
        [-2200, 11, 980],
        [-2510, 10, 1041],
        [-2810, 8, 1058],
        [-3130, 4, 1027],
        [-3450, 2, 967],
        [-3760, 2, 902],
        [-4390, 4, 731],
        [-5800, 18, 310],
      ].map(([x, y, z]) => [x, y + height, z + shift]),
      7,
      true,
      path,
    );
  }
  // The CityLink collector comes from the right, crosses the local
  // lanes at Montague, then descends to join from the left. Leave an
  // uninterrupted span above both carriageways at the crossover.
  const rampPoint = (d, x, height) => {
    const pt = station(leg, d);
    return relative(pt, x, height - pt.y);
  };
  road(
    [
      rampPoint(2438, -87, 1),
      rampPoint(2478, -39, 2),
      rampPoint(2510, -26, 2),
      rampPoint(2700, -25, 5),
      rampPoint(2838, -14, 9),
    ],
    4,
  );
  branch('west', [
    joint('west'),
    joint('west', 6, 0.9),
    joint('west', 16, 2),
    [-2560, 5, 1027],
    [-2680, 6, 1036],
    [-2810, 6, 1044],
    [-2980, 5, 1040],
  ]);
  branch('collector', [
    rampPoint(2116, 29, 11),
    rampPoint(2290, 28, 14),
    rampPoint(2390, 24, 18),
    rampPoint(2487, 0, 19),
    rampPoint(2585, -14, 18),
    rampPoint(2792, -14, 12),
    rampPoint(2929, -13, 8),
    rampPoint(3062, -12, 5),
    joint('collector', 42, 4),
    joint('collector', 14, 2),
    joint('collector', 6, 0.9),
    joint('collector'),
  ]);
  for (const [d, offset, h] of [
    [2585, -14, 18],
    [2650, -14, 16],
    [2720, -14, 14],
    [2929, -13, 8],
    [2990, -13, 6],
    [3062, -12, 5],
  ]) {
    const [x, y, z] = rampPoint(d, offset, h);
    mesh.box(x, 0, z, 2.6, y - 0.5, 2.6, p.rail);
  }
  // The two lit West Gate portals straddle the parallel decks.
  for (const d of [2250, 2410]) {
    const pt = station(leg, d);
    function arch(t, dy) {
      return relative(pt, 27 + 19 * Math.cos(t), 19 * Math.sin(t) + dy, -Math.cos(t) * 7);
    }
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 24,
        b = ((i + 1) * Math.PI) / 24;
      mesh.quad(arch(a, -1), arch(a, 1.4), arch(b, 1.4), arch(b, -1), '#adbed6');
      mesh.quad(arch(a, -1.5), arch(a, -1), arch(b, -1), arch(b, -1.5), '#499eff');
    }
  }
  // Keep the mapped bends of the West Gate interchange. Fan out the
  // parallel roads for the wider arcade lanes and match each deck height.
  const ramps = melbourne.ramps;
  branch('todd', [
    joint('todd'),
    joint('todd', 6, 0.9),
    joint('todd', 16, 2),
    ...ramps.todd.map(([x, z]) => [x, 2.1, z + 4]),
  ]);
  branch('feeder', [
    ...ramps.feeder.slice(0, -2).map(([x, z]) => [x - 6, clamp(10 + (z - 850) * 0.02, 10, 14), z]),
    joint('feeder', 36, 4),
    joint('feeder', 15, 2),
    joint('feeder', 6, 0.9),
    joint('feeder'),
  ]);
  road(
    [[-3524, 16, 1157], [-3513, 14, 1010], ...ramps.out.map(([x, z], i) => [x + 10, Math.max(2, 12 - i * 0.9), z])],
    4.1,
    false,
  );
  road(
    ramps.in.map(([x, z], i) => [x + 11, Math.max(3, 16 - i * 1.2), z + 12]),
    3.9,
    false,
  );
  westgate(mesh, leg, p, express);
}

function buildSector(mesh, leg, p, sprites, start, end) {
  architecture(mesh, leg, p, start, end);
  essendon(mesh, leg, p, sprites, start, end);
  junctions(mesh, leg, p, sprites, start, end);
  const random = seeded(start + 13);
  const inside = (d) => d >= start && d < end;
  for (const [d] of [...leg.signs, ...leg.signals])
    if (inside(d)) mesh.card(station(leg, d), sprites[d], Math.max(16, section(leg, d).half * 2.28), section(leg, d).centre);
  for (const [d] of leg.boards) if (inside(d)) mesh.card(station(leg, d), sprites[d], 5.6, section(leg, d).left - 2.8);
  if (inside(leg.length)) mesh.card(station(leg, leg.length), sprites.finish, 16);
  for (const { d, skew = 0, width = 6.3, foot } of leg.flyovers) {
    if (!inside(d)) continue;
    const pt = station(leg, d);
    const point = (x, h = 8, offset = 0) => relative(pt, x, h, x * skew + offset);
    sideRoad(mesh, p, [point(-110), point(110)], foot ? 1.7 : width);
    // Keep the piers beyond both decks, including the slip lanes.
    for (const across of [-16, 31]) {
      const [x, y, z] = point(across, 0);
      const size = foot ? 1.1 : 2;
      mesh.box(x, y - 5, z, size, 12, size, p.rail);
    }
    if (foot) {
      for (const edge of [-1.7, 1.7]) {
        const post = (x, y) => point(x, y, edge);
        for (let x = -66; x < 66; x += 3)
          mesh.quad(post(x, 8.6), post(x + 0.13, 8.6), post(x + 0.13, 10.4), post(x, 10.4), p.rail);
        for (const h of [9.45, 10.28])
          mesh.quad(post(-66, h), post(66, h), post(66, h + 0.15), post(-66, h + 0.15), '#51decb');
      }
    }
  }
  for (const { d, skew = 0, rail } of leg.underpasses || []) {
    if (!inside(d)) continue;
    const pt = station(leg, d);
    const point = (x, z, h = 0) => relative(pt, x, h - 8, x * skew + z);
    const strip = (z, w, h, col) =>
      mesh.quad(point(-100, z - w, h), point(100, z - w, h), point(100, z + w, h), point(-100, z + w, h), col);
    strip(0, rail ? 6 : 11, 0, p.asphalt[1]);
    if (rail) {
      for (let x = -100; x < 100; x += 1.5)
        mesh.quad(point(x, -5, 0.03), point(x + 0.3, -5, 0.03), point(x + 0.3, 5, 0.03), point(x, 5, 0.03), p.side);
      for (const z of [-3.5, -1.8, 1.8, 3.5]) strip(z, 0.08, 0.08, p.rail);
    } else for (const z of [-10, 0, 10]) strip(z, 0.12, 0.03, p.mark);
    for (const x of [0, oppositeDeck(leg, d)])
      for (const z of [-14, 14]) {
        const [u, y, v] = point(x, z);
        mesh.box(u, y - 1, v, 3, 8, 3, p.rail);
      }
  }
  for (const [d, type] of leg.landmarks)
    if (inside(d)) {
      const pt = station(leg, d);
      if (type === 'tram') mesh.card(pt, sprites.tram, 2.8, 10.3);
      if (type === 'tower') mesh.card(pt, sprites.tower, 13, 33);
    }
  const bolte = leg.landmarks.find(([, kind]) => kind === 'bolte')?.[0];
  for (let d = start ? start : -24; d < end; d += 8) {
    const a = station(leg, d),
      b = station(leg, d + 8);
    const zone = leg.sections[at(leg.sections, d)][2];
    const bridge = zone === 'bridge',
      elevated = (d >= 9000 && d < 9450) || ['bridge', 'viaduct', 'approach', 'rail', 'docks', 'loop'].includes(zone);
    const s = section(leg, d);
    carriageway(mesh, leg, p, d, a, b, bridge ? '#a1f8ff' : p.mark);
    // Inbound deck to the right, separated by the tram tracks on Kings Way.
    const gap = oppositeDeck(leg, d);
    if (gap) {
      const shift = (pt) => ({ ...pt, x: pt.x + pt.dz * gap, z: pt.z - pt.dx * gap });
      deck(mesh, p, shift(a), shift(b), d, d + 8, gap === 18.5 ? 8.4 : 6.7, bridge ? '#a1f8ff' : p.glass);
    }
    const cutting = leg.underpasses?.find(({ d: z }) => Math.abs(z - d) < 96);
    if (!elevated) {
      const ground = zone === 'city' ? p.rail : p.land;
      const width = zone === 'merge' ? 28 : 110;
      // Slope the ground down to the road/rail cutting while the
      // playable and opposing decks carry straight on across the gap.
      const level = (at) => {
        if (cutting) return -0.32 - 9 * clamp((88 - Math.abs(cutting.d - at)) / 32, 0, 1);
        // Let the Flemington ramp rise from Mt Alexander Road alongside the motorway.
        if (zone === 'gateway') return -0.32 - 6 * clamp((9680 - at) / 225, 0, 1);
        return -0.32;
      };
      const h = level(d),
        k = level(d + 8);
      mesh.quad(relative(a, -width, h), relative(a, width, h), relative(b, width, k), relative(b, -width, k), ground);
    } else if (
      d % 48 === 0 &&
      !(d >= 4590 && d <= 4810) &&
      !(d >= 9305 && d <= 9368) &&
      !bridge &&
      ![6656, 6768, 7222, 7830, 8315, 8962].some((z) => Math.abs(z - d) < 26)
    ) {
      mesh.box(a.x, -1, a.z, 2.7, a.y, 2.7, p.rail);
    }
    if (d >= 328 && d < 992)
      for (const across of [9.6, 11]) {
        mesh.quad(
          relative(a, across, 0),
          relative(a, across + 0.12, 0),
          relative(b, across + 0.12, 0),
          relative(b, across, 0),
          p.mark,
        );
        mesh.quad(
          relative(a, across, 5),
          relative(a, across + 0.05, 5),
          relative(b, across + 0.05, 5),
          relative(b, across, 5),
          p.side,
        );
      }
    if (d >= 15760 && d < 17536)
      for (const side of [-1, 1]) {
        if (side === 1 && d >= 16700) continue;
        if (side < 0 && s.prev && !s.prev.entry && d - s.prev.d < 176) continue;
        const l = side === 1 ? 28 : s.left - 0.45;
        mesh.quad(relative(a, l), relative(a, l, 4), relative(b, l, 4), relative(b, l), d % 32 ? p.rail : p.glass);
      }
    for (const side of [-1, 1]) {
      const kerb = side < 0 ? s.left : s.right;
      if (
        d % 40 === 0 &&
        !(bolte && Math.abs(d - bolte) <= 245) &&
        !(d >= 6745 && d <= 6820) &&
        zone !== 'tube' &&
        !leg.flyovers.some(({ d: z, width = 6.3, skew = 0 }) => Math.abs(z - d) < width + 5 + Math.abs(skew) * 13) &&
        !(d >= 2430 && d <= 2550)
      )
        mesh.card(a, sprites['lamp' + side], 6.6, kerb + side * 0.35);
      if (d % 16 === 0 && bend(leg, d + 12) * side < -0.75) mesh.card(a, sprites['bend' + side], 1.35, kerb, 1);
      if (side > 0 ? d >= 16700 && d < 20500 : d >= 18700 && d < 20864) continue;
      if (cutting && Math.abs(cutting.d - d) < 88) continue;
      if (zone === 'city' && leg.signals.some(([z]) => Math.abs(z - d) < 18)) continue;
      // Leave the immediate verge clear at outer on- and off-ramps.
      const link = s.prev && !s.prev.entry && d - s.prev.d < 205 ? s.prev : s.next?.entry ? s.next : null;
      if (link && !link.link && link.side === side && Math.abs(link.d - d) < 205) continue;
      const variant = Math.floor(random() * 5);
      const outer = side === 1 ? 29 : Math.min(-11, s.left - 2);
      if (zone === 'city' && d % 32 === 0 && (d > 400 || side > 0)) {
        const [x, y, z] = relative(a, outer + side * 10);
        mesh.tower(x, y - 2, z, 14, 14 + random() * 25, 15, p.face);
      }
      if (['park', 'suburb', 'city'].includes(zone) && d % 16 === 0)
        mesh.card(a, sprites['tree' + variant], 5 + variant, outer + side * random() * 3);
      if (zone === 'suburb' && d % 32 === 0) mesh.card(a, sprites.house, 12, outer + side * 14);
      if (zone === 'airfield' && d % 144 === 0)
        mesh.card(a, side === 1 ? sprites.runway : sprites.hangar, 32, outer + side * 19);
      if (zone === 'terminal' && d % 32 === 0) mesh.card(a, sprites.terminal, 28, side * 24);
    }
  }
}

// Cars on separate decks can be seen from above and from the side as the
// player loops around. Keep these out of the scoring and collision model.
function oppositeDeck(leg, d) {
  return leg.opposing?.find(([start, end]) => d >= start && d < end)?.[2];
}
function passingTraffic(mesh, leg, express, r, eye, p) {
  function car(pt, offset, direction, id) {
    const colour = [p.rail, '#ffe4bf', p.glass, '#e85749', '#66aab3'][id % 5];
    const top = id % 4 === 0 ? 1.98 : 1.55;
    const point = (x, y, z) => relative(pt, x + offset, y, z * direction);
    function ring(width, height, length) {
      return [
        point(-width, height, -length),
        point(width, height, -length),
        point(width, height, length),
        point(-width, height, length),
      ];
    }
    function join(a, b, ink) {
      for (let i = 0; i < 4; i++) mesh.quad(a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i], ink);
    }
    const waist = ring(1, 1.02, 2.2),
      roof = ring(0.79, top, 1.31);
    join(ring(1, 0.18, 2.2), waist, colour);
    mesh.quad(...waist, colour);
    join(ring(0.95, 1.02, 1.84), roof, p.side);
    mesh.quad(...roof, colour);
    for (const side of [-1, 1]) {
      const lamp = (x, y) => point(x, y, side * 2.24);
      for (const s of [-1, 1])
        mesh.quad(lamp(s * 0.36, 0.64), lamp(s, 0.64), lamp(s, 1), lamp(s * 0.36, 1), side > 0 ? '#ffffda' : '#ff2646');
    }
  }
  const laneOf = (i) => (((i * 7 + Math.floor(i / 4)) % 3) - 1) * lane;
  const first = Math.ceil((r.distance + r.flow) / 93);
  for (let i = first; i < first + 6; i++) {
    const d = i * 93 - r.flow;
    const gap = oppositeDeck(leg, d);
    if (gap) car(station(leg, d), gap + laneOf(i), -1, i);
  }
  if (r.distance > 9000) return;
  function onPath(path, d) {
    const j = at(path, d);
    const [a, start] = path[j],
      [b, end] = path[j + 1];
    if (Math.hypot(start.x - eye.x, start.z - eye.z) > 590) return null;
    const t = (d - a) / (b - a);
    return { x: mix(start.x, end.x, t), y: mix(start.y, end.y, t), z: mix(start.z, end.z, t), dx: end.dx, dz: end.dz };
  }
  for (const { path, direction, lanes, node } of express) {
    if (node) {
      // A car that no longer occupies the raceway carries on along
      // the adjoining road, with the same clock and launch position.
      const k = connections(leg).indexOf(node);
      const length = path.at(-1)[0];
      for (let i = r.first; i < r.traffic.length; i++) {
        const v = r.traffic[i],
          along = v.d + r.flow - node.d;
        const d = node.entry ? length + along : along;
        if (d >= length) break;
        if (d < 0 || v.wrecked || !v.route) continue;
        if (v.route[k + (node.entry ? 1 : 0)] === null || v.route[k + (node.entry ? 0 : 1)] !== null) continue;
        const pt = onPath(path, d);
        if (pt) car(pt, 0, 1, i);
      }
      continue;
    }
    const phase = r.flow * direction;
    for (let i = Math.ceil(-phase / 110); i * 110 + phase < path.at(-1)[0]; i++) {
      const d = i * 110 + phase;
      const pt = onPath(path, d);
      if (!pt) continue;
      car(pt, lanes === 1 ? 0 : laneOf(Math.abs(i)), direction, Math.abs(i));
    }
  }
}
