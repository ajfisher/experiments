// Vicmap Transport road centrelines, State of Victoria (CC BY 4.0).
// Simplified in local metres. Heights and the scenery between roads are
// estimates. Bridge numbering follows Austroads, Bridges of the West Gate
// Tunnel Project (2022), figs 27–28 and 34.
function westgate(mesh, leg, p, express) {
  const day = p === lights.day,
    night = p === lights.night;
  const green = day ? '#439c89' : '#43e4ab';
  const offset = (d, x, y = 0) => relative(station(leg, d), x, y);
  function ramp(points, width, piers, traffic = false, node) {
    const path = [];
    sideRoad(mesh, p, points, width, piers, traffic ? path : undefined);
    if (traffic) {
      if (node) express.push({ path, node });
      else express.push({ path, direction: 1, lanes: 1 });
    }
    return path;
  }
  // Connect the four spurs to the same seams as the driving surface.
  const [footscray, m4, dynon, racecourse] = connections(leg).filter((j) => j.link === 'docks');
  function throat({ d, entry, branchX }) {
    const step = (distance, out) => offset(d + (entry ? -distance : distance), branchX - out);
    const points = [step(0, 0), step(5, 0.25), step(15, 0.9), step(30, 1.9), step(55, 3.9)];
    return entry ? points.reverse() : points;
  }
  // Crossed faces keep slender cables and lamps visible around the bend.
  function beam(a, b, r, ink) {
    for (const axis of [0, 2]) {
      const edge = (pt, s) => pt.map((v, i) => (i === axis ? v + s * r : v));
      mesh.quad(edge(a, -1), edge(a, 1), edge(b, 1), edge(b, -1), ink);
    }
  }
  // Ground-level streets and water only need one face across each span.
  function strip(points, width, y, ink, material = 4) {
    let prev,
      length = 0;
    for (let i = 0; i < points.length; i++) {
      const [x, z] = points[i];
      const a = points[Math.max(0, i - 1)],
        b = points[Math.min(points.length - 1, i + 1)];
      const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const pt = { x, y, z, dx: (b[0] - a[0]) / span, dz: (b[1] - a[1]) / span };
      if (prev) {
        const end = length + Math.hypot(x - prev.x, z - prev.z);
        mesh.quad(
          relative(prev, -width),
          relative(prev, width),
          relative(pt, width),
          relative(pt, -width),
          ink,
          material,
          -width,
          length,
          width,
          end,
        );
        length = end;
      }
      prev = pt;
    }
  }

  // Moonee Ponds Creek, transitioning from Docklands to the west bank
  // of the viaduct in North Melbourne.
  const creek = [
    [-3210, 2040],
    [-3174, 2390],
    [-3170, 2820],
    [-3135, 3060],
    [-3108, 3390],
    [-3090, 3650],
    [-3065, 3950],
    [-3111, 4220],
    [-3120, 4440],
    [-3060, 4830],
    [-2990, 5070],
  ];
  strip(creek, 24, -0.35, p.leaf, 0);
  strip(creek, 16, 0.02, p.glass, 5);
  // Footscray Rd, Waterfront Way, Dynon Rd, Arden St, Macaulay Rd and Racecourse Rd.
  strip(
    [
      [-4440, 3010],
      [-3990, 2953],
      [-3670, 2907],
      [-3406, 2874],
      [-3065, 2820],
      [-2910, 2768],
      [-2620, 2620],
    ],
    17,
    0.7,
    p.asphalt[1],
  );
  strip(
    [
      [-3065, 2820],
      [-3044, 2660],
      [-3075, 2400],
    ],
    6,
    0.65,
    p.asphalt[1],
  );
  strip(
    [
      [-3950, 3595],
      [-3526, 3529],
      [-3220, 3417],
      [-2952, 3311],
      [-2650, 3220],
    ],
    10,
    0.8,
    p.asphalt[1],
  );
  strip(
    [
      [-3590, 4037],
      [-3005, 3959],
      [-2530, 3885],
    ],
    7,
    0.8,
    p.asphalt[1],
  );
  strip(
    [
      [-3690, 4531],
      [-3058, 4440],
      [-2804, 4404],
      [-2630, 4230],
    ],
    7,
    0.8,
    p.asphalt[1],
  );
  strip(
    [
      [-3600, 5160],
      [-3030, 5082],
      [-2750, 5040],
      [-2500, 4980],
    ],
    10,
    0.8,
    p.asphalt[1],
  );

  // Exit 3 from the Bolte, then the southbound on-ramp across the median.
  ramp(
    [
      ...throat(footscray),
      [-3258, 15, 2450],
      [-3268, 12, 2530],
      [-3293, 8, 2605],
      [-3350, 5, 2670],
      [-3409, 2, 2745],
      [-3425, 0.7, 2845],
      [-3437, 0.7, 2864],
    ],
    footscray.branchHalf,
    true,
    true,
    footscray,
  );
  ramp([[-3231, 0.7, 2835], [-3216, 4, 2705], [-3202, 10, 2594], [-3206, 14, 2460], offset(6160, 31)], 3.5, true);
  // The Appleton Dock fishhook (61) hooks back under the viaduct to
  // the port. The return ramp (62) joins the westbound M4 further west.
  ramp(
    [
      [-3980, 13, 2989],
      [-3891, 12, 3005],
      [-3838, 11, 3036],
      [-3780, 10, 3052],
      [-3720, 9, 3041],
      [-3686, 8, 2998],
      [-3671, 6, 2945],
      [-3671, 4, 2916],
      [-3680, 2, 2830],
      [-3705, 0.7, 2650],
      [-3740, 0.7, 2420],
    ],
    4,
    true,
  );
  ramp(
    [
      [-3750, 0.7, 2420],
      [-3715, 0.7, 2650],
      [-3691, 3, 2820],
      [-3705, 5, 2890],
      [-3760, 7, 2930],
      [-3890, 9, 2943],
      [-4060, 12, 2962],
    ],
    4,
    true,
  );
  // Bridge 72 comes in from the left above the F-Gate yards. Bridge 73
  // climbs beside it from the local road, under the high westbound ramp.
  ramp(
    [
      [-4390, 13, 3018],
      [-4100, 13, 2983],
      [-3974, 13, 2977],
      [-3843, 15, 2972],
      [-3686, 17, 2998],
      [-3604, 18, 3019],
      [-3534, 19, 3035],
      [-3447, 19, 3069],
      [-3385, 18, 3113],
      [-3328, 17, 3177],
      [-3291, 16, 3259],
      [-3258, 15, 3328],
      ...throat(m4),
    ],
    m4.branchHalf,
    true,
    true,
    m4,
  );
  ramp(
    [
      [-3404, 0.7, 2864],
      [-3406, 0.7, 2800],
      [-3390, 0.7, 2742],
      [-3346, 0.7, 2722],
      [-3304, 0.7, 2739],
      [-3286, 0.7, 2785],
      [-3289, 0.7, 2864],
      [-3300, 5, 2956],
      [-3318, 11, 3061],
      [-3320, 13, 3122],
      [-3310, 15, 3186],
      [-3284, 16, 3259],
    ],
    3.4,
    true,
  );

  // Bridge 70 leaves the far carriageway, sweeps over both M2 decks,
  // then rejoins the M4 along the south edge of Footscray Road.
  const flyover = [
    offset(7280, 33),
    offset(7210, 35, 3),
    [-3203, 21, 3320],
    [-3239, 24, 3249],
    [-3248, 26, 3183],
    [-3251, 27, 3100],
    [-3256, 28, 3061],
    [-3274, 28, 2999],
    [-3300, 28, 2956],
    [-3347, 26, 2908],
    [-3389, 24, 2881],
    [-3456, 21, 2860],
    [-3525, 19, 2858],
    [-3600, 17, 2866],
    [-3674, 15, 2877],
    [-3780, 13, 2890],
    [-3893, 13, 2911],
    [-4075, 13, 2950],
    [-4400, 13, 2992],
  ];
  const path = ramp(flyover, 5.5, false, true);
  // Keep the spans above CityLink and the Footscray intersection clear.
  for (const i of [1, 2, 3, 4, 5, 6, 9, 11, 12, 13, 14, 15, 16]) {
    const [x, y, z] = flyover[i];
    mesh.box(x, 0, z, 3, y - 1, 3, p.rail);
  }
  for (let i = 1; i < path.length; i++) {
    const [, a] = path[i - 1],
      [, b] = path[i];
    if (a.y < 16) continue;
    for (const x of [-2.5, 2.5]) {
      for (const s of [-1, 1])
        mesh.quad(
          relative(a, x + s * 2, -1),
          relative(a, x + s * 1.3, -3.5),
          relative(b, x + s * 1.3, -3.5),
          relative(b, x + s * 2, -1),
          day ? '#647d90' : p.rail,
        );
      mesh.quad(
        relative(a, x - 1.3, -3.5),
        relative(a, x + 1.3, -3.5),
        relative(b, x + 1.3, -3.5),
        relative(b, x - 1.3, -3.5),
        p.side,
      );
    }
  }
  // Victoria's Big Build, August 2025 update: 132 orange poles up to
  // 14 m high, in two waves with illuminated vertical tips.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 66; i++) {
      const d = 214 + i * 7;
      const [start, a] = path[at(path, d)];
      const wave = Math.sin(i * 0.16 + side * 0.75);
      const height = 9 + 5 * wave;
      const pole = (h) => relative(a, side * (5.3 + h * 0.23), h, d - start + h * 0.14);
      beam(pole(0), pole(height - 2.6), 0.28, night ? '#e6521d' : '#ff6b17');
      beam(pole(height - 2.6), pole(height), 0.24, day ? '#ffad39' : '#ff5036');
    }
  }

  // Lower M4 distributor (71/74) drops to grade under the M2 before
  // climbing across the creek to Wurundjeri Way and Dynon Road.
  ramp(
    [
      [-4240, 13, 2985],
      [-4000, 13, 2956],
      [-3843, 13, 2956],
      [-3674, 13, 2976],
      [-3533, 10, 3004],
      [-3443, 6, 3024],
      [-3353, 2, 3028],
      [-3263, 1, 3020],
      [-3174, 2, 3022],
      [-3100, 4, 3050],
      [-3020, 5, 3096],
      [-2890, 4, 3166],
      [-2758, 1, 3229],
    ],
    9,
    true,
  );
  ramp(
    [
      [-2975, 0.8, 3320],
      [-2931, 2, 3248],
      [-2880, 4, 3160],
      [-2684, 10, 3003],
      [-2468, 10, 2850],
      [-2253, 2, 2571],
    ],
    8,
    true,
  );
  // The green veloway emerges beneath the M4. Two green pylons support
  // a 120 m clear span over Waterfront Way and the Footscray carriageways.
  const crossing = (along, h) => [-3065 + along * 0.74, h, 2820 - along * 0.67];
  const cycleway = [
    [-4380, 3015],
    [-3970, 2964],
    [-3810, 2960],
    [-3670, 2965],
    [-3500, 2930],
    [-3370, 2912],
    [-3260, 2903],
    [-3146, 2894],
  ];
  strip(cycleway, 2.5, 8, green, 0);
  for (let i = 1; i < cycleway.length; i++) {
    const [x, z] = cycleway[i];
    const [prevX, prevZ] = cycleway[i - 1];
    mesh.quad([prevX, 7, prevZ], [prevX, 8, prevZ], [x, 8, z], [x, 7, z], green);
    if (x > -3670) mesh.box(x, 0, z, 1.4, 8, 1.4, p.rail);
  }
  mesh.quad(crossing(-110, 7), crossing(-110, 9), crossing(110, 9), crossing(110, 7), green);
  strip(
    [
      [-3146, 2894],
      [-2984, 2746],
    ],
    2.5,
    8,
    green,
    0,
  );
  for (const s of [-1, 1]) {
    beam(crossing(s * 60, 0), crossing(s * 60, 43.5), 1.5, green);
    for (let k = -4; k <= 4; k++) {
      if (k) beam(crossing(s * 60, 42), crossing(s * 60 + k * 12, 9), 0.19, p.mark);
    }
  }

  // Local ramps on the east face of the interchange. Dynon enters on
  // our left, beside the railway. Racecourse Rd is the next exit.
  ramp(
    [
      offset(7330, 31),
      offset(7210, 44, -1),
      [-3193, 12, 3320],
      [-3225, 9, 3230],
      [-3238, 7, 3180],
      [-3216, 5, 3061],
      [-3174, 3, 2980],
      [-3077, 1, 2879],
      [-3059, 0.7, 2832],
    ],
    3,
    true,
  );
  ramp(
    [[-3201, 0.8, 3440], [-3182, 3, 3479], [-3133, 7, 3550], [-3086, 11, 3621], ...throat(dynon)],
    dynon.branchHalf,
    true,
    true,
    dynon,
  );
  ramp(
    [
      offset(7720, 31),
      [-2988, 11, 3732],
      [-3008, 8, 3649],
      [-3037, 6, 3553],
      [-3031, 4, 3479],
      [-2987, 2, 3389],
      [-2942, 0.8, 3341],
    ],
    3,
    true,
  );
  ramp(
    [...throat(racecourse), [-3048, 10, 4712], [-3033, 6, 4842], [-3024, 3, 4950], [-3020, 0.8, 5078]],
    racecourse.branchHalf,
    true,
    true,
  );
  ramp([[-2876, 0.8, 5054], [-2932, 4, 4968], [-2972, 8, 4825], offset(8520, 31)], 3, true);

  // Dynon rail yards, freight wagons and industry beside the Upfield line.
  for (let i = 0; i < 17; i++) {
    const z = 3110 + i * 13;
    for (const j of [0, 2])
      strip(
        [
          [-4050, z + j],
          [-3440, z + j + 32],
          [-3150, z + j - 80],
        ],
        0.26,
        0.35,
        p.rail,
        0,
      );
    for (let k = 0; k < 8; k++) {
      const x = -3990 + ((i * 81 + k * 16) % 515);
      mesh.box(x, 0, z + 1 + (x + 4050) * 0.052, 13, 3.5, 3.4, [p.mid, p.face, p.neon, p.glass][(k + i) % 4]);
    }
  }
  for (const x of [-4, -2, 2, 4])
    strip(
      [
        [-2730 + x, 3310],
        [-2935 + x, 3750],
        [-2980 + x, 3950],
        [-3040 + x, 4260],
        [-3030 + x, 4450],
        [-2960 + x, 4830],
        [-2880 + x, 5110],
      ],
      0.22,
      0.4,
      p.rail,
      0,
    );
  for (const d of [7500, 7680, 7970, 8100, 8240, 8480, 8650, 8790]) {
    for (const s of [-1, 1]) {
      const [x, , z] = offset(d, s * 169);
      const h = 8 + (d % 7);
      mesh.box(x, 0, z, 88, h, 61, p.face);
      mesh.box(x, h, z, 92, 0.8, 65, p.rail);
      mesh.box(x - s * 44, h - 3, z, 0.5, 1.1, 54, p.glass);
    }
  }
}
