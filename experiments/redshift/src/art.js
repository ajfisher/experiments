// Low resolution backing stores give both the illustration and the game
// the same pixel grid. Large static layers are cached between frames.
function bitmap(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w);
  canvas.height = Math.round(h);
  const c = canvas.getContext('2d');
  c.imageSmoothingEnabled = false;
  paint(c);
  return canvas;
}

function box(c, fill, x, y, w, h) {
  c.fillStyle = fill;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function poly(c, fill, ...p) {
  c.fillStyle = fill;
  c.beginPath();
  for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.closePath();
  c.fill();
}

function line(c, ink, w, ...p) {
  c.strokeStyle = ink;
  c.lineWidth = w;
  c.beginPath();
  for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.stroke();
}

function oval(c, ink, x, y, w, h) {
  c.fillStyle = ink;
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  c.fill();
}

function fade(c, y, end, ...inks) {
  const g = c.createLinearGradient(0, y, 0, end);
  inks.forEach((col, i) => g.addColorStop(i / (inks.length - 1), col));
  return g;
}

function glow(c, x, y, r, colour) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, colour);
  g.addColorStop(1, colour.slice(0, 7) + '00');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

const lights = {
  sunset: {
    sky: ['#1a1549', '#612f96', '#ce427e', '#ff775b', '#ffcb6b'],
    cloud: '#ff6f91',
    edge: '#ffb46d',
    star: '#fff6c3',
    sun: ['#fffeba', '#ffdb57', '#ff624c'],
    haze: '#ee6474',
    far: '#ad456c',
    mid: '#703572',
    face: '#3a255d',
    side: '#201942',
    glass: '#975498',
    lit: '#ffd674',
    neon: '#ff6094',
    rail: '#604376',
    land: '#362349',
    leaf: '#473668',
    leafHi: '#9d546f',
    asphalt: ['#393052', '#3c3356'],
    mark: '#ffe4bd',
    strip: '#ff4461',
    lamp: '#ffdf91',
  },
  night: {
    sky: ['#080e29', '#121b4e', '#273985', '#4959aa', '#bf75b1'],
    cloud: '#5c59b1',
    edge: '#b791dc',
    star: '#cbf9ff',
    sun: ['#effffd', '#91daff', '#82a4ff'],
    haze: '#6664ab',
    far: '#423e84',
    mid: '#26275e',
    face: '#161d45',
    side: '#0e1132',
    glass: '#4c50a3',
    lit: '#96faff',
    neon: '#e457c0',
    rail: '#374984',
    land: '#161833',
    leaf: '#162755',
    leafHi: '#33407f',
    asphalt: ['#1e2140', '#202342'],
    mark: '#adbbee',
    strip: '#db346a',
    lamp: '#9ff9ff',
  },
  day: {
    sky: ['#1551a5', '#2087d3', '#42b9e7', '#83dcf5', '#ffead0'],
    cloud: '#daf6ff',
    edge: '#fffade',
    star: '#fff',
    sun: ['#fffffe', '#fffbd0', '#ffec91'],
    haze: '#8dd5ef',
    far: '#85afce',
    mid: '#657fb1',
    face: '#476493',
    side: '#253971',
    glass: '#94d5f6',
    lit: '#eee8cb',
    neon: '#ffb491',
    rail: '#8da6c1',
    land: '#4f9d86',
    leaf: '#257a71',
    leafHi: '#91ca76',
    asphalt: ['#656681', '#686985'],
    mark: '#fffaf1',
    strip: '#ee4c52',
    lamp: '#faf5ba',
  },
};

function sky(c, w, h, p, sunX) {
  const rand = seeded(17);
  const night = p === lights.night,
    day = p === lights.day;
  box(c, fade(c, 0, h, ...p.sky), 0, 0, w, h + 1);
  for (let i = 0; i < w * 0.48 && !day; i++) {
    const x = rand() * w,
      y = rand() * h;
    if (y > h * (night ? 0.92 : 0.67)) continue;
    c.globalAlpha = rand() * 0.75;
    box(c, p.star, x, y, 1, 1);
    if (i % 31 === 0) {
      box(c, p.star, x - 1, y, 3, 1);
      box(c, p.star, x, y - 1, 1, 3);
    }
  }
  c.globalAlpha = 1;
  const sunY = h * (night ? 0.44 : day ? 0.51 : 0.7),
    r = h * (night ? 0.123 : day ? 0.187 : 0.277);
  glow(c, sunX, sunY, r * 2.55, night ? '#8486ffad' : day ? '#ffffffe0' : '#ff8536f7');
  const disk = fade(c, sunY - r, sunY + r, ...p.sun);
  for (let i = -Math.floor(r); i < r; i++) {
    const half = Math.sqrt(r * r - i * i);
    if (day || night || i < 0 || i % Math.round(h / 30) > i * 0.1) box(c, disk, sunX - half, sunY + i, 2 * half, 1);
  }
  // Banks of broken, rim-lit cloud.
  for (let i = 0; i < w / 34; i++) {
    const x = rand() * w,
      y = h * (0.18 + rand() * 0.76),
      span = h * (0.06 + rand() * 0.29);
    if (Math.abs(x - sunX) < r * 1.08 && y < sunY + 0.54 * r) continue;
    c.globalAlpha = 0.25 + rand() * 0.56;
    for (let j = 0; j < 24; j++) {
      const a = rand() * 2 - 1,
        b = Math.floor(rand() * (1 - Math.abs(a)) * span * 0.21);
      box(c, p.cloud, x + a * span * 0.82, y - b, rand() * span * 0.85 + 4, b + 1);
    }
    box(c, p.edge, x - span * 0.75, y, span * 1.56, 1);
    box(c, p.cloud, x - span * 0.95, y + 2, span * 0.8, 1);
  }
  c.globalAlpha = 1;
  for (let layer = 0; layer < 2; layer++) {
    for (let i = 0; i < w; i += 2) {
      const y =
        h * (0.87 + layer * 0.04 + 0.027 * Math.cos(i * 0.037 + layer * 5) + 0.013 * Math.sin(i * 0.09) + rand() * 0.011);
      box(c, layer ? p.far : p.haze, i, y, 2, h - y + 2);
    }
  }
}

function block(c, p, rand, x, y, w, h, face = p.face) {
  const top = y - h,
    split = Math.ceil(w * 0.33);
  box(c, face, x, top, w, h);
  box(c, p.side, x, top, split, h);
  box(c, p.neon, x + w - 1, top, 1, h);
  box(c, p.glass, x + split, top, 1, h);
  if (rand() > 0.35) {
    box(c, p.side, x + w * 0.18, top - 3, w * 0.43, 3);
    box(c, p.side, x + w * 0.28, top - h * 0.08, 1, h * 0.08);
  }
  const floors = rand() > 0.5;
  for (let v = top + 3; v < y - 1; v += 3) {
    if (floors) box(c, p.side, x + split, v, w - split, 1);
    for (let i = x + 1; i < x + w - 2; i += 3) {
      if (rand() > 0.57) box(c, rand() > 0.72 ? p.lit : p.glass, i, v, rand() > 0.7 ? 2 : 1, 1);
    }
  }
}

// The gold crown and red stripe of Eureka, Australia 108's projecting star,
// the Arts Centre spire and stepped Southbank towers.
function skyline(c, p, w, y, u, centre) {
  const rand = seeded(104);
  const x = centre;
  for (let k = 0; k < 2; k++) {
    for (let a = 0; a < w; ) {
      const bw = Math.ceil((0.025 + 0.08 * rand()) * u);
      const bh = (0.045 + rand() * (0.27 - k * 0.09)) * u;
      box(c, k ? p.mid : p.far, a, y - bh, bw, bh);
      if (rand() > 0.6) box(c, p.far, a + bw / 3, y - bh - 6, bw / 3, 7);
      a += bw;
    }
  }
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.scale(u / 200, u / 200);
  const building = (x, w, h) => block(c, p, rand, x, 0, w, h);
  building(-159, 21, 86);
  building(-128, 15, 56);
  building(-110, 11, 67);
  building(-93, 19, 50);
  // Arts Centre lattice.
  for (const d of [-1, 1]) {
    line(c, p.lit, 1, -56, -105, -56 + d * 4, -54, -56 + d * 19, -30);
    line(c, p.neon, 1, -56, -85, -56 + d * 2, -55, -56 + d * 9, -34);
  }
  for (let i = 0; i < 7; i++) box(c, p.lit, -59 - i, -60 + i * 4, 6 + 2 * i, 1);
  building(32, 18, 60);
  building(52, 25, 84);
  building(68, 16, 66);
  building(86, 27, 129);
  box(c, p.side, 86, -137, 8, 77);
  box(c, p.glass, 94, -134, 17, 90);
  for (let i = -131; i < -40; i += 3) box(c, p.face, 94, i, 17, 2);
  poly(c, p.lit, 80, -110, 96, -106, 115, -112, 111, -104, 95, -99, 83, -104);
  building(118, 24, 139);
  box(c, p.side, 118, -159, 10, 68);
  box(c, p.neon, 126, -161, 2, 78);
  box(c, p.lit, 128, -148, 14, 13);
  for (let i = 0; i < 4; i++) box(c, p.edge, 128, -146 + i * 3, 14, 1);
  box(c, p.side, 139, -155, 1, 11);
  box(c, p.neon, 138, -155, 2, 1);
  building(146, 17, 91);
  building(168, 26, 108);
  building(199, 14, 81);
  c.restore();
  for (let a = 0; a < w; ) {
    const bw = Math.ceil((0.04 + 0.093 * rand()) * u);
    const bh = (0.04 + rand() * 0.19) * u;
    block(c, p, rand, a, y, bw, bh);
    a += bw + Math.round(rand() * 6);
  }
}

function jet(c, x, y, size, ink) {
  c.save();
  c.translate(x, y);
  c.scale(size / 60, size / 60);
  poly(c, ink, -31, -9, -25, -8, -18, -2, 21, -2, 28, 0, 30, 2, 24, 3, -19, 3, -29, 0);
  poly(c, ink, -7, 1, -16, -17, -12, -17, 10, 1, -10, 14, -14, 14);
  box(c, ink, -8, -10, 8, 3);
  box(c, ink, -6, 8, 8, 3);
  box(c, '#ff5632', -21, 0, 2, 1);
  box(c, '#fff7c9', 22, 0, 3, 1);
  c.restore();
}
