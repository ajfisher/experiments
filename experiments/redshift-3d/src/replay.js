// Drive at the fixed physics step from the real starting grid. This keeps the
// traffic clock and lane choices identical when scrubbing backwards or replaying.
function replay(leg) {
  const r = newRace(leg),
    frames = [];
  const start = 5625,
    duration = 23,
    hz = 120;
  let target = 0,
    steer = 0;
  // [metres along the road, lateral offset in metres] through the loop.
  const gates = [
    [3450, 3.85],
    [3655, 3.12],
    [3740, -0.55],
    [3798, -0.86],
    [3830, -3.65],
    [3860, -3.7],
    [3880, -0.6],
    [3940, 1.35],
    [3995, 1.9],
    [4125, 1.82],
    [4210, -0.85],
    [4260, -1.35],
    [4310, -2.18],
    [4390, -2.15],
    [4460, 0.82],
    [4545, 0.68],
    [4585, -1.8],
    [4695, -2.15],
    [4780, -2.0],
    [4890, 0.22],
    [4955, 1.3],
    [5025, 1.1],
    [5110, -1.98],
    [5235, -1.95],
    [5290, -0.6],
    [5370, 1.72],
    [5510, 2.16],
    [5620, 1.47],
    [5760, 1.55],
    [5910, 1.97],
  ];

  function drive(n) {
    const d = r.distance,
      rd = section(leg, d),
      turn = turnAdvice(leg, d, r.x);
    if (d <= 3350 && n % 12 === 0) {
      const pos = d - r.flow;
      const pack = r.traffic.filter(c => !c.wrecked && c.d >= pos - 4 && c.d <= pos + 90);
      const occupied = pack.map(c => trafficX(leg, c, c.d + r.flow)).filter(x => x !== null);
      const lanes = Array.from({ length: rd.lanes }, (_, i) => laneCentre(rd, i));
      const allowed = lanes.filter(x => !turn || turn.metres > 150 || (x - turn.boundary) * turn.side < -0.7);
      const choices = allowed.filter(x => occupied.every(y => Math.abs(x - y) > 2));
      target =
        (choices.length ? choices : allowed).sort((a, b) => Math.abs(a - r.x) - Math.abs(b - r.x))[0] ?? rd.centre;
      const delta = target - (r.x + r.steer * 0.95 + (r.yaw * r.speed) / 27);
      steer = Math.abs(delta) < 0.6 ? 0 : Math.sign(delta);
    }
    let gas = 1,
      brake = 0;
    if (d > 3350) {
      if (d >= 3925 && d < 3966) {
        brake = 0.96;
        gas = 0;
      }
      if (d >= 3966 && d < 4070) {
        gas = 0.29;
      }
      const v = r.speed / topSpeed,
        response = 7.5;
      let k = gates.findIndex(pair => pair[0] > d + 23);
      if (k === 0) target = gates[0][1];
      else if (k < 0) target = gates.at(-1)[1];
      else {
        const [a, x] = gates[k - 1],
          [b, y] = gates[k];
        const u = (d + 23 - a) / (b - a);
        target = x + (y - x) * u * u * (3 - 2 * u);
      }
      const ff = (bend(leg, d + 10) * 0.39 * v) / (response * (0.38 - 0.238 * v));
      steer = clamp(ff + (target - r.x) * 0.205 - r.yaw * 1.45 - r.steer * 0.05, -1, 1);
    }
    return { gas, brake, steer };
  }

  for (let n = 0; n < start + duration * hz; n++) {
    // The renderer reads only the immutable traffic paths and paint.
    // The per-frame flow and index position the traffic on each replay.
    if (n >= start && (n - start) % 2 === 0) frames.push({ ...r });
    advance(r, drive(n), () => {});
  }
  if (r.hits || r.misses || frames.length !== duration * 60) throw Error('The route has changed. Check the replay.');
  return frames;
}
