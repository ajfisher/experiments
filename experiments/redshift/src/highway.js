// Every carriageway has its own slab, parapets and height. The two
// traversals of the Bolte interchange are part of the same continuous mesh.
function deck(mesh, p, a, b, d, end, width, main, edge) {
  const near = (x, y = 0) => relative(a, x, y),
    far = (x, y = 0) => relative(b, x, y);
  const slab = main ? 1.5 : 1.15;
  mesh.quad(
    near(-width),
    near(width),
    far(width),
    far(-width),
    main ? p.asphalt[0] : p.asphalt[1],
    main ? 3 : 4,
    -width,
    d,
    width,
    end,
  );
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
        deck(mesh, p, prev, pt, length, length + span, width, false, p.glass);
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
  // Kings Way and the tram reservation carry straight on under the ramp.
  road(
    [
      [-671, 2.5, 709],
      [-823, 2, 892],
      [-1020, 2, 1120],
      [-1350, 4, 1480],
    ],
    8,
    false,
  );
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
  // Moray, Clarendon, City Rd, Whiteman, Normanby and Montague cross below.
  for (const [d, skew] of [
    [1320, 0.1],
    [1600, 0.32],
    [1790, -0.38],
    [1980, 0.57],
    [2180, -0.29],
    [2370, 0.18],
  ]) {
    const at = station(leg, d);
    road(
      [-150, 150].map((side) => {
        const v = relative(at, side, 0, side * skew);
        v[1] = 0.5;
        return v;
      }),
      5,
      false,
    );
  }
  // Montague ramp pair, and the braid between the local and express decks.
  road(
    [
      [-2015, 1, 1200],
      [-2150, 10, 1065],
      [-2340, 18, 1020],
      [-2530, 17, 977],
      [-2700, 10, 985],
      [-2910, 3, 993],
    ],
    4.3,
    false,
  );
  // The long span carries the ramp over our carriageway near 2.78 km.
  for (const [x, y, z] of [
    [-2150, 10, 1065],
    [-2250, 16, 1034],
    [-2340, 18, 1020],
    [-2470, 18, 987],
    [-2530, 17, 977],
    [-2640, 13, 980],
  ])
    mesh.box(x, 0, z, 2.6, y - 0.5, 2.6, p.rail);
  road(
    [
      [-2350, 1, 762],
      [-2390, 3, 902],
      [-2490, 4, 977],
      [-2660, 4, 1000],
      [-2910, 3, 1005],
    ],
    4,
  );
  road(
    [
      [-2050, 9, 964],
      [-2310, 11, 1010],
      [-2530, 10, 1030],
      [-2740, 5, 1039],
      [-2950, 3, 1035],
      [-3230, 2, 1000],
    ],
    4.5,
  );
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
  // Southbound CityLink descends past the M1, and the west feeder joins
  // the northbound deck at the end of the loop.
  road(
    [
      [-4050, 3, 1110],
      [-3810, 5, 1120],
      [-3660, 8, 1020],
      [-3595, 11, 952],
      [-3564, 14, 1080],
      [-3557, 16, 1160],
    ],
    5,
  );
  road(
    [
      [-3527, 16, 1160],
      [-3507, 12, 935],
      [-3486, 12, 800],
      [-3420, 10, 710],
      [-3230, 5, 737],
      [-2950, 2, 805],
    ],
    6.8,
  );
  // Rail sidings and freight containers below the Western Link viaduct.
  for (let i = 0; i < 24; i++) {
    const n = 2700 + i * 14;
    for (const j of [0, 2])
      mesh.quad([-3880, 1, n + j], [-2360, 1, n + 260 + j], [-2360, 1, n + 261 + j], [-3880, 1, n + 1 + j], p.rail);
    for (let k = 0; k < 8; k++) {
      const x = -3700 + ((i * 69 + k * 16) % 1080);
      mesh.box(x, 0, n + (x + 3880) * 0.17, 13, 4, 4, [p.mid, p.face, p.neon, p.glass][(k + i) % 4]);
    }
  }
}

function buildSector(mesh, leg, p, sprites, start, end) {
  const random = seeded(start + 13);
  const inside = (d) => d >= start && d < end;
  for (const [d] of [...leg.signs, ...leg.signals]) if (inside(d)) mesh.card(station(leg, d), sprites[d], 16);
  for (const [d] of leg.boards) if (inside(d)) mesh.card(station(leg, d), sprites[d], 5.6, -10);
  if (inside(leg.length)) mesh.card(station(leg, leg.length), sprites.finish, 16);
  for (const d of leg.flyovers)
    if (inside(d)) {
      const pt = station(leg, d);
      sideRoad(
        mesh,
        p,
        [-110, 110].map((x) => relative(pt, x, 8, x * 0.21)),
        6.3,
      );
      for (const side of [-1, 1]) {
        const [x, y, z] = relative(pt, side * 11, 0, side * 11 * 0.21);
        mesh.box(x, y - 5, z, 2, 13, 2, p.rail);
      }
    }
  for (const [d, type] of leg.landmarks)
    if (inside(d)) {
      const pt = station(leg, d);
      if (type === 'tram') mesh.card(pt, sprites.tram, 2.8, 9);
      if (type === 'tower') mesh.card(pt, sprites.tower, 13, 33);
      if (type === 'beam') {
        const beam = (x, y, depth) => relative(pt, x, y, depth);
        mesh.quad(beam(-18, 0, 0), beam(-14, 0, 0), beam(33, 52, 0), beam(29, 52, 0), '#ffdb31');
        mesh.quad(beam(-14, 0, 0), beam(-14, 0, 3), beam(33, 52, 3), beam(33, 52, 0), '#e89812');
      }
      if (type === 'bolte') {
        for (const side of [-12, 26]) {
          const [x, , z] = relative(pt, side);
          mesh.box(x, 0, z, 4.8, 120, 4.2, '#a4b9dc');
          mesh.box(x + 1.3, 0, z, 1.9, 120, 4.3, '#e0faff');
          mesh.box(x, 120, z, 0.85, 1, 0.85, '#ff2247');
        }
      }
    }

  for (let d = start ? start : -24; d < end; d += 8) {
    const a = station(leg, d),
      b = station(leg, d + 8);
    const zone = leg.sections[at(leg.sections, d)][2];
    const bridge = zone === 'bridge',
      elevated = ['bridge', 'viaduct', 'approach', 'rail', 'docks', 'loop'].includes(zone);
    deck(mesh, p, a, b, d, d + 8, 6.55, true, bridge ? '#a1f8ff' : p.mark);
    // Inbound deck to the right, separated by the tram tracks on Kings Way.
    const gap = oppositeDeck(leg, d);
    if (gap) {
      const shift = (pt) => ({ ...pt, x: pt.x + pt.dz * gap, z: pt.z - pt.dx * gap });
      deck(mesh, p, shift(a), shift(b), d, d + 8, 6.7, false, bridge ? '#a1f8ff' : p.glass);
    }
    if (!elevated) {
      const ground = zone === 'city' ? p.rail : p.land;
      const width = zone === 'merge' ? 28 : 110;
      mesh.quad(
        relative(a, -width, -0.32),
        relative(a, width, -0.32),
        relative(b, width, -0.32),
        relative(b, -width, -0.32),
        ground,
      );
    } else if (d % 48 === 0 && !(d >= 4590 && d <= 4810) && !bridge) {
      mesh.box(a.x, -1, a.z, 2.7, a.y, 2.7, p.rail);
    }
    if (d >= 344 && d < 1000)
      for (const across of [8.3, 9.7]) {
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
    if (zone === 'tube') {
      // Curved steel ribs and glass panels over the carriageway.
      const arch = (pt, t, offset = 0) => {
        const radius = offset ? 7.92 : 8.1;
        return relative(pt, radius * Math.cos(t), 0.5 + radius * Math.sin(t), offset);
      };
      for (let i = 0; i < 14; i++) {
        const u = (i * Math.PI) / 14,
          v = ((i + 1) * Math.PI) / 14;
        mesh.quad(arch(a, u), arch(a, v), arch(b, v), arch(b, u), i % 3 ? p.face : p.side);
        mesh.quad(arch(a, u, 0.1), arch(a, v, 0.1), arch(a, v, 0.85), arch(a, u, 0.85), i === 7 ? p.lamp : '#73deff');
      }
    }
    if (zone === 'gateway') {
      mesh.quad(relative(a, -9), relative(a, -8, 8), relative(b, -8, 8), relative(b, -9), '#e97428');
      if (d % 16 === 0) {
        const [x, y, z] = relative(a, 23);
        mesh.box(x, y, z, 2, 18, 2.1, '#f1263e');
      }
    }
    if (d >= 15760 && d < 17536)
      for (const side of [-1, 1]) {
        const l = side === 1 ? 22 : -8;
        mesh.quad(relative(a, l), relative(a, l, 4), relative(b, l, 4), relative(b, l), d % 32 ? p.rail : p.glass);
      }
    for (const side of [-1, 1]) {
      if (d % 40 === 0 && zone !== 'tube' && !leg.flyovers.some((z) => Math.abs(z - d) < 11) && !(d >= 2750 && d <= 2810))
        mesh.card(a, sprites['lamp' + side], 6.6, side * 6.85);
      if (d % 16 === 0 && bend(leg, d + 12) * side < -0.75) mesh.card(a, sprites['bend' + side], 1.35, side * 6.5, 1);
      const variant = Math.floor(random() * 5);
      const outer = side === 1 ? 26 : -11;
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
  if (r.distance > 5500) return;
  for (const { path, direction } of express) {
    const phase = r.flow * direction;
    for (let i = Math.ceil(-phase / 110); i * 110 + phase < path.at(-1)[0]; i++) {
      const d = i * 110 + phase;
      const j = at(path, d);
      const [a, start] = path[j],
        [b, end] = path[j + 1];
      if (Math.hypot(start.x - eye.x, start.z - eye.z) > 590) continue;
      const t = (d - a) / (b - a);
      const pt = { x: mix(start.x, end.x, t), y: mix(start.y, end.y, t), z: mix(start.z, end.z, t), dx: end.dx, dz: end.dz };
      car(pt, laneOf(Math.abs(i)), direction, Math.abs(i));
    }
  }
}
