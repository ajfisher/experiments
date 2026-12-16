// One transport for the synth score, independent of the car's changing RPM.
// Only the race bus pauses. The finish fanfare can ring over the results.
function createAudio() {
  let ctx, master, race, synth, lead, noise, motor, intake, wind, tyres;
  let playing = false,
    muted = false,
    step = 0,
    next = 0;
  const beat = 60 / 128;
  const hz = (n) => 440 * 2 ** ((n - 69) / 12);

  function gain(out, volume) {
    const g = ctx.createGain();
    g.gain.value = volume;
    g.connect(out);
    return g;
  }

  function filter(out, type, frequency) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.connect(out);
    return f;
  }

  function source(out, type, pitch) {
    const s = type === 'noise' ? ctx.createBufferSource() : ctx.createOscillator();
    if (type === 'noise') {
      s.buffer = noise;
      s.loop = true;
    } else {
      s.type = type;
      s.frequency.value = pitch;
    }
    s.connect(out);
    return s;
  }

  function note(out, type, t, pitch, duration, level, end = pitch, attack = 0.004) {
    const envelope = gain(out, 0);
    const s = source(envelope, type, pitch);
    if (end !== pitch) {
      s.frequency.setValueAtTime(pitch, t);
      s.frequency.exponentialRampToValueAtTime(end, t + duration * 0.8);
    }
    envelope.gain.setValueAtTime(0, t);
    envelope.gain.linearRampToValueAtTime(level, t + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    s.start(t);
    s.stop(t + duration);
  }

  function unlock() {
    if (!ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      ctx = new Audio();
      master = gain(ctx.destination, muted ? 0 : 0.76);
      race = gain(master, playing ? 1 : 0);
      synth = filter(race, 'lowpass', 2400);
      lead = gain(synth, 1);
      const echo = ctx.createDelay();
      echo.delayTime.value = beat * 0.75;
      lead.connect(echo);
      const repeats = gain(synth, 0.32);
      echo.connect(repeats);
      repeats.connect(echo);

      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      intake = filter(gain(race, 0.09), 'lowpass', 220);
      motor = source(intake, 'sawtooth', 38);
      motor.start();
      wind = gain(race, 0);
      tyres = gain(race, 0);
      const air = source(filter(wind, 'lowpass', 1250), 'noise');
      air.connect(filter(tyres, 'bandpass', 2100));
      air.start();
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  // Bass and four upper voices. In the breakdown the harmony turns back
  // through F and G, with just the keys and the delayed arpeggio out front.
  const chords = [
    [33, 57, 60, 64, 71],
    [29, 53, 57, 60, 64],
    [36, 55, 60, 64, 71],
    [31, 55, 59, 62, 69],
  ];
  const melody = [
    { 0: 69, 3: 72, 6: 76, 10: 76, 12: 74, 14: 72 },
    { 0: 69, 6: 72, 8: 76, 11: 72, 14: 69 },
    { 0: 67, 3: 72, 6: 79, 10: 76, 14: 74 },
    { 0: 71, 4: 74, 6: 76, 10: 74, 12: 71, 14: 67 },
  ];

  function score(t, i) {
    const bar = Math.floor(i / 16) % 48,
      s = i % 16;
    const bridge = bar >= 24 && bar < 32;
    const chord = chords[bridge ? [1, 3, 0, 0][bar % 4] : bar % 4];
    if (!s) {
      for (const n of chord.slice(1)) note(synth, 'triangle', t, hz(n), 5 * beat, 0.044, hz(n + 0.08), 0.13);
    }
    if (!bridge || bar >= 28) {
      if (s % 4 === 0) note(race, 'sine', t, 154, 0.24, 0.4, 31);
      if (s % 8 === 4 || (bar % 8 === 7 && s >= 14)) {
        note(race, 'triangle', t, 197, 0.12, 0.13, 95);
        note(filter(race, 'highpass', 1450), 'noise', t, 0, 0.19, 0.15);
      }
      if (s % 2 === 0 || bar % 4 === 3)
        note(filter(race, 'highpass', 7600), 'noise', t, 0, s % 4 === 2 ? 0.12 : 0.045, 0.055);
      if (s % 2 === 0 || s === 15) note(synth, 'sawtooth', t, hz(chord[0] + (s % 8 === 6 ? 12 : 0)), 0.31, 0.13);
    }
    if (s % 2 || bridge) {
      const n = chord[[1, 3, 2, 4, 1, 2, 3, 2][Math.floor(s / (bridge ? 1 : 2)) % 8]];
      note(lead, 'triangle', t, hz(n + 12), 0.28, 0.067);
    }
    const n = melody[bar % 4][s];
    if (n && ((bar >= 8 && bar < 16) || (bar >= 32 && bar < 44))) {
      note(lead, 'square', t, hz(n), 0.53, 0.045, hz(n - 0.09), 0.016);
      note(lead, 'triangle', t, hz(n - 12), 0.6, 0.061);
    }
  }

  function update(speed, steering, braking) {
    if (!ctx || !playing || muted || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    // Look a little ahead for uneven frame rates, skip any backlog after sleep.
    if (next < t) next = t;
    while (next < t + 0.12) {
      score(next, step++);
      next += beat / 4;
    }
    const load = Math.min(1, speed / 330);
    const rpm = speed < 60 ? 38 + 1.55 * speed : 88 + (speed % 60) * 0.7 + load * 15;
    motor.frequency.setTargetAtTime(rpm, t, 0.055);
    intake.frequency.setTargetAtTime(220 + rpm * (braking ? 1 : 5), t, 0.08);
    wind.gain.setTargetAtTime(0.16 * load ** 2, t, 0.15);
    const skid = braking ? 1 : Math.max(0, Math.abs(steering) - 0.75) * 2;
    tyres.gain.setTargetAtTime(0.21 * load * skid, t, 0.05);
  }

  function event(name) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    if (name === 'tick' || name === 'go')
      note(master, 'square', t, name === 'go' ? 880 : 440, name === 'go' ? 0.52 : 0.16, 0.11);
    if (name === 'turn') {
      note(master, 'triangle', t, hz(83), 0.24, 0.21);
      note(master, 'triangle', t + 0.135, hz(78), 0.38, 0.22);
    }
    if (name === 'pass' || name === 'near') {
      const rush = filter(master, 'bandpass', 1800);
      rush.frequency.setValueAtTime(1800, t);
      rush.frequency.exponentialRampToValueAtTime(240, t + 0.27);
      note(rush, 'noise', t, 0, 0.46, name === 'near' ? 0.45 : 0.21, 0, 0.055);
      if (name === 'near') {
        note(master, 'triangle', t, hz(88), 0.24, 0.2);
        note(master, 'triangle', t + 0.065, hz(93), 0.32, 0.16);
      }
    }
    if (name === 'crash') {
      note(master, 'sine', t, 155, 0.77, 0.46, 24);
      note(filter(master, 'lowpass', 4200), 'noise', t, 0, 1.15, 0.58);
      for (let i = 0; i < 9; i++) note(master, 'triangle', t + i * 0.048, 2800 - i * 215, 0.24, 0.068, 450 + 140 * i);
    }
    if (name === 'finish')
      [57, 64, 69, 72, 76, 81, 84, 88].forEach((n, i) => note(master, 'triangle', t + i * 0.084, hz(n), 1.3, 0.18));
  }

  function play(value) {
    playing = value;
    if (ctx) race.gain.setTargetAtTime(value ? 1 : 0, ctx.currentTime, 0.02);
  }

  function mute(value) {
    muted = value;
    if (ctx) master.gain.setTargetAtTime(value ? 0 : 0.76, ctx.currentTime, 0.012);
  }

  return { unlock, mute, play, update, event };
}
