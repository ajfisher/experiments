const tourColours = ['#ffd473', '#82f8ff', '#ffac7d', '#f399ff', '#fff1cb'];
const tourTitles = ['Route data', '3D mesh', 'Base colours', 'WebGL shading', 'Final frame'];
const tourNotes = [
  'OPENSTREETMAP  /  OSRM',
  'ROAD DECKS + MELBOURNE SKYLINE',
  'COLOUR ON EACH SURFACE',
  'LANE MARKINGS + WINDOWS + TRAFFIC',
  'SKY + CAR + SPEED EFFECTS',
];
const tourCuts = [0, 3.15, 10.85, 13.64, 16.86];
// Start above the interchange and descend into the normal chase camera.
function fly(r, t) {
  const pos = station(route, r.distance),
    follow = ramp(t, 4.4, 10.75),
    k = 1 - ramp(t, 9.15, 12.8);
  const home = { x: -3590 - 40 * ramp(t, 0, 5), z: 806, y: 8 };
  const focus = { x: mix(home.x, pos.x, follow), z: mix(home.z, pos.z, follow), y: mix(home.y, pos.y, follow) };
  const yaw = 1.48 - 1.59 * ramp(t, -1.6, 11.7);
  const pitch = 1.04 - 0.48 * ramp(t, -1.9, 9.55) - 0.21 * ramp(t, 9.55, 12.9);
  const radius = 505 - 260 * ramp(t, -2.6, 9.4) - 175 * ramp(t, 7.4, 12.75);
  return aerial(focus, yaw, pitch, radius, k, 550);
}
// Project the original (unsmoothed) OSM waypoints through the same camera
// as the decks. The 50 m grid sits at the model's zero elevation.
function routePlot(r, t, cam) {
  const turn = cam.yaw,
    tilt = cam.tilt;
  function project(x, y, z) {
    const a = x - cam.eye[0],
      b = y - cam.eye[1],
      c = z - cam.eye[2];
    const side = a * Math.cos(turn) - c * Math.sin(turn),
      forward = a * Math.sin(turn) + c * Math.cos(turn);
    const up = forward * Math.sin(tilt) + b * Math.cos(tilt);
    const depth = forward * Math.cos(tilt) - b * Math.sin(tilt);
    return [W / 2 + (side * cam.f) / depth, H / 2 - (up * cam.f) / depth];
  }
  const projectPoint = ([d, x, z]) => project(x, mix(0, elevation(route, d), ramp(t, 1.7, 3.7)), z);
  const rendered = ramp(t, 2.45, 3.86);
  ctx.save();
  ctx.globalAlpha = 1 - rendered;
  ctx.fillStyle = '#0b1022';
  ctx.fillRect(0, 0, W, H);
  ctx.lineWidth = 1;
  for (let n = -10; n <= 10; n++) {
    ctx.strokeStyle = n % 2 === 0 ? '#253551' : '#182541';
    ctx.beginPath();
    ctx.moveTo(...project(-3600 + n * 50, 0, 150));
    ctx.lineTo(...project(-3600 + n * 50, 0, 1450));
    ctx.moveTo(...project(-4200, 0, 800 + n * 50));
    ctx.lineTo(...project(-3000, 0, 800 + n * 50));
    ctx.stroke();
  }
  const path = route.points.filter(([d]) => d >= 3100 && d <= 5090).map(projectPoint);
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ff4169';
  ctx.beginPath();
  for (const pt of path) ctx.lineTo(...pt);
  ctx.stroke();
  for (const [x, y] of path) {
    ctx.beginPath();
    ctx.arc(x, y, 3.7, 0, 2 * Math.PI);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#0a192e';
    ctx.fillStyle = '#9efaff';
    ctx.fill();
    ctx.stroke();
  }
  const point = station(route, r.distance);
  const [x, y] = projectPoint([r.distance, point.x, point.z]);
  const g = ctx.createRadialGradient(x, y, 1, x, y, 27);
  g.addColorStop(0, '#ffdc7b');
  g.addColorStop(1, '#ff4a3100');
  ctx.fillStyle = g;
  ctx.fillRect(x - 28, y - 28, 56, 56);
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, 2 * Math.PI);
  ctx.fillStyle = '#fff4ca';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#fff4ca';
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.restore();
}
function tour(i) {
  const t = i / 60,
    r = states[i];
  const cam = t < 12.8 ? fly(r, t) : null;
  const phase = tourCuts.findLastIndex(x => x <= t);
  if (t < 9.99) {
    display(i, 3, 3, 1, cam);
    if (t < 3.86) routePlot(r, t, cam);
  } else if (t < 11.72) {
    display(i, 3, 2, 1 - ramp(t, 9.99, 11.72), cam);
  } else if (t < 14.49) {
    display(i, 2, 1, 1 - ramp(t, 12.8, 14.49), cam);
  } else {
    display(i, 1, 0, 1 - ramp(t, 15.92, 17.8));
  }
  return phase;
}
