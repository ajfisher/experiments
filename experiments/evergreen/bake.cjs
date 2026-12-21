'use strict';

const furnish = require('./src/layout.js');

// Bake at build time, in linear light. The movable tree, ornaments and ladder
// stay out of this volume. A one-cell solid border encloses the room.
const cell = 0.15,
  width = 80,
  height = 36;
const row = width + 2,
  slab = row * (height + 2);
const index = (x, y, z) => 1 + x + row * (1 + y) + slab * (1 + z);
const size = row * slab;

function bake(room, bounces = 2) {
  const reflectance = new Float32Array(size);
  const fields = Array.from({ length: 4 }, () => new Float32Array(size));
  // The channels can be scaled independently as the user changes the room.
  const [day, lamps, fire, open] = fields;
  for (let z = -1; z <= width; z++) {
    for (let y = -1; y <= height; y++) {
      for (let x = -1; x <= width; x++) {
        const k = index(x, y, z);
        if (y < 0)
          reflectance[k] = 0.27; // oak floor
        else if (y === height) reflectance[k] = room ? 0.69 : 0.32;
        else if (x < 0 || z < 0 || x === width || z === width) reflectance[k] = room ? 0.5 : 0.3;
        else open[k] = 1;
      }
    }
  }

  const sources = [];
  for (let side = 0; side < 4; side++) {
    // The same quarter turns as the model. Here coordinates start at one
    // corner of the room, so each coordinate can be quantised independently.
    const X = [1, 0, -1, 0][side],
      Z = [0, 1, 0, -1][side];
    function box(x, y, z, w, h, d, albedo) {
      for (let u = 0; u < width; u++) {
        if (Math.abs((u + 0.5) * cell - 6 - x) > w / 2) continue;
        for (let v = 0; v < height; v++) {
          if (Math.abs((v + 0.5) * cell - y) > h / 2) continue;
          for (let t = 0; t < width; t++) {
            if (Math.abs((t + 0.5) * cell - z) > d / 2) continue;
            const i = X === 1 ? u : X === -1 ? width - 1 - u : Z === 1 ? width - 1 - t : t;
            const j = Z === 1 ? u : Z === -1 ? width - 1 - u : X === 1 ? t : width - 1 - t;
            const k = index(i, v, j);
            reflectance[k] = albedo;
            open[k] = 0;
          }
        }
      }
    }
    function light(field, flux, x, y, z, w = 0, h = 0, shaded = false) {
      sources.push({ field, flux, x, y, z, w, h, X, Z, shaded });
    }
    // Only large surfaces affect diffuse transport at this resolution.
    furnish(room, side, {
      windowBay(x, w) {
        for (const s of [-1, 1]) box(x + s * (w / 2 + 0.19), 2.14, 0.42, 0.67, 4.09, 0.18, 0.13);
        light(day, 7.5 * w, x, 2.41, 0.1, w - 0.1, room ? 2.98 : 2.83);
        if (room) {
          light(lamps, 0.84, x - w * 0.26, 2.75, 0.32, 0.38, 0.38);
          light(lamps, 0.94, x + w * 0.26, 1.38, 0.24, 0.98, 0.2);
        } else light(lamps, 1.9, x, 3.69, 0.3, w - 0.46, 0.08);
      },
      fireplace(x) {
        box(x, 2.7, 0.29, 2.42, 5.4, room ? 0.53 : 0.68, room ? 0.51 : 0.26);
        box(x, 0.72, 0.53, 2.66, 1.43, 0.93, 0.21);
        box(x - 1.9, 0.3, 0.72, 0.68, 0.61, 0.59, 0.2);
        light(fire, 9, x, 0.64, 1.14, 1.14, 0.4);
        light(lamps, 1.55, x, 1.52, 1.13, 2.54, 0.09);
        for (const s of [-1, 1]) light(lamps, 0.32, x + 0.94 * s, 1.8, 0.83);
        light(lamps, 0.52, x, 2.46, room ? 0.84 : 1.06, 0.92, 0.8);
      },
      sofa(x, w) {
        box(x, 0.39, 0.78, w, 0.45, 1.04, 0.21);
        box(x, 0.75, 0.43, w, 0.68, 0.45, 0.18);
        for (const s of [-1, 1]) box(x + s * (w / 2 - 0.13), 0.68, 0.84, 0.27, 0.34, 0.94, 0.18);
      },
      table(x) {
        box(x, 0.6, 0.96, 0.72, 0.16, 0.72, 0.32);
        box(x, 0.33, 0.95, 0.21, 0.62, 0.21, 0.23);
        light(lamps, 2.86, x, 1.24, 0.9, 0.18, 0.19, true);
      },
      bookcase(x, w) {
        const h = room ? 3.14 : 2.7;
        box(x, h / 2, 0.26, w, h, 0.52, 0.14);
        light(lamps, 1.37 * w, x, h + 0.04, 0.82, w * 0.76, 0.025);
      },
      sconce(x, y) {
        light(lamps, 1.45, x, y, 0.34, 0.11, 0.19, true);
      },
      television(x) {
        box(x, 0.59, 0.4, 1.48, 1.2, 0.76, 0.14);
      },
      picture(x, y, w, h) {
        light(lamps, 0.94, x, y + h / 2 + 0.13, 0.27, w * 0.45, 0.025);
      },
    });
    if (!room && side === 0) {
      for (let i = -2; i <= 2; i++) box(i * 2.17, 5.09, 6, 0.24, 0.43, 12, 0.22);
    }
  }

  // Follow packets of flux through the room. Accumulate the length of each
  // path in the air, then scatter into the cosine-weighted hemisphere at a
  // surface. A fixed seed keeps the two editions and repeated builds alike.
  let seed = 1007;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const step = 0.72;
  for (const { field, flux, x, y, z, w, h, X, Z, shaded } of sources) {
    const count = Math.ceil(6000 + flux * 2350);
    for (let i = 0; i < count; i++) {
      const u = x + w * (random() - 0.5);
      let a = (6 + X * u - Z * (z - 6)) / cell;
      let b = (y + h * (random() - 0.5)) / cell;
      let c = (6 + Z * u + X * (z - 6)) / cell;
      let k = index(a | 0, b | 0, c | 0);
      if (reflectance[k]) continue;
      const angle = 2 * Math.PI * random();
      let dy = 2 * random() - 1;
      const r = Math.sqrt(1 - dy * dy);
      let dx = r * Math.cos(angle),
        dz = r * Math.sin(angle);
      // Daylight comes through the glass, lamps emit in all directions.
      if (field === day && dz * X - dx * Z < 0) {
        dx = -dx;
        dz = -dz;
      }
      let energy = (flux * step) / (count * cell * cell);
      // The tapered shades are open above and below the bulb.
      if (shaded) energy *= 0.38 + 2.36 * dy ** 2;
      for (let bounce = 0; bounce <= bounces; bounce++) {
        const weight = field === fire && !bounce ? energy * 0.15 : energy;
        for (;;) {
          field[k] += weight;
          const ax = a + dx * step,
            by = b + dy * step,
            cz = c + dz * step;
          const next = index(Math.floor(ax), Math.floor(by), Math.floor(cz));
          if (reflectance[next]) {
            if (bounce === bounces) break;
            energy *= reflectance[next];
            // Find the face just crossed. On a diagonal step prefer a solid
            // neighbour, then handle a corner reached across two empty cells.
            const hitX = Math.floor(ax) - Math.floor(a),
              hitY = Math.floor(by) - Math.floor(b);
            const hitZ = Math.floor(cz) - Math.floor(c);
            const axis = reflectance[k + hitX]
              ? 0
              : reflectance[k + hitY * row]
                ? 1
                : reflectance[k + hitZ * slab]
                  ? 2
                  : hitX
                    ? 0
                    : hitY
                      ? 1
                      : 2;
            const phi = random() * 2 * Math.PI,
              radius = Math.sqrt(random());
            const s = radius * Math.sin(phi),
              t = radius * Math.cos(phi);
            const n = Math.sqrt(1 - radius * radius);
            dx = axis === 0 ? -hitX * n : s;
            dy = axis === 1 ? -hitY * n : axis === 0 ? s : t;
            dz = axis === 2 ? -hitZ * n : t;
            break;
          }
          k = next;
          a = ax;
          b = by;
          c = cz;
        }
      }
    }
  }

  // A separable tent filter removes sample noise. Divide by the filtered
  // fraction of open space so light doesn't fade away on the receiving wall.
  const temp = new Float32Array(size);
  for (const field of fields) {
    for (const stride of [1, row, slab]) {
      for (let pass = 0; pass < 3; pass++) {
        for (let z = 0; z < width; z++)
          for (let y = 0; y < height; y++) {
            const first = index(0, y, z);
            for (let i = first; i < first + width; i++)
              temp[i] = 0.25 * (field[i - stride] + 2 * field[i] + field[i + stride]);
          }
        field.set(temp);
      }
    }
  }
  const data = Buffer.alloc(width * width * height * 4);
  let offset = 0;
  for (let z = 0; z < width; z++)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const k = index(x, y, z);
        for (let ch = 0; ch < 3; ch++) {
          const flux = fields[ch][k] / Math.max(0.16, open[k]);
          data[offset++] = Math.min(255, Math.round(55 * Math.sqrt(Math.min(5.4, flux))));
        }
        data[offset++] = Math.round(255 * open[k]);
      }
  return data;
}
function packLighting(room) {
  // Delta code neighbouring probes before deflate. The small, repeated
  // differences compress much better than the absolute levels.
  const data = bake(room);
  for (let i = data.length - 1; i >= 4; i--) data[i] -= data[i - 4];
  return require('node:zlib').deflateSync(data).toString('base64');
}
module.exports = { bake, packLighting, width, height, cell };
