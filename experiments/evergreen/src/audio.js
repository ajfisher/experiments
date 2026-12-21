'use strict';

function createAudio() {
  let ctx, wind, hearth, music, effects, felt;
  let ambienceOn, musicOn, fireOn, scheduler, idle;
  let bar = 0,
    nextBar = 0;
  const random = () => Math.random() * 2 - 1;

  function gain(output, volume = 0) {
    const node = ctx.createGain();
    node.gain.value = volume;
    node.connect(output);
    return node;
  }

  function loop(buffer, output, offset = 0) {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = offset;
    source.connect(output);
    source.start(0, offset);
  }

  async function fireplace() {
    const raw = atob(document.getElementById('hearth').textContent);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const buffer = await ctx.decodeAudioData(bytes.buffer);
    // Overlap the beginning of the field recording with its end, then
    // wrap to the sample immediately after that overlap on each pass.
    const overlap = Math.round(buffer.sampleRate * 1.2);
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const channel = buffer.getChannelData(ch);
      for (let i = 0; i < overlap; i++) {
        const j = channel.length - overlap + i;
        const angle = (i * Math.PI) / (2 * overlap);
        channel[j] = channel[j] * Math.cos(angle) + channel[i] * Math.sin(angle);
      }
    }
    loop(buffer, hearth, overlap / buffer.sampleRate);
  }

  function breeze() {
    const rate = 22050;
    const length = rate * 19;
    const buffer = ctx.createBuffer(2, length, rate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let low = 0;
      for (let i = 0; i < length; i++) {
        low += (random() - low) * 0.028;
        const t = i / rate;
        const gust = 0.085 + 0.031 * Math.sin(0.72 * t) + 0.02 * Math.sin(1.7 * t + channel);
        const fade = Math.min(1, i / 800, (length - i) / 800);
        data[i] = fade * low * gust;
      }
    }
    loop(buffer, wind);
  }

  function setup(AudioContext) {
    ctx = new AudioContext();
    const master = gain(ctx.destination, 0.8);
    wind = gain(master);
    hearth = gain(master);
    breeze();

    // A shared, softly damped room response for the instruments and objects.
    const room = ctx.createConvolver();
    const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.8), ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      let filtered = 0;
      for (let i = 0; i < data.length; i++) {
        filtered += (random() - filtered) * 0.32;
        data[i] = filtered * (1 - i / data.length) ** 4;
      }
    }
    room.buffer = impulse;
    const dry = gain(master, 1);
    dry.connect(room);
    room.connect(gain(master, 0.22));
    music = gain(dry);
    effects = gain(dry);
    felt = ctx.createPeriodicWave(new Float32Array(6), new Float32Array([0, 1, 0.36, 0.14, 0.06, 0.025]));
    document.addEventListener('visibilitychange', mix);
    return fireplace().catch((error) => console.warn('Fireplace audio unavailable', error));
  }

  function tone(bus, midi, at, volume, length, attack = 0.006, ratio = 1, wave = null) {
    const voice = ctx.createOscillator();
    if (wave) voice.setPeriodicWave(wave);
    voice.frequency.value = 440 * 2 ** ((midi - 69) / 12) * ratio;
    const envelope = gain(bus);
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(volume, at + attack);
    if (attack > 0.1) envelope.gain.linearRampToValueAtTime(0, at + length);
    else envelope.gain.exponentialRampToValueAtTime(0.00001, at + length);
    voice.connect(envelope);
    voice.start(at);
    voice.stop(at + length);
  }

  function chime(bus, midi, at, volume) {
    tone(bus, midi, at, volume, 4);
    tone(bus, midi, at, volume * 0.27, 1.4, 0.004, 2.008);
    tone(bus, midi, at, volume * 0.11, 0.5, 0.003, 2.73);
  }

  // Original 6/8 miniature in G. Bass, three inner voices, then the bell
  // melody on beats 1, 3, 4 and 6. Rest the bells every third pass.
  const score = [
    [43, 55, 59, 62, 74, 0, 71, 69],
    [42, 54, 57, 62, 69, 0, 0, 66],
    [40, 55, 59, 64, 67, 71, 76, 0],
    [35, 54, 59, 62, 74, 0, 0, 0],
    [36, 55, 59, 64, 72, 71, 67, 0],
    [35, 55, 59, 62, 71, 0, 74, 0],
    [33, 55, 60, 64, 76, 74, 72, 71],
    [38, 54, 57, 62, 69, 0, 0, 0],
    [43, 55, 59, 62, 74, 0, 79, 78],
    [42, 54, 57, 63, 75, 0, 71, 0],
    [40, 55, 59, 64, 76, 0, 74, 71],
    [36, 55, 59, 64, 67, 0, 0, 0],
    [33, 55, 60, 64, 69, 71, 72, 76],
    [38, 54, 57, 62, 74, 0, 69, 66],
    [43, 55, 59, 62, 67, 0, 0, 0],
    [43, 55, 57, 62, 0, 0, 0, 0],
  ];

  function schedule() {
    const now = ctx.currentTime;
    if (nextBar > now + 0.4) return;
    const start = Math.max(nextBar, now + 0.06);
    const beat = 0.42 + random() * 0.008;
    const notes = score[bar % score.length];
    const pass = Math.floor(bar / score.length) % 3;
    const figure = pass === 1 ? [0, 3, 2, 1, 3, 2] : [0, 1, 2, 3, 2];
    figure.forEach((key, index) => {
      const at = start + index * beat + random() * 0.012;
      tone(music, notes[key], at, index ? 0.044 : 0.076, index ? 3 : 4.6, 0.014, 1, felt);
    });
    for (const key of [1, 2, 3]) tone(music, notes[key], start, 0.012, 4.2, 1.2, 1.002);
    if (pass !== 2) {
      [0, 2, 3, 5].forEach((offset, index) => {
        const note = notes[index + 4];
        if (note) chime(music, note, start + offset * beat, offset % 3 ? 0.024 : 0.037);
      });
    }
    bar++;
    nextBar = start + 6 * beat;
  }

  function mix() {
    clearInterval(scheduler);
    clearTimeout(idle);
    if (document.hidden) {
      ctx.suspend();
      return;
    }
    const fade = (node, on) => node.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.055);
    fade(wind, ambienceOn);
    fade(hearth, ambienceOn && fireOn);
    fade(effects, ambienceOn);
    fade(music, musicOn);
    if (ambienceOn || musicOn) ctx.resume();
    else idle = setTimeout(() => ctx.suspend(), 400);
    if (musicOn) {
      schedule();
      scheduler = setInterval(schedule, 150);
    }
  }

  function set(ambience, melody, fire) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext || (!ctx && !ambience && !melody)) return;
    if (!ctx) setup(AudioContext);
    ambienceOn = ambience;
    musicOn = melody;
    fireOn = fire;
    mix();
  }

  function play(kind) {
    if (!ambienceOn || document.hidden) return;
    const now = ctx.currentTime;
    if (kind === 'ladder') {
      tone(effects, 44, now, 0.11, 0.24, 0.003, 1, felt);
      tone(effects, 49, now + 0.1, 0.07, 0.23, 0.003, 1, felt);
    } else if (kind === 'undo') {
      tone(effects, 74, now, 0.045, 0.23);
      tone(effects, 67, now + 0.06, 0.04, 0.32);
    } else if (kind === 'tinsel') {
      [79, 83, 86].forEach((key, i) => chime(effects, key, now + 0.055 * i, 0.021));
    } else {
      chime(effects, kind === 'light' ? 86 : 79, now, 0.047);
    }
  }

  return { set, play };
}
