// Each installation belongs to the sector containing its anchor, including
// pieces that extend a little way over a sector boundary.
function architecture(mesh, leg, p, start, end) {
  if (leg.id !== 'mel') return;
  const inside = (d) => d >= start && d < end;
  const day = p === lights.day,
    night = p === lights.night;
  const median = 9.25; // Midpoint between the two four-lane carriageways.

  function prism(a, b, front, side, cap) {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      mesh.quad(a[i], a[j], b[j], b[i], i % 2 ? side : front);
    }
    mesh.quad(...b, cap);
  }

  function bolte(d) {
    const mid = station(leg, d);
    const silver = day ? '#e2edff' : night ? '#a6c9f6' : '#ffe3d7';
    const blue = night ? '#3975cf' : '#8499bc';
    const ice = '#a5f8ff';
    // Independent 6.5 m square towers at the central pier. The 140 m
    // dimension is measured from the water, not from the road surface.
    for (const side of [-1, 1]) {
      const centre = median + side * 23;
      const point = (x, y, z) => relative(mid, centre + x, y - mid.y, z);
      const square = (r, h) => [point(-r, h, -r), point(r, h, -r), point(r, h, r), point(-r, h, r)];
      prism(square(4.4, 0), square(4.4, 3.5), p.rail, p.side, p.glass);
      prism(square(3.25, 3.5), square(3.25, 140), silver, blue, ice);
      // Thin bevels catch the light on the river side and the inner edge.
      const edge = -side * 3.27;
      mesh.quad(point(edge, 3.5, -3.25), point(edge, 3.5, -2.62), point(edge, 140, -2.62), point(edge, 140, -3.25), ice);
      mesh.quad(
        point(-3.25, 3.5, -3.27),
        point(-2.9, 3.5, -3.27),
        point(-2.9, 140, -3.27),
        point(-3.25, 140, -3.27),
        '#fff9e9',
      );
      prism(square(0.64, 140), square(0.64, 141.1), '#ff2844', '#ce173c', '#ff8c66');
    }

    // Tapered red box girders beneath the two 173 m river spans and
    // 72 m approach spans, with a silver leading edge on the parapets.
    const spans = [
      [-245, 3],
      [-173, 8],
      [-87, 3],
      [0, 10],
      [87, 3],
      [173, 8],
      [245, 3],
    ];
    for (const centre of [0, 2 * median]) {
      for (let i = 0; i < spans.length; i++) {
        const [s, depth] = spans[i];
        const a = station(leg, d + s);
        if (depth > 3) {
          const [x, , z] = relative(a, centre);
          mesh.box(x, 0, z, 6.4, a.y - depth + 1, 7, p.rail);
        }
        if (!i) continue;
        const [t, prev] = spans[i - 1];
        const b = station(leg, d + t);
        for (const side of [-1, 1]) {
          const x = centre + side * 5.6,
            foot = centre + side * 3.7;
          mesh.quad(
            relative(a, x, -1.4),
            relative(a, foot, -depth),
            relative(b, foot, -prev),
            relative(b, x, -1.4),
            night ? '#702442' : '#ba4048',
          );
        }
        mesh.quad(
          relative(a, centre - 3.7, -depth),
          relative(a, centre + 3.7, -depth),
          relative(b, centre + 3.7, -prev),
          relative(b, centre - 3.7, -prev),
          p.side,
        );
      }
    }
    for (let i = -245; i < 245; i += 10) {
      const a = station(leg, d + i),
        b = station(leg, d + i + 10);
      for (const side of [-1, 1]) {
        const x = median + side * 17.7;
        mesh.quad(
          relative(a, x, -1.32),
          relative(a, x + side * 0.38, -0.25),
          relative(b, x + side * 0.38, -0.25),
          relative(b, x, -1.32),
          silver,
        );
        mesh.quad(relative(a, x, 0.72), relative(a, x, 0.91), relative(b, x, 0.91), relative(b, x, 0.72), blue);
        mesh.quad(relative(a, x, 0.91), relative(a, x, 0.99), relative(b, x, 0.99), relative(b, x, 0.91), ice);
      }
      // Keep the sides clear for the Docklands and port views.
      const lamp = (x, y, z = 0) => relative(a, median + x, y, z);
      mesh.quad(lamp(-1, 0.1), lamp(1, 0.1), relative(b, median + 1, 0.1), relative(b, median - 1, 0.1), p.rail);
      const [x, y, z] = lamp(0, 0);
      mesh.box(x, y, z, 0.13, 8.1, 0.13, p.rail);
      for (const s of [-1, 1]) {
        mesh.quad(lamp(0, 7.7), lamp(s * 1.5, 8.3), lamp(s * 1.5, 8.49), lamp(0, 7.94), blue);
        mesh.quad(
          lamp(s * 0.75, 8, -0.19),
          lamp(s * 1.55, 8.3, -0.19),
          lamp(s * 1.55, 8.3, 0.19),
          lamp(s * 0.75, 8, 0.19),
          day ? silver : ice,
        );
      }
    }
  }

  function soundTube(d) {
    // One ellipse spans both decks. Only the west side wraps in steel
    // above the road. The east side has open sky between the ribs.
    const frames = 50,
      facets = 16;
    const colours = ['#5befff', '#68baff', '#ad91ff', '#ff88da', '#ff8c71', '#ffe78b'];
    const ribs = Array.from({ length: facets + 1 }, (_, i) => {
      const t = (i * Math.PI) / facets;
      return [Math.cos(t), Math.sin(t)];
    });
    const shell = day ? ['#8297b2', '#9eb5cf', '#adc5da'] : [p.side, p.face, p.rail];
    for (let n = 0; n <= frames; n++) {
      const a = station(leg, d + n * 6),
        b = station(leg, d + (n + 1) * 6);
      const led = day ? '#edfaff' : colours[Math.floor(n / 5) % colours.length];
      const arc = (pt, i, inset = 0, depth = 0) => {
        const [x, y] = ribs[i];
        return relative(pt, median - x * (20.3 - inset), 0.66 + y * (12 - inset), depth);
      };
      for (let i = 0; i < facets; i++) {
        // The silver front flanges and illuminated undersides have depth
        // so the arch remains visible when looking straight through it.
        mesh.quad(arc(a, i), arc(a, i + 1), arc(a, i + 1, 0.68), arc(a, i, 0.68), day ? '#c8d9eb' : p.glass);
        mesh.quad(arc(a, i, 0.68), arc(a, i + 1, 0.68), arc(a, i + 1, 0.68, 0.42), arc(a, i, 0.68, 0.42), led);
        if (n === frames) continue;
        if (i < 9) mesh.quad(arc(a, i), arc(a, i + 1), arc(b, i + 1), arc(b, i), shell[Math.floor(i / 3)]);
        if (i % 3 === 0)
          mesh.quad(arc(a, i, 0.08), arc(a, i, 0.31), arc(b, i, 0.31), arc(b, i, 0.08), day ? '#556d8a' : '#5682bb');
      }
      if (n === frames) continue;
      for (const i of [0, facets]) {
        const foot = median + (i ? 17.65 : -17.65);
        mesh.quad(arc(a, i), relative(a, foot, -1.5), relative(b, foot, -1.5), arc(b, i), p.rail);
        mesh.quad(arc(a, i), relative(a, foot, 0.6), relative(b, foot, 0.6), arc(b, i), p.rail);
      }
    }
  }

  function mountAlexander() {
    // Simplified Vicmap Transport centreline (State of Victoria, CC BY 4.0).
    // The street and its tram reservation pass under both motorway decks.
    mesh.quad([-3150, -0.6, 5080], [-2450, -0.6, 5080], [-2450, -0.6, 5770], [-3150, -0.6, 5770], p.land);
    const street = [
      [-3102, 5739],
      [-2957, 5653],
      [-2914, 5629],
      [-2878, 5593],
      [-2850, 5552],
      [-2783, 5444],
      [-2726, 5353],
      [-2678, 5271],
      [-2636, 5194],
      [-2618, 5169],
      [-2593, 5144],
      [-2516, 5065],
    ];
    let prev,
      run = 0;
    for (let i = 0; i < street.length; i++) {
      const [x, z] = street[i];
      const a = street[Math.max(0, i - 1)],
        b = street[Math.min(street.length - 1, i + 1)];
      const span = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const pt = { x, z, y: 0.2, dx: (b[0] - a[0]) / span, dz: (b[1] - a[1]) / span };
      if (prev) {
        const next = run + Math.hypot(x - prev.x, z - prev.z);
        const strip = (l, r, h, ink, material = 0) =>
          mesh.quad(
            relative(prev, l, h),
            relative(prev, r, h),
            relative(pt, r, h),
            relative(pt, l, h),
            ink,
            material,
            l,
            run,
            r,
            next,
          );
        strip(-11, 11, 0, p.asphalt[1], 4);
        strip(-3, 3, 0.06, p.side);
        for (const rail of [-2.3, -0.8, 0.8, 2.3]) strip(rail - 0.08, rail + 0.08, 0.1, p.rail);
        for (const x of [-11, 11])
          mesh.quad(relative(prev, x), relative(prev, x, -1.2), relative(pt, x, -1.2), relative(pt, x), p.side);
        run = next;
      }
      prev = pt;
    }
    // Keep the diagonal crossing clear between the two sets of hammerheads.
    for (const x of [0, median * 2]) {
      for (const d of [9296, 9376]) {
        const a = station(leg, d);
        const [east, , north] = relative(a, x);
        mesh.box(east, -1, north, 3.2, a.y - 1, 3.2, p.rail);
        const cap = (w, h) => [
          relative(a, x - w, h, -1.4),
          relative(a, x + w, h, -1.4),
          relative(a, x + w, h, 1.4),
          relative(a, x - w, h, 1.4),
        ];
        prism(cap(2, -3.2), cap(7, -1.7), p.rail, p.side, p.face);
      }
      for (let d = 9296; d < 9376; d += 8) {
        const a = station(leg, d),
          b = station(leg, d + 8);
        for (const s of [-6, -2, 2, 6]) {
          const l = x + s;
          mesh.quad(relative(a, l, -1), relative(a, l, -1.9), relative(b, l, -1.9), relative(b, l, -1), p.face);
          mesh.quad(
            relative(a, l - 0.4, -1.9),
            relative(a, l + 0.4, -1.9),
            relative(b, l + 0.4, -1.9),
            relative(b, l - 0.4, -1.9),
            p.side,
          );
        }
      }
    }
  }

  function flemingtonBridge() {
    // Pick up the four rails from the yards under CityLink. Rise into
    // Flemington Bridge station, then span Mt Alexander Rd towards Royal Park.
    const centre = { x: -2768, z: 5198, y: 7.5, dx: 0.786, dz: 0.618 };
    const atRail = (x, h, s) => relative(centre, x, h, s);
    const platform = (l, r, from, to, bottom, top, ink, roof) => {
      const ring = (h) => [atRail(l, h, from), atRail(r, h, from), atRail(r, h, to), atRail(l, h, to)];
      prism(ring(bottom), ring(top), ink, ink, roof);
    };
    const descent = (s) => 7.1 * Math.max(0, (s - 165) / 245);
    const track = (x, h, s) => {
      if (s === -142) return [-2880 + x, 0.4 + h, 5110];
      return atRail(x, h - descent(s), s);
    };
    for (const [from, to] of [
      [-142, -64],
      [-64, 165],
      [165, 410],
    ]) {
      const line = (x, h, w, height, ink) =>
        mesh.quad(track(x, h, from), track(x + w, h + height, from), track(x + w, h + height, to), track(x, h, to), ink);
      line(-5, -0.12, 10, 0, p.side);
      line(-5, -1.4, 10, 0, p.side);
      for (const x of [-4, -2, 2, 4]) line(x - 0.11, 0, 0.22, 0, p.rail);
      for (const side of [-1, 1]) {
        line(side * 5, -1.4, 0, 1.28, p.face);
        if (from >= -64) line(side * 3, 5.8, 0, 0.09, p.side);
      }
    }
    for (let s = -60; s <= 390; s += 50) {
      const h = -descent(s);
      if (s <= 340) platform(-4, 4, s - 1, s + 1, -8.5, h - 0.2, p.rail, p.side);
      const w = s < 90 ? 10 : 5;
      for (const side of [-1, 1]) {
        const [x, y, z] = atRail(side * w, h - 1, s);
        mesh.box(x, y, z, 0.21, 7.5, 0.21, p.rail);
      }
      platform(-w, w, s - 0.12, s + 0.12, h + 5.8, h + 6.2, p.rail, p.glass);
    }
    for (const side of [-1, 1]) {
      const inner = 4.8 * side,
        outer = 10 * side;
      platform(inner, outer, -64, 80, -1.4, 1.05, p.face, p.rail);
      platform(inner, inner + side * 0.45, -64, 80, 0.84, 1.1, p.lit, '#ffcf44');
      platform(inner, outer, -22, 38, 4.45, 4.85, '#357dc4', p.glass);
      platform(inner, inner + side, -22, 38, 4.28, 4.45, p.lamp, p.rail);
      for (let s = -20; s <= 36; s += 8) {
        const [x, y, z] = atRail(8.3 * side, 1, s);
        mesh.box(x, y, z, 0.28, 3.5, 0.28, p.rail);
      }
    }
  }

  function altTower() {
    // Alexander Lombard Tower, Travancore. Follow the curved edge of
    // each balcony around the south face of the glazed residential floors.
    const base = { ...station(leg, 9475), x: -2794, y: 0, z: 5542 };
    const point = (x, h, z) => relative(base, x, h, z);
    const podium = (h) => [point(-20, h, -28), point(20, h, -28), point(20, h, 28), point(-20, h, 28)];
    prism(podium(-1), podium(17), p.face, p.rail, p.leaf);
    const footprint = [
      [-15, -15],
      [-12, -21],
      [-4, -24],
      [6, -23],
      [14, -19],
      [16, -13],
      [16, 19],
      [-15, 19],
    ];
    for (let i = 0; i < footprint.length; i++) {
      const [x, z] = footprint[i],
        [u, v] = footprint[(i + 1) % footprint.length];
      mesh.quad(point(x, 17, z), point(u, 17, v), point(u, 86, v), point(x, 86, z), i === 2 ? p.glass : p.face, 2);
      mesh.quad(point(x, 86, z), point(u, 86, v), point(0, 86, 0), point(0, 86, 0), p.rail);
      if (i >= 6) continue;
      for (let floor = 0; floor <= 20; floor++) {
        const h = 17 + 3.45 * floor;
        const band = (x, z, rise) => point(x * 1.05, h + rise, z * 1.05);
        mesh.quad(band(x, z, 0), band(u, v, 0), band(u, v, 0.48), band(x, z, 0.48), day ? '#e6f1ff' : p.rail);
      }
    }
  }

  function gateway(d) {
    const anchor = station(leg, d);
    const pt = (x, y, z) => relative(anchor, x, y, z);
    // The cantilever starts beyond the opposing carriageway on the east.
    // Rotate the whole 5 m square section through 30 degrees, bury its heel.
    const cos = Math.sqrt(3) / 2;
    function beam(length) {
      const corner = (v, z) => pt(42 - length * cos + v * 0.5, length * 0.5 + v * cos, z);
      return [corner(-2.5, -2.5), corner(2.5, -2.5), corner(2.5, 2.5), corner(-2.5, 2.5)];
    }
    prism(beam(-6), beam(70), '#ffdf25', '#ed9417', '#fff694');

    // A single straight line of parallel red columns crosses the curving
    // road. Leave a gap of 23 pitches between the two banks. First the
    // pool on the right, then the near row on the left, heading outbound.
    const lateral = 0.38,
      forward = Math.sqrt(1 - lateral * lateral);
    const line = (s, h, offset = 0) => pt(-22 - lateral * s + forward * offset, h, 14 + forward * s + lateral * offset);
    function oval(i, border) {
      const t = (i * Math.PI) / 14;
      return line(-220.5 + (69 + border) * Math.sin(t), 0.78, (13 + border) * Math.cos(t));
    }
    for (let i = 0; i < 28; i++) {
      mesh.quad(oval(i, 0), oval(i + 1, 0), oval(i + 1, 1.5), oval(i, 1.5), p.rail);
      if (i < 14) mesh.quad(oval(i, 0), oval(i + 1, 0), oval(28 - i - 1, 0), oval(28 - i, 0), p.glass, 5);
    }
    for (let i = -40; i <= 20; i++) {
      if (i > -23 && i < 0) continue;
      const section = (h) => {
        const x = h * Math.tan(Math.PI / 9);
        return [
          line(i * 7 - 0.5, h, x - 0.5),
          line(i * 7 - 0.5, h, x + 0.5),
          line(i * 7 + 0.5, h, x + 0.5),
          line(i * 7 + 0.5, h, x - 0.5),
        ];
      };
      prism(section(-1), section(28), '#ff3441', night ? '#ec1c54' : '#b91c35', '#ff7862');
    }
    // The orange screen follows the far side of the Flemington Rd exit.
    // It gradually leans through vertical and back the other way.
    function wall(z, h) {
      const lean = Math.sin(((z + 316) * Math.PI) / 250) * 0.21;
      return pt(52 - 0.153 * z + 0.00022 * z * z + h * lean, h, z);
    }
    for (let z = -316; z < 184; z += 5) {
      mesh.quad(wall(z, -8), wall(z, 10), wall(z + 5, 10), wall(z + 5, -8), night ? '#d94a35' : '#eb6423');
      mesh.quad(wall(z, 10), wall(z, 10.3), wall(z + 5, 10.3), wall(z + 5, 10), '#ffb452');
    }
  }

  for (const [d, kind] of leg.landmarks) {
    if (inside(d) && kind === 'bolte') bolte(d);
    if (inside(d) && kind === 'beam') gateway(d);
  }
  for (const [d, , zone] of leg.sections) if (inside(d) && zone === 'tube') soundTube(d + 20);
  if (inside(9152)) flemingtonBridge();
  if (inside(9345)) mountAlexander();
  if (inside(9475)) altTower();
}
