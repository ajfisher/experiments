import * as THREE from 'three';
import earcut from 'earcut';
import { worldToTile } from './geo.js';
import { tileBlob, detailReady } from './imagery.js';
import { graphics, profile, sceneCells } from './graphics.js';
import { world, Geo, addWall, addRoof, groundH, patch, WP_V, LAMP, NOISE, G_U } from './world.js';
import { LAYER_BIG } from './engine.js';
// Walls share one procedural facade shader. Nearby roofs can use aerial imagery on High.
const FACADE = /* glsl */ `
varying vec4 vB; varying vec3 vFU; varying vec3 vWN; float fR,fM; vec3 fE,fN;
float pul(float x,float p,float a,float b){ float w=max(fwidth(x)*.8,.002); float m=mod(x,p); float s=smoothstep(a-w,a+w,m)-smoothstep(b-w,b+w,m); return mix(s,(b-a)/p,smoothstep(p*.35,p*.9,w)); }
vec3 room(vec2 uv,vec2 cell,vec3 vd,float seed,out float lit){ // interior mapping: ray against a box behind the glass
  vec2 id=floor(uv/cell),f=fract(uv/cell)*cell; vec3 d=vec3(vd.xy,max(vd.z,.05)); float dp=5.5; vec3 t; t.x=(d.x>0.?cell.x-f.x:-f.x)/(abs(d.x)<1e-3?1e-3*sign(d.x+1e-6):d.x); t.y=(d.y>0.?cell.y-f.y:-f.y)/(abs(d.y)<1e-3?1e-3*sign(d.y+1e-6):d.y); t.z=dp/d.z; float m=min(t.x,min(t.y,t.z)); vec3 h=vec3(f,0.)+d*m; float r=h12(id+seed*13.1); lit=step(.42,r); vec3 c; vec3 wl=mix(vec3(.55,.52,.47),vec3(.42,.47,.52),h12(id+3.)); if(m==t.y) c=d.y>0.?vec3(.75):vec3(.22,.2,.18); else if(m==t.z){ c=wl*(.75+.25*h12(id+9.)); c*=mix(1.,.35,step(h.y,1.1)*step(.3,fract(h.x/1.7+r))); } else c=wl*.7; if(m==t.y&&d.y>0.) c+=2.2*step(abs(fract(h.x/1.6)-.5),.12)*step(.3,fract(h.z/2.2))*lit*uLamp; return c*(1.-.09*h.z); }
vec3 facade(){ float kd=floor(vB.x+.5),sd=vB.y,H=vB.z,W=vB.w,u=vFU.x,v=vFU.y; float dist=length(vViewPosition),nr=1.-smoothstep(40.,200.,dist); fR=.85; fM=0.; fE=vec3(0.); fN=vec3(0.); float h1=fract(sd*.6180339),h2=fract(sd*.7548776),h3=fract(sd*.5698402); float gr=fbm(vec2(u,v)*.22+sd)*.6+.5*vnoise(vec2(u*1.3,v*.16)+sd); vec3 T=normalize(vec3(vWN.z,0.,-vWN.x)); vec3 V=normalize(vWP-cameraPosition); vec3 vd=vec3(dot(V,T),V.y,max(.02,-dot(V,vWN))); float noon=uLamp; vec3 c; float g=0.,lit=0.; vec3 rm=vec3(.03);
  float hb=0.;
  if(kd<.5){ vec3 br=mix(vec3(.30,.13,.085),vec3(.42,.24,.15),h2),re=mix(vec3(.62,.58,.5),vec3(.75,.74,.71),h2),wb=mix(vec3(.4,.45,.47),vec3(.6,.6,.52),h3); c=h1<.5?br:h1<.82?re:wb; if(h1<.5) c*=1.-.3*nr*max(pul(v,.086,0.,.012),pul(u+floor(v/.086)*.12,.24,0.,.012)); else if(h1>.82) hb=pul(v,.18,0.,.03)*.03; float fl=pul(v,3.05,.95,2.15)*step(v,H-.5); float wx=pul(u+h3*2.,3.4,1.05,2.45); g=fl*wx*step(.8,u)*step(u,W-.6); c=mix(c,vec3(.8),max(0.,pul(v,3.05,.86,2.24)*pul(u+h3*2.,3.4,.96,2.54)-g)*step(.8,u)*step(u,W-.6)*step(v,H-.5)); if(nr>0.&&g>.01) rm=room(vec2(u,v),vec2(3.4,3.05),vd,sd,lit); else lit=step(.45,h12(floor(vec2(u/3.4,v/3.05))+sd*13.1)); }
  else if(kd<1.5){ vec3 re=mix(vec3(.66,.64,.6),vec3(.5,.42,.36),step(.7,h1)); re=mix(re,vec3(.34,.17,.12),step(.86,h2)); c=re; float bal=pul(v,3.15,.0,1.05),bay=pul(u+h3*3.,6.4,.5,5.); float deep=bay*pul(v,3.15,1.05,2.85); g=max(deep*pul(u+h3*3.,1.55,.06,1.5),(1.-bay)*0.); float sl=pul(v,3.15,2.88,3.15); c=mix(c,vec3(.78),sl*bay); c=mix(c,mix(vec3(.2,.24,.25),c*.9,step(.5,h2)),bal*bay*.85); c*=1.-.45*deep; rm=vec3(.04); if(nr>0.&&g>.01) rm=room(vec2(u,v),vec2(3.2,3.15),vd,sd,lit)*.8; else lit=step(.42,h12(floor(vec2(u/3.2,v/3.15))+sd*13.1)); }
  else if(kd<2.5||kd>8.5){ float fh=3.8,bw=1.5; vec3 tint=mix(vec3(.05,.085,.1),vec3(.09,.085,.08),h1); float mul=1.-pul(u,bw,.05,bw-.05),sp=pul(v,fh,2.75,fh); vec3 fr=mix(vec3(.55,.56,.57),vec3(.16),step(.5,h2)); float pc=step(.62,h3); if(pc>.5){ c=mix(vec3(.62,.6,.55),vec3(.5,.36,.28),h1); g=pul(v,fh,.95,2.85)*pul(u,3.,.25,2.75); } else { g=(1.-mul)*(1.-sp); c=mix(tint*1.6,fr,mul); fR=mix(.25,.4,mul); } if(nr>0.&&g>.01) rm=room(vec2(u,v),vec2(4.5,fh),vd,sd,lit)*.75; else lit=step(.42,h12(floor(vec2(u/4.5,v/fh))+sd*13.1)); }
  else if(kd<4.5){ bool han=kd>3.5; float r=h1; c=r<.35?vec3(.68,.68,.65):r<.55?vec3(.6,.57,.47):r<.7?vec3(.33,.42,.5):r<.85?vec3(.52,.53,.54):vec3(.38,.44,.39); if(han) c=mix(vec3(.72,.73,.73),vec3(.58,.61,.63),h2); float rib=fract(u/(han?.55:.3)); hb=smoothstep(.0,.3,rib)*smoothstep(1.,.7,rib)*.045; fR=.5; fM=.12; c*=mix(.9,1.,smoothstep(.1,.5,rib)*nr+1.-nr); if(!han){ c=mix(c,vec3(.45,.43,.4),step(v,1.4)); float dr=pul(u+h2*8.,16.,3.,7.4)*step(v,4.4)*step(3.,u)*step(u,W-3.); c=mix(c,vec3(.32,.34,.35)*(.8+.35*fract(v/.28)),dr*step(H*.0+5.,H)); float wn=pul(v,99.,H-1.9,H-1.)*step(6.,H); c=mix(c,vec3(.2,.24,.27),wn*.7); } else { float lg=step(28.,W); float dr=lg*step(v,H*.8)*step(3.,u)*step(u,W-3.); float pn=pul(u,W/6.,.0,.35); vec3 dc=mix(vec3(.63,.66,.68),vec3(.5,.54,.57),step(.5,fract(floor(u/(W/6.))*.5))); c=mix(c,dc*(1.-.5*pn),dr); float gl=dr*pul(v,99.,H*.66,H*.76); g=gl*(1.-pn)*pul(u,2.4,.1,2.3); lit=1.; rm=vec3(.12); c=mix(c,vec3(.7,.06,.05),step(H-1.6,v)*step(v,H-.7)*step(.5,h3)*lg); } }
  else if(kd<5.5){ float top=H-3.; float fr=max(1.-pul(u,3.2,.09,3.11),max(1.-pul(v,2.35,.06,2.29),1.-pul(u,12.8,.3,12.5))); g=(1.-fr)*step(v,top)*step(.5,v); c=mix(vec3(.78,.79,.8),vec3(.5,.52,.54),step(v,top)); float sp=pul(v,4.7,4.0,4.7)*step(v,top-1.); g*=1.-sp*.9; c=mix(c,vec3(.68,.7,.71),sp); c*=1.-.35*(1.-pul(v,99.,-1.,top-.12)*1.)*step(v,top+.3)*step(top-.3,v); fR=.4; if(nr>0.&&g>.01) rm=room(vec2(u,v),vec2(9.6,4.7),vd,sd,lit); lit=1.; rm*=1.1; }
  else if(kd<6.5){ float dk=pul(v,3.,1.1,2.75)*step(v,H-.6); float col=pul(u,8.,0.,.55); c=vec3(.56,.55,.52); c=mix(c,vec3(.045)+.05*step(.5,h12(floor(vec2(u/2.6,v/3.))+sd))*step(fract(v/3.)*3.,2.),dk*(1.-col)); fE+=dk*(1.-col)*vec3(1.,.95,.82)*.11*uLamp*smoothstep(1.3,2.75,mod(v,3.)); }
  else if(kd<7.5){ c=vec3(.7,.71,.71); fR=.5; }
  else { c=mix(vec3(.6,.56,.5),vec3(.4,.32,.27),h1); g=step(v,2.9)*step(.3,v)*pul(u,3.,.12,2.88); vec3 sg=.5+.5*cos(6.28*(h2+floor(u/9.)*.37+vec3(0.,.33,.67))); float sb=step(3.05,v)*step(v,4.05); c=mix(c,sg*.6,sb*.85); fE+=sb*sg*.35*uLamp; lit=1.; rm=vec3(.16); }
  c*=.76+.38*gr; c*=mix(.62,1.,smoothstep(-.1,2.2,v));
  if(g>.001){ vec3 gl=rm*mix(.12,.03,0.); c=mix(c,gl+vec3(.012,.018,.022),g); fR=mix(fR,.045,g); fM*=1.-g; float on=lit*uLamp; vec3 wc=mix(vec3(1.,.74,.43),vec3(.86,.93,1.),step(kd<1.5?.8:.45,h12(floor(vec2(u,v)/4.)+sd))); float am=kd<1.5?.34:kd>4.5&&kd<5.5?.95:.5; fE+=g*on*wc*(nr>0.?mix(vec3(.35),rm*1.7,nr):vec3(.35))*am; fE+=g*(1.-uLamp)*rm*.05; }
  if(nr>0.&&hb>0.) fN=T*dFdx(hb)*0.; fN=hb>0.?T*cos(fract(u/(kd>3.5?.55:.3))*6.283)*.32*nr*(1.-smoothstep(12.,70.,dist)):vec3(0.); return c; }
`;
// Partition the footprints first, then build and release each cell's scratch
// arrays before moving on. On High a cell also defines one roof texture.
const photoRoofs = profile === 'high';
function buildingCells() {
  const cells = new Map(),
    kept = [];
  for (const building of world.buildings) {
    const h = building[1],
      P = building[6],
      n = P.length / 2;
    let cx = 0,
      cz = 0,
      x0 = Infinity,
      x1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity;
    for (let i = 0; i < P.length; i += 2) {
      const x = P[i],
        z = P[i + 1];
      cx += x / n;
      cz += z / n;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
    }
    const distance = Math.max(Math.abs(cx), Math.abs(cz));
    const extent = Math.max(x1 - x0, z1 - z0);
    // Retain the skyline and large industrial sites beyond the residential area.
    if (distance > graphics.localBuildings && h < 40 && extent < 85) continue;
    kept.push(building);
    const [tx, ty] = worldToTile(cx, cz, photoRoofs ? 16 : 15).map(Math.floor);
    const own = photoRoofs && extent > 85 && Math.abs(cx) < 2600 && Math.abs(cz) < 3000;
    const key = own ? building : tx + ',' + ty;
    if (!cells.has(key)) {
      const bounds = own
        ? [...worldToTile(x0, z0, 17), ...worldToTile(x1, z1, 17)]
        : [2 * tx - 0.25, 2 * ty - 0.25, 2 * tx + 2.25, 2 * ty + 2.25];
      cells.set(key, { bounds, items: [] });
    }
    cells.get(key).items.push({ building, cx, cz, distance });
  }
  // Jet collisions must use the same footprints as the visible scene.
  world.buildings = kept;
  return cells.values();
}

function buildCell({ bounds, items }) {
  const c = { W: new Geo({ aB: 4 }), R: new Geo() };
  const [left, top, right, bottom] = bounds;
  const photoUV = (x, z) => {
    const [u, v] = worldToTile(x, z, 17);
    return [(u - left) / (right - left), (v - top) / (bottom - top)];
  };
  for (const { building, cx, cz, distance } of items) {
    const [kd, h, mh, g0, seed, hip, P, inner, drs, soft] = building;
    const byEdge = (l) => {
        if (!l?.length) return null;
        const m = new Map();
        for (let i = 0; i < l.length; i += 4)
          (m.get(l[i]) || m.set(l[i], []).get(l[i])).push(l.slice(i + 1, i + 4));
        for (const [k, v] of m) {
          v.sort((p, q) => p[0] - q[0]);
          const o = [];
          for (const d of v) {
            const u = o.at(-1);
            if (u && d[0] <= u[1]) {
              u[1] = Math.max(u[1], d[1]);
              u[2] = Math.max(u[2], d[2]);
            } else o.push([...d]);
          }
          m.set(k, o);
        }
        return m;
      },
      DR = byEdge(drs),
      SF = byEdge([...(drs || []), ...(soft || [])]);
    /* openings, and stretches a car may brush past */ const n = P.length / 2;
    // For untextured roofs, vary the tint once per footprint. Keeping the
    // same UV at every vertex avoids visible bands on pitched roofs.
    const tint = [seed * 0.618, 0];
    const uvR = photoRoofs ? photoUV : () => tint;
    const y0 = g0 + mh,
      y1 = g0 + h,
      coll = distance < 4500;
    const ring = (p, flip, ri = 0) => {
      const m = p.length / 2;
      for (let i = 0; i < m; i++) {
        let j = (i + 1) % m,
          a = i,
          e = j;
        if (flip) {
          a = j;
          e = i;
        }
        const ax = p[a * 2],
          az = p[a * 2 + 1],
          bx = p[e * 2],
          bz = p[e * 2 + 1],
          L = Math.hypot(bx - ax, bz - az);
        if (L < 0.05) continue;
        const nx = (bz - az) / L,
          nz = -(bx - ax) / L;
        const I = { aB: [kd, seed, h - mh, L] };
        if (kd === 7) {
          c.W.quad(
            [bx, y0, bz],
            [ax, y0, az],
            [ax, y1, az],
            [bx, y1, bz],
            [nx, 0, nz],
            [L, 0, 0, 0, 0, h - mh, L, h - mh],
            I,
          );
          continue;
        }
        const part = (u, v, lo, hi, solid) => {
          if ((v - u) * L < 0.02 || hi - lo < 0.02) return;
          const px = ax + (bx - ax) * u,
            pz = az + (bz - az) * u,
            qx = ax + (bx - ax) * v,
            qz = az + (bz - az) * v;
          if (solid) {
            if (coll) addWall(px, pz, qx, qz, lo, hi === y1 ? y1 - 0.3 : hi);
            return;
          }
          c.W.quad(
            [qx, lo, qz],
            [px, lo, pz],
            [px, hi, pz],
            [qx, hi, qz],
            [nx, 0, nz],
            [L * v, lo - y0, L * u, lo - y0, L * u, hi - y0, L * v, hi - y0],
            I,
          );
        };
        for (const [m, solid] of [
          [DR, false],
          [SF, true],
        ]) {
          let ds = m?.get(ri * 10000 + i);
          if (!ds) {
            part(0, 1, y0, y1, solid);
            continue;
          }
          if (flip) ds = ds.map(([u, v, t]) => [1 - v, 1 - u, t]).reverse();
          let u = 0;
          for (const [p0, p1, t] of ds) {
            part(u, p0, y0, y1, solid);
            part(p0, p1, Math.min(y1, Math.max(y0, t)), y1, solid);
            u = p1;
          }
          part(u, 1, y0, y1, solid);
        }
      }
    };
    ring(P, false);
    inner?.forEach((r, ri) => {
      let a = 0;
      for (let i = 0, m = r.length / 2; i < m; i++) {
        const j = (i + 1) % m;
        a += r[i * 2] * r[j * 2 + 1] - r[j * 2] * r[i * 2 + 1];
      }
      ring(r, a > 0, ri + 1);
    });
    if (hip) {
      let ang = 0,
        bl = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n,
          dx = P[j * 2] - P[i * 2],
          dz = P[j * 2 + 1] - P[i * 2 + 1],
          l = Math.hypot(dx, dz);
        if (l > bl) {
          bl = l;
          ang = Math.atan2(dz, dx);
        }
      }
      const ca = Math.cos(ang),
        sa = Math.sin(ang);
      let hu = 0,
        hv = 0;
      const Q = [];
      for (let i = 0; i < n; i++) {
        const dx = P[i * 2] - cx,
          dz = P[i * 2 + 1] - cz,
          u = dx * ca + dz * sa,
          v = -dx * sa + dz * ca;
        Q.push([u, v]);
        hu = Math.max(hu, Math.abs(u));
        hv = Math.max(hv, Math.abs(v));
      }
      const rl = Math.max(0, hu - hv),
        rh = Math.min(3.4, hv * 0.46),
        ov = 1.06;
      const pk = Q.map(([u]) => {
        const w = Math.max(-rl, Math.min(rl, u));
        return [cx + w * ca, y1 + rh, cz + w * sa];
      });
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n,
          A = [cx + (P[i * 2] - cx) * ov, y1 - 0.12, cz + (P[i * 2 + 1] - cz) * ov],
          B = [cx + (P[j * 2] - cx) * ov, y1 - 0.12, cz + (P[j * 2 + 1] - cz) * ov],
          ex = B[0] - A[0],
          ez = B[2] - A[2];
        const D = pk[j],
          C = pk[i];
        const nx = ez * (C[1] - A[1]) - 0,
          ny0 = -(ex * (C[2] - A[2]) - ez * (C[0] - A[0])),
          nz = -ex * (C[1] - A[1]);
        const l = Math.hypot(nx, ny0, nz) || 1;
        const N = [nx / l, ny0 / l, nz / l];
        const s = N[1] < 0 ? -1 : 1;
        const k = [B, A, C, D].map((q) => {
          const t = uvR(q[0], q[2]);
          return c.R.v(q[0], q[1], q[2], N[0] * s, N[1] * s, N[2] * s, t[0], t[1]);
        });
        c.R.i.push(k[0], k[1], k[2], k[0], k[2], k[3]);
      }
      if (coll) addRoof(P, y1 + rh * 0.5);
    } else {
      const flat = P.slice(),
        holes = [];
      inner?.forEach((r) => {
        holes.push(flat.length / 2);
        flat.push(...r);
      });
      const t = earcut(flat, holes),
        k = c.R.p.length / 3;
      for (let i = 0; i < flat.length; i += 2) {
        const [u, v] = uvR(flat[i], flat[i + 1]);
        c.R.v(flat[i], y1, flat[i + 1], 0, 1, 0, u, v);
      }
      for (let i = 0; i < t.length; i += 3) c.R.i.push(k + t[i], k + t[i + 2], k + t[i + 1]);
      if (kd === 7) {
        const k2 = c.R.p.length / 3;
        for (let i = 0; i < flat.length; i += 2) c.R.v(flat[i], y0, flat[i + 1], 0, -1, 0, 0.5, 0.5);
        for (let i = 0; i < t.length; i += 3) c.R.i.push(k2 + t[i], k2 + t[i + 1], k2 + t[i + 2]);
      }
      if (coll) addRoof(P, y1, inner);
      if (kd !== 7 && h > 6 && distance < graphics.parapets) {
        const m = n;
        for (let i = 0; i < m; i++) {
          const j = (i + 1) % m,
            ax = P[i * 2],
            az = P[i * 2 + 1],
            bx = P[j * 2],
            bz = P[j * 2 + 1],
            L = Math.hypot(bx - ax, bz - az);
          if (L < 0.5) continue;
          const nx = (bz - az) / L,
            nz = -(bx - ax) / L,
            th = 0.35,
            ph = 0.75;
          const I = { aB: [7, seed, ph, L] };
          c.W.quad(
            [bx, y1, bz],
            [ax, y1, az],
            [ax, y1 + ph, az],
            [bx, y1 + ph, bz],
            [nx, 0, nz],
            [L, 0, 0, 0, 0, ph, L, ph],
            I,
          );
          c.W.quad(
            [ax - nx * th, y1, az - nz * th],
            [bx - nx * th, y1, bz - nz * th],
            [bx - nx * th, y1 + ph, bz - nz * th],
            [ax - nx * th, y1 + ph, az - nz * th],
            [-nx, 0, -nz],
            [0, 0, L, 0, L, ph, 0, ph],
            I,
          );
          c.W.quad(
            [bx, y1 + ph, bz],
            [ax, y1 + ph, az],
            [ax - nx * th, y1 + ph, az - nz * th],
            [bx - nx * th, y1 + ph, bz - nz * th],
            [0, 1, 0],
            [0, 0, L, 0, L, 1, 0, 1],
            I,
          );
        }
      }
    }
  }
  return c;
}

// Load a single roof at a time, one tile at a time. Use the same source and
// zoom as the terrain. Keep a neutral material if imagery is unavailable.
async function roofTexture([left, top, right, bottom]) {
  const w = Math.min(512, Math.ceil((right - left) * 256));
  const h = Math.min(512, Math.ceil((bottom - top) * 256));
  const sx = w / (right - left),
    sy = h / (bottom - top);
  let canvas, ctx;
  for (let x = Math.floor(left); x < right; x++) {
    for (let y = Math.floor(top); y < bottom; y++) {
      const blob = await tileBlob(17, x, y);
      if (!blob) continue;
      if (!canvas) {
        canvas = new OffscreenCanvas(w, h);
        ctx = canvas.getContext('2d');
        ctx.fillStyle = '#807c74';
        ctx.fillRect(0, 0, w, h);
      }
      const bitmap = await createImageBitmap(blob);
      try {
        ctx.drawImage(bitmap, (x - left) * sx, (y - top) * sy, sx + 0.6, sy + 0.6);
      } finally {
        bitmap.close();
      }
    }
  }
  if (!canvas) return null;
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export async function buildBuildings(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const W = patch(
    new THREE.MeshStandardMaterial({ roughness: 1 }),
    'facade',
    (s) => {
      WP_V(s);
      s.vertexShader = s.vertexShader
        .replace(
          'varying vec3 vWP;',
          'varying vec3 vWP; attribute vec4 aB; varying vec4 vB; varying vec3 vFU; varying vec3 vWN;',
        )
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=aB; vFU=vec3(uv,0.); vWN=normal;');
      s.fragmentShader = s.fragmentShader
        .replace('varying vec3 vWP;', 'varying vec3 vWP;\n' + LAMP + NOISE + FACADE)
        .replace('#include <map_fragment>', 'diffuseColor.rgb=facade();')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=fR;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=fM;')
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(fN,0.)).xyz);',
        )
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=fE;')
        .replace(
          '#include <lights_fragment_end>',
          '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse+=material.diffuseColor*lampIrr(vWP,vWN);',
        );
    },
    G_U,
  );
  const tint = photoRoofs ? '' : 'im*=mix(.75,1.65,fract(vMapUv.x));';
  const roofMat = (map) =>
    patch(
      new THREE.MeshStandardMaterial({ map, roughness: 0.78, side: THREE.DoubleSide }),
      'roof',
      (s) => {
        WP_V(s);
        s.fragmentShader = s.fragmentShader
          .replace('varying vec3 vWP;', 'varying vec3 vWP;\n' + LAMP + NOISE)
          .replace(
            '#include <map_fragment>',
            'vec3 im=texture2D(map,vMapUv).rgb; ' +
              tint +
              ' diffuseColor.rgb=(im*im*.35+im*.62)*(.93+.14*vnoise(vWP.xz*2.5));',
          )
          .replace(
            '#include <lights_fragment_end>',
            '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse+=material.diffuseColor*lampIrr(vWP,vec3(0.,1.,0.))*.35;',
          );
      },
      G_U,
    );
  const gray = new THREE.DataTexture(new Uint8Array([128, 124, 116, 255]), 1, 1);
  gray.colorSpace = THREE.SRGBColorSpace;
  gray.needsUpdate = true;
  const chunks = [];
  const sharedRoof = roofMat(gray);
  for await (const cell of sceneCells(buildingCells())) {
    const { W: walls, R: roofs } = buildCell(cell);
    if (roofs.empty) continue;
    const w = new THREE.Mesh(walls.build(), W);
    const roof = new THREE.Mesh(roofs.build(), photoRoofs ? roofMat(gray) : sharedRoof);
    for (const mesh of [w, roof]) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.layers.enable(LAYER_BIG);
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
    }
    chunks.push({ w, roof, bounds: cell.bounds, sphere: w.geometry.boundingSphere });
  }
  let busy = false;
  return {
    group,
    chunks,
    busy: () => busy,
    update(p) {
      let best,
        nearest = 900;
      for (const chunk of chunks) {
        const { w, roof, sphere } = chunk;
        const d = sphere.center.distanceTo(p) - sphere.radius;
        w.visible = roof.visible = d < 14000;
        if (!photoRoofs || !detailReady()) continue;
        if (d > 1600 && roof.material.map !== gray) {
          roof.material.map.dispose();
          roof.material.map = gray;
          chunk.requested = false;
        }
        if (!chunk.requested && d < nearest) {
          best = chunk;
          nearest = d;
        }
      }
      if (!best || busy) return;
      best.requested = busy = true;
      roofTexture(best.bounds)
        .then((texture) => {
          if (texture) best.roof.material.map = texture;
        })
        .catch(() => {
          // A temporary pause should not permanently disable a roof.
          if (!detailReady()) best.requested = false;
        })
        .finally(() => {
          busy = false;
        });
    },
  };
}
