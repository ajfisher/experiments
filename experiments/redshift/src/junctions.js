// A sign per decision point, with the airport route on the same side as
// the lanes below it. Use a common scale so a single lane is still legible.
function junctionSign(j) {
  return bitmap(320, 64, (c) => {
    c.textAlign = 'center';
    c.font = 'bold 23px sans-serif';
    for (const side of [-1, 1]) {
      const target = side !== j.side;
      const x = side < 0 ? 0 : 162;
      box(c, '#ffffff', x, 0, 158, 64);
      box(c, target ? '#036953' : '#214878', x + 2, 2, 154, 60);
      c.fillStyle = target ? '#fff58a' : '#fff';
      c.fillText(target ? j.target || 'M2  Airport' : j.road, x + 79, 27, 146);
      const a = x + 79;
      line(c, c.fillStyle, 4, a - side * 7, 53, a + side * 7, 37, a + side * 7, 50, a + side * 7, 37, a - side * 6, 37);
    }
  });
}

function junctions(mesh, leg, p, sprites, start, end) {
  const inside = (d) => d >= start && d < end;
  for (const j of connections(leg)) {
    if (!j.entry && inside(j.sign ?? j.d - 98)) {
      const pt = station(leg, j.sign ?? j.d - 98);
      const s = section(leg, j.sign ?? j.d - 98);
      mesh.card(pt, sprites['j' + j.d], 15, 0, 5.9);
      for (const x of [Math.min(-7.5, s.left - 0.5), Math.max(7.5, s.right + 0.5)]) {
        const [u, y, z] = relative(pt, x);
        mesh.box(u, y, z, 0.32, 6, 0.32, p.rail);
        mesh.quad(relative(pt, 0, 5.65), relative(pt, x, 5.65), relative(pt, x, 6), relative(pt, 0, 6), p.glass);
      }
    }
    if (!inside(j.d)) continue;
    const pt = station(leg, j.d);
    const edge = j.branchX - j.side * j.branchHalf;
    if (!j.entry) {
      // A striped crash cushion at the point where the two roads part.
      const v = (x, y) => relative(pt, edge + x, y, -0.6);
      for (let i = 0; i < 6; i++) {
        const x = -0.84 + i * 0.28;
        mesh.quad(v(x, 0), v(x + 0.28, 0), v(x + 0.55, 1.15), v(x + 0.27, 1.15), i % 2 ? '#ffe448' : '#282143');
      }
      for (let m = 8; m <= 44; m += 4) {
        const mark = station(leg, j.d - m);
        const width = 0.73 * (1 - m / 54);
        const q = (x, z) => relative(mark, edge + x, 0.055, z);
        for (const side of [-1, 1]) mesh.quad(q(0, -1.5), q(side * width, 0), q(side * width, 0.65), q(0, -0.85), p.mark);
      }
      const lanes = j.shift ? j.after : j.before;
      for (let i = 0; i < lanes; i++) {
        const x = j.shift + (i - (lanes - 1) / 2) * lane;
        for (const m of [58, 116, 174]) {
          const pt = station(leg, j.d - m);
          const q = (u, v) => relative(pt, x + u - 0.08 * v * j.side, 0.055, v);
          mesh.quad(q(-0.2, -4), q(0.2, -4), q(0.2, 1), q(-0.2, 1), p.mark);
          mesh.quad(q(-1, 0.5), q(1, 0.5), q(0.05, 4), q(-0.05, 4), p.mark);
        }
      }
    }
    if (j.link) continue;
    // The outer suburbs have shorter scenic branches which turn away
    // behind the trees. Their throat is part of the same carriageway.
    const points = [
      [0, 0],
      [10, 0.9],
      [48, 6],
      [112, 19],
      [190, 40],
      [300, 85],
    ].map(([m, out]) => relative(station(leg, j.d + (j.entry ? -m : m)), j.branchX + out * j.side, Math.min(7, out * 0.13)));
    sideRoad(mesh, p, j.entry ? points.reverse() : points, j.branchHalf);
  }
}

function carriageway(mesh, leg, p, d, a, b, edge) {
  const s = section(leg, d),
    t = section(leg, d + 8 - 0.0001);
  const near = (x, h = 0) => relative(a, x, h);
  const far = (x, h = 0) => relative(b, x, h);
  const w = s.half;
  const cross = leg.signals.some(([z]) => Math.abs(z - d - 4) < 11);
  mesh.quad(
    near(s.centre - w),
    near(s.centre + w),
    far(t.centre + w),
    far(t.centre - w),
    p.asphalt[0],
    10 + s.lanes,
    -w,
    d,
    w,
    d + 8,
  );
  mesh.quad(near(s.left, -1.5), near(s.right, -1.5), far(t.right, -1.5), far(t.left, -1.5), p.side);
  for (const side of [-1, 1]) {
    const x = side < 0 ? s.left : s.right,
      y = side < 0 ? t.left : t.right;
    if ((s.extra || t.extra) * side > 0) {
      mesh.quad(near(s.centre + side * w), near(x), far(y), far(t.centre + side * w), p.asphalt[1]);
      mesh.quad(near(x), near(x - 0.14 * side), far(y - 0.14 * side), far(y), p.mark);
    }
    if (cross) {
      mesh.quad(near(x), near(x + 90 * side, -0.15), far(y + 90 * side, -0.15), far(y), p.asphalt[1]);
      continue;
    }
    const h = leg.sections[at(leg.sections, d)][2] === 'city' ? 0.16 : 0.74;
    mesh.quad(near(x, -1.5), near(x, h), far(y, h), far(y, -1.5), p.rail, 6, 0, d, 1, d + 8);
    mesh.quad(near(x, h), near(x - side * 0.24, h), far(y - side * 0.24, h), far(y, h), edge);
  }
}
