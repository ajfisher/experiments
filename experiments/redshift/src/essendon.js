// The freeway wraps around the south and west edges of the airfield.
// Pull the precinct closer to the verge to keep the silhouettes legible.
function essendonSprites(sprites, p) {
  sprites.dfo = bitmap(120, 76, (c) => {
    box(c, '#14368e', 0, 0, 120, 76);
    box(c, '#31c0fc', 0, 0, 120, 3);
    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    c.font = '900 52px sans-serif';
    c.fillText('DFO', 60, 49, 109);
    c.font = 'bold 12px sans-serif';
    c.fillText('E S S E N D O N', 60, 67);
  });
  sprites.essendon = bitmap(204, 50, (c) => {
    box(c, p.side, 0, 0, 204, 50);
    box(c, '#39ced6', 0, 45, 204, 5);
    c.fillStyle = '#ffffff';
    c.font = 'bold 21px sans-serif';
    c.fillText('ESSENDON FIELDS', 6, 23, 192);
    c.font = 'bold 13px sans-serif';
    c.fillText('A I R P O R T', 6, 39);
  });
  sprites.matthews = bitmap(64, 44, (c) => {
    box(c, '#107457', 0, 0, 64, 44);
    box(c, '#b8e845', 0, 40, 64, 4);
    c.fillStyle = '#ffffff';
    c.font = 'bold 37px sans-serif';
    c.fillText('59', 11, 33);
  });
  sprites.hotel = bitmap(128, 22, (c) => {
    box(c, p.side, 0, 0, 128, 22);
    c.fillStyle = '#ffffff';
    c.font = 'bold 15px sans-serif';
    c.fillText('HYATT PLACE', 8, 17);
  });
}

// The extended centreline of runway 08 crosses the road at 18.834 km.
// Local +x follows the 088° true bearing, independent of the freeway bend.
function runway08(leg) {
  return { ...station(leg, leg.flights[0]), dx: -0.0347, dz: 0.9994 };
}

// Track centre between the two lines on Matthews Avenue. Take the tracks
// under the high ends of the Airport West, English St and Melrose Dr ramps.
function matthews(leg, d) {
  function centre(at) {
    const bend = (a, b) => ease(clamp((at - a) / (b - a), 0, 1));
    const offset =
      -20 - 70 * (1 - bend(18704, 19064)) - 56 * (bend(19480, 19736) - bend(19736, 20000)) - 59 * bend(20304, 20608);
    return relative(station(leg, at), offset);
  }
  const [x, y, z] = centre(d),
    a = centre(d - 8),
    b = centre(d + 8);
  const span = Math.hypot(b[0] - a[0], b[2] - a[2]);
  return { x, y, z, dx: (b[0] - a[0]) / span, dz: (b[2] - a[2]) / span, slope: (b[1] - a[1]) / span };
}

function essendonTraffic(mesh, leg, p, r) {
  if (leg.id !== 'mel' || r.distance < 17800 || r.distance > 20864) return;
  const night = p === lights.night;

  // A light twin on short final for runway 08. Tie the crossing to the
  // approach along the freeway so even a very fast run catches it overhead.
  if (r.distance > 18100 && r.distance < 18920) {
    const runway = runway08(leg);
    const travel = (r.distance - leg.flights[0] + 96) * 0.59;
    const [x, y, z] = relative(runway, travel, 14 - travel * 0.062);
    const { point, block } = fieldModel(mesh, { ...runway, x, y, z }, 0);
    const white = night ? '#b2c9ef' : '#fff7df',
      teal = '#0095a8';
    const ring = (x, radius, y) => (i) =>
      point(x, y + radius * Math.sin((i * Math.PI) / 4), radius * Math.cos((i * Math.PI) / 4));
    let last = ring(-8, 0.18, 0.82);
    for (const next of [ring(-3, 1.12, 0), ring(4, 1.12, 0), ring(6, 0.66, -0.25), ring(7, 0.14, -0.23)]) {
      for (let i = 0; i < 8; i++)
        mesh.quad(last(i), last(i + 1), next(i + 1), next(i), i < 4 ? white : i === 4 || i === 7 ? teal : p.rail);
      last = next;
    }
    mesh.quad(point(-8, 0.8, 0), point(-5.5, 0.6, 0), point(-7, 3.8, 0), point(-8.5, 3.8, 0), teal);
    block(-7, 0.88, 0, 1.6, 0.17, 7, white);
    block(-7.75, 3.7, 0, 1.5, 0.2, 0.2, '#ff4748');
    for (const s of [-1, 1]) {
      mesh.quad(point(-1.2, -0.44, 0), point(2.5, -0.44, 0), point(0.8, 0.42, s * 9), point(-0.8, 0.42, s * 9), white);
      block(0, 0.33, 9 * s, 1.6, 0.2, 0.35, s === 1 ? '#ff293f' : '#43ff95');
      block(1, -0.58, s * 3.3, 4, 0.98, 1, p.rail, white);
      const blade = (i) => {
        const t = 28 * r.time + i;
        return point(3.04, -0.14 + Math.cos(t) * 1.6, s * 3.3 + Math.sin(t) * 1.6);
      };
      mesh.quad(blade(0), blade(0.16), blade(Math.PI), blade(Math.PI + 0.16), p.side);
      block(3.4, -0.62, s * 3.3, 0.36, 0.96, 0.34, p.lamp);
      block(0.4, -2.1, s * 2.7, 0.2, 1.6, 0.2, p.side);
      block(0.4, -2.44, s * 2.7, 0.75, 0.76, 0.46, p.side);
      for (let i = 0; i < 6; i++) block(-2.1 + i, 0.09, s * 1.06, 0.52, 0.52, 0.14, p.side);
      mesh.quad(
        point(3.6, 0, s * 1.15),
        point(5.7, 0, s * 0.87),
        point(4.2, 0.87, s * 0.77),
        point(3.6, 0.87, s * 0.95),
        p.side,
      );
    }
  }

  // Route 59. Two articulated bodies, roof equipment and a pantograph
  // following the overhead wire. Southbound trams use the nearer track.
  function tram(d, direction) {
    if (d < r.distance - 18 || d > r.distance + 480) return;
    const pt = matthews(leg, d);
    const { point, block } = fieldModel(mesh, pt, direction < 0 ? 1.8 : -1.8, pt.slope);
    const cream = night ? '#8eaed1' : '#f5f1dd',
      green = night ? '#11635d' : '#06846a';
    block(0, 0.35, 0, 2.42, 2.9, 1.2, p.side);
    for (const s of [-1, 1]) {
      const z = s * 5.45;
      block(0, 0.32, z, 2.72, 3.06, 10, green);
      block(0, 1.12, z, 2.76, 0.24, 10.06, '#c4e453');
      block(0, 1.44, z, 2.78, 1.91, 10.08, cream);
      block(0, 3.38, z, 2.12, 0.44, 6, p.rail);
      for (let j = 0; j < 6; j++) {
        const door = j === 1 || j === 4;
        block(1.4, door ? 0.42 : 1.68, s * (1.46 + j * 1.59), 0.05, door ? 2.56 : 1.36, 1.38, p.side);
        block(1.44, 1.83, s * (1.46 + j * 1.59), 0.05, 1.03, 1.2, night && !door ? p.lamp : p.glass);
      }
      block(0, 0.05, s * 7.4, 2.4, 0.52, 2.3, p.side);
    }
    block(0, 1.46, -10.54, 2.46, 1.78, 0.12, p.side);
    block(0, 1.58, -10.62, 2.26, 1.03, 0.08, p.glass);
    // Amber destination display. A pair of five-row pixel numerals.
    const digits = ['1110111', '1000101', '1110111', '0010001', '1110111'];
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 7; j++) {
        if (digits[i][j] !== '1') continue;
        const x = (j - 3.5) * 0.14,
          y = 3.18 - i * 0.1;
        const pixel = (a, b) => point(x + a, y - b, -10.63);
        mesh.quad(pixel(0, 0), pixel(0.14, 0), pixel(0.14, 0.1), pixel(0, 0.1), '#ffcd49');
      }
    }
    for (const x of [-0.94, 0.94]) block(x, 0.78, -10.54, 0.55, 0.3, 0.14, direction < 0 ? p.lamp : '#ff2c49');
    for (const x of [-0.59, 0.59]) {
      const arm = (y, z) => point(x, y, z);
      mesh.quad(arm(3.4, 2), arm(3.4, 2.4), arm(4.36, -0.1), arm(4.36, -0.5), p.side);
      mesh.quad(arm(4.36, -0.5), arm(4.36, -0.1), arm(5.2, 1.9), arm(5.2, 1.5), p.side);
    }
    block(0, 5.12, 1.7, 2.24, 0.14, 0.25, p.side);
  }
  for (const dir of [-1, 1]) {
    const phase = (dir < 0 ? 19025 : 19490) + dir * 9 * r.time;
    for (let d = phase + Math.ceil((18720 - phase) / 1040) * 1040; d < 20848; d += 1040) tram(d, dir);
  }
}

// A local frame for buildings, trams and aircraft. Depth follows the road.
function fieldModel(mesh, pt, offset, slope = 0) {
  const point = (x, y, z) => relative(pt, offset + x, y + z * slope, z);
  function block(x, y, z, w, h, depth, front, side = front, roof = front) {
    const row = (dy) => [
      point(x - w / 2, dy, z - depth / 2),
      point(x + w / 2, dy, z - depth / 2),
      point(x + w / 2, dy, z + depth / 2),
      point(x - w / 2, dy, z + depth / 2),
    ];
    const base = row(y),
      top = row(y + h);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      mesh.quad(base[i], base[j], top[j], top[i], i % 2 ? side : front);
    }
    mesh.quad(...top, roof);
  }
  return { point, block };
}

function essendon(mesh, leg, p, sprites, start, end) {
  if (leg.id !== 'mel' || start >= 20864 || end <= 16700) return;
  const inside = (d) => d >= start && d < end;
  const day = p === lights.day,
    night = p === lights.night;
  const enamel = day ? '#f2f6fa' : night ? '#8793c2' : '#fed6be';
  const blue = day ? '#254eaa' : '#263b89';
  const red = night ? '#cf2250' : '#f23344';

  // Bulla Road. Single-storey outlet centre, a tall pylon and parking rows.
  if (inside(17025)) {
    const pt = station(leg, 17025);
    for (const side of [-1, 1]) mesh.box(...relative(pt, 35 + side * 5, -1), 1, 13, 1, p.side);
    mesh.card(pt, sprites.dfo, 19, 35, 10);
  }
  if (inside(17075)) {
    const pt = station(leg, 17075);
    const { block, point } = fieldModel(mesh, pt, 77);
    block(0, -3, 0, 40, 14, 260, enamel, p.rail, p.glass);
    block(0, 8, 0, 41, 3.5, 261, blue);
    block(0, 7.6, 0, 42, 0.35, 262, p.lamp);
    for (let z = -116; z < 125; z += 16) {
      block(-20.5, 0, z, 1, 7, 14, p.side, p.glass);
      block(-21, 5.4, z, 2.5, 0.4, 15, p.mark);
    }
    for (const z of [-85, 54]) {
      block(-21, -1, z, 4, 17, 25, p.side, blue, p.glass);
      const [x, y, depth] = point(-23.1, 1, z);
      mesh.card({ x, y, z: depth, dx: pt.dz, dz: -pt.dx }, sprites.dfo, 23, 0, 0);
    }
  }

  // Low arched hangars facing the apron, with inset sliding doors.
  for (const d of [17740, 18120, 18525, 18975, 19085, 19147, 19775, 19836, 20055, 20118]) {
    if (!inside(d)) continue;
    const { point, block } = fieldModel(mesh, station(leg, d), d < 18800 ? 82 : 66);
    block(0, -2, 0, 39, 11, 47, p.rail, p.face);
    for (let i = 0; i < 8; i++) {
      const arch = (k, x) => point(x, 9 + 5.6 * Math.sin((k * Math.PI) / 8), (k - 4) * 6);
      const a = arch(i, -20),
        b = arch(i + 1, -20);
      mesh.quad(a, b, arch(i + 1, 20), arch(i, 20), i < 4 ? enamel : p.glass);
      mesh.quad(a, b, point(-20, 8, (i - 3) * 6), point(-20, 8, (i - 4) * 6), p.rail);
      block(-19.7, 0, (i - 3.5) * 5, 0.6, 8.6, 4.8, p.side, i === 3 || i === 4 ? p.side : p.glass);
    }
    block(-20, 8.5, 0, 1.2, 0.4, 48, p.lamp);
  }

  // The western threshold of runway 08, facing the Matthews Avenue tramway.
  if (inside(leg.flights[0])) {
    const { point, block } = fieldModel(mesh, runway08(leg), 0);
    block(96, -1, 0, 136, 1.5, 34, p.rail, p.rail, p.asphalt[0]);
    for (let z = -15; z <= 15; z += 3) {
      block(37, 0.53, z, 13, 0.06, 1.4, p.mark);
      block(28, 0.6, z, 0.5, 0.46, 0.5, '#67ffb9');
    }
    for (let x = 32; x < 150; x += 9) for (const z of [-17, 17]) block(x, 0.5, z, 0.68, 0.45, 0.68, p.lamp);
    mesh.box(...point(34, -1, -47), 0.24, 11, 0.24, enamel);
    for (let i = 0; i < 5; i++) {
      const sock = (k, s) => point(34 + 1.2 * k, 9 - 0.055 * k * k + s * (0.92 - k * 0.11), -47);
      mesh.quad(sock(i, 1), sock(i + 1, 1), sock(i + 1, -1), sock(i, -1), i % 2 ? '#fff9e3' : '#ff5d26');
    }
  }

  // Essendon's 1956 tower has a square three-storey base, red framing
  // and a broad octagonal cabin with outward-canted glass.
  const tower = leg.landmarks.find(([, kind]) => kind === 'essendonTower')?.[0];
  if (inside(tower)) {
    const pt = station(leg, tower);
    const { point, block } = fieldModel(mesh, pt, 86);
    block(0, -2, 0, 13, 17, 13, enamel, p.rail);
    for (const y of [2, 6.5, 11]) {
      block(0, y, 0, 13.2, 2.7, 13.2, red);
      block(0, y + 0.27, 0, 13.3, 2.1, 13.3, p.side, p.glass);
      for (let u = -5; u < 6; u += 2.5) {
        block(u, y, -6.68, 0.25, 2.7, 0.2, red);
        block(-6.68, y, u, 0.2, 2.7, 0.25, red);
      }
    }
    block(0, 14.8, 0, 15, 0.7, 15, red);
    block(0, 15.5, 0, 9, 2.6, 8, p.face);
    const rim = (i, h, r) => point(1.2 * r * Math.cos(((i + 0.5) * Math.PI) / 4), h, r * Math.sin(((i + 0.5) * Math.PI) / 4));
    for (let i = 0; i < 8; i++) {
      mesh.quad(rim(i, 18, 5), rim(i + 1, 18, 5), rim(i + 1, 23, 7), rim(i, 23, 7), i % 3 ? p.glass : p.side);
      mesh.quad(rim(i, 18, 5.1), rim(i + 0.08, 18, 5.1), rim(i + 0.08, 23, 7.1), rim(i, 23, 7.1), red);
      mesh.quad(rim(i, 23, 7.5), rim(i + 1, 23, 7.5), rim(i + 1, 24, 7.5), rim(i, 24, 7.5), red);
    }
    block(0, 24, 0, 0.4, 5.8, 0.4, enamel);
    block(0, 29.8, 0, 1.1, 1, 1.1, '#ff344c');
  }

  // The low passenger terminal sits south of English Street. The original
  // tower and stepped glass hotel are on the northern side of the crossing.
  if (inside(19398)) {
    const pt = station(leg, 19398);
    const { block } = fieldModel(mesh, pt, 61);
    block(0, -1.5, 0, 32, 10, 64, enamel, p.rail);
    block(0, 8.5, 0, 35, 0.7, 66, p.mark);
    for (let z = -28; z <= 28; z += 5) block(-16.3, 1.4, z, 0.8, 5.7, 4.5, p.side, p.glass);
    block(-18, 4.4, 0, 9, 0.5, 21, p.lit);
    const [x, y, z] = relative(pt, 61, 3, -33.2);
    mesh.card({ ...pt, x, y, z }, sprites.essendon, 27);
  }
  if (inside(19632)) {
    const pt = station(leg, 19632);
    const { block } = fieldModel(mesh, pt, 61);
    block(0, -2, 0, 35, 7, 82, p.glass, p.face);
    block(0, 5, 4, 31, 23, 66, p.face, p.rail);
    for (let i = 0; i < 6; i++) {
      block(0, 6 + i * 3.7, 4, 31.4, 2.2, 66.4, p.side, p.glass);
      for (let j = -8; j <= 8; j += 4) block(j, 6 + i * 3.7, -29.3, 3.6, 2.1, 0.25, (i + j) % 3 ? p.glass : p.lamp);
    }
    for (let z = -28; z < 38; z += 5) block(-16, 5, z, 1, 23, 0.6, enamel);
    block(0, 28, 4, 32, 0.6, 68, p.mark);
    const [x, y, z] = relative(pt, 61, 24.1, -30);
    mesh.card({ ...pt, x, y, z }, sprites.hotel, 23);
  }

  function strip(a, b, l, r, y, colour) {
    mesh.quad(relative(a, l, y), relative(a, r, y), relative(b, r, y), relative(b, l, y), colour);
  }
  // Car parks and apron on the airport side.
  for (let d = Math.max(start, 16704); d < Math.min(20480, end); d += 16) {
    const a = station(leg, d),
      b = station(leg, d + 16);
    if (d < 17536 || d >= 18912) {
      strip(a, b, 23, 106, -0.16, p.asphalt[1]);
      if (d < 17536 || d >= 19584) {
        const rand = seeded(d);
        for (const x of d < 17536 ? [33, 41, 49] : [33, 41]) {
          strip(a, b, x - 2.6, x + 2.6, -0.09, p.rail);
          if (rand() < 0.7) mesh.card(a, sprites['car' + Math.floor(rand() * 5) + Math.floor(rand() * 7)], 2.3, x);
        }
      }
    }
    if (d >= 17536 && d < 19584) {
      mesh.box(...relative(a, 23.4, -0.5), 0.16, 2.8, 0.16, p.rail);
      strip(a, b, 23.32, 23.48, 2.2, p.glass);
      if (d % 64 === 0) mesh.box(...relative(a, 23.4, 2.1), 0.58, 0.42, 0.58, p.lamp);
    }
  }

  // Tracks, road and shops follow the same alignment as the trams.
  for (let d = Math.max(start, 18704); d < Math.min(20864, end); d += 16) {
    const a = matthews(leg, d),
      b = matthews(leg, d + 16);
    strip(a, b, -80, -16, -0.4, p.land);
    strip(a, b, -16, -4, -0.17, p.asphalt[0]);
    strip(a, b, -4, 4.2, -0.11, p.rail);
    for (const line of [-1.8, 1.8]) {
      for (const x of [line - 0.75, line + 0.75]) strip(a, b, x - 0.09, x + 0.09, 0.01, p.mark);
      strip(a, b, line - 0.045, line + 0.045, 5.2, p.side);
    }
    const crossing = Math.abs(d - 18800) < 48 || leg.flyovers.some(({ d: bridge }) => Math.abs(d - bridge) < 48);
    if (!crossing && d % 32 === 0) {
      mesh.box(...relative(a, 0, -0.3), 0.19, 6.8, 0.19, p.side);
      mesh.quad(relative(a, -2, 5.2), relative(a, 2, 5.2), relative(a, 2, 5.37), relative(a, -2, 5.37), p.rail);
      mesh.card(a, sprites['tree' + ((d / 32) % 5)], 8, -18);
    }
    if (!crossing && d % 80 === 0) {
      const [x, y, z] = relative(a, -49);
      mesh.tower(x, y - 2, z, 38, 9 + (d % 7), 44, p.face);
      mesh.box(x, y + 7 + (d % 7), z, 39, 0.5, 45, p.rail);
    }
  }
  // Route 59 stops 54–59, Fullarton Road to Airport West.
  for (const d of [18767, 18993, 19294, 19785, 20290, 20833]) {
    if (!inside(d)) continue;
    const pt = matthews(leg, d);
    const { block } = fieldModel(mesh, pt, -4.8, pt.slope);
    block(0, -0.4, 0, 2.7, 0.8, 22, p.rail);
    block(-1, 0.4, 0, 0.2, 3.3, 9, p.side, p.glass);
    block(0, 3.7, 0, 2.8, 0.5, 10, '#42cc84');
    block(0, 3.45, 0, 2.6, 0.24, 10, p.lamp);
    block(0, 4.2, -5, 0.16, 1.4, 0.16, p.rail);
    mesh.card(pt, sprites.matthews, 3, -4.8, 5);
  }
}
