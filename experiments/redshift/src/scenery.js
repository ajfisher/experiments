function trafficSprite(c, model, colour, p) {
  const tall = model === 1 || model === 4;
  const paint = ['#ffb330', '#38bce1', '#a582e0', '#dfedec', '#4dd3b0', '#ff6c61', '#6e80b3'][colour];
  const top = tall ? 3 : model === 3 ? 17 : 12;
  const dark = '#14112b';
  box(c, dark, 4, 39, 9, 10);
  box(c, dark, 39, 39, 9, 10);
  poly(c, dark, 2, 27, 7, top + 2, 11, top, 41, top, 45, top + 2, 50, 27, 49, 45, 3, 45);
  poly(c, paint, 3, 27, 9, top + 2, 43, top + 2, 49, 27, 48, 41, 4, 41);
  poly(c, dark, 8, 25, 11, top + 4, 41, top + 4, 44, 25);
  poly(c, p.glass, 10, 24, 12, top + 4, 40, top + 4, 32, top + 7);
  box(c, '#fff4c9', 11, top + 1, 29, 1);
  box(c, '#26123571', 4, 29, 44, 12);
  box(c, dark, 5, 37, 43, 2);
  box(c, '#ffe9ab', 20, 34, 12, 5);
  box(c, paint, 0, 23, 5, 3);
  box(c, paint, 47, 23, 5, 3);
  if (model === 4) box(c, paint, 25, 5, 2, 28);
  if (model === 1) box(c, dark, 7, 2, 38, 2);
  if (model === 3) box(c, dark, 3, 24, 46, 3);
  const n = tall ? 7 : 12;
  for (const x of [4, 48 - n]) {
    box(c, '#830d2f', x, 29, n, 7);
    box(c, '#ff2034', x, 29, n, 5);
    box(c, '#ffd494', x + 1, 30, n - 2, 2);
    if (p !== lights.day) glow(c, x + n * 0.5, 31, 10, '#ff301daa');
  }
}

function scenery(p) {
  const rand = seeded(644);
  const sprites = {};
  for (let i = 0; i < 5; i++)
    for (let k = 0; k < 7; k++) sprites['car' + i + k] = bitmap(52, 50, (c) => trafficSprite(c, i, k, p));
  for (let i = 0; i < 5; i++) {
    sprites['block' + i] = bitmap(100, 210, (c) => {
      block(c, p, rand, 0, 210, 93, 140 + rand() * 54);
      box(c, p.side, 0, 188, 100, 22);
      box(c, i % 2 ? p.neon : p.lit, 0, 190, 99, 3);
      for (let x = 0; x < 93; x += 10) box(c, p.glass, x, 196, 7, 10);
    });
    sprites['tree' + i] = bitmap(70, 96, (c) => {
      const crown = 24 + i;
      poly(c, p.side, 30, 96, 34, 33, 39, 33, 37, 96);
      for (let k = 0; k < 14; k++) {
        const x = 10 + rand() * 50,
          y = 10 + rand() * 38;
        line(c, p.side, 2, 35, 68, x, y);
        for (let j = 0; j < 25; j++) {
          const px = x + rand() * 15 - 9,
            py = y + rand() * 15 - 9;
          box(
            c,
            py < crown && j % 4 === 0 ? p.leafHi : j % 5 === 0 ? p.side : p.leaf,
            px,
            py,
            4 + rand() * 6,
            4 + rand() * 5,
          );
        }
      }
    });
  }
  sprites.tram = bitmap(84, 112, (c) => {
    line(c, p.side, 2, 21, 28, 50, 18, 28, 7, 62, 7);
    box(c, p.side, 6, 26, 72, 82);
    box(c, '#dddcca', 9, 28, 66, 71);
    box(c, '#237361', 9, 62, 66, 35);
    box(c, p.side, 14, 34, 56, 30);
    box(c, p.lamp, 24, 36, 36, 2);
    for (let x = 16; x < 68; x += 18) box(c, p.glass, x, 41, 15, 21);
    for (const x of [16, 62]) box(c, p.lit, x, 78, 7, 5);
    box(c, '#79be64', 10, 70, 64, 3);
    box(c, p.rail, 10, 96, 65, 5);
    box(c, p.side, 18, 100, 8, 12);
    box(c, p.side, 57, 100, 8, 12);
  });
  sprites.crane = bitmap(140, 110, (c) => {
    line(c, p.side, 5, 38, 110, 48, 47, 73, 47, 84, 110);
    line(c, p.neon, 3, 49, 110, 49, 11, 54, 11, 54, 110);
    line(c, p.side, 4, 2, 49, 135, 49);
    line(c, p.face, 1, 3, 48, 51, 11, 132, 48, 51, 17, 19, 49);
    line(c, p.side, 1, 108, 49, 108, 75, 114, 75, 114, 49);
    box(c, p.neon, 103, 75, 17, 6);
    box(c, p.lit, 47, 9, 8, 2);
  });
  sprites.tower = bitmap(70, 138, (c) => {
    poly(c, p.rail, 23, 138, 27, 33, 43, 33, 48, 138);
    box(c, p.side, 25, 39, 8, 99);
    box(c, p.face, 14, 33, 42, 6);
    poly(c, p.side, 12, 34, 5, 19, 65, 19, 58, 34);
    for (let i = 0; i < 7; i++) box(c, p.glass, 12 + 7 * i, 21, 5, 10);
    box(c, p.lit, 6, 17, 58, 2);
    box(c, p.side, 23, 10, 25, 7);
    box(c, p.side, 29, 1, 2, 12);
    box(c, p.neon, 28, 1, 4, 2);
  });
  for (const name of ['terminal', 'hangar'])
    sprites[name] = bitmap(170, 60, (c) => {
      box(c, p.side, 3, 7, 165, 53);
      for (let i = 0; i < 15; i++) box(c, i % 3 ? p.glass : p.rail, i * 11 + 4, 8, 9, 48);
      box(c, p.lit, 0, 6, 170, 2);
      box(c, p.face, 0, 25, 170, 18);
      box(c, p.neon, 0, 43, 170, 2);
      c.font = 'bold 11px sans-serif';
      c.fillStyle = '#fff';
      c.fillText(name === 'terminal' ? 'MELBOURNE   AIRPORT' : 'H A N G A R     0 3', 18, 38);
    });
  sprites.house = bitmap(84, 49, (c) => {
    box(c, p.face, 5, 21, 74, 28);
    poly(c, p.side, 0, 23, 18, 7, 66, 7, 84, 23);
    box(c, p.neon, 2, 23, 81, 1);
    for (let i = 10; i < 74; i += 19) box(c, p.lit, i, 30, 9, 11);
  });
  for (const d of [-1, 1]) {
    sprites['lamp' + d] = bitmap(90, 132, (c) => {
      if (d < 0) {
        c.translate(90, 0);
        c.scale(-1, 1);
      }
      line(c, p.side, 3, 45, 132, 45, 32, 39, 22, 15, 22);
      box(c, p.rail, 44, 33, 1, 99);
      box(c, p.lamp, 13, 23, 14, 2);
      if (p !== lights.day) glow(c, 20, 24, 19, p.lamp + 'bf');
    });
  }
  sprites.bolte = bitmap(24, 420, (c) => {
    box(c, p.rail, 2, 1, 20, 420);
    box(c, '#bbcdec', 11, 1, 11, 420);
    box(c, p.lit, 19, 2, 3, 390);
    box(c, '#ff315f', 10, 0, 4, 3);
  });
  sprites.tube = bitmap(252, 150, (c) => {
    for (const [ink, w] of [
      [p.side, 20],
      [p.glass, 11],
      ['#60edff', 3],
    ]) {
      c.beginPath();
      c.ellipse(126, 136, 115, 76, 0, Math.PI * 0.95, Math.PI * 2.05);
      c.strokeStyle = ink;
      c.lineWidth = w;
      c.stroke();
    }
    box(c, p.lamp, 105, 61, 42, 4);
  });
  sprites.runway = bitmap(136, 52, (c) => {
    jet(c, 65, 26, 109, p.side);
    box(c, p.lit, 29, 25, 74, 2);
    for (let i = 0; i < 15; i++) box(c, p.neon, 28 + i * 5, 24, 2, 2);
    box(c, p.side, 55, 30, 3, 10);
    box(c, p.side, 100, 30, 3, 10);
    box(c, p.rail, 0, 40, 136, 5);
    for (let i = 0; i < 136; i += 11) box(c, p.lamp, i, 40, 2, 2);
  });
  sprites.finish = bitmap(360, 190, (c) => {
    box(c, p.side, 12, 15, 9, 175);
    box(c, p.side, 339, 15, 9, 175);
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 36; x++) box(c, (x + y) % 2 ? '#fff' : p.side, x * 10, 5 + y * 10, 10, 10);
    box(c, '#e82257', 98, 0, 164, 60);
    c.font = 'italic bold 35px sans-serif';
    c.fillStyle = '#fff';
    c.fillText('FINISH', 120, 43);
  });
  return sprites;
}

function gantry(p, route, label, signal = false) {
  return bitmap(380, 188, (c) => {
    for (const x of [13, 361]) {
      box(c, p.side, x, 26, 6, 162);
      box(c, p.glass, x + 1, 26, 2, 162);
    }
    box(c, p.side, 13, 21, 354, 10);
    box(c, p.rail, 13, 26, 354, 2);
    const w = signal ? 136 : 268;
    const x = (380 - w) / 2;
    box(c, '#fff', x, 3, w, 51);
    box(c, route === 'M2' ? '#22679b' : '#09735b', x + 2, 5, w - 4, 47);
    c.font = 'bold 24px sans-serif';
    c.textAlign = 'center';
    if (!signal) {
      c.fillStyle = '#ffe56d';
      c.fillText(route, x + 36, 33, 55);
      c.fillStyle = '#fff';
      c.fillText(label, 207, 33, 150);
      line(c, '#fff', 3, 299, 17, 299, 41, 290, 31, 299, 41, 308, 31);
    } else {
      c.fillStyle = 'white';
      c.fillText(label, 190, 36, w - 16);
      for (const x of [45, 99, 281, 335]) {
        box(c, '#100e20', x - 13, 4, 26, 71);
        for (let k = 0; k < 3; k++) oval(c, ['#542535', '#614e30', '#5bff9a'][k], x, 17 + k * 22, 9, 9);
        glow(c, x, 61, 28, '#20ff9788');
      }
    }
  });
}

function placeName(p, label) {
  return bitmap(156, 110, (c) => {
    for (const x of [16, 134]) box(c, p.side, x, 48, 5, 62);
    box(c, '#e8feff', 0, 4, 156, 52);
    box(c, '#105d63', 3, 7, 150, 46);
    c.fillStyle = '#fff';
    c.font = 'bold 18px sans-serif';
    c.textAlign = 'center';
    c.fillText(label, 78, 35, 139);
  });
}
