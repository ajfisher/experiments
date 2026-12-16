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
    createBuffer(channels, frames) {
      const pcm = new Float32Array(frames);
      return { getChannelData: () => pcm };
    }
    createGain() {
      const param = () => ({
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        exponentialRampToValueAtTime() {},
        setTargetAtTime(value, t) {
          this.value = value;
          targets.push([value, t]);
        },
      });
      return {
        context: this,
        gain: param(),
        frequency: param(),
        delayTime: param(),
        playbackRate: param(),
        Q: param(),
        outputs: [],
        connect(node) {
          this.outputs.push(node);
        },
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

test('engine revs through gears, lifts off and brake squeal follows wheel speed', async () => {
  const s = studio();
  await s.complete();
  s.sound.play(true);
  const [motor, air] = s.live;
  const intake = motor.outputs[0];
  const exhaust = intake.outputs[0];
  const squeal = air.outputs.find((node) => node.Q.value > 10);
  const brakes = squeal.outputs[0];
  const drive = (speed, gas, brake = 0) => {
    s.clock.currentTime += 0.05;
    s.sound.update(speed, 0, gas, brake);
    return motor.playbackRate.value;
  };
  const idle = drive(0, 0);
  const launch = drive(0, 1);
  const first = drive(63, 1);
  const second = drive(65, 1);
  assert.ok(idle < launch && launch < first && second < first);
  assert.ok(drive(63, 1) < second, 'no repeated shifts near the changeover');
  const open = [exhaust.gain.value, intake.frequency.value];
  drive(63, 0);
  assert.ok(exhaust.gain.value < open[0] && intake.frequency.value < open[1]);
  assert.equal(brakes.gain.value, 0);
  drive(318, 1);
  assert.ok(exhaust.gain.value < open[0], 'ease back the sustained note at top speed');
  drive(200, 0, 1);
  const hard = brakes.gain.value,
    pitch = squeal.frequency.value;
  drive(90, 0, 0.4);
  assert.ok(brakes.gain.value > 0 && brakes.gain.value < hard);
  assert.ok(squeal.frequency.value < pitch);
  drive(90, 0);
  assert.equal(brakes.gain.value, 0);
  assert.equal(drive(0, 0, 1), idle);
  assert.equal(brakes.gain.value, 0);
  drive(220, 0, 1);
  s.sound.reset();
  assert.equal(brakes.gain.value, 0);
  assert.equal(motor.playbackRate.value, idle);
});

test('six minutes of dropped frames do not schedule notes or repeat steady engine targets', async () => {
  const s = studio();
  await s.complete();
  s.sound.play(true);
  s.sound.update(318, 0, 1, 0);
  const before = s.targets.length;
  for (let f = 1; f < 6 * 60 * 60; f++) {
    s.clock.currentTime = f / 60;
    if (f % 900 === 0) f += 20; // 350 ms between updates
    s.sound.update(318, 0, 1, 0);
  }
  assert.equal(s.timers.size, 0);
  assert.equal(s.live.length, 3); // motor, wind, score
  assert.equal(s.targets.length, before);
  assert.equal(s.players()[0].loopEnd - s.players()[0].loopStart, 90);
  s.clock.currentTime = 360;
  s.sound.update(120, 1, 0, 1);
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
