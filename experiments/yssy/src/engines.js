// Aircraft engine sound. A shared turbofan loop adds texture to the procedural layers.
//   roar    turbulent exhaust: low, tearing, loudest about 40 degrees off the tail, rises very steeply with thrust
//   buzz    shock waves off the fan tips at high power: a growl at multiples of shaft speed, heard ahead of the wing
//   fan     blade-passing tone (blades x shaft speed) inside a band of noise, plus a high core whine at idle
//   prop    a pulse train at blade-passing rate; two slightly unequal propellers give the slow beat
//   air     wind over flaps and landing gear, which dominates on approach
// A copy delayed by the ground-reflected path gives the sweeping whoosh of a fly-past.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  sm = (a, b, v) => {
    v = clamp((v - a) / (b - a), 0, 1);
    return v * v * (3 - 2 * v);
  },
  TAU = Math.PI * 2;
export const SOUND_C = 343;

// n: shaft revolutions per second at full power, b: blades, d: fan diameter in metres
const J = (n, b, d) => ({ k: 'jet', n, b, d }),
  P = (n, b, k = 'prop') => ({ k, n, b, d: 1 });
const SPEC = {
  B733: J(86, 38, 1.52),
  B737: J(86.3, 24, 1.55),
  B738: J(86.3, 24, 1.55),
  B739: J(86.3, 24, 1.55),
  B38M: J(76, 18, 1.76),
  B39M: J(76, 18, 1.76),
  A319: J(83, 36, 1.73),
  A320: J(83, 36, 1.73),
  A321: J(83, 36, 1.73),
  A20N: J(65, 18, 1.98),
  A21N: J(65, 18, 1.98),
  A332: J(65, 26, 2.47),
  A333: J(65, 26, 2.47),
  A339: J(45, 20, 2.85),
  A343: J(83, 36, 1.83),
  A388: J(48.3, 24, 2.95),
  A359: J(45, 22, 3),
  A35K: J(45, 22, 3),
  B744: J(57, 38, 2.36),
  B748: J(42.7, 18, 2.66),
  B763: J(57, 38, 2.36),
  B772: J(39, 22, 3.1),
  B77W: J(39, 22, 3.25),
  B788: J(44.7, 18, 2.82),
  B789: J(44.7, 20, 2.85),
  B78X: J(44.7, 18, 2.82),
  B712: J(103, 24, 1.47),
  BCS1: J(57, 18, 1.85),
  BCS3: J(57, 18, 1.85),
  E170: J(123, 28, 1.17),
  E190: J(99, 24, 1.35),
  E195: J(99, 24, 1.35),
  E290: J(57, 18, 1.85),
  E295: J(57, 18, 1.85),
  F100: J(135, 22, 1.12),
  GLF6: J(116, 24, 1.28),
  F18: J(222, 30, 0.8), // GE F414
  DH8D: P(17, 6),
  DH8C: P(20, 4),
  DH8B: P(20, 4),
  SF34: P(23, 4),
  AT76: P(20, 6),
  AT75: P(20, 6),
  BE20: P(33.3, 4),
  SW4: P(26.5, 4),
  C130: P(17, 6),
  PC12: P(28.3, 5),
  C208: P(31.7, 3),
  C172: P(40, 2, 'piston'),
  HELI: { k: 'heli', n: 6.5, b: 4, d: 1 },
};
export const engineOf = (type, L = 40) =>
  SPEC[type] || (L > 50 ? J(47, 22, 2.8) : L > 30 ? J(85, 26, 1.6) : J(170, 22, 0.9));
// throttle state (0 off, .42 ground idle, .62 approach, 1 take-off) to fan speed
export const fanSpeed = (e) =>
  e < 0.42 ? (e / 0.42) * 0.24 : e < 0.62 ? 0.24 + ((e - 0.42) / 0.2) * 0.34 : 0.58 + ((e - 0.62) / 0.38) * 0.4;

// Gentle limiter: several aircraft at full power stay loud without breaking up.
export function limiter(x, dest) {
  const c = x.createDynamicsCompressor();
  c.threshold.value = -20;
  c.knee.value = 18;
  c.ratio.value = 6;
  c.attack.value = 0.004;
  c.release.value = 0.22;
  const g = x.createGain();
  g.gain.value = 0.62;
  const w = x.createWaveShaper(),
    n = 1025,
    k = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = (i / (n - 1)) * 2 - 1;
    k[i] = (Math.tanh(v * 1.25) * 0.95) / Math.tanh(1.25);
  }
  w.curve = k;
  w.oversample = '2x';
  c.connect(g);
  g.connect(w);
  w.connect(dest);
  return c;
}
export class EngineSound {
  constructor(ctx) {
    this.x = ctx;
    const sr = ctx.sampleRate,
      N = (sr * 7) | 0,
      X = 6000,
      mk = (f) => {
        const b = ctx.createBuffer(1, N, sr),
          d = b.getChannelData(0),
          t = new Float32Array(N + X);
        f(t);
        let s = 0;
        for (let i = 0; i < N; i++) {
          d[i] = i < X ? t[i] * Math.sqrt(i / X) + t[N + i] * Math.sqrt(1 - i / X) : t[i];
          s += d[i] * d[i];
        }
        s = 0.22 / Math.sqrt(s / N);
        for (let i = 0; i < N; i++) d[i] *= s;
        return b;
      };
    const rnd = () => Math.random() * 2 - 1,
      lpn = (hz) => {
        const a = 1 - Math.exp((-TAU * hz) / sr),
          g = Math.sqrt((2 - a) / a) * 1.73;
        let y = 0;
        return () => (y += (rnd() - y) * a) * g;
      }; // one-pole noise of about unit strength
    this.white = mk((d) => {
      for (let i = 0; i < d.length; i++) d[i] = rnd();
    });
    // exhaust turbulence: broad low noise whose strength itself flickers, so it tears rather than hisses
    this.roar = mk((d) => {
      const a = lpn(14),
        b = lpn(2.2),
        l1 = lpn(95),
        l2 = lpn(420),
        l3 = lpn(1500);
      for (let i = 0; i < d.length; i++)
        d[i] = (l1() * 0.9 + l2() * 0.62 + l3() * 0.34) * Math.exp(0.34 * a() + 0.26 * b());
    });
    // crackle: sparse sharp bursts, only heard near full power
    this.crack = mk((d) => {
      const e = lpn(70),
        h = lpn(260);
      let p = 0;
      for (let i = 0; i < d.length; i++) {
        const w = rnd() * 0.7 + h() * 0.5,
          v = Math.max(0, e() - 0.7);
        d[i] = (w - p * 0.6) * v * v;
        p = w;
      }
    });
    const wave = (f) => {
      const n = 64,
        re = new Float32Array(n),
        im = new Float32Array(n);
      for (let i = 1; i < n; i++) {
        const a = f(i),
          p = Math.random() * TAU;
        re[i] = a * Math.cos(p);
        im[i] = a * Math.sin(p);
      }
      return ctx.createPeriodicWave(re, im);
    };
    this.waves = {
      buzz: [0, 1].map(() => wave((i) => Math.exp(-(((i - 9) / 13) ** 2)) * (0.12 + Math.random() ** 2.2))), // no two blades are identical, so every shaft multiple has its own strength
      prop: [0, 1].map(() => {
        const n = 40,
          re = new Float32Array(n),
          im = new Float32Array(n);
        for (let i = 1; i < n; i++) im[i] = Math.exp(-i / 6.5) * (0.8 + 0.4 * Math.random());
        return ctx.createPeriodicWave(re, im);
      }),
      piston: wave((i) => (i % 2 ? 0.45 : 1) * Math.exp(-i / 11)),
      rotor: (() => {
        const n = 60,
          re = new Float32Array(n),
          im = new Float32Array(n);
        for (let i = 1; i < n; i++) re[i] = Math.exp(-i / 15) * (i < 3 ? 0.7 : 1);
        return ctx.createPeriodicWave(re, im);
      })(),
    };
  }
  // Decode once after the user starts audio. Each slot keeps its own loop phase
  // through aircraft changes, upstream of the reflections and cabin filtering.
  async loadTurbofan(voices) {
    try {
      const response = await fetch(new URL('./turbofan.mp3', import.meta.url));
      if (!response.ok) return;
      const buffer = await this.x.decodeAudioData(await response.arrayBuffer());
      for (const voice of voices) {
        const source = this.x.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const mix = this.x.createGain();
        mix.gain.value = 0;
        source.connect(mix);
        mix.connect(voice.bus);
        source.start(0, Math.random() * buffer.duration);
        voice.fan = { source, mix };
      }
    } catch {
      // Missing or unsupported audio leaves the procedural engine intact.
    }
  }
  voice(dest) {
    const x = this.x,
      G = (g, to) => {
        const o = x.createGain();
        o.gain.value = g;
        o.connect(to);
        return o;
      },
      F = (t, f, q, to) => {
        const o = x.createBiquadFilter();
        o.type = t;
        o.frequency.value = f;
        o.Q.value = q;
        o.connect(to);
        return o;
      },
      N = (b, to) => {
        const s = x.createBufferSource();
        s.buffer = b;
        s.loop = true;
        s.connect(to);
        s.start(0, Math.random() * 6);
        return s;
      },
      O = (w, f, to) => {
        const o = x.createOscillator();
        typeof w === 'string' ? (o.type = w) : o.setPeriodicWave(w);
        o.frequency.value = f;
        o.connect(to);
        o.start();
        return o;
      };
    const v = { id: null, fl: 0 };
    v.pan = x.createStereoPanner();
    v.pan.connect(dest);
    v.out = G(0, v.pan);
    v.lp2 = F('lowpass', 8000, 0.5, v.out);
    v.lp = F('lowpass', 8000, 0.5, v.lp2);
    v.echo = G(0.5, v.lp);
    v.del = x.createDelay(0.1);
    v.del.connect(v.echo);
    const bus = (v.bus = G(1, v.lp));
    bus.connect(v.del);
    v.rG = G(0, bus);
    v.rP = F('peaking', 110, 0.7, v.rG);
    v.rP.gain.value = 7;
    v.rF = F('lowpass', 700, 0.4, v.rP);
    v.rs = N(this.roar, v.rF);
    v.mG = G(0, bus);
    v.mF = F('bandpass', 1100, 0.45, v.mG);
    v.ms = N(this.roar, v.mF);
    v.cG = G(0, bus);
    v.cs = N(this.crack, v.cG);
    v.aG = G(0, bus);
    v.aF = F('bandpass', 620, 0.5, v.aG);
    N(this.white, v.aF);
    v.hG = G(0, bus);
    v.hF = F('bandpass', 1500, 9, v.hG);
    N(this.white, v.hF);
    v.bG = G(0, bus);
    v.b1 = O(this.waves.buzz[0], 80, v.bG);
    v.b2 = O(this.waves.buzz[1], 80.3, v.bG);
    v.tG = G(0, bus);
    v.t1 = O('sine', 1500, v.tG);
    v.t2 = O('sine', 1507, v.tG);
    v.t3 = O('sine', 3000, G(0.35, v.tG));
    v.wG = G(0, bus);
    v.w1 = O('sine', 3400, v.wG);
    v.w2 = O('sine', 4720, G(0.55, v.wG));
    v.pG = G(0, bus);
    v.p1 = O(this.waves.prop[0], 100, v.pG);
    v.p2 = O(this.waves.prop[1], 100.35, (v.p2g = G(1, v.pG)));
    return v;
  }
  assign(v, spec) {
    if (v.k === spec.k) return;
    v.k = spec.k;
    const W = this.waves;
    v.p1.setPeriodicWave(spec.k === 'piston' ? W.piston : spec.k === 'heli' ? W.rotor : W.prop[0]);
    v.p2.setPeriodicWave(spec.k === 'heli' ? W.piston : W.prop[1]);
    v.p2g.gain.value = spec.k === 'piston' ? 0 : spec.k === 'heli' ? 0.16 : 1;
  }
  // o: level, eng, th (angle from the nose to the listener, radians), d, dop, pan, inside, hs/hl (source and listener height), v (airspeed), air (airborne), rev (reverse thrust)
  set(v, spec, o, t, k = 0.08) {
    const S = (p, val, kk = k) => p.setTargetAtTime(val, t, kk),
      n1 = fanSpeed(o.eng),
      D = o.dop,
      jet = spec.k === 'jet',
      far = Math.exp(-o.d / 900),
      bell = (c, w) => Math.exp(-(((o.th - c) / w) ** 2));
    this.assign(v, spec);
    const aft = o.own ? 0.5 : 0.22 + 0.78 * bell(2.4, 0.85) + 0.5 * (o.rev || 0) * bell(0.8, 0.9),
      fwd = o.own ? 0.4 : 0.22 + 0.78 * Math.max(bell(0.75, 0.8), 0.55 * bell(1.95, 0.45));
    const sampled = jet && spec.d >= 1.15 && v.fan;
    if (v.fan) {
      // Larger fans turn more slowly. Spool changes lag throttle, Doppler does not.
      const mix = sampled ? (0.2 + 0.7 * n1 + n1 ** 3) * (0.4 + 0.6 * aft) * sm(0, 0.22, n1) : 0;
      S(v.fan.mix.gain, mix, sampled ? 0.18 : 0.025);
      if (sampled) {
        S(v.fan.source.playbackRate, (0.58 + 0.68 * n1) * (2 / spec.d) ** 0.28, 0.32);
        S(v.fan.source.detune, 1200 * Math.log2(D));
      }
    }
    v.fl += (Math.random() * 2 - 1) * 0.22 - v.fl * 0.06;
    const flick = Math.exp(clamp(v.fl, -1.6, 1.6) * 0.38 * sm(120, 1500, o.d)); // the air itself makes distant sound swell and fade
    S(v.out.gain, o.level * flick, 0.12);
    S(v.pan.pan, o.pan);
    const cut = clamp((o.inside ? 850 : 15000) * Math.exp(-o.d / 1100), 170, 15000);
    S(v.lp.frequency, cut);
    S(v.lp2.frequency, cut * 1.5);
    S(
      v.del.delayTime,
      clamp((Math.hypot(o.d, 2 * Math.sqrt(Math.max(0.1, o.hs * o.hl))) - o.d) / SOUND_C, 0.0001, 0.09),
      0.1,
    );
    S(v.echo.gain, o.inside ? 0 : 0.55 * sm(2500, 300, o.d) + 0.1);
    if (jet) {
      const pw = n1 ** 4,
        big = 2 / spec.d;
      S(v.rG.gain, aft * (2.5 * pw + 0.07) * (sampled ? 0.62 : 1));
      S(v.rF.frequency, (260 + 900 * n1) * Math.sqrt(big) * D);
      S(v.rP.frequency, clamp((62 + 85 * n1) * big, 45, 210) * D);
      S(v.rs.playbackRate, clamp(D * (0.75 + 0.3 * n1), 0.5, 2));
      S(v.mG.gain, (0.35 + 0.65 * aft) * (1.15 * n1 ** 3 + 0.11 * (1 - n1)));
      S(v.mF.frequency, (650 + 900 * n1) * D);
      S(v.cG.gain, aft * 0.5 * sm(0.74, 0.97, n1));
      S(v.cs.playbackRate, clamp(D, 0.5, 2));
      const f = spec.n * n1 * D,
        bp = f * spec.b,
        bz = fwd * (sampled ? 0.22 : 0.5) * sm(0.7, 0.93, n1);
      S(v.bG.gain, bz);
      S(v.b1.frequency, f);
      S(v.b2.frequency, f * 1.0037);
      S(
        v.tG.gain,
        fwd *
          (sampled ? 0.48 : 1) *
          (0.05 * n1 ** 0.8 + 0.035 * (1 - n1) * sm(0, 0.15, n1)) *
          (1 - 0.55 * sm(0.8, 0.95, n1)) *
          (0.3 + 0.7 * far),
      );
      S(v.t1.frequency, bp);
      S(v.t2.frequency, bp * 1.0037);
      S(v.t3.frequency, bp * 2);
      S(v.hG.gain, fwd * (0.24 * sm(0, 0.2, n1) + 0.95 * n1 ** 1.4));
      S(v.hF.frequency, clamp(bp * 1.02, 80, 9000));
      S(v.wG.gain, n1 > 0.02 ? fwd * (sampled ? 0.008 : 0.022) * (1 - sm(0.4, 0.75, n1)) * far : 0);
      const w = (2100 + 5200 * n1) * D * (1 + (1.6 - spec.d) * 0.12);
      S(v.w1.frequency, w);
      S(v.w2.frequency, w * 1.39);
      S(v.pG.gain, 0);
    } else {
      const he = spec.k === 'heli',
        pi = spec.k === 'piston',
        run = sm(0, 0.3, o.eng),
        rps = spec.n * (he ? run : 0.74 + 0.26 * sm(0.4, 1, o.eng)) * D * Math.max(run, 0.05),
        f = pi ? rps : rps * spec.b,
        load = he ? 0.8 : 0.16 + 0.84 * o.eng ** 2.2,
        side = 0.45 + 0.55 * bell(1.65, 0.8);
      S(v.pG.gain, run * load * (he ? 0.85 : pi ? 0.55 : 0.62) * (o.own ? 0.7 : side));
      S(v.p1.frequency, f);
      S(v.p2.frequency, he ? f * 13.7 : f * 1.0041);
      S(v.mG.gain, run * load * 0.3);
      S(v.mF.frequency, 900 * D);
      S(v.rG.gain, run * load * (he ? 0.25 : 0.3));
      S(v.rF.frequency, 420 * D);
      S(v.rP.frequency, 120 * D);
      S(v.rs.playbackRate, D);
      S(v.cG.gain, 0);
      S(v.bG.gain, 0);
      S(v.tG.gain, 0);
      S(v.hG.gain, pi ? 0 : run * 0.16);
      S(v.hF.frequency, 2600 * D);
      S(v.wG.gain, pi ? 0 : run * 0.011 * far * (0.4 + 0.6 * fwd));
      S(v.w1.frequency, (he ? 2900 : 3300 + 900 * o.eng) * D);
      S(v.w2.frequency, (he ? 4050 : 5200 + 900 * o.eng) * D);
    }
    S(v.aG.gain, o.air ? 0.3 * clamp(o.v / 80, 0, 1.4) ** 4 * (0.5 + 0.5 * o.dirty) : 0);
    S(v.aF.frequency, (420 + 260 * o.dirty) * D);
  }
}
