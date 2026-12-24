// Railways: every track has its own heights (tools/rail-solver.mjs), so it runs level over the streets on bridges and is paved into the street at level crossings.
import * as THREE from 'three';
import { world, groundH, std, patch, Geo, addWall, addDeck, cells } from './world.js';
const STEEL = [0.17, 0.19, 0.18],
  CONC = [0.42, 0.41, 0.385],
  STONE = [0.3, 0.285, 0.26],
  BED = [0.2, 0.185, 0.165];
export function buildRail(group) {
  const M = world.misc,
    R = new Geo(),
    D = new Geo({ color: 3 }),
    near = (x, z) => Math.abs(x) < 6500 && Math.abs(z) < 6500;
  for (const { p, k } of M.rail) {
    const n = p.length / 3,
      N = [];
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 3,
        b = Math.min(n - 1, i + 1) * 3,
        dx = p[b] - p[a],
        dz = p[b + 1] - p[a + 1],
        d = Math.hypot(dx, dz) || 1;
      N.push([-dz / d, dx / d]);
    }
    let L = 0,
      prev = null,
      was = -1;
    for (let i = 0; i + 1 < n; i++) {
      const ax = p[i * 3],
        az = p[i * 3 + 1],
        ay = p[i * 3 + 2],
        bx = p[i * 3 + 3],
        bz = p[i * 3 + 4],
        by = p[i * 3 + 5],
        l = Math.hypot(bx - ax, bz - az),
        t = k[i],
        street = t === 2 ? 1 : 0,
        w = street ? 1.05 : 1.9,
        up = [0, 1, 0];
      const at = (f, o, h) => [
        ax + (bx - ax) * f + (N[i][0] + (N[i + 1][0] - N[i][0]) * f) * o,
        ay + (by - ay) * f + h,
        az + (bz - az) * f + (N[i][1] + (N[i + 1][1] - N[i][1]) * f) * o,
      ];
      const row = (f) =>
        [-1, 1].map((s) => {
          const q = at(f, w * s, 0);
          return R.v(q[0], q[1], q[2], 0, 1, 0, w * s + street * 10, L + l * f);
        });
      const a = prev && was === street ? prev : row(0),
        b = row(1);
      R.i.push(a[0], a[1], b[0], b[0], a[1], b[1]);
      prev = b;
      was = street;
      L += l;
      if (t & 1) {
        // bridge: a shallow deck between two steel girders, with no girder where the next track's bridge begins
        for (const s of [-1, 1]) {
          const side = [N[i][0] * s, 0, N[i][1] * s],
            back = [-side[0], 0, -side[2]],
            open = t & (s < 0 ? 4 : 8),
            q = (o0, h0, o1, h1, nn, c) =>
              D.quad(
                at(0, o0 * s, h0),
                at(1, o0 * s, h0),
                at(1, o1 * s, h1),
                at(0, o1 * s, h1),
                nn,
                [0, 0, l, 0, l, 1, 0, 1],
                { color: c },
              );
          q(1.85, -0.02, 2.3, -0.02, up, CONC);
          if (!open) {
            q(2.3, -0.02, 2.3, 0.62, back, STEEL);
            q(2.3, 0.62, 2.62, 0.62, up, STEEL);
            q(2.62, 0.62, 2.62, -0.72, side, STEEL);
          }
          q(0, -0.65, open ? 2.3 : 2.62, open ? -0.65 : -0.72, [0, -1, 0], CONC);
        }
        if (near(ax, az)) addDeck(ax, ay, az, bx, by, bz, 4.8);
      } else if (!street) {
        // on the ground: ballast shoulders, and an upright wall where the ground has been cut away for a road
        const m = Math.max(1, Math.ceil(l / 7));
        let high = 0;
        for (let c = 0; c < m; c++)
          for (const s of [-1, 1]) {
            const E = [c / m, (c + 1) / m].map((f) => {
              const q = at(f, 2.7 * s, 0),
                g = groundH(q[0], q[2]),
                h = Math.max(0.1, q[1] - g),
                d = Math.min(h + 0.12, 0.65);
              return { f, g, h, d, o: 1.9 + d * 1.25 };
            });
            const [u, v] = E,
              nn = [N[i][0] * s * 0.62, 0.78, N[i][1] * s * 0.62];
            D.quad(
              at(u.f, 1.88 * s, 0),
              at(v.f, 1.88 * s, 0),
              at(v.f, v.o * s, -v.d),
              at(u.f, u.o * s, -u.d),
              nn,
              [0, 0, 1, 0, 1, 1, 0, 1],
              { color: BED },
            );
            const hi = Math.max(u.h, v.h);
            if (hi > 0.6) {
              D.quad(
                at(u.f, u.o * s, -u.d + 0.02),
                at(v.f, v.o * s, -v.d + 0.02),
                at(v.f, v.o * s, -v.h - 0.6),
                at(u.f, u.o * s, -u.h - 0.6),
                [N[i][0] * s, 0, N[i][1] * s],
                [0, 0, 1, 0, 1, 1, 0, 1],
                { color: STONE },
              );
              if (hi > 1.3 && near(ax, az)) {
                const A = at(u.f, u.o * s, 0),
                  B = at(v.f, v.o * s, 0);
                addWall(A[0], A[2], B[0], B[2], Math.min(u.g, v.g) - 1, Math.min(A[1], B[1]) - 0.7);
              }
              high = Math.max(high, hi);
            }
          }
        if (high > 0.5 && near(ax, az)) addDeck(ax, ay, az, bx, by, bz, 4.6);
      }
    }
  }
  // bridge ends: a solid support from the track down to the ground in front of it
  for (let i = 0, q = M.railEnds || []; i < q.length; i += 5) {
    const [x, z, y, ux, uz] = q.slice(i, i + 5);
    let g = 1e9;
    for (const s of [-2.6, 0, 2.6])
      for (const f of [0, 2.2]) g = Math.min(g, groundH(x + ux * f - uz * s, z + uz * f + ux * s));
    const h = y - g;
    if (h < 0.5) continue;
    D.box(x + ux * 0.25, (y - 0.12 + g - 1) / 2, z + uz * 0.25, 1.1, h - 0.12 + 1, 5.5, Math.atan2(-uz, ux), {
      color: CONC,
    });
    if (h > 1.3 && near(x, z))
      addWall(
        x + ux * 0.8 - uz * 2.75,
        z + uz * 0.8 + ux * 2.75,
        x + ux * 0.8 + uz * 2.75,
        z + uz * 0.8 - ux * 2.75,
        g - 1,
        y - 0.7,
      );
  }
  const m = std({
    roughness: 0.8,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  });
  m.defines = { USE_UV: '' };
  patch(m, 'rail', (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      'float st=step(5.,vUv.x); vec2 ru=vec2(vUv.x-st*10.,vUv.y); float rd=abs(abs(ru.x)-.7175),nr=1.-smoothstep(.1,.5,fwidth(vUv.y)); vec3 rc=vec3(.2,.185,.165)*(.75+.5*fract(sin(dot(floor(ru*14.),vec2(12.9,78.2)))*43758.5)*nr); rc=mix(rc,vec3(.36,.35,.33),step(abs(ru.x),1.25)*step(.62,fract(ru.y/.62+.19))*nr); rc=mix(rc,vec3(.095,.095,.098),st); rc=mix(rc,vec3(.03),st*smoothstep(.11,.08,rd)); rc=mix(rc,vec3(.3,.25,.22),smoothstep(.06,.03,rd)); diffuseColor.rgb=rc;',
    );
  });
  const o = new THREE.Mesh(R.build(), m);
  o.receiveShadow = true;
  group.add(cells(o, 900));
  const d = new THREE.Mesh(D.build(), std({ roughness: 0.85, vertexColors: true, side: THREE.DoubleSide }));
  d.castShadow = d.receiveShadow = true;
  group.add(cells(d, 900));
}
