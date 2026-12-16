// One transport for the synth score, independent of the car's changing RPM.
// Only the race bus pauses. The finish fanfare can ring over the results.
function createAudio(host = window) {
  let ctx, master, race, noise, motor, exhaust, intake, wind, tyres, squeal, brakes;
  let ready, loop, stopMusic;
  const targets = new Map();
  let playing = false,
    muted = false,
    elapsed = 0,
    started = 0,
    lastMotor = -Infinity;
  const beat = 60 / 128;
  const sixteenth = beat / 4;
  const bars = 48;
  const introBars = 2;
  const intro = introBars * 4 * beat;
  const period = bars * 4 * beat;
  const gears = [64, 105, 152, 206, 264, 330];
  let gear = 0;
  const hz = (n) => 440 * 2 ** ((n - 69) / 12);

  function gain(out, volume) {
    const g = out.context.createGain();
    g.gain.value = volume;
    g.connect(out);
    return g;
  }

  function filter(out, type, frequency) {
    const f = out.context.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.connect(out);
    return f;
  }

  function source(out, type, pitch) {
    const s = type === 'noise' ? out.context.createBufferSource() : out.context.createOscillator();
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

  // One second of an uneven V8 exhaust at 960 rpm. The two banks have
  // different strengths at the tailpipe. Wrap each pulse's decay into
  // the start of the loop so speeding up the buffer never adds a click.
  function exhaustLoop() {
    const rate = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, rate, rate);
    const pcm = buffer.getChannelData(0);
    const bank = [1, 0.42, 0.42, 1, 0.42, 1, 1, 0.42];
    for (let i = 0; i < 64; i++) {
      const start = Math.floor(((i + Math.random() * 0.08) * rate) / 64);
      const level = bank[i % 8] * (0.82 + Math.random() * 0.18);
      for (let j = 0; j < rate * 0.08; j++) {
        const t = j / rate,
          phase = 2 * Math.PI * t;
        const body = Math.sin(phase * 39) * Math.exp(-72 * t);
        const bark = Math.sin(phase * 128) + 0.5 * Math.sin(phase * 205) + 0.4 * (Math.random() - 0.5);
        pcm[(start + j) % rate] += level * (body + 0.56 * bark * Math.exp(-145 * t));
      }
    }
    const mean = pcm.reduce((sum, x) => sum + x, 0) / rate;
    for (let i = 0; i < rate; i++) pcm[i] -= mean;
    return buffer;
  }

  function unlock() {
    if (!ctx) {
      const Audio = host.AudioContext || host.webkitAudioContext;
      if (!Audio) return;
      ctx = new Audio();
      master = gain(ctx.destination, muted ? 0 : 0.76);
      race = gain(master, playing ? 1 : 0);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      exhaust = gain(race, 0.1);
      intake = filter(exhaust, 'lowpass', 320);
      motor = ctx.createBufferSource();
      motor.buffer = exhaustLoop();
      motor.loop = true;
      motor.connect(intake);
      motor.start();
      wind = gain(race, 0);
      tyres = gain(race, 0);
      const air = source(filter(wind, 'lowpass', 1250), 'noise');
      air.connect(filter(tyres, 'bandpass', 2100));
      brakes = gain(race, 0);
      squeal = filter(brakes, 'bandpass', 2250);
      squeal.Q.value = 38;
      air.connect(squeal);
      air.start();
      ready = prepareMusic();
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return ready;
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

  function instruments(out) {
    const synth = filter(out, 'lowpass', 2400);
    const lead = gain(synth, 1);
    const echo = out.context.createDelay();
    echo.delayTime.value = beat * 0.75;
    lead.connect(echo);
    const repeats = gain(synth, 0.32);
    echo.connect(repeats);
    repeats.connect(echo);
    return { synth, lead, drums: out };
  }

  function score({ synth, lead, drums }, t, i) {
    const bar = Math.floor(i / 16) % bars,
      s = i % 16;
    const bridge = bar >= 24 && bar < 32;
    const chord = chords[bridge ? [1, 3, 0, 0][bar % 4] : bar % 4];
    if (!s) {
      for (const n of chord.slice(1)) note(synth, 'triangle', t, hz(n), 5 * beat, 0.044, hz(n + 0.08), 0.13);
    }
    if (!bridge || bar >= 28) {
      if (s % 4 === 0) note(drums, 'sine', t, 154, 0.24, 0.4, 31);
      if (s % 8 === 4 || (bar % 8 === 7 && s >= 14)) {
        note(drums, 'triangle', t, 197, 0.12, 0.13, 95);
        note(filter(drums, 'highpass', 1450), 'noise', t, 0, 0.19, 0.15);
      }
      if (s % 2 === 0 || bar % 4 === 3)
        note(filter(drums, 'highpass', 7600), 'noise', t, 0, s % 4 === 2 ? 0.12 : 0.045, 0.055);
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

  // Render the score once during the countdown. Loop back two bars in
  // so the last chord's release and delay carry across the wrap. The
  // first play still has the original clean attack from silence.
  async function prepareMusic() {
    try {
      const Offline = host.OfflineAudioContext || host.webkitOfflineAudioContext;
      if (!Offline) return;
      const rate = Math.min(ctx.sampleRate, 48000);
      const render = new Offline(1, Math.round(rate * (intro + period)), rate);
      const voices = instruments(render.destination);
      // Only attach one bar of voices at a time. Building the whole graph
      // up front makes the renderer process thousands of silent sources.
      let rendered;
      for (let bar = 0; bar < bars + introBars; bar++) {
        const end = (bar + 1) * 16;
        for (let i = end - 16; i < end; i++) score(voices, i * sixteenth, i);
        const pause = bar + 1 < bars + introBars && render.suspend((end - 0.5) * sixteenth);
        if (bar === 0) rendered = render.startRendering();
        else await render.resume();
        if (pause) await Promise.race([pause, rendered]);
      }
      loop = await rendered;
    } catch {
      // Some devices support live synthesis but cannot render offline.
      loop = null;
    }
    if (playing && loop) {
      stopMusic?.(ctx.currentTime);
      startMusic();
    }
  }

  function startMusic() {
    const now = ctx.currentTime,
      offset = now - started;
    const bus = gain(race, 0);
    bus.gain.setTargetAtTime(1, now, 0.008);
    if (loop) {
      const player = ctx.createBufferSource();
      player.buffer = loop;
      player.loop = true;
      player.loopStart = intro;
      player.loopEnd = intro + period;
      player.connect(bus);
      player.start(now, offset < intro ? offset : intro + ((offset - intro) % period));
      stopMusic = (t) => {
        bus.gain.setTargetAtTime(0, t, 0.008);
        player.stop(t + 0.06);
      };
    } else {
      // Also cover a slow render that is still running at the green light.
      const voices = instruments(bus);
      let i = Math.ceil(offset / sixteenth);
      // Keep an absolute grid even after a delayed timer. Missed beats
      // stay in the past instead of bunching together or shifting tempo.
      function queue() {
        const t = ctx.currentTime;
        i = Math.max(i, Math.ceil((t - started) / sixteenth));
        while (started + i * sixteenth < t + 0.5) {
          score(voices, started + i * sixteenth, i);
          i++;
        }
      }
      queue();
      const timer = host.setInterval(queue, 80);
      stopMusic = (t) => {
        host.clearInterval(timer);
        bus.gain.setTargetAtTime(0, t, 0.008);
        host.setTimeout(() => bus.disconnect(), 60);
      };
    }
  }

  function smooth(param, value, t, lag) {
    if (targets.get(param) === value) return;
    targets.set(param, value);
    param.setTargetAtTime(value, t, lag);
  }

  function update(speed, steering, gas, brake) {
    if (!ctx || !playing || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    if (t - lastMotor < 1 / 30) return;
    lastMotor = t;
    drive(t, speed, steering, gas, brake);
  }

  function drive(t, speed, steering, gas, brake) {
    // Shift back down below the upshift point so a small speed change
    // cannot hunt between gears. Let the engine rev on launch.
    while (gear < gears.length - 1 && speed >= gears[gear]) gear++;
    while (gear > 0 && speed < gears[gear - 1] * 0.85) gear--;
    const launch = Math.max(0, 1 - speed / 24) * (1 + 1.25 * gas);
    const revs = (7.5 * speed) / gears[gear] + launch;
    const load = Math.min(1, speed / 330);
    smooth(motor.playbackRate, revs, t, 0.045);
    smooth(intake.frequency, 260 + 60 * revs + gas * (460 + 90 * revs), t, 0.05);
    // Let wind take over from the sustained engine note on a long straight.
    smooth(exhaust.gain, 0.1 + (0.16 - 0.095 * load ** 4) * gas, t, 0.034);
    smooth(wind.gain, 0.16 * load ** 2, t, 0.15);
    // A short high bite settles into a falling squeal over the tyre
    // scrub. Both disappear as the wheels stop, even with Brake held.
    const pressure = brake * Math.min(1, speed / 38);
    const skid = Math.max(0, Math.abs(steering) - 0.75) * 2;
    smooth(tyres.gain, Math.max(0.21 * load * skid, 0.16 * pressure), t, 0.035);
    smooth(squeal.frequency, pressure ? 720 + 3.4 * speed : 2250, t, 0.075);
    smooth(brakes.gain, 0.98 * pressure, t, pressure ? 0.012 : 0.025);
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
    if (playing === value) return;
    playing = value;
    if (!ctx) return;
    const now = ctx.currentTime;
    race.gain.setTargetAtTime(value ? 1 : 0, now, 0.02);
    if (value) {
      started = now - elapsed;
      startMusic();
    } else {
      elapsed = now - started;
      stopMusic?.(now);
      stopMusic = null;
    }
  }

  function reset() {
    play(false);
    elapsed = 0;
    if (ctx) drive(ctx.currentTime, 0, 0, 0, 0);
    lastMotor = -Infinity;
  }

  function mute(value) {
    muted = value;
    if (ctx) master.gain.setTargetAtTime(value ? 0 : 0.76, ctx.currentTime, 0.012);
  }

  return { unlock, mute, play, reset, update, event };
}

if (typeof module === 'object') module.exports = { createAudio };
