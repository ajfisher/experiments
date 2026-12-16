const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createInput } = require('./src/input.js');

// A minimal event target and manual clock, with no browser or real timers.
function phone(angle = 0) {
  const timers = new Map();
  const pedals = new EventTarget();
  const buttons = ['left', 'right', 'gas', 'brake'].map((drive) =>
    Object.assign(new EventTarget(), {
      dataset: { drive },
      setPointerCapture() {},
      setAttribute() {
        this.held = true;
      },
      removeAttribute() {
        this.held = false;
      },
      closest() {
        return drive === 'gas' || drive === 'brake' ? this : null;
      },
    }),
  );
  const button = (name) => buttons.find((el) => el.dataset.drive === name);
  let now = 0;
  const win = Object.assign(new EventTarget(), {
    document: Object.assign(new EventTarget(), {
      querySelectorAll: () => buttons,
      querySelector: (selector) => (selector === '#pedals' ? pedals : null),
      elementFromPoint: (x, y) => button(y),
    }),
    navigator: {},
    isSecureContext: true,
    DeviceOrientationEvent: {},
    DeviceMotionEvent: {},
    screen: { orientation: { angle } },
    performance: { now: () => now },
    setTimeout(fn, ms) {
      timers.set(fn, now + ms);
      return fn;
    },
    clearTimeout: (fn) => timers.delete(fn),
  });
  function advance(ms) {
    now += ms;
    for (const [fn, when] of timers) {
      if (when > now) continue;
      timers.delete(fn);
      fn();
    }
  }
  const send = (type, data) => win.dispatchEvent(Object.assign(new Event(type), data));
  const orient = (beta, gamma) => send('deviceorientation', { beta, gamma });
  const move = (x, y, z) => send('devicemotion', { accelerationIncludingGravity: { x, y, z } });
  function pointer(type, name, pointerId = 1) {
    const target = type === 'pointermove' ? pedals : button(name);
    target.dispatchEvent(Object.assign(new Event(type), { pointerId, button: 0, clientY: name }));
  }
  return { win, input: createInput(() => {}, win), advance, send, orient, move, pointer, button };
}

test('tilt only steers and a thumb can slide through neutral from Gas to Brake', async () => {
  const { input, orient, pointer, button } = phone();
  const ready = input.tilt();
  orient(35, 0);
  assert.equal(await ready, true);
  orient(35, 18);
  const check = (gas, brake) => {
    const state = input.read();
    assert.ok(state.tilt);
    assert.equal(state.gas, gas);
    assert.equal(state.brake, brake);
  };
  check(0, 0);
  pointer('pointerdown', 'gas');
  check(1, 0);
  assert.ok(input.read().steer > 0.7);
  pointer('pointermove', 'gap');
  check(0, 0);
  pointer('pointermove', 'brake');
  check(0, 1);
  assert.equal(button('gas').held, false);
  assert.equal(button('brake').held, true);
  pointer('pointerup', 'gas'); // The original pedal still owns capture.
  check(0, 0);
  pointer('pointerdown', 'gas');
  pointer('pointerdown', 'brake', 2);
  check(0, 1);
  pointer('pointercancel', 'brake', 2);
  check(1, 0);
  input.reset();
  pointer('pointermove', 'gas');
  check(0, 0);
});

test('tilt follows the right edge in portrait and both landscape directions', async () => {
  const { input, win, orient, send } = phone();
  const ready = input.tilt();
  orient(45, 0);
  assert.equal(await ready, true);
  orient(45, 1);
  assert.equal(input.read().steer, 0);
  orient(45, 15);
  assert.ok(input.read().tiltSteer > 0.5);
  input.recenter();
  assert.equal(input.read().steer, 0);
  for (const direction of [1, -1]) {
    win.screen.orientation.angle = direction > 0 ? 90 : 270;
    orient(42, -40 * direction); // Halfway through rotating the device
    orient(0, -60 * direction);
    assert.equal(input.read().steer, 0);
    orient(18 * direction, -60 * direction);
    assert.equal(input.read().steer, 1);
    orient(-18 * direction, -60 * direction);
    assert.equal(input.read().steer, -1);
  }
  assert.equal(input.read().gas, 0);
  send('keydown', { code: 'KeyW' });
  assert.equal(input.read().gas, 1);
  send('keydown', { code: 'ArrowDown' });
  assert.equal(input.read().gas, 0);
  assert.equal(input.read().brake, 1);
  send('blur');
  assert.equal(input.read().steer, 0);
  assert.equal(input.read().brake, 0);
  input.disableTilt();
  orient(10, 5);
  assert.equal(input.read().gas, 0);
});

test('motion works with missing, empty or frozen orientation readings', async () => {
  const { input, orient, move, advance, send } = phone(90);
  const ready = input.tilt();
  orient(null, null);
  orient(0, 0);
  move(0, 0, 0);
  assert.equal(input.read().tilt, false);
  move(8, 0, 6);
  assert.equal(await ready, true);
  orient(0, 0); // A placeholder should not override real motion readings.
  assert.equal(input.read().tiltSource, 'motion');
  send('devicemotion', {
    accelerationIncludingGravity: { x: 8, y: 3, z: 6 },
    acceleration: { x: 0, y: 3, z: 0 },
  });
  assert.equal(input.read().steer, 0);
  move(8, 3, 5);
  assert.ok(input.read().steer > 0);
  orient(-15, -60);
  assert.equal(input.read().tiltSource, 'orientation');
  move(8, 3, 5);
  assert.ok(input.read().steer < 0); // Fresh fused sample has precedence.
  advance(300);
  for (let i = 0; i < 6; i++) {
    move(8, 3, 5);
    orient(-15, -60);
  }
  assert.equal(input.read().tiltSource, 'motion');
  assert.ok(input.read().steer > 0.8);
});

function gravityPhone() {
  const device = phone();
  device.win.GravitySensor = class {
    start() {
      device.sensor = this;
    }
    stop() {
      device.sensor = null;
    }
  };
  return device;
}

test('the Android gravity sensor can supply missing events and stops when disabled', async () => {
  const device = gravityPhone();
  const { input, advance } = device;
  const ready = input.tilt();
  advance(500);
  const { sensor } = device;
  Object.assign(sensor, { x: 0, y: 8, z: 6 }).onreading();
  assert.equal(await ready, true);
  sensor.x = -3;
  sensor.onreading();
  assert.ok(input.read().steer > 0);
  input.disableTilt();
  assert.equal(device.sensor, null);
});

test('gravity takes over when orientation freezes after calibration without motion events', async () => {
  const device = gravityPhone();
  const { input, advance, orient } = device;
  const ready = input.tilt();
  orient(40, 0);
  assert.equal(await ready, true);
  advance(500);
  Object.assign(device.sensor, { x: -3, y: 6, z: 7, timestamp: 500 }).onreading();
  orient(40, 0);
  assert.equal(input.read().tiltSource, 'motion');
  assert.ok(input.read().steer > 0);
  for (let i = 0; i < 4; i++) {
    advance(1000);
    device.sensor.timestamp += 1000;
    device.sensor.onreading(); // Stationary, but a fresh sensor sample.
    assert.equal(input.read().tilt, true);
    assert.equal(input.read().gas, 0);
  }
  device.sensor.onerror({ error: { name: 'NotReadableError' } });
  assert.equal(device.sensor, null);
  assert.equal(input.read().tiltError, 'timeout');
  assert.equal(input.read().gas, 0);
});

test('a failed gravity sensor never cuts off a functioning orientation stream', async () => {
  const device = gravityPhone();
  const { input, advance, orient } = device;
  const ready = input.tilt();
  advance(500);
  Object.assign(device.sensor, { x: 0, y: 8, z: 6 }).onreading();
  assert.equal(await ready, true);
  orient(40, -12);
  device.sensor.onerror({ error: { name: 'NotAllowedError' } });
  assert.equal(input.read().tiltSource, 'orientation');
  assert.ok(input.read().steer < 0);
  assert.equal(input.read().gas, 0);
});

test('stale steering expires even when a frozen reading is repeated', async () => {
  const { input, advance, orient } = phone();
  const ready = input.tilt();
  orient(40, 0);
  assert.equal(await ready, true);
  for (let i = 0; i < 4; i++) {
    advance(1000);
    orient(40 + i, 0); // Changing pitch while holding a straight line.
    assert.equal(input.read().tilt, true);
    assert.equal(input.read().gas, 0);
  }
  orient(43, 15);
  assert.ok(input.read().steer > 0);
  for (let i = 0; i < 4; i++) {
    advance(1000);
    orient(43, 15);
  }
  assert.equal(input.read().gas, 0);
  assert.equal(input.read().steer, 0);
  assert.equal(input.read().tiltError, 'timeout');
});

test('insecure, blocked, denied, unavailable and silent sensors explain why tilt is off', async () => {
  const { win, input, advance } = phone();
  async function refused(error) {
    const ready = input.tilt();
    advance(4000);
    assert.equal(await ready, false);
    assert.equal(input.read().tiltError, error);
    assert.equal(input.read().gas, 0);
  }
  win.isSecureContext = false;
  await refused('insecure');
  win.isSecureContext = true;
  win.document.featurePolicy = { allowsFeature: () => false };
  await refused('policy');
  delete win.document.featurePolicy;
  win.DeviceOrientationEvent.requestPermission = async () => 'denied';
  await refused('denied');
  delete win.DeviceOrientationEvent;
  await refused('timeout');
  delete win.DeviceMotionEvent;
  await refused('unsupported');
});

test('a cancelled permission prompt cannot re-enable tilt', async () => {
  const { win, input, orient } = phone();
  let answer;
  win.DeviceMotionEvent.requestPermission = () => new Promise((resolve) => (answer = resolve));
  const ready = input.tilt();
  input.disableTilt();
  answer('granted');
  assert.equal(await ready, false);
  orient(30, 10);
  assert.equal(input.read().tilt, false);
});
