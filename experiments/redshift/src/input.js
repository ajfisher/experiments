'use strict';

function createInput(action, win = window) {
  const { document, navigator } = win;
  const keys = new Set();
  const touches = new Map();
  const bindings = {
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    ArrowUp: 'gas',
    KeyW: 'gas',
    ArrowDown: 'brake',
    KeyS: 'brake',
  };

  win.addEventListener('keydown', (event) => {
    if (
      !bindings[event.code] ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.target?.tagName === 'SELECT' ||
      document.querySelector('dialog[open]')
    )
      return;
    event.preventDefault();
    if (!event.repeat) keys.add(event.code);
  });
  win.addEventListener('keyup', (event) => keys.delete(event.code));

  function release(id) {
    const button = touches.get(id);
    touches.delete(id);
    if (button && ![...touches.values()].includes(button)) button.removeAttribute('data-held');
  }
  function hold(id, button) {
    if (touches.get(id) === button) return;
    release(id);
    touches.set(id, button);
    button?.setAttribute('data-held', '');
  }
  for (const button of document.querySelectorAll('[data-drive]')) {
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      hold(event.pointerId, button);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, (event) => release(event.pointerId));
    }
  }
  // The original pedal keeps capture until lift. Slide through neutral
  // between the pedals without disturbing a second finger on the arrows.
  document.querySelector('#pedals').addEventListener('pointermove', ({ pointerId, clientX, clientY }) => {
    if (!touches.has(pointerId)) return;
    const target = document.elementFromPoint(clientX, clientY);
    hold(pointerId, target?.closest('#pedals button') ?? null);
  });
  function held(control) {
    for (const key of keys) if (bindings[key] === control) return 1;
    for (const button of touches.values()) if (button?.dataset.drive === control) return 1;
    return 0;
  }

  let tiltSource = '',
    tiltError = '',
    attempt = 0;
  let pending, timeout, fallback, gravity;
  let roll = 0,
    centre = 0,
    angle;
  let lastOrientation, lastChange;
  let readings = {};
  const fallbackDelay = 400;
  const signalTimeout = 3000;
  const rad = Math.PI / 180;

  function recenter() {
    centre = roll;
  }

  // Both APIs report device axes. Project the upward vector onto the
  // screen's horizontal axis, positive when the right edge goes down.
  function sample(x, y, source, timestamp) {
    const screenAngle = win.screen?.orientation?.angle ?? win.orientation ?? 0;
    const next = y * Math.sin(screenAngle * rad) - x * Math.cos(screenAngle * rad);
    const now = win.performance.now();
    // A change of pitch counts even when steering stays centred. GravitySensor
    // also provides a hardware sample timestamp for genuinely steady holds.
    const previous = readings[source];
    if (!previous || previous.x !== x || previous.y !== y || timestamp > previous.timestamp) {
      readings[source] = { x, y, timestamp, at: now };
    } else if (now - previous.at > fallbackDelay) return;
    if (source === 'orientation') {
      if (lastOrientation === undefined || Math.abs(next - lastOrientation) > 0.002) {
        lastOrientation = next;
        lastChange = now;
      } else if (tiltSource === 'motion') return;
    } else if (tiltSource === 'orientation' && angle === screenAngle) {
      // Prefer fused angles, unless they have frozen while gravity has moved.
      if (now - lastChange < 250 || Math.abs(next - roll) < 0.06) return;
    }
    if (!tiltSource || angle !== screenAngle) {
      roll = next;
      // A rotation can fire halfway through turning the phone. Avoid
      // calibrating that transient 45-degree angle as straight ahead.
      centre = tiltSource && Math.abs(roll) > 0.12 ? 0 : roll;
    } else {
      // Accelerometer samples are noisier than the fused orientation.
      roll = source === 'orientation' ? next : roll + 0.42 * (next - roll);
    }
    angle = screenAngle;
    tiltSource = source === 'orientation' ? 'orientation' : 'motion';
    if (pending) {
      win.clearTimeout(timeout);
      pending(true);
      pending = null;
    }
  }

  function orientation({ beta, gamma }) {
    if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return;
    // Some browsers send a placeholder before the first actual reading.
    if (lastOrientation === undefined && beta === 0 && gamma === 0) return;
    sample(-Math.cos(beta * rad) * Math.sin(gamma * rad), Math.sin(beta * rad), 'orientation');
  }

  function motion({ accelerationIncludingGravity: vector, acceleration }, source = 'motion') {
    if (!vector) return;
    let { x, y, z } = vector;
    if (![x, y, z].every(Number.isFinite)) return;
    // Remove hand movement if the browser provides linear acceleration too.
    if (acceleration && [acceleration.x, acceleration.y, acceleration.z].every(Number.isFinite)) {
      x -= acceleration.x;
      y -= acceleration.y;
      z -= acceleration.z;
    }
    const strength = Math.hypot(x, y, z);
    if (strength < 5 || strength > 15) return;
    sample(x / strength, y / strength, source, vector.timestamp);
  }

  function stopGravity() {
    if (!gravity) return;
    gravity.onreading = gravity.onerror = null;
    gravity.stop();
    gravity = null;
    delete readings.gravity;
  }

  function disableTilt(error = '') {
    attempt++;
    win.removeEventListener('deviceorientation', orientation);
    win.removeEventListener('devicemotion', motion);
    win.clearTimeout(timeout);
    win.clearTimeout(fallback);
    stopGravity();
    readings = {};
    tiltSource = '';
    tiltError = error;
    lastOrientation = lastChange = undefined;
    pending?.(false);
    pending = null;
    return false;
  }

  function lastEvent() {
    return Math.max(readings.orientation?.at ?? -Infinity, readings.motion?.at ?? -Infinity);
  }

  function gravityError(error) {
    const lost = readings.gravity && win.performance.now() - lastEvent() >= fallbackDelay;
    stopGravity();
    const reason = { NotAllowedError: 'denied', SecurityError: 'policy' }[error.name];
    if (lost || (pending && reason)) disableTilt(reason || 'timeout');
  }

  // Keep checking after calibration. Some devices deliver an initial
  // orientation, then freeze, and may never deliver devicemotion at all.
  function tryGravity() {
    if (!win.GravitySensor || gravity) return;
    const latest = Math.max(lastChange ?? -Infinity, readings.motion?.at ?? -Infinity);
    if (win.performance.now() - latest < fallbackDelay) {
      fallback = win.setTimeout(tryGravity, fallbackDelay);
      return;
    }
    try {
      gravity = new win.GravitySensor({ frequency: 30 });
      gravity.onreading = () => motion({ accelerationIncludingGravity: gravity }, 'gravity');
      gravity.onerror = ({ error }) => gravityError(error);
      gravity.start();
    } catch (error) {
      gravityError(error);
    }
  }

  async function tilt() {
    disableTilt();
    const id = attempt;
    if (win.isSecureContext === false) return disableTilt('insecure');
    const policy = document.permissionsPolicy ?? document.featurePolicy;
    if (policy?.allowsFeature?.('accelerometer') === false) return disableTilt('policy');
    const sensors = [win.DeviceOrientationEvent, win.DeviceMotionEvent];
    if (!sensors.some(Boolean) && !win.GravitySensor) return disableTilt('unsupported');
    // Motion and relative orientation share accelerometer/gyroscope consent.
    // Request it in the tap handler, before yielding the user gesture.
    const sensor = sensors.find((s) => s?.requestPermission);
    let granted;
    try {
      granted = !sensor || (await sensor.requestPermission()) === 'granted';
    } catch {
      granted = false;
    }
    if (attempt !== id) return false;
    if (!granted) return disableTilt('denied');
    return new Promise((resolve) => {
      pending = resolve;
      timeout = win.setTimeout(() => disableTilt('timeout'), signalTimeout);
      fallback = win.setTimeout(tryGravity, fallbackDelay);
      win.addEventListener('deviceorientation', orientation);
      win.addEventListener('devicemotion', motion);
    });
  }

  function reset() {
    roll = centre;
    keys.clear();
    for (const id of touches.keys()) release(id);
  }
  win.addEventListener('blur', reset);
  document.addEventListener('visibilitychange', reset);

  function axis(value, deadZone) {
    const magnitude = (Math.abs(value) - deadZone) / (1 - deadZone);
    return magnitude <= 0 ? 0 : Math.sign(value) * Math.min(1, magnitude);
  }
  let wasStart = false,
    wasA = false;
  function read() {
    let pad;
    try {
      pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard');
    } catch {
      // An embedding page can block the Gamepad API.
    }
    const button = (i) => {
      const b = pad?.buttons[i];
      const value = b?.value ?? Number(!!b?.pressed);
      return value > 0.04 ? value : 0; // Ignore trigger drift.
    };
    const start = button(9) > 0.5,
      a = button(0) > 0.5;
    // Keep edge state across reset so a held Start cannot immediately unpause.
    const pause = start && !wasStart,
      confirm = a && !wasA;
    wasStart = start;
    wasA = a;
    if (pause) action('pause');
    else if (confirm) action('confirm');

    if (tiltSource) {
      const latest = Math.max(lastEvent(), readings.gravity?.at ?? -Infinity);
      if (win.performance.now() - latest >= signalTimeout) disableTilt('timeout');
    }
    // About 1.6° of centre dead zone and 16° for full steering.
    const enabled = !!tiltSource;
    const tiltSteer = enabled ? axis((roll - centre) / 0.28, 0.1) : 0;
    const steer = held('right') - held('left') || button(15) - button(14) || axis(pad?.axes[0] ?? 0, 0.14) || tiltSteer;
    const brake = Math.max(held('brake'), button(1), button(6), button(13));
    const gas = brake ? 0 : Math.max(held('gas'), button(0), button(7), button(12));
    return { steer, gas, brake, pad: !!pad, tilt: enabled, tiltSteer, tiltSource, tiltError };
  }
  return { read, tilt, disableTilt, reset, recenter };
}

if (typeof module === 'object') module.exports = { createInput };
