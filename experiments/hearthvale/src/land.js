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
  function make(seed, kind) {
    const roll = random(seed),
      jitter = (v) => (2 * roll() - 1) * v;
    const pick = (a) => a[Math.floor(roll() * a.length)];
    const original = seed === firstSeed && !kind;
    const name = original ? 'Hearthvale' : pick(names) + pick(endings);
    const phase = jitter(1.6),
      bend = jitter(0.12);
    const high = kind === 1,
      coast = kind === 2;
    const bank = (z) =>
      Math.min(
        -9.68 - Math.max(0, Math.abs(z) - 10) * 0.29,
        -11.5 + 1.32 * sin(z * 0.27 + phase) + z * (0.1 + bend) + (coast ? 0.65 * sin(z * 0.54) : 0),
      );
    const width = (z) => (coast ? 95 : (high ? 3.7 : 5.1) + 0.65 * cos(z * 0.42 + phase));
    const river = (x, z) => Math.max(x - bank(z), bank(z) - width(z) - x);
    const level = (x, z) => {
      const d = hypot(x, z),
        r = river(x, z);
      const hills = Math.max(0, d - 17);
      const knoll = Math.max(0, 1 - ((x + 3.8) ** 2 + (z + 6.3) ** 2) / 25);
      const relief =
        sin(x * 0.31 + phase) * cos(z * 0.24) +
        0.55 * cos(z * 0.51 + x * 0.22) +
        0.45 * sin(x * 0.69 - z * 0.33);
      const land =
        0.62 +
        knoll * knoll * 0.86 +
        relief * 0.14 +
        Math.min(hills * 0.126, 1.5) * (high ? 2.1 : 1) * (1.35 + 0.72 * relief) +
        Math.min(1, Math.max(0, (d - 19) * 0.07)) *
          (high ? 6 : 2.4) *
          (1 + sin(z * 0.14 + phase) * cos(x * 0.19));
      const lowBank = Math.min(1, Math.max(0, (r - 1.4) / 3));
      return -0.5 + (1.16 + (land - 0.66) * lowBank) * Math.min(1, Math.max(0, (r + 0.92) / 2.05));
    };
    const points = [],
      edges = [],
      sites = [];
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
    }
    node(0, 0);
    plot('Market green', 0, 0, null);
    const ring = [];
    const layout = random(seed ^ 715);
    const special = original
      ? [1, 10]
      : [
          [2, 8],
          [4, 1],
          [7, 2],
          [10, 5],
        ][Math.floor(layout() * 4)];
    const turn = original ? 0 : (layout() - 0.5) * 0.25;
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6 + turn + ((i % 3) - 1) * 0.041 + jitter(0.027),
        r = 4.99 + jitter(0.34);
      const x = sin(a),
        z = -cos(a);
      const n = node(x * r, z * r, i % 3 ? null : 0);
      if (i) edges.push([n, ring[i - 1]]);
      ring.push(n);
      if (i % 3) {
        const radius = r + 2.22 + jitter(0.19);
        const t =
          i === special[0]
            ? 'The Stag Inn'
            : i === special[1]
              ? 'Bakehouse'
              : i === 11
                ? 'Windmill'
                : 'Cottage';
        plot(t, x * radius, z * radius, n, 0, atan2(-x, -z) + jitter(0.15));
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
      const a = (spoke * PI) / 6 + turn + jitter(0.105),
        x = sin(a),
        z = -cos(a);
      let near = ring[spoke];
      for (const [i, row] of rows.entries()) {
        const r = (i ? 15.8 : 10.76) + jitter(0.32);
        const px = x * r,
          pz = z * r;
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
    const far = node(end, bz, pier);
    plot(coast ? 'Fishing pier' : 'Woodland', end, bz, null);
    sites.at(-1).door = far;
    const bridge = { bx, bz, end };
    function ground(x, z) {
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
    return { name, kind, seed, bank, width, river, level, ground, points, sites, edges, bridge, routes };
  }
  return { make, random, kinds, firstSeed };
})();
if (typeof module !== 'undefined') module.exports = Land;
