import * as THREE from 'three';
import { Engine } from './engine.js';
import { Sky } from './sky.js';
import { world, loadWorld, setSurfaceUniforms, G_U, groundH, sdf, floorAt, rawH, openRoads } from './world.js';
import { Terrain } from './terrain.js';
import { buildRoads } from './roads.js';
import { buildBuildings } from './buildings.js';
import { buildAirfield } from './airfield.js';
import { buildScenery } from './scenery.js';
import { buildLamps } from './lamps.js';
import { Fleet, startFlights } from './fleet.js';
import { Traffic } from './traffic.js';
import { Player } from './player.js';
import { Sfx } from './audio.js';
import { UI, sydOffset } from './ui.js';
import { TYPES } from './planes.js';
import { toWorld, feedsReady } from './geo.js';
import { flightLabel, weatherOf } from './feed.js';
import { profile } from './graphics.js';
const $ = (s) => document.querySelector(s),
  intro = $('#intro'),
  bar = $('#load i'),
  txt = $('#load span');
intro.classList.add('dark');
const stage = async (f, t) => {
  bar.style.width = f * 100 + '%';
  txt.textContent = t;
  await new Promise((r) => {
    requestAnimationFrame(() => setTimeout(r, 0));
    setTimeout(r, 120);
  });
};
const app0 = { cap: 60 }; // the display's own refresh rate, measured before anything is drawn
const displayRate = () =>
  new Promise((r) => {
    const d = [];
    let l = 0;
    const f = (t) => {
      if (l) d.push(t - l);
      l = t;
      if (d.length < 24) requestAnimationFrame(f);
      else {
        d.sort((a, b) => a - b);
        r(Math.min(120, 1000 / Math.max(4, d[8])));
      }
    };
    requestAnimationFrame(f);
    setTimeout(() => r(60), 1500);
  });
let flights;
async function boot() {
  let eng;
  try {
    eng = new Engine($('#gl'));
  } catch (e) {
    txt.textContent = 'This browser could not start WebGL 2. Turn on hardware acceleration, then reload.';
    throw e;
  }
  flights = startFlights();
  app0.cap = await displayRate();
  await stage(0.04, 'Loading terrain and airfield data');
  let n = 0;
  await loadWorld(() => {
    bar.style.width = 4 + ++n * 2.75 + '%';
  });
  setSurfaceUniforms();
  await stage(0.38, 'Lighting the sky');
  const sky = new Sky(eng);
  await stage(0.42, 'Laying roads and tunnels');
  const ter = new Terrain(eng),
    roads = await buildRoads(eng.scene);
  await stage(0.52, 'Raising buildings');
  const bld = await buildBuildings(eng.scene);
  await stage(0.68, 'Painting runways and taxiways');
  const af = buildAirfield(eng.scene, eng);
  await stage(0.78, 'Planting trees');
  const scn = buildScenery(eng.scene, eng),
    lamps = buildLamps(eng.scene, eng, af.masts);
  {
    const t = performance.now(),
      n = openRoads();
    world.opened = [n, Math.round(performance.now() - t)];
  }
  await stage(0.88, 'Placing airport traffic');
  const cam = eng.camera,
    opt = { time: 'live', hour: 12, wx: 'live', q: profile };
  const fleet = new Fleet(eng, flights),
    traffic = new Traffic(eng, fleet),
    sfx = new Sfx(),
    player = new Player(eng, fleet, traffic, sky, sfx);
  player.tower = af.group.userData.cab.clone();
  const WX = {
    clear: {
      wdir: 40,
      wspd: 8,
      visib: '6+',
      temp: 26,
      dewp: 14,
      altim: 1018,
      clouds: [],
      rawOb: 'Clear, light north-easterly',
    },
    cloud: {
      wdir: 160,
      wspd: 14,
      visib: '6+',
      temp: 21,
      dewp: 13,
      altim: 1015,
      clouds: [{ cover: 'BKN', base: 3500 }],
      rawOb: 'Broken cloud at 1,070 m',
    },
    rain: {
      wdir: 180,
      wspd: 18,
      wgst: 27,
      visib: '3',
      temp: 17,
      dewp: 15,
      altim: 1008,
      clouds: [{ cover: 'OVC', base: 1600 }],
      rawOb: 'Low cloud with RA ',
    },
    storm: {
      wdir: 220,
      wspd: 30,
      wgst: 46,
      visib: '2',
      temp: 18,
      dewp: 17,
      altim: 1001,
      clouds: [{ cover: 'OVC', base: 2200 }],
      rawOb: 'Thunderstorm +TSRA ',
    },
    fog: {
      wdir: 270,
      wspd: 2,
      visib: '0.25',
      temp: 11,
      dewp: 11,
      altim: 1022,
      clouds: [{ cover: 'FEW', base: 6000 }],
      rawOb: 'Fog, visibility 400 m',
    },
  };
  const road = (x, z, y) => {
    let b = null,
      bd = 1e9;
    for (const r of world.roads) {
      if (r.a || r.t || r.w < 5) continue;
      for (let i = 0; i + 5 < r.p.length; i += 3) {
        const d = Math.hypot(r.p[i] - x, r.p[i + 1] - z) + (/service/.test(r.c) ? 12 : 0);
        if (d < bd) {
          bd = d;
          b = [r, i];
        }
      }
    }
    const [r, i] = b,
      h = Math.atan2(r.p[i + 3] - r.p[i], -(r.p[i + 4] - r.p[i + 1])),
      o = traffic.laneOff({ r }, 1, 0);
    return { x: r.p[i] - Math.cos(h) * o, z: r.p[i + 1] - Math.sin(h) * o, y: r.p[i + 2] + 0.3, h };
  };
  const clearSpot = (cx, cz, R, need = 13) => {
    let b = null,
      bs = -1e9;
    for (let i = 0; i < 700; i++) {
      const a = i * 2.39996,
        d = R * Math.sqrt(i / 700),
        x = cx + Math.cos(a) * d,
        z = cz + Math.sin(a) * d;
      if (sdf(2, x, z) > -need * 0.6 || sdf(6, x, z) < need || sdf(1, x, z) < 3) continue;
      let m = 60;
      for (const s of fleet.scenery) if (!s.hide) m = Math.min(m, Math.hypot(s.pos.x - x, s.pos.z - z) - s.r);
      for (const p of fleet.map.values())
        if (p.init && p.gnd) m = Math.min(m, Math.hypot(p.pos.x - x, p.pos.z - z) - (TYPES[p.type]?.b || 20) / 2);
      if (m < 4) continue;
      const sc = -Math.abs(m - 14) * 2 - d * 0.06;
      if (sc > bs) {
        bs = sc;
        b = [x, z];
      }
    }
    return b || [cx, cz];
  };
  const H7 = world.air.helipads.find((h) => h.ref === 'H7').c,
    brt = toWorld(151.1588, -33.9553);
  const places = [
    { n: 'International apron, T1', f: 'apron', x: -700, z: -1060 },
    { n: 'International terminal entrance', f: 'road', x: -1140, z: -1514 },
    { n: 'Domestic terminals, T2 and T3', f: 'road', x: 470, z: -1450 },
    { n: 'General Aviation helipads', x: H7[0] - 14, z: H7[1] + 8, yaw: 0.9 },
    { n: 'Runway 34L threshold', x: 270, z: 2015, yaw: 0 },
    { n: 'Runway 16R threshold', x: -560, z: -1830, yaw: 2.6 },
    { n: 'Lady Robinsons Beach', x: brt[0], z: brt[1], yaw: 0.5 },
    { n: 'Port Botany', f: 'road', x: 2450, z: 2500 },
    { n: 'Watch from the control tower', f: 'tower' },
  ];
  // The runway end that points into the wind, with nobody live on it or about to use it
  const runway = () => {
    const wd = ((sky.wx.wdir || 0) * Math.PI) / 180,
      ws = sky.wx.wspd || 0;
    let b = null,
      bs = -1e9;
    for (const r of world.air.runways)
      for (const [id, s, e, dp] of [
        [r.ids[0], r.a, r.b, r.disp[0]],
        [r.ids[1], r.b, r.a, r.disp[1]],
      ]) {
        const h = Math.atan2(e[0] - s[0], -(e[1] - s[1])),
          ux = Math.sin(h),
          uz = -Math.cos(h);
        let sc = Math.cos(wd - h) * ws * 3 + r.len / 200;
        for (const p of fleet.map.values()) {
          if (!p.init || p.type === 'VEH') continue;
          const al = (p.pos.x - s[0]) * ux + (p.pos.z - s[1]) * uz,
            la = Math.abs((p.pos.x - s[0]) * uz - (p.pos.z - s[1]) * ux);
          if (p.gnd) {
            if (la < 45 && al > -60 && al < r.len + 60) sc -= al < 900 ? 120 : 60;
          } else if (la < 700 + Math.max(0, -al) * 0.08 && al > -9000 && al < r.len + 2500 && p.pos.y < 900)
            sc -= 60 * (1 - Math.max(0, -al) / 12000);
        }
        if (sc > bs) {
          bs = sc;
          const d = dp + 70;
          b = { id, x: s[0] + ux * d, z: s[1] + uz * d, h };
        }
      }
    return b;
  };
  const app = (window.SYD = {
    eng,
    sky,
    ter,
    fleet,
    traffic,
    player,
    sfx,
    opt,
    places,
    world,
    THREE,
    fps: 60,
    metar: null,
    now() {
      const d = new Date();
      if (opt.time === 'live') return d;
      const o = sydOffset(d),
        L = +d + o,
        day = Math.floor(L / 864e5) * 864e5;
      return new Date(day + opt.hour * 36e5 - o);
    },
    weather(k) {
      opt.wx = k;
      sky.setWeather(
        k === 'live' && app.metar ? app.metar : { ...(WX[k] || WX.clear), obsTime: Date.now() / 1000 },
      );
    },
    quality(q) {
      if (q === profile || !['low', 'laptop', 'high'].includes(q)) return;
      const url = new URL(location.href);
      url.searchParams.set('quality', q);
      location.assign(url);
    },
    go(p) {
      if (player.mode === 'fly' && player.veh.kind === 'jet' && /^Runway/.test(p.n)) return app.jet();
      if (p.f === 'tower') return player.startWatch(null, 4);
      if (player.mode === 'watch') player.stopWatch();
      if (p.f === 'road' && player.mode !== 'fly') {
        const r = road(p.x, p.z);
        if (player.mode === 'walk') {
          let q = r;
          for (let i = 0; i < 40; i++) {
            const a = i * 0.9,
              d = 5 + i * 0.3,
              x = r.x + Math.cos(a) * d,
              z = r.z + Math.sin(a) * d;
            if (sdf(7, x, z) > 1 && sdf(6, x, z) > 1 && Math.abs(groundH(x, z) - r.y) < 1.2) {
              q = { x, z, y: groundH(x, z) + 0.3, h: r.h };
              break;
            }
          }
          player.teleport(q.x, q.z, q.h, q.y);
        } else player.teleport(r.x, r.z, r.h, r.y);
      } else if (p.f === 'apron') {
        const [x, z] = clearSpot(p.x, p.z, 220);
        player.teleport(x, z, look(x, z));
      } else player.teleport(p.x, p.z, p.yaw);
    },
    jump(x, z) {
      player.teleport(x, z);
      ui.toast(
        player.mode === 'fly' && player.veh.kind === 'jet'
          ? 'You are in the air above that spot.'
          : player.mode === 'drive'
            ? 'Moved your vehicle. Press R to get onto the nearest road.'
            : 'Moved.',
      );
    },
    // What the flight card's third button will do, given where you are now and whether the flight is in the air
    // Puts the jet on a runway with you in it. There is only ever one.
    jet() {
      if (player.mode === 'watch') player.stopWatch();
      if (player.mode === 'fly' && player.veh.kind === 'heli' && !player.veh.ground) {
        ui.toast('Land the helicopter first.');
        return null;
      }
      if (player.mode !== 'walk' && player.veh.kind !== 'jet') {
        if (Math.abs(player.veh.u || 0) > 3) {
          ui.toast('Stop your vehicle first.');
          return null;
        }
        player.exit();
      }
      const q = runway();
      let v = player.vehicles.find((o) => o.kind === 'jet');
      if (v) v.place(q.x, q.z, q.h);
      else v = player.addVehicle('jet', q.x, q.z, q.h);
      v.fx.tyre = tyre;
      if (player.veh !== v) player.enter(v);
      player.snap = true;
      ui.toast(
        `Lined up on runway ${q.id} with the engines running. Hold Space for full power, and at 260 km/h hold S to lift off.`,
        8000,
      );
      return v;
    },
    nearLabel(p) {
      const m = player.mode === 'watch' ? player.back.mode : player.mode;
      return !p.gnd ? 'Fly alongside' : m === 'fly' ? 'Land nearby' : m === 'drive' ? 'Drive to it' : 'Walk to it';
    },
    beside(p, need) {
      // clear ground near an aircraft, front quarter first, with nothing between you and it
      const T = TYPES[p.type] || { L: 6, b: 3 },
        near = [...fleet.map.values()]
          .filter((q) => q !== p && q.init && q.gnd && q.type !== 'VEH')
          .map((q) => [q.pos, q.type])
          .concat(fleet.scenery.filter((q) => !q.hide).map((q) => [q.pos, q.type]))
          .filter(([q]) => q.distanceTo(p.pos) < 220);
      for (const gap of [9, 16, 26, 40])
        for (const a of [40, -40, 65, -65, 20, -20, 95, -95, 130, -130, 160, -160]) {
          const r = (a * Math.PI) / 180,
            d = Math.hypot((Math.cos(r) * T.L) / 2, (Math.sin(r) * T.b) / 2) + gap + need * 0.5,
            b = p.hdg + r,
            dx = Math.sin(b),
            dz = -Math.cos(b),
            x = p.pos.x + dx * d,
            z = p.pos.z + dz * d;
          if (rawH(x, z) < 0.2 || sdf(6, x, z) < need) continue;
          let ok = near.every(
            ([q, t]) =>
              Math.hypot(q.x - x, q.z - z) > Math.max(TYPES[t]?.b || 12, TYPES[t]?.L || 12) / 2 + need * 0.6,
          );
          for (let k = 0.35; ok && k < 1; k += 0.13)
            if (sdf(6, p.pos.x + dx * d * k, p.pos.z + dz * d * k) < 0.3) ok = false;
          if (ok) return [x, z, Math.atan2(-dx, dz)];
        }
      return null;
    },
    goNear(p) {
      const name = flightLabel(p.a),
        m = player.mode === 'watch' ? player.back.mode : player.mode;
      if (p.gnd && m === 'fly' && (player.mode === 'watch' ? player.back.veh : player.veh).kind === 'jet') {
        if (player.mode === 'watch') player.stopWatch();
        player.teleport(p.pos.x - Math.sin(player.veh.hdg) * 1600, p.pos.z + Math.cos(player.veh.hdg) * 1600);
        ui.toast(`${name} is straight ahead, on the ground.`);
        return;
      }
      if (p.gnd) {
        const q = this.beside(p, m === 'fly' ? 11 : m === 'drive' ? 4 : 1.5);
        if (!q) {
          ui.toast(`There is no clear ground beside ${name}. Following it instead.`);
          if (player.mode !== 'watch') player.startWatch(p, 0);
          return;
        }
        if (player.mode === 'watch') player.stopWatch();
        if (m === 'fly') {
          player.veh.ground = true;
          player.veh.pitch = player.veh.roll = 0;
        }
        player.teleport(...q);
        player.pitch = m === 'walk' ? 0.06 : 0;
        ui.toast(
          m === 'walk'
            ? `You are on foot beside ${name}.`
            : m === 'drive'
              ? `You have driven up to ${name}. Press F to get out.`
              : `You have landed beside ${name}. Press F to get out.`,
        );
        return;
      }
      if (player.mode === 'watch') player.stopWatch();
      const T = TYPES[p.type] || { L: 14, b: 12 },
        s = Math.sin(p.hdg),
        k = Math.cos(p.hdg),
        back = T.L * 0.5 + 55,
        side = T.b * 0.5 + 28,
        x = p.pos.x - s * back + k * side,
        z = p.pos.z + k * back + s * side;
      if (p.gs > 60 || player.veh?.kind === 'jet') {
        // too fast for the helicopter: join up in the jet
        if (player.mode === 'fly' && player.veh.kind === 'heli') {
          const o = player.veh;
          o.vel.set(0, 0, 0);
          o.pos.y = floorAt(o.pos.x, o.pos.z, o.pos.y, 1).y;
          o.ground = true;
          o.running = false;
        }
        if (player.mode === 'drive') {
          player.veh.u = player.veh.w = 0;
          player.veh.on = false;
        }
        let v = player.vehicles.find((o) => o.kind === 'jet') || player.addVehicle('jet', x, z, p.hdg);
        v.fx.tyre = tyre;
        if (player.veh !== v) player.enter(v);
        const V = Math.max(72, p.gs);
        v.launch(x, Math.max(groundH(x, z) + 60, p.pos.y + 4), z, p.trk || p.hdg, V, 0.35);
        if (V < 120) v.gearT = v.gearP = v.flapT = v.flap = 1;
        v.gt = Math.max(-0.12, Math.min(0.2, Math.atan2(p.vs || 0, V)));
        v.aim(v.gt);
        v.hold = V;
        player.snap = true;
        ui.toast(
          `You are flying beside ${name} in the F/A-18 and matching its speed. Touch Space or Shift to take over the throttle.`,
          7000,
        );
        return;
      }
      if (player.mode !== 'fly') {
        if (player.mode === 'drive') {
          player.veh.u = player.veh.w = 0;
          player.veh.on = false;
        }
        player.enter(
          player.vehicles.find((v) => v.kind === 'heli' && v.spare) ||
            Object.assign(player.addVehicle('heli', x, z, p.hdg, '#d8161d', '#f3f4f4'), { spare: true }),
        );
      }
      const v = player.veh,
        sp = Math.min(p.gs, 66);
      v.running = true;
      v.nr = 1;
      v.ground = false;
      v.pos.set(x, Math.max(groundH(x, z) + 45, p.pos.y + 6), z);
      v.hdg = p.hdg - 0.12;
      v.pitch = v.roll = v.yr = 0;
      v.vel.set(Math.sin(p.hdg) * sp, 0, -Math.cos(p.hdg) * sp);
      player.snap = true;
      ui.toast(
        p.gs > 72
          ? `You are flying beside ${name} in the helicopter. It is faster than you, so it will pull ahead.`
          : `You are flying beside ${name} in the helicopter.`,
        6000,
      );
    },
    bring(kind) {
      if (kind === 'jet') {
        this.jet();
        return;
      }
      if (player.mode === 'fly' && player.veh.kind === 'jet' && !(player.veh.ground && player.veh.V < 1)) {
        ui.toast('Land and stop the jet first, or press R to go straight back to the runway.');
        return;
      }
      if (player.mode === 'watch') player.stopWatch();
      if (player.mode === 'fly' && !player.veh.ground) {
        ui.toast('Land the helicopter first.');
        return;
      }
      if (player.mode !== 'walk') {
        if (Math.abs(player.veh.u || 0) > 3) {
          ui.toast('Stop your vehicle first.');
          return;
        }
        player.exit();
      }
      const s = Math.sin(player.yaw),
        k = Math.cos(player.yaw),
        need = kind === 'heli' ? 9 : 5;
      let q = null;
      for (let i = 0; i < 24 && !q; i++) {
        const a = player.yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.3,
          d = need + 2 + (i > 12 ? 8 : 0),
          x = player.pos.x + Math.sin(a) * d,
          z = player.pos.z - Math.cos(a) * d;
        if (sdf(6, x, z) > need * 0.6 && rawH(x, z) > 0.2) q = [x, z];
      }
      if (!q) {
        ui.toast('There is no room here. Move to open ground.');
        return;
      }
      const v = player.addVehicle(kind, q[0], q[1], player.yaw, '#d8161d', '#f3f4f4');
      player.enter(v);
    },
  });
  const look = (x, z) => {
    let b = null,
      bd = 1e9;
    for (const o of [
      ...fleet.scenery.filter((s) => !s.hide),
      ...[...fleet.map.values()].filter((p) => p.init && p.gnd),
    ]) {
      const d = Math.hypot(o.pos.x - x, o.pos.z - z) - (TYPES[o.type]?.L || 10) * 0.4;
      if (d < bd) {
        bd = d;
        b = o;
      }
    }
    return b ? Math.atan2(b.pos.x - x, -(b.pos.z - z)) : 0;
  };
  const tyre = (v) => {
    const s = Math.sin(v.hdg),
      k = Math.cos(v.hdg);
    for (let i = 0; i < 30; i++) {
      const q = fleet.pf.a[fleet.pf.i++ % fleet.pf.n],
        o = i % 2 ? 1.57 : -1.57,
        b = Math.random() * 5;
      q.l = 1;
      q.s = 0.8 + Math.random();
      q.p.set(v.pos.x + k * o - s * b, v.pos.y + 0.4, v.pos.z + s * o + k * b);
      q.v.set(s * v.V * 0.2 * Math.random(), 0.8 + Math.random(), -k * v.V * 0.2 * Math.random());
    }
    sfx.chirp(20);
  };
  player.app = app;
  player.onRunway = () => app.jet();
  // Weather remains controllable if the optional report is unavailable. A
  // timeout or missing feed must never hold up the first frame.
  let weatherDue = 0;
  const liveWeather = async () => {
    if (document.hidden || Date.now() < weatherDue) return;
    weatherDue = Date.now() + 240000;
    let report = null;
    try {
      const response = await fetch('/yssy/api/weather', { redirect: 'error', signal: AbortSignal.timeout(6000) });
      if (response.ok) report = weatherOf(await response.json(), Date.now());
    } catch {
      /* Use simulated conditions until the next report. */
    }
    app.metar = report;
    if (opt.wx === 'live') app.weather('live');
  };
  app.weather('live');
  const ui = (app.ui = new UI(app));
  feedsReady.then((enabled) => {
    if (enabled) {
      flights.enableLookups();
      liveWeather();
      setInterval(liveWeather, 240000);
      document.addEventListener('visibilitychange', liveWeather);
    } else {
      if (opt.wx === 'live') app.weather('clear');
      $('#o-wx option[value="live"]').remove();
      $('#o-wx').value = opt.wx;
    }
  });
  // ---- starting fleet: a car and an airfield ute on the T1 apron, two helicopters on the GA pads, cars at each terminal
  fleet.update(0, cam, sky.wx, 0);
  const [ax, az] = clearSpot(-700, -1060, 260);
  const yaw = look(ax, az);
  player.pos.set(ax, groundH(ax, az), az);
  player.yaw = yaw;
  const off = (r, f) => [ax + Math.cos(yaw) * r + Math.sin(yaw) * f, az + Math.sin(yaw) * r - Math.cos(yaw) * f];
  const park = (k, r, f, h, ...c) => {
    const [x, z] = off(r, f);
    return player.addVehicle(k, x, z, yaw + h, ...c);
  };
  park('ute', 4.5, 1.5, 0.3);
  const sedan = park('sedan', -5, 0, -0.4);
  park('heli', 2, -19, 0.5, '#d8161d', '#f3f4f4');
  const heli = player.addVehicle('heli', H7[0], H7[1], -0.9, '#17324f', '#eceeee');
  for (const [k, x, z] of [
    ['suv', -1140, -1514],
    ['bus', 470, -1450],
  ]) {
    const r = road(x, z),
      o = 3.4,
      a = 24;
    player.addVehicle(
      k,
      r.x - Math.cos(r.h) * o + Math.sin(r.h) * a,
      r.z - Math.sin(r.h) * o - Math.cos(r.h) * a,
      r.h,
    );
  }
  // ---- input
  const cv = $('#gl'),
    K = player.keys;
  let started = false,
    lock = false,
    drag = null;
  const typing = () =>
    /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName) &&
    document.activeElement.type !== 'range' &&
    document.activeElement.type !== 'checkbox';
  addEventListener('keydown', (e) => {
    if (!started || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Escape') {
      for (const p of ['map', 'opts', 'garage', 'help']) ui.open(p, false);
      document.activeElement?.blur();
      return;
    }
    if (typing()) return;
    if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      if (e.code === 'Space' && document.activeElement?.tagName === 'BUTTON') return;
      e.preventDefault();
    }
    if (e.repeat) return;
    K.add(e.code);
    if (e.code === 'Tab') ui.open('flights');
    else if (e.code === 'KeyM') ui.open('map');
    else if (e.code === 'KeyO') ui.open('opts');
    else if (e.code === 'KeyG') ui.open('garage');
    else if (e.code === 'Slash' || (e.code === 'KeyH' && player.mode !== 'drive')) ui.open('help');
    else if (e.code === 'KeyV') ui.sound();
    else if (e.code === 'KeyN') {
      ui.labels = !ui.labels;
      $('#o-lab').checked = ui.labels;
    } else if (e.code === 'KeyP') {
      ui.hidden = !ui.hidden;
      $('#ui').hidden = ui.hidden;
      ui.layout();
    } else player.action(e.code);
  });
  addEventListener('keyup', (e) => K.delete(e.code));
  addEventListener('blur', () => K.clear());
  document.addEventListener('pointerlockchange', () => {
    lock = document.pointerLockElement === cv;
    if (!lock) K.clear();
  });
  cv.addEventListener('pointerdown', (e) => {
    if (!started) return;
    document.activeElement?.blur();
    drag = { x: e.clientX, y: e.clientY, mv: 0, was: lock };
    if (!lock) cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', (e) => {
    if (lock) player.mouse(e.movementX, e.movementY);
    else if (drag) {
      drag.mv += Math.abs(e.movementX) + Math.abs(e.movementY);
      player.mouse(e.movementX * 1.5, e.movementY * 1.5);
    }
  });
  cv.addEventListener('pointerup', (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.mv > 6 && !d.was) return;
    const p = d.was ? ui.pick(innerWidth / 2, innerHeight / 2) : ui.pick(e.clientX, e.clientY);
    if (p) {
      ui.select(p);
      return;
    }
    if (!d.was && player.mode !== 'watch') cv.requestPointerLock?.()?.catch?.(() => {});
  });
  cv.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      player.wheel(e.deltaY);
    },
    { passive: false },
  );
  // ---- loop
  let clock = 0,
    last = performance.now(),
    leaf = 0;
  const fwd = new THREE.Vector3(),
    orbit = { a: 0 };
  eng.beforeFinal = (r, c) => sky.clouds(clock, r, c);
  const puff = fleet.puff.bind(fleet);
  fleet.puff = (p) => {
    puff(p);
    sfx.chirp(p.dist);
  };
  fleet.extraLights = () => {
    if (started) player.update(app.dt, clock);
    const f = player.focus(),
      v = player.veh;
    traffic.update(
      app.dt,
      cam,
      started ? { x: f.x, y: f.y, z: f.z, r: player.mode === 'drive' ? 2.4 : 0.9 } : null,
      clock,
      sky.lampOn,
    );
  };
  // Automatic quality: draw fewer pixels when frames are slow, but only if that helps. A browser holding a background window to 30 frames a second is not a slow computer.
  const aq = { bad: 0, good: 0, wait: 0, from: null, up: 1e9, max: eng.quality.scale },
    autoQ = (dt) => {
      const Q = eng.quality,
        goal = Math.min(60, app0.cap);
      aq.up += dt;
      if ((aq.wait -= dt) > 0) return;
      aq.bad = app.fps < goal * 0.82 ? aq.bad + dt : Math.max(0, aq.bad - dt * 0.5);
      aq.good = app.fps > goal * 0.96 ? aq.good + dt : 0;
      if (aq.bad > 3) {
        aq.bad = 0;
        aq.from ||= [Q.scale, app.fps];
        if (Q.scale < aq.from[0] - 0.25 && app.fps < aq.from[1] * 1.08) {
          Q.scale = aq.from[0];
          aq.from = null;
          aq.wait = aq.rest = Math.min(3600, (aq.rest || 30) * 4);
        } else if (Q.scale > 0.5) {
          if (aq.up < 25) aq.max = Math.max(0.5, Q.scale - 0.15);
          Q.scale = Math.max(0.5, Q.scale - 0.15);
        }
      } else if (aq.good > 12) {
        aq.good = 0;
        aq.from = null;
        if (Q.scale < aq.max - 0.01) {
          Q.scale = Math.min(aq.max, Q.scale + 0.15);
          aq.up = 0;
        }
      }
    };
  const frame = (now) => {
    const dt = (app.dt = Math.max(0, Math.min(0.1, (now - last) / 1000)));
    last = now;
    /* frame clocks can step backwards after a hidden tab wakes */ clock += dt;
    if (dt > 0) app.fps += (1 / Math.max(dt, 0.004) - app.fps) * 0.04;
    eng.resize(innerWidth, innerHeight, devicePixelRatio);
    G_U.uTime.value = clock;
    if (!started) {
      orbit.a += dt * 0.018;
      const a = orbit.a + 2.5,
        cx = -420,
        cz = -900;
      cam.position.set(cx + Math.sin(a) * 900, 210, cz + Math.cos(a) * 900);
      cam.fov = 48;
      cam.updateProjectionMatrix();
      cam.lookAt(cx - Math.cos(a) * 260, 10, cz + Math.sin(a) * 260);
    }
    sky.tun =
      (sky.tun || 0) +
      ((started && player.mode === 'drive' && player.veh.kd === 'tunnel' ? 1 : 0) - (sky.tun || 0)) *
        Math.min(1, dt * 2.2);
    fleet.update(dt, cam, sky.wx, clock);
    sky.update(clock, app.now(), cam);
    G_U.uLamp.value = sky.lampOn;
    const wa = ((sky.wx.wdir + 180) * Math.PI) / 180,
      ws = sky.wx.wspd * 0.514;
    G_U.uWind.value.set(Math.sin(wa) * ws, -Math.cos(wa) * ws);
    G_U.uWet.value += (Math.min(1, sky.wx.rain * 2) - G_U.uWet.value) * Math.min(1, dt * 0.5);
    fleet.sunL = Math.max(0.02, (sky.sunCol?.[1] || 0) * 0.2 + 0.1);
    cam.updateMatrixWorld();
    ter.update(cam);
    roads.update(cam.position);
    bld.update(cam.position);
    scn.update(cam.position);
    lamps.update(cam);
    af.group.userData.glass.visible = !(started && player.mode === 'watch' && player.wview === 4);
    af.update(clock, sky.wx, sky.lampOn, eng);
    cam.getWorldDirection(fwd);
    fwd.y = 0;
    fwd.normalize();
    const agl = Math.max(0, cam.position.y - groundH(cam.position.x, cam.position.z));
    eng.updateShadows(cam.position, fwd, agl);
    eng.render(clock);
    if (started) {
      if ((leaf += dt) > 0.5) {
        leaf = 0;
        sfx.leafy = Math.min(1, (scn.trees.near[0][0].count + scn.trees.near[1][0].count) / 60);
        sfx.apron = sdf(2, cam.position.x, cam.position.z) < 0 ? 1 : 0;
      }
      sfx.update(dt, player, fleet, sky.wx, sky, agl);
      ui.tick(dt, now);
      if (document.visibilityState === 'visible') {
        autoQ(dt);
      }
    }
    requestAnimationFrame(frame);
  };
  fleet.pt = 0;
  requestAnimationFrame(frame);
  await stage(0.9, 'Preparing graphics');
  sky.update(0, app.now(), cam);
  eng.resize(innerWidth, innerHeight, devicePixelRatio);
  /* a background tab has not drawn a frame yet */ await eng.warm([sky.mC], (f) => {
    bar.style.width = 90 + f * 9 + '%';
  });
  await stage(1, 'Ready');
  fleet.pt = 0;
  $('#load').hidden = true;
  $('#starts').hidden = false;
  intro.classList.remove('dark');
  app.start = (m) => {
    if (started) return;
    started = true;
    fleet.pt = 0;
    /* use the whole buffer gathered while loading */ sfx.start();
    intro.classList.add('gone');
    setTimeout(() => intro.remove(), 700);
    $('#ui').hidden = false;
    player.snap = true;
    if (m === 'drive') {
      player.enter(sedan);
      ui.toast('Press C to change camera. The map (M) can take you straight to any road.');
    } else if (m === 'fly') {
      player.enter(heli);
    } else if (m === 'jet') app.jet();
    else if (m === 'watch') {
      ui.open('flights', true);
      const p = [...fleet.map.values()]
        .filter((q) => q.init && !q.gnd && Math.hypot(q.pos.x, q.pos.z) < 25000)
        .sort((a, b) => a.pos.length() - b.pos.length())[0];
      if (p) ui.select(p);
      player.startWatch(p || null, 4);
    } else ui.toast('Click to look around with the mouse. Press H for all controls.');
    cv.focus();
  };
  document.querySelectorAll('[data-start]').forEach((b) => (b.onclick = () => app.start(b.dataset.start)));
}
boot().catch((e) => {
  flights?.close();
  console.error(e);
  if (!/WebGL/.test(txt.textContent)) txt.textContent = 'Something failed while loading: ' + e.message;
});
