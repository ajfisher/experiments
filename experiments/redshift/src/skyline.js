// The city's east / north grid is anchored at Albert Road. Round the landmarks
// to metres, but exaggerate the thin parts so they survive the pixel grid.
function buildMelbourne(mesh, p) {
  const gold = '#ffc649',
    ice = '#abedff',
    white = '#fff5de';
  const tau = 2 * Math.PI;

  // Join two contours, including the seam. Useful for flared glass and roofs.
  function band(count, a, b, ink) {
    for (let i = 0; i < count; i++) mesh.quad(a(i), a(i + 1), b(i + 1), b(i), ink[i % ink.length]);
  }
  // Crossed strips keep a slender girder visible even seen edge-on.
  function girder(a, b, width, ink) {
    const [x, y, z] = b.map((v, i) => v - a[i]);
    const span = Math.hypot(x, z),
      len = Math.hypot(span, y);
    const u = span ? x / span : 1,
      v = span ? z / span : 0;
    for (const dir of [
      [v, 0, -u],
      [(-u * y) / len, span / len, (-v * y) / len],
    ]) {
      const edge = (pt, k) => pt.map((n, i) => n + (dir[i] * k * width) / 2);
      mesh.quad(edge(a, -1), edge(a, 1), edge(b, 1), edge(b, -1), ink);
    }
  }

  // Australia 108. The two-storey gold starburst projects from the glass
  // in seven folded points, with a dark ribbon of windows through its waist.
  const star = (r, y, tip) => (i) => {
    const a = (i * tau) / 14,
      radius = i % 2 ? r : tip;
    return [-606 + Math.sin(a) * radius, y, 1320 + Math.cos(a) * radius];
  };
  mesh.tower(-606, 0, 1320, 50, 311, 40, p.face);
  mesh.tower(-606, 0, 1320, 36, 316, 50, p.rail);
  mesh.box(-606, 314, 1320, 37, 3, 51, ice);
  mesh.box(-606, 317, 1320, 28, 2, 35, p.glass);
  for (const s of [-1, 1]) mesh.box(-606 + 24 * s, 0, 1300, 3, 311, 3, p.glass);
  band(14, star(17, 206, 18), star(30, 218, 46), ['#e78826', gold]);
  band(14, star(30, 218, 46), star(30, 222, 46), [p.side]);
  band(14, star(30, 222, 46), star(31, 226, 46), ['#ffe37c', gold]);
  band(14, star(31, 226, 46), star(18, 233, 18), [gold, '#fff3a9']);

  // Eureka Tower's gold crown, red blade and the white horizontal bars.
  mesh.tower(-550, 0, 1490, 46, 265, 49, p.face);
  mesh.tower(-550, 0, 1490, 58, 252, 34, p.rail);
  mesh.box(-550, 265, 1490, 46, 32, 49, gold);
  mesh.box(-572, 265, 1490, 4, 32, 49, '#ed942d');
  mesh.box(-550, 295, 1490, 46, 2, 50, white);
  mesh.box(-565, 228, 1465, 7, 69, 3, '#ff344b');
  mesh.box(-574, 235, 1470, 3, 62, 8, '#ff344b');
  for (let y = 53; y < 251; y += 14) {
    mesh.quad([-580, y, 1472], [-580, y, 1508], [-580, y + 3, 1508], [-580, y + 3, 1472], ice);
    mesh.quad([-559, y, 1464], [-527, y, 1464], [-527, y + 3, 1464], [-559, y + 3, 1464], ice);
  }

  // The Arts Centre's copper skirt gives way to a lattice and needle.
  const spire = (r, y) => (i) => [-217 + r * Math.cos((i * tau) / 12), y, 1637 + r * Math.sin((i * tau) / 12)];
  band(12, spire(47, 0), spire(49, 21), [p.face, p.rail]);
  band(12, spire(49, 21), spire(22, 27), ['#ca764e', gold]);
  for (let i = 0; i < 12; i++) {
    girder(spire(47, 22)(i), spire(10, 52)(i + 1), 2.1, p.lit);
    girder(spire(10, 52)(i + 1), spire(3, 90)(i), 1.9, white);
  }
  mesh.box(-217, 80, 1637, 5, 82, 5, p.neon);

  // Vary the profiles, setbacks and roof lights without moving the buildings
  // between playthroughs or lighting presets.
  const glass = [p.rail, p.face, p.glass, p.side, p.mid];
  function block(x, z, h, w = 51, d = 51) {
    const k = Math.abs(x * 31 + z * 17 + h);
    mesh.tower(x, 0, z, w, h, d, glass[k % glass.length]);
    if (k % 3 === 1) mesh.tower(x, 0, z, w + 19, Math.min(24, h * 0.46), d + 12, p.face);
    if (k % 4 === 0) mesh.box(x, h, z, w * 0.62, 6, d * 0.7, p.rail);
    if (h > 75 && k % 3 !== 0) {
      mesh.box(x, h - 3, z, w + 1, 3, d + 1, [ice, p.lit, p.neon][Math.floor(k / 3) % 3]);
      if (k % 2 === 0) mesh.box(x - w / 2, 1, z - d / 2, 3, h, 3, p.glass);
    }
  }
  // CBD blocks follow the tilt of the Hoddle Grid. Let the western cluster
  // and Aurora break the roofline, with the stepped Collins St mast beyond.
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 12; col++) {
      const x = -1640 + 146 * col - 36 * row;
      const z = 1660 + 43 * col + 132 * row;
      if (Math.hypot(x + 1595, z - 2300) < 90 || Math.hypot(x + 734, z - 2800) < 86 || Math.hypot(x + 96, z - 2310) < 96)
        continue;
      const n = (col * 53 + row * 97 + row * col * 19) % 139;
      block(x, z, 44 + n, 47 + (n % 29), 49 + (n % 23));
    }
  }
  block(-1595, 2300, 269, 57, 56);
  block(-1535, 2365, 210, 46, 48);
  block(-734, 2800, 270, 55, 55);
  mesh.tower(-96, 0, 2310, 68, 178, 64, p.rail);
  for (let i = 0; i < 4; i++) mesh.tower(-96, 178 + 9 * i, 2310, 58 - 11 * i, 9, 58 - 11 * i, p.glass);
  mesh.box(-96, 214, 2310, 5, 53, 5, p.lit);

  // Keep the initial view towards Southbank open between the two shoulders.
  for (const plot of [
    [-437, 90, 28],
    [-577, 239, 52],
    [-654, 366, 32],
    [-778, 511, 57],
    [-94, 266, 20],
    [-276, 370, 34],
    [-333, 528, 55],
    [-480, 655, 63],
    [-510, 911, 95],
    [-655, 1000, 129],
    [-730, 1140, 154],
    [-813, 1248, 181],
    [-240, 1000, 66],
    [-122, 1146, 76],
    [-389, 1278, 117],
    [-272, 1400, 81],
    [-903, 936, 63],
    [-1019, 904, 92],
    [-950, 1190, 108],
    [-1075, 1255, 148],
    [-1218, 1120, 83],
    [-1320, 1040, 52],
    [-1338, 1216, 87],
    [-1470, 1113, 63],
    [-1264, 520, 42],
    [-1500, 593, 65],
    [-1610, 632, 23],
    [-1770, 680, 47],
    [-2050, 770, 48],
    [-2190, 791, 38],
    [-2270, 1150, 68],
    [-2555, 1210, 83],
  ])
    block(...plot);

  // South Wharf's long exhibition hall and terraces on Victoria Harbour.
  mesh.tower(-1820, 0, 1172, 421, 26, 135, p.rail);
  for (let i = 0; i < 12; i++) {
    const x = -2030 + i * 35;
    mesh.quad([x, 26, 1098], [x + 35, 35, 1098], [x + 35, 35, 1246], [x, 26, 1246], p.glass);
    mesh.quad([x, 26, 1098], [x + 35, 35, 1098], [x + 35, 26, 1098], [x, 24, 1098], p.lit);
  }
  for (let i = 0; i < 8; i++) {
    block(-3100 + i * 109, 1385, [56, 81, 63, 98, 77, 55, 71, 46][i], 74, 60);
    block(-2740 + i * 75, 2228 + i * 22, [84, 109, 67, 54, 74, 82, 108, 73][i], 49, 54);
  }

  // Oval Docklands Stadium with two raised tracks for the sliding roof.
  const oval = (x, z, y) => (i) => [-2047 + x * Math.cos((i * tau) / 24), y, 2060 + z * Math.sin((i * tau) / 24)];
  band(24, oval(112, 136, 0), oval(126, 154, 26), [p.face, p.rail, p.rail]);
  band(24, oval(126, 154, 26), oval(126, 154, 30), [p.neon]);
  band(24, oval(126, 154, 30), oval(126, 154, 41), [p.rail, p.glass]);
  band(24, oval(130, 159, 41), oval(66, 85, 51), [ice, p.mark]);
  for (const s of [-1, 1]) {
    const x = -2047 + s * 79;
    mesh.box(x, 50, 2060, 7, 10, 275, white);
    for (const z of [1929, 2191]) {
      mesh.box(x, 0, z, 11, 68, 12, p.rail);
      mesh.box(x, 68, z, 13, 3, 14, p.lit);
    }
  }

  // The Melbourne Star, tilted in plan to face the bridge. Three passenger
  // cabins per arm, a separate back rim and a seven-point star in the hub.
  const wheel =
    (r, depth = 0) =>
    (i) => {
      const a = (i * tau) / 42,
        u = Math.sin(a) * r;
      return [-2918 + 0.866 * u + depth * 0.5, 65 + Math.cos(a) * r, 2570 - 0.5 * u + depth * 0.866];
    };
  for (const depth of [-5, 5]) {
    band(42, wheel(49, depth), wheel(53, depth), [white]);
    for (const i of [15, 27]) {
      const [x, , z] = wheel(76, depth * 4)(i);
      girder(wheel(0, depth)(0), [x, 0, z], 6, p.glass);
    }
  }
  band(42, wheel(53, -5), wheel(53, 5), [p.lit, ice, p.neon]);
  for (let i = 0; i < 42; i += 6) {
    girder(wheel(0)(i), wheel(51)(i), 3, ice);
    girder(wheel(49, -3)(i), wheel(49, -3)(i + 12), 2, p.neon);
  }
  for (let i = 0; i < 42; i += 2) {
    const [x, y, z] = wheel(55)(i);
    mesh.box(x, y - 2.5, z, 5, 5, 5, p.rail);
    mesh.box(x, y + 1, z, 5.4, 1.6, 5.4, p.lit);
  }
  mesh.box(-2918, 59, 2570, 13, 12, 13, p.neon);

  // Port Melbourne. High A frames, tension cables and suspended spreaders
  // stand out against the sky on the left of the Bolte climb.
  function crane(x, z, dir) {
    const paint = '#fb6446';
    const point = (u, v, y) => [x + u, y, z + dir * v];
    for (const s of [-1, 1]) {
      for (const v of [-1, 1]) girder(point(s * 13, v * 21, 0), point(s * 8, v * 7, 47), 5, paint);
      girder(point(s * 8, 7, 46), point(s * 8, 7, 79), 5, paint);
      for (const v of [-39, 35, 73]) girder(point(s * 8, 7, 78), point(s * 6, v, 49), 1.2, p.side);
    }
    mesh.box(x, 45, z + dir * 17, 18, 5, 114, paint);
    mesh.box(x, 50, z - dir * 19, 18, 9, 18, p.rail);
    mesh.box(x, 78, z + dir * 7, 22, 4, 6, white);
    mesh.box(x, 40, z + dir * 41, 9, 5, 8, p.lit);
    girder(point(0, 41, 40), point(0, 41, 22), 1.6, p.side);
    mesh.box(x, 20, z + dir * 41, 15, 3, 4, gold);
  }
  for (const x of [-3750, -3880, -4010]) crane(x, 1420, 1);
  for (const x of [-3550, -3720, -3890]) crane(x, 2130, -1);
  const cargo = [p.face, '#c44841', p.rail, '#428687', p.glass, '#e5864c'];
  // Sawtooth warehouse roofs south of the freeway and the port sidings.
  for (let i = 0; i < 21; i++) {
    const x = -4620 + i * 115,
      z = 310 + ((i * 73) % 168),
      h = 9 + ((i * 23) % 13);
    mesh.box(x, 0, z, 96, h, 68, i % 3 ? p.face : p.rail);
    for (let j = -48; j < 48; j += 24) {
      const a = x + j;
      mesh.quad([a, h, z - 34], [a + 24, h + 6, z - 34], [a + 24, h + 6, z + 34], [a, h, z + 34], p.rail);
      mesh.quad([a + 24, h, z - 34], [a + 24, h + 6, z - 34], [a + 24, h + 6, z + 34], [a + 24, h, z + 34], p.lit);
      mesh.box(a + 11, 0, z + 40, 21, 4 + (i % 3) * 3, 8, cargo[(i + j + 48) % 6]);
    }
  }
  for (let i = 0; i < 32; i++) {
    const x = (i < 16 ? -3740 : -3460) - 26 * (i % 8);
    const z = (i < 16 ? 1250 : 2190) + 18 * (i % 2) + (i % 16 < 8 ? 0 : 55);
    const h = 6 + (i % 3) * 3;
    mesh.box(x, 0, z, 24, h, 14, cargo[(i * 5) % 6]);
    mesh.box(x, h, z, 24, 3, 14, cargo[(i * 7 + 1) % 6]);
  }
}
