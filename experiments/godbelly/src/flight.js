/* The flight simulation uses a fixed step. Course geometry is a function of
   distance, so a discarded timeline can be flown again by an echo. */
(() => {
  'use strict';
  const G = window.Godbelly = {};
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;
  const END = 1500;
  const CHAPTERS = [
    { z: 0, name: 'The Gullet', line: 'The moon went in here. So do you.', speed: 17, color: '#c79aff' },
    { z: 340, name: 'Acid Choir', line: 'The red membranes are singing. Duck.', speed: 20, color: '#69f6ba' },
    { z: 685, name: 'Lunar Vault', line: 'Intercept the moon when it breaks cover.', speed: 20, color: '#ffad79' },
    { z: 1095, name: 'Exit Wound', line: 'The god is about to sneeze.', speed: 27, color: '#ff8eb0' }
  ];
  const DT = 1 / 60;
  const X_LIMIT = 5.0, Y_LIMIT = 3.65;
  function random(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  function chapterAt(z) {
    for (let i = CHAPTERS.length - 1; i >= 0; i--) if (z >= CHAPTERS[i].z) return i;
    return 0;
  }
  function makeCourse(seed) {
    const rand = random(seed);
    const result = [];
    const phase = rand() * TAU;
    const add = (kind, z, x, y, extra) => {
      const entry = Object.assign({kind, z, x, y, phase: rand() * TAU, id: result.length}, extra);
      result.push(entry);
      return entry;
    };
    let count = 0;
    for (let z = 30; z < END - 14; z += 21 + rand() * 5) {
      if (z > 899 && z < 1095) continue;
      const chapter = chapterAt(z);
      const x = count === 0 ? 0 : 3.45 * Math.sin(z * .037 + phase);
      const y = count === 0 ? 0 : 2.36 * Math.sin(z * .049 - phase * .8);
      const paired = count > 3 && count % (chapter === 2 ? 3 : 5) === 0;
      if (paired) {
        const spread = 2.4 + rand() * .5;
        add('ring', z, -spread, y, {pair: count});
        add('ring', z, spread, -y * .65, {pair: count});
      } else {
        add('ring', z, x, y);
      }
      if (count >= 2 && !paired) {
        const place = count % 4 === 0 ? .1 : -x * .67 + (rand() - .5) * 1.45;
        add('spore', z + (count % 3 === 0 ? 8 : 2.8), place, -y * .58, {r: .68 + rand() * .32, drift: .35 + chapter * .12});
      }
      if (chapter > 0 && count % (chapter === 3 ? 2 : 4) === 1) {
        add('valve', z + 12, 0, 0, {offset: (rand() - .5) * 2.6, turn: (rand() > .5 ? 1 : -1) * (.55 + .2 * rand())});
      }
      count++;
    }
    for (let i = 0; i < 3; i++) {
      add('moon', 939 + i * 62, (i === 1 ? -1 : 1) * (1.1 + rand() * 1.65), (rand() - .5) * 3.2, {pass: i + 1});
    }
    return result.sort((a,b) => a.z - b.z);
  }
  function pose(e, clock) {
    if (e.kind === 'spore') {
      return {x: e.x + Math.sin(clock * 1.4 + e.phase) * e.drift, y: e.y + Math.cos(clock * 1.1 + e.phase) * e.drift, a: clock * .8 + e.phase};
    }
    if (e.kind === 'valve') return {x: 0, y: 0, a: e.phase + clock * e.turn};
    if (e.kind === 'moon') return {x: e.x + .65 * Math.sin(clock * 1.1 + e.phase), y: e.y + .42 * Math.cos(clock + e.phase), a: clock * .28};
    return {x:e.x, y:e.y, a:0};
  }
  // A ring's inner rim is wider than the ship's centre-line hit test.
  const RING_REACH = 1.46, MOON_REACH = 1.98;
  class Flight {
    constructor(seed, onEvent = () => {}) {
      this.seed = seed;
      this.onEvent = onEvent;
      this.course = makeCourse(seed);
      this.state = {z:0,x:0,y:0,vx:0,vy:0,speed:17,time:0,roll:0,pitch:0,
        hp:3,invuln:0,score:0,rings:0,combo:0,maxCombo:0,boost:65,hot:0,lockout:0,
        cargo:false,echoRings:0,pairs:0,smashes:0};
      this.chapter = 0;
      this.mode = 'play';
      this.reason = '';
      this.charges = 2;
      this.refill = 0;
      this.fuelled = new Set();
      this.seen = new Set();
      this.log = [];
      this.history = [];
      this.echo = null;
      this.rewind = null;
      this.rewindsUsed = 0;
      this.criticalTime = 0;
      this.remember();
    }
    emit(type, data = {}) { this.onEvent({type, ...data}); }
    mark(id) { this.seen.add(id); this.log.push(id); }
    remember() { this.history.push({...this.state, cursor:this.log.length}); if (this.history.length > 181) this.history.shift(); }
    chargeRing(id) {
      if (this.fuelled.has(id)) return;
      this.fuelled.add(id);
      if (this.charges < 2 && ++this.refill >= 4) {
        this.charges++; this.refill = 0; this.emit('recharged');
      }
    }
    canRewind() { return (this.mode === 'play' || this.mode === 'critical') && this.charges > 0 && this.history.length > 20; }
    startRewind() {
      if (!this.canRewind()) return false;
      this.charges--;
      this.rewindsUsed++;
      this.echo = null;
      this.mode = 'rewind';
      this.rewind = {path: this.history.slice(), elapsed:0, duration:.74};
      this.emit('rewind');
      return true;
    }
    reverse(dt) {
      const r = this.rewind;
      r.elapsed += dt;
      const t = clamp(r.elapsed / r.duration, 0, 1);
      const ease = t * t * (3 - 2 * t);
      const idx = (1 - ease) * (r.path.length - 1);
      const lo = Math.floor(idx), hi = Math.min(lo + 1, r.path.length - 1);
      const snap = r.path[lo];
      Object.assign(this.state, snap);
      for (const key of ['x','y','z','time','roll','pitch']) this.state[key] = mix(snap[key], r.path[hi][key], idx - lo);
      while (this.log.length > snap.cursor) this.seen.delete(this.log.pop());
      if (t < 1) return;
      this.state.invuln = Math.max(.55, this.state.invuln);
      this.echo = {path:r.path, index:0, current:r.path[0], end:r.path[r.path.length - 1].z};
      this.rewind = null;
      this.history = [];
      this.remember();
      this.mode = 'play';
      this.emit('echo');
    }
    echoAt(z) {
      const e = this.echo;
      if (!e || z < e.path[0].z || z > e.end + .0001) return null;
      while (e.index + 1 < e.path.length && e.path[e.index + 1].z < z) e.index++;
      const a = e.path[e.index], b = e.path[Math.min(e.index + 1, e.path.length - 1)];
      const t = clamp((z - a.z) / (b.z - a.z || 1), 0, 1);
      e.current = {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z,roll:mix(a.roll,b.roll,t),pitch:mix(a.pitch,b.pitch,t)};
      return e.current;
    }
    hurt(e) {
      const s = this.state;
      if (s.invuln > 0) return;
      s.hp--; s.combo = 0; s.hot = 0; s.invuln = 1.55;
      this.emit('hit', {x:s.x, y:s.y, z:s.z, hp:s.hp});
      if (s.hp > 0) return;
      this.reason = 'The immune system got you.';
      if (this.canRewind()) {
        this.mode = 'critical'; this.criticalTime = 2.6; this.emit('critical');
      } else this.finish(false, this.reason);
    }
    cross(e, echo) {
      const s = this.state, p = pose(e, s.time);
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      const at = {x:p.x,y:p.y,z:e.z};
      this.mark(e.id);
      if (e.kind === 'ring') {
        const pilot = d < RING_REACH;
        const ghost = !pilot && echo && Math.hypot(echo.x - p.x, echo.y - p.y) < RING_REACH;
        if (!pilot && !ghost) return;
        s.rings++; s.combo++; s.maxCombo = Math.max(s.maxCombo, s.combo);
        s.boost = Math.min(100, s.boost + 13);
        if (ghost) s.echoRings++;
        const points = (ghost ? 180 : 100) + Math.min(s.combo - 1, 10) * 15;
        s.score += points;
        this.mark('ring' + e.id);
        this.chargeRing(e.id);
        this.emit('ring', {...at, ghost:!!ghost, points, combo:s.combo});
        if (e.pair !== undefined) {
          if (this.seen.has('fork' + e.pair)) { s.score += 500; s.pairs++; this.emit('duet', at); }
          else this.mark('fork' + e.pair);
        }
      } else if (e.kind === 'spore') {
        if (d < e.r + .38) {
          if (s.hot > .56) { s.smashes++; s.score += 175; this.emit('smash', at); }
          else this.hurt(e);
        } else if (d < e.r + .96) { s.score += 55; this.emit('graze', at); }
      } else if (e.kind === 'valve') {
        const normalDistance = Math.abs(-s.x * Math.sin(p.a) + s.y * Math.cos(p.a) - e.offset);
        if (normalDistance < .55) this.hurt(e);
        else if (normalDistance < 1.02) { s.score += 75; this.emit('graze', at); }
      } else if (e.kind === 'moon' && !s.cargo) {
        if (d < MOON_REACH) {
          s.cargo = true; s.score += 1500; s.hp = Math.min(3, s.hp + 1);
          this.emit('moon', at);
        } else if (e.pass === 3) {
          this.reason = 'The last lunar orbit slipped past.';
          if (this.canRewind()) { this.mode = 'critical'; this.criticalTime = 2.6; this.emit('critical'); }
          else this.finish(false, this.reason);
        } else this.emit('missMoon', {passes:3 - e.pass});
      }
    }
    finish(win, reason) {
      this.mode = win ? 'won' : 'lost';
      this.reason = reason;
      if (win) this.state.score += 2000 + 300 * this.state.hp;
      this.emit(this.mode);
    }
    step(dt, input) {
      if (this.mode === 'rewind') { this.reverse(dt); return; }
      if (this.mode === 'critical') {
        this.criticalTime -= dt;
        if (this.criticalTime <= 0) this.finish(false, this.reason);
        return;
      }
      if (this.mode !== 'play') return;
      const s = this.state, prevZ = s.z;
      s.time += dt;
      s.invuln = Math.max(0, s.invuln - dt);
      s.lockout = Math.max(0, s.lockout - dt);
      const boosting = input.boost && s.boost > .2 && s.lockout === 0;
      s.hot = mix(s.hot, boosting ? 1 : 0, 1 - Math.exp(-dt * 9));
      s.boost = clamp(s.boost + (boosting ? -24 : 5.1) * dt, 0, 100);
      if (boosting && s.boost <= .2) s.lockout = 1.5;
      const baseSpeed = CHAPTERS[this.chapter].speed;
      s.speed = mix(s.speed, baseSpeed * (1 + s.hot * .66), 1 - Math.exp(-dt * 3.9));
      let dx = input.x || 0, dy = input.y || 0;
      if (input.target) {
        dx = clamp((input.target.x - s.x) * .78, -1, 1);
        dy = clamp((input.target.y - s.y) * .78, -1, 1);
      } else {
        const length = Math.max(1, Math.hypot(dx,dy)); dx /= length; dy /= length;
      }
      const agility = s.cargo ? 8.9 : 10.6;
      const response = 1 - Math.exp(-dt * agility);
      s.vx = mix(s.vx, dx * 9.3, response);
      s.vy = mix(s.vy, dy * 7.5, response);
      s.x = clamp(s.x + s.vx * dt, -X_LIMIT, X_LIMIT);
      s.y = clamp(s.y + s.vy * dt, -Y_LIMIT, Y_LIMIT);
      s.roll = mix(s.roll, -.59 * s.vx / 9.3, response * .8);
      s.pitch = mix(s.pitch, -.18 * s.vy / 7.5, response);
      s.z = Math.min(END, s.z + dt * s.speed);
      for (const e of this.course) {
        if (e.z > s.z) break;
        if (e.z > prevZ && !this.seen.has(e.id)) this.cross(e, this.echoAt(e.z));
        if (this.mode !== 'play') break;
      }
      if (this.echo && !this.echoAt(s.z)) this.echo = null;
      if (this.mode !== 'play') return;
      const nextChapter = chapterAt(s.z);
      if (this.chapter !== nextChapter) {
        this.chapter = nextChapter;
        this.history = []; this.echo = null;
        this.emit('chapter', {index:nextChapter});
      }
      this.remember();
      if (s.z >= END) this.finish(s.cargo, s.cargo ? 'The tides are back on schedule.' : 'The moon is still in there.');
    }
  }
  Object.assign(G, {Flight, makeCourse, pose, chapterAt, random, clamp, mix, TAU, END, DT, CHAPTERS, X_LIMIT, Y_LIMIT, RING_REACH, MOON_REACH});
})();
