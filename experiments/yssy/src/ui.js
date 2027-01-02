import * as THREE from 'three';
import { world, rawH, groundH } from './world.js';
import { TYPES } from './planes.js';
import { VEHICLES } from './player.js';
import { profile } from './graphics.js';
import { toWorld, extraFeeds } from './geo.js';
import { flightLabel, metadata, retryDelay, routeCallsign, routeOf } from './feed.js';
const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const nf = (n) => Math.round(n).toLocaleString('en-AU'),
  KT = 1.852,
  FT = 0.3048;
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'],
  comp = (d) => COMPASS[Math.round((((d % 360) + 360) % 360) / 45) % 8];
export const sydOffset = (d) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Australia/Sydney',
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
      .formatToParts(d)
      .map((q) => [q.type, +q.value]),
  );
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(d / 1000) * 1000;
};
// Sights worth flying to: longitude, latitude, height of the label
const SIGHTS = [
  ['Harbour Bridge', 151.2108, -33.8523, 150],
  ['Opera House', 151.2153, -33.8568, 80],
  ['Sydney Tower', 151.2089, -33.8704, 320],
  ['Bondi Beach', 151.2767, -33.8915, 25],
  ['Manly Beach', 151.2884, -33.7966, 25],
  ['North Head', 151.299, -33.823, 110],
  ['Botany Bay', 151.185, -33.99, 15],
  ['Cronulla Beach', 151.156, -34.05, 25],
  ['Olympic Park stadium', 151.0634, -33.8471, 70],
  ['Parramatta', 151.0043, -33.815, 90],
  ['Anzac Bridge', 151.1856, -33.8692, 130],
  ['Royal National Park', 151.056, -34.12, 200],
].map(([n, lo, la, h]) => {
  const [x, z] = toWorld(lo, la);
  return { n, x, z, h };
});
const AIRPORT = { n: 'Sydney Airport', x: 0, z: -300, h: 60 };
const isSydney = (airport) => airport?.c === 'SYD' || airport?.c === 'YSSY';
export class UI {
  constructor(app) {
    this.app = app;
    this.fleet = app.fleet;
    this.pl = app.player;
    this.sel = null;
    this.labels = true;
    this.lc = $('#labels');
    this.lg = this.lc.getContext('2d');
    this.rc = $('#radar canvas');
    this.rg = this.rc.getContext('2d');
    this.routes = new Map();
    this.rq = [];
    this.map = { x: 0, z: -300, s: 0.16 };
    this.t5 = 0;
    this.boxes = [];
    this.pl.msg = (m) => this.toast(m);
    this.pl.onMode = () => this.mode();
    this.base();
    this.panels();
    this.bind();
    this.mode();
  }
  toast(m, ms = 4200) {
    const t = $('#toast');
    t.textContent = m;
    t.classList.add('on');
    clearTimeout(this.tt);
    this.tt = setTimeout(() => t.classList.remove('on'), ms);
  }
  // ---- static base map drawn once from the same data as the 3D world
  base() {
    const N = profile === 'low' ? 1536 : profile === 'laptop' ? 2560 : 4096,
      R = 5600,
      c = (this.bm = document.createElement('canvas'));
    c.width = c.height = N;
    this.bR = R;
    const g = c.getContext('2d'),
      k = N / (2 * R);
    const n = 700,
      im = g.createImageData(n, n);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const h = rawH(-R + ((i + 0.5) / n) * 2 * R, -R + ((j + 0.5) / n) * 2 * R),
          q = (j * n + i) * 4,
          w = h < 0;
        im.data.set(w ? [22, 50, 66, 255] : [27, 34, 38, 255], q);
      }
    const t = document.createElement('canvas');
    t.width = t.height = n;
    t.getContext('2d').putImageData(im, 0, 0);
    g.imageSmoothingEnabled = true;
    g.drawImage(t, 0, 0, N, N);
    g.translate(N / 2, N / 2);
    g.scale(k, k);
    const poly = (p, st = 1) => {
      g.beginPath();
      for (let i = 0; i < p.length; i += 1) g.lineTo(p[i][0], p[i][1]);
      g.closePath();
    };
    g.fillStyle = '#26332a';
    poly(world.air.adrm);
    g.fill();
    g.fillStyle = '#4a5358';
    for (const a of world.air.aprons) {
      poly(a);
      g.fill();
    }
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = '#59646a';
    for (const x of world.air.taxi) {
      g.lineWidth = x.w || 23;
      g.beginPath();
      for (const p of x.p) g.lineTo(p[0], p[1]);
      g.stroke();
    }
    const RC = {
      motorway: ['#b9903a', 17],
      trunk: ['#a98a48', 14],
      primary: ['#8f8261', 12],
      secondary: ['#6f7270', 10],
      tertiary: ['#62686a', 8],
    };
    for (const pass of [0, 1])
      for (const r of world.roads) {
        const m = RC[r.c.replace('_link', '')];
        if (!!m !== !!pass) continue;
        g.strokeStyle = r.t ? 'rgba(185,144,58,.35)' : m ? m[0] : r.a ? '#667077' : '#3b454a';
        g.lineWidth = m ? m[1] : r.c === 'service' ? 4 : 6;
        g.beginPath();
        for (let i = 0; i < r.p.length; i += 3) g.lineTo(r.p[i], r.p[i + 1]);
        g.stroke();
      }
    for (const b of world.buildings) {
      const p = b[6];
      if (Math.abs(p[0]) > R || Math.abs(p[1]) > R) continue;
      g.fillStyle = b[0] === 5 ? '#d8b04a' : b[0] === 4 ? '#8a969c' : '#4d585e';
      g.beginPath();
      for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
      g.fill();
    }
    g.strokeStyle = '#dfe5e7';
    g.lineCap = 'butt';
    for (const r of world.air.runways) {
      g.lineWidth = 45;
      g.beginPath();
      g.moveTo(...r.a);
      g.lineTo(...r.b);
      g.stroke();
    }
    g.fillStyle = '#111';
    g.font = '700 40px Arial';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const r of world.air.runways)
      for (const [p, q, id] of [
        [r.a, r.b, r.ids[0]],
        [r.b, r.a, r.ids[1]],
      ]) {
        const a = Math.atan2(q[0] - p[0], -(q[1] - p[1]));
        g.save();
        g.translate(p[0] + Math.sin(a) * 90, p[1] - Math.cos(a) * 90);
        g.rotate(a);
        g.fillText(id, 0, 0);
        g.restore();
      }
  }
  // Build the regional chart in strips the first time a flight needs it.
  wide() {
    const N = 1400,
      R = (this.wR = 38000),
      w = (this.wb ||= (() => {
        const c = document.createElement('canvas');
        c.width = c.height = N;
        return { c, g: c.getContext('2d'), j: 0 };
      })());
    if (w.j >= N) return w.c;
    const n = Math.min(50, N - w.j),
      im = w.g.createImageData(N, n),
      s = (2 * R) / N;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < N; i++) {
        const x = -R + (i + 0.5) * s,
          z = -R + (w.j + j + 0.5) * s,
          h = rawH(x, z),
          q = (j * N + i) * 4;
        if (h < 0.15) im.data.set([22, 50, 66, 255], q);
        else {
          const k = Math.max(-16, Math.min(16, (h - rawH(x + s, z + s)) * 0.9)),
            t = Math.min(26, h * 0.09);
          im.data.set([33 + k + t * 0.8, 41 + k + t, 42 + k + t * 0.5, 255], q);
        }
      }
    w.g.putImageData(im, 0, w.j);
    w.j += n;
    if (w.j >= N) {
      const g = w.g,
        k = N / (2 * R);
      g.save();
      g.translate(N / 2, N / 2);
      g.scale(k, k);
      g.lineCap = g.lineJoin = 'round';
      for (const [re, c, l] of [
        [/^(primary|secondary)/, '#59605e', 26],
        [/^(motorway|trunk)/, '#a8853c', 48],
      ]) {
        g.strokeStyle = c;
        g.lineWidth = l;
        for (const r of world.roads) {
          if (!re.test(r.c)) continue;
          g.beginPath();
          for (let i = 0; i < r.p.length; i += 3) g.lineTo(r.p[i], r.p[i + 1]);
          g.stroke();
        }
      }
      g.restore();
    }
    return w.c;
  }
  // Moving map centred on (x, z), heading up, drawn at the canvas origin. k is pixels per metre.
  chart(g, x, z, h, R, k) {
    g.save();
    g.rotate(-h);
    const put = (c, B) => {
      const q = c.width / (2 * B),
        w = R * 1.6;
      g.drawImage(c, (x - w + B) * q, (z - w + B) * q, w * 2 * q, w * 2 * q, -w * k, -w * k, w * 2 * k, w * 2 * k);
    };
    if (this.wb) put(this.wb.c, this.wR);
    if (Math.abs(x) < this.bR + R * 1.6 && Math.abs(z) < this.bR + R * 1.6) {
      const B = this.bR,
        x0 = Math.max(-B, x - R * 1.6),
        x1 = Math.min(B, x + R * 1.6),
        z0 = Math.max(-B, z - R * 1.6),
        z1 = Math.min(B, z + R * 1.6),
        q = this.bm.width / (2 * B);
      if (x1 > x0 && z1 > z0)
        g.drawImage(
          this.bm,
          (x0 + B) * q,
          (z0 + B) * q,
          (x1 - x0) * q,
          (z1 - z0) * q,
          (x0 - x) * k,
          (z0 - z) * k,
          (x1 - x0) * k,
          (z1 - z0) * k,
        );
    }
    g.restore();
    for (const s of [...SIGHTS, AIRPORT]) {
      const dx = (s.x - x) * k,
        dz = (s.z - z) * k,
        X = dx * Math.cos(h) + dz * Math.sin(h),
        Y = dz * Math.cos(h) - dx * Math.sin(h);
      if (Math.hypot(X, Y) > R * k * 1.3) continue;
      g.fillStyle = '#ffc72c';
      g.beginPath();
      g.arc(X, Y, 5, 0, 7);
      g.fill();
    }
  }
  car(g, x, y, h, s, c) {
    g.save();
    g.translate(x, y);
    g.rotate(h);
    g.fillStyle = c;
    g.strokeStyle = 'rgba(8,12,15,.8)';
    g.lineWidth = 1;
    g.fillRect(-2.6 * s, -4.4 * s, 5.2 * s, 8.8 * s);
    g.strokeRect(-2.6 * s, -4.4 * s, 5.2 * s, 8.8 * s);
    g.restore();
  }
  plane(g, x, y, h, s, c) {
    g.save();
    g.translate(x, y);
    g.rotate(h);
    g.scale(s, s);
    g.fillStyle = c;
    g.strokeStyle = 'rgba(8,12,15,.8)';
    g.lineWidth = 1;
    g.beginPath();
    for (const [a, b] of [
      [0, -9],
      [1.4, -5],
      [1.4, -2],
      [9, 3],
      [9, 5],
      [1.4, 2.6],
      [1, 7],
      [3.4, 9],
      [3.4, 10],
      [0, 9.2],
    ])
      g.lineTo(a, b);
    for (const [a, b] of [
      [3.4, 10],
      [3.4, 9],
      [1, 7],
      [1.4, 2.6],
      [9, 5],
      [9, 3],
      [1.4, -2],
      [1.4, -5],
    ])
      g.lineTo(-a, b);
    g.closePath();
    g.stroke();
    g.fill();
    g.restore();
  }
  color(p) {
    return p === this.sel ? '#ffffff' : p.a.parked ? '#8d9aa1' : p.gnd ? '#ffc72c' : '#7cc4f5';
  }
  // Is this aircraft on its way out? There is no public departures feed, so it is worked out from the route, whether it has just landed, and where it is and what it is doing.
  departing(p) {
    const a = p.a,
      F = this.fleet;
    if (!p.gnd || a.parked || p.type === 'VEH' || p.type === 'HELI') return null;
    const now = F.pt,
      landed = (p.landT && now - p.landT < 2.4e6 && !(p.push > p.landT)) || p.tr.S.some((s) => !s.g && s.t < now);
    if (landed) return null;
    const r = this.routes.get(routeCallsign(a)),
      out = isSydney(r?.from),
      x = p.pos.x,
      z = p.pos.z;
    let end = null,
      on = null;
    for (const w of world.air.runways)
      for (const [id, s, e] of [
        [w.ids[0], w.a, w.b],
        [w.ids[1], w.b, w.a],
      ]) {
        const ux = (e[0] - s[0]) / w.len,
          uz = (e[1] - s[1]) / w.len,
          al = (x - s[0]) * ux + (z - s[1]) * uz,
          la = Math.abs((x - s[0]) * uz - (z - s[1]) * ux),
          d = Math.hypot(x - s[0], z - s[1]);
        if (la < 24 && al > -80 && al < w.len && Math.sin(p.hdg) * ux - Math.cos(p.hdg) * uz > 0.97) on = [id, al];
        if (!end || d < end[1]) end = [id, d];
      }
    if (on && on[1] < 900 && p.gs < 25) p.lined = true;
    const went = out || p.push || p.lined;
    if (!went) return null;
    const to = out ? r.to.n || r.to.c : '';
    if (on && (p.gs > 18 || p.tr.nextFlip(now) < now + 40000)) return { k: 5, t: 'Taking off', to, d: 0 };
    if (on && p.gs < 12 && on[1] < 1400) return { k: 4, t: 'Lined up on ' + on[0], to, d: 0 };
    const st = F.stand(x, z, 45);
    if (p.q.rev && p.gs > 0.3) return { k: 1, t: 'Pushing back', to, d: end[1] };
    if (end[1] < 420 && p.gs < 3 && !st) return { k: 3, t: 'Waiting for ' + end[0], to, d: end[1] };
    if (st && p.gs < 0.6 && !p.push) return out ? { k: 0, t: 'At the gate', to, d: end[1] } : null;
    return { k: 2, t: p.gs > 1 ? 'Taxiing out' : 'Holding', to, d: end[1] };
  }
  leaving() {
    return [...this.fleet.map.values()]
      .filter((p) => p.init)
      .map((p) => [p, this.departing(p)])
      .filter((e) => e[1])
      .sort((a, b) => b[1].k - a[1].k || a[1].d - b[1].d);
  }
  status(p) {
    const a = p.a,
      r = this.routes.get(routeCallsign(a)),
      d = Math.hypot(p.pos.x, p.pos.z);
    if (p.type === 'VEH') return ['veh', p.gs > 1 && !a.parked ? 'Driving' : 'Stopped'];
    if (a.parked) return ['parked', 'Parked'];
    if (p.gnd) return ['ground', this.departing(p)?.t || (p.gs > 25 ? 'On runway' : p.gs > 1 ? 'Taxiing' : 'Stopped')];
    if (p.lo < 450 && p.y0 - p.lo > 60 && p.pos.y - p.lo > 15 && p.pos.y < 1500 && p.vs > 1 && p.type !== 'HELI')
      return ['arr', 'Going around'];
    if (d < 9000 && p.pos.y < 450)
      return (p.lastG && a.t - p.lastG < 240000 && !(p.vs < -1.5)) || (p.vs || 0) > 3
        ? ['dep', 'Taking off']
        : ['arr', 'Landing'];
    const vs = p.vs || 0,
      cl = -(p.pos.x * Math.sin(p.trk) - p.pos.z * Math.cos(p.trk)) / (d || 1);
    if (
      isSydney(r?.to) ||
      (!r && cl > 0.5 && vs < -0.8 && p.pos.y < 4200) ||
      (d < 16000 && vs < -1 && p.pos.y < 1300 && cl > 0)
    )
      return ['arr', d < 14000 && p.pos.y < 900 ? 'On approach' : 'Arriving'];
    if (isSydney(r?.from) || (!r && vs > 2 && d < 60000 && cl < 0.2 && p.pos.y < 6500)) return ['dep', 'Departing'];
    return ['over', 'Passing'];
  }
  askRoute(p, now) {
    const cs = routeCallsign(p?.a);
    if (!extraFeeds || !cs || p.gone) return;
    if (this.routes.has(cs)) {
      // Promote a selected flight ahead of requests queued by the list.
      const i = now && this.rq.indexOf(cs);
      if (i > 0) this.rq.unshift(...this.rq.splice(i, 1));
      return;
    }
    this.routes.set(cs, undefined);
    this.rq[now ? 'unshift' : 'push'](cs);
  }
  async pump() {
    if (!extraFeeds || this.rb || !this.rq.length || document.hidden) return;
    const cs = this.rq.shift();
    const listed = $('#flights').classList.contains('open');
    const relevant = (p) => p.init && !p.gone && (listed || p === this.sel) && routeCallsign(p.a) === cs;
    if (![...this.fleet.map.values()].some(relevant)) {
      this.routes.delete(cs);
      return;
    }
    this.rb = true;
    let delay = 1100;
    try {
      const data = await metadata('/yssy/api/callsign/' + cs);
      // Cache a confirmed miss as null so reopening the list won't retry it.
      this.routes.set(cs, routeOf(data, cs));
    } catch (error) {
      this.routes.delete(cs);
      delay = retryDelay(30000, error.retryAfter, Date.now());
    } finally {
      setTimeout(() => (this.rb = false), delay);
    }
  }
  feedStatus() {
    const fleet = this.fleet;
    const state = fleet.feedState;
    if (state === 'connecting') return ['', 'Connecting to flight data'];
    if (state === 'unavailable') return ['', 'Flight data unavailable'];
    if (state === 'offline') return ['', 'Flight data offline · retrying'];
    const count = [...fleet.map.values()].filter((p) => p.init && !p.gone && !p.a.parked && p.type !== 'VEH').length;
    return state === 'slow'
      ? ['slow', 'Flight updates delayed']
      : ['ok', `${count} live, ${Math.round(fleet.lag || 0)} s delay`];
  }
  list() {
    const el = $('#list');
    if (!$('#flights').classList.contains('open')) return;
    const q = $('#q').value.trim().toUpperCase(),
      soon = new Map(this.leaving()),
      G = {
        soon: ['About to depart', []],
        arr: ['Arriving', []],
        dep: ['Departing', []],
        ground: ['On the ground', []],
        over: ['Passing', []],
        parked: ['Parked, last heard', []],
        veh: ['Airport vehicles', []],
      };
    for (const p of this.fleet.map.values()) {
      if (!p.init) continue;
      const a = p.a;
      if (q && ![a.cs, a.reg, a.hex, a.type, p.name, p.airName].join(' ').toUpperCase().includes(q)) continue;
      this.askRoute(p);
      G[soon.has(p) ? 'soon' : this.status(p)[0]][1].push(p);
    }
    const state = this.fleet.feedState;
    let h = !q && state !== 'live' ? `<div class="empty">${this.feedStatus()[1]}</div>` : '';
    for (const k in G) {
      const [t, l] = G[k];
      if (!l.length) {
        if (k === 'soon' && !q && state === 'live')
          h += `<h3>${t}<span>0</span></h3><div class="empty">Nothing is getting ready to leave right now.</div>`;
        continue;
      }
      l.sort((a, b) =>
        k === 'soon'
          ? soon.get(b).k - soon.get(a).k || soon.get(a).d - soon.get(b).d
          : k === 'arr' || k === 'dep' || k === 'over'
            ? Math.hypot(a.pos.x, a.pos.z) - Math.hypot(b.pos.x, b.pos.z)
            : k === 'parked'
              ? b.a.t - a.a.t
              : flightLabel(a.a).localeCompare(flightLabel(b.a)),
      );
      h +=
        `<h3>${t}<span>${l.length}</span></h3>` +
        (k === 'soon' && !q ? '<button class="next" data-act="nextdep">Follow the next departure</button>' : '') +
        l
          .map((p) => {
            const a = p.a,
              r = this.routes.get(routeCallsign(a)),
              via =
                k === 'soon' && soon.get(p).to
                  ? 'to ' + soon.get(p).to
                  : r
                    ? k === 'dep'
                      ? 'to ' + (r.to.n || r.to.c)
                      : k === 'arr'
                        ? 'from ' + (r.from.n || r.from.c)
                        : r.from.c + ' to ' + r.to.c
                    : p.airName || p.name;
            const age = Math.max(0, (Date.now() - this.fleet.offset - a.t) / 60000);
            return `<button class="f${p === this.sel ? ' sel' : ''}" data-hex="${esc(p.hex)}"><b>${esc(flightLabel(a))}</b><span>${esc(via)}</span><em>${k === 'soon' ? esc(soon.get(p).t) : k === 'parked' ? (age < 60 ? Math.round(age) + ' min ago' : Math.floor(age / 60) + ' h ' + Math.round(age % 60) + ' min ago') : k === 'ground' ? esc(a.type || '') : k === 'veh' ? (p.gs > 1 && !a.parked ? nf(p.gs * 3.6) + ' km/h' : 'Stopped') : nf(p.pos.y / 10) * 1 >= 0 ? nf(Math.round(p.pos.y / 10) * 10) + ' m' : ''}</em></button>`;
          })
          .join('');
    }
    if (h !== this.lh) {
      const s = el.scrollTop;
      el.innerHTML = this.lh =
        h || '<div class="empty">No flights match. Clear the filter to see everything in range.</div>';
      el.scrollTop = s;
      this.layout();
    }
  }
  select(p, fly) {
    this.sel = p;
    queueMicrotask(() => {
      this.layout();
      if ($('#card').classList.contains('tucked'))
        for (const s of ['flights', 'opts', 'garage', 'help']) this.open(s, false);
    });
    this.card();
    if (fly && p) this.pl.startWatch(p);
  }
  card() {
    const el = $('#card'),
      p = this.sel;
    if (!p || !this.fleet.map.has(p.hex)) {
      el.hidden = true;
      this.sel = null;
      return;
    }
    this.askRoute(p, true);
    const a = p.a,
      r = this.routes.get(routeCallsign(a)),
      T = TYPES[p.type],
      st = this.status(p)[1],
      age = (Date.now() - this.fleet.offset - a.t) / 1000,
      d = Math.hypot(p.pos.x, p.pos.z) / 1000;
    const model =
      p.type === 'VEH'
        ? 'A real airport vehicle broadcasting its own position. Shown as a safety ute or tug.'
        : p.type === 'HELI'
          ? 'Shown as a generic light helicopter.'
          : p.exact === true
            ? ''
            : p.exact === 'near'
              ? `Shown using a ${T.n} model.`
              : a.type
                ? `No model for ${a.type} yet, so a stand-in is shown.`
                : 'The aircraft type is unavailable. The model is approximate.';
    el.hidden = false;
    const w = this.pl.mode === 'watch' && this.pl.watch === p;
    const row = (k, v) => (v === null || v === '' || v === undefined ? '' : `<dt>${k}</dt><dd>${v}</dd>`);
    const h =
      `<div class="t"><div><h2>${esc(flightLabel(a))}</h2><div class="al">${esc(r?.al || p.airName || 'Operator unavailable')}${r?.no ? ', ' + esc(r.no) : ''}</div></div><button class="x" data-close="card" aria-label="Close flight details">×</button></div>` +
      (r
        ? `<div class="route"><div><b>${esc(r.from.c)}</b><span>${esc(r.from.n)}</span></div><i></i><div><b>${esc(r.to.c)}</b><span>${esc(r.to.n)}</span></div></div>`
        : '') +
      `<dl>${row('Status', st)}${r === null ? row('Route', 'Unavailable') : ''}${row(p.type === 'VEH' ? 'Type' : 'Aircraft', esc(p.name))}${row('Registration', esc(a.reg))}${row('ICAO address', esc(a.hex.toUpperCase()))}${T && p.exact === true ? row('Size', `${T.L.toFixed(1)} m long, ${T.b.toFixed(1)} m span`) : ''}${p.gnd ? '' : row('Altitude', `${nf(p.pos.y)} m (${nf(p.pos.y / FT / 25) * 1 ? nf(Math.round(p.pos.y / FT / 25) * 25) : nf(p.pos.y / FT)} ft)`)}${a.parked ? '' : row('Ground speed', `${nf(p.gs * 3.6)} km/h (${nf(p.gs / 0.5144)} kt)`)}${p.gnd || !p.vs ? '' : row(p.vs > 0 ? 'Climbing' : 'Descending', `${Math.abs(p.vs).toFixed(1)} m/s`)}${row('Heading', `${String(Math.round((p.hdg * 57.296 + 360) % 360)).padStart(3, '0')}°`)}${p.gnd ? '' : row('From airport', d.toFixed(1) + ' km')}${row('Position', a.parked ? `heard ${age < 3600 ? Math.round(age / 60) + ' min' : (age / 3600).toFixed(1) + ' h'} ago` : this.fleet.feedState !== 'live' ? `last heard ${Math.max(0, Math.round(age))} s ago` : `shown ${Math.round(this.fleet.lag || 0)} s behind live, ${esc(a.src || 'cached')}${a.mlat ? ' (MLAT)' : ''}`)}</dl>${model ? `<p class="note">${esc(model)}</p>` : ''}${a.parked ? '<p class="note">Its transponder is off. This is where it was last heard, so it may have been towed since.</p>' : ''}<div class="btns">${w ? `<button class="p" data-act="view">Next view</button><button data-act="near">${this.app.nearLabel(p)}</button><button data-act="stop">Stop following</button>` : `<button class="p" data-act="watch">Follow</button><button data-act="deck">Flight deck</button><button data-act="near">${this.app.nearLabel(p)}</button>`}</div>`;
    if (h !== this.ch) {
      const was = el.offsetHeight;
      el.innerHTML = this.ch = h;
      if (el.offsetHeight !== was) this.layout();
    }
  }
  panels() {
    const o = this.app.opt;
    $('#opts').innerHTML =
      `<div class="hd"><h2>Settings</h2><span style="flex:1"></span><button class="x" data-close="opts" aria-label="Close settings">×</button></div><div class="sec"><h3>Time</h3><label>Clock<select id="o-time"><option value="live">Live Sydney time</option><option value="set">Choose a time</option></select></label><label><span id="o-hl">12:00</span><input type="range" id="o-hour" min="0" max="24" step="0.05" value="12"></label><p>The clock changes the light. It leaves flight timing unchanged.</p></div><div class="sec"><h3>Weather</h3><label>Conditions<select id="o-wx"><option value="live">Live airport report</option><option value="clear">Clear</option><option value="cloud">Broken cloud</option><option value="rain">Low cloud and rain</option><option value="storm">Heavy storm</option><option value="fog">Fog</option></select></label><p id="o-metar"></p></div><div class="sec"><h3>Live traffic</h3><label>Delay<select id="o-delay"><option value="10">10 seconds</option><option value="20">20 seconds</option><option value="30">30 seconds</option><option value="60">60 seconds</option></select></label><p>Aircraft are shown this far behind real time, so they can follow their true path smoothly. A shorter delay is closer to live but less smooth when reports are late.</p></div><div class="sec"><h3>Scene</h3><label>Flight labels<input type="checkbox" id="o-lab" checked></label><label>Placeholder aircraft on empty stands<input type="checkbox" id="o-sc" checked></label><label>Road traffic and ramp vehicles<input type="checkbox" id="o-tr" checked></label><p>Placeholder aircraft are not real flights. They have no flight labels and never appear in the list or on the map.</p></div><div class="sec"><h3>Display and sound</h3><label>Graphics<select id="o-q"><option value="low">Low</option><option value="laptop">Laptop</option><option value="high">High</option></select></label><p>Changing graphics reloads the scene. Resolution adapts as you play.</p><label>Field of view<input type="range" id="o-fov" min="45" max="95" value="64"></label><label>Sound<input type="checkbox" id="o-snd"></label><label>Volume<input type="range" id="o-vol" min="0" max="1" step=".02" value=".7"></label><p id="o-perf"></p></div>`;
    $('#o-q').value = profile;
    $('#o-wx').value = o.wx;
    $('#garage').innerHTML =
      `<div class="hd"><h2>Bring a vehicle here</h2><span style="flex:1"></span><button class="x" data-close="garage" aria-label="Close vehicles">×</button></div>` +
      Object.entries(VEHICLES)
        .map(([k, [n]]) => `<button class="v" data-veh="${k}">${n}</button>`)
        .join('') +
      '<button class="v" data-veh="heli">Helicopter</button><button class="v" data-veh="jet">F/A-18F Super Hornet<span>on the runway</span></button>';
    $('#help').innerHTML =
      `<div class="hd"><h2>Controls</h2><span style="flex:1"></span><button class="x" data-close="help" aria-label="Close controls">×</button></div>` +
      [
        [
          'On foot',
          [
            ['W A S D', 'Walk'],
            ['Shift', 'Run'],
            ['Space', 'Jump'],
            ['F', 'Get in a nearby vehicle'],
            ['Click', 'Select the aircraft you are looking at'],
            ['Scroll', 'Zoom'],
          ],
        ],
        [
          'Driving',
          [
            ['W S', 'Accelerate, brake and reverse'],
            ['A D', 'Steer'],
            ['Space', 'Handbrake'],
            ['C', 'Change camera'],
            ['L', 'Headlights'],
            ['R', 'Return to the nearest road'],
            ['F', 'Get out'],
          ],
        ],
        [
          'Helicopter',
          [
            ['Space', 'Climb'],
            ['Shift', 'Descend'],
            ['W S', 'Fly forward and back'],
            ['A D', 'Spin on the spot, or turn when flying'],
            ['← →', 'Slide sideways'],
            ['Q E', 'Rudder pedals'],
            ['F', 'Get out once landed'],
          ],
        ],
        [
          'F/A-18F',
          [
            ['Space', 'More power. Keep holding for afterburner'],
            ['Shift', 'Less power, then speed brake or wheel brakes'],
            ['S W', 'Nose up, nose down'],
            ['A D', 'Turn at a steady height. Add S to turn tighter'],
            ['← →', 'Roll freely, for aerobatics. A or D levels it again'],
            ['Q E', 'Rudder'],
            ['C', 'Next view: chase, cockpit, wide, fly-by'],
            ['R', 'Back to the runway'],
            ['F', 'Get out once stopped'],
          ],
        ],
        [
          'Watching a flight',
          [
            ['C', 'Next view: chase, flight deck, window, wing, tower, fly-by'],
            ['Drag or mouse', 'Look around'],
            ['F', 'Return to where you were'],
          ],
        ],
        [
          'Anywhere',
          [
            ['V', 'Sound on or off'],
            ['Tab', 'Flight list'],
            ['M', 'Map'],
            ['N', 'Labels on or off'],
            ['P', 'Hide the interface'],
            ['Esc', 'Release the mouse'],
          ],
        ],
      ]
        .map(
          ([t, r]) =>
            `<div class="sec"><h3>${t}</h3><table>${r.map(([k, v]) => `<tr><td><kbd>${k}</kbd></td><td>${v}</td></tr>`).join('')}</table></div>`,
        )
        .join('') +
      '<div class="sec"><p>A gamepad also works: sticks to move and look, triggers for throttle, brake or climb.</p></div>';
    $('#places').innerHTML = this.app.places.map((p, i) => `<button data-place="${i}">${p.n}</button>`).join('');
  }
  open(id, v) {
    const right = ['flights', 'opts', 'garage', 'help'];
    const cur = id === 'flights' ? $('#flights').classList.contains('open') : !$('#' + id).hidden;
    const on = v ?? !cur;
    if (right.includes(id) && on) for (const r of right) if (r !== id) this.open(r, false);
    if (id === 'flights') $('#flights').classList.toggle('open', on);
    else $('#' + id).hidden = !on;
    document.querySelectorAll(`#bar [data-act="${id}"]`).forEach((b) => b.classList.toggle('on', on));
    if (id === 'card' && !on) {
      this.sel = null;
    }
    if (on && id === 'flights') {
      this.lh = null;
      this.list();
    }
    if (on && id === 'map') {
      const f = this.pl.focus();
      this.map.x = clampN(f.x, 5000);
      this.map.z = clampN(f.z, 5000);
      document.exitPointerLock?.();
      this.drawMap();
    }
    if (on && right.includes(id)) document.exitPointerLock?.();
    this.layout();
    return on;
  }
  bind() {
    const A = this.app;
    addEventListener('resize', () => this.layout());
    document.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || !b.closest('#ui')) return;
      if (b.dataset.close) return this.open(b.dataset.close, false);
      if (b.dataset.hex) {
        const p = this.fleet.map.get(b.dataset.hex);
        if (p) this.select(p, p !== this.sel ? false : true);
        this.lh = null;
        this.list();
        return;
      }
      if (b.dataset.veh) {
        A.bring(b.dataset.veh);
        this.open('garage', false);
        return;
      }
      if (b.dataset.place) {
        this.open('map', false);
        A.go(A.places[+b.dataset.place]);
        return;
      }
      const a = b.dataset.act,
        p = this.sel;
      if (!a) return;
      if (a === 'sound') {
        this.sound();
        b.blur();
        return;
      }
      if (a === 'nextdep') {
        const e = this.leaving()[0];
        if (e) {
          this.select(e[0], true);
          this.toast(`Following ${flightLabel(e[0].a)}${e[1].to ? ' to ' + e[1].to : ''}. ${e[1].t}.`);
          this.lh = null;
          this.list();
        }
        return;
      }
      if (['flights', 'opts', 'garage', 'help', 'map'].includes(a)) {
        this.open(a);
        b.blur();
        return;
      }
      if (!p) return;
      if (a === 'watch') this.pl.startWatch(p, 0);
      else if (a === 'deck') this.pl.startWatch(p, p.type === 'HELI' ? 0 : 1);
      else if (a === 'view') this.pl.action('KeyC');
      else if (a === 'stop') this.pl.stopWatch();
      else if (a === 'near') A.goNear(p);
      this.ch = null;
      this.card();
      b.blur();
    });
    $('#feed').onclick = () => {
      const source = this.fleet.sources[0];
      const age =
        source?.age == null
          ? ''
          : ` · Updated ${Math.round((source.age + performance.now() - this.fleet.lastMsg) / 1000)} s ago`;
      this.toast(`adsb.fi · ${this.feedStatus()[1]}${age}`, 6000);
    };
    $('#q').oninput = () => {
      this.lh = null;
      this.list();
    };
    const on = (id, ev, f) => $(id).addEventListener(ev, f);
    on('#o-time', 'change', (e) => {
      A.opt.time = e.target.value;
    });
    on('#o-hour', 'input', (e) => {
      A.opt.time = 'set';
      $('#o-time').value = 'set';
      A.opt.hour = +e.target.value;
    });
    on('#o-wx', 'change', (e) => A.weather(e.target.value));
    on('#o-lab', 'change', (e) => (this.labels = e.target.checked));
    on('#o-sc', 'change', (e) => {
      this.fleet.showScenery = e.target.checked;
      A.traffic.gk = -1;
    });
    on('#o-tr', 'change', (e) => (A.traffic.on = e.target.checked));
    on('#o-q', 'change', (e) => A.quality(e.target.value));
    on('#o-fov', 'input', (e) => (this.pl.fov = +e.target.value));
    on('#o-vol', 'input', (e) => {
      A.sfx.setVol(+e.target.value);
      if (A.sfx.muted && +e.target.value) this.sound(true);
    });
    on('#o-snd', 'change', (e) => this.sound(e.target.checked));
    on('#o-delay', 'change', (e) => this.fleet.setDelay(+e.target.value));
    $('#o-delay').value = this.fleet.delay;
    this.sound(!A.sfx.muted, true);
    const m = $('#map canvas');
    let dr = null;
    m.onpointerdown = (e) => {
      dr = { x: e.clientX, y: e.clientY, mx: this.map.x, mz: this.map.z, mv: 0 };
      m.setPointerCapture(e.pointerId);
    };
    m.onpointermove = (e) => {
      if (!dr) return;
      const dx = e.clientX - dr.x,
        dy = e.clientY - dr.y;
      if (Math.hypot(dx, dy) > 4) dr.mv = 1;
      if (dr.mv) {
        this.map.x = dr.mx - dx / this.map.s;
        this.map.z = dr.mz - dy / this.map.s;
      }
    };
    m.onpointerup = (e) => {
      if (dr && !dr.mv) {
        const x = this.map.x + (e.clientX - innerWidth / 2) / this.map.s,
          z = this.map.z + (e.clientY - innerHeight / 2) / this.map.s;
        let b = null,
          bd = 16 / this.map.s;
        for (const p of this.fleet.map.values())
          if (p.init) {
            const d = Math.hypot(p.pos.x - x, p.pos.z - z);
            if (d < bd) {
              bd = d;
              b = p;
            }
          }
        this.open('map', false);
        if (b) this.select(b, true);
        else A.jump(x, z);
      }
      dr = null;
    };
    m.onwheel = (e) => {
      e.preventDefault();
      const k = Math.exp(-e.deltaY * 0.0014),
        s = Math.min(3, Math.max(this.wb ? 0.012 : 0.05, this.map.s * k)),
        mx = e.clientX - innerWidth / 2,
        mz = e.clientY - innerHeight / 2;
      this.map.x += mx / this.map.s - mx / s;
      this.map.z += mz / this.map.s - mz / s;
      this.map.s = s;
    };
  }
  sound(on = this.app.sfx.muted, quiet) {
    this.app.sfx.setMute(!on);
    const b = $('#snd');
    b.classList.toggle('off', !on);
    b.setAttribute('aria-pressed', on);
    b.title = on ? 'Turn sound off (V)' : 'Turn sound on (V)';
    $('#o-snd').checked = on;
    if (!quiet) this.toast(on ? 'Sound on' : 'Sound off');
  }
  // Gives every open panel its own space, whatever the window size, so none covers another's buttons.
  layout() {
    const W = innerWidth,
      H = innerHeight,
      U = $('#ui'),
      top = $('#top'),
      bar = $('#bar'),
      card = $('#card'),
      gauge = $('#gauge'),
      keys = $('#keys'),
      prompt = $('#prompt'),
      radar = $('#radar');
    const camera = this.app.eng.camera;
    if (U.hidden) {
      if (camera.view?.enabled) camera.clearViewOffset();
      return;
    }
    const M = 16,
      put = (e, o) => {
        for (const k in o) {
          const v = typeof o[k] === 'number' ? Math.round(o[k]) + 'px' : o[k];
          if (e.style[k] !== v) e.style[k] = v;
        }
      };
    if (this.lw !== W || this.lf !== $('#feed').textContent.length) {
      this.lw = W;
      this.lf = $('#feed').textContent.length;
      for (let k = 0; k < 5; k++) {
        U.dataset.top = k;
        if (top.offsetLeft + top.offsetWidth + 8 <= bar.offsetLeft) break;
      }
    } // drop the least important header items until both ends fit
    const side = ['flights', 'opts', 'garage', 'help']
      .map((i) => $('#' + i))
      .find((e) => (e.id === 'flights' ? e.classList.contains('open') : !e.hidden));
    const has = !card.hidden,
      rl = M + 220 + M;
    card.classList.remove('tucked', 'long');
    card.classList.toggle('long', has && card.scrollHeight > card.clientHeight + 2);
    radar.classList.remove('tucked');
    put(card, { bottom: M });
    if (side) put(side, { maxHeight: `${H - 96}px` });
    if (has) {
      const cw = Math.min(360, W - 2 * M),
        sw = side ? side.offsetWidth : 0;
      if (!side || W - M - sw - M - cw >= rl) put(card, { right: M + (side ? sw + M : 0) });
      else {
        const room = H - 64 - card.offsetHeight - 2 * M;
        put(card, { right: M });
        if (room >= 180) put(side, { maxHeight: `${room}px` });
        else card.classList.add('tucked');
      }
    }
    const cr = has && !card.classList.contains('tucked') ? card.getBoundingClientRect() : null,
      sr = side?.getBoundingClientRect();
    // Keep a followed aircraft centred in the uncovered part of the view.
    // Moving the projection also keeps the labels registered with the plane.
    const space = Math.min(W, cr?.left ?? W, sr?.left ?? W);
    if (this.pl.watch && space < W && space > 200) {
      camera.setViewOffset(W, H, (W - space) / 2, space < W / 2 ? H * 0.08 : 0, W, H);
    } else if (camera.view?.enabled) camera.clearViewOffset();
    {
      const m = radar.getBoundingClientRect();
      if ([cr, sr].some((q) => q && q.left < m.right + 8 && q.bottom > m.top - 8)) radar.classList.add('tucked');
    }
    /* a very narrow window has no room for the mini-map as well */ const mini = !radar.classList.contains('tucked'),
      left = mini ? rl : M;
    const free = (bottom, h) => {
      let r = W - M;
      for (const q of [cr, sr])
        if (q && q.bottom > H - bottom - h - 8 && q.top < H - bottom + 8) r = Math.min(r, q.left - M);
      return r;
    };
    const up = mini ? rl : M,
      place = (e, base) => {
        e.classList.remove('tucked', 'compact');
        if (e.hidden) return base;
        for (const small of e === gauge ? [0, 1] : [0]) {
          e.classList.toggle('compact', !!small);
          const w = Math.ceil(e.getBoundingClientRect().width),
            h = e.offsetHeight;
          for (const b of [base, Math.max(base, up), cr ? H - cr.top + 12 : 1e9, sr ? H - sr.top + 12 : 1e9]) {
            const l = b < up ? left : M,
              r = free(b, h);
            if (b + h < H - 62 && r - l >= w) {
              put(e, {
                left: Math.max(l, Math.min(r - w, (W - w) / 2)),
                bottom: b,
                top: 'auto',
                transform: 'none',
              });
              return b + h + 12;
            }
          }
        }
        e.classList.add('tucked');
        return base;
      };
    const next = place(keys, place(gauge, 20));
    place(prompt, Math.max(next, H * 0.4 - 44));
  }
  mode() {
    const p = this.pl;
    $('#cross').style.display = p.mode === 'walk' ? 'block' : 'none';
    $('#gauge').hidden = p.mode === 'walk' || this.cab();
    this.gh = null;
    this.ch = null;
    this.card();
    this.layout();
  }
  warn() {
    const v = this.pl.veh,
      w = (this.pl.mode === 'fly' && v.kind === 'jet' && v.warn) || '';
    if (w !== this.wn && (w || performance.now() - (this.wt || 0) > 900)) {
      this.wn = w;
      this.wt = performance.now();
      if (w) this.toast(w, 1400);
    }
  }
  cab() {
    const p = this.pl;
    return p.mode === 'fly' && p.veh.kind === 'jet' && p.view === 1;
  } // the jet's own instruments take over in its cockpit
  // Helicopter keys stay up until each has been tried, or for 40 seconds.
  keys() {
    const p = this.pl,
      el = $('#keys'),
      on = p.mode === 'fly',
      jet = on && p.veh.kind === 'jet';
    if (!on || this.kj !== jet) {
      el.hidden = true;
      this.kt = null;
      this.kj = jet;
      if (!on) return;
    }
    if (this.kt === null || this.kt === undefined) {
      this.kt = performance.now();
      this.kd = new Set();
      el.classList.remove('out');
      el.innerHTML = (
        jet
          ? [
              ['Space', 'Power'],
              ['Shift', 'Slow, brake'],
              ['S', 'Nose up'],
              ['W', 'Nose down'],
              ['A D', 'Turn'],
              ['← →', 'Roll'],
              ['C', 'View'],
            ]
          : [
              ['Space', 'Up'],
              ['Shift', 'Down'],
              ['A D', 'Spin or turn'],
              ['W S', 'Forward, back'],
              ['← →', 'Slide'],
            ]
      )
        .map(
          ([k, v]) =>
            `<span>${k
              .split(' ')
              .map((q) => `<kbd>${q}</kbd>`)
              .join('')}${v}</span>`,
        )
        .join('');
      el.hidden = false;
    }
    for (const [k, c] of [
      ['u', 'Space'],
      ['d', 'ShiftLeft'],
      ['s', 'KeyA'],
      ['s', 'KeyD'],
      ['f', 'KeyW'],
      ['f', 'KeyS'],
    ])
      if (p.keys.has(c)) this.kd.add(k);
    const t = performance.now() - this.kt;
    if (!el.hidden && (t > 40000 || (this.kd.size > 3 && t > 12000))) {
      if (!this.kf) {
        el.classList.add('out');
        this.kf = setTimeout(() => {
          el.hidden = true;
          this.kf = 0;
        }, 600);
      }
    }
  }
  gauge() {
    this.keys();
    this.warn();
    const p = this.pl,
      el = $('#gauge');
    if (p.mode === 'walk') return;
    const cb = this.cab();
    if (cb !== el.hidden) {
      el.hidden = cb;
      this.layout();
    }
    if (cb) return;
    let c = [];
    if (p.mode === 'drive') {
      const v = p.veh;
      c = [
        [nf(Math.abs(v.u) * 3.6), 'km/h'],
        [v.gear, 'gear'],
        [this.road || v.name, this.road ? v.name : 'vehicle', 1],
      ];
    } else if (p.mode === 'fly' && p.veh.kind === 'jet') {
      const v = p.veh,
        d = Math.hypot(v.pos.x, v.pos.z) / 1000;
      c = [
        [nf(v.V * 3.6), v.mach > 0.4 ? `km/h (Mach ${v.mach.toFixed(2)})` : `km/h (${nf(v.V / 0.5144)} kt)`],
        [nf(v.pos.y), 'm altitude'],
        [nf(Math.round(v.agl)), 'm above ground'],
        [
          v.ab > 0.3
            ? '<span style="font-size:inherit;color:var(--amber)">Burner</span>'
            : Math.round(v.thr * 100) + '%',
          v.sb > 0.3
            ? v.ground
              ? 'brakes on'
              : 'speed brake'
            : v.gearP > 0.02 && !v.ground
              ? v.gearP > 0.95
                ? 'wheels down'
                : 'wheels moving'
              : 'power',
        ],
        [v.nz.toFixed(1) + ' g', 'load'],
        [d < 10 ? d.toFixed(1) : nf(d), 'km from airport'],
      ];
      if (innerWidth < 1000) c = [c[0], c[1], c[3], c[5]];
    } else if (p.mode === 'fly') {
      const v = p.veh;
      c = [
        [nf(v.ias * 3.6), `km/h (${nf(v.ias / 0.5144)} kt)`],
        [nf(v.pos.y), `m altitude (${nf(v.pos.y / FT)} ft)`],
        [nf(v.agl), 'm above ground'],
        [(v.vel.y >= 0 ? '+' : '−') + Math.abs(v.vel.y).toFixed(1), 'm/s climb'],
        [Math.round(v.nr * 100) + '%', 'rotor speed'],
      ];
      if (innerWidth < 1000) c.splice(1, 1);
    } else {
      const w = p.watch;
      if (w)
        c = [
          [
            esc(flightLabel(w.a)),
            ['Chase view', 'Flight deck', 'Window seat', 'Wing view', 'Control tower', 'Fly-by'][p.wview],
          ],
          [nf(w.gs * 3.6), `km/h (${nf(w.gs / 0.5144)} kt)`],
          [nf(w.pos.y), `m altitude (${nf(w.pos.y / FT)} ft)`],
        ];
      else c = [['Control tower', 'Select a flight to track it']];
    }
    const h = c.map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('');
    if (h !== this.gh) {
      el.innerHTML = this.gh = h;
      if (h.length !== this.gl) {
        this.gl = h.length;
        this.layout();
      }
    }
  }
  nearRoad() {
    const f = this.pl.focus();
    let b = null,
      bd = 14;
    for (const r of world.roads) {
      if (!r.n) continue;
      for (let i = 0; i < r.p.length; i += 3) {
        const dx = r.p[i] - f.x,
          dz = r.p[i + 1] - f.z;
        if (Math.abs(dx) > 14 || Math.abs(dz) > 14 || Math.abs(r.p[i + 2] - f.y) > 3) continue;
        const d = Math.hypot(dx, dz);
        if (d < bd) {
          bd = d;
          b = r.n;
        }
      }
    }
    return b;
  }
  tick(dt, now) {
    if (this.rq.length && !this.rb) this.pump();
    this.t5 -= dt;
    if (this.t5 < 0) {
      this.t5 = 0.25;
      this.layout();
      const F = this.fleet,
        fe = $('#feed'),
        st = this.feedStatus();
      fe.className = st[0];
      fe.lastElementChild.textContent = st[1];
      const d = this.app.now();
      $('#clock').textContent =
        d.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Sydney' }) +
        (this.app.opt.time === 'set' ? ' (set)' : '');
      const w = this.app.sky.wx;
      const liveWeather = this.app.opt.wx === 'live' && this.app.metar;
      $('#wx').textContent =
        `${liveWeather ? '' : 'Simulated · '}${Math.round(w.temp)} °C, ${w.wspd ? `${comp(w.wdir)} wind ${nf(w.wspd * KT)}${w.gust ? ' gusting ' + nf(w.gust * KT) : ''} km/h` : 'calm'}`;
      if (!$('#opts').hidden) {
        $('#o-metar').textContent =
          (liveWeather
            ? ''
            : this.app.opt.wx === 'live'
              ? 'Airport report unavailable. Showing simulated weather. '
              : 'Simulated weather. ') + (w.raw || '');
        const L = new Date(+d + sydOffset(d)),
          hh = L.getUTCHours() + L.getUTCMinutes() / 60;
        if (this.app.opt.time === 'live') $('#o-hour').value = hh;
        $('#o-hl').textContent = d.toLocaleTimeString('en-AU', {
          hour: 'numeric',
          minute: '2-digit',
          timeZone: 'Australia/Sydney',
        });
        $('#o-perf').textContent =
          `${Math.round(this.app.fps)} frames per second at ${this.app.eng.W} × ${this.app.eng.H}`;
      }
      if (this.pl.mode === 'drive') {
        this.rt = (this.rt || 0) + 1;
        if (this.rt % 3 === 0) this.road = this.nearRoad();
      }
      this.list();
      this.card();
      if (this.pl.mode === 'watch' && this.pl.watch && !F.map.has(this.pl.watch.hex)) {
        this.pl.stopWatch();
        this.toast('That flight has left coverage.');
      }
    }
    const pr = $('#prompt'),
      v = this.pl.mode === 'walk' ? this.pl.near() : null,
      tx = v
        ? `<kbd>F</kbd>${v.kind === 'heli' || v.kind === 'jet' ? 'Fly' : 'Drive'} the ${v.kind === 'jet' ? v.name : v.name.toLowerCase()}`
        : '';
    if (tx !== this.px) {
      this.px = tx;
      pr.innerHTML = tx;
      pr.hidden = !tx;
      this.layout();
    }
    this.fr = (this.fr || 0) + 1;
    if (this.fr % 2 === 0) {
      this.gauge();
      this.radar();
    }
    if (!$('#map').hidden) this.drawMap();
    this.drawLabels();
  }
  radar() {
    const g = this.rg,
      S = 440,
      f = this.pl.focus(),
      agl = f.y - groundH(f.x, f.z),
      distance = Math.hypot(f.x, f.z),
      regional = this.pl.mode === 'watch' && distance > this.bR,
      R =
        this.pl.mode === 'walk'
          ? 420
          : this.pl.mode === 'drive'
            ? 650
            : this.pl.mode === 'fly' && this.pl.veh.kind === 'jet'
              ? Math.min(20000, 3000 + this.pl.veh.V * 14 + agl * 4)
              : Math.max(regional ? distance * 1.36 : 0, Math.min(9000, 1500 + agl * 9)),
      k = S / 2 / R;
    if (!(this.wb?.j >= 1400) && (regional || this.pl.vehicles.some((o) => o.kind === 'jet'))) this.wide();
    let h = this.pl.heading();
    if (this.pl.mode === 'walk') h = this.pl.yaw;
    else if (this.pl.mode === 'watch') h = this.pl.watch?.hdg ?? 0;
    g.clearRect(0, 0, S, S);
    g.save();
    g.beginPath();
    g.arc(S / 2, S / 2, S / 2, 0, 7);
    g.clip();
    g.fillStyle = '#1b2226';
    g.fillRect(0, 0, S, S);
    g.translate(S / 2, S / 2);
    g.rotate(-h);
    this.chart(g, f.x, f.z, 0, R, k);
    for (const v of this.pl.vehicles) {
      if (v === this.pl.veh) continue;
      g.fillStyle = '#5fd38d';
      g.beginPath();
      g.arc((v.pos.x - f.x) * k, (v.pos.z - f.z) * k, 5, 0, 7);
      g.fill();
    }
    for (const p of this.fleet.map.values()) {
      if (!p.init || (regional && p.gnd)) continue;
      const x = (p.pos.x - f.x) * k,
        y = (p.pos.z - f.z) * k;
      if (Math.hypot(x, y) > S / 2) continue;
      const T = TYPES[p.type];
      if (p.type === 'VEH') {
        this.car(g, x, y, p.hdg, 1.5, this.color(p));
        continue;
      }
      this.plane(g, x, y, p.hdg, Math.max(1.25, ((T?.L || 12) * k) / 19), this.color(p));
    }
    if (regional) {
      // A tracked flight can be far outside the map. Keep the airport in
      // view and the label upright on the heading-up radar.
      g.translate(-f.x * k, -f.z * k);
      g.rotate(h);
      g.font = 'bold 22px Helvetica, Arial';
      g.textAlign = 'center';
      g.strokeStyle = '#111d28';
      g.fillStyle = '#ffc72c';
      g.lineWidth = 5;
      g.strokeText('YSSY', 0, -12);
      g.fillText('YSSY', 0, -12);
    }
    g.restore();
    g.save();
    g.translate(S / 2, S / 2);
    g.fillStyle = '#fff';
    g.strokeStyle = '#0d1216';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, -13);
    g.lineTo(9, 10);
    g.lineTo(0, 5);
    g.lineTo(-9, 10);
    g.closePath();
    g.stroke();
    g.fill();
    g.rotate(-h);
    g.fillStyle = '#ffc72c';
    g.font = '700 24px Helvetica, Arial';
    g.textAlign = 'center';
    g.fillText('N', 0, -S / 2 + 26);
    g.restore();
  }
  drawMap() {
    const c = $('#map canvas'),
      d = Math.min(2, devicePixelRatio),
      W = (innerWidth * d) | 0,
      H = (innerHeight * d) | 0;
    if (c.width !== W || c.height !== H) {
      c.width = W;
      c.height = H;
    }
    const g = c.getContext('2d'),
      M = this.map,
      k = M.s * d;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#11181c';
    g.fillRect(0, 0, W, H);
    const X = (x) => (x - M.x) * k + W / 2,
      Y = (z) => (z - M.z) * k + H / 2;
    g.imageSmoothingQuality = 'high';
    if (this.wb) g.drawImage(this.wb.c, X(-this.wR), Y(-this.wR), 2 * this.wR * k, 2 * this.wR * k);
    g.drawImage(this.bm, X(-this.bR), Y(-this.bR), 2 * this.bR * k, 2 * this.bR * k);
    g.font = `600 ${12 * d}px Helvetica, Arial`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    for (const v of this.pl.vehicles) {
      g.fillStyle = '#5fd38d';
      g.beginPath();
      g.arc(X(v.pos.x), Y(v.pos.z), 4 * d, 0, 7);
      g.fill();
    }
    for (const p of this.fleet.map.values()) {
      if (!p.init) continue;
      const T = TYPES[p.type],
        s = Math.max(0.95 * d, ((T?.L || 12) * k) / 19);
      const x = X(p.pos.x),
        y = Y(p.pos.z);
      if (x < -50 || y < -50 || x > W + 50 || y > H + 50) continue;
      if (p.type === 'VEH') {
        this.car(g, x, y, p.hdg, d * 0.9, this.color(p));
        if (M.s < 0.7) continue;
      } else this.plane(g, x, y, p.hdg, s, this.color(p));
      g.fillStyle = '#eef2f3';
      g.strokeStyle = 'rgba(10,14,17,.85)';
      g.lineWidth = 3 * d;
      const t = flightLabel(p.a);
      g.strokeText(t, x + 10 * s + 3, y);
      g.fillText(t, x + 10 * s + 3, y);
    }
    const f = this.pl.focus();
    g.save();
    g.translate(X(f.x), Y(f.z));
    g.rotate(this.pl.heading());
    g.scale(d, d);
    g.fillStyle = '#ff5a3c';
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, -12);
    g.lineTo(8, 9);
    g.lineTo(0, 5);
    g.lineTo(-8, 9);
    g.closePath();
    g.stroke();
    g.fill();
    g.restore();
  }
  drawLabels() {
    const c = this.lc,
      d = Math.min(2, devicePixelRatio),
      W = innerWidth,
      H = innerHeight;
    if (c.width !== ((W * d) | 0) || c.height !== ((H * d) | 0)) {
      c.width = (W * d) | 0;
      c.height = (H * d) | 0;
    }
    const g = this.lg;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, W, H);
    this.boxes.length = 0;
    if (this.hidden || this.app.sky.tun > 0.5) return;
    const cam = this.pl.cam,
      V = (this._v ||= new THREE.Vector3()),
      // Scenery labels can appear before the first live aircraft.
      direction = (this._w ||= new THREE.Vector3()),
      L = [];
    const own = this.pl.mode === 'watch' && this.pl.wview > 0 && this.pl.wview < 4 ? this.pl.watch : null;
    for (const p of this.fleet.map.values()) {
      if (!p.init || p === own || !p.model?.g.visible) continue;
      const T = TYPES[p.type] || { yc: 2, Dh: 2, L: 10 };
      V.copy(p.pos);
      V.y += T.yc + T.Dh * 0.5 + T.L * 0.09;
      V.project(cam);
      if (V.z > 1 || (V.z < -1 && !cam.reversedDepth) || Math.abs(V.x) > 1.1 || Math.abs(V.y) > 1.1) continue;
      const f = direction.copy(p.pos).sub(cam.position);
      const e = cam.matrixWorld.elements;
      if (f.x * -e[8] + f.y * -e[9] + f.z * -e[10] <= 0) continue;
      const x = (V.x * 0.5 + 0.5) * W,
        y = (-V.y * 0.5 + 0.5) * H;
      this.boxes.push([p, x, y, Math.max(26, (T.L / p.dist) * H * 0.6)]);
      if (!this.labels && p !== this.sel) continue;
      if (
        p.gnd &&
        p.dist >
          (p === this.sel ? 9000 : p.a.parked ? 450 : p.type === 'VEH' ? 700 : this.pl.mode === 'drive' ? 1200 : 2400)
      )
        continue;
      L.push([p, x, y]);
    }
    L.sort((a, b) => (b[0] === this.sel) - (a[0] === this.sel) || a[0].dist - b[0].dist);
    const done = [];
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    for (const [p, x, y0] of L.slice(0, 46)) {
      const a = p.a,
        t1 = flightLabel(a),
        near = p.dist < 6000 || p === this.sel,
        t2 = near
          ? a.parked
            ? `${p.type === 'VEH' ? 'Vehicle' : a.type || 'Aircraft'}, last heard here`
            : p.type === 'VEH'
              ? 'Airport vehicle'
              : p.gnd
                ? a.type || p.name
                : `${a.type || p.name}  ${nf(Math.round(p.pos.y / 10) * 10)} m`
          : '';
      g.font = '600 12.5px Helvetica, Arial';
      const w1 = g.measureText(t1).width;
      g.font = '11.5px Helvetica, Arial';
      const w = Math.max(w1, t2 ? g.measureText(t2).width : 0) + 14,
        h = t2 ? 33 : 19;
      let y = y0 - h / 2 - 9,
        ok = false;
      for (let i = 0; i < 6; i++) {
        if (!done.some((q) => Math.abs(q[0] - x) < (q[2] + w) / 2 + 2 && Math.abs(q[1] - y) < (q[3] + h) / 2 + 2)) {
          ok = true;
          break;
        }
        y -= 20;
      }
      if (!ok) continue;
      done.push([x, y, w, h]);
      g.globalAlpha = a.parked ? 0.72 : 1;
      g.strokeStyle = this.color(p);
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(x, y + h / 2);
      g.lineTo(x, y0 + 2);
      g.stroke();
      g.fillStyle = p === this.sel ? '#ffc72c' : 'rgba(13,18,22,.8)';
      g.beginPath();
      g.roundRect(x - w / 2, y - h / 2, w, h, 4);
      g.fill();
      g.fillStyle = p === this.sel ? '#111' : this.color(p);
      g.font = '600 12.5px Helvetica, Arial';
      g.fillText(t1, x, t2 ? y - 7 : y + 0.5);
      if (t2) {
        g.fillStyle = p === this.sel ? '#222' : '#c4ced2';
        g.font = '11.5px Helvetica, Arial';
        g.fillText(t2, x, y + 8);
      }
      g.globalAlpha = 1;
    }
    if (this.labels && this.pl.mode === 'fly') this.sights(g, cam, W, H, done);
    if (this.fleet.showScenery && this.labels && this.pl.mode === 'walk')
      for (const s of this.fleet.scenery) {
        if (s.hide || s.dist > 70) continue;
        V.copy(s.pos);
        V.y += TYPES[s.type].yc + TYPES[s.type].Dh * 0.8;
        V.project(cam);
        const f = direction.copy(s.pos).sub(cam.position),
          e = cam.matrixWorld.elements;
        if (f.x * -e[8] + f.y * -e[9] + f.z * -e[10] <= 0 || Math.abs(V.x) > 1) continue;
        g.font = '11.5px Helvetica, Arial';
        const t = 'Placeholder, not a live aircraft',
          w = g.measureText(t).width + 14,
          x = (V.x * 0.5 + 0.5) * W,
          y = Math.max(60, (-V.y * 0.5 + 0.5) * H);
        g.fillStyle = 'rgba(13,18,22,.55)';
        g.beginPath();
        g.roundRect(x - w / 2, y - 10, w, 20, 4);
        g.fill();
        g.fillStyle = '#a5b1b7';
        g.fillText(t, x, y + 0.5);
      }
  }
  // Names of the sights when flying, fading out with distance and once you are on top of them
  sights(g, cam, W, H, done) {
    const V = this._v,
      e = cam.matrixWorld.elements,
      c = cam.position;
    if (this.pl.veh.agl < 25) return;
    for (const s of [...SIGHTS, AIRPORT]) {
      const d = Math.hypot(s.x - c.x, s.z - c.z);
      if (d < (s === AIRPORT ? 5500 : 350) || d > 30000) continue;
      V.set(s.x, groundH(s.x, s.z) + s.h, s.z);
      const fx = V.x - c.x,
        fy = V.y - c.y,
        fz = V.z - c.z;
      if (fx * -e[8] + fy * -e[9] + fz * -e[10] <= 0) continue;
      V.project(cam);
      if (Math.abs(V.x) > 1 || Math.abs(V.y) > 1) continue;
      const x = (V.x * 0.5 + 0.5) * W,
        y0 = (-V.y * 0.5 + 0.5) * H,
        t = `${s.n}  ${d < 9950 ? (d / 1000).toFixed(1) : Math.round(d / 1000)} km`;
      g.font = '600 13px Helvetica, Arial';
      const w = g.measureText(t).width + 16,
        h = 21;
      let y = y0 - 34,
        ok = false;
      for (let i = 0; i < 4; i++) {
        if (!done.some((q) => Math.abs(q[0] - x) < (q[2] + w) / 2 + 3 && Math.abs(q[1] - y) < (q[3] + h) / 2 + 3)) {
          ok = true;
          break;
        }
        y -= 24;
      }
      if (!ok || y < 64) continue;
      done.push([x, y, w, h]);
      const cab = this.cab();
      if (cab && (Math.abs(V.x) * innerWidth) / innerHeight < 0.42 && Math.abs(V.y) < 0.4) continue;
      /* keep the head-up display clear */ g.globalAlpha = Math.min(1, 1.25 - d / 30000) * (cab ? 0.7 : 1);
      g.strokeStyle = 'rgba(255,255,255,.75)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x, y + h / 2);
      g.lineTo(x, y0);
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,.9)';
      g.beginPath();
      g.roundRect(x - w / 2, y - h / 2, w, h, 4);
      g.fill();
      g.fillStyle = '#10181d';
      g.textAlign = 'center';
      g.fillText(t, x, y + 0.5);
      g.globalAlpha = 1;
    }
  }
  pick(x, y) {
    let b = null,
      bd = 1e9;
    for (const [p, px, py, r] of this.boxes) {
      const d = Math.hypot(px - x, py - y + 4);
      if (d < Math.max(36, r) && d < bd) {
        bd = d;
        b = p;
      }
    }
    return b;
  }
}
const clampN = (v, m) => Math.max(-m, Math.min(m, v));
