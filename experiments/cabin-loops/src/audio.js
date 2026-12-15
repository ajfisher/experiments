const noiseCache = new WeakMap();
function noise(ctx) {
  if (noiseCache.has(ctx)) return noiseCache.get(ctx);
  const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate),
    d = b.getChannelData(0);
  let seed = 412913;
  for (let i = 0; i < d.length; i++) {
    seed = (seed * 16807) % 2147483647;
    d[i] = seed / 1073741823.5 - 1;
  }
  noiseCache.set(ctx, b);
  return b;
}
function graph(ctx, destination, level) {
  const bus = ctx.createGain(),
    compressor = ctx.createDynamicsCompressor(),
    master = ctx.createGain();
  compressor.threshold.value = -12;
  compressor.knee.value = 12;
  compressor.ratio.value = 5;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.13;
  master.gain.value = clamp(level, 0, 1) * 0.8;
  bus.connect(compressor);
  compressor.connect(master);
  master.connect(destination);
  return { bus, master, compressor };
}
function voice(ctx, bus, track, time, accent, active, harmony, tick = 0) {
  time = Math.max(time, ctx.currentTime);
  const decay = clamp(track.decay === undefined ? 1 : track.decay, 0.2, 2.5);
  const tune = Math.pow(2, clamp(track.pitch || 0, -36, 36) / 12);
  const vol = clamp(track.volume === undefined ? 0.72 : track.volume, 0, 1) * (accent === 2 ? 1 : 0.72);
  const harmonyNotes = harmonyFrequencies(track, harmony, tick);
  const g = ctx.createGain(),
    p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
  if (p.pan) p.pan.value = clamp(track.pan || 0, -1, 1);
  g.gain.value = vol / Math.sqrt(harmonyNotes ? harmonyNotes.length : 1);
  g.connect(p);
  p.connect(bus);
  const nodes = [g, p],
    sources = [];
  function tone(type, freq, duration, amp, options = {}) {
    const o = ctx.createOscillator(),
      e = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(clamp(freq * tune, 10, ctx.sampleRate * 0.45), time);
    if (options.to)
      o.frequency.exponentialRampToValueAtTime(
        clamp(options.to * tune, 10, ctx.sampleRate * 0.45),
        time + Math.min(options.drop || duration * 0.5, duration),
      );
    if (options.detune) o.detune.value = options.detune;
    const attack = options.attack || 0.002;
    e.gain.setValueAtTime(0.0001, time);
    e.gain.linearRampToValueAtTime(amp, time + attack);
    e.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(attack + 0.005, duration));
    if (options.filter) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(options.filter, time);
      f.frequency.exponentialRampToValueAtTime(options.filterEnd || 150, time + duration);
      f.Q.value = options.q || 1;
      o.connect(f);
      f.connect(e);
      nodes.push(f);
    } else o.connect(e);
    e.connect(g);
    nodes.push(e);
    sources.push(o);
    o.start(time);
    o.stop(time + duration + 0.02);
  }
  function hiss(duration, amp, freq, type = 'highpass', q = 0.7, offset = 0) {
    const s = ctx.createBufferSource(),
      f = ctx.createBiquadFilter(),
      e = ctx.createGain();
    s.buffer = noise(ctx);
    f.type = type;
    f.frequency.value = Math.min(ctx.sampleRate * 0.45, freq * tune);
    f.Q.value = q;
    e.gain.setValueAtTime(0.0001, time + offset);
    e.gain.linearRampToValueAtTime(amp, time + offset + 0.002);
    e.gain.exponentialRampToValueAtTime(0.0001, time + offset + duration);
    s.connect(f);
    f.connect(e);
    e.connect(g);
    nodes.push(f, e);
    sources.push(s);
    s.start(time + offset);
    s.stop(time + offset + duration + 0.01);
  }
  switch (track.sound) {
    case 'kick':
      tone('sine', 155, 0.5 * decay, 0.95, { to: 42, drop: 0.09 });
      tone('triangle', 70, 0.1 * decay, 0.14, { to: 35, drop: 0.06 });
      hiss(0.015, 0.2, 3200);
      break;
    case 'snare':
      hiss(0.19 * decay, 0.62, 1800, 'highpass');
      tone('triangle', 185, 0.11 * decay, 0.35, { to: 125 });
      hiss(0.055, 0.3, 3600, 'bandpass');
      break;
    case 'clap':
      hiss(0.025, 0.55, 1250, 'bandpass', 0.8, 0);
      hiss(0.026, 0.5, 1400, 'bandpass', 0.8, 0.014);
      hiss(0.17 * decay, 0.55, 1600, 'bandpass', 0.8, 0.03);
      break;
    case 'closedhat':
      hiss(0.055 * decay, 0.4, 6500);
      tone('square', 8100, 0.025 * decay, 0.025);
      break;
    case 'openhat':
      hiss(0.32 * decay, 0.36, 6200);
      tone('square', 7600, 0.12 * decay, 0.018);
      break;
    case 'tom':
      tone('sine', 185, 0.35 * decay, 0.8, { to: 70, drop: 0.12 });
      hiss(0.025, 0.12, 1800);
      break;
    case 'rim':
      tone('triangle', 420, 0.045 * decay, 0.55);
      tone('sine', 900, 0.025 * decay, 0.28);
      hiss(0.009, 0.15, 2500);
      break;
    case 'cowbell':
      tone('square', 540, 0.14 * decay, 0.12);
      tone('square', 800, 0.11 * decay, 0.1);
      break;
    case 'shaker':
      hiss(0.095 * decay, 0.45, 5200, 'bandpass', 0.5);
      break;
    case 'wood':
      tone('sine', 760, 0.07 * decay, 0.65, { to: 650, drop: 0.02 });
      tone('sine', 1280, 0.035 * decay, 0.22);
      break;
    case 'bass':
      (harmonyNotes || [55]).forEach((f) => {
        tone('sine', f, 0.46 * decay, 0.8);
        tone('triangle', f * 2, 0.24 * decay, 0.16);
      });
      break;
    case 'pluck':
      (harmonyNotes || [220]).forEach((f) => {
        tone('triangle', f, 0.48 * decay, 0.47);
        tone('sine', f * 2, 0.22 * decay, 0.15);
        tone('sine', f * 3, 0.12 * decay, 0.07);
      });
      break;
    case 'bell':
      (harmonyNotes || [440]).forEach((f) => {
        tone('sine', f, 1.15 * decay, 0.38);
        tone('sine', f * 2, 0.7 * decay, 0.19);
        tone('sine', f * 2.8, 0.35 * decay, 0.1);
      });
      break;
    case 'pad':
      (harmonyNotes || [220, 261.6256, 329.6276]).forEach((f, i) =>
        tone('sine', f, 0.9 * decay, harmonyNotes ? 0.33 : 0.19, {
          attack: 0.08,
          detune: i === 1 ? 3 : -3,
        }),
      );
      break;
    case 'acid':
      (harmonyNotes || [110]).forEach((f) =>
        tone('sawtooth', f, 0.32 * decay, 0.42, { filter: 2400, filterEnd: 100, q: 6 }),
      );
      break;
    case 'conga':
      tone('sine', 310, 0.31 * decay, 0.58, { to: 195, drop: 0.035 });
      tone('triangle', 412, 0.094 * decay, 0.19, { to: 370, drop: 0.02 });
      hiss(0.022, 0.23, 1350, 'bandpass', 0.8);
      break;
    case 'tines':
      (harmonyNotes || [220]).forEach((f) => {
        tone('sine', f, 1.12 * decay, 0.5, { attack: 0.006 });
        tone('sine', f * 2, 0.48 * decay, 0.17);
        tone('sine', f * 5.02, 0.11 * decay, 0.105);
      });
      break;
    case 'organ':
      (harmonyNotes || [220]).forEach((f) => {
        tone('sine', f, 0.66 * decay, 0.38, { attack: 0.012 });
        tone('sine', f * 2, 0.63 * decay, 0.29, { detune: 4 });
        tone('sine', f * 3, 0.58 * decay, 0.13, { detune: -3 });
      });
      break;
    case 'marimba':
      (harmonyNotes || [330]).forEach((f) => {
        tone('sine', f, 0.45 * decay, 0.6);
        tone('sine', f * 4, 0.083 * decay, 0.18);
        tone('sine', f * 9.2, 0.03 * decay, 0.05);
      });
      break;
    case 'strings':
      (harmonyNotes || [220]).forEach((f) => {
        for (const detune of [-7, 7]) {
          tone('sawtooth', f, 1.45 * decay, 0.155, {
            attack: 0.14 * decay,
            detune,
            filter: 2350,
            filterEnd: 580,
            q: 0.4,
          });
        }
      });
      break;
    case 'rubber':
      (harmonyNotes || [110]).forEach((f) => {
        tone('triangle', f, 0.57 * decay, 0.56);
        tone('square', f, 0.35 * decay, 0.185, { filter: 1250, filterEnd: 210, q: 2 });
      });
      break;
    case 'click':
      tone('sine', 1500, 0.025 * decay, 0.4);
      hiss(0.009, 0.2, 4000);
      break;
    default:
      tone('sine', 220, 0.2 * decay, 0.4);
  }
  let pending = sources.length;
  sources.forEach((s) => {
    if (active) active.add(s);
    s.onended = () => {
      if (active) active.delete(s);
      try {
        s.disconnect();
      } catch (e) {}
      if (--pending === 0)
        nodes.forEach((n) => {
          try {
            n.disconnect();
          } catch (e) {}
        });
    };
  });
}
function fireStep(ctx, bus, state, tick, t, active) {
  const tracks = state.tracks || [],
    solo = tracks.some((tr) => tr.solo);
  for (const tr of tracks) {
    if (tr.mute || (solo && !tr.solo)) continue;
    const steps = Math.max(1, Math.round(tr.steps || 16)),
      i = tick % steps;
    const hit = tr.pattern && tr.pattern[i];
    if (hit) voice(ctx, bus, tr, t, hit, active, state.harmony, tick);
  }
}
class LoopAudio {
  constructor() {
    this.ctx = null;
    this.playing = false;
    this.active = new Set();
    this.worker = null;
    this.timer = null;
    this.tick = 0;
    this.clockUrl = null;
    this.generation = 0;
    this.masterLevel = null;
  }
  async init() {
    if (!this.ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) throw new Error('This browser does not support Web Audio. Try Chrome or Safari.');
      this.ctx = new Audio({ latencyHint: 'interactive' });
      Object.assign(this, graph(this.ctx, this.ctx.destination, 0.8));
      noise(this.ctx);
    }
    if (this.ctx.state !== 'running') await this.ctx.resume();
    return this;
  }
  setMaster(v) {
    const level = clamp(v, 0, 1) * 0.8;
    if (this.master && level !== this.masterLevel) {
      if (this.masterLevel === null) this.master.gain.value = level;
      else this.master.gain.setTargetAtTime(level, this.ctx.currentTime, 0.015);
      this.masterLevel = level;
    }
  }
  async play(getState, onStep) {
    this.stop();
    const generation = this.generation;
    await this.init();
    if (generation !== this.generation) return this;
    this.getState = getState;
    this.onStep = onStep;
    this.tick = 0;
    this.nextTime = this.ctx.currentTime + 0.06;
    this.playing = true;
    this.setMaster(getState().master === undefined ? 0.8 : getState().master);
    const pump = () => this._schedule();
    try {
      if (!this.worker) {
        if (CLOCK_SOURCE)
          this.clockUrl = URL.createObjectURL(new Blob([CLOCK_SOURCE], { type: 'application/javascript' }));
        this.worker = new Worker(this.clockUrl || '/cabin-loops/clock.js');
        if (this.clockUrl) URL.revokeObjectURL(this.clockUrl);
        this.clockUrl = null;
      }
      this.worker.onmessage = pump;
      this.worker.onerror = () => {
        if (this.worker) {
          this.worker.terminate();
          this.worker = null;
        }
        if (this.playing && !this.timer) this.timer = setInterval(pump, 25);
      };
      this.worker.postMessage(1);
    } catch (e) {
      if (this.clockUrl) {
        URL.revokeObjectURL(this.clockUrl);
        this.clockUrl = null;
      }
      this.timer = setInterval(pump, 25);
    }
    pump();
    return this;
  }
  _schedule() {
    if (!this.playing || !this.ctx || this.ctx.state !== 'running') return;
    if (this.nextTime < this.ctx.currentTime - 0.2) this.nextTime = this.ctx.currentTime + 0.03;
    let guard = 0;
    while (this.nextTime < this.ctx.currentTime + 0.12 && guard++ < 32) {
      const state = this.getState();
      this.setMaster(state.master === undefined ? 0.8 : state.master);
      fireStep(this.ctx, this.bus, state, this.tick, this.nextTime, this.active);
      if (this.onStep) this.onStep(this.tick, this.nextTime);
      this.nextTime += stepDuration(state, this.tick);
      this.tick++;
    }
  }
  stop() {
    this.generation++;
    this.playing = false;
    if (this.worker) this.worker.postMessage(0);
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    for (const s of this.active) {
      try {
        s.stop(this.ctx.currentTime + 0.01);
      } catch (e) {}
    }
    this.active.clear();
  }
  async preview(track, state, tick = 0, accent = 2) {
    await this.init();
    this.setMaster(state.master);
    voice(
      this.ctx,
      this.bus,
      track,
      this.ctx.currentTime + 0.01,
      accent,
      this.active,
      state && state.harmony,
      tick,
    );
  }
  async audition(harmony, level) {
    this.stop();
    const generation = this.generation;
    await this.init();
    if (generation !== this.generation) return;
    this.setMaster(level);
    const piano = track('tines', 16, 1, 0, { volume: 0.52 });
    const start = this.ctx.currentTime + 0.02;
    for (let i = 0; i < 4; i++) {
      voice(
        this.ctx,
        this.bus,
        piano,
        start + i * 0.55,
        2,
        this.active,
        harmony,
        i * stepsPerBar * harmony.barsPerChord,
      );
    }
  }
  async exportWav(state, bars = 4) {
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Offline) throw new Error('WAV export is unavailable in this browser.');
    const count = Math.max(1, Math.min(16, Math.round(Number(bars) || 4))) * 16;
    let duration = 0;
    for (let i = 0; i < count; i++) duration += stepDuration(state, i);
    const ctx = new Offline(2, Math.ceil((duration + 3) * 44100), 44100);
    const mix = graph(ctx, ctx.destination, state.master === undefined ? 0.8 : state.master);
    let t = 0;
    for (let i = 0; i < count; i++) {
      fireStep(ctx, mix.bus, state, i, t);
      t += stepDuration(state, i);
    }
    const buffer = await ctx.startRendering(),
      frames = buffer.length,
      bytes = new ArrayBuffer(44 + frames * 4),
      v = new DataView(bytes);
    function str(offset, s) {
      for (let i = 0; i < s.length; i++) v.setUint8(offset + i, s.charCodeAt(i));
    }
    str(0, 'RIFF');
    v.setUint32(4, 36 + frames * 4, true);
    str(8, 'WAVE');
    str(12, 'fmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 2, true);
    v.setUint32(24, 44100, true);
    v.setUint32(28, 44100 * 4, true);
    v.setUint16(32, 4, true);
    v.setUint16(34, 16, true);
    str(36, 'data');
    v.setUint32(40, frames * 4, true);
    const l = buffer.getChannelData(0),
      r = buffer.getChannelData(1);
    for (let i = 0; i < frames; i++) {
      v.setInt16(44 + i * 4, Math.round(clamp(l[i], -1, 1) * 32767), true);
      v.setInt16(46 + i * 4, Math.round(clamp(r[i], -1, 1) * 32767), true);
    }
    return new Blob([bytes], { type: 'audio/wav' });
  }
}
