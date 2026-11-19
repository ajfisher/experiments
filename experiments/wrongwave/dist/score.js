(() => {
  "use strict";

  // Each row contains a bass note followed by the upper voices, in MIDI notes.
  const stations = {
    tram: {
      bpm: 78, steps: 16, swing: 0.18, ceiling: 6700, echo: 0.65, feedback: 0.19,
      changes: [
        [36, 51, 55, 58, 62], [32, 48, 55, 58, 63],
        [39, 50, 55, 58, 65], [41, 51, 55, 60, 68],
        [36, 51, 55, 58, 67], [32, 48, 55, 58, 63],
        [41, 51, 56, 60, 67], [43, 53, 57, 59, 62]
      ]
    },
    tide: {
      bpm: 66, steps: 16, swing: 0.035, ceiling: 3700, echo: 0.75, feedback: 0.38,
      changes: [
        [38, 53, 57, 60, 64], [34, 50, 53, 57, 60],
        [41, 52, 55, 57, 60], [36, 52, 55, 58, 62]
      ]
    },
    ibis: {
      bpm: 126, steps: 14, swing: 0.10, ceiling: 6100, echo: 0.44, feedback: 0.11,
      changes: [
        [41, 51, 57, 59, 62], [38, 53, 56, 60, 65],
        [34, 50, 56, 60, 64], [33, 49, 55, 60, 64]
      ]
    },
    return: {
      bpm: 88, steps: 12, swing: 0.05, ceiling: 5300, echo: 0.67, feedback: 0.29,
      changes: [
        [32, 48, 55, 58, 63], [41, 51, 55, 60, 65],
        [37, 53, 56, 60, 63], [39, 49, 53, 55, 58],
        [32, 48, 55, 58, 63], [36, 51, 55, 58, 62],
        [41, 51, 56, 60, 67], [39, 50, 55, 58, 63]
      ]
    }
  };

  const harmonics = {
    tine: [0, 1, 0.34, 0.21, 0.08, 0.062, 0.019, 0.025],
    felt: [0, 1, 0.57, 0.25, 0.09, 0.035, 0.014],
    reed: [0, 0.91, 0.16, 0.49, 0.10, 0.13, 0.03, 0.046],
    bass: [0, 1, 0.54, 0.27, 0.13, 0.068, 0.032],
    bowed: [0, 0.94, 0.40, 0.29, 0.21, 0.13, 0.11, 0.072, 0.06],
    glass: [0, 1, 0.061, 0.004, 0.11, 0.035]
  };

  const hz = midi => 440 * 2 ** ((midi - 69) / 12);
  const between = (lo, hi) => lo + (hi - lo) * Math.random();
  const minGain = 0.000025;

  function panNode(ctx, value) {
    if (!ctx.createStereoPanner) return ctx.createGain();
    const node = ctx.createStereoPanner();
    node.pan.value = value;
    return node;
  }

  function target(param, value, time, duration = 0.025) {
    param.cancelScheduledValues(time);
    param.setTargetAtTime(value, time, duration);
  }

  class WrongwaveScore {
    constructor(audioContext, destinationNode) {
      this.ctx = audioContext;
      this.active = false;
      this.destroyed = false;
      this.id = null;
      this.strength = 0;
      this.step = 0;
      this.scene = null;
      this.air = null;
      this.retiring = new Map();
      this.lastPad = -1;

      const ctx = this.ctx;
      this.fader = ctx.createGain();
      this.fader.gain.value = 0;
      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 10;
      this.compressor.ratio.value = 3;
      this.compressor.attack.value = 0.009;
      this.compressor.release.value = 0.22;
      this.fader.connect(this.compressor);
      this.compressor.connect(destinationNode);

      this.noise = ctx.createBuffer(1, Math.floor(2.73 * ctx.sampleRate), ctx.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      this.waves = {};
      for (const [name, partials] of Object.entries(harmonics)) {
        this.waves[name] = ctx.createPeriodicWave(new Float32Array(partials.length), new Float32Array(partials));
      }
    }

    tune(idOrNull, strength = 1) {
      if (this.destroyed) return;
      const id = Object.prototype.hasOwnProperty.call(stations, idOrNull) ? idOrNull : null;
      const moved = this.id !== id;
      this.id = id;
      this.strength = id && Number.isFinite(strength) ? Math.max(0, Math.min(1, strength)) : 0;
      if (moved) {
        this.step = 0;
        this.lastPad = -1;
        this.retire(this.scene);
        this.scene = this.active && id ? this.openScene() : null;
        this.nextStep = this.ctx.currentTime + 0.035;
      }
      this.adjustReception();
      if (moved && this.active) this.tick();
    }

    setActive(value) {
      if (this.destroyed || this.active === Boolean(value)) return;
      this.active = Boolean(value);
      const now = this.ctx.currentTime;
      if (this.active) {
        this.air = this.openAir();
        this.scene = this.id ? this.openScene() : null;
        this.adjustReception();
        this.nextStep = now + 0.035;
        this.nextDrift = now;
        target(this.fader.gain, 0.94, now, 0.012);
        this.tick();
        this.clock = setInterval(() => this.tick(), 65);
      } else {
        clearInterval(this.clock);
        target(this.fader.gain, 0, now, 0.008);
        this.retire(this.scene);
        this.retire(this.air);
        this.scene = null;
        this.air = null;
      }
    }

    openAir() {
      const ctx = this.ctx;
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.Q.value = 0.58;
      const hiss = ctx.createGain();
      const wire = ctx.createOscillator();
      const whine = ctx.createGain();
      whine.gain.value = 0;
      const level = ctx.createGain();
      source.connect(band).connect(hiss).connect(level);
      wire.connect(whine).connect(level);
      level.connect(this.fader);
      source.start(0, between(0, this.noise.duration));
      wire.start();
      return { level, band, hiss, wire, whine, nodes: [source, band, hiss, wire, whine, level], sources: [source, wire] };
    }

    openScene() {
      const ctx = this.ctx;
      const settings = stations[this.id];
      const mix = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.Q.value = 0.63;
      const level = ctx.createGain();
      level.gain.value = 0;
      mix.connect(filter).connect(level).connect(this.fader);

      // Two discrete tape heads send successively darker repeats to opposite ears.
      const echo = ctx.createDelay(2);
      const secondHead = ctx.createDelay(2);
      const damp = ctx.createBiquadFilter();
      damp.type = "lowpass";
      damp.frequency.value = this.id === "tide" ? 1300 : 2300;
      damp.Q.value = 0.65;
      const feedback = ctx.createGain();
      feedback.gain.value = settings.feedback;
      const left = panNode(ctx, -0.48);
      const right = panNode(ctx, 0.55);
      const secondLevel = ctx.createGain();
      secondLevel.gain.value = 0.56;
      const beat = 60 / settings.bpm;
      echo.delayTime.value = beat * settings.echo;
      secondHead.delayTime.value = beat * 0.5;
      echo.connect(damp).connect(left).connect(mix);
      damp.connect(secondHead).connect(secondLevel).connect(right).connect(mix);
      secondHead.connect(feedback).connect(echo);
      return {
        id: this.id, settings, beat, mix, filter, level, echo, voices: new Set(),
        nodes: [mix, filter, level, echo, secondHead, damp, feedback, left, right, secondLevel]
      };
    }

    adjustReception() {
      const now = this.ctx.currentTime;
      const clarity = this.id ? this.strength : 0;
      if (this.air) {
        target(this.air.hiss.gain, 0.006 + 0.235 * (1 - clarity) ** 1.65, now);
        if (clarity > 0.95) target(this.air.whine.gain, 0, now);
      }
      if (this.scene) {
        target(this.scene.level.gain, 0.92 * clarity ** 1.25, now);
        target(this.scene.filter.frequency, 390 + (this.scene.settings.ceiling - 390) * clarity ** 1.55, now);
      }
    }

    // Wall-clock disposal also covers an AudioContext suspended in the middle of a fade.
    retire(circuit) {
      if (!circuit) return;
      const now = this.ctx.currentTime;
      target(circuit.level.gain, 0, now, 0.008);
      for (const source of circuit.sources || []) source.stop(now + 0.05);
      for (const voice of circuit.voices || []) voice.source.stop(now + 0.05);
      const timer = setTimeout(() => this.dispose(circuit), 80);
      this.retiring.set(circuit, timer);
      if (this.retiring.size > 5) this.dispose(this.retiring.keys().next().value);
    }

    dispose(circuit) {
      clearTimeout(this.retiring.get(circuit));
      this.retiring.delete(circuit);
      for (const voice of circuit.voices || []) voice.clean();
      for (const node of circuit.nodes) node.disconnect();
    }

    tick() {
      if (!this.active || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      if (this.air && now >= this.nextDrift) {
        const fog = 1 - this.strength;
        target(this.air.band.frequency, between(1600, 3300), now, 0.32);
        target(this.air.wire.frequency, between(540, 1360), now, 0.45);
        target(this.air.whine.gain, fog ** 3 * between(0.0002, 0.005), now, 0.22);
        this.nextDrift = now + between(0.6, 1.8);
      }
      const scene = this.scene;
      if (!scene) return;
      // A backgrounded tab starts at the next beat instead of firing missed notes in a burst.
      if (this.nextStep < now - 0.06) this.nextStep = now + 0.02;
      const stepLength = scene.beat / 4;
      while (this.nextStep < now + 0.145) {
        const s = this.step % scene.settings.steps;
        const bar = Math.floor(this.step / scene.settings.steps);
        const time = Math.max(now + 0.002, this.nextStep) + (s % 2 ? stepLength * scene.settings.swing : 0);
        const voicing = scene.settings.changes[bar % scene.settings.changes.length];
        this[scene.id + "Bar"](scene, time, s, bar, voicing);
        this.step++;
        this.nextStep += stepLength;
      }
    }

    // A voice owns every node between its source and the shared station buses.
    voice(scene, source, time, duration, peak, options = {}) {
      const ctx = this.ctx;
      const env = ctx.createGain();
      const nodes = [source, env];
      const attack = Math.min(options.attack ?? 0.006, duration * 0.7);
      const decayStart = time + attack + (duration - attack) * (options.hold || 0);
      env.gain.setValueAtTime(minGain, time);
      env.gain.linearRampToValueAtTime(peak, time + attack);
      if (options.flutter) {
        const pulse = 1 / options.flutter;
        for (let edge = time + attack + pulse; edge < decayStart; edge += pulse) {
          env.gain.linearRampToValueAtTime(peak * 0.30, edge - pulse * 0.48);
          env.gain.linearRampToValueAtTime(peak, edge);
        }
      }
      if (options.hold) env.gain.linearRampToValueAtTime(peak * 0.78, decayStart);
      env.gain.exponentialRampToValueAtTime(minGain, time + duration);
      let head = source;
      if (options.filter) {
        const filter = ctx.createBiquadFilter();
        filter.type = options.filter[0];
        filter.frequency.value = options.filter[1];
        filter.Q.value = options.filter[2] ?? 0.7;
        head.connect(filter);
        head = filter;
        nodes.push(filter);
      }
      head.connect(env);
      let tail = env;
      if (options.pan) {
        tail = panNode(ctx, options.pan);
        env.connect(tail);
        nodes.push(tail);
      }
      tail.connect(scene.mix);
      if (options.send) {
        const send = ctx.createGain();
        send.gain.value = options.send;
        tail.connect(send).connect(scene.echo);
        nodes.push(send);
      }
      const voice = { source, clean: () => {
        source.onended = null;
        for (const node of nodes) node.disconnect();
        scene.voices.delete(voice);
      } };
      if (scene.voices.size >= 80) {
        const oldest = scene.voices.values().next().value;
        oldest.source.stop();
        oldest.clean();
      }
      scene.voices.add(voice);
      source.onended = voice.clean;
      if (options.offset !== undefined) source.start(time, options.offset);
      else source.start(time);
      source.stop(time + duration + 0.012);
    }

    tone(scene, time, frequency, duration, peak, shape = "sine", options = {}) {
      const osc = this.ctx.createOscillator();
      if (this.waves[shape]) osc.setPeriodicWave(this.waves[shape]);
      else osc.type = shape;
      osc.frequency.setValueAtTime(frequency, time);
      for (const [position, pitch] of options.bends || []) {
        osc.frequency.exponentialRampToValueAtTime(pitch, time + duration * position);
      }
      if (options.cents) osc.detune.value = options.cents;
      this.voice(scene, osc, time, duration, peak, options);
    }

    noiseHit(scene, time, duration, peak, filter, frequency, pan = 0, send = 0) {
      const source = this.ctx.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      this.voice(scene, source, time, duration, peak, {
        attack: 0.002, offset: between(0, this.noise.duration),
        filter: [filter, frequency], pan, send
      });
    }

    chord(scene, time, notes, duration, peak, shape, options = {}) {
      notes.forEach((note, index) => {
        this.tone(scene, time + index * (options.spread ?? 0.011), hz(note), duration,
          peak * between(0.86, 1.04), shape,
          { ...options, cents: between(-3, 3), pan: (index - (notes.length - 1) / 2) * 0.17 });
      });
    }

    kick(scene, time, peak, pitch = 47) {
      this.tone(scene, time, 132, 0.37, peak, "sine", { attack: 0.002, bends: [[0.14, 62], [0.52, pitch], [1, pitch * 0.91]] });
      this.noiseHit(scene, time, 0.032, peak * 0.21, "lowpass", 1650);
    }

    rim(scene, time, peak) {
      this.tone(scene, time, 215, 0.12, peak, "felt", { attack: 0.002, bends: [[0.55, 168]], send: 0.13 });
      this.noiseHit(scene, time + 0.002, 0.19, peak * 2.2, "bandpass", 1950, 0.13, 0.10);
    }

    bass(scene, time, midi, duration, peak, hold = 0.25) {
      this.tone(scene, time, hz(midi), duration, peak, "bass", {
        attack: 0.012, hold, filter: ["lowpass", scene.id === "tide" ? 440 : 730]
      });
    }

    bell(scene, time, pitch, peak, pan) {
      // A tram gong's upper partials die much faster than the vibrating shell.
      const strikes = [[1, 1, 1.25], [1.49, 0.47, 0.73], [2.34, 0.19, 0.43], [3.78, 0.095, 0.20]];
      for (const [ratio, gain, decay] of strikes) {
        this.tone(scene, time, pitch * ratio, decay, peak * gain, "sine", { attack: 0.0025, pan, send: 0.24 });
      }
    }

    whale(scene, time, pitch, peak) {
      this.tone(scene, time, pitch * 0.62, 2.35, peak, "reed", {
        attack: 0.47, hold: 0.39, pan: -0.36, send: 0.38, filter: ["lowpass", 770],
        bends: [[0.33, pitch * 1.12], [0.48, pitch * 1.15], [0.91, pitch * 0.74]]
      });
    }

    exchange(scene, time, peak) {
      // Dual-tone switchboard digits, answered by a clipped reed-like bird call.
      [[697, 1209], [770, 1336], [852, 1209]].forEach(([low, high], i) => {
        const start = time + [0, 0.15, 0.36][i];
        for (const pitch of [low, high]) {
          this.tone(scene, start, pitch, 0.115, peak * 0.43, "sine", { attack: 0.007, hold: 0.53, pan: (i - 1) * 0.30, send: 0.09 });
        }
      });
      this.tone(scene, time + 0.62, 1080, 0.21, peak * 0.58, "reed", {
        attack: 0.027, pan: 0.47, send: 0.18, bends: [[0.31, 1520], [0.77, 690]]
      });
    }

    phone(scene, time, peak) {
      for (const offset of [0, 0.32]) {
        for (const pitch of [413, 438]) {
          this.tone(scene, time + offset, pitch, 0.23, peak * 0.47, "tine",
            { attack: 0.009, hold: 0.72, flutter: 20, pan: -0.22, send: 0.32 });
        }
      }
    }

    signature(scene, time, peak, instrument = scene.id) {
      switch (instrument) {
        case "tram":
          this.bell(scene, time, 695, peak, -0.19);
          this.bell(scene, time + 0.215, 716, peak * 0.83, 0.21);
          break;
        case "tide":
          this.tone(scene, time, 806, 0.94, peak, "glass", { attack: 0.024, pan: 0.33, send: 0.57, bends: [[1, 795]] });
          this.whale(scene, time + 0.32, 191, peak * 1.15);
          break;
        case "ibis": this.exchange(scene, time, peak); break;
        case "return": this.phone(scene, time, peak); break;
      }
    }

    pad(instrument = this.id) {
      if (!this.active || !this.scene || this.ctx.state !== "running") return;
      const now = this.ctx.currentTime;
      if (now - this.lastPad < 0.135) return;
      this.lastPad = now;
      this.signature(this.scene, now + 0.008, 0.135, instrument);
    }

    tramBar(sc, t, s, bar, chord) {
      const [root, ...keys] = chord;
      if (s === 0 || s === (bar % 2 ? 7 : 6) || s === (bar % 2 ? 10 : 11)) {
        this.kick(sc, t, s === 0 ? 0.34 : 0.23);
      }
      if (s === 4 || s === 12) this.rim(sc, t + 0.017, s === 12 ? 0.105 : 0.088);
      if (s === 15 && bar % 4 === 1) this.rim(sc, t + 0.011, 0.037);
      if (!(s % 2) || (s === 15 && bar % 2)) {
        const open = s === 14 && bar % 2;
        this.noiseHit(sc, t + between(0.002, 0.012), open ? 0.25 : 0.085,
          s % 4 ? 0.085 : 0.041, "highpass", 3650, s % 4 ? 0.35 : -0.12);
      }
      if (s === 0 || s === 7 || s === 10) {
        this.bass(sc, t + 0.013, root + (s === 7 ? 7 : 0), s === 0 ? 0.91 : 0.48, s === 7 ? 0.12 : 0.185);
      }
      if (s === 0 || s === 9) {
        this.chord(sc, t + 0.023, s === 0 ? keys : keys.slice(1), s === 0 ? 1.75 : 0.74,
          s === 0 ? 0.079 : 0.057, "tine", { send: 0.18, hold: 0.10 });
      }
      if (bar % 2 && (s === 6 || s === 14)) {
        this.tone(sc, t, hz(keys[s === 6 ? 2 : 1] + 12), 0.48, 0.056, "felt", { pan: 0.30, send: 0.28 });
      }
      if (!(bar % 8) && s === 1) this.signature(sc, t, 0.073);
    }

    tideBar(sc, t, s, bar, chord) {
      const [root, ...keys] = chord;
      if (!s || s === 10) this.kick(sc, t, !s ? 0.31 : 0.18, 41);
      if (s === 8) this.rim(sc, t + 0.018, 0.079);
      if (s === 3 || s === 11 || (s === 14 && bar % 2)) {
        this.noiseHit(sc, t, 0.22, 0.066, "bandpass", 2800, 0.49, 0.42);
      }
      if (!s || s === 7 || s === 12) {
        this.bass(sc, t + 0.01, root + (s === 7 ? 12 : s === 12 ? 7 : 0), !s ? 1.37 : 0.59, !s ? 0.215 : 0.155, 0.42);
      }
      if (!s) {
        this.chord(sc, t + 0.08, [keys[0], keys[2]], sc.beat * 3.6, 0.041, "bowed",
          { attack: 0.74, hold: 0.42, send: 0.16, filter: ["lowpass", 810] });
      }
      if (s === 6 || s === 14) {
        this.chord(sc, t + 0.012, keys, 0.22, s === 6 ? 0.069 : 0.043, "reed",
          { spread: 0.004, send: 0.49, filter: ["lowpass", 1530] });
      }
      if (!(bar % 4) && s === 1) this.signature(sc, t, 0.066);
    }

    ibisBar(sc, t, s, bar, chord) {
      const [root, ...keys] = chord;
      // The telephone exchange runs on seven quavers grouped 2 + 2 + 3.
      if (!s || s === 8) this.kick(sc, t, !s ? 0.25 : 0.17, 62);
      if (s === 4 || s === 11) {
        this.tone(sc, t, s === 4 ? 740 : 486, 0.068, 0.105, "felt", { attack: 0.0015, pan: -0.3, send: 0.11 });
        this.noiseHit(sc, t, 0.11, 0.10, "bandpass", 1490, -0.30);
      }
      if (!(s % 2)) this.noiseHit(sc, t + 0.003, 0.083, s % 4 ? 0.067 : 0.038, "highpass", 3900, 0.41);
      if (s === 0 || s === 4 || s === 8 || s === 12) {
        const pickup = sc.settings.changes[(bar + 1) % sc.settings.changes.length][0] - 1;
        this.bass(sc, t, !s ? root : s === 4 ? root + 7 : s === 8 ? root + 12 : pickup, s === 8 ? 0.49 : 0.31, 0.18, 0.05);
      }
      if (s === 2 || s === 7 || s === 10) {
        const pair = s === 7 ? [keys[1], keys[3]] : [keys[0], keys[2]];
        this.chord(sc, t + 0.007, pair, s === 7 ? 0.32 : 0.17, 0.075, s === 7 ? "reed" : "felt",
          { spread: 0.008, send: 0.16, filter: ["lowpass", 2280] });
      }
      if (bar % 4 === 2 && (s === 3 || s === 5 || s === 12)) {
        const pitch = hz(keys[s === 3 ? 3 : s === 5 ? 2 : 1] + 12);
        this.tone(sc, t, pitch * 0.92, 0.16, 0.058, "reed", { bends: [[0.24, pitch], [1, pitch * 0.96]], pan: 0.40 });
      }
      if (!(bar % 6) && s === 1) this.signature(sc, t, 0.073);
    }

    returnBar(sc, t, s, bar, chord) {
      const [root, ...keys] = chord;
      if (!s) {
        this.bass(sc, t, root, 1.04, 0.16, 0.32);
        this.tone(sc, t + 0.055, hz(keys[0] - 12), 1.86, 0.050, "bowed",
          { attack: 0.37, hold: 0.45, pan: -0.41, send: 0.23, filter: ["lowpass", 970] });
      }
      if (s === 4 || s === 8) {
        this.chord(sc, t + 0.015, s === 4 ? keys : keys.slice(1), s === 4 ? 0.84 : 0.62,
          s === 4 ? 0.070 : 0.056, "felt", { spread: 0.021, send: 0.29 });
        this.noiseHit(sc, t, 0.18, 0.054, "bandpass", 1490, 0.22);
      }
      if (s === 2 || (s === 9 && bar % 2)) {
        this.tone(sc, t, hz(keys[s === 2 ? 3 : 2]), 1.05, 0.062, "glass", { attack: 0.024, pan: 0.32, send: 0.38 });
      }
      if (!(bar % 8) && s === 1) this.signature(sc, t, 0.089);
      if (bar % 8 === 5 && s === 6) this.bell(sc, t, hz(keys[3] + 12), 0.045, -0.36);
      if (bar % 8 === 3 && s === 2) this.whale(sc, t, hz(keys[0] - 5), 0.054);
    }

    destroy() {
      if (this.destroyed) return;
      this.setActive(false);
      this.destroyed = true;
      for (const circuit of this.retiring.keys()) this.dispose(circuit);
      this.fader.disconnect();
      this.compressor.disconnect();
    }
  }

  window.WrongwaveScore = WrongwaveScore;
})();
