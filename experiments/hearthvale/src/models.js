// Batch static parts by material. A house with hundreds of individual timbers,
// shingles and panes still costs one draw call.
const Models = (() => {
  const T = THREE,
    { PI, cos, sin } = Math;
  const cube = new T.BoxGeometry(),
    ball = new T.IcosahedronGeometry(1, 0),
    round = new T.IcosahedronGeometry(1, 1);
  const cylinders = new Map();
  const timber = 0x5a3725,
    lightWood = 0x966139,
    dark = 0x392922,
    stone = 0x988877;
  const tunics = [0x9c3e2f, 0x607943, 0x457588, 0xc8983e, 0x983b4b, 0x596097, 0x54827b, 0x92533f];
  const hair = [0x452c21, 0x78412a, 0xaf6b37, 0x352625, 0xc39452];
  const skin = [0xe7aa7d, 0xbf7e56, 0xd79a6e, 0x975b42];
  class Batch {
    constructor(mat) {
      this.mat = mat;
      this.vertices = [];
      this.colors = [];
      this.normals = [];
    }
    shape(geo, c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
      const color = new T.Color(c);
      const m = new T.Matrix4()
        .makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ'))
        .scale(new T.Vector3(w, h, d))
        .setPosition(x, y, z);
      const normal = new T.Matrix3().getNormalMatrix(m);
      const v = new T.Vector3();
      for (let i = 0; i < (geo.index || geo.attributes.position).count; i++) {
        const n = geo.index ? geo.index.getX(i) : i;
        v.fromBufferAttribute(geo.attributes.position, n).applyMatrix4(m);
        this.vertices.push(v.x, v.y, v.z);
        v.fromBufferAttribute(geo.attributes.normal, n).applyNormalMatrix(normal);
        this.normals.push(v.x, v.y, v.z);
        this.colors.push(color.r, color.g, color.b);
      }
    }
    box(...args) {
      this.shape(cube, ...args);
    }
    orb(c, x, y, z, w, h = w, d = w, smooth = false) {
      this.shape(smooth ? round : ball, c, x, y, z, w, h, d);
    }
    pole(c, x, y, z, r, h, t = r, n = 8, rx = 0, ry = 0, rz = 0) {
      const ratio = t / r,
        key = n + ':' + ratio;
      if (!cylinders.has(key)) cylinders.set(key, new T.CylinderGeometry(ratio, 1, 1, n));
      this.shape(cylinders.get(key), c, x, y, z, r, h, r, rx, ry, rz);
    }
    beam(c, a, b, r) {
      const start = new T.Vector3(...a),
        end = new T.Vector3(...b);
      const dir = end.clone().sub(start),
        len = dir.length();
      const mid = start.lerp(end, 0.5);
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
      const e = new T.Euler().setFromQuaternion(q, 'YXZ');
      this.box(c, mid.x, mid.y, mid.z, r, len, r, e.x, e.y, e.z);
    }
    triangle(c, a, b, d, normal) {
      const color = new T.Color(c);
      const n =
        normal || new T.Triangle(...[a, b, d].map((v) => new T.Vector3(...v))).getNormal(new T.Vector3());
      for (const v of [a, b, d]) {
        this.vertices.push(...v);
        this.colors.push(color.r, color.g, color.b);
        this.normals.push(n.x, n.y, n.z);
      }
    }
    mesh(cast = true) {
      const g = new T.BufferGeometry();
      for (const [attr, array] of [
        ['position', this.vertices],
        ['normal', this.normals],
        ['color', this.colors],
      ])
        g.setAttribute(attr, new T.Float32BufferAttribute(array, 3));
      const mesh = new T.Mesh(g, this.mat);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      return mesh;
    }
  }
  function fence(batch, a, b, h = 0.49) {
    const count = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.97);
    let prev;
    for (let i = 0; i <= count; i++) {
      const [x, y, z] = a.map((v, j) => v + ((b[j] - v) * i) / count);
      batch.box(lightWood, x, y + h * 0.42, z, 0.076, h * 1.25, 0.076, 0.03, 0, 0.025 * sin(i * 5));
      if (prev)
        for (const k of [0.34, 0.81])
          batch.beam(timber, [prev[0], prev[1] + h * k, prev[2]], [x, y + h * k, z], 0.052);
      prev = [x, y, z];
    }
  }
  function barrel(b, x, y, z) {
    b.pole(lightWood, x, y + 0.205, z, 0.155, 0.41, 0.16, 10);
    for (const h of [0.06, 0.32]) b.pole(dark, x, y + h, z, 0.165, 0.037, 0.165, 10);
  }
  function windowPane(b, x, y, z, w = 0.36, side = 0) {
    function pane(c, dx, dy, dz, sx, sy, sz) {
      b.box(
        c,
        x + (side ? side * dz : dx),
        y + dy,
        z + (side ? dx : dz),
        side ? sz : sx,
        sy,
        side ? sx : sz,
      );
    }
    pane(dark, 0, 0, 0.012, w + 0.072, 0.57, 0.06);
    pane(0x695a43, 0, 0, 0.05, w, 0.49, 0.02);
    for (const sign of [-1, 1]) {
      pane(timber, sign * w * 0.5, 0, 0.064, 0.043, 0.54, 0.05);
      pane(0x795339, sign * w * 0.79, 0, 0.025, w * 0.42, 0.49, 0.04);
    }
    pane(timber, 0, 0, 0.072, 0.026, 0.47, 0.024);
    pane(timber, 0, 0.035, 0.072, w, 0.035, 0.024);
    pane(lightWood, 0, -0.29, 0.064, w + 0.13, 0.068, 0.15);
  }
  function roof(b, w, d, y, rise, palette, roll) {
    const run = w / 2 + 0.22,
      len = Math.hypot(run, rise),
      pitch = Math.atan2(rise, run);
    for (const sign of [-1, 1]) {
      b.box(dark, (sign * run) / 2, y + rise / 2, 0, len + 0.1, 0.13, d + 0.46, 0, 0, -sign * pitch);
      const rows = 11,
        cols = 10;
      for (let i = 0; i < rows; i++) {
        const k = (i + 0.5) / rows;
        for (let j = 0; j < cols; j++) {
          const z = ((j + 0.5) / cols - 0.5) * (d + 0.45);
          b.box(
            palette[Math.floor(roll() * palette.length)],
            sign * (run * k + 0.055),
            y + rise * (1 - k) + 0.09,
            z,
            len / rows + 0.042,
            0.087 + roll() * 0.024,
            (d + 0.46) / cols,
            0,
            0,
            -sign * (pitch - 0.09),
          );
        }
      }
      for (const s of [-1, 1])
        b.beam(
          timber,
          [0, y + rise + 0.09, s * (d / 2 + 0.236)],
          [sign * (run + 0.09), y - 0.04, s * (d / 2 + 0.236)],
          0.105,
        );
    }
    b.box(palette[1], 0, y + rise + 0.13, 0, 0.18, 0.16, d + 0.56);
  }
  function cottage(b, s, roll) {
    const inn = s.type === 'The Stag Inn',
      smith = s.type === 'Smithy',
      shop = s.type !== 'Cottage';
    const tall = inn || roll() < 0.27;
    const w = inn ? 3.07 : 2.12 + roll() * 0.45,
      d = inn ? 2.6 : 1.82 + roll() * 0.56;
    const h = tall ? 2.42 : 1.43 + roll() * 0.27,
      r = w * (0.46 + roll() * 0.19);
    const plaster = [0xead8b3, 0xdbc8a3, 0xf7e6bf, 0xe6d4ba, 0xd5b88e][s.id % 5];
    const palettes = [
      [0xa44c2c, 0xb05733, 0xc16b42, 0xaf5232, 0xa95532],
      [0x6a5f55, 0x756454, 0x67564b, 0x6f5d52],
      [0xa47a40, 0xaf824b, 0xbb8e56, 0xb78a52],
      [0x88432d, 0x98492f, 0x92452a, 0xa34b2e],
    ];
    const palette = palettes[inn ? 1 : smith ? 3 : s.id % 4];
    b.box(stone, 0, -0.13, 0, w + 0.09, 0.75, d + 0.08);
    b.box(plaster, 0, h / 2 + 0.09, 0, w, h - 0.17, d);
    for (const sign of [-1, 1]) {
      const z = sign * (d * 0.5 + 0.003);
      b.triangle(plaster, [(-sign * w) / 2, h - 0.02, z], [(sign * w) / 2, h - 0.02, z], [0, h + r, z]);
      b.box(timber, 0, h, z, w + 0.13, 0.13, 0.12);
      b.box(timber, 0, h + r * 0.46, z, 0.13, r, 0.12);
      for (const side of [-1, 1]) {
        b.box(timber, side * w * 0.49, h * 0.5, z, 0.134, h, 0.13);
        b.box(timber, side * 0.38, h * 0.5, z, 0.083, h, 0.096);
        b.beam(timber, [side * w * 0.415, h, z], [0, h + r * 0.82, z], 0.089);
        b.box(timber, side * w * 0.25, h + r * 0.23, z, 0.074, r * 0.45, 0.08);
        windowPane(b, side * w * 0.305, 0.85, z * 1.007, 0.305);
        if (tall) windowPane(b, side * w * 0.305, 1.92, z, 0.32);
      }
      const x = sign * w * 0.5;
      for (const k of [-1, 0, 1]) b.box(timber, x, h / 2, d * 0.31 * k, 0.1, h, 0.095);
      for (const k of [-1, 1]) {
        windowPane(b, x, 0.82, k * d * 0.155, 0.33, sign);
        if (tall) b.beam(timber, [x, 1.33, k * d * 0.45], [x, h, 0], 0.09);
      }
      if (tall) {
        b.box(timber, x, 1.34, 0, 0.15, 0.12, d + 0.1);
        b.box(timber, 0, 1.34, z, w, 0.1, 0.13);
      }
    }
    b.box(dark, 0, 0.53, d / 2 + 0.03, 0.65, 1.12, 0.12);
    for (let i = -2; i <= 2; i++) b.box(0x885532, i * 0.102, 0.5, d / 2 + 0.104, 0.096, 1, 0.042);
    for (const y of [0.19, 0.78]) b.box(dark, 0, y, d / 2 + 0.135, 0.48, 0.043, 0.023);
    b.orb(0xd0a452, 0.16, 0.5, d / 2 + 0.17, 0.04);
    b.box(stone, 0, 0.045, d / 2 + 0.19, 0.84, 0.166, 0.37);
    roof(b, w, d, h, r, palette, roll);
    const cx = -w * 0.28,
      cz = -d * 0.22,
      cy = h + r + 0.23;
    b.box(0x95715c, cx, cy - 0.83, cz, 0.32, 1.63, 0.36);
    b.box(0x704835, cx, cy, cz, 0.4, 0.16, 0.44);
    b.box(dark, cx, cy + 0.086, cz, 0.215, 0.025, 0.22);
    barrel(b, w * 0.5 + 0.25, 0, d * 0.34);
    if (shop) {
      b.box(timber, w * 0.4, 1.4, d * 0.5 + 0.33, 0.064, 0.074, 0.81);
      b.box(0x67432b, w * 0.4, 1.1, d * 0.5 + 0.64, 0.49, 0.36, 0.069);
      b.box(0xdfb960, w * 0.4, 1.1, d * 0.5 + 0.683, 0.19, 0.19, 0.03, 0, 0, PI / 4);
    } else {
      for (let i = 0; i < 5; i++)
        b.pole(
          lightWood,
          w * 0.52 + 0.135,
          0.095 + (i % 2) * 0.15,
          -0.56 + Math.floor(i / 2) * 0.17,
          0.09,
          0.52,
          0.09,
          7,
          0,
          0,
          PI / 2,
        );
    }
    // A small kitchen garden below the shutters.
    const garden = Land.random(s.id * 7489);
    for (const side of [-1, 1]) {
      const wx = side * w * 0.316,
        wz = d / 2 + 0.185;
      b.box(0x805037, wx, 0.46, wz, 0.62, 0.152, 0.21);
      for (let i = 0; i < 12; i++) {
        const x = wx + garden() * 0.54 - 0.27,
          z = wz + garden() * 0.18 - 0.09;
        const y = 0.57 + garden() * 0.083;
        b.orb(0x597b32, x, y - 0.048, z, 0.093, 0.094, 0.076);
        b.orb([0xb83628, 0xffbc56, 0xf4e9c4][s.id % 3], x, y + 0.017, z + 0.018, 0.047, 0.041, 0.047);
      }
    }
    return [cx, cy, cz];
  }
  function mill(b, mat) {
    b.pole(stone, 0, 0.23, 0, 1.07, 1.25, 1.01, 12);
    b.pole(0xeee1c2, 0, 2.06, 0, 1.03, 3.22, 0.71, 12);
    for (const y of [1.2, 3.45]) b.pole(timber, 0, y, 0, 1.14 - 0.092 * y, 0.12, 1.14 - 0.092 * y, 12);
    b.pole(0x563d30, 0, 4.07, 0, 1.08, 1.16, 0.16, 12);
    b.pole(0x875738, 0, 4.74, 0, 0.12, 0.29, 0.025, 8);
    b.box(timber, 0, 0.54, 1, 0.56, 1.13, 0.115);
    windowPane(b, 0.0, 2.23, 0.863, 0.32);
    for (const i of [-1, 1]) windowPane(b, i * 0.81, 2.6, 0, 0.32, i);
    b.pole(timber, 0, 3.45, 1.03, 0.19, 0.83, 0.19, 10, PI / 2);
    const sails = new Batch(mat);
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2;
      function strip(c, x, y, z, w, h, d) {
        sails.box(c, x * cos(a) - y * sin(a), y * cos(a) + x * sin(a), z, w, h, d, 0, 0, a);
      }
      strip(timber, 0, 1.53, 0, 0.092, 3.1, 0.115);
      strip(0xf3e5bf, 0.266, 1.89, -0.021, 0.48, 2.22, 0.042);
      strip(lightWood, 0.52, 1.89, 0.002, 0.04, 2.3, 0.05);
      for (let j = 0; j <= 9; j++) strip(lightWood, 0.26, 0.79 + 0.244 * j, 0.022, 0.6, 0.033, 0.04);
    }
    sails.orb(dark, 0, 0, 0.04, 0.18, 0.18, 0.18, true);
    const mesh = sails.mesh();
    mesh.position.set(0, 3.45, 1.47);
    return mesh;
  }
  function market(b) {
    // Market handcart with iron-rimmed spoked wheels.
    const cx = 2.18,
      cz = 1.86;
    b.box(lightWood, cx, 0.38, cz, 0.89, 0.105, 1.28);
    for (const sign of [-1, 1]) {
      b.box(timber, cx + 0.3 * sign, 0.324, cz + 0.49, 0.066, 0.093, 2.22);
      b.box(lightWood, cx + 0.41 * sign, 0.539, cz, 0.061, 0.23, 1.33);
      const x = cx + 0.521 * sign;
      for (let i = 0; i < 12; i++) {
        const a = (i * PI) / 6;
        b.box(dark, x, 0.348 + 0.325 * sin(a), cz + 0.325 * cos(a), 0.078, 0.052, 0.185, PI / 2 - a);
        if (i % 2 === 0)
          b.beam(lightWood, [x, 0.348, cz], [x, 0.348 + 0.325 * sin(a), cz + 0.325 * cos(a)], 0.035);
      }
      b.pole(timber, x, 0.348, cz, 0.068, 0.16, 0.068, 8, 0, 0, PI / 2);
    }
    barrel(b, cx, 0.4, cz - 0.286);
    for (const side of [-1, 1])
      b.orb(0xceb27e, cx + 0.182 * side, 0.659, cz + 0.19, 0.201, 0.244, 0.18, true);
    // A shingled well, two awnings and trays of produce around the green.
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6;
      b.box(stone, -1.52 + sin(a) * 0.45, 0.23, -1.47 + cos(a) * 0.45, 0.24, 0.46, 0.16, 0, a);
    }
    for (const x of [-2.04, -1]) b.box(timber, x, 0.86, -1.47, 0.09, 1.73, 0.1);
    for (const s of [-1, 1])
      b.box(0x87432c, -1.52 + s * 0.31, 1.65, -1.47, 0.84, 0.085, 1.24, 0, 0, -s * 0.56);
    b.pole(0x332e29, -1.52, 0.31, -1.47, 0.36, 0.026);
    for (const [x, z, c] of [
      [1.8, -1.78, 0xaa3e29],
      [-2.07, 1.72, 0x4f827b],
    ]) {
      b.box(lightWood, x, 0.32, z, 1.66, 0.58, 0.68);
      for (const s of [-1, 1])
        for (const k of [-1, 1]) b.box(timber, x + s * 0.78, 0.82, z + k * 0.34, 0.061, 1.64, 0.061);
      for (let i = -3; i <= 3; i++) {
        const color = i % 2 ? 0xf9e4bb : c;
        for (const s of [-1, 1])
          b.box(color, x + i * 0.268, 1.61, z + s * 0.293, 0.269, 0.05, 0.69, s * 0.45);
        b.box(color, x + i * 0.268, 1.388, z + 0.61, 0.269, 0.18, 0.05);
        for (let j = 0; j < 3; j++)
          b.orb(
            [0xc55628, 0xe4ab31, 0x9da240][j],
            x + i * 0.196,
            0.662,
            z + 0.18 - j * 0.18,
            0.1,
            0.092,
            0.095,
          );
      }
      barrel(b, x + 0.99, 0, z);
    }
  }
  function site(s, mat, seed, progress) {
    const group = new T.Group(),
      b = new Batch(mat);
    const roll = Land.random(seed + s.id * 7887);
    if (progress != null) {
      b.box(stone, 0, 0.03, 0, 2.35, 0.27, 2.15);
      for (const sign of [-1, 1]) {
        for (const j of [-1, 1]) b.box(timber, sign * 1.11, 0.76, j * 1, 0.12, 1.57, 0.12);
        b.box(lightWood, 0, 1.5, sign * 1, 2.3, 0.11, 0.11);
        if (progress > 0) b.box(timber, sign * 1.11, 1.5, 0, 0.11, 0.11, 2.18);
        if (progress > 1)
          for (const j of [-1, 0, 1]) b.beam(lightWood, [0, 2.49, j], [sign * 1.16, 1.5, j], 0.09);
      }
    } else if (s.type === 'Windmill') {
      group.userData.sails = mill(b, mat);
      group.add(group.userData.sails);
    } else if (s.id === 0) market(b);
    else group.userData.chimney = cottage(b, s, roll);
    group.add(b.mesh());
    group.rotation.y = s.angle;
    group.userData.site = s.id;
    return group;
  }
  function citizen(p, mat) {
    const g = new T.Group(),
      b = new Batch(mat),
      robe = tunics[p.id % tunics.length],
      face = skin[p.first % 4];
    const color = p.age >= 65 ? 0xb6aca1 : hair[p.last % hair.length];
    b.pole(robe, 0, 0.405, 0, 0.151, 0.31, 0.117, 9);
    b.pole(timber, 0, 0.395, 0, 0.146, 0.042, 0.14, 9);
    b.pole(0xe0cea9, 0, 0.561, 0, 0.139, 0.05, 0.078);
    b.orb(face, 0, 0.67, 0.015, 0.103, 0.127, 0.107, true);
    b.orb(color, 0, 0.72, -0.013, 0.115, 0.102, 0.124, true);
    b.orb(color, 0, 0.659, -0.065, 0.104, 0.117, 0.076);
    b.orb(face, 0, 0.655, 0.119, 0.017, 0.023, 0.02);
    b.box(0x81422d, 0, 0.627, 0.112, 0.038, 0.007, 0.008);
    b.box(0xe0bd64, 0, 0.396, 0.143, 0.052, 0.05, 0.025);
    if (p.id % 4 === 0) b.pole(0xe6d2ae, 0, 0.296, 0, 0.166, 0.126, 0.137, 10);
    if (p.id % 5 === 2) b.orb(color, 0, 0.66, -0.14, 0.076, 0.096, 0.083, true);
    for (const s of [-1, 1]) b.orb(0x34281e, s * 0.043, 0.679, 0.109, 0.009, 0.012, 0.009);
    if (p.id % 3 === 0) {
      b.pole(0xbc8947, 0, 0.765, 0, 0.177, 0.036, 0.18, 12);
      b.pole(0xd0a356, 0, 0.804, 0, 0.117, 0.09, 0.085, 12);
    } else if (p.id % 3 === 1) b.pole(robe, 0, 0.785, -0.004, 0.126, 0.074, 0.062, 10);
    g.add(b.mesh());
    const limbs = [];
    for (const side of [-1, 1]) {
      const leg = new Batch(mat),
        arm = new Batch(mat);
      leg.pole(0x584738, 0, -0.119, 0, 0.044, 0.252, 0.059);
      leg.box(dark, 0, -0.221, 0.017, 0.091, 0.097, 0.156);
      arm.pole(robe, 0, -0.101, 0, 0.046, 0.227, 0.056);
      arm.orb(face, 0, -0.244, 0.016, 0.041, 0.055, 0.045);
      const foot = leg.mesh(),
        hand = arm.mesh();
      foot.position.set(side * 0.061, 0.27, 0);
      hand.position.set(side * 0.15, 0.542, 0);
      hand.rotation.z = side * 0.12;
      g.add(foot, hand);
      limbs.push(foot, hand);
    }
    g.userData = { limbs, person: p.id, stage: p.age >= 65 ? 2 : p.age >= 16 ? 1 : 0 };
    g.scale.setScalar(p.age < 16 ? 0.61 + p.age * 0.018 : 1);
    return g;
  }
  return { Batch, fence, site, citizen, tunics, skin, hair };
})();
