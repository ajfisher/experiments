// Browser-independent normalization for the single Sydney snapshot and optional lookups.
export const AIRCRAFT_URL = '/yssy/api/aircraft';
export const INTERVAL = 3000;
const nearAirport = (a) =>
  Number.isFinite(a.lat) &&
  Number.isFinite(a.lon) &&
  Math.abs(a.lat + 33.9461) < 0.03 &&
  Math.abs(a.lon - 151.1772) < 0.03;
const text = (value) => (typeof value === 'string' ? value.trim().slice(0, 100) : '');
const identity = (value) => {
  const field = text(value);
  return /^(?:-+|\?+|N\/A|NONE|NULL|UNKNOWN)$/i.test(field) ? '' : field;
};
const clean = (value) =>
  text(value)
    .replace(/[^A-Za-z0-9 -]/g, '')
    .trim();
const number = (value) => (Number.isFinite(value) ? value : null);
const direction = (value) => (Number.isFinite(value) && value >= 0 && value <= 360 ? value : null);
const hexOk = (value) => typeof value === 'string' && /^[0-9a-f]{6}$/i.test(value);
export const callsignOk = (value) => typeof value === 'string' && /^[A-Z]{3}[0-9A-Z]{1,5}$/.test(value);
export const isVeh = (a) =>
  ['GND', 'SERV', 'EMER'].includes(a.type) || /^C[1-3]$/.test(a.cat) || (!a.type && !!a.gnd && /^7cf[04]/.test(a.hex)); // Australian airport vehicle addresses

export const flightLabel = (a) => a.cs || a.reg || a.hex.toUpperCase();

// A transponder can broadcast a registration or ground vehicle name in the
// flight field. Neither identifies a scheduled route.
export function routeCallsign(a) {
  if (!a || a.parked || isVeh(a) || !callsignOk(a.cs) || !/\d/.test(a.cs)) return null;
  return a.cs === a.reg?.replace(/[- ]/g, '').toUpperCase() ? null : a.cs;
}

// A missing record is a normal result. Temporary service failures should
// slow down optional requests without interrupting the position feed.
export async function metadata(url, request = fetch) {
  const response = await request(url, { redirect: 'error', signal: AbortSignal.timeout(5000) });
  if (response.status === 404 || response.status === 204) return null;
  if (!response.ok) {
    const error = new Error('HTTP ' + response.status);
    error.retryAfter = response.headers.get('Retry-After');
    throw error;
  }
  return response.json();
}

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
  const callsign = identity(o.flight).toUpperCase();
  return {
    hex: o.hex.toLowerCase(),
    cs: /^[A-Z0-9 -]{1,8}$/.test(callsign) ? callsign : '',
    reg: identity(o.r).toUpperCase(),
    type: identity(o.t).toUpperCase(),
    desc: identity(o.desc),
    op: identity(o.ownOp),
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
    this.missingTypes = new Map();
    this.lookupAfter = 0;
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
    }
    for (const [hex, until] of this.missingTypes) if (until <= now) this.missingTypes.delete(hex);
    for (const [hex, a] of this.parked) {
      if (now - a.t > 36e6 || a.t > now || this.fleet.has(hex)) this.parked.delete(hex);
    }
  }

  // Attempt at most one missing type per poll. Movement updates can replace the
  // current record while the lookup is in flight.
  async fill(get, now = Date.now()) {
    if (this.lookupBusy || now < this.lookupAfter) return;
    for (const report of this.fleet.values()) {
      const { hex } = report;
      if (report.type || isVeh(report) || this.missingTypes.has(hex)) continue;
      this.lookupBusy = true;
      try {
        const x = (await get(hex))?.response?.aircraft;
        const a = this.fleet.get(hex);
        const matches = x && (!x.mode_s || text(x.mode_s).toLowerCase() === hex);
        if (matches && a && !a.type) {
          a.type = identity(x.icao_type).toUpperCase();
          a.reg ||= identity(x.registration).toUpperCase();
          a.op ||= identity(x.registered_owner);
          a.desc ||= identity(x.type);
        }
        // A temporary loss of coverage must not requeue a known miss.
        if (!matches || !identity(x.icao_type)) this.missingTypes.set(hex, now + 3600000);
      } catch (error) {
        this.lookupAfter = now + retryDelay(30000, error.retryAfter, now);
      } finally {
        this.lookupBusy = false;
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

export function routeOf(data, callsign) {
  const route = data?.response?.flightroute;
  if (!route?.origin || !route.destination) return null;
  if (callsign && route.callsign_icao && text(route.callsign_icao).toUpperCase() !== callsign) return null;
  const airport = (a) => ({
    c: (identity(a.iata_code) || identity(a.icao_code)).toUpperCase(),
    n: identity(a.municipality) || identity(a.name),
  });
  const from = airport(route.origin);
  const to = airport(route.destination);
  if (!from.c || !to.c) return null;
  return {
    al: identity(route.airline?.name),
    no: identity(route.callsign_iata),
    from,
    to,
  };
}

function currentReport(m, now) {
  const age = now - m.obsTime * 1000;
  return age <= 7200000 && age >= -600000;
}

// Ignore old, incomplete or unrelated reports. Only pass known fields to Sky.
export function weatherOf(data, now) {
  const m = data?.[0];
  if (m?.icaoId !== 'YSSY' || !Number.isFinite(m.temp) || !Number.isFinite(m.obsTime)) return null;
  if (!currentReport(m, now)) return null;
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

// Check the airport report every four minutes while the page is visible. Retry
// a slow or failed reply after 20 seconds, backing off to a minute. Keep the
// last report while it is current so one failure does not replace real weather.
export function watchWeather(show, hidden, request = fetch) {
  let report = null,
    retry = 10000,
    due = 0,
    busy = false,
    timer;
  return async function check() {
    clearTimeout(timer);
    if (busy || hidden()) return;
    if (Date.now() >= due) {
      busy = true;
      let next = null,
        retryAfter;
      try {
        next = weatherOf(await metadata('/yssy/api/weather', request), Date.now());
      } catch (error) {
        retryAfter = error.retryAfter;
      }
      const now = Date.now();
      if (next) {
        report = next;
        retry = 10000;
        due = now + 240000;
      } else {
        if (report && !currentReport(report, now)) report = null;
        retry = retryDelay(retry, retryAfter, now);
        due = now + retry;
      }
      busy = false;
      show(report);
    }
    if (!hidden()) timer = setTimeout(check, Math.max(0, due - Date.now()));
  };
}
