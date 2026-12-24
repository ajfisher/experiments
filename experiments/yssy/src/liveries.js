import * as THREE from 'three';
import { TYPES, fuse, airframe } from './planes.js';
import { profile } from './graphics.js';

// Fuselage width and the width of one side of the tail, in pixels. A distant
// aircraft should not need a full-sized canvas for either texture.
const sizes = {
  low: { far: 512, near: 1024, tail: 128 },
  laptop: { far: 768, near: 2048, tail: 256 },
  high: { far: 1024, near: 4096, tail: 512 },
}[profile];

// Stylised airline liveries painted onto canvas textures. They approximate each airline's colours and layout; they are not official artwork.
const E = {
  // tail emblems, drawn in a unit square (y down)
  star: (g, c) => {
    g.fillStyle = c;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5,
        r = i % 2 ? 0.15 : 0.36;
      g.lineTo(0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r);
    }
    g.fill();
  },
  disc: (g, c, r = 0.28, x = 0.5, y = 0.5) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  },
  koru: (g, c) => {
    g.strokeStyle = c;
    g.lineCap = 'round';
    g.lineWidth = 0.085;
    g.beginPath();
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * 9.5 + 1,
        r = 0.05 + (i / 60) * 0.33;
      g.lineTo(0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r);
    }
    g.stroke();
  },
  bird: (g, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(0.08, 0.7);
    g.quadraticCurveTo(0.4, 0.25, 0.95, 0.15);
    g.quadraticCurveTo(0.7, 0.42, 0.5, 0.52);
    g.lineTo(0.86, 0.5);
    g.quadraticCurveTo(0.5, 0.74, 0.08, 0.7);
    g.fill();
  },
  waves: (g, cs) =>
    cs.forEach((c, i) => {
      g.fillStyle = c;
      const x = i / cs.length;
      g.beginPath();
      g.moveTo(x, 0);
      g.bezierCurveTo(x + 0.12, 0.35, x - 0.1, 0.65, x + 0.06, 1);
      g.lineTo(1.2, 1);
      g.lineTo(1.2, 0);
      g.fill();
    }),
  bands: (g, cs, sl = 0.25) =>
    cs.forEach((c, i) => {
      g.fillStyle = c;
      const y = i / cs.length;
      g.beginPath();
      g.moveTo(0, y + sl);
      g.lineTo(1, y - sl * 0.4);
      g.lineTo(1, 2);
      g.lineTo(0, 2);
      g.fill();
    }),
  swoosh: (g, a, b) => {
    g.fillStyle = a;
    g.beginPath();
    g.moveTo(0, 0.85);
    g.quadraticCurveTo(0.5, 0.75, 1, 0.2);
    g.lineTo(1, 0.5);
    g.quadraticCurveTo(0.55, 0.95, 0, 1);
    g.fill();
    g.fillStyle = b;
    g.beginPath();
    g.moveTo(0, 0.62);
    g.quadraticCurveTo(0.45, 0.55, 0.9, 0.05);
    g.lineTo(1, 0.13);
    g.quadraticCurveTo(0.55, 0.75, 0, 0.78);
    g.fill();
  },
  petals: (g, c, n = 5) => {
    g.fillStyle = c;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 - 1.57;
      g.beginPath();
      g.ellipse(0.5 + Math.cos(a) * 0.18, 0.5 + Math.sin(a) * 0.18, 0.19, 0.1, a, 0, 7);
      g.fill();
    }
  },
  txt: (g, s, c, f = 'italic 700', sz = 0.3) => {
    g.fillStyle = c;
    g.font = `${f} ${sz}px Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.save();
    g.translate(0.5, 0.5);
    if (g.flip) g.scale(-1, 1);
    const k = Math.min(1, 0.86 / (g.measureText(s).width || 1));
    g.scale(k, k);
    g.fillText(s, 0, 0);
    g.restore();
  },
};
const SANS = '600 1px "Helvetica Neue",Arial,sans-serif',
  BOLD = '800 1px "Helvetica Neue",Arial,sans-serif',
  SERIF = '600 1px Georgia,"Times New Roman",serif',
  ITAL = 'italic 800 1px "Helvetica Neue",Arial,sans-serif';
const RED = '#e00000',
  ORANGE = '#ff5810',
  VIRGIN = '#d50830';

// Side elevation, in hundredths of fin height. The swept leading edge runs
// from (84, 0) to (0, 100). Both faces point towards x=0 in texture space.
function kangaroo(g, color = '#fff') {
  g.fillStyle = color;
  g.fill(
    new Path2D(
      'M 118 4 L 113 19 C 102 38 75 40 72 68 Q 72 70 70 70.5 ' +
        'C 53 74 38 80 25 91 Q 24 91 24.5 90 ' +
        'C 35 79 47 72 61 66 Q 66 64 65.5 61 ' +
        'C 65 54 45 55 45 51 Q 45 50 46 49.5 Q 52 45 58 44 ' +
        'C 58 46 56 47 57 49 Q 58.5 51 62 47.5 ' +
        'C 86 22 108 34 118 4 Z',
    ),
  );
  if (color !== '#fff') return;
  // The folds of the white ribbon catch a little grey near the hip and ear.
  const fold = (x, end, path) => {
    const shade = g.createLinearGradient(x, 0, end, 0);
    shade.addColorStop(0, '#fff');
    shade.addColorStop(1, '#afb1b3');
    g.fillStyle = shade;
    g.fill(new Path2D(path));
  };
  fold(103, 72, 'M 113 19 C 102 38 75 40 72 68 C 76 34 95 41 113 19');
  fold(68, 26, 'M 68 71 C 53 74 38 80 25 91 C 43 75 61 69 68 71');
  fold(52, 58, 'M 51 50 Q 56 50 57 47 Q 56 51 59 50 Q 56 52 51 50');
}

// Loose brush strokes in a 100 x 66 box. Rotate the signature separately on
// each side so the V stays readable even on a narrow, swept fin.
function signature(g) {
  g.strokeStyle = VIRGIN;
  g.lineCap = g.lineJoin = 'round';
  g.lineWidth = 4.6;
  g.stroke(
    new Path2D(
      'M 4 16 L 10 48 Q 20 22 38 3 M 28 30 L 21 45 M 32 22 l 1 -2 ' +
        'M 39 28 L 31 44 Q 41 28 48 27 ' +
        'M 62 27 C 53 24 40 45 48 43 Q 54 40 61 30 Q 44 70 35 61 Q 33 57 53 45 ' +
        'M 73 25 L 65 41 M 77 17 l 1 -2 M 84 25 L 76 41 Q 88 25 97 23 L 90 39',
    ),
  );
  g.lineWidth = 3.2;
  g.stroke(new Path2D('M 12 57 Q 44 48 96 46'));
}

function lettering(g, text, font, color, x, y, width) {
  g.save();
  g.font = font + ' 100px "Helvetica Neue", Arial, sans-serif';
  g.textBaseline = 'alphabetic';
  g.fillStyle = color;
  g.translate(x, y);
  g.scale(width / g.measureText(text).width, 1);
  g.fillText(text, 0, 0);
  g.restore();
}

function jetStar(g, x, y, size) {
  g.save();
  g.translate(x, y);
  g.scale(size, size);
  g.translate(-0.5, -0.5);
  E.star(g, ORANGE);
  g.restore();
}
const R = (n, title, o) => ({
  n,
  title,
  c: '#f4f5f5',
  tc: '#1b2a4a',
  f: SANS,
  ts: 1.5,
  tp: 0.16,
  th: 0.18,
  eng: o.c || '#f0f1f1',
  tail: () => {},
  tb: '#f4f5f5',
  ...o,
});
export const AIR = {
  QFA: R('Qantas', 'QANTAS', {
    tb: RED,
    rear: [RED, 0.766, 0.114],
    fin: (g) => {
      const paint = g.createLinearGradient(113, 0, 46, 100);
      paint.addColorStop(0, '#ff0000');
      paint.addColorStop(0.75, RED);
      paint.addColorStop(1, '#c00000');
      g.fillStyle = paint;
      g.fillRect(-15, 0, 170, 100);
      kangaroo(g);
    },
    motor: (g, right) => {
      if (right) g.scale(-1, 1);
      g.translate(-71, -49);
      kangaroo(g, RED);
    },
    mark: (g) => {
      lettering(g, 'QANTAS', '900', '#27272a', 0, 71, 680);
      g.scale(0.26, 0.26);
      lettering(g, 'Spirit of Australia', '500', '#37383b', 15, 390, 1100);
    },
    under: '#dce0e2',
  }),
  JST: R('Jetstar', 'Jetstar', {
    c: '#c8cbd0',
    tb: '#c8cbd0',
    fin: (g, side) => {
      jetStar(g, 83, 40, 84);
      g.translate(side ? 87 : 34, 86);
      g.scale(side ? -0.29 : 0.29, 0.31);
      lettering(g, 'Jet', '900', '#141416', 0, 0, 176);
    },
    motor: (g) => jetStar(g, 0, 0, 130),
    mark: (g) => {
      lettering(g, 'Jetstar', '800', '#141416', 0, 86, 505);
      jetStar(g, 576, 48, 156);
    },
    eng: '#c8cbd0',
  }),
  VOZ: R('Virgin Australia', 'australia', {
    fin: (g, side) => {
      g.translate(73, 56);
      g.rotate(-0.69);
      g.scale(side ? -0.81 : 0.81, 0.76);
      g.translate(-50, -33);
      signature(g);
    },
    motor: (g) => {
      g.rotate(-0.27);
      g.translate(-50, -33);
      signature(g);
    },
    mark: (g) => {
      lettering(g, 'australia', '400', '#625e68', 184, 84, 493);
      g.translate(0, 2);
      g.scale(1.68, 1.5);
      signature(g);
    },
    eng: '#e9e9ed',
    under: '#e1e1e6',
  }),
  RXA: R('Rex', 'REX', {
    tc: '#0b2d6b',
    f: ITAL,
    ts: 1.4,
    tb: '#0b2d6b',
    tail: (g) => {
      E.swoosh(g, '#e8382d', '#f8c300');
    },
    stripe: [
      ['#e8382d', -0.35, -0.22],
      ['#f8c300', -0.5, -0.37],
    ],
  }),
  ANZ: R('Air New Zealand', 'AIR NEW ZEALAND', {
    tc: '#111',
    f: BOLD,
    ts: 1.45,
    tb: '#0c0c0d',
    rear: ['#0c0c0d', 0.76, 0.14],
    tail: (g) => E.koru(g, '#fff'),
  }),
  SIA: R('Singapore Airlines', 'SINGAPORE AIRLINES', {
    tc: '#0b2a5b',
    ts: 1.35,
    tb: '#0b2350',
    tail: (g) => E.bird(g, '#e8a713'),
    stripe: [
      ['#0b2350', -0.12, -0.03],
      ['#e8a713', -0.19, -0.14],
    ],
    eng: '#0b2350',
  }),
  UAE: R('Emirates', 'Emirates', {
    tc: '#b38a34',
    f: SERIF,
    ts: 3.1,
    tb: '#fff',
    tail: (g) => E.waves(g, ['#d71920', '#d71920', '#00843d', '#ffffff', '#141414']),
    belly: 0,
  }),
  QTR: R('Qatar Airways', 'QATAR', {
    c: '#dcdcdb',
    tc: '#5c0632',
    ts: 2.4,
    tb: '#dcdcdb',
    tail: (g) => {
      E.disc(g, '#5c0632', 0.3);
      g.fillStyle = '#dcdcdb';
      g.beginPath();
      g.moveTo(0.42, 0.72);
      g.quadraticCurveTo(0.44, 0.4, 0.62, 0.22);
      g.quadraticCurveTo(0.5, 0.45, 0.56, 0.72);
      g.fill();
    },
  }),
  ETD: R('Etihad', 'ETIHAD', {
    c: '#e9e2d4',
    tc: '#8a6b2c',
    f: SERIF,
    ts: 2.2,
    tb: '#c7a45b',
    tail: (g) => {
      for (let i = 0; i < 26; i++) {
        g.fillStyle = ['#e7cf96', '#b98d3e', '#8d6426', '#f3e7c7', '#d9b56c'][i % 5];
        const x = (i * 0.37) % 1,
          y = (i * 0.61) % 1;
        g.beginPath();
        g.moveTo(x, y - 0.14);
        g.lineTo(x + 0.14, y);
        g.lineTo(x, y + 0.14);
        g.lineTo(x - 0.14, y);
        g.fill();
      }
    },
  }),
  CPA: R('Cathay Pacific', 'CATHAY PACIFIC', {
    tc: '#00645a',
    ts: 1.35,
    tb: '#00645a',
    tail: (g) => E.bird(g, '#fff'),
    nose: '#00645a',
  }),
  HDA: null,
  THA: R('Thai Airways', 'THAI', {
    tc: '#4b1c70',
    f: SERIF,
    ts: 2.2,
    tb: '#4b1c70',
    tail: (g) => {
      E.bird(g, '#f3b71b');
      E.disc(g, '#d6247f', 0.11, 0.42, 0.6);
    },
    stripe: [
      ['#4b1c70', -0.2, -0.1],
      ['#f3b71b', -0.26, -0.21],
    ],
  }),
  MAS: R('Malaysia Airlines', 'malaysia', {
    tc: '#0a3a82',
    f: BOLD,
    ts: 1.8,
    tb: '#f4f5f5',
    tail: (g) => E.swoosh(g, '#d6112a', '#0a3a82'),
  }),
  XAX: R('AirAsia X', 'AirAsia', {
    c: '#e4141c',
    tc: '#fff',
    f: ITAL,
    ts: 2.4,
    tb: '#e4141c',
    tail: (g) => E.txt(g, 'X', '#fff', 'italic 800', 0.7),
    eng: '#e4141c',
  }),
  AXM: null,
  BTK: R('Batik Air', 'Batik Air', {
    tc: '#7d1022',
    ts: 1.7,
    tb: '#7d1022',
    tail: (g) => E.petals(g, '#e9c06a', 8),
  }),
  MXD: null,
  IDX: R('Indonesia AirAsia', 'AirAsia', {
    c: '#e4141c',
    tc: '#fff',
    f: ITAL,
    ts: 1.8,
    tb: '#e4141c',
    eng: '#e4141c',
  }),
  TGW: R('Scoot', 'scoot', {
    tc: '#111',
    f: BOLD,
    ts: 2.2,
    tb: '#ffdd00',
    rear: ['#ffdd00', 0.72, 0.16],
    tail: (g) => E.txt(g, 'fly', '#111', '800', 0.4),
    eng: '#ffdd00',
  }),
  JAL: R('Japan Airlines', 'JAPAN AIRLINES', {
    tc: '#111',
    f: BOLD,
    ts: 1.45,
    tb: '#f4f5f5',
    tail: (g) => {
      E.disc(g, '#c8102e', 0.32);
      E.disc(g, '#f4f5f5', 0.12, 0.5, 0.42);
    },
  }),
  ANA: R('ANA', 'ANA', {
    tc: '#00287a',
    f: ITAL,
    ts: 2.0,
    tb: '#13448f',
    tail: (g) => {
      g.fillStyle = '#4aa3df';
      g.fillRect(0, 0.55, 1, 0.5);
    },
    stripe: [
      ['#13448f', -0.25, -0.05],
      ['#4aa3df', -0.36, -0.27],
    ],
  }),
  KAL: R('Korean Air', 'KOREAN AIR', {
    c: '#8fc6e4',
    tc: '#0a2a66',
    f: BOLD,
    ts: 1.8,
    tb: '#8fc6e4',
    tail: (g) => {
      E.disc(g, '#d7182a', 0.3);
      g.fillStyle = '#0b3d91';
      g.beginPath();
      g.arc(0.5, 0.5, 0.3, 0, Math.PI);
      g.fill();
    },
    under: '#d9dcdd',
    eng: '#8fc6e4',
  }),
  AAR: R('Asiana', 'ASIANA', {
    c: '#ded7c8',
    tc: '#5a5148',
    ts: 1.7,
    tb: '#6d6259',
    tail: (g) => E.waves(g, ['#6d6259', '#c8102e', '#f2c230', '#2a5aa8']),
  }),
  TWB: R("T'way", "t'way", { tc: '#c8102e', ts: 2, tb: '#c8102e' }),
  CES: R('China Eastern', 'CHINA EASTERN', {
    tc: '#1d2f6f',
    f: BOLD,
    ts: 1.4,
    tb: '#f4f5f5',
    tail: (g) => {
      E.bird(g, '#d6182a');
      g.save();
      g.translate(1, 1.05);
      g.scale(-1, -1);
      E.bird(g, '#1d2f6f');
      g.restore();
    },
  }),
  CSN: R('China Southern', 'CHINA SOUTHERN', {
    tc: '#0b3f8a',
    ts: 1.35,
    tb: '#0b4f9e',
    tail: (g) => E.petals(g, '#e2202c', 5),
    stripe: [['#0b4f9e', -0.32, -0.12]],
  }),
  CCA: R('Air China', 'AIR CHINA', {
    tc: '#111',
    f: BOLD,
    ts: 1.6,
    tb: '#f4f5f5',
    tail: (g) => E.koru(g, '#d6182a'),
    stripe: [['#d6182a', -0.18, -0.12]],
  }),
  CHH: R('Hainan Airlines', 'HAINAN', {
    tc: '#a5121d',
    ts: 1.7,
    tb: '#d4161f',
    tail: (g) => E.swoosh(g, '#f7b500', '#f7d870'),
  }),
  CSC: R('Sichuan Airlines', 'SICHUAN', { tc: '#c8102e', ts: 1.7, tb: '#c8102e', tail: (g) => E.bird(g, '#fff') }),
  CXA: R('XiamenAir', 'XIAMENAIR', { tc: '#0b5fa5', ts: 1.6, tb: '#0b5fa5', tail: (g) => E.bird(g, '#fff') }),
  CQH: null,
  DKH: R('Juneyao', 'JUNEYAO AIR', { tc: '#7a1f2b', ts: 1.5, tb: '#7a1f2b', tail: (g) => E.bird(g, '#e8c878') }),
  CBJ: R('Capital Airlines', 'CAPITAL', { tc: '#c8102e', ts: 1.7, tb: '#c8102e' }),
  EVA: R('EVA Air', 'EVA AIR', {
    tc: '#00573f',
    f: BOLD,
    ts: 1.7,
    tb: '#00573f',
    tail: (g) => {
      E.disc(g, '#f28c1e', 0.28);
      E.disc(g, '#00573f', 0.16);
    },
    stripe: [
      ['#00573f', -0.4, -0.2],
      ['#f28c1e', -0.46, -0.41],
    ],
  }),
  CAL: R('China Airlines', 'CHINA AIRLINES', {
    tc: '#232a5c',
    ts: 1.4,
    tb: '#cfc3e0',
    tail: (g) => E.petals(g, '#c94f8c', 5),
  }),
  HKE: null,
  HVN: R('Vietnam Airlines', 'Vietnam Airlines', {
    c: '#0f5f7f',
    tc: '#e8bb55',
    f: SERIF,
    ts: 1.7,
    tb: '#0f5f7f',
    tail: (g) => E.petals(g, '#e8bb55', 7),
    under: '#e9ecec',
    eng: '#0f5f7f',
  }),
  VJC: R('VietJet', 'vietjetAir', {
    tc: '#d6182a',
    f: ITAL,
    ts: 1.9,
    tb: '#d6182a',
    tail: (g) => E.star(g, '#ffd400'),
  }),
  PAL: R('Philippine Airlines', 'Philippines', {
    tc: '#14306e',
    ts: 1.7,
    tb: '#14306e',
    tail: (g) => {
      E.disc(g, '#f3b71b', 0.16);
      g.fillStyle = '#c8102e';
      g.beginPath();
      g.moveTo(1, 0);
      g.lineTo(1, 1);
      g.lineTo(0.45, 0.5);
      g.fill();
    },
  }),
  CEB: R('Cebu Pacific', 'cebu pacific', {
    tc: '#1c69b4',
    f: BOLD,
    ts: 1.8,
    tb: '#ffd400',
    tail: (g) => E.swoosh(g, '#1c69b4', '#5bbf3a'),
  }),
  GIA: R('Garuda Indonesia', 'Garuda Indonesia', {
    tc: '#0b3a63',
    ts: 1.6,
    tb: '#0b3a63',
    tail: (g) => E.swoosh(g, '#2ea3b7', '#7fd1c8'),
  }),
  CTV: null,
  AIC: R('Air India', 'AIR INDIA', {
    tc: '#8e1230',
    f: BOLD,
    ts: 2.1,
    tb: '#5b1144',
    tail: (g) => E.swoosh(g, '#c8102e', '#e8a94a'),
  }),
  ALK: R('SriLankan', 'SriLankan', {
    tc: '#0a2f6b',
    f: SERIF,
    ts: 1.8,
    tb: '#0a2f6b',
    tail: (g) => E.swoosh(g, '#d6182a', '#f3b71b'),
  }),
  RBA: R('Royal Brunei', 'Royal Brunei', { tc: '#111', ts: 1.6, tb: '#f7d117' }),
  BAW: R('British Airways', 'BRITISH AIRWAYS', {
    tc: '#0b2149',
    ts: 1.35,
    tb: '#0b2f6e',
    tail: (g) => E.swoosh(g, '#d6112a', '#fff'),
    under: '#0b2149',
    eng: '#0b2149',
  }),
  UAL: R('United', 'UNITED', {
    tc: '#0033a0',
    f: BOLD,
    ts: 1.7,
    tb: '#0b3fae',
    tail: (g) => {
      g.strokeStyle = '#8fc0ee';
      g.lineWidth = 0.02;
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.ellipse(0.5, 0.5, 0.06 + i * 0.07, 0.4, 0.4, 0, 7);
        g.stroke();
      }
    },
    under: '#a8b4bd',
    eng: '#0b3fae',
  }),
  AAL: R('American Airlines', 'American', {
    c: '#d2d7da',
    tc: '#2b3a4a',
    ts: 2,
    tb: '#fff',
    tail: (g) => {
      for (let i = 0; i < 11; i++) {
        g.fillStyle = i < 6 ? (i % 2 ? '#dfe4e8' : '#0a4a9b') : i % 2 ? '#dfe4e8' : '#c4122f';
        g.fillRect(0, i / 11, 1, 0.1);
      }
    },
    eng: '#d2d7da',
  }),
  DAL: R('Delta', 'DELTA', {
    tc: '#0b2a5b',
    f: BOLD,
    ts: 2.2,
    tb: '#0b2a5b',
    tail: (g) => {
      g.fillStyle = '#c8102e';
      g.beginPath();
      g.moveTo(0.5, 0.2);
      g.lineTo(0.85, 0.78);
      g.lineTo(0.5, 0.62);
      g.lineTo(0.15, 0.78);
      g.fill();
    },
    under: '#0b2a5b',
    eng: '#0b2a5b',
  }),
  ACA: R('Air Canada', 'AIR CANADA', {
    tc: '#111',
    f: BOLD,
    ts: 1.8,
    tb: '#111',
    tail: (g) => {
      g.strokeStyle = '#d6182a';
      g.lineWidth = 0.06;
      g.beginPath();
      g.arc(0.5, 0.5, 0.32, 0, 7);
      g.stroke();
      E.star(g, '#d6182a');
    },
    under: '#17181a',
    eng: '#17181a',
  }),
  HAL: R('Hawaiian', 'HAWAIIAN', {
    tc: '#412165',
    f: SERIF,
    ts: 1.7,
    tb: '#5b2a86',
    tail: (g) => E.petals(g, '#e23a8e', 5),
    rear: ['#5b2a86', 0.8, 0.1],
  }),
  FJI: R('Fiji Airways', 'FIJI', {
    tc: '#5a3a22',
    f: BOLD,
    ts: 2.3,
    tb: '#e9dfcf',
    tail: (g) => {
      g.fillStyle = '#4b2f1c';
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 5; j++)
          if ((i + j) % 2) {
            g.beginPath();
            g.moveTo(i / 5 + 0.1, j / 5);
            g.lineTo(i / 5 + 0.2, j / 5 + 0.1);
            g.lineTo(i / 5 + 0.1, j / 5 + 0.2);
            g.lineTo(i / 5, j / 5 + 0.1);
            g.fill();
          }
    },
  }),
  ANG: R('Air Niugini', 'Air Niugini', {
    tc: '#c8102e',
    ts: 1.6,
    tb: '#c8102e',
    tail: (g) => E.bird(g, '#f3b71b'),
  }),
  ACI: R('Aircalin', 'aircalin', {
    tc: '#0b7fa8',
    ts: 1.8,
    tb: '#0b9fc4',
    tail: (g) => E.petals(g, '#e23a4e', 5),
  }),
  AVN: R('Air Vanuatu', 'Air Vanuatu', { tc: '#0b5f3a', ts: 1.6, tb: '#0b8a5a' }),
  SOL: R('Solomon Airlines', 'Solomon', { tc: '#0b4f9e', ts: 1.7, tb: '#f7d117' }),
  LAN: R('LATAM', 'LATAM', {
    tc: '#1b0088',
    f: BOLD,
    ts: 2,
    tb: '#1b0088',
    tail: (g) => E.swoosh(g, '#e8114b', '#f34f73'),
  }),
  THY: R('Turkish Airlines', 'TURKISH AIRLINES', {
    tc: '#232a5c',
    ts: 1.6,
    tb: '#c8102e',
    tail: (g) => E.bird(g, '#fff'),
  }),
  FDX: R('FedEx', 'FedEx', {
    tc: '#4d148c',
    f: BOLD,
    ts: 2.8,
    tb: '#4d148c',
    rear: ['#4d148c', 0.7, 0.06],
    tail: (g) => E.txt(g, 'Ex', '#ff6200', '800', 0.4),
    cargo: 1,
  }),
  UPS: R('UPS', 'UPS', {
    tc: '#4b2e1f',
    f: BOLD,
    ts: 2.4,
    tb: '#3b2314',
    rear: ['#3b2314', 0.75, 0.1],
    tail: (g) => E.disc(g, '#ffb500', 0.22),
    cargo: 1,
  }),
  DHK: R('DHL', 'DHL', {
    c: '#ffcc00',
    tc: '#d40511',
    f: ITAL,
    ts: 2.6,
    tb: '#ffcc00',
    tail: (g) => E.txt(g, 'DHL', '#d40511', 'italic 900', 0.38),
    cargo: 1,
    eng: '#ffcc00',
  }),
  TMN: null,
  SOO: R('Atlas / Southern', '', { tb: '#0b2a5b', tail: (g) => E.disc(g, '#e8bb55', 0.26), cargo: 1 }),
  QJE: null,
  CLX: R('Cargolux', 'cargolux', { tc: '#c8102e', f: BOLD, ts: 2.6, tb: '#c8102e', cargo: 1 }),
  GEC: R('Lufthansa Cargo', 'Cargo', { tb: '#0b1f4b', cargo: 1 }),
  PEL: R('Pel-Air', 'PEL-AIR', { tb: '#0b2d6b', ts: 0.8 }),
  LNK: R('Link Airways', 'link airways', {
    tc: '#0b3a5b',
    ts: 1.1,
    tb: '#f26b21',
    tail: (g) => E.bird(g, '#fff'),
  }),
  FDA: null,
  AM: R('Royal Flying Doctor / Ambulance', '', {
    tb: '#c8102e',
    tail: (g) => {
      g.fillStyle = '#fff';
      g.fillRect(0.42, 0.2, 0.16, 0.6);
      g.fillRect(0.2, 0.42, 0.6, 0.16);
    },
    stripe: [['#c8102e', -0.3, -0.1]],
  }),
  POL: R('NSW Police', 'POLICE', {
    tc: '#12326b',
    f: BOLD,
    ts: 0.8,
    tb: '#12326b',
    stripe: [['#12326b', -0.35, -0.05]],
  }),
  RFR: R('RAAF', 'ROYAL AUSTRALIAN AIR FORCE', {
    c: '#8d9396',
    tb: '#8d9396',
    tc: '#50575a',
    ts: 0.7,
    eng: '#8d9396',
    cargo: 1,
  }),
  FFM: null,
};
const SAME = {
  QLK: 'QFA',
  NJS: 'QFA',
  NWK: 'QFA',
  EFA: 'QFA',
  QJE: 'QFA',
  HDA: 'CPA',
  AXM: 'XAX',
  TAX: 'XAX',
  TMN: 'DHK',
  AHK: 'DHK',
  DHX: 'DHK',
  AAC: 'DHK',
  GTI: 'SOO',
  CKS: 'SOO',
  MXD: 'BTK',
  CTV: 'GIA',
  FD: 'AM',
  RSCU: 'AM',
  ASY: 'RFR',
  JNA: 'KAL',
  JJA: 'KAL',
  NZM: 'ANZ',
  RLK: 'ANZ',
  ALK: 'ALK',
  VAU: 'VOZ',
};
for (const k in AIR) if (!AIR[k]) delete AIR[k];
const OWN = [
  [/qantas|sunstate|eastern aust|national jet|network avi/i, 'QFA'],
  [/jetstar/i, 'JST'],
  [/virgin aus/i, 'VOZ'],
  [/regional express|\brex\b/i, 'RXA'],
  [/singapore airl/i, 'SIA'],
  [/emirates/i, 'UAE'],
  [/air new zea/i, 'ANZ'],
  [/flying doctor|ambulance|toll heli/i, 'AM'],
  [/police/i, 'POL'],
  [/air force|navy|army|defence/i, 'RFR'],
  [/pel-?air/i, 'PEL'],
  [/dhl|tasman cargo/i, 'DHK'],
];
// These identify a carrier directly. The paint aliases and owner matches
// below may refer to a different regional or charter operator.
export function carrierCode(cs) {
  if (/^JQ\d/.test(cs)) return 'JST';
  if (/^VA\d/.test(cs)) return 'VOZ';
  if (/^QF\d/.test(cs)) return 'QFA';
  const prefix = cs?.slice(0, 3);
  return AIR[prefix] ? prefix : null;
}
export function airlineFor(cs, op) {
  const carrier = carrierCode(cs);
  if (carrier) return carrier;
  const p = (cs || '').slice(0, 3);
  if (SAME[p] && AIR[SAME[p]]) return SAME[p];
  if (/^FD\d/.test(cs)) return 'AM';
  if (/^POL/.test(cs)) return 'POL';
  for (const [r, k] of OWN) if (r.test(op || '')) return k;
  return null;
}
const hash = (s) => {
  let h = 7;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
const genericFor = (h) => {
  const c = ['#12326b', '#a5121d', '#0b5f3a', '#33383d', '#c96a12', '#0b6f94', '#5a1f63'][h % 7],
    c2 = ['#c9ccce', '#e8bb55', '#7fb3d6'][Math.floor(h / 7)];
  return R('', '', {
    tb: '#f4f5f5',
    tail: (g) => E.swoosh(g, c, c2),
    stripe: [
      [c, -0.12, 0.0],
      [c2, -0.18, -0.14],
    ],
  });
};
function paintBody(key, A, k) {
  const T = TYPES[key],
    { L, D, Dh } = T,
    W = 4096 * k,
    H = 1024 * k,
    cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d'),
    F = fuse(T),
    ang = (s, h) => {
      const [, cy, ry] = F(s);
      return Math.acos(Math.max(-1, Math.min(1, (h - cy) / ry)));
    };
  const X = (s) => (s / L) * W,
    small = L < 20;
  g.fillStyle = A.c;
  g.fillRect(0, 0, W, H);
  const both = (fn) => {
    for (const p of [0, 1]) {
      g.save();
      if (p) {
        g.translate(0, H);
        g.scale(1, -1);
      }
      fn((a) => (a / (2 * Math.PI)) * H, p);
      g.restore();
    }
  };
  const rb = Dh / 2;
  const band = (Y, h0, h1, c, s0 = 0, s1 = L) => {
    g.fillStyle = c;
    g.beginPath();
    const n = 60;
    for (let i = 0; i <= n; i++) {
      const s = s0 + ((s1 - s0) * i) / n;
      g.lineTo(X(s), Y(ang(s, h1 * Dh)));
    }
    for (let i = n; i >= 0; i--) {
      const s = s0 + ((s1 - s0) * i) / n;
      g.lineTo(X(s), Y(ang(s, h0 * Dh)));
    }
    g.fill();
  };
  both((Y, port) => {
    if (A.under) band(Y, -0.6, -0.2, A.under);
    else band(Y, -0.6, -0.36, 'rgba(150,156,160,.55)');
    for (const [c, a, b] of A.stripe || []) band(Y, a, b, c, D * 0.9, L);
    if (A.nose) {
      g.fillStyle = A.nose;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(X(D * 0.5), 0);
      g.lineTo(X(D * 1.3), Y(1.5));
      g.lineTo(0, H / 2);
      g.fill();
    }
    if (A.rear) {
      const [c, f, sl] = A.rear;
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(X(L * (f - sl * 0.2)), 0);
      g.bezierCurveTo(X(L * f), Y(1), X(L * (f + sl)), Y(1.7), X(L * (f + sl * 1.7)), H / 2);
      g.lineTo(W, H / 2);
      g.lineTo(W, 0);
      g.fill();
      if (A.n === 'Qantas') {
        g.strokeStyle = '#c9cdd0';
        g.lineWidth = Y(0.11);
        g.stroke();
      }
    }
    // titles
    if (A.mark) {
      // Use the available strip between window rows on double-deck aircraft.
      const start = D * 1.22 + 1.05,
        width = Math.min(L * 0.235, Dh * 2.37),
        top = T.dd ? 0.17 : 0.43,
        bottom = T.dd ? -0.02 : 0.16;
      g.save();
      g.translate(X(start + (port ? 0 : width)), Y(ang(start + 2, top * Dh)));
      g.scale(((port ? 1 : -1) * X(width)) / 680, Y(ang(start + 2, bottom * Dh) - ang(start + 2, top * Dh)) / 100);
      A.mark(g);
      g.restore();
    } else if (A.title) {
      const sz = Math.min(A.ts, Dh * 0.42) * (small ? 0.55 : 1) * (Dh > 5 ? Dh / 4.6 : 1);
      const text = (s, x, h, c) => {
        const [hw, , ry] = F(x + 3),
          kx = W / L,
          ky = H / ((2 * Math.PI * (hw + ry)) / 2);
        g.save();
        g.translate(X(x), Y(ang(x + 2, h)));
        g.scale(kx * (port ? 1 : -1), ky);
        g.scale(sz, sz);
        g.fillStyle = c;
        g.font = A.f;
        g.textBaseline = 'middle';
        g.textAlign = port ? 'left' : 'right';
        const w = g.measureText(s).width;
        g.fillText(s, 0, 0);
        g.restore();
        return w * sz;
      };
      text(A.title, L * A.tp + D * 0.3, T.dd ? Dh * 0.06 : Dh * (A.th > 0.1 && A.ts > 2 ? 0.2 : 0.31), A.tc);
    }
    // cabin windows and doors
    const win = (s0, s1, h, w = 0.25, hh = 0.37, pitch = 0.53) => {
      for (let s = s0; s < s1; s += pitch) {
        const a0 = Y(ang(s, h + hh / 2)),
          a1 = Y(ang(s, h - hh / 2));
        g.fillStyle = 'rgba(120,126,130,.55)';
        rr(g, X(s) - 1.5 * k, a0 - 1.5 * k, X(w) + 3 * k, a1 - a0 + 3 * k, X(w) * 0.5);
        g.fillStyle = '#12181d';
        rr(g, X(s), a0, X(w), a1 - a0, X(w) * 0.45);
      }
    };
    const door = (s, h0, h1, w = 0.95) => {
      g.strokeStyle = 'rgba(70,76,82,.6)';
      g.lineWidth = Math.max(1, 2.2 * k);
      const a0 = Y(ang(s, h1)),
        a1 = Y(ang(s, h0));
      g.strokeRect(X(s), a0, X(w), a1 - a0);
      g.fillStyle = '#12181d';
      g.fillRect(X(s + w * 0.4), a0 + (a1 - a0) * 0.25, X(0.2), (a1 - a0) * 0.14);
    };
    if (!A.cargo) {
      if (small) win(D * 2.1, L * 0.62, D * 0.1, 0.3, 0.36, 0.82);
      else if (T.dd) {
        win(D * 1.35, L - D * 2.6, -Dh * 0.085);
        win(D * 1.3, L - D * 2.9, Dh * 0.235);
      } else if (T.hump) {
        win(D * 1.25, L - D * 2.5, Dh * 0.015);
        win(D * 0.95, L * T.hump, Dh * 0.4);
      } else win(D * (T.L > 50 ? 1.45 : 1.7), L - D * 2.45, Dh * (T.L > 50 ? 0.065 : 0.085));
    }
    const dh0 = T.dd ? -Dh * 0.2 : -Dh * 0.13,
      dh1 = dh0 + (small ? 1.1 : 1.95);
    if (!small) {
      const n = T.L > 50 ? 4 : 2;
      for (let i = 0; i < n; i++)
        door(
          i === 0
            ? D * 1.12
            : i === n - 1
              ? L - D * 2.32
              : L * (0.1 + (0.8 * i) / (n - 1) + (i === 1 && n > 2 ? -0.02 : -0.06)),
          dh0,
          dh1,
          T.L > 50 ? 1.07 : 0.86,
        );
      if (T.L > 25) {
        g.strokeStyle = 'rgba(70,76,82,.4)';
        for (const f of [0.24, 0.7])
          g.strokeRect(
            X(L * f),
            Y(ang(L * f, -Dh * 0.2)),
            X(T.L > 50 ? 2.8 : 1.8),
            Y(ang(L * f, -Dh * 0.42)) - Y(ang(L * f, -Dh * 0.2)),
          );
      }
    } else door(D * 1.6, -D * 0.3, D * 0.25, 0.7);
    // skin joints and grime
    g.strokeStyle = 'rgba(60,68,76,.13)';
    g.lineWidth = Math.max(0.6, 1.2 * k);
    for (let s = D * 1.8; s < L - D; s += L > 50 ? 5.2 : 3.1) {
      g.beginPath();
      g.moveTo(X(s), 0);
      g.lineTo(X(s), H / 2);
      g.stroke();
    }
    for (const h of [0.36, -0.05, -0.3]) {
      g.beginPath();
      for (let s = D; s < L - D * 1.5; s += 1) g.lineTo(X(s), Y(ang(s, h * Dh)));
      g.stroke();
    }
    const gr = g.createLinearGradient(0, H * 0.36, 0, H / 2);
    gr.addColorStop(0, 'rgba(60,58,52,0)');
    gr.addColorStop(1, 'rgba(60,58,52,.3)');
    g.fillStyle = gr;
    g.fillRect(X(D * 1.4), H * 0.36, W, H * 0.14);
    // flight-deck glazing
    const d = (D2) => (D2 * Math.PI) / 180,
      pane = (pts, c = '#0b1013') => {
        g.fillStyle = c;
        g.beginPath();
        pts.forEach(([s, a]) => g.lineTo(X(s * D), Y(d(a))));
        g.closePath();
        g.fill();
      };
    const n = T.nose,
      q = n === 's' ? 0.92 : n === 'p' ? 0.98 : 1,
      o = n === 's' ? 0.28 : n === 'p' ? 0.42 : n === 'c' ? 0.04 : 0;
    const zf = Math.min(1, Math.pow(4.25 / D, 0.8)),
      zc = T.dd ? 0.4 : T.hump ? 0.66 : 0.56,
      S2 = (s, a) => (zf < 1 ? [zc + (s - 0.56) * zf, a * Math.pow(zf, 0.55)] : [s * q + o, a]);
    if (n === 'x')
      pane([S2(0.3, 0), S2(0.8, 0), S2(0.92, 40), S2(1.36, 78), S2(1.24, 92), S2(0.82, 82), S2(0.38, 52)], '#0a0c0e');
    pane([S2(0.36, 2), S2(0.7, 2), S2(0.76, 33), S2(0.43, 42)]);
    pane([S2(0.45, 46), S2(0.78, 36), S2(0.92, 58), S2(0.66, 68)]);
    if (n !== 'd') pane([S2(0.7, 70), S2(0.95, 60), S2(1.12, 71), S2(0.98, 80)]);
    else pane([S2(0.68, 70), S2(0.94, 59), S2(1.2, 76), S2(1.05, 82)]);
    g.fillStyle = 'rgba(255,255,255,.16)';
    g.beginPath();
    for (const [i, v] of [
      [0.45, 10],
      [0.66, 6],
      [0.6, 30],
    ]) {
      const w = S2(i, v);
      g.lineTo(X(w[0] * D), Y(d(w[1])));
    }
    g.fill();
  });
  return tex(cv);
}
const rr = (g, x, y, w, h, r) => {
  g.beginPath();
  g.roundRect(x, y, Math.max(1, w), Math.max(1, h), Math.min(r, w / 2, h / 2));
  g.fill();
};
const tex = (cv) => {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
// Tail artwork. Emblems are scaled and placed to sit wholly inside the fin's real outline; patterns that fill the tail are
// stretched to follow its sweep. Each side is painted separately: symbols face forward on both, lettering reads correctly on both.
function paintTail(A, [W, H, le0, le1, te0, te1]) {
  const S = sizes.tail,
    cv = document.createElement('canvas');
  cv.width = S * 2;
  cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = A.tb;
  g.fillRect(0, 0, S * 2, S);
  const le = (v) => le0 + (le1 - le0) * v,
    te = (v) => te0 + (te1 - te0) * v;
  const autoFit = (side) => {
    const Q = Math.min(S, 256),
      em = document.createElement('canvas');
    em.width = em.height = Q;
    const e = em.getContext('2d', { willReadFrequently: true });
    e.scale(Q, Q);
    e.flip = side;
    A.tail(e);
    const D = e.getImageData(0, 0, Q, Q).data,
      on = (x, y) => D[(y * Q + x) * 4 + 3] > 40,
      pts = [];
    let L = 0,
      R = 0,
      T = 0,
      B = 0;
    for (let y = 0; y < Q; y++) {
      let a = -1,
        b = -1;
      for (let x = 0; x < Q; x++)
        if (on(x, y)) {
          if (a < 0) a = x;
          b = x;
        }
      if (a < 0) continue;
      if (a === 0) L++;
      if (b === Q - 1) R++;
      if (y % 4 === 0) pts.push([a / Q, y / Q], [(b + 1) / Q, y / Q]);
      if (y === 0) T = 1;
      if (y === Q - 1) B = 1;
    }
    if (!pts.length) return false;
    g.save();
    g.beginPath();
    g.rect(side * S, 0, S, S);
    g.clip();
    if (L + R > 6)
      for (let y = 0; y < S; y++) {
        const v = 1 - y / S,
          a = le(v),
          b = te(v),
          m = (b - a) * 0.015;
        g.drawImage(em, 0, Math.min(Q - 1, (y / S) * Q), Q, 0.6, (side + a - m) * S, y, (b - a + 2 * m) * S, 1.2);
      }
    else {
      // largest size that keeps every edge point inside the fin
      let x0 = 1,
        x1 = 0,
        y0 = 1,
        y1 = 0;
      for (const [x, y] of pts) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
      const mx = (x0 + x1) / 2,
        my = (y0 + y1) / 2,
        mg = 0.045 * H;
      let best = [0, 0, 0, 0];
      for (let vc = 0.34; vc <= 0.7; vc += 0.02) {
        let lo = 0,
          hi = H,
          c = 0;
        for (let k = 0; k < 18; k++) {
          const s = (lo + hi) / 2;
          let a = -1e9,
            b = 1e9,
            ok = true;
          for (const [x, y] of pts) {
            const v = vc - ((y - my) * s) / H;
            if (v < 0.07 || v > 0.95) {
              ok = false;
              break;
            }
            const dx = (x - mx) * s;
            a = Math.max(a, le(v) * W + mg - dx);
            b = Math.min(b, te(v) * W - mg - dx);
          }
          if (ok && a <= b) {
            lo = s;
            c = (a + b) / 2;
          } else hi = s;
        }
        const score = lo * (1 - 1.1 * Math.abs(vc - 0.54));
        if (score > best[3]) best = [lo, c, vc, score];
      }
      const [s, c, vc] = best;
      g.imageSmoothingQuality = 'high';
      g.translate(side * S, 0);
      g.scale(S / W, S / H);
      g.translate(c - mx * s, H * (1 - vc) - my * s);
      g.scale(s, s);
      g.flip = side;
      A.tail(g);
    }
    g.restore();
    return true;
  };
  for (const side of [0, 1]) {
    if (A.fin) {
      g.save();
      g.beginPath();
      g.rect(side * S, 0, S, S);
      g.clip();
      g.translate((side + le0) * S, 0);
      g.scale(((te0 - le0) * S) / 102, S / 100);
      A.fin(g, side);
      g.restore();
    } else if (!autoFit(side)) continue;
    g.strokeStyle = 'rgba(50,55,60,.28)';
    g.lineWidth = (1.6 * S) / 512;
    g.beginPath();
    g.moveTo((side + le(0) + (te(0) - le(0)) * 0.69) * S, S);
    g.lineTo((side + le(1) + (te(1) - le(1)) * 0.66) * S, 0);
    g.stroke();
  }
  return tex(cv);
}
const mats = new Map();
let sharedWing;
const wingMat = () => {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#c3c8cb';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(70,78,86,.5)';
  g.lineWidth = 1;
  for (const y of [18, 40, 88, 104, 256 - 18, 256 - 40, 256 - 88]) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(256, y);
    g.stroke();
  }
  for (let x = 10; x < 256; x += 17) {
    g.beginPath();
    g.moveTo(x, 40);
    g.lineTo(x, 88);
    g.stroke();
    g.beginPath();
    g.moveTo(x, 256 - 40);
    g.lineTo(x, 256 - 88);
    g.stroke();
  }
  g.fillStyle = 'rgba(235,238,240,.9)';
  g.fillRect(0, 122, 256, 12);
  const t = tex(cv);
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.38, metalness: 0.25 });
  return m;
};
// The fan housing wraps at the starboard centreline. Paint that mark at
// both ends of the texture and the port mark in the middle of the wrap.
function paintNacelle(A) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = A.eng;
  g.fillRect(0, 0, 256, 128);
  for (const u of [0, 128, 256]) {
    g.save();
    g.translate(u, 49);
    g.rotate(u === 128 ? -Math.PI / 2 : Math.PI / 2);
    g.scale(0.22, 0.49);
    A.motor(g, u !== 128);
    g.restore();
  }
  return tex(cv);
}

export function liveryMats(type, air, seed, hi, wrap = (m) => m) {
  const colour = air ? 0 : hash(String(seed || 'x')) % 21;
  const key = type + '|' + (air || 'g' + colour);
  let pair = mats.get(key);
  if (!pair) {
    pair = {};
    mats.set(key, pair);
  }
  const level = hi ? 'near' : 'far';
  if (pair[level]) return pair[level];

  // Both levels use the same fin outline, engine colour and wing material.
  // Allocate only the fuselage texture when the other model already exists.
  const other = hi ? pair.far : pair.near;
  const A = other?.A ?? (air ? AIR[air] : genericFor(colour));
  const material = (options) => wrap(new THREE.MeshStandardMaterial(options));
  const body = material({
    map: paintBody(type, A, sizes[level] / 4096),
    roughness: 0.3,
    metalness: 0.05,
  });
  const fin =
    other?.fin ??
    material({
      map: paintTail(A, airframe(type, !hi).finBox),
      roughness: 0.3,
      metalness: 0.05,
    });
  const nac =
    other?.nac ??
    material({
      ...(A.motor && !TYPES[type].eng[0]?.prop ? { map: paintNacelle(A) } : { color: A.eng }),
      roughness: 0.3,
      metalness: 0.08,
    });
  sharedWing ??= wrap(wingMat());
  pair[level] = { A, body, fin, nac, wing: sharedWing };
  return pair[level];
}

export function regDecal(reg, G, wrap) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 64;
  const g = cv.getContext('2d');
  g.font = 'bold 52px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#20262c';
  g.fillText(reg, 128, 34);
  const t = tex(cv),
    T = G.T,
    small = T.L < 20,
    h = small ? 0.32 : 0.5,
    w = h * 4,
    s0 = small ? T.L - T.D * 2.6 - w * 0.5 : T.L - T.D * 2.32 - w - 0.7 /* just ahead of the rear door */,
    P = [],
    U = [],
    I = [],
    N = [];
  for (const sd of [-1, 1]) {
    const b = P.length / 3;
    for (let i = 0; i <= 4; i++)
      for (let j = 0; j <= 2; j++) {
        const s = s0 + (w * i) / 4,
          a0 = ((small ? 80 : 66) * Math.PI) / 180,
          a = (a0 + ((j / 2 - 0.5) * h) / (T.Dh * 0.46)) * sd,
          p = G.surf(s, a, 0.02);
        P.push(...p);
        N.push(Math.sin(a), Math.cos(a), 0);
        U.push(sd < 0 ? i / 4 : 1 - i / 4, 1 - j / 2);
      }
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2; j++) {
        const k = b + i * 3 + j;
        sd < 0 ? I.push(k, k + 1, k + 3, k + 1, k + 4, k + 3) : I.push(k, k + 3, k + 1, k + 1, k + 3, k + 4);
      }
  }
  const q = new THREE.BufferGeometry();
  q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  q.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  q.setIndex(I);
  return new THREE.Mesh(
    q,
    wrap(
      new THREE.MeshStandardMaterial({
        map: t,
        transparent: true,
        roughness: 0.35,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    ),
  );
}
