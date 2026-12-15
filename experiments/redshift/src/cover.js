function cover(w, h, p, portrait) {
  const horizon = Math.round(h * (portrait ? 0.43 : 0.566));
  const vx = Math.round(w * (portrait ? 0.28 : 0.578));
  const sunX = Math.round(w * (portrait ? 0.53 : 0.68));
  const unit = Math.min(horizon * (portrait ? 0.71 : 1.03), w * 0.42);
  const carW = Math.min(w * (portrait ? 0.81 : 0.458), h * (portrait ? 0.56 : 0.835));
  const carX = w * (portrait ? 0.54 : 0.716),
    carY = h * (portrait ? 0.5 : 0.764);
  return bitmap(w, h, (c) => {
    const rand = seeded(55);
    sky(c, w, horizon, p, sunX);
    skyline(c, p, w, horizon, unit, sunX);
    // Distant elevated freeway, with the Bolte's slender silver blades.
    const bridgeX = sunX - unit * 0.54;
    for (const d of [-1, 1]) {
      const x = bridgeX + d * unit * 0.071;
      const top = horizon - unit * 0.67;
      box(c, p.side, x, top, unit * 0.032, unit * 0.67);
      box(c, p.glass, x + unit * 0.016, top, unit * 0.016, unit * 0.67);
      box(c, p.lit, x + unit * 0.029, top, 1, unit * 0.67);
      box(c, '#ff536e', x + unit * 0.015, top - 2, 2, 2);
    }
    for (let x = 0; x < w; x += 3) {
      const y = horizon - unit * 0.135 + Math.min(unit * 0.09, ((x - bridgeX) ** 2 / unit) * 0.12);
      box(c, p.side, x, y, 3, 7);
      box(c, '#81e9fb', x, y, 3, 1);
      if (x % 24 === 0) box(c, p.side, x, y + 2, 3, horizon - y);
    }
    box(c, fade(c, horizon, h, p.mid, p.side, '#14112a'), 0, horizon, w, h - horizon);
    const towards = (k, t) => vx + k * t * h;
    for (let i = 0; i < 4500; i++) {
      const t = rand(),
        y = horizon + t * (h - horizon);
      c.globalAlpha = 0.06 + rand() * 0.14;
      const x = rand() * w;
      line(c, i % 3 ? p.glass : p.neon, 0.45, x, y, x + (x - vx) * 0.03, y + (y - horizon) * 0.03);
    }
    c.globalAlpha = 1;
    for (const slope of [-2.8, -1.45, -0.35, 0.79, 2.51]) {
      for (const t of [0.01, 0.025, 0.058, 0.14, 0.345]) {
        const end = t * 1.59;
        poly(
          c,
          p.mark + 'ab',
          towards(slope, t),
          horizon + t * h,
          towards(slope + 0.093, t),
          horizon + t * h,
          towards(slope + 0.093, end),
          horizon + end * h,
          towards(slope, end),
          horizon + end * h,
        );
      }
    }
    for (const s of [-1, 1]) {
      const far = vx + s * w;
      for (const [dy, ink, thick] of [
        [0.37, p.mark, 0.019],
        [0.35, p.side, 0.23],
        [0.32, p.rail, 0.043],
        [0.27, p.glass, 0.016],
        [0.18, p.rail, 0.028],
        [0.16, p.neon, 0.013],
      ]) {
        poly(c, ink, vx, horizon, far, horizon + h * dy, far, horizon + h * (dy - thick));
      }
      for (let t = 0.014; t < 0.8; t *= 1.26) {
        const x = vx + s * t * w;
        box(c, p.side, x, horizon + h * t * 0.177, Math.max(1, t * h * 0.038), h * t * 0.131);
        box(c, p.lamp, x, horizon + h * t * 0.155, Math.max(1, t * h * 0.08), Math.max(1, t * h * 0.019));
      }
      for (let t = 0.018; t < (portrait ? 0.32 : 0.77); t *= 1.85) {
        const x = vx + s * t * w,
          y = horizon - t * h * 0.7;
        const l = t * h;
        line(
          c,
          p.side,
          Math.max(1, l * 0.024),
          x,
          horizon + l * 0.24,
          x,
          y + l * 0.12,
          x - s * l * 0.066,
          y + l * 0.02,
          x - s * l * 0.21,
          y,
        );
        line(c, p.lamp, Math.max(1, l * 0.019), x - s * l * 0.21, y + 1, x - s * l * 0.134, y + 1);
        glow(c, x - s * l * 0.17, y + 1, l * 0.14, p.lamp + '9a');
      }
    }
    // Hot reflected streaks on the asphalt.
    for (let i = 0; i < 95; i++) {
      const t = rand(),
        x = carX + carW * (rand() - 0.47),
        y = carY + carW * (0.1 + 0.24 * t);
      c.globalAlpha = 0.48 * (1 - t);
      line(c, i % 3 ? '#ff2354' : '#ff8851', rand() * 2, x, y, x + (x - vx) * 0.22, y + 0.042 * h);
    }
    c.globalAlpha = 1;
    glow(c, carX, carY + carW * 0.145, carW * 0.46, '#ff14417d');
    oval(c, '#0d0b27da', carX, carY + carW * 0.126, carW * 0.536, carW * 0.083);
    const car = bitmap(360, 144, coupe);
    c.drawImage(car, carX - carW / 2, carY - carW * 0.2, carW, carW * 0.4);
    if (p !== lights.sunset) {
      c.globalCompositeOperation = 'source-atop';
      box(c, p === lights.day ? '#ffd9780a' : '#2825811e', 0, 0, w, h);
    }
  });
}

function flyPast(c, w, h, p, portrait, time) {
  const span = Math.min(w, h),
    size = span * 0.116;
  const x = w * (1.08 - ((time / 52 + 0.25) % 1) * 1.3);
  const y = h * (portrait ? 0.247 : 0.214) + (x - w * 0.7) * 0.12;
  line(c, p.star + '77', 1, x, y, x + size * 1.7, y + size * 0.2);
  c.save();
  c.translate(x, y);
  c.scale(-1, 1);
  c.rotate(-0.12);
  jet(c, 0, 0, size, p.side);
  c.restore();
}
