const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createAudio } = require('./src/audio.js');

// Keep a separate clock for each context. The browser test covers the PCM.
function studio(offline = true) {
  const live = [],
    targets = [],
    timers = new Set();
  let finishRender, clock;
  class Context {
    constructor(channels, length, rate) {
      this.sampleRate = rate || 48000;
      this.state = 'running';
      this.currentTime = 0;
      this.destination = { context: this };
      if (!channels) clock = this;
    }
    createBuffer() {
      return { getChannelData: () => [] };
    }
    createGain() {
      const param = {
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        exponentialRampToValueAtTime() {},
        setTargetAtTime: (value, t) => {
          if (this === clock) targets.push([value, t]);
        },
      };
      return {
        context: this,
        gain: param,
        frequency: param,
        delayTime: param,
        connect() {},
        disconnect() {},
        start(t = 0, offset = 0) {
          this.at = t;
          this.offset = offset;
          if (this.context === clock) live.push(this);
        },
        stop(t) {
          this.end = t;
        },
      };
    }
    createBiquadFilter() {
      return this.createGain();
    }
    createOscillator() {
      return this.createGain();
    }
    createDelay() {
      return this.createGain();
    }
    createBufferSource() {
      return this.createGain();
    }
    suspend() {
      return Promise.resolve();
    }
    resume() {
      return Promise.resolve();
    }
    startRendering() {
      return new Promise((resolve) => {
        finishRender = () => resolve({ duration: 93.75 });
      });
    }
  }
  const sound = createAudio({
    AudioContext: Context,
    OfflineAudioContext: offline ? Context : undefined,
    setInterval(callback) {
      timers.add(callback);
      return callback;
    },
    clearInterval(callback) {
      timers.delete(callback);
    },
    setTimeout(callback) {
      callback();
    },
  });
  const ready = sound.unlock();
  return {
    sound,
    clock,
    live,
    targets,
    timers,
    players: () => live.filter((s) => s.loopEnd),
    async complete() {
      finishRender();
      await ready;
    },
  };
}

test('six minutes of dropped frames do not schedule notes or repeat steady engine targets', async () => {
  const s = studio();
  await s.complete();
  s.sound.play(true);
  s.sound.update(318, 0, false);
  const before = s.targets.length;
  for (let f = 1; f < 6 * 60 * 60; f++) {
    s.clock.currentTime = f / 60;
    if (f % 900 === 0) f += 20; // 350 ms between updates
    s.sound.update(318, 0, false);
  }
  assert.equal(s.timers.size, 0);
  assert.equal(s.live.length, 3); // motor, wind, score
  assert.equal(s.targets.length, before);
  assert.equal(s.players()[0].loopEnd - s.players()[0].loopStart, 90);
  s.clock.currentTime = 360;
  s.sound.update(120, 1, true);
  assert.ok(s.targets.length > before);
  s.sound.event('near');
  assert.equal(s.live.length, 6);
});

test('mute leaves the music running, pause preserves phase and a new run starts on beat one', async () => {
  const s = studio();
  await s.complete();
  s.sound.play(true);
  s.sound.mute(true);
  s.clock.currentTime = 182.5;
  s.sound.mute(false);
  s.sound.play(false);
  assert.equal(s.players().length, 1);
  assert.ok(s.players()[0].end >= 182.5 && s.players()[0].end < 182.6);
  s.clock.currentTime = 200;
  s.sound.play(true);
  s.sound.play(true);
  assert.equal(s.players()[1].offset, 92.5);
  s.sound.event('finish');
  s.sound.play(false);
  assert.ok(s.live.at(-1).end > 201);
  s.sound.reset();
  s.sound.unlock();
  s.clock.currentTime = 220;
  s.sound.play(true);
  assert.deepEqual(
    s.players().map((p) => p.offset),
    [0, 92.5, 0],
  );
});

test('an offline render finishing late hands over once at the current time and respects pause', async () => {
  for (const paused of [false, true]) {
    const s = studio();
    s.sound.play(true);
    assert.equal(s.timers.size, 1);
    s.clock.currentTime = 0.75;
    if (paused) s.sound.play(false);
    await s.complete();
    assert.equal(s.timers.size, 0);
    assert.equal(s.players().length, paused ? 0 : 1);
    s.clock.currentTime = 3;
    s.sound.play(true);
    assert.deepEqual(
      s.players().map((p) => p.offset),
      [0.75],
    );
  }
});

test('live fallback skips missed steps without shifting the grid or leaking timers', () => {
  const s = studio(false);
  s.sound.play(true);
  const count = s.live.length;
  s.clock.currentTime = 17.02;
  for (const tick of s.timers) tick();
  const notes = s.live.slice(count);
  assert.ok(notes.length > 0);
  for (const n of notes) {
    assert.ok(n.at >= 17.02 && n.at < 17.52);
    assert.ok(Number.isInteger(n.at / (60 / 128 / 4)));
  }
  s.sound.play(false);
  assert.equal(s.timers.size, 0);
});
