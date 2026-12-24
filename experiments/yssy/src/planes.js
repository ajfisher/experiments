import * as THREE from 'three';
import { Geo } from './world.js';
// Parametric aircraft. Every type is generated from published dimensions (metres): L length, b span, D/Dh fuselage width/height,
// yc fuselage centre height, wing planform (cr root, ck kink, ct tip chord, sw LE sweep), engines, tail and gear layout.
const J = (o) => o;
const NB = {
  D: 3.95,
  Dh: 4.14,
  yc: 3.75,
  cr: 7.0,
  ck: 3.9,
  ct: 1.6,
  sw: 27,
  kink: 0.36,
  wx: 0.33,
  dih: 5.1,
  eng: [{ y: 5.75, d: 1.95, l: 3.6 }],
  tip: 'shark',
  bog: 2,
  gy: 3.8,
  tail: 5.9,
  hs: 12.45,
  nose: 'a',
  wr: 1,
};
const B7 = {
  ...NB,
  D: 3.76,
  Dh: 4.01,
  yc: 3.35,
  cr: 7.3,
  ck: 4.1,
  ct: 1.6,
  sw: 27.5,
  dih: 6,
  eng: [{ y: 4.83, d: 1.9, l: 3.7, flat: 1 }],
  gy: 2.86,
  tip: 'blend',
  tail: 7.0,
  hs: 14.35,
  nose: 'b',
};
const E2 = {
  D: 3.01,
  Dh: 3.35,
  yc: 3.0,
  cr: 5.6,
  ck: 3.4,
  ct: 1.3,
  sw: 26,
  kink: 0.36,
  wx: 0.35,
  dih: 5,
  eng: [{ y: 4.6, d: 1.6, l: 3.1 }],
  tip: 'blend',
  bog: 2,
  gy: 2.97,
  tail: 5.4,
  hs: 12.1,
  nose: 'b',
  wr: 1,
};
const TP = {
  D: 2.7,
  Dh: 2.7,
  yc: 2.55,
  cr: 2.95,
  ck: 2.95,
  ct: 1.6,
  sw: 3,
  kink: 0.4,
  wx: 0.4,
  dih: 1,
  hi: 1,
  tip: '',
  bog: 2,
  tail: 4.3,
  hs: 7.9,
  T: 1,
  nose: 'c',
  wr: 1,
};
export const TYPES = {
  A319: { ...NB, n: 'Airbus A319', L: 33.84, b: 35.8 },
  A320: { ...NB, n: 'Airbus A320', L: 37.57, b: 35.8, tip: 'shark' },
  A20N: { ...NB, n: 'Airbus A320neo', L: 37.57, b: 35.8, eng: [{ y: 5.75, d: 2.35, l: 3.9 }] },
  A321: { ...NB, n: 'Airbus A321', L: 44.51, b: 35.8, wx: 0.345 },
  A21N: { ...NB, n: 'Airbus A321neo', L: 44.51, b: 35.8, wx: 0.345, eng: [{ y: 5.75, d: 2.35, l: 3.9 }] },
  B737: { ...B7, n: 'Boeing 737-700', L: 33.6, b: 35.8 },
  B738: { ...B7, n: 'Boeing 737-800', L: 39.5, b: 35.8 },
  B739: { ...B7, n: 'Boeing 737-900', L: 42.1, b: 35.8 },
  B38M: {
    ...B7,
    n: 'Boeing 737 MAX 8',
    L: 39.5,
    b: 35.9,
    tip: 'split',
    eng: [{ y: 4.95, d: 2.1, l: 4, flat: 1 }],
  },
  B39M: {
    ...B7,
    n: 'Boeing 737 MAX 9',
    L: 42.2,
    b: 35.9,
    tip: 'split',
    eng: [{ y: 4.95, d: 2.1, l: 4, flat: 1 }],
  },
  B734: { ...B7, n: 'Boeing 737-400', L: 36.4, b: 28.9, tip: '', tail: 6.2, hs: 12.7 },
  B733: { ...B7, n: 'Boeing 737-300', L: 33.4, b: 28.9, tip: '', tail: 6.2, hs: 12.7 },
  A332: {
    n: 'Airbus A330-200',
    L: 58.8,
    b: 60.3,
    D: 5.64,
    Dh: 5.64,
    yc: 5.1,
    cr: 11.6,
    ck: 7.4,
    ct: 2.5,
    sw: 32,
    kink: 0.33,
    wx: 0.33,
    dih: 5.5,
    eng: [{ y: 9.37, d: 2.95, l: 5.6 }],
    tip: 'wl',
    bog: 4,
    gy: 5.34,
    tail: 9.0,
    hs: 19.4,
    nose: 'a',
    wr: 2,
  },
  A388: {
    n: 'Airbus A380-800',
    L: 72.7,
    b: 79.75,
    D: 7.14,
    Dh: 8.41,
    yc: 6.3,
    cr: 17.7,
    ck: 11.2,
    ct: 4,
    sw: 36,
    kink: 0.36,
    wx: 0.29,
    dih: 5.6,
    eng: [
      { y: 14.9, d: 3.55, l: 5.6 },
      { y: 25.7, d: 3.55, l: 5.6 },
    ],
    tip: 'fence',
    bog: 4,
    wing2: 1,
    gy: 6.2,
    tail: 14.3,
    hs: 30.4,
    nose: 'a',
    wr: 2,
    dd: 1,
  },
  A359: {
    n: 'Airbus A350-900',
    L: 66.8,
    b: 64.75,
    D: 5.96,
    Dh: 6.09,
    yc: 5.4,
    cr: 13,
    ck: 8.2,
    ct: 2.3,
    sw: 34,
    kink: 0.33,
    wx: 0.325,
    dih: 6,
    eng: [{ y: 10.5, d: 3.55, l: 5.9 }],
    tip: 'curl',
    bog: 4,
    gy: 5.3,
    tail: 9.4,
    hs: 18.7,
    nose: 'x',
    wr: 2,
  },
  B744: {
    n: 'Boeing 747-400',
    L: 70.67,
    b: 64.4,
    D: 6.5,
    Dh: 6.9,
    yc: 5.6,
    cr: 14.5,
    ck: 9.5,
    ct: 4,
    sw: 40,
    kink: 0.38,
    wx: 0.27,
    dih: 7,
    eng: [
      { y: 11.7, d: 2.75, l: 5.4 },
      { y: 20.8, d: 2.75, l: 5.4 },
    ],
    tip: 'wl',
    bog: 4,
    wing2: 1,
    gy: 5.5,
    tail: 10.2,
    hs: 22.2,
    nose: 'b',
    wr: 2,
    hump: 0.34,
  },
  B763: {
    n: 'Boeing 767-300',
    L: 54.9,
    b: 47.6,
    D: 5.03,
    Dh: 5.41,
    yc: 4.7,
    cr: 9.8,
    ck: 6.6,
    ct: 2.3,
    sw: 34,
    kink: 0.34,
    wx: 0.32,
    dih: 6,
    eng: [{ y: 7.9, d: 2.75, l: 5.2 }],
    tip: 'blend',
    bog: 4,
    gy: 4.65,
    tail: 8.6,
    hs: 18.6,
    nose: 'b',
    wr: 2,
  },
  B77W: {
    n: 'Boeing 777-300ER',
    L: 73.86,
    b: 64.8,
    D: 6.2,
    Dh: 6.2,
    yc: 5.75,
    cr: 13.8,
    ck: 8.5,
    ct: 2.3,
    sw: 34,
    kink: 0.33,
    wx: 0.335,
    dih: 6,
    eng: [{ y: 9.9, d: 3.95, l: 6.6 }],
    tip: 'rake',
    bog: 6,
    gy: 5.5,
    tail: 10.2,
    hs: 21.5,
    nose: 'b',
    wr: 2,
  },
  B789: {
    n: 'Boeing 787-9',
    L: 62.8,
    b: 60.1,
    D: 5.77,
    Dh: 5.94,
    yc: 5.0,
    cr: 12.2,
    ck: 7.4,
    ct: 1.9,
    sw: 35,
    kink: 0.34,
    wx: 0.325,
    dih: 7,
    eng: [{ y: 9.9, d: 3.3, l: 5.4, chev: 1 }],
    tip: 'rake',
    bog: 4,
    gy: 4.9,
    tail: 9.2,
    hs: 19.8,
    nose: 'd',
    wr: 2,
  },
  B712: {
    n: 'Boeing 717',
    L: 37.8,
    b: 28.45,
    D: 3.34,
    Dh: 3.6,
    yc: 2.95,
    cr: 5.7,
    ck: 3.9,
    ct: 1.3,
    sw: 27,
    kink: 0.36,
    wx: 0.44,
    dih: 3,
    eng: [],
    re: { x: 0.7, y: 2.75, d: 1.75, l: 4.7, z: 0.55 },
    tip: '',
    bog: 2,
    gy: 2.44,
    tail: 4.9,
    hs: 11.2,
    T: 1,
    nose: 'b',
    wr: 1,
  },
  BCS3: {
    ...E2,
    n: 'Airbus A220-300',
    L: 38.7,
    b: 35.1,
    D: 3.5,
    Dh: 3.7,
    yc: 3.35,
    cr: 6.6,
    ck: 3.8,
    ct: 1.5,
    eng: [{ y: 5.6, d: 2.05, l: 3.5 }],
    tail: 6.1,
    hs: 12.2,
    gy: 3.35,
    wx: 0.36,
  },
  E190: { ...E2, n: 'Embraer E190', L: 36.24, b: 28.72 },
  E195: { ...E2, n: 'Embraer E195', L: 38.65, b: 28.72 },
  E290: { ...E2, n: 'Embraer E190-E2', L: 36.24, b: 33.7, eng: [{ y: 5, d: 2, l: 3.4 }], tip: 'rake' },
  E170: { ...E2, n: 'Embraer E170', L: 29.9, b: 26 },
  F100: {
    n: 'Fokker 100',
    L: 35.5,
    b: 28.1,
    D: 3.3,
    Dh: 3.3,
    yc: 2.85,
    cr: 5.6,
    ck: 3.8,
    ct: 1.3,
    sw: 21,
    kink: 0.36,
    wx: 0.43,
    dih: 3,
    eng: [],
    re: { x: 0.7, y: 2.7, d: 1.55, l: 4.6, z: 0.5 },
    tip: '',
    bog: 2,
    gy: 2.5,
    tail: 4.6,
    hs: 10,
    T: 1,
    nose: 'b',
    wr: 1,
  },
  DH8D: {
    ...TP,
    n: 'De Havilland Dash 8-400',
    L: 32.8,
    b: 28.4,
    yc: 2.75,
    eng: [{ y: 4.4, prop: 4.1, bl: 6, d: 1.25, l: 6 }],
    gy: 4.4,
    wx: 0.42,
  },
  DH8C: {
    ...TP,
    n: 'De Havilland Dash 8-300',
    L: 25.7,
    b: 27.4,
    yc: 2.5,
    eng: [{ y: 3.95, prop: 3.96, bl: 4, d: 1.1, l: 5 }],
    gy: 3.95,
  },
  DH8A: {
    ...TP,
    n: 'De Havilland Dash 8-100',
    L: 22.3,
    b: 25.9,
    yc: 2.5,
    eng: [{ y: 3.95, prop: 3.96, bl: 4, d: 1.1, l: 5 }],
    gy: 3.95,
  },
  AT76: {
    ...TP,
    n: 'ATR 72',
    L: 27.2,
    b: 27.05,
    D: 2.87,
    Dh: 2.87,
    yc: 2.2,
    eng: [{ y: 4.05, prop: 3.93, bl: 6, d: 1.05, l: 4.2 }],
    gy: 2.05,
  },
  SF34: {
    ...TP,
    n: 'Saab 340B',
    L: 19.7,
    b: 21.4,
    D: 2.31,
    Dh: 2.31,
    yc: 2.2,
    hi: 0,
    T: 0,
    dih: 7,
    eng: [{ y: 3.36, prop: 3.35, bl: 4, d: 1.05, l: 4.4 }],
    gy: 3.36,
    tail: 3.9,
    hs: 9.2,
    cr: 2.8,
    ct: 1.2,
    wx: 0.37,
  },
  C130: {
    ...TP,
    n: 'Lockheed C-130J',
    L: 34.4,
    b: 40.4,
    D: 4.3,
    Dh: 4.6,
    yc: 3.05,
    cr: 5,
    ck: 4.6,
    ct: 2.4,
    eng: [
      { y: 4.9, prop: 4.1, bl: 6, d: 1.2, l: 4 },
      { y: 10.2, prop: 4.1, bl: 6, d: 1.2, l: 4 },
    ],
    gy: 2.15,
    T: 0,
    tail: 7.4,
    hs: 16,
    wx: 0.36,
    bog: 2,
  },
  GLF6: {
    n: 'Gulfstream G650',
    L: 30.4,
    b: 30.36,
    D: 2.6,
    Dh: 2.65,
    yc: 2.35,
    cr: 6.2,
    ck: 3.8,
    ct: 1.3,
    sw: 36,
    kink: 0.3,
    wx: 0.42,
    dih: 3,
    eng: [],
    re: { x: 0.68, y: 2.15, d: 1.5, l: 4.4, z: 0.55 },
    tip: 'blend',
    bog: 2,
    gy: 2.2,
    tail: 4.3,
    hs: 10.7,
    T: 1,
    nose: 's',
    wr: 0.35,
  },
  C56X: {
    n: 'Business jet',
    L: 16.5,
    b: 17.2,
    D: 1.8,
    Dh: 1.8,
    yc: 1.65,
    cr: 2.9,
    ck: 2.1,
    ct: 0.9,
    sw: 14,
    kink: 0.3,
    wx: 0.43,
    dih: 4,
    eng: [],
    re: { x: 0.68, y: 1.45, d: 0.95, l: 2.6, z: 0.4 },
    tip: '',
    bog: 1,
    gy: 2.1,
    tail: 2.9,
    hs: 6.5,
    T: 1,
    nose: 's',
    wr: 0.35,
  },
  BE20: {
    n: 'Beechcraft King Air',
    L: 13.3,
    b: 16.6,
    D: 1.5,
    Dh: 1.55,
    yc: 1.75,
    cr: 2.2,
    ck: 2.1,
    ct: 0.95,
    sw: 4,
    kink: 0.3,
    wx: 0.32,
    dih: 6,
    eng: [{ y: 2.65, prop: 2.4, bl: 4, d: 0.8, l: 3 }],
    tip: '',
    bog: 1,
    gy: 2.65,
    tail: 2.4,
    hs: 5.6,
    T: 1,
    nose: 's',
    wr: 0.4,
  },
  PC12: {
    n: 'Pilatus PC-12',
    L: 14.4,
    b: 16.3,
    D: 1.6,
    Dh: 1.7,
    yc: 1.75,
    cr: 2.2,
    ck: 2,
    ct: 0.95,
    sw: 3,
    kink: 0.3,
    wx: 0.34,
    dih: 7,
    eng: [],
    np: { prop: 2.67, bl: 5 },
    tip: 'blend',
    bog: 1,
    gy: 2.26,
    tail: 2.6,
    hs: 5.2,
    T: 1,
    nose: 'p',
    wr: 0.4,
  },
  SW4: {
    n: 'Fairchild Metro 23',
    L: 18.1,
    b: 17.4,
    D: 1.68,
    Dh: 1.68,
    yc: 1.9,
    cr: 2.5,
    ck: 2.2,
    ct: 0.95,
    sw: 3,
    kink: 0.3,
    wx: 0.42,
    dih: 5,
    eng: [{ y: 2.3, prop: 2.69, bl: 4, d: 0.8, l: 3.3 }],
    tip: '',
    bog: 1,
    gy: 2.3,
    tail: 3.0,
    hs: 4.9,
    T: 0,
    nose: 's',
    wr: 0.5,
  },
  C208: {
    n: 'Cessna Caravan',
    L: 12.7,
    b: 15.9,
    D: 1.6,
    Dh: 1.75,
    yc: 1.75,
    cr: 2,
    ck: 2,
    ct: 1.2,
    sw: 1,
    kink: 0.5,
    wx: 0.29,
    dih: 3,
    hi: 1,
    strut: 1,
    eng: [],
    np: { prop: 2.6, bl: 3 },
    tip: '',
    bog: 1,
    gy: 1.7,
    fix: 1,
    tail: 2.6,
    hs: 6.2,
    nose: 'p',
    wr: 0.5,
  },
  C172: {
    n: 'Light aircraft',
    L: 8.28,
    b: 11,
    D: 1.1,
    Dh: 1.3,
    yc: 1.35,
    cr: 1.63,
    ck: 1.63,
    ct: 1.1,
    sw: 1,
    kink: 0.5,
    wx: 0.24,
    dih: 2,
    hi: 1,
    strut: 1,
    eng: [],
    np: { prop: 1.9, bl: 2 },
    tip: '',
    bog: 1,
    gy: 1.25,
    fix: 1,
    tail: 1.5,
    hs: 3.45,
    nose: 'p',
    wr: 0.3,
  },
};
Object.assign(TYPES, {
  A333: { ...TYPES.A332, n: 'Airbus A330-300', L: 63.7, wx: 0.345 },
  A339: {
    ...TYPES.A332,
    n: 'Airbus A330-900neo',
    L: 63.7,
    b: 64,
    wx: 0.345,
    tip: 'curl',
    eng: [{ y: 9.37, d: 3.5, l: 5.8 }],
  },
  A35K: { ...TYPES.A359, n: 'Airbus A350-1000', L: 73.8, bog: 6, wx: 0.34 },
  A343: {
    ...TYPES.A332,
    n: 'Airbus A340-300',
    L: 63.7,
    wx: 0.345,
    eng: [
      { y: 9.4, d: 2.35, l: 4.6 },
      { y: 19.3, d: 2.35, l: 4.6 },
    ],
  },
  B748: { ...TYPES.B744, n: 'Boeing 747-8', L: 76.3, b: 68.4, tip: 'rake', hump: 0.36 },
  B772: { ...TYPES.B77W, n: 'Boeing 777-200', L: 63.7, b: 60.9, wx: 0.325, tip: '' },
  B77L: { ...TYPES.B77W, n: 'Boeing 777-200LR/F', L: 63.7, wx: 0.325 },
  B788: { ...TYPES.B789, n: 'Boeing 787-8', L: 56.7, wx: 0.32 },
  B78X: { ...TYPES.B789, n: 'Boeing 787-10', L: 68.3, wx: 0.335 },
  B752: {
    ...TYPES.B738,
    n: 'Boeing 757-200',
    L: 47.3,
    b: 38.05,
    yc: 4.2,
    eng: [{ y: 6.5, d: 2.3, l: 4.6 }],
    bog: 4,
    tail: 7.6,
    hs: 15.2,
    tip: '',
  },
  BCS1: { ...TYPES.BCS3, n: 'Airbus A220-100', L: 35 },
});
const ALIAS = {
  A318: 'A319',
  A19N: 'A319',
  B736: 'B737',
  B37M: 'B38M',
  B3XM: 'B39M',
  B735: 'B733',
  A342: 'A343',
  A345: 'A343',
  A346: 'A343',
  A306: 'B763',
  A310: 'B763',
  A337: 'A332',
  B741: 'B744',
  B742: 'B744',
  B743: 'B744',
  B74S: 'B744',
  B762: 'B763',
  B764: 'B763',
  B773: 'B77W',
  B779: 'B77W',
  B778: 'B77W',
  B753: 'B752',
  E75L: 'E170',
  E75S: 'E170',
  E145: 'F100',
  E295: 'E290',
  E275: 'E290',
  F70: 'F100',
  MD11: 'A343',
  DH8B: 'DH8A',
  AT72: 'AT76',
  AT75: 'AT76',
  AT43: 'DH8C',
  AT45: 'DH8C',
  AT46: 'DH8C',
  SB20: 'SF34',
  C30J: 'C130',
  C17: 'C130',
  GLF4: 'GLF6',
  GLF5: 'GLF6',
  GLEX: 'GLF6',
  GL5T: 'GLF6',
  GL7T: 'GLF6',
  GA5C: 'GLF6',
  GA6C: 'GLF6',
  GA7C: 'GLF6',
  GA8C: 'GLF6',
  F900: 'GLF6',
  FA7X: 'GLF6',
  FA8X: 'GLF6',
  CL60: 'GLF6',
  CL30: 'C56X',
  CL35: 'C56X',
  E55P: 'C56X',
  E50P: 'C56X',
  C25A: 'C56X',
  C25B: 'C56X',
  C25C: 'C56X',
  C510: 'C56X',
  C525: 'C56X',
  C550: 'C56X',
  C560: 'C56X',
  C650: 'C56X',
  C680: 'C56X',
  C68A: 'C56X',
  C700: 'C56X',
  C750: 'C56X',
  LJ35: 'C56X',
  LJ45: 'C56X',
  LJ60: 'C56X',
  WW24: 'C56X',
  G150: 'C56X',
  G280: 'C56X',
  H25B: 'C56X',
  PC24: 'C56X',
  PRM1: 'C56X',
  HDJT: 'C56X',
  B350: 'BE20',
  BE9L: 'BE20',
  BE30: 'BE20',
  BE58: 'BE20',
  PA31: 'BE20',
  C441: 'BE20',
  B190: 'SW4',
  E120: 'SF34',
  JS41: 'SW4',
  D328: 'SF34',
  PC6T: 'C208',
  GA8: 'C208',
  P750: 'C208',
  C182: 'C172',
  C206: 'C172',
  C210: 'C172',
  TBM9: 'PC12',
  TBM8: 'PC12',
  M600: 'PC12',
};
const HELI =
  /^(H\d|EC|AS\d|A109|A139|A119|A169|AW|B06|B40|B41|B42|B47|B50|BK11|R22|R44|R66|S76|S92|NH90|TIGR|UH|H60|MH|EXPL|G2CA|EN|HU)/;
export function resolveType(t, cat) {
  t = (t || '').toUpperCase();
  if (TYPES[t]) return [t, true];
  if (ALIAS[t])
    return [ALIAS[t], TYPES[ALIAS[t]] && !/^(C56X|GLF6|BE20|C172|C208|SW4)$/.test(ALIAS[t]) ? 'near' : 'near'];
  if (HELI.test(t) || cat === 'A7') return ['HELI', t ? 'near' : false];
  const byCat = { A1: 'C172', A2: 'C56X', A3: 'B738', A4: 'B752', A5: 'B77W', A6: 'C56X', B1: 'C172' };
  return [byCat[cat] || (t ? 'C172' : 'B738'), false];
}
const lerp = (a, b, t) => a + (b - a) * t,
  D2R = Math.PI / 180;
// ---- fuselage surface: returns [x right, y up, z aft-from-nose] for station s (m from nose) and angle a (0 top .. PI bottom, sign = side)
export function fuse(T) {
  const { L, D, Dh } = T,
    k = T.nose,
    Ln = D * ({ a: 1.45, b: 1.55, c: 1.5, d: 1.75, x: 1.5, s: 2.1, p: 1.7 }[k] || 1.5),
    Lt = Math.min(L * 0.42, D * (T.T && T.L < 20 ? 3.0 : 3.55)),
    yn = -Dh * ({ a: 0.13, b: 0.15, d: 0.11, x: 0.12, s: 0.16, p: 0.02, c: 0.1 }[k] || 0.12),
    R = Dh / 2;
  return (s) => {
    let hw = D / 2,
      top = R,
      bot = -R;
    if (s < Ln) {
      const t = Math.max(0, s / Ln),
        q = 1 - t;
      hw = (D / 2) * Math.pow(1 - Math.pow(q, 2.15), 0.58);
      bot = yn + (-R - yn) * Math.pow(1 - Math.pow(q, 2.3), 0.56);
      const f = Math.pow(1 - Math.pow(q, 1.75), k === 'd' ? 0.74 : 0.82);
      const wd =
        k === 'd' || k === 'x' ? 0 : 0.055 * Math.sin(Math.min(1, Math.max(0, (t - 0.12) / 0.5)) * Math.PI);
      top = yn + (R - yn) * Math.max(0, f - wd);
    } else if (s > L - Lt) {
      const u = Math.min(1, (s - (L - Lt)) / Lt);
      top = R * (1 - 0.2 * u * u);
      bot = -R + R * 1.62 * Math.pow(u, 1.55);
      hw = (D / 2) * (1 - 0.93 * Math.pow(u, 1.75));
      bot = Math.min(bot, top - 0.08 * D);
    }
    if (T.hump && s < L * T.hump + 9) {
      const u =
        s < Ln * 1.0
          ? Math.pow(Math.min(1, Math.max(0, s - 2.2) / (Ln * 0.72)), 0.8)
          : s < L * T.hump
            ? 1
            : 1 - (s - L * T.hump) / 9;
      top += 1.75 * Math.sin((Math.max(0, Math.min(1, u)) * Math.PI) / 2) ** 1.3;
    }
    return [hw, (top + bot) / 2, (top - bot) / 2];
  };
}
const NA = 40;
const ringA = (i) => (i / NA) * Math.PI * 2;
function grid(rows, cols, f, wrap) {
  const P = new Float32Array(rows * cols * 3),
    U = new Float32Array(rows * cols * 2),
    I = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const [x, y, z, u, v] = f(r, c),
        k = r * cols + c;
      P[k * 3] = x;
      P[k * 3 + 1] = y;
      P[k * 3 + 2] = z;
      U[k * 2] = u;
      U[k * 2 + 1] = v;
      if (r && c) {
        const a = k - cols - 1,
          b = k - cols,
          d = k - 1;
        I.push(a, d, b, b, d, k);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  if (wrap) {
    const n = g.attributes.normal;
    for (let r = 0; r < rows; r++) {
      const a = r * cols,
        b = a + cols - 1;
      const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      n.setXYZ(a, v.x, v.y, v.z);
      n.setXYZ(b, v.x, v.y, v.z);
    }
  }
  return g;
}
export function merge(list) {
  let nv = 0,
    ni = 0;
  for (const g of list) {
    nv += g.attributes.position.count;
    ni += g.index.count;
  }
  const P = new Float32Array(nv * 3),
    N = new Float32Array(nv * 3),
    U = new Float32Array(nv * 2),
    I = new (nv > 65535 ? Uint32Array : Uint16Array)(ni);
  let v = 0,
    i = 0;
  for (const g of list) {
    P.set(g.attributes.position.array, v * 3);
    N.set(g.attributes.normal.array, v * 3);
    U.set(g.attributes.uv.array, v * 2);
    const x = g.index.array;
    for (let k = 0; k < x.length; k++) I[i + k] = x[k] + v;
    v += g.attributes.position.count;
    i += x.length;
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.BufferAttribute(P, 3));
  o.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  o.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  o.setIndex(new THREE.BufferAttribute(I, 1));
  o.computeBoundingSphere();
  return o;
}
const AF = (() => {
  const p = [],
    n = 12;
  for (let i = n; i >= 0; i--) {
    const x = 0.5 - 0.5 * Math.cos((i / n) * Math.PI);
    p.push([x, 1]);
  }
  for (let i = 1; i <= n; i++) {
    const x = 0.5 - 0.5 * Math.cos((i / n) * Math.PI);
    p.push([x, -1]);
  }
  return p;
})();
const thick = (x) => 5 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
// loft an aerofoil through stations {p:[x,y,z] leading edge, c chord, t thickness ratio, n:[x,y] thickness direction}
function foil(st, camber = 0.015) {
  const g = grid(st.length, AF.length, (r, c) => {
    const s = st[r],
      [x, sd] = AF[c],
      th = thick(x) * s.t * s.c * sd + camber * s.c * 4 * x * (1 - x) * (s.cam ?? 1);
    return [
      s.p[0] + s.n[0] * th,
      s.p[1] + s.n[1] * th,
      s.p[2] + x * s.c * Math.cos(s.tw || 0) - 0,
      r / (st.length - 1),
      sd > 0 ? x * 0.5 : 1 - x * 0.5,
    ];
  });
  return g;
}
const flip = (g) => {
  const p = g.attributes.position,
    n = g.attributes.normal,
    i = g.index.array;
  for (let k = 0; k < p.count; k++) {
    p.setX(k, -p.getX(k));
    n.setX(k, -n.getX(k));
  }
  for (let k = 0; k < i.length; k += 3) {
    const t = i[k + 1];
    i[k + 1] = i[k + 2];
    i[k + 2] = t;
  }
  return g;
};
// give the two faces of a fin their own halves of the texture (left face 0 to .5, right face .5 to 1), so artwork never folds over an edge
const twoSided = (g) => {
  const q = g.toNonIndexed(),
    p = q.attributes.position,
    u = q.attributes.uv;
  for (let i = 0; i < p.count; i += 3) {
    const s = p.getX(i) + p.getX(i + 1) + p.getX(i + 2) > 0 ? 0.5 : 0;
    for (let k = i; k < i + 3; k++) u.setX(k, s + Math.min(0.998, Math.max(0.002, u.getX(k))) * 0.5);
  }
  return q;
};
const orient = (g, out) => {
  // make triangle winding agree with an outward direction test
  const p = g.attributes.position,
    i = g.index.array,
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  let s = 0;
  for (let k = 0; k < i.length; k += 3 * Math.max(1, Math.floor(i.length / 900))) {
    a.fromBufferAttribute(p, i[k]);
    b.fromBufferAttribute(p, i[k + 1]);
    c.fromBufferAttribute(p, i[k + 2]);
    const o = out(a.clone().add(b).add(c).divideScalar(3));
    b.sub(a);
    c.sub(a);
    s += Math.sign(b.cross(c).dot(o));
  }
  if (s < 0) {
    for (let k = 0; k < i.length; k += 3) {
      const t = i[k + 1];
      i[k + 1] = i[k + 2];
      i[k + 2] = t;
    }
    const n = g.attributes.normal;
    for (let k = 0; k < n.count; k++) n.setXYZ(k, -n.getX(k), -n.getY(k), -n.getZ(k));
  }
  return g;
};
const lathe = (pr, seg, m) => {
  const g = grid(
    pr.length,
    seg + 1,
    (r, c) => {
      const a = (c / seg) * Math.PI * 2;
      return [Math.cos(a) * pr[r][1], Math.sin(a) * pr[r][1], pr[r][0], c / seg, r / (pr.length - 1)];
    },
    true,
  );
  if (m) g.applyMatrix4(m);
  return g;
};
const cache = new Map();
export function airframe(key, lo = false) {
  const ck = key + (lo ? '-' : '');
  if (cache.has(ck)) return cache.get(ck);
  const T = TYPES[key],
    { L, D, Dh } = T,
    F = fuse(T),
    z0 = -L / 2,
    yc = T.yc;
  const G = {
    T,
    body: null,
    wing: null,
    fin: null,
    nac: null,
    dark: null,
    fans: [],
    props: [],
    flaps: [],
    gear: [],
    lights: [],
  };
  // fuselage
  const st = [];
  const ns = lo ? 10 : 26,
    nt = lo ? 8 : 18,
    Ln = D * 1.7,
    Lt = Math.min(L * 0.42, D * 3.6);
  for (let i = 0; i <= ns; i++) st.push(Ln * Math.pow(i / ns, 1.9));
  if (T.hump) for (let i = 1; i < 14; i++) st.push(Ln + ((L * T.hump + 9 - Ln) * i) / 13);
  const c0 = st[st.length - 1];
  for (let i = 1; i <= 4; i++) st.push(lerp(c0, L - Lt, i / 4));
  for (let i = 1; i <= nt; i++) st.push(L - Lt + (Lt * i) / nt);
  st[0] = 0.001;
  const na = lo ? 14 : NA;
  G.body = orient(
    grid(
      st.length,
      na + 1,
      (r, c) => {
        const s = st[r],
          [hw, cy, ry] = F(s),
          a = (c / na) * Math.PI * 2;
        return [Math.sin(a) * hw, yc + cy + Math.cos(a) * ry, z0 + s, s / L, 1 - c / na];
      },
      true,
    ),
    (p) => new THREE.Vector3(p.x, p.y - yc, 0),
  );
  G.surf = (s, a, o = 0) => {
    const [hw, cy, ry] = F(s);
    return [Math.sin(a) * (hw + o), yc + cy + Math.cos(a) * (ry + o), z0 + s];
  };
  // wing
  const W = [],
    half = T.b / 2,
    sw = Math.tan(T.sw * D2R),
    dih = Math.tan(T.dih * D2R),
    wy = T.hi ? yc + Dh * 0.47 : yc - Dh * 0.29,
    wz = z0 + T.wx * L,
    ty =
      half *
      (T.tip === 'rake' ? 0.9 : T.tip === 'curl' ? 0.955 : T.tip === 'blend' || T.tip === 'shark' ? 0.965 : 0.99),
    kk = T.kink * half;
  const stn = (y, ex = {}) => {
    const c = y < kk ? lerp(T.cr, T.ck, y / kk) : lerp(T.ck, T.ct, (y - kk) / (ty - kk));
    return {
      p: [y, wy + y * dih + (T.wr === 2 ? 0.0 : 0) + (y / half) ** 2 * half * (T.L > 50 ? 0.018 : 0), wz + y * sw],
      c,
      t: lerp(0.135, 0.1, y / half),
      n: [0, 1],
      ...ex,
    };
  };
  for (const f of lo ? [0, 0.36, 1] : [0, 0.12, 0.24, 0.36, 0.5, 0.65, 0.82, 1])
    W.push(stn(f < 0.36 ? (f / 0.36) * kk : kk + ((f - 0.36) / 0.64) * (ty - kk)));
  const e = W[W.length - 1],
    [ex, ey, ez] = e.p,
    c = e.c;
  const tip = (a) =>
    a.forEach(([dx, dy, dz, k, nx, ny]) =>
      W.push({ p: [ex + dx, ey + dy, ez + dz], c: c * k, t: 0.09, n: [nx, ny] }),
    );
  const h = T.b;
  if (T.tip === 'shark')
    tip([
      [0.35, 0.12, 0.3, 0.92, -0.35, 0.94],
      [0.62, 0.5, 0.62, 0.82, -0.8, 0.6],
      [0.8, 1.3, 1.2, 0.62, -0.98, 0.2],
      [0.92, 2.35, 2.0, 0.36, -1, 0.08],
    ]);
  else if (T.tip === 'blend' || T.tip === 'split')
    tip([
      [0.35, 0.1, 0.3, 0.95, -0.3, 0.95],
      [0.65, 0.45, 0.62, 0.85, -0.75, 0.66],
      [0.82, 1.1, 1.1, 0.66, -0.97, 0.25],
      [1.0, h * 0.062, 1.95, 0.34, -0.99, 0.14],
    ]);
  else if (T.tip === 'rake')
    tip([
      [half * 0.035, half * 0.012, half * 0.045, 0.72, 0, 1],
      [half * 0.07, half * 0.028, half * 0.105, 0.42, 0, 1],
      [half * 0.099, half * 0.045, half * 0.165, 0.12, 0, 1],
    ]);
  else if (T.tip === 'curl')
    tip([
      [0.5, 0.2, 0.5, 0.85, -0.3, 0.95],
      [0.95, 0.75, 1.2, 0.62, -0.6, 0.8],
      [1.25, 1.5, 2.1, 0.38, -0.85, 0.5],
      [1.38, 2.15, 2.95, 0.14, -0.95, 0.3],
    ]);
  else if (T.tip === 'wl')
    tip([
      [0.12, 0.1, 0.2, 0.9, -0.6, 0.8],
      [0.3, 0.7, 0.9, 0.68, -0.97, 0.25],
      [0.62, 2.5, 2.4, 0.34, -0.98, 0.18],
    ]);
  else if (T.tip === 'fence') tip([[0.1, 0, 0.2, 0.8, 0, 1]]);
  const wingR = orient(foil(W), (p) => new THREE.Vector3(0, p.y - (wy + Math.abs(p.x) * dih), 0)),
    parts = [wingR, flip(wingR.clone())];
  const extra = new Geo(),
    dark = new Geo();
  if (T.tip === 'fence' || T.tip === 'split')
    for (const s of [-1, 1]) {
      const f = foil(
        T.tip === 'fence'
          ? [
              { p: [ex, ey - 1.05, ez + 1.6], c: 1.6, t: 0.07, n: [1, 0] },
              { p: [ex, ey, ez + 0.3], c: 3.4, t: 0.07, n: [1, 0] },
              { p: [ex, ey + 1.15, ez + 1.7], c: 1.5, t: 0.07, n: [1, 0] },
            ]
          : [
              { p: [ex + 0.1, ey, ez + 0.3], c: c * 0.8, t: 0.08, n: [0.8, 0.6] },
              { p: [ex + 0.75, ey - 0.95, ez + 1.5], c: c * 0.3, t: 0.08, n: [0.9, 0.4] },
            ],
        0,
      );
      if (s < 0) flip(f);
      parts.push(f);
    }
  // horizontal stabiliser & fin
  const fz = z0 + L - (T.T ? D * 1.55 : D * 1.85) - (T.tail > 9 ? 1.6 : 0.4),
    fr = T.tail * (T.T ? 0.98 : 1.02),
    ft = T.tail * (T.T ? 0.62 : 0.36),
    fsw = Math.tan((T.L > 25 ? 40 : 34) * D2R),
    fy = yc + Dh * 0.36;
  const fin = [
    { y: 0, c: fr * 1.12, x: 0 },
    { y: 0.12, c: fr, x: 0 },
    { y: 0.5, c: lerp(fr, ft, 0.5), x: 0 },
    { y: 1, c: ft, x: 0 },
  ].map((q) => ({
    p: [0, fy + q.y * T.tail, fz + q.y * T.tail * fsw - (q.y === 0 ? fr * 0.12 : 0)],
    c: q.c,
    t: 0.095,
    n: [1, 0],
    cam: 0,
  }));
  G.fin = foil(fin, 0);
  {
    const u = G.fin.attributes.uv,
      p = G.fin.attributes.position;
    const zA = fz - fr * 0.2,
      zB = fz + T.tail * fsw + ft;
    for (let i = 0; i < u.count; i++) u.setXY(i, (p.getZ(i) - zA) / (zB - zA), (p.getY(i) - fy) / T.tail);
    const W = zB - zA;
    G.finBox = [
      W,
      T.tail,
      (fz - zA) / W,
      (fz + T.tail * fsw - zA) / W,
      (fz + fr - zA) / W,
      (fz + T.tail * fsw + ft - zA) / W,
    ];
    orient(G.fin, (p2) => new THREE.Vector3(p2.x, 0, 0));
    G.fin = twoSided(G.fin);
  }
  const hy = T.T ? fy + T.tail - 0.15 : yc + Dh * 0.2,
    hz = T.T ? fz + T.tail * fsw - 0.1 : z0 + L - D * 1.35 - (T.L > 50 ? 2 : 0.2),
    hh = T.hs / 2,
    hc = hh * 0.56,
    hr = orient(
      foil(
        [
          { p: [0, hy, hz - (T.T ? 0 : 0.3)], c: hc * 1.05, t: 0.1, n: [0, 1] },
          {
            p: [hh, hy + (T.T ? 0 : hh * 0.09), hz + hh * Math.tan((T.L > 30 ? 35 : 22) * D2R)],
            c: hc * 0.38,
            t: 0.09,
            n: [0, 1],
          },
        ],
        0,
      ),
      (p) => new THREE.Vector3(0, p.y - (hy + (T.T ? 0 : Math.abs(p.x) * 0.09)), 0),
    );
  parts.push(hr, flip(hr.clone()));
  // belly fairing
  if (!T.hi && T.L > 25) {
    const bl = T.cr * 1.75,
      bz = wz - T.cr * 0.3;
    parts.push(
      orient(
        grid(13, 19, (r, k) => {
          const t = r / 12,
            a = (k / 18 - 0.5) * Math.PI * 1.15,
            sc = Math.sin(Math.PI * Math.min(1, Math.max(0.0, t))) ** 0.38;
          return [
            Math.sin(a) * D * 0.53 * (0.2 + 0.8 * sc),
            yc - Dh * 0.1 - Math.cos(a) * Dh * (0.32 + 0.115 * sc),
            bz + t * bl,
            t,
            k / 18,
          ];
        }),
        (p) => new THREE.Vector3(p.x * 0.3, p.y - yc, 0),
      ),
    );
  }
  // engines
  const nac = [],
    met = [];
  const yAt = (y) => wy + y * dih + (y / half) ** 2 * half * (T.L > 50 ? 0.018 : 0),
    zLE = (y) => wz + y * sw;
  const turbofan = (x, y, z, d, l, pyl) => {
    const R = d / 2,
      m = new THREE.Matrix4().makeTranslation(x, y, z),
      sg = lo ? 12 : 28;
    nac.push(
      orient(
        lathe(
          [
            [0.12 * d, R * 0.8],
            [0.03 * d, R * 0.83],
            [0, R * 0.87],
            [0.03 * d, R * 0.92],
            [0.12 * d, R * 0.97],
            [0.35 * l, R * 1.03],
            [0.62 * l, R * 0.98],
            [0.8 * l, R * 0.84],
            [0.815 * l, R * 0.8],
          ],
          sg,
          m,
        ),
        (p) => new THREE.Vector3(p.x - x, p.y - y, -0.01),
      ),
    );
    if (lo) return;
    met.push(
      orient(
        lathe(
          [
            [0.03 * d, R * 0.83],
            [0, R * 0.87],
            [0.03 * d, R * 0.92],
          ].map((q) => [q[0] - 0.006, q[1] * 1.004]),
          sg,
          m,
        ),
        (p) => new THREE.Vector3(0, 0, -1),
      ),
    );
    dark.v;
    const du = lathe(
      [
        [0.12 * d, R * 0.8],
        [0.45 * d, R * 0.76],
        [0.46 * d, 0.01],
      ],
      sg,
      m,
    );
    G.duct = G.duct || [];
    G.duct.push(du);
    met.push(
      orient(
        lathe(
          [
            [0.78 * l, R * 0.72],
            [0.9 * l, R * 0.58],
            [1.02 * l, R * 0.46],
            [1.02 * l, R * 0.32],
            [1.22 * l, 0.02],
          ],
          sg,
          m,
        ),
        (p) => new THREE.Vector3(p.x - x, p.y - y, 0),
      ),
    );
    G.duct.push(
      lathe(
        [
          [0.8 * l, R * 0.82],
          [0.79 * l, R * 0.5],
        ],
        sg,
        m,
      ),
    );
    G.fans.push([x, y, z + 0.3 * d, R * 0.77]);
    if (pyl) {
      const pg = new Geo(),
        hx = 0.16 * Math.min(1.6, d / 2),
        y1 = pyl[1],
        za = z + 0.22 * l,
        zb = z + l * 1.25;
      const V = (a, b, c2, d2, n) => pg.quad(a, b, c2, d2, n);
      for (const s of [-1, 1]) {
        const A = [x + hx * s, y + R * 0.9, za],
          B = [x + hx * s, y + R * 0.55, zb - 0.3],
          C = [x + hx * s, y1, zb + 0.6],
          E = [x + hx * s, y1 + 0.05, z + l * 0.62 + 0.8];
        s > 0 ? V(B, A, E, C, [1, 0, 0]) : V(A, B, C, E, [-1, 0, 0]);
      }
      V(
        [x - hx, y + R * 0.9, za],
        [x + hx, y + R * 0.9, za],
        [x + hx, y1 + 0.05, z + l * 0.62 + 0.8],
        [x - hx, y1 + 0.05, z + l * 0.62 + 0.8],
        [0, 0.7, -0.7],
      );
      parts.push(pg.build());
    }
  };
  for (const en of T.eng)
    for (const s of [-1, 1]) {
      const x = en.y * s;
      if (!en.prop) {
        const y = yAt(en.y) - en.d * 0.5 - (T.L > 50 ? 0.55 : 0.28),
          z = zLE(en.y) - en.l * 0.82;
        turbofan(x, Math.max(y, en.d * 0.5 + 0.42), z, en.d, en.l, [0, yAt(en.y) - 0.05]);
      } else {
        const y = yAt(en.y) + (T.hi ? -0.32 : 0.0),
          z = zLE(en.y) - en.l * 0.42,
          R = en.d / 2,
          m = new THREE.Matrix4().makeTranslation(x, y, z).scale(new THREE.Vector3(0.82, 1.12, 1));
        nac.push(
          orient(
            lathe(
              [
                [0, R * 0.35],
                [0.12, R * 0.62],
                [en.l * 0.12, R * 0.9],
                [en.l * 0.3, R],
                [en.l * 0.65, R * 0.9],
                [en.l, R * 0.12],
              ],
              lo ? 10 : 22,
              m,
            ),
            (p) => new THREE.Vector3(p.x - x, p.y - y, 0),
          ),
        );
        G.props.push([x, y, z - 0.12, en.prop / 2, en.bl]);
      }
    }
  if (T.re)
    for (const s of [-1, 1])
      (turbofan(T.re.y * s, yc + T.re.z, z0 + T.re.x * L - T.re.l * 0.3, T.re.d, T.re.l, null),
        extra.box(
          T.re.y * s * 0.72,
          yc + T.re.z,
          z0 + T.re.x * L + T.re.l * 0.2,
          T.re.y * 0.5,
          0.22,
          T.re.l * 0.55,
        ));
  if (T.np) G.props.push([0, yc - Dh * 0.02, z0 - 0.12, T.np.prop / 2, T.np.bl]);
  if (T.strut)
    for (const s of [-1, 1]) {
      const a = [D * 0.45 * s, yc - Dh * 0.35, wz + 0.7],
        b = [half * 0.5 * s, yAt(half * 0.5) - 0.05, wz + 0.75],
        g2 = new THREE.CylinderGeometry(0.05, 0.05, 1, 8);
      const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
        len = v.length();
      g2.scale(1, len, 2);
      g2.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()));
      g2.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      parts.push(g2);
    }
  // flap-track fairings
  if (!lo && T.L > 25 && !T.hi)
    for (const f of T.L > 50 ? [0.3, 0.42, 0.56, 0.7] : [0.32, 0.48, 0.64])
      for (const s of [-1, 1]) {
        const y = f * half,
          q = stn(y),
          m = new THREE.Matrix4()
            .makeTranslation(y * s, yAt(y) - q.c * 0.035 - 0.1, zLE(y) + q.c * 0.55)
            .scale(new THREE.Vector3(0.55, 0.9, 1)),
          l = q.c * 0.62;
        parts.push(
          orient(
            lathe(
              [
                [0, 0.01],
                [l * 0.2, 0.2 * (T.L > 50 ? 1.5 : 1)],
                [l * 0.55, 0.22 * (T.L > 50 ? 1.5 : 1)],
                [l, 0.02],
              ],
              10,
              m,
            ),
            (p) => new THREE.Vector3(p.x - y * s, p.y - yAt(y), 0),
          ),
        );
      }
  if (!extra.empty) parts.push(extra.build());
  G.wing = merge(parts);
  if (nac.length) G.nac = merge(nac);
  if (met.length) G.metal = merge(met);
  if (G.duct) G.duct = merge(G.duct);
  if (!lo) {
    // flaps and slats
    // One panel each side of the bend in the trailing edge. Each hinges along its own swept front edge, and slides back until that edge sits just under the back of the wing.
    const y0 = Math.max(D * 0.52, half * 0.11),
      y1 = half * 0.7,
      ym = (kk + y1) / 2,
      cuts = kk > y0 + 1 && kk < y1 - 1 ? (L > 50 ? [y0, kk, ym, y1] : [y0, kk, y1]) : [y0, y1];
    for (const s of [-1, 1])
      for (let q = 0; q < cuts.length - 1; q++) {
        const a = cuts[q] + (q ? 0.05 : 0),
          b = cuts[q + 1],
          r = [],
          edge = (y) => {
            const w = stn(y);
            return new THREE.Vector3(y * s, yAt(y) - 0.012 * w.c, zLE(y) + w.c * 0.75);
          };
        for (let i = 0; i <= 3; i++) {
          const y = lerp(a, b, i / 3),
            w = stn(y);
          r.push({ p: [y, yAt(y) - 0.012 * w.c, zLE(y) + w.c * 0.75], c: w.c * 0.25, t: 0.1, n: [0, 1] });
        }
        const g = orient(foil(r, 0), (p) => new THREE.Vector3(0, p.y - yAt(Math.abs(p.x)) + 0.012 * T.ck, 0));
        if (s < 0) flip(g);
        const A = edge(a),
          B = edge(b),
          hinge = B.clone().sub(A).multiplyScalar(s).normalize(),
          cm = stn((a + b) / 2).c;
        g.translate(-A.x, -A.y, -A.z);
        G.flaps.push([g, [A.x, A.y, A.z], hinge, cm * 0.2, cm * 0.028]);
      }
    // gear
    const wheelR = T.L > 50 ? 0.68 : T.L > 25 ? 0.55 : T.L > 16 ? 0.42 : 0.26,
      tyre = (g, x, y, z, r, w) => {
        const c2 = new THREE.CylinderGeometry(r, r, w, 20);
        c2.rotateZ(Math.PI / 2);
        c2.translate(x, y, z);
        g.push(c2);
      };
    const mkGear = (x, y0, z, wheels, wr, side) => {
      const tg = [],
        sg = [],
        hg = [];
      for (const [dx, dz] of wheels) {
        tyre(tg, dx, wr, dz, wr, wr * 0.62);
        const hb = new THREE.CylinderGeometry(wr * 0.52, wr * 0.52, wr * 0.66, 14);
        hb.rotateZ(Math.PI / 2);
        hb.translate(dx, wr, dz);
        hg.push(hb);
      }
      const len = y0 - wr;
      const cy = new THREE.CylinderGeometry(wr * 0.28, wr * 0.2, len, 10);
      cy.translate(0, wr + len / 2, 0);
      sg.push(cy);
      const zs = wheels.map((w) => w[1]),
        xs = wheels.map((w) => w[0]);
      if (Math.max(...zs) - Math.min(...zs) > 0.2) {
        const bm = new THREE.BoxGeometry(wr * 0.32, wr * 0.32, Math.max(...zs) - Math.min(...zs));
        bm.translate(0, wr, 0);
        sg.push(bm);
      }
      for (const dz of new Set(zs)) {
        const ax = new THREE.BoxGeometry(Math.max(...xs) - Math.min(...xs) + 0.1, wr * 0.2, wr * 0.2);
        ax.translate(0, wr, dz);
        sg.push(ax);
      }
      const br = new THREE.CylinderGeometry(wr * 0.12, wr * 0.12, len * 0.9, 8);
      br.rotateX(0.55);
      br.translate(0, wr + len * 0.55, len * 0.2);
      sg.push(br);
      if (!T.fix) {
        const dr = new THREE.BoxGeometry(0.05, len * 0.62, wr * 2);
        dr.translate(side ? side * wr * 1.1 : wr * 1.0, wr * 1.6 + len * 0.4, 0);
        hg.push(dr);
      }
      G.gear.push({ x, y: y0, z, side, tyre: merge(tg), strut: merge([...sg, ...hg]) });
    };
    const nwz = z0 + (T.np ? L * 0.16 : Math.min(D * 1.25, L * 0.13)),
      nw = wheelR * 0.72,
      sp = nw * 0.55;
    mkGear(
      0,
      yc - Dh * 0.36,
      nwz,
      T.L > 16
        ? [
            [-sp, 0],
            [sp, 0],
          ]
        : [[0, 0]],
      nw,
      0,
    );
    G.noseGear = nwz;
    const mz = wz + T.gy * sw + T.cr * (T.hi ? 0.55 : 0.66),
      sx = wheelR * 0.75,
      bx = wheelR * 1.12,
      ws =
        T.bog === 6
          ? [
              [-sx, -bx * 1.9],
              [sx, -bx * 1.9],
              [-sx, 0],
              [sx, 0],
              [-sx, bx * 1.9],
              [sx, bx * 1.9],
            ]
          : T.bog === 4
            ? [
                [-sx, -bx],
                [sx, -bx],
                [-sx, bx],
                [sx, bx],
              ]
            : T.bog === 2
              ? [
                  [-sx, 0],
                  [sx, 0],
                ]
              : [[0, 0]];
    for (const s of [-1, 1]) {
      mkGear(
        T.gy * s,
        T.hi ? (T.eng.length ? yAt(T.gy) - 0.8 : yc - Dh * 0.3) : wy + T.gy * dih - 0.1,
        mz,
        ws,
        wheelR,
        -s,
      );
      if (T.wing2) mkGear(1.95 * s, yc - Dh * 0.32, mz + 3.4, ws, wheelR, -s);
    }
    G.mainGear = mz;
  }
  // light positions: [x,y,z,kind] kinds: 0 red nav 1 green nav 2 white tail 3 beacon 4 strobe 5 landing 6 taxi/nose 7 logo
  const tx = W[W.length - 1].p;
  G.lights.push(
    [-ex - 0.1, ey + 0.05, ez + 0.4, 0],
    [ex + 0.1, ey + 0.05, ez + 0.4, 1],
    [0, yc + Dh * 0.3, z0 + L + 0.05, 2],
    [0, yc + Dh * 0.5 + (T.hump ? 0.1 : 0.12), z0 + L * 0.42, 3],
    [0, yc - Dh * 0.56, z0 + L * 0.45, 3],
    [-ex - 0.12, ey + 0.08, ez + c * 0.7, 4],
    [ex + 0.12, ey + 0.08, ez + c * 0.7, 4],
    [0, yc + Dh * 0.32, z0 + L + 0.1, 4],
    [-D * 0.62, wy + 0.1, wz + D * 0.3 * sw - 0.05, 5],
    [D * 0.62, wy + 0.1, wz + D * 0.3 * sw - 0.05, 5],
    [0, yc - Dh * 0.36 - 0.8, (G.noseGear ?? z0 + 3) - 0.25, 6],
  );
  cache.set(ck, G);
  return G;
}
