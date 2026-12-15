const topSpeed = 318;
const lane = 3.85;
const step = 1 / 120;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

function seeded(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function at(anchors, z) {
  let lo = 0,
    hi = anchors.length;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (anchors[mid][0] <= z) lo = mid;
    else hi = mid;
  }
  return lo;
}

// Hermite interpolation keeps a steady grade between compatible survey
// anchors, flattening only at a crest or trough.
function elevation(leg, z) {
  const points = leg.elevations;
  const i = at(points, z);
  const [a, h] = points[i];
  if (i + 1 === points.length || z <= a) return h;
  const [b, k] = points[i + 1];
  const slope = (i) => {
    if (!i || i === points.length - 1) return 0;
    const [x, y] = points[i],
      prev = points[i - 1],
      next = points[i + 1];
    const p = (y - prev[1]) / (x - prev[0]),
      q = (next[1] - y) / (next[0] - x);
    return p * q > 0 ? (2 * p * q) / (p + q) : 0;
  };
  const t = (z - a) / (b - a);
  return mix(h, k, ease(t)) + (b - a) * t * (1 - t) * ((1 - t) * slope(i) - t * slope(i + 1));
}

// Interpolate the mapped polyline, extending the tangents for the camera
// behind the start and the runoff beyond the finish. Smooth GPS-scale kinks
// on a uniform grid rather than smoothing away a whole interchange.
const alignments = new WeakMap();
const grid = 4;
function alignment(leg) {
  if (alignments.has(leg)) return alignments.get(leg);
  const points = leg.points;
  const path = [];
  for (let i = -12; i <= Math.ceil(leg.length / grid) + 180; i++) {
    let x = 0,
      z = 0;
    for (let j = -6; j <= 6; j++) {
      const d = (i + j) * grid;
      const k = Math.min(points.length - 2, at(points, d));
      const a = points[k],
        b = points[k + 1],
        t = (d - a[0]) / (b[0] - a[0]);
      const weight = (7 - Math.abs(j)) / 49;
      x += mix(a[1], b[1], t) * weight;
      z += mix(a[2], b[2], t) * weight;
    }
    path.push({ x, z });
  }
  for (let i = 0; i < path.length; i++) {
    const a = path[Math.max(0, i - 3)],
      b = path[Math.min(i + 3, path.length - 1)];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    path[i].dx = (b.x - a.x) / len;
    path[i].dz = (b.z - a.z) / len;
  }
  // Integrate lateral load over the approach, including sharp corners on
  // Naarm Way. Blend the capped values so steering stays progressive.
  const load = path.map((_, i) => {
    const a = path[Math.max(0, i - 13)],
      b = path[Math.min(i + 13, path.length - 1)];
    const angle = Math.atan2(b.dx * a.dz - b.dz * a.dx, b.dx * a.dx + b.dz * a.dz);
    return 1.28 * Math.tanh(angle * 3.5);
  });
  for (let i = 0; i < path.length; i++) {
    const start = Math.max(0, i - 16),
      end = Math.min(path.length, i + 17);
    let sum = 0;
    for (let j = start; j < end; j++) sum += load[j];
    path[i].curve = sum / (end - start);
  }
  alignments.set(leg, path);
  return path;
}
function station(leg, d) {
  const path = alignment(leg),
    u = clamp(d / grid + 12, 0, path.length - 1.01);
  const i = Math.floor(u),
    a = path[i],
    b = path[i + 1],
    t = u - i;
  return { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), y: elevation(leg, d), dx: mix(a.dx, b.dx, t), dz: mix(a.dz, b.dz, t) };
}
function relative(point, across, up = 0, ahead = 0) {
  return [point.x + point.dz * across + point.dx * ahead, point.y + up, point.z - point.dx * across + point.dz * ahead];
}
function bend(leg, d) {
  const path = alignment(leg),
    u = clamp(d / grid + 12, 0, path.length - 1.01),
    i = Math.floor(u);
  return mix(path[i].curve, path[i + 1].curve, u - i);
}

// Packs all keep the same pace, so even after a wreck they'll never bunch up
// into an impassable wall. Stagger pairs and always leave a full lane open.
function trafficFor(length) {
  const rand = seeded(2013);
  const traffic = [];
  for (let z = 68; z < length; z += 130 + 88 * rand()) {
    const line = Math.floor(rand() * 3) - 1;
    const pair = z > 720 && rand() < 0.29;
    const add = (d, l) =>
      traffic.push({
        d,
        x: l * lane,
        model: Math.floor(rand() * 5),
        paint: Math.floor(rand() * 7),
        passed: false,
      });
    add(z, line);
    if (pair) add(z + 5 + rand() * 8, line === 0 ? (rand() < 0.5 ? 1 : -1) : 0);
  }
  return traffic;
}

function newRace(leg) {
  return {
    leg,
    time: 0,
    distance: 0,
    speed: 0,
    peak: 0,
    x: 0,
    steer: 0,
    braking: false,
    traffic: trafficFor(leg.length),
    flow: 0,
    first: 0,
    crash: 0,
    grace: 0,
    hits: 0,
    near: 0,
    chain: 0,
    lastNear: -10,
    score: 0,
    passes: 0,
    scrape: 0,
    finished: false,
  };
}

function impact(r, emit) {
  r.crash = 1.65;
  r.hits++;
  r.chain = 0;
  r.speed *= 0.49;
  r.grace = 3.25;
  emit('crash');
}

// Fixed simulation step, speeds in km/h. Render frames can cover several steps.
function advance(r, input, emit) {
  if (r.finished) return;
  r.time += step;
  r.grace = Math.max(0, r.grace - step);
  r.scrape = Math.max(0, r.scrape - step);
  r.braking = input.brake > 0.1;
  if (r.crash > 0) {
    r.crash = Math.max(0, r.crash - step);
    r.speed *= 1 - step * 0.4;
    r.x *= 1 - step * 2;
    r.steer = 0;
  } else {
    const v = r.speed / topSpeed;
    r.speed = clamp(r.speed + step * (input.gas * (44 - 27 * v) - input.brake * 94 - (1 - input.gas) * 17), 0, topSpeed);
    r.steer = mix(r.steer, input.steer, step * 10);
    r.x += (r.steer * 8.9 * Math.min(1, r.speed / 62) - bend(r.leg, r.distance) * 2.75 * v * v) * step;
    if (Math.abs(r.x) > 5.12) {
      r.x = Math.sign(r.x) * 5.12;
      if (Math.abs(r.steer) > 0.82 && r.speed > 207 && !r.grace) impact(r, emit);
      else {
        if (!r.scrape && r.speed > 65) emit('scrape');
        r.scrape = 0.18;
        // Scraping bleeds speed, but never pins the car against a bend.
        r.speed -= Math.min(Math.max(0, r.speed - 125), step * 128);
      }
    }
  }
  r.peak = Math.max(r.peak, r.speed);
  const delta = (r.speed / 3.6) * step;
  r.distance = Math.min(r.leg.length, r.distance + delta);
  r.score += delta * (r.speed / topSpeed) ** 2;
  r.flow += step * 26;
  const position = r.distance - r.flow;
  // Include traffic that might catch up from behind when the player slows.
  while (r.first && r.traffic[r.first - 1].d > position - 12) r.first--;
  while (r.traffic[r.first]?.d < position - 12) r.first++;
  for (let i = r.first; i < r.traffic.length; i++) {
    const other = r.traffic[i];
    const gap = other.d - position;
    if (gap > 4) break;
    if (other.wrecked) continue;
    if (other.passed && gap > 3) other.passed = false;
    if (other.passed || gap < -3 || r.speed <= 93.6) continue;
    const dx = Math.abs(other.x - r.x);
    if (r.grace) {
      if (gap <= 0) other.passed = true;
    } else if (dx < 1.78) {
      other.wrecked = true;
      impact(r, emit);
    } else if (gap <= 0) {
      other.passed = true;
      if (other.scored) continue;
      other.scored = true;
      r.passes++;
      if (dx < 2.95 && r.speed >= 150) {
        r.chain = r.time - r.lastNear < 5 ? Math.min(5, r.chain + 1) : 1;
        r.lastNear = r.time;
        r.near++;
        r.score += 500 * r.chain;
        emit('near');
      } else {
        r.score += 100;
        emit('pass');
      }
    }
  }
  if (r.distance >= r.leg.length) {
    r.finished = true;
    emit('finish');
  }
}

if (typeof module === 'object') module.exports = { newRace, advance, elevation, bend, station, relative, at, topSpeed, step };
