const $ = id => document.getElementById(id);
const frame = $('screen');
const W = frame.width,
  H = frame.height;
const ctx = frame.getContext('2d', { alpha: false });
const layer = document.createElement('canvas');
layer.width = W;
layer.height = H;
const c2 = layer.getContext('2d', { alpha: false });
ctx.imageSmoothingEnabled = c2.imageSmoothingEnabled = false;

const route = legs[0],
  total = 23 * 60;
const ramp = (value, lo, hi) => ease(clamp((value - lo) / (hi - lo), 0, 1));
const km = r => (r.distance / 1000).toFixed(2) + ' KM';
const heightLabel = r => elevation(route, r.distance).toFixed(1) + ' M';
let states,
  submitted = 0,
  renderRoad;

function prepare() {
  states = replay(route);
  worldCanvas = document.createElement('canvas');
  if (!worldCanvas.getContext('webgl2', { antialias: false, alpha: true }))
    throw Error('Enable WebGL 2 to explore this scene.');
  renderRoad = trackRenderer(W, H, lights.sunset, route);
  worldCanvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    frame.dispatchEvent(new Event('lostframe'));
    $('error').hidden = false;
    $('error').textContent = 'Graphics paused. Waiting for WebGL to recover…';
  });
  worldCanvas.addEventListener('webglcontextrestored', () => {
    renderRoad = trackRenderer(W, H, lights.sunset, route);
    $('error').hidden = true;
    frame.dispatchEvent(new Event('restoreframe'));
  });
}

function aerial(centre, yaw, theta, radius, blend = 1, f = 587) {
  const arm = radius * Math.cos(theta);
  return {
    eye: [centre.x - Math.sin(yaw) * arm, centre.y + radius * Math.sin(theta), centre.z - Math.cos(yaw) * arm],
    tilt: theta * blend,
    blend,
    yaw,
    f,
  };
}

// The chase camera is already set by the game. Orbit around a point in local
// metres with an ordinary perspective lens, or ease into chase for a fly-in.
function inspectionCamera(gl, uniform) {
  const pass = uniform('pass'),
    tilt = uniform('tilt'),
    lift = uniform('lift');
  const eye = uniform('eye'),
    forward = uniform('forward'),
    lens = uniform('lens');
  return (stage, cam, chase, heading, f, cy) => {
    const k = cam?.blend ?? 0;
    gl.uniform1i(pass, stage);
    gl.uniform1f(tilt, cam?.tilt ?? 0);
    gl.uniform1f(lift, k);
    if (k) {
      const diff = heading - cam.yaw;
      const angle = cam.yaw + (1 - k) * Math.atan2(Math.sin(diff), Math.cos(diff));
      const fl = mix(f, cam.f, k);
      gl.uniform3fv(
        eye,
        chase.map((v, i) => mix(v, cam.eye[i], k)),
      );
      gl.uniform2f(forward, Math.sin(angle), Math.cos(angle));
      gl.uniform3f(lens, (fl * 2) / W, (fl * 2) / H, mix(1 - (2 * cy) / H, 0, k));
    }
    return k;
  };
}

function drawWorld(c, stage) {
  const bg = c.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, stage === 3 ? '#080d22' : '#151529');
  bg.addColorStop(0.43, stage === 3 ? '#182844' : '#494259');
  bg.addColorStop(1, '#0a0d20');
  c.fillStyle = bg;
  c.fillRect(-W, -H, W * 3, H * 3);
  c.drawImage(worldCanvas, 0, 0);
}

// 3 = mesh, 2 = unshaded surfaces, 1 = WebGL with materials, 0 = final scene.
function paintPass(c, r, type, cam) {
  submitted = 0;
  renderRoad(c, r, false, type, cam);
  if (type === 0) {
    c.fillStyle = '#10071910';
    for (let y = 0; y < H; y += 3) c.fillRect(0, y, W, 1);
  }
}

function display(i, left, right = left, split = 1, cam = null) {
  const r = states[i];
  if (left === right || split >= 1) paintPass(ctx, r, left, cam);
  else if (split <= 0) paintPass(ctx, r, right, cam);
  else {
    paintPass(ctx, r, left, cam);
    paintPass(c2, r, right, cam);
    const x = Math.round(split * W);
    if (x < W) ctx.drawImage(layer, x, 0, W - x, H, x, 0, W - x, H);
    ctx.fillStyle = '#fff5d9';
    ctx.fillRect(x - 1, 0, 2, H);
  }
  return r;
}
