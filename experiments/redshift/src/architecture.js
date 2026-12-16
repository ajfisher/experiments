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
    const lateral = 0.33,
      forward = Math.sqrt(1 - lateral * lateral);
    const line = (s, h, offset = 0) => pt(-14 - lateral * s + forward * offset, h, 14 + forward * s + lateral * offset);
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
}
