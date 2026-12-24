// Browser-independent normalization for the single Sydney snapshot and optional lookups.
export const AIRCRAFT_URL = '/yssy/api/aircraft';
export const INTERVAL = 3000;
const nearAirport = (a) =>
  Number.isFinite(a.lat) &&
  Number.isFinite(a.lon) &&
  Math.abs(a.lat + 33.9461) < 0.03 &&
  Math.abs(a.lon - 151.1772) < 0.03;
const text = (value) => (typeof value === 'string' ? value.trim().slice(0, 100) : '');
const clean = (value) =>
  text(value)
    .replace(/[^A-Za-z0-9 -]/g, '')
    .trim();
const number = (value) => (Number.isFinite(value) ? value : null);
const direction = (value) => (Number.isFinite(value) && value >= 0 && value <= 360 ? value : null);
const hexOk = (value) => typeof value === 'string' && /^[0-9a-f]{6}$/i.test(value);
export const callsignOk = (value) => typeof value === 'string' && /^[A-Z]{3}[0-9A-Z]{1,5}$/.test(value);

export function stamp(data) {
  const t = data?.now;
  return Number.isFinite(t) && t > 0 ? (t < 1e12 ? t * 1000 : t) : null;
}

export function snapshotTime(data, now) {
  const t = stamp(data);
  if (!t || !Array.isArray(data.ac ?? data.aircraft)) throw new Error('Invalid snapshot');
  if (now - t > 30000 || t - now > 10000) throw new Error('Stale snapshot');
  return t;
}

export function retryDelay(previous, retryAfter, now) {
  const seconds = Number(retryAfter);
  const delay = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retryAfter) - now;
  return Math.max(Math.min(60000, previous * 2), delay > 0 ? Math.min(delay, 2147483647) : 0);
}

function report(o, now, src) {
  // The 45 NM feed is local to Sydney. Reject unpositioned reports and bad coordinates.
  if (
    !hexOk(o?.hex) ||
    !Number.isFinite(o.lat) ||
    !Number.isFinite(o.lon) ||
    Math.abs(o.lat + 33.9461) > 1 ||
    Math.abs(o.lon - 151.1772) > 1
  )
    return null;
  const age = o.seen_pos ?? o.seen ?? 0;
  if (!Number.isFinite(age) || age < 0 || age > 90) return null;
  return {
    hex: o.hex.toLowerCase(),
    cs: clean(o.flight),
    reg: text(o.r),
    type: text(o.t),
    desc: text(o.desc),
    op: text(o.ownOp),
    cat: clean(o.category).toUpperCase(),
    lat: o.lat,
    lon: o.lon,
    gnd: o.alt_baro === 'ground' ? 1 : 0,
    alt: number(o.alt_baro),
    geo: number(o.alt_geom),
    gs: number(o.gs),
    trk: direction(o.track),
    hdg: direction(o.true_heading),
    roll: number(o.roll),
    tr: number(o.track_rate),
    vr: number(o.baro_rate) ?? number(o.geom_rate),
    sq: text(o.squawk),
    ias: number(o.ias),
    wd: direction(o.wd),
    ws: number(o.ws),
    t: now - age * 1000,
    mlat: o.type === 'mlat' ? 1 : 0,
    src,
  };
}

export class Feed {
  constructor(parked = []) {
    this.fleet = new Map();
    this.hist = new Map();
    this.tried = new Set();
    this.parked = new Map();
    // A damaged local cache must never prevent the live feed starting.
    if (!Array.isArray(parked)) return;
    for (const entry of parked) {
      if (!Array.isArray(entry)) continue;
      const [hex, p] = entry;
      if (!p?.parked || !p.gnd || !Number.isFinite(p.t) || !nearAirport(p)) continue;
      const a = report(
        {
          hex,
          flight: p.cs,
          r: p.reg,
          t: p.type,
          desc: p.desc,
          category: p.cat,
          ownOp: p.op,
          lat: p.lat,
          lon: p.lon,
          alt_baro: 'ground',
          gs: 0,
          true_heading: p.hdg,
          track: p.trk,
        },
        p.t,
        'adsb.fi',
      );
      if (a) this.parked.set(a.hex, { ...a, parked: 1 });
    }
  }

  take(data, now, src) {
    const list = data.ac ?? data.aircraft;
    for (const o of list) {
      const a = report(o, now, src);
      if (a) this.merge(a);
    }
    return list.length;
  }

  merge(a) {
    const previous = this.fleet.get(a.hex);
    const fields = ['type', 'reg', 'op', 'desc', 'cs', 'cat', 'sq'];
    if (previous && previous.t >= a.t - 50) {
      // A repeated or late position can still fill in missing identity details.
      for (const key of fields) if (!previous[key] && a[key]) previous[key] = a[key];
      return;
    }
    if (previous) {
      for (const key of fields) if (!a[key]) a[key] = previous[key];
      if (a.gnd && a.hdg === null && (a.gs || 0) < 2) a.hdg = previous.hdg;
      if (a.gnd && a.hdg === null && a.trk === null) a.trk = previous.trk;
    }
    this.fleet.set(a.hex, a);
    const history = this.hist.get(a.hex) || [];
    history.push(a);
    while (history.length > 2 && history[1].t < a.t - 100000) history.shift();
    this.hist.set(a.hex, history);
  }

  sweep(now) {
    for (const [hex, a] of this.fleet) {
      const ground = a.gnd && nearAirport(a);
      if (now - a.t <= (ground ? 90000 : 60000)) continue;
      if (ground && (a.gs || 0) < 8) this.parked.set(hex, { ...a, parked: 1 });
      this.fleet.delete(hex);
      this.hist.delete(hex);
      this.tried.delete(hex);
    }
    for (const [hex, a] of this.parked) {
      if (now - a.t > 36e6 || a.t > now || this.fleet.has(hex)) this.parked.delete(hex);
    }
  }

  // Attempt at most one missing type per poll. Movement updates can replace the
  // current record while the lookup is in flight.
  async fill(get) {
    for (const { hex, type } of this.fleet.values()) {
      if (type || this.tried.has(hex)) continue;
      this.tried.add(hex);
      const x = (await get(hex))?.response?.aircraft;
      const a = this.fleet.get(hex);
      if (x && a && !a.type) {
        a.type = text(x.icao_type);
        a.reg ||= text(x.registration);
        a.op ||= text(x.registered_owner);
        a.desc ||= text(x.type);
      }
      return;
    }
  }

  snapshot(first, now, since, sources) {
    return {
      now,
      since,
      sources,
      hist: first ? [...this.hist.values()].flatMap((h) => h.slice(0, -1)) : undefined,
      ac: [...this.fleet.values()],
      parked: [...this.parked.values()],
    };
  }
}

export function routeOf(data) {
  const route = data?.response?.flightroute;
  if (!route?.origin || !route.destination) return null;
  const airport = (a) => ({ c: text(a.iata_code), n: text(a.municipality) });
  return {
    al: text(route.airline?.name),
    no: text(route.callsign_iata),
    from: airport(route.origin),
    to: airport(route.destination),
  };
}

// Ignore old, incomplete or unrelated reports. Only pass known fields to Sky.
export function weatherOf(data, now) {
  const m = data?.[0];
  if (m?.icaoId !== 'YSSY' || !Number.isFinite(m.temp) || !Number.isFinite(m.obsTime)) return null;
  const age = now - m.obsTime * 1000;
  if (age > 7200000 || age < -600000) return null;
  return {
    obsTime: m.obsTime,
    rawOb: text(m.rawOb),
    temp: m.temp,
    dewp: number(m.dewp) ?? m.temp - 10,
    wdir: direction(m.wdir) ?? 0,
    wspd: number(m.wspd) || 0,
    wgst: number(m.wgst) || 0,
    altim: number(m.altim) ?? 1013,
    visib: number(m.visib) ?? (text(m.visib) || '6+'),
    clouds: Array.isArray(m.clouds)
      ? m.clouds
          .filter((c) => /^(FEW|SCT|BKN|OVC|VV)$/.test(text(c?.cover)))
          .map((c) => ({ cover: text(c.cover), base: number(c.base) }))
      : [],
  };
}
