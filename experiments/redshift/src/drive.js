// Project a strip of the road ahead of the chase camera. Roadside objects
// and moving traffic share the same depth, hill clipping and bend integral.
function flatRenderer(w, h, p, leg) {
  const sprite = scenery(p);
  const objects = [];
  for (const j of connections(leg))
    if (!j.entry) {
      const sign = junctionSign(j);
      for (const d of signStations(j)) objects.push([d, sign, 'junction', signWidth(j)]);
    }
  for (const [z, route, label] of leg.signs) objects.push([z, gantry(p, route, label)]);
  for (const [z, label] of leg.signals) objects.push([z, gantry(p, '', label, true), 'signal']);
  for (const [z, label] of leg.boards) objects.push([z, placeName(p, label), 'board']);
  for (const { d } of leg.flyovers) objects.push([d, null, 'flyover']);
  for (const [z, type] of leg.landmarks) objects.push([z, null, type]);
  objects.push([leg.length, sprite.finish]);
  objects.sort((a, b) => a[0] - b[0]);
  const hero = [bitmap(144, 68, (c) => racer(c, false)), bitmap(144, 68, (c) => racer(c, true))];
  const portrait = w <= h;
  const horizon = h * (portrait ? 0.36 : 0.414);
  const f = Math.min(h * 1.13, w * 0.94);
  const camera = portrait ? 5.7 : 6.9;
  const eye = (((portrait ? 0.724 : 0.835) * h - horizon) * camera) / f;
  const scale = portrait ? 0.53 : 0.69;
  const night = p === lights.night;
  const backdrop = bitmap(w, h, (c) => sky(c, w, horizon + 3, p, w * 0.59));
  const city = bitmap(w * 1.5, horizon, (c) => skyline(c, p, w * 1.5, horizon, Math.min(w * 0.39, h * 0.37), w * 0.79));
  const rand = seeded(180);
  const meadow = bitmap(w, Math.round(h * 0.09), (c) => {
    for (let x = 0; x < w; x += 3) {
      const height = rand() * h * 0.045;
      box(c, p.mid, x, h * 0.09 - height, 4, height);
      if (rand() > 0.66) box(c, p.lit, x, h * 0.09 - height + 1, 2, 1);
    }
  });

  function draw(c, r, reduced) {
    const z = r.distance;
    const curve = bend(leg, z);
    const base = elevation(leg, z);
    const grade = (elevation(leg, z + 6) - elevation(leg, z - 6)) / 12;
    const offset = r.x * (portrait ? 0.83 : 0.73);
    const zone = leg.sections[at(leg.sections, z)][2];
    const cx = w / 2,
      cy = horizon + grade * f * 0.54;
    const rows = [];
    let x = 0,
      dx = 0,
      last = 0,
      clip = h + 1;
    const project = (d, centre) => {
      const s = f / (camera + scale * d);
      return { d, s, x: cx + (centre - offset) * s, y: cy + (eye + base - elevation(leg, z + d)) * s, clip };
    };
    // Align the rows with the scenery grid rather than the car. This keeps
    // lane paint and objects rooted to the pavement at every speed.
    const near = 3.5;
    for (
      let pos = Math.ceil((z - camera / scale + 0.9) / near) * near;
      pos < z + 620;
      pos += pos - z > 252 ? near * 2 : near
    ) {
      const d = pos - z;
      const span = d - last;
      dx += bend(leg, pos) * span * 0.00255;
      x += dx * span;
      const row = project(d, x);
      row.pos = pos;
      row.centre = x;
      row.zone = leg.sections[at(leg.sections, pos)][2];
      rows.push(row);
      clip = Math.min(clip, row.y);
      last = d;
    }

    c.drawImage(backdrop, 0, Math.round(cy - horizon));
    if (cy > horizon) box(c, p.sky[0], 0, 0, w, cy - horizon + 1);
    const cityView = ['city', 'docks', 'rail', 'bridge'].includes(zone);
    if (cityView) {
      const shift = (zone === 'bridge' || zone === 'docks' ? 0.19 : 0) - curve * 0.088;
      c.drawImage(city, Math.round(w * (-0.25 + shift)), Math.round(cy - horizon + 1));
    } else c.drawImage(meadow, 0, Math.round(cy - meadow.height + 1));
    for (const flight of leg.flights) {
      const t = (z - flight) / 1200 + 0.5;
      if (t >= 0 && t <= 1) jet(c, w * (t * 1.4 - 0.2), cy - h * (0.24 - 0.14 * t), h * (0.14 + 0.14 * t), p.side);
    }
    const water = zone === 'bridge';
    box(c, water ? p.glass : p.land, 0, cy, w, h);
    if (water) {
      for (let i = 0; i < 35; i++) box(c, p.lit, (i * 159) % w, cy + 2 + i ** 1.4, 4 + i, 1);
    }
    // Paint the visible face of each strip back to front. Surface bands
    // and the raised curb are separate, so the crest hides distant asphalt.
    for (let i = rows.length - 2; i >= 0; i--) {
      const a = rows[i],
        b = rows[i + 1];
      if (a.y <= b.y || a.clip < b.y - 1) continue;
      const n = Math.round(a.pos / near);
      function band(ink, l, r, lift = 0) {
        poly(
          c,
          ink,
          a.x + l * a.s,
          a.y - a.s * lift + 0.6,
          a.x + r * a.s,
          a.y - a.s * lift + 0.6,
          b.x + r * b.s,
          b.y - b.s * lift - 0.5,
          b.x + l * b.s,
          b.y - b.s * lift - 0.5,
        );
      }
      const raised = ['bridge', 'rail', 'docks'].includes(a.zone);
      if (!raised) {
        box(c, a.zone === 'city' ? p.rail : p.land, 0, b.y, w, Math.ceil(a.y - b.y) + 1);
      }
      const road = section(leg, a.pos);
      band(p.asphalt[Math.floor(n / 2) & 1], road.left, road.right);
      if (leg.flyovers.some(({ d }) => a.pos >= d - 3 && a.pos < d + 12)) band('#160f3659', road.left, road.right);
      if (night && n % 10 === 0 && a.d < 110) band('#819ade0a', road.left, road.right);
      if (n % 3 === 0)
        for (let i = 1; i < road.lanes; i++) {
          const x = laneCentre(road, i) - lane / 2;
          band(p.mark, x - 0.075, x + 0.075);
        }
      for (const d of [-1, 1]) {
        const kerb = d < 0 ? road.left : road.right;
        band(n % 2 ? p.strip : p.mark, kerb - d * 0.53, kerb - d * 0.16);
        band(p.mark, kerb - d * 0.85, kerb - d * 0.73);
        if (n % 6 === 0) band(p.lamp, kerb - d * 1.12, kerb - d * 1.01);
        // Concrete barriers with a reflective upper edge.
        function wall(l, u, col, k = d * kerb - 0.07) {
          poly(
            c,
            col,
            a.x + d * a.s * k,
            a.y - a.s * l + 1,
            a.x + d * a.s * k,
            a.y - a.s * u,
            b.x + d * b.s * k,
            b.y - b.s * u,
            b.x + d * b.s * k,
            b.y - b.s * l + 1,
          );
        }
        wall(0, 0.66, p.rail);
        wall(0.28, 0.39, p.side);
        wall(0.63, 0.74, a.zone === 'bridge' ? '#9feaff' : p.glass);
        if (n % 4 === 0) wall(0.41, 0.55, p.lamp);
        if (a.zone === 'tube') {
          wall(0.65, 5.3, p.face, 10);
          wall(2.1, 2.3, '#45deff', 10);
          wall(4.7, 5.1, p.neon, 10);
        }
        if (a.zone === 'gateway' && d === 1) {
          wall(0.68, 5.7, '#ee6328', 12.2);
          wall(5.6, 5.8, '#ffac56', 12.2);
        }
      }
    }
    if (night) {
      for (const side of [-1, 1]) {
        const a = project(0, 0),
          b = project(46, 0);
        poly(
          c,
          fade(c, b.y, a.y, '#edfeff00', '#fffac929', '#fff7db08'),
          a.x + (r.x + side * 0.72) * a.s,
          a.y,
          b.x + (r.x + side * 2 - 4) * b.s,
          b.y,
          b.x + (r.x + side * 2 + 4) * b.s,
          b.y,
        );
      }
    }
    const items = [];
    function place(distance, item) {
      const d = distance - z;
      if (d < -5 || d > 600) return;
      const k = rows.findIndex((a) => a.d >= d);
      if (k <= 0) return;
      const a = rows[k - 1],
        b = rows[k];
      const row = project(d, mix(a.centre, b.centre, (d - a.d) / (b.d - a.d)));
      row.clip = b.clip;
      items.push({ row, item });
    }
    for (const obj of objects) place(obj[0], obj);
    for (let i = r.first; i < r.traffic.length; i++) {
      const v = r.traffic[i];
      const distance = v.d + r.flow;
      if (distance > z + 600) break;
      if (!v.wrecked) {
        const x = trafficX(leg, v, distance);
        if (x !== null) place(distance, { ...v, x });
      }
    }
    for (const row of rows) if (row.d > -5 && row.d <= 252) items.push({ row });
    items.sort((a, b) => b.row.d - a.row.d);
    for (const { row: a, item } of items) {
      const { x, y, s, d } = a;
      const clipped = a.clip < y - 1;
      if (clipped) {
        c.save();
        c.beginPath();
        c.rect(0, 0, w, Math.max(0, a.clip));
        c.clip();
      }
      function drawSprite(image, centre, width, ground = y) {
        const sw = width * s,
          sh = (sw * image.height) / image.width;
        if (centre + sw * 0.5 > 0 && centre - sw * 0.5 < w)
          c.drawImage(image, Math.round(centre - sw / 2), Math.round(ground - sh), sw, sh);
      }
      if (!item) {
        const n = Math.round(a.pos / near);
        const ahead = bend(leg, a.pos + 20);
        if (d > 140) c.globalAlpha = (252 - d) / 112;
        for (const side of [-1, 1]) {
          const road = section(leg, a.pos);
          const edge = x + s * ((side < 0 ? road.left : road.right) + side * 0.6),
            far = x + side * s * 15.5;
          const variant = Math.abs(n + side) % 5;
          if (a.zone === 'city' && n % 6 === 0) drawSprite(sprite['block' + variant], far, 12.5);
          if (a.zone === 'docks' && n % 11 === 0) drawSprite(sprite.crane, far + side * s * 7, 20);
          if (a.zone === 'rail' && n % 3 === 0) {
            box(c, p.side, edge + (side < 0 ? -11 : 0) * s, y - 2 * s, 11 * s, s * 2);
            box(c, p.glass, edge + (side < 0 ? -11 : 0) * s, y - 1.7 * s, 11 * s, 0.6 * s);
          }
          if (a.zone === 'gateway' && side === (a.pos < 9680 ? 1 : -1) && n % 4 === 0) {
            box(c, '#cf1435', edge, y - 13 * s, s * 1.4, 13 * s);
            box(c, '#ff483d', edge, y - 13 * s, s * 0.65, 13 * s);
          }
          if (a.zone === 'airfield' && side === 1 && n % 30 === 0) drawSprite(sprite.runway, far + side * 5 * s, 18);
          if ((a.zone === 'terminal' && n % 5 === 0) || (a.zone === 'airfield' && side === -1 && n % 20 === 0))
            drawSprite(a.zone === 'terminal' ? sprite.terminal : sprite.hangar, far + side * 8 * s, 25);
          if (a.zone === 'suburb' && n % 5 === 0) drawSprite(sprite.house, far, 10);
          if (['park', 'suburb', 'city'].includes(a.zone) && n % 3 === 0)
            drawSprite(sprite['tree' + variant], edge + side * s * 1.8, 4 + variant * 0.6);
          if (a.zone !== 'tube' && n % 10 === 0) drawSprite(sprite['lamp' + side], edge, 6);
          if (Math.abs(ahead) > 0.61 && side * ahead < 0 && n % 4 === 0) {
            box(c, '#ffce48', edge - s * 0.61, y - 2.36 * s, s * 1.22, 1.37 * s);
            line(
              c,
              p.side,
              s * 0.23,
              edge + side * 0.3 * s,
              y - 2.12 * s,
              edge - side * 0.29 * s,
              y - 1.68 * s,
              edge + side * 0.3 * s,
              y - 1.22 * s,
            );
          }
        }
        if (a.zone === 'tube' && n % 2 === 0) drawSprite(sprite.tube, x, 25);
        c.globalAlpha = 1;
      } else if (Array.isArray(item)) {
        const [, image, type] = item;
        if (type === 'junction') drawSprite(image, x, item[3], y - 5.9 * s);
        else if (type === 'board') drawSprite(image, x - 10 * s, 5.5);
        else if (type === 'tram') drawSprite(sprite.tram, x + 10.3 * s, 2.75);
        else if (image) {
          drawSprite(image, x, Math.max(15.8, section(leg, a.pos).half * 2.28));
          if (type === 'signal') box(c, p.mark, x - 6 * s, y - 1, 12 * s, 0.1 * s + 1);
        } else if (type === 'flyover') {
          for (const dir of [-1, 1]) box(c, p.face, x + dir * 9 * s - 0.8 * s, y - 7 * s, 1.6 * s, 7 * s);
          box(c, p.side, x - 65 * s, y - 8.2 * s, 130 * s, 2 * s);
          box(c, p.rail, x - 65 * s, y - 8.2 * s, 130 * s, 0.67 * s);
          box(c, p.neon, x - 65 * s, y - 7.65 * s, 130 * s, 0.08 * s + 1);
        } else if (type === 'beam') {
          poly(c, '#ffe447', x + 27 * s, y, x + 24 * s, y, x - 14 * s, y - 32 * s, x - 11 * s, y - 32 * s);
          line(c, '#ef9911', s * 0.6, x + 24 * s, y, x - 14 * s, y - 32 * s);
        } else if (type === 'bolte') {
          for (const dir of [-1, 1]) drawSprite(sprite.bolte, x + dir * 10 * s, 3);
        } else if (type === 'tower' || type === 'essendonTower') drawSprite(sprite.tower, x + 19 * s, 10);
      } else {
        const tx = x + item.x * s;
        if (r.grace && d < 5) c.globalAlpha = clamp(d / 5, 0, 1);
        oval(c, '#0c092792', tx, y, 1.21 * s, 0.2 * s);
        drawSprite(sprite['car' + item.model + item.paint], tx, 2.02);
        if (p !== lights.day) {
          for (const side of [-1, 1]) glow(c, tx + side * s * 0.66, y - s * 0.72, 0.56 * s, '#ff202ac4');
        }
        c.globalAlpha = 1;
      }
      if (clipped) c.restore();
    }
    const player = project(0, 0);
    const carX = player.x + r.x * player.s;
    effects(c, hero, carX, player.y, player.s, r, reduced, w, h, p);
  }
  return draw;
}

function effects(c, hero, x, y, s, r, reduced, w, h, p) {
  const rand = seeded(41);
  const t = r.crash ? 1 - r.crash / 1.65 : 0;
  const lift = reduced ? 0 : Math.sin(Math.PI * t);
  const shake = reduced ? 0 : Math.sin(r.time * 61) * r.speed * 0.000025;
  if (!reduced && r.speed > 244) {
    for (let i = 0; i < 24; i++) {
      const phase = (rand() + r.distance * 0.005) % 1;
      const a = (0.42 + phase * 0.27) * w * (i % 2 ? 1 : -1),
        b = (rand() - 0.31) * h;
      line(c, '#ffead849', phase * 1.3, w / 2 + a * 0.89, h * 0.44 + b * 0.89, w / 2 + a, h * 0.44 + b);
    }
  }
  oval(c, '#0a081fc2', x, y - s * 0.055, s * 1.21, s * 0.145);
  if (p !== lights.day) glow(c, x, y - s * 0.27, s * 1.7, '#f9184548');
  c.save();
  c.translate(x + lift * s * 0.65, y - (0.51 + lift * 1.88 + shake) * s);
  c.rotate(lift ? t * Math.PI * 2 : r.steer * -0.039);
  c.transform(1, 0, -r.steer * 0.13, 1, 0, 0);
  if (t > 0) c.scale(1, 1 - 0.53 * Math.abs(Math.sin(t * Math.PI * 2)));
  if (!t && r.grace) c.globalAlpha = 0.65;
  c.drawImage(hero[+r.braking], -s * 1.13, -s * 0.545, s * 2.26, s * 1.066);
  for (const side of [-1, 1]) {
    glow(c, side * 0.68 * s, 0, s * 0.53, r.braking ? '#ff3018bc' : '#ff303a52');
    if (r.speed > 282 && !reduced) {
      const l = 0.12 + Math.abs(Math.cos(r.time * 23)) * 0.16;
      poly(c, '#ff7837', side * 0.83 * s, s * 0.43, side * 0.68 * s, s * 0.43, side * 0.85 * s, s * (0.43 + l));
      oval(c, '#fff3aa', side * 0.76 * s, s * 0.455, s * 0.06, s * 0.075);
    }
  }
  c.restore();
  // A ballistic fan of hot fragments, bodywork and expanding smoke.
  if (t || r.scrape) {
    for (let i = 0; i < (t ? 116 : 18); i++) {
      const u = t || (r.time * 4 + rand()) % 1;
      const px = x + s * (t ? (rand() - 0.5) * 10 * u : Math.sign(r.x) * (1 + u * rand() * 0.6));
      const py = y + s * (-0.38 - (t ? rand() * 11 : rand() * 2) * u + (t ? 10 : 2) * u * u);
      const size = (1 - u) * s * (i % 3 === 0 ? 0.115 : 0.042);
      if (py > y + s * 0.64) continue;
      if (t && i < 23) {
        const a = u * rand();
        oval(c, i % 2 ? '#27243f70' : '#b6a0bd5a', x + (px - x) * 0.42, y - s * (a * 1.9 + 0.14), s * u * 0.48, s * u * 0.48);
      } else {
        box(c, ['#ff5736', '#fff9a5', '#ffb53b', '#fe2059', '#261837'][i % 5], px, py, size * 1.5, size);
        if (i % 2) line(c, '#ffb144bf', size * 0.54, px, py, px + (px - x) * 0.09, py + s * 0.13);
      }
    }
    if (t && t < 0.21 && !reduced) glow(c, x, y - s, s * 4 * (t + 0.4), '#ffae459e');
  }
}
