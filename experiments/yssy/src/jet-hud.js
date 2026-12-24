import * as THREE from 'three';
import { TYPES } from './planes.js';
// The pilot's displays. The head-up display is conformal: every symbol is projected through the glass, so the horizon line lies on the
// real horizon and the flight-path marker sits on the point the aircraft will actually reach. Like the real one it reads in knots and feet.
const V3 = THREE.Vector3,
  D2R = Math.PI / 180,
  K = (1024 / 0.44) * 0.62,
  KT = 0.5144,
  FT = 0.3048,
  GR = '#6dff8e',
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const q = new THREE.Quaternion(),
  a = new V3(),
  b = new V3(),
  h = new V3(),
  f0 = new V3();
export function drawHud(v, exp = 1) {
  const H = v.h.hud,
    g = H.cv.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, 1024, 1024);
  H.m.material.color.setScalar(clamp(1.15 / exp, 0.3, 2));
  q.copy(v.g.quaternion).invert();
  const to = (d, o) => {
    a.copy(d).applyQuaternion(q);
    if (a.z > -0.2) return null;
    o[0] = 512 + (a.x / -a.z) * K;
    o[1] = 512 - (a.y / -a.z) * K;
    return o;
  };
  g.strokeStyle = g.fillStyle = GR;
  g.lineWidth = 3.2;
  g.lineCap = 'round';
  g.font = '600 27px "Helvetica Neue", Arial';
  g.textBaseline = 'middle';
  g.save();
  g.beginPath();
  g.roundRect(150, 150, 724, 740, 60);
  g.clip();
  // pitch ladder and horizon, along the direction of flight
  const gr = v.ground,
    F = f0.copy(gr ? h.set(Math.sin(v.hdg), 0, -Math.cos(v.hdg)) : v.fw),
    hx = Math.hypot(F.x, F.z) || 1e-3,
    dx = F.x / hx,
    dz = F.z / hx,
    p1 = [0, 0],
    p2 = [0, 0],
    line = (e, t0, t1, dash) => {
      const c = Math.cos(e),
        s = Math.sin(e);
      b.set(dx * c - dz * t0, s, dz * c + dx * t0);
      const A = to(b, p1);
      b.set(dx * c - dz * t1, s, dz * c + dx * t1);
      const B = to(b, p2);
      if (!A || !B) return null;
      g.setLineDash(dash ? [15, 11] : []);
      g.beginPath();
      g.moveTo(A[0], A[1]);
      g.lineTo(B[0], B[1]);
      g.stroke();
      g.setLineDash([]);
      return [A, B];
    };
  for (let e = -85; e <= 85; e += 5) {
    if (!e) {
      line(0, 0.035, 0.23);
      line(0, -0.035, -0.23);
      continue;
    }
    if (gr && Math.abs(e) > 10) continue;
    for (const s of [1, -1]) {
      const L = line(e * D2R, s * 0.045, s * 0.105, e < 0);
      if (!L) continue;
      const [A, B] = L,
        l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1,
        ux = (B[0] - A[0]) / l,
        uy = (B[1] - A[1]) / l,
        d = e > 0 ? 1 : -1;
      g.beginPath();
      g.moveTo(B[0], B[1]);
      g.lineTo(B[0] - uy * 13 * s * d, B[1] + ux * 13 * s * d);
      g.stroke();
      g.save();
      g.translate(B[0] + ux * 27, B[1] + uy * 27);
      g.rotate(Math.atan2(uy * s, ux * s));
      g.textAlign = 'center';
      g.font = '600 22px "Helvetica Neue", Arial';
      g.fillText(Math.abs(e), 0, 0);
      g.restore();
    }
  }
  if (!gr) {
    const m = to(v.fw, p1);
    if (m) {
      const x = clamp(m[0], 200, 824),
        y = clamp(m[1], 200, 850);
      g.beginPath();
      g.arc(x, y, 12, 0, 7);
      g.moveTo(x - 12, y);
      g.lineTo(x - 36, y);
      g.moveTo(x + 12, y);
      g.lineTo(x + 36, y);
      g.moveTo(x, y - 12);
      g.lineTo(x, y - 26);
      g.stroke();
      if (v.gearP > 0.5) {
        const e = clamp((v.alpha / D2R - 8.1) * 9, -60, 60);
        g.beginPath();
        g.moveTo(x - 52, y + e - 14);
        g.lineTo(x - 42, y + e - 14);
        g.moveTo(x - 52, y + e + 14);
        g.lineTo(x - 42, y + e + 14);
        g.moveTo(x - 52, y + e - 14);
        g.lineTo(x - 52, y + e + 14);
        g.stroke();
      }
    }
  }
  g.restore();
  g.beginPath();
  g.moveTo(488, 512);
  g.lineTo(500, 512);
  g.lineTo(506, 522);
  g.lineTo(512, 512);
  g.lineTo(518, 522);
  g.lineTo(524, 512);
  g.lineTo(536, 512);
  g.stroke();
  // heading tape
  const hd = (((v.hdg / D2R) % 360) + 360) % 360;
  g.textAlign = 'center';
  for (let d = Math.ceil((hd - 14) / 5) * 5; d <= hd + 14; d += 5) {
    const x = 512 + (d - hd) * 13.4,
      t = ((d % 360) + 360) % 360;
    g.beginPath();
    g.moveTo(x, 236);
    g.lineTo(x, t % 10 ? 228 : 220);
    g.stroke();
    if (t % 10 === 0) {
      g.font = '600 24px "Helvetica Neue", Arial';
      g.fillText(String(t / 10).padStart(2, '0'), x, 204);
    }
  }
  g.beginPath();
  g.moveTo(512, 240);
  g.lineTo(504, 253);
  g.lineTo(520, 253);
  g.closePath();
  g.stroke();
  // speed, height and the rest
  g.font = '600 36px "Helvetica Neue", Arial';
  g.textAlign = 'right';
  g.strokeRect(206, 390, 122, 46);
  g.fillText(Math.round(v.V / KT), 318, 414);
  g.strokeRect(696, 390, 146, 46);
  g.fillText(Math.round(v.pos.y / FT / 10) * 10, 832, 414);
  g.font = '600 27px "Helvetica Neue", Arial';
  const vs = (v.vel.y / FT) * 60;
  g.fillText((vs < 0 ? '−' : '') + Math.abs(Math.round(vs / 50) * 50), 832, 368);
  g.textAlign = 'left';
  g.fillText(`α ${(v.alpha / D2R).toFixed(1)}`, 184, 566);
  g.fillText(`M ${v.mach.toFixed(2)}`, 184, 600);
  g.fillText(`G ${v.nz.toFixed(1)}`, 184, 634);
  if (v.agl < 1525 && !gr) g.fillText(`${Math.round(v.agl / FT)} R`, 700, 460);
  g.fillText(v.ab > 0.3 ? 'A/B' : `${Math.round(v.thr * 100)} %`, 184, 668);
  g.fillText(`SYD ${(Math.hypot(v.pos.x, v.pos.z) / 1852).toFixed(1)}`, 700, 662);
  if (v.gearP > 0.05) g.fillText(v.gearP > 0.95 ? 'GEAR' : 'GEAR ⋯', 700, 628);
  if (v.sb > 0.1) g.fillText('SPD BRK', 700, 594);
  if (v.warn && performance.now() % 600 < 400) {
    g.textAlign = 'center';
    g.font = '700 48px "Helvetica Neue", Arial';
    g.fillText(v.warn.toUpperCase(), 512, 330);
  }
  H.tx.needsUpdate = true;
}
// Three screens: engines, moving map, and an air picture of the live traffic
export function drawScreens(v, app, exp = 1) {
  const P = v.h.panel,
    g = P.cv.getContext('2d'),
    f = app.fleet,
    ui = app.ui;
  P.m.material.color.setScalar(clamp(0.8 / exp, 0.25, 1.6));
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#0a0c0d';
  g.fillRect(0, 0, 1280, 832);
  const T = (t, x, y, s = 26, c = GR, al = 'left') => {
      g.font = `600 ${s}px "Helvetica Neue", Arial`;
      g.fillStyle = c;
      g.textAlign = al;
      g.textBaseline = 'middle';
      g.fillText(t, x, y);
    },
    scr = (x, y, w, hh, fn) => {
      g.fillStyle = '#1d2123';
      g.beginPath();
      g.roundRect(x - 26, y - 26, w + 52, hh + 52, 14);
      g.fill();
      g.fillStyle = '#30363a';
      for (let i = 0; i < 5; i++) {
        for (const [bx, by] of [
          [x - 19, y + (hh * (i + 0.5)) / 5 - 8],
          [x + w + 5, y + (hh * (i + 0.5)) / 5 - 8],
          [x + (w * (i + 0.5)) / 5 - 8, y - 20],
          [x + (w * (i + 0.5)) / 5 - 8, y + hh + 5],
        ])
          g.fillRect(bx, by, 14, 14);
      }
      g.save();
      g.beginPath();
      g.rect(x, y, w, hh);
      g.clip();
      g.fillStyle = '#030605';
      g.fillRect(x, y, w, hh);
      fn(x, y, w, hh);
      g.restore();
    };
  scr(40, 60, 350, 350, (x, y, w) => {
    T('ENGINE', x + w / 2, y + 26, 24, GR, 'center');
    const n = v.n1,
      L = [
        ['N2 %', 60 + 42 * n],
        ['EGT °C', 380 + 480 * n ** 2 + 30 * v.ab],
        ['FF kg/h', 300 + 4300 * n ** 3 + 13800 * v.ab],
        ['NOZ %', v.ab > 0.1 ? 40 + 50 * v.ab : 78 - 70 * clamp((n - 0.3) / 0.6, 0, 1)],
      ];
    L.forEach(([k, z], i) => {
      T(k, x + w / 2, y + 86 + i * 58, 21, '#9fb3a6', 'center');
      T(Math.round(z), x + 92, y + 86 + i * 58, 30, GR, 'right');
      T(
        Math.round(z * (1 + 0.004 * Math.sin(performance.now() * 0.001 + i))),
        x + w - 22,
        y + 86 + i * 58,
        30,
        GR,
        'right',
      );
    });
    T(
      v.ab > 0.3 ? 'AFTERBURNER' : v.thr > 0.98 ? 'MILITARY POWER' : `THROTTLE ${Math.round(v.thr * 100)} %`,
      x + w / 2,
      y + 322,
      24,
      v.ab > 0.3 ? '#ffb347' : GR,
      'center',
    );
  });
  scr(890, 60, 350, 350, (x, y, w, hh) => {
    const R = v.pos.y > 4000 ? 60000 : 30000,
      cx = x + w / 2,
      cy = y + hh * 0.56,
      k = (hh * 0.5) / R;
    g.strokeStyle = '#1e5a33';
    g.lineWidth = 2;
    for (const r of [0.5, 1]) {
      g.beginPath();
      g.arc(cx, cy, r * R * k, 0, 7);
      g.stroke();
    }
    T(`LIVE TRAFFIC ${R / 1000} km`, cx, y + 20, 21, GR, 'center');
    const s = Math.sin(-v.hdg),
      c = Math.cos(-v.hdg);
    for (const p of f.map.values()) {
      if (!p.init || p.gnd) continue;
      const dx = (p.pos.x - v.pos.x) * k,
        dz = (p.pos.z - v.pos.z) * k,
        px = cx + dx * c - dz * s,
        py = cy + dx * s + dz * c;
      if (px < x || px > x + w || py < y + 30 || py > y + hh) continue;
      g.strokeStyle = '#7cc4f5';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(px, py, 6, 0, 7);
      const hh2 = p.hdg - v.hdg;
      g.moveTo(px, py);
      g.lineTo(px + Math.sin(hh2) * 20, py - Math.cos(hh2) * 20);
      g.stroke();
      T(p.a.cs || TYPES[p.type]?.n || '', px + 12, py + 14, 16, '#a9d8f7');
    }
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(cx, cy - 13);
    g.lineTo(cx + 9, cy + 9);
    g.lineTo(cx, cy + 4);
    g.lineTo(cx - 9, cy + 9);
    g.fill();
  });
  scr(440, 380, 400, 400, (x, y, w, hh) => {
    const R = clamp(1800 + v.agl * 3 + v.V * 8, 2500, 16000);
    g.save();
    g.translate(x + w / 2, y + hh * 0.62);
    ui.chart(g, v.pos.x, v.pos.z, v.hdg, R, (w * 0.62) / R);
    g.fillStyle = '#fff';
    g.strokeStyle = '#000';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, -17);
    g.lineTo(12, 12);
    g.lineTo(0, 5);
    g.lineTo(-12, 12);
    g.closePath();
    g.stroke();
    g.fill();
    g.restore();
    T(
      String(Math.round((((v.hdg / D2R) % 360) + 360) % 360)).padStart(3, '0') + '°',
      x + w / 2,
      y + 24,
      28,
      '#fff',
      'center',
    );
  });
  scr(466, 60, 348, 236, (x, y, w) => {
    T('SPD', x + 24, y + 40, 22, '#9fb3a6');
    T(Math.round(v.V / KT), x + w - 26, y + 40, 40, GR, 'right');
    T('ALT', x + 24, y + 98, 22, '#9fb3a6');
    T(Math.round(v.pos.y / FT / 10) * 10, x + w - 26, y + 98, 40, GR, 'right');
    T('HDG', x + 24, y + 156, 22, '#9fb3a6');
    T(
      String(Math.round((((v.hdg / D2R) % 360) + 360) % 360)).padStart(3, '0'),
      x + w - 26,
      y + 156,
      40,
      GR,
      'right',
    );
    T(
      v.gearP > 0.95 ? 'GEAR DOWN' : v.gearP > 0.02 ? 'GEAR MOVING' : 'GEAR UP',
      x + w / 2,
      y + 208,
      22,
      v.gearP > 0.02 && v.gearP < 0.95 ? '#ffb347' : GR,
      'center',
    );
  });
  P.tx.needsUpdate = true;
}
