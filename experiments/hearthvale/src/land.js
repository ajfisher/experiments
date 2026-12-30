// Paths, building plots and the relief share one coordinate system. Distances are
// in miniature units. Only the seed and landscape need to travel with a save.
const Land = (() => {
  const { sin, cos, PI, hypot, atan2 } = Math;
  const kinds = ['River valley', 'Pine highlands', 'Sheltered coast'];
  const names = [
    'Alder',
    'Ash',
    'Bramble',
    'Briar',
    'Clover',
    'Elder',
    'Fern',
    'Fox',
    'Hazel',
    'Holly',
    'Lark',
    'Little',
    'Moss',
    'Oak',
    'Rose',
    'Thorn',
    'West',
    'Willow',
  ];
  const endings = [
    'brook',
    'bury',
    'dale',
    'field',
    'ford',
    'haven',
    'hill',
    'mead',
    'mere',
    'mill',
    'stead',
    'wick',
    'wood',
  ];
  const firstSeed = 1729;
  function random(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  function make(seed, kind, revision = 2) {
    const roll = random(seed),
      jitter = (v) => (2 * roll() - 1) * v;
    const pick = (a) => a[Math.floor(roll() * a.length)];
    const original = seed === firstSeed && !kind;
    const name = original ? 'Hearthvale' : pick(names) + pick(endings);
    const phase = jitter(1.6),
      bend = jitter(0.12);
    const high = kind === 1,
      coast = kind === 2;
    // Keep the first view and previous saves stable. Use an independent
    // stream for the street plan, meanders and topography.
    const design = random(Math.imul(seed ^ 921, 18687) ^ (kind * 4189));
    const varied = revision >= 1 && !original;
    const fresh = revision >= 2 && !original;
    const terrain = random(Math.imul(seed ^ 7631, 901243) ^ Math.imul(kind + 7, 25731));
    const alternate = fresh && terrain() < 0.53;
    const shore = fresh ? Math.floor(terrain() * 4) : 0;
    const entry = fresh ? terrain() * 1.86 - 0.91 + (terrain() < 0.48 ? PI : 0) : -0.42;
    const waterside = (coast
      ? ['Sandy shore', 'Sheltered bay', 'Tidal islands', 'Headland']
      : ['Meander', 'Broadwater', 'Water meadows', 'Braided river'])[shore];
    const bay = terrain() * 17 - 8.5;
    const island = (terrain() < 0.5 ? 1 : -1) * (6.8 + terrain() * 3);
    const slant = (terrain() - 0.5) * 0.27;
    const bump = (z, mid, scale) => 1 / (1 + ((z - mid) / scale) ** 2);
    const plan = varied ? Math.floor(design() * 3) : 0;
    const pattern = (alternate
      ? ['Oval green', 'Crescent lanes', 'Stepped street']
      : ['Market ring', 'Riverside rows', 'Long street'])[plan];
    const creek =
      plan === 1 ? (x) => -8.35 - 0.21 * sin(x * 0.8 + phase) - Math.max(0, x - 5.8) * 0.31 : null;
    const branch = varied && !coast && (plan === 2 || shore === 3);
    const flow = varied ? 0.56 + 0.77 * design() : 1;
    const bankShift = (z) => {
      if (!fresh) return 0;
      const curve = shore === 1 ? 3.72 * bump(z, bay, 5.1) - 3.2 :
        shore === 3 ? -4.1 * bump(z, bay, 4.3) : 1.35 * sin(z * 0.39 + phase);
      // Keep a straight landing at the bridge and fishing platform.
      return curve * Math.min(1, Math.max(0, (Math.abs(z) - 3) / 4)) + slant * z;
    };
    const bank = (z) =>
      Math.min(
        -9.68 - Math.max(0, Math.abs(z) - 10) * 0.29,
        -11.5 +
          (varied ? 1.95 : 1.32) * sin(z * 0.27 + phase) +
          z * (0.1 + bend) +
          (coast ? 0.65 * sin(z * 0.54) : 0) + bankShift(z),
      );
    const width = (z) => coast ? 95 : (high ? 3.7 : 5.1) * flow +
      0.65 * cos(z * 0.42 + phase) + (shore === 1 ? 5.5 * bump(z, bay, 4.7) : 0);
    const river = (x, z) => {
      const near = bank(z),
        far = near - width(z);
      let d = Math.max(x - near, far - x);
      if (creek && x >= near - 1.2) d = Math.min(d, Math.abs(z - creek(x)) - 0.86);
      if (branch && z < -1) {
        // A split in the current forms a wooded island above the bridge.
        const split = Math.min(1, (-1 - z) * 0.21);
        const bend = split * (3.7 + 1.45 * sin(z * 0.39 + phase));
        d = Math.min(d, Math.abs(x - far + bend - 0.84) - 1.38);
      }
      if (coast && (shore === 2 || shore === 3)) {
        // A pair of offshore islets, beyond the end of the pier.
        d = Math.max(d, 2.7 - hypot((x + 18.5) * 1.17, (z - island) * 0.69),
          1.51 - hypot(x + 22.3, z - island * 0.52));
      }
      if (!coast && shore === 2) {
        // Floodplain pools on the far bank, well clear of the road.
        d = Math.min(d, hypot((x + 19) * 0.67, z - island) - 2.85);
      }
      return d;
    };
    const shelf = design() < 0.5 ? -1 : 1;
    const lift = varied ? (high ? 1.95 : 1.03) * (0.6 + design() * 0.7) : 0;
    const hillX = fresh ? terrain() * 13 - 6.5 : -3.8;
    const hillZ = fresh ? shelf * (4 + terrain() * 4) : -6.3;
    const level = (x, z) => {
      const d = hypot(x, z),
        r = river(x, z);
      const hills = Math.max(0, d - 17);
      const knoll = Math.max(0, 1 - ((x - hillX) ** 2 + (z - hillZ) ** 2) / 25);
      const relief =
        sin(x * 0.31 + phase) * cos(z * 0.24) +
        0.55 * cos(z * 0.51 + x * 0.22) +
        0.45 * sin(x * 0.69 - z * 0.33);
      const land =
        0.62 +
        knoll * knoll * 0.86 +
        relief * 0.14 +
        lift * Math.min(1, Math.max(0, (shelf * z - 2) / 8)) +
        (high && varied ? Math.max(0, Math.min(1, (d - 12) / 8)) * (1.7 + 0.78 * relief) : 0) +
        Math.min(hills * 0.126, 1.5) * (high ? 2.1 : 1) * (1.35 + 0.72 * relief) +
        Math.min(1, Math.max(0, (d - 19) * 0.07)) *
          (high ? 6 : 2.4) *
          (1 + sin(z * 0.14 + phase) * cos(x * 0.19));
      const lowBank = Math.min(1, Math.max(0, (r - 1.4) / 3));
      if (high && varied && x < bank(z) - width(z)) {
        const quarry = sites[wild];
        const slope = Math.min(1, Math.max(0, (hypot(x - quarry.x, z - quarry.z) - 2.6) / 2.9));
        return 0.66 + (land - 0.66) * slope * lowBank;
      }
      return -0.5 + (1.16 + (land - 0.66) * lowBank) * Math.min(1, Math.max(0, (r + 0.92) / 2.05));
    };
    const points = [],
      edges = [],
      sites = [];
    // Neighbouring plot IDs produce correlated first draws. Deal each
    // street a shuffled set of designs without changing the terrain stream.
    const designRoll = random(Math.imul(seed ^ (kind + 17), 31847));
    const styles = Array.from({ length: 18 }, (_, i) => i);
    function houseStyle() {
      return styles.splice(Math.floor(designRoll() * styles.length), 1)[0];
    }
    function node(x, z, from) {
      const id = points.length;
      points.push({ x, z });
      if (from != null) edges.push([from, id]);
      return id;
    }
    function plot(type, x, z, near, required = 0, angle = 0) {
      const id = sites.length;
      const front = type === 'Field' ? 2.65 : 1.8;
      const door = near == null ? 0 : node(x + sin(angle) * front, z + cos(angle) * front, near);
      const label =
        type === 'Cottage'
          ? [
              'Rose',
              'Wren',
              'Ivy',
              'Birch',
              'Pear',
              'Hare',
              'Acorn',
              'Dove',
              'Honey',
              'Beech',
              'Plum',
              'Mallow',
              'Fern',
              'Oak',
            ][sites.filter((s) => s.type === type).length] + ' Cottage'
          : type === 'Field'
            ? ['West', 'North', 'East', 'South', 'Lower', 'Upper', 'Far'][
                sites.filter((s) => s.type === type).length
              ] + ' Field'
            : type;
      sites.push({ id, type, label, x, z, angle, door, required });
      if (type === 'Cottage') sites[id].style = houseStyle();
    }
    node(0, 0);
    plot('Market green', 0, 0, null);
    const ring = [];
    const layout = random(fresh ? Math.imul(seed ^ 715, 129783) : seed ^ 715);
    const special = original
      ? [1, 10]
      : [
          [2, 8],
          [4, 1],
          [7, 2],
          [10, 5],
        ][Math.floor(layout() * 4)];
    const places = [1, 2, 4, 5, 7, 8, 10, 11];
    const drawPlot = () => places.splice(Math.floor(terrain() * places.length), 1)[0];
    const [inn, oven, mill] = fresh ? [drawPlot(), drawPlot(), drawPlot()] : [...special, 11];
    const turn = original || plan ? 0 : (layout() - 0.5) * 0.25;
    // Indexing by the same twelve junctions keeps routes and building IDs
    // independent of whether this is a green or a pair of facing streets.
    const rowX = [0, 2.15, 6.35, 6.35, 6.35, 2.15, 0, -2.15, -6.35, -6.35, -6.35, -2.15];
    const rowZ = [-3.55, -3.55, -3.55, 0, 3.55, 3.55, 3.55, 3.55, 3.55, 0, -3.55, -3.55];
    const shift = plan ? (design() - 0.5) * 0.82 : 0;
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6 + turn + ((i % 3) - 1) * 0.041 + jitter(0.027),
        r = 4.99 + jitter(0.34);
      const x = sin(a) * (alternate && !plan ? 1.087 : 1),
        z = -cos(a) * (alternate && !plan ? 0.843 : 1);
      const slot = plan === 2 ? (i + 9) % 12 : i;
      const sx = rowX[slot],
        sz = rowZ[slot] + shift + (!alternate ? 0 : plan === 1
          ? 1.27 * (sx / 6.35) ** 2 - 0.21 : 0.168 * sx);
      const u = plan === 1 ? sx : plan === 2 ? -sz : x * r;
      const w = plan === 1 ? sz : plan === 2 ? sx : z * r;
      const n = node(u, w, i % 3 ? null : 0);
      if (i) edges.push([n, ring[i - 1]]);
      ring.push(n);
      if (i % 3) {
        const radius = r + 2.22 + jitter(0.19);
        const t =
          i === inn
            ? 'The Stag Inn'
            : i === oven
              ? 'Bakehouse'
              : i === mill
                ? 'Windmill'
                : 'Cottage';
        if (plan) {
          const sign = Math.sign(rowZ[slot]),
            setback = sign * (2.03 + design() * 0.52);
          const face = plan === 1 ? (sign < 0 ? 0 : PI) : (sign * PI) / 2;
          plot(
            t,
            u + (plan === 1 ? jitter(0.23) : -setback),
            w + (plan === 2 ? jitter(0.23) : setback),
            n,
            0,
            face + jitter(0.12),
          );
        } else plot(t, x * radius, z * radius, n, 0, atan2(-x, -z) + jitter(0.15));
      }
    }
    edges.push([ring[11], ring[0]]);
    // Streets grow out from the green. A plot faces its street, including on
    // the far side of a bend. All walks end outside the front door.
    for (const [spoke, rows] of [
      [
        3,
        [
          ['Cottage', 0, 'Smithy', 25],
          ['Field', 0, 'Field', 31],
        ],
      ],
      [
        0,
        [
          ['Weaver', 31, 'Cottage', 23],
          ['Field', 0, 'Field', 33],
        ],
      ],
      [
        6,
        [
          ['Cottage', 0, 'Cottage', 27],
          ['Field', 0, 'Cottage', 34],
        ],
      ],
    ]) {
      const a = (spoke * PI) / 6 + turn + (plan ? 0 : jitter(0.105)),
        x = sin(a),
        z = -cos(a);
      let near = ring[spoke];
      for (const [i, row] of rows.entries()) {
        const r =
          (i ? 15.8 : 10.76) + jitter(0.32) + (plan ? (creek && spoke === 0 ? 1.5 : design() * 1.5) : 0);
        const kink = plan && i ? (design() - 0.5) * 2.4 : 0;
        const px = x * r + z * kink,
          pz = z * r - x * kink;
        near = node(px, pz, near);
        for (const side of [-1, 1]) {
          const [t, req] = row.slice(side < 0 ? 0 : 2);
          const w = (t === 'Field' ? 3.45 : 2.5) + jitter(0.2);
          plot(
            t,
            px + side * z * w,
            pz - side * x * w,
            near,
            req,
            atan2(-side * z, side * x) + jitter(0.09),
          );
        }
      }
    }
    const bz = 0.85 + jitter(0.44),
      bx = bank(bz) + 1.35;
    const approach = node(-7.75, bz * 0.56, ring[9]),
      pier = node(bx, bz, approach);
    const end = coast ? bx - 4 : bank(bz) - width(bz) - 1.43;
    const middle = (end + bx) / 2;
    const landing = coast ? pier : node(middle, bz, pier);
    const far = node(end, bz, landing);
    if (high && varied) plot('Quarry', end - 1.65, bz, null, 0, PI / 2);
    else plot(coast ? 'Fishing pier' : 'Woodland', end, bz, null);
    sites.at(-1).door = far;
    const wild = sites.length - 1,
      yard = sites.length;
    // Append plots so earlier saves keep exactly the same building numbers.
    plot('Graveyard', 9, 9, null);
    const fork = node(
      plan === 1 ? 4.24 : plan === 2 ? 3.55 - shift : 3.6,
      plan === 1 ? 3.55 + shift : plan === 2 ? 4.24 : 3.6,
      ring[4],
    );
    edges.push([fork, ring[5]]);
    const laneEnd = plan === 1 ? node(4.24, 7.35, fork) : plan === 2 ? node(7.35, 4.24, fork) : fork;
    const gate = node(6.95, 7.05, laneEnd);
    sites[yard].door = gate;
    const roadCount = edges.length;
    for (let row = 0; row < 3; row++) {
      const z = 7.72 + 1.15 * row,
        lane = node(7, z + 0.61, gate);
      for (let col = 0; col < 4; col++) {
        const x = 7.65 + col * 0.92;
        plot('Grave', x, z, null);
        sites.at(-1).door = node(x, z + 0.61, lane);
      }
    }
    if (!coast) {
      plot('Fishing pier', middle, bz + 1.35, null);
      sites.at(-1).door = node(middle, bz + 1.35, landing);
    }
    const fishing = coast ? wild : sites.length - 1;
    // Keep new trades at the end, including on coasts with no extra pier.
    const tradeRoad = edges.length;
    const approachLane = node(7.56, -3.35, ring[3]);
    const lane = node(8.38, -4.42, approachLane);
    plot('Brewhouse', 9.36, -6.37, lane, 24, -0.25);
    const meadow = node(11.45, -4.83, lane);
    plot('Pasture', 12.15, -7.45, meadow, 26, -0.14);
    const easternLane = node(12.12, 4.97, ring[3]);
    const stableGate = node(14.28, 6.35, easternLane);
    const stables = sites.length;
    plot('Stables', 14.42, 8.88, stableGate, 28, Math.PI);
    const trail = node(16.94, 6.44, stableGate);
    const stile = node(16.91, 11.65, trail);
    const walks = [];
    for (const [x,z,near,angle] of [[14.25,14.15,stile,Math.PI],[16.6,-8.47,meadow,-0.29]]) {
      const i = walks.length;
      walks.push(sites.length);
      plot('Landmark',x,z,near,0,angle);
      sites.at(-1).label = ['The old oak','Standing stones','The abbey ruins','The wishing well'][(kind+seed+2*i)%4];
    }
    const chapelPath = node(6.47,11.96,gate);
    const church = sites.length;
    plot('Church',9.31,14,chapelPath,0,Math.PI);
    sites[church].label = 'St Anne’s';
    const bridge = { bx, bz, end };
    function ground(x, z) {
      if (creek && Math.abs(x) < 0.96 && Math.abs(z - creek(0)) < 2.1)
        return 0.75 + 0.14 * cos((z - creek(0)) * 0.75);
      if (!coast && Math.abs(x - middle) < 0.99 && z > bz + 0.76 && z < bz + 1.97) return 1.36;
      if (x <= bx && x >= end && Math.abs(z - bz) < 0.96)
        return 0.72 + Math.sin(((x - end) / (bx - end)) * PI) * 0.64;
      return level(x, z);
    }
    // Precompute shortest walks, so the renderer and simulation can look up
    // the same piecewise path between any pair of sites.
    const N = points.length;
    const dist = points.map((_, a) => points.map((_, b) => (a === b ? 0 : Infinity)));
    const via = points.map(() => points.map((_, i) => i));
    for (const [a, b] of edges)
      dist[a][b] = dist[b][a] = hypot(points[a].x - points[b].x, points[a].z - points[b].z);
    for (let k = 0; k < N; k++)
      for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) {
          const d = dist[i][k] + dist[k][j];
          if (d < dist[i][j]) {
            dist[i][j] = d;
            via[i][j] = via[i][k];
          }
        }
    const routes = sites.map((a) =>
      sites.map((b) => {
        let i = a.door;
        const path = [points[i]];
        while (i !== b.door) {
          i = via[i][b.door];
          path.push(points[i]);
        }
        return { path, length: dist[a.door][b.door] };
      }),
    );
    const fair = random(seed ^ 22591);
    const specialStall = coast ? 'fish' : high ? 'wool' : ['bread', 'pottery', 'herbs'][seed % 3];
    const stalls = [
      { x: 1.37 + fair() * 0.74, z: -1.58 - fair() * 0.54 },
      { x: -2.26 + fair() * 0.69, z: 1.41 + fair() * 0.51 },
      { x: 2.12, z: 1.91, product: specialStall },
    ];
    return {
      stables, stalls, walks, church,
      name,
      kind,
      seed,
      bank,
      creek,
      pattern,
      waterside,
      entry,
      revision,
      width,
      river,
      level,
      ground,
      points,
      sites,
      edges: edges.slice(0, roadCount).concat(edges.slice(tradeRoad)),
      bridge,
      routes,
      wild,
      fishing,
      yard,
    };
  }
  return { make, random, kinds, firstSeed };
})();
if (typeof module !== 'undefined') module.exports = Land;
