'use strict';

function createInput(action) {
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

  window.addEventListener('keydown', (event) => {
    if (!bindings[event.code] || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]'))
      return;
    event.preventDefault();
    if (!event.repeat) keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));

  function release(id) {
    const button = touches.get(id);
    if (!button) return;
    touches.delete(id);
    if (![...touches.values()].includes(button)) button.removeAttribute('data-held');
  }
  for (const button of document.querySelectorAll('[data-drive]')) {
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      touches.set(event.pointerId, button);
      button.setAttribute('data-held', '');
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, (event) => release(event.pointerId));
    }
  }
  function held(control) {
    for (const key of keys) if (bindings[key] === control) return 1;
    for (const button of touches.values()) if (button.dataset.drive === control) return 1;
    return 0;
  }

  let enabled = false,
    pending = null,
    timeout,
    attempt = 0;
  let roll = 0,
    centre = 0,
    angle;
  function recenter() {
    centre = roll;
  }
  function orientation({ beta, gamma }) {
    if (!Number.isFinite(beta) || !Number.isFinite(gamma)) return;
    const screenAngle = window.screen?.orientation?.angle ?? window.orientation ?? 0;
    const rad = Math.PI / 180;
    // Gravity along the screen's horizontal axis, positive with the right edge down.
    roll =
      Math.cos(screenAngle * rad) * Math.cos(beta * rad) * Math.sin(gamma * rad) +
      Math.sin(screenAngle * rad) * Math.sin(beta * rad);
    if (!enabled || angle !== screenAngle) recenter();
    angle = screenAngle;
    if (pending) {
      clearTimeout(timeout);
      enabled = true;
      pending(true);
      pending = null;
    }
  }
  function disableTilt() {
    attempt++;
    window.removeEventListener('deviceorientation', orientation);
    clearTimeout(timeout);
    enabled = false;
    pending?.(false);
    pending = null;
  }
  async function tilt() {
    disableTilt();
    const id = attempt;
    const sensor = window.DeviceOrientationEvent;
    if (!sensor) return false;
    try {
      if (sensor.requestPermission && (await sensor.requestPermission()) !== 'granted') return false;
    } catch {
      return false;
    }
    if (attempt !== id) return false;
    return new Promise((resolve) => {
      pending = resolve;
      timeout = setTimeout(disableTilt, 2000);
      window.addEventListener('deviceorientation', orientation);
    });
  }

  function reset() {
    roll = centre;
    keys.clear();
    for (const id of touches.keys()) release(id);
  }
  window.addEventListener('blur', reset);
  document.addEventListener('visibilitychange', reset);

  function axis(value, deadZone) {
    const magnitude = (Math.abs(value) - deadZone) / (1 - deadZone);
    return Math.sign(value) * Math.min(1, Math.max(0, magnitude));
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

    const steer =
      held('right') - held('left') ||
      button(15) - button(14) ||
      axis(pad?.axes[0] ?? 0, 0.14) ||
      (enabled ? axis((roll - centre) / 0.36, 0.13) : 0);
    const brake = Math.max(held('brake'), button(1), button(6), button(13));
    const gas = brake ? 0 : Math.max(+enabled, held('gas'), button(0), button(7), button(12));
    return { steer, gas, brake, pad: !!pad, tilt: enabled };
  }
  return { read, tilt, disableTilt, reset, recenter };
}
