// The indices below are part of the share format. Append new items at the end.
const Design = (() => {
  const ornaments = [
    ['Ruby glass', 'ball', '#e51d32'],
    ['Burnished gold', 'ball', '#ffbd44'],
    ['Candy cane', 'cane', '#e63837'],
    ['Velvet bow', 'bow', '#d0172d'],
    ['Brass bell', 'bell', '#fcbc53'],
    ['Holly stripe', 'band', '#bd142d'],
    ['Birch star', 'star', '#d99a61'],
    ['Porcelain', 'ball', '#fff6df'],
    ['Straw heart', 'heart', '#de9f51'],
    ['Carved fir', 'fir', '#996747'],
    ['Snowflake', 'snow', '#eafcff'],
    ['Icicle', 'drop', '#9dddff'],
    ['Glacier blue', 'ball', '#5bade8'],
    ['Silver', 'ball', '#edf6ff'],
    ['Frosted glass', 'band', '#70d0f7'],
    ['Rose finial', 'drop', '#fd6782'],
    ['Teal stripe', 'band', '#17beb3'],
    ['Emerald', 'ball', '#09a66b'],
    ['Sugar plum', 'ball', '#af4aac'],
    ['Champagne', 'ball', '#ffdc9c'],
    ['Burgundy bow', 'bow', '#950c39'],
    ['Gilt finial', 'drop', '#e9aa48'],
    ['Pearl stripe', 'band', '#f4ce8a'],
    ['Bordeaux', 'ball', '#931138'],
    ['Disco ball', 'disco', '#dadbff'],
    ['Bubblegum heart', 'heart', '#ff3294'],
    ['Lime green', 'ball', '#a7f63b'],
    ['Hot pink bow', 'bow', '#ff3191'],
    ['Midnight star', 'star', '#5079ff'],
    ['Peppermint', 'band', '#ec4a66'],
  ];
  const themes = [
    ['Traditional', [0, 1, 5, 3, 4, 2], 0, 0],
    ['Nordic', [7, 6, 9, 8, 10, 4], 0, 2],
    ['Winter frost', [12, 13, 11, 10, 14, 7], 2, 1],
    ['Vintage', [16, 15, 17, 0, 4, 18], 1, 1],
    ['Luxury', [23, 19, 21, 20, 22, 1], 0, 0],
    ['Chaotic Christmas', [24, 25, 26, 27, 28, 29], 3, 3],
    ['Grab bag', [], 1, 3],
  ];
  const lights = [
    ['Candlelight', ['#ffb342', '#ffd888', '#ffac31']],
    ['Classic', ['#ff301d', '#ffb138', '#23c66e', '#3e87ff', '#ec408a']],
    ['Ice', ['#70ccff', '#defbff', '#8f9aff']],
    ['Candy', ['#ff1d6b', '#ac61ff', '#48eeff']],
    ['White', ['#fffaff']],
    ['Holly', ['#ff2830', '#ffcf6d', '#10e671']],
  ];
  const tinsel = [
    ['Gold', '#ffbe44'],
    ['Silver', '#d6edff'],
    ['Pearls', '#fff5cd'],
    ['Crimson', '#ea2641'],
    ['Rose gold', '#fda988'],
    ['Peacock', '#10b29f'],
  ];
  const toppers = [
    ['Golden star', 'star', '#ffbf36'],
    ['Snow crystal', 'snow', '#c8eaff'],
    ['Red bow', 'bow', '#ec1939'],
    ['Silver star', 'star', '#edf6ff'],
  ];
  const patterns = ['Steady', 'Twinkle', 'Chase', 'Breathing', 'Sparkle', 'Alternate'];
  const styles = ['Fairy', 'Globe', 'Retro', 'Icicle'];
  const sizes = [1.22, 2.44, 3.66];
  const rooms = ['Alpine lodge', 'Townhouse'];
  const defaults = () => ({ room: 0, size: 1, theme: 0, day: 0, fire: true, brightness: 85, pieces: [] });
  const turn = Math.PI * 2;
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
  // Angles follow the same convention as pins. A sideways step only changes
  // azimuth, while a radial step keeps the same branch height in the frame.
  function circle(position, pitch, height, turnBy, step) {
    const { x, z } = position;
    const angle = Math.atan2(x, z) + turnBy;
    const distance = Math.hypot(x, z);
    const radius = clamp(distance + step, height * 0.46 + 0.3, 4.48);
    return {
      angle,
      x: Math.sin(angle) * radius,
      z: Math.cos(angle) * radius,
      pitch: Math.atan2(Math.tan(pitch) * distance, radius),
    };
  }
  const anchor = (a, h) => [Math.round((a * 256) / turn) & 255, Math.round(clamp(h, 0.14, 1) * 255)];
  const angle = (p) => (p[0] * turn) / 256;
  // Interpolate on the surface along the short arc, including across the URL seam.
  function drape(a, b, u) {
    const delta = ((((b[0] - a[0] + 384) % 256) - 128) * turn) / 256;
    const h = (a[1] + (b[1] - a[1]) * u) / 255;
    const sag = Math.min(0.087, Math.abs(delta) * 0.078 * (1 - (a[1] + b[1]) / 510) + 0.012);
    return [angle(a) + u * delta, h - 4 * u * (1 - u) * sag];
  }
  function lightLevel(p, i, time) {
    const t = (time * p.speed) / 5,
      phase = 21.93 * i;
    const wave = Math.sin(t * 2.8 + phase + Math.sin(phase * 3 + t));
    const effect = [
      1,
      0.73 + 0.27 * wave,
      0.12 + 0.88 * (0.5 + 0.5 * Math.cos(i * 0.56 - t * 4)) ** 3,
      0.55 + 0.45 * Math.cos(t * 1.5),
      0.16 + 0.84 * Math.max(0, wave) ** 8,
      0.55 + 0.45 * Math.cos(t * 3.8 + i * Math.PI),
    ];
    return p.power * 0.01 * effect[p.pattern];
  }
  const strand = (palette) => ({
    type: 'light',
    style: 0,
    palette,
    pattern: 1,
    speed: 5,
    power: 95,
    points: [],
  });
  function example(theme) {
    const [, items, palette, trim] = themes[theme];
    const bulbs = strand(palette);
    bulbs.style = theme === 3 ? 2 : theme === 5 ? 1 : 0;
    const garland = { type: 'tinsel', style: trim, points: [] };
    for (let i = 0; i <= 60; i++) {
      // Follow uneven branch tiers while keeping six loose turns of the wire.
      const a = (i * turn) / 10 - 0.24 + 0.083 * Math.sin(i * 2.07);
      const tier = 0.012 * Math.sin(i * 1.37) + 0.012 * Math.cos(i * 0.476);
      bulbs.points.push(anchor(a, 0.955 - 0.01285 * i + tier));
      if (i % 2 === 0 && i >= 8 && i <= 56)
        garland.points.push(anchor(a + 0.32, 0.944 - 0.01285 * i + 0.017 * Math.sin(i * 0.809)));
    }
    const pieces = [bulbs, garland];
    let seed = 925;
    const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let row = 0; row < 8; row++) {
      const count = 4 + row * 2;
      for (let i = 0; i < count; i++) {
        const a = ((i + roll() * 0.42) * turn) / count + row * 1.94;
        const h = 0.865 - row * 0.095 + 0.058 * (roll() - 0.5);
        const pick = Math.floor(roll() * 9);
        const item = items.length
          ? items[[0, 1, 0, 1, 2, 0, 3, 4, 5][pick]]
          : Math.floor(roll() * ornaments.length);
        pieces.push({ type: 'ornament', item, at: anchor(a, h) });
      }
    }
    pieces.push({ type: 'top', item: [0, 0, 1, 2, 0, 3, 0][theme] });
    return pieces;
  }

  // A byte pair per branch. Bound both total work and single-strand length before
  // creating any Three.js resources from data supplied by a visitor.
  const limit = 400;
  const count = (pieces) => pieces.reduce((n, p) => n + (p.points?.length ?? 1), 0);
  function checksum(data) {
    let sum = 0;
    for (const byte of data) sum = (sum * 31 + byte) & 65535;
    return sum;
  }
  function encode(s) {
    const bytes = [s.room, s.size, s.theme, s.day, Number(s.fire), s.brightness];
    for (const p of s.pieces) {
      if (p.type === 'ornament') bytes.push(0, p.item, ...p.at);
      else if (p.type === 'top') bytes.push(1, p.item);
      else {
        if (p.type === 'light') bytes.push(2, p.style, p.palette, p.pattern, p.speed, p.power);
        else bytes.push(3, p.style);
        bytes.push(p.points.length, ...p.points.flat());
      }
    }
    const sum = checksum(bytes);
    bytes.push(sum >> 8, sum & 255);
    return (
      '#fir1-' +
      btoa(String.fromCharCode(...bytes))
        .replaceAll('+', '-')
        .replaceAll('/', '_')
        .replace(/=+$/, '')
    );
  }
  function decode(hash) {
    if (!/^#fir1-[\w-]{11,4096}$/.test(hash)) return null;
    try {
      const data = Array.from(atob(hash.slice(6).replaceAll('-', '+').replaceAll('_', '/')), (c) =>
        c.charCodeAt(0),
      );
      const expected = data.pop() + data.pop() * 256;
      if (expected !== checksum(data)) return null;
      let pos = 0,
        top = false;
      function byte(max = 255, min = 0) {
        const n = data[pos++];
        if (!(n >= min && n <= max)) throw Error('Invalid design');
        return n;
      }
      const point = () => [byte(), byte(255, 36)];
      const s = {
        room: byte(1),
        size: byte(2),
        theme: byte(themes.length - 1),
        day: byte(2),
        fire: !!byte(1),
        brightness: byte(100),
        pieces: [],
      };
      while (pos < data.length) {
        const type = byte(3);
        if (type === 0) s.pieces.push({ type: 'ornament', item: byte(ornaments.length - 1), at: point() });
        else if (type === 1) {
          if (top) return null;
          top = true;
          s.pieces.push({ type: 'top', item: byte(toppers.length - 1) });
        } else {
          const p =
            type === 2
              ? {
                  type: 'light',
                  style: byte(styles.length - 1),
                  palette: byte(lights.length - 1),
                  pattern: byte(patterns.length - 1),
                  speed: byte(10, 1),
                  power: byte(100),
                }
              : { type: 'tinsel', style: byte(tinsel.length - 1) };
          p.points = Array.from({ length: byte(80, 2) }, point);
          s.pieces.push(p);
        }
      }
      return count(s.pieces) <= limit ? s : null;
    } catch {
      return null;
    }
  }
  return {
    defaults,
    themes,
    ornaments,
    lights,
    tinsel,
    toppers,
    patterns,
    styles,
    sizes,
    rooms,
    clamp,
    circle,
    turn,
    anchor,
    angle,
    drape,
    lightLevel,
    strand,
    example,
    count,
    limit,
    encode,
    decode,
  };
})();
if (typeof module !== 'undefined') module.exports = Design;
