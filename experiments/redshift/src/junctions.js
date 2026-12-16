// Locate both signs on the same road in the 3D and Canvas views.
function signStations(j) {
  const last = j.sign ?? j.d - 98;
  return j.advanceSign ? [j.advanceSign, last] : [last];
}
function signWidth(j) {
  return j.lead ? 18.4 : 15;
}
function junctionSign(j) {
  return bitmap(320, 64, (c) => {
    c.textAlign = 'center';
    c.font = 'bold 23px sans-serif';
    // Project the gore and lane centres onto the gantry. At Todd Road
    // the middle lane continues to the airport with the left lane.
    const pixels = 320 / signWidth(j);
    const split = j.lead ? Math.round(160 + (j.branchX - j.side * j.branchHalf) * pixels) : 160;
    for (const side of [-1, 1]) {
      const target = side !== j.side;
      const x = side < 0 ? 0 : split + 2;
      const width = side < 0 ? split - 2 : 320 - x;
      box(c, '#ffffff', x, 0, width, 64);
      box(c, target ? '#036953' : '#214878', x + 2, 2, width - 4, 60);
      c.fillStyle = target ? '#fff58a' : '#fff';
      c.fillText(target ? j.target || 'M2  Airport' : j.road, x + width / 2, 27, width - 12);
      const arrows = j.lead ? (target ? j.after : j.before - j.after) : 1;
      for (let k = 0; k < arrows; k++) {
        const i = side < 0 ? k : j.before - arrows + k;
        const a = j.lead ? 160 + (i - (j.before - 1) / 2) * lane * pixels : x + width / 2;
        line(c, c.fillStyle, 4, a - side * 7, 53, a + side * 7, 37, a + side * 7, 50, a + side * 7, 37, a - side * 6, 37);
      }
    }
  });
}

function junctions(mesh, leg, p, sprites, start, end) {
  const inside = (d) => d >= start && d < end;
  for (const j of connections(leg)) {
    if (!j.entry)
      for (const d of signStations(j)) {
        if (!inside(d)) continue;
        const pt = station(leg, d);
        const s = section(leg, d);
        const half = signWidth(j) / 2;
        mesh.card(pt, sprites['j' + j.d], 2 * half, 0, 5.9);
        for (const x of [Math.min(-half, s.left - 0.5), Math.max(half, s.right + 0.5)]) {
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
        for (let m = j.lead ? 32 : 58; m <= (j.lead ? 472 : 174); m += j.lead ? 40 : 58) {
          const pt = station(leg, j.d - m);
          // Match local pitch so pavement arrows survive a crest.
          const grade = (elevation(leg, j.d - m + 4) - elevation(leg, j.d - m - 4)) / 8;
          const q = (u, v) => relative(pt, x + u - (j.lead ? 0.16 : 0.08) * v * j.side, 0.06 + v * grade, v);
          if (j.lead) {
            const mark = (u, v) => relative(pt, x + u, 0.04 + v * grade, v);
            mesh.quad(mark(-1.58, -5), mark(1.58, -5), mark(1.58, 5), mark(-1.58, 5), '#077a67');
          }
          mesh.quad(q(-0.2, -4), q(0.2, -4), q(0.2, 1), q(-0.2, 1), p.mark);
          mesh.quad(q(-1, 0.5), q(1, 0.5), q(0.05, 4), q(-0.05, 4), p.mark);
        }
      }
    }
    if (j.link === 'flemington') {
      const points = [
        [9374, -29, 0.4],
        [9440, -19, 2.8],
        [9540, -14, 5.2],
        [9663, -13, 6.1],
        [9740, -12, 6.5],
        [j.d, j.branchX, pt.y],
      ];
      sideRoad(
        mesh,
        p,
        points.map(([d, x, y]) => {
          const a = station(leg, d);
          return relative(a, x, y - a.y);
        }),
        j.branchHalf,
      );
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
