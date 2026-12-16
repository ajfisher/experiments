// Original wedge-shaped coupe. The cover uses a rear three-quarter view;
// the driving sprite shares its paint, slatted glass and twin light strips.
function coupe(c) {
  const black = '#100e26',
    tyre = '#090922',
    red = '#fc1649',
    pink = '#ff5786',
    shade = '#830c46',
    cherry = '#da1046',
    dark = '#380e39',
    gold = '#ffbd72',
    violet = '#604090';
  const shape = (ink, ...p) => poly(c, ink, ...p);
  const stroke = (ink, w, ...p) => line(c, ink, w, ...p);
  function wheel(x, y, w, h) {
    oval(c, tyre, x + w * 0.34, y, w * 1.32, h);
    oval(c, '#21183d', x, y, w, h);
    oval(c, '#a471cf', x, y, w * 0.75, h * 0.75);
    oval(c, '#392350', x + 1, y, w * 0.68, h * 0.7);
    oval(c, black, x, y, w * 0.58, h * 0.62);
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      stroke('#9964ae', 1.5, x, y, x + Math.cos(a) * w * 0.62, y + Math.sin(a) * h * 0.65);
    }
    oval(c, '#40295c', x, y, w * 0.29, h * 0.29);
    oval(c, gold, x, y, w * 0.13, h * 0.13);
    oval(c, black, x, y, w * 0.08, h * 0.08);
  }
  shape(tyre, 12, 92, 330, 91, 334, 114, 146, 142, 50, 116);
  shape(tyre, 288, 87, 335, 89, 334, 117, 329, 122, 303, 124);
  shape(black, 7, 74, 24, 64, 69, 53, 103, 19, 133, 9, 233, 9, 310, 42, 347, 47, 356, 61, 355, 90, 347, 112, 150, 140, 6, 99);
  // Bonnet, waist and rocker panel
  shape(fade(c, 49, 130, gold, red, cherry, shade, dark), 5, 74, 26, 62, 69, 51, 147, 37, 162, 70, 152, 133, 4, 97);
  shape(dark, 8, 84, 154, 88, 147, 137, 5, 99);
  shape(red, 5, 88, 154, 106, 148, 128, 4, 96);
  shape(shade, 5, 91, 154, 114, 150, 128, 5, 96);
  stroke(pink, 2, 4, 96, 147, 130);
  shape(black, 6, 97, 143, 130, 148, 136, 4, 101);
  shape('#511440', 52, 72, 91, 76, 86, 102, 61, 97);
  shape(black, 57, 76, 91, 78, 82, 100, 65, 96);
  for (let i = 0; i < 5; i++) stroke(cherry, 1, 57, 78 + i * 4, 89 - i, 80 + i * 4.4);
  shape(gold, 6, 74, 9, 72, 23, 68, 21, 73);
  box(c, '#fffbed', 7, 74, 8, 3);
  box(c, '#ff8441', 6, 79, 8, 2);
  for (const [x, y, w, h] of [
    [33, 89, 12, 20],
    [112, 108, 21, 31],
  ]) {
    oval(c, shade, x, y - 2, w + 3, h + 3);
    oval(c, tyre, x, y - 1, w + 1, h + 2);
    wheel(x, y, w, h);
    stroke(
      pink,
      1.5,
      x - w - 3,
      y - 7,
      x - w + 1,
      y - h * 0.8,
      x - 4,
      y - h - 5,
      x + 6,
      y - h - 4,
      x + w - 1,
      y - h * 0.7,
      x + w + 4,
      y - 7,
    );
  }
  // Roof and glass
  shape(red, 51, 56, 100, 18, 119, 10, 143, 7, 232, 8, 252, 12, 324, 46, 168, 63);
  shape(gold, 54, 54, 103, 16, 122, 9, 148, 7, 229, 8, 247, 11, 134, 12, 108, 18);
  shape(black, 61, 54, 103, 21, 122, 15, 112, 51);
  shape(violet, 66, 52, 103, 23, 117, 17, 87, 51);
  shape('#eb6386', 70, 51, 105, 23, 99, 31, 85, 50);
  shape('#f9967a', 67, 52, 98, 28, 82, 49);
  shape('#2c2459', 89, 50, 117, 18, 103, 48);
  stroke(red, 3, 87, 53, 112, 16);
  shape(black, 111, 53, 121, 18, 151, 51);
  shape(shade, 118, 52, 124, 23, 145, 52);
  shape(black, 118, 54, 126, 23, 137, 50);
  shape('#ff4662', 125, 15, 148, 11, 236, 12, 311, 48, 159, 56);
  shape(black, 129, 16, 155, 13, 237, 13, 304, 48, 168, 57);
  shape(violet, 137, 17, 235, 15, 292, 45, 172, 49);
  for (let i = 0; i < 7; i++) {
    const a = 137 + i * 5,
      b = 245 + i * 9;
    shape(black, a, 18 + 5 * i, b, 17 + 4 * i, b + 7, 20 + 4 * i, a + 4, 22 + 5 * i);
    stroke('#d06992', 0.85, a, 18 + 5 * i, b, 17 + 4 * i);
  }
  shape(shade, 56, 59, 54, 49, 44, 49, 42, 54, 46, 58);
  shape(red, 43, 54, 43, 50, 52, 48, 56, 51, 54, 56);
  stroke(gold, 1.3, 44, 51, 52, 49, 56, 51);
  stroke(shade, 1, 52, 61, 53, 93, 80, 101, 97, 62);
  stroke(gold, 1.6, 10, 71, 43, 58, 126, 53, 162, 63);
  stroke(pink, 2, 53, 67, 119, 64, 156, 69);
  box(c, dark, 83, 60, 9, 2);
  // Rear bodywork and raised wing
  shape(
    fade(c, 47, 124, gold, red, cherry, shade),
    101,
    55,
    181,
    48,
    336,
    40,
    352,
    53,
    357,
    64,
    355,
    88,
    348,
    112,
    146,
    138,
    136,
    93,
  );
  shape('#ff4a65', 104, 55, 207, 49, 336, 40, 351, 54, 157, 67);
  stroke('#ffe5ac', 1.8, 109, 55, 332, 41, 346, 47);
  shape(shade, 154, 61, 160, 43, 173, 42, 179, 58);
  shape(dark, 163, 60, 165, 45, 173, 43, 178, 59);
  shape(shade, 315, 50, 314, 37, 324, 36, 332, 47);
  shape(black, 124, 44, 140, 39, 336, 28, 350, 31, 343, 39, 147, 51, 127, 50);
  shape(red, 123, 43, 131, 39, 333, 28, 346, 29, 352, 32, 340, 35, 145, 46);
  stroke('#ffce87', 2, 123, 43, 132, 39, 334, 28);
  shape(shade, 122, 43, 145, 46, 146, 51, 125, 49);
  stroke(pink, 1.4, 147, 48, 349, 34);
  shape(black, 148, 70, 353, 54, 356, 78, 150, 97);
  shape(dark, 153, 73, 350, 57, 352, 77, 153, 93);
  for (let i = 0; i < 6; i++) stroke(black, 1.4, 154, 75 + i * 3, 351, 59 + i * 3);
  for (const [x, y, w] of [
    [155, 75, 67],
    [289, 64, 61],
  ]) {
    shape('#a1093e', x, y, x + w, y - 5, x + w, y + 10, x, y + 16);
    for (let i = 0; i < 2; i++) {
      stroke('#ff1643', 5, x, y + 3 + i * 8, x + w, y - 2 + i * 8);
      stroke('#ffdfae', 2, x + 1, y + 2 + i * 8, x + w - 1, y - 3 + i * 8);
    }
    for (let i = 1; i < 4; i++) stroke(shade, 1.5, x + (w * i) / 4, y - 2, x + (w * i) / 4, y + 15);
    glow(c, x + w * 0.55, y + 5, 29, '#ff352984');
  }
  shape('#ff6184', 147, 97, 357, 78, 354, 82, 149, 102);
  shape(red, 149, 101, 355, 82, 351, 96, 149, 118);
  stroke(shade, 2, 151, 110, 353, 90);
  shape(black, 145, 119, 354, 95, 349, 114, 149, 140, 139, 137);
  shape('#44214f', 157, 122, 344, 99, 338, 109, 170, 130);
  for (let i = 0; i < 11; i++) stroke(black, 5, 199 + i * 10, 117 - i, 197 + i * 10, 129 - i);
  stroke(pink, 2, 143, 134, 150, 137, 348, 113);
  for (const [x, y] of [
    [164, 126],
    [178, 124],
    [315, 108],
    [327, 107],
  ]) {
    oval(c, '#b68cc0', x, y, 6, 5);
    oval(c, black, x + 1, y, 5, 4);
    oval(c, '#fe5848', x + 2, y, 2, 1);
  }
  c.save();
  c.transform(1, -0.09, 0, 1, 235, 93);
  box(c, black, 0, 0, 43, 18);
  box(c, '#ffd681', 2, 2, 39, 14);
  c.font = 'bold 11px monospace';
  c.fillStyle = '#411f51';
  c.fillText('AJF-01', 3, 13, 37);
  c.restore();
  stroke(gold, 1.5, 247, 74, 255, 78, 263, 73);
  stroke(red, 2, 250, 73, 255, 75, 260, 72);
}

function racer(c, brake) {
  const dark = '#120e29',
    red = '#fe1749';
  for (let mirror = 0; mirror < 2; mirror++) {
    c.save();
    if (mirror) {
      c.translate(144, 0);
      c.scale(-1, 1);
    }
    box(c, dark, 8, 45, 19, 22);
    poly(c, dark, 4, 29, 20, 21, 32, 5, 42, 3, 73, 3, 73, 63, 11, 63, 4, 57);
    poly(c, red, 5, 28, 22, 21, 33, 6, 42, 3, 73, 3, 73, 60, 11, 60, 5, 55);
    poly(c, '#ffa171', 7, 27, 22, 20, 34, 6, 42, 3, 73, 3, 73, 5, 37, 7, 26, 21, 19, 28);
    poly(c, dark, 25, 23, 37, 7, 73, 6, 73, 23);
    for (let i = 0; i < 5; i++) box(c, i < 2 ? '#f88888' : '#7f518b', 37 - 2 * i, 8 + 3 * i, 36 + 2 * i, 1);
    box(c, '#c30441', 1, 19, 10, 5);
    box(c, '#ff945e', 2, 19, 7, 1);
    box(c, '#560c36', 16, 19, 6, 10);
    box(c, dark, 6, 19, 67, 4);
    box(c, red, 5, 17, 68, 3);
    box(c, '#ffba86', 6, 17, 67, 1);
    box(c, '#ff6472', 6, 28, 67, 2);
    box(c, dark, 6, 31, 67, 14);
    for (let i = 0; i < 4; i++) box(c, '#492044', 7, 33 + i * 3, 66, 1);
    for (let i = 0; i < 4; i++) {
      box(c, brake ? '#ff6950' : '#ee1646', 10 + 10 * i, 33, 9, 10);
      for (let j = 0; j < 2; j++) box(c, brake ? '#fffedc' : '#ffa665', 10 + 10 * i, 34 + 5 * j, 9, 2);
    }
    box(c, '#ff734f', 7, 46, 66, 2);
    box(c, '#9c0d41', 6, 52, 67, 4);
    box(c, dark, 10, 57, 63, 6);
    box(c, '#4b2851', 27, 58, 46, 2);
    for (const x of [16, 25]) {
      oval(c, '#dfa5c2', x, 60, 4, 3);
      oval(c, dark, x, 60, 3, 2);
    }
    c.restore();
  }
  box(c, dark, 58, 47, 28, 13);
  box(c, '#ffda89', 60, 48, 24, 10);
  c.font = 'bold 7px monospace';
  c.fillStyle = '#211338';
  c.fillText('AJF-01', 61, 56, 22);
  poly(c, '#ff9555', 66, 36, 72, 38, 78, 36, 72, 41);
}
