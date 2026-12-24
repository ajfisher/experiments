// One family line, seen from behind. Distances are metres, time is in seconds.
function makePeople(THREE, count, gesture = '') {
  const group = new THREE.Group()
  const clock = { value: 0 }, fade = { value: 1 }
  const cloth = [0x28211e, 0x151d20, 0x302c23, 0x211e1c, 0x321911, 0x17181b,
    0x1d2525, 0x21191c, 0x39322b, 0x2d2419, 0x1a1716, 0x13191e]
  const skin = [0x2f1f18, 0x35261f, 0x251710, 0x201410, 0x3f2d24]
  const hair = [0x120f0e, 0x100f0e, 0x181413, 0x201612, 0x352f29, 0x1a150f]
  const { sin, cos, PI } = Math
  // Count back from the young woman, preserving her family across camera cuts.
  function noise(i) {
    let n = Math.imul(i + 731, 2654435761)
    n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
    n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
  }
  const body = new THREE.ShaderMaterial({
    uniforms: { clock, fade },
    vertexColors: true,
    transparent: true,
    vertexShader: `
      attribute vec3 motion;
      uniform float clock;
      varying vec3 dye, N, V;
      void main() {
        vec3 p = position;
        float breath = sin(clock * (1.09 + 0.073 * motion.x) + motion.x);
        float gust = sin((modelMatrix[3].x + p.x) * 1.3 - clock * 2.1 + p.y * 3.0);
        p.x += motion.z * (.011 * gust + .005 * sin(p.z * 23.0 + clock * 4.2));
        p.y += motion.y * breath * .005;
        p.z += motion.y * breath * .004 + motion.z * .007 * gust;
        ${gesture}
        vec4 world = modelMatrix * vec4(p, 1.);
        N = mat3(modelMatrix) * normal;
        V = cameraPosition - world.xyz;
        dye = color;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec3 dye, N, V;
      uniform float fade;
      void main() {
        vec3 n = normalize(N);
        float light = dot(n, normalize(vec3(-.7, 1., -3.8)));
        float grazing = 1. - clamp(dot(n, normalize(V)), 0., 1.);
        float edge = pow(grazing, 3.) * smoothstep(-.57, .38, light);
        vec3 amber = vec3(1., .43, .13);
        vec3 rgb = dye * (.28 + .13 * n.y - .06 * n.x)
                 + amber * (.31 * edge + .14 * pow(max(light, 0.), 2.));
        gl_FragColor = vec4(rgb, fade);
        #include <colorspace_fragment>
      }
    `
  })

  // Bake the union of all the projected triangles, including overlapping clothes,
  // into one single-channel footprint per batch. Shearing the floor under the
  // mask keeps its long edges parallel to the sun and avoids seams between batches.
  function castShadow(xyz, indices, first, size) {
    const slope = .7 / 3.8, density = 64
    const width = (size + 1) * density, height = 9 * density
    const pixels = new Uint8Array(width * height)
    const x = [], z = []
    for (let k = 0; k < xyz.length; k += 3) {
      x.push((xyz[k] - first + 1 - slope * xyz[k + 2]) * density)
      z.push((xyz[k + 2] + 3.8 * xyz[k + 1] + .5) * density)
    }
    for (let k = 0; k < indices.length; k += 3) {
      let a = indices[k], b = indices[k + 1], c = indices[k + 2]
      if (z[a] > z[b]) { const t = a; a = b; b = t }
      if (z[b] > z[c]) { const t = b; b = c; c = t }
      if (z[a] > z[b]) { const t = a; a = b; b = t }
      for (let j = Math.ceil(z[a]); j < z[c]; j++) {
        const p = j < z[b] ? a : b, q = j < z[b] ? b : c
        const u = x[a] + (x[c] - x[a]) * (j - z[a]) / (z[c] - z[a])
        const v = x[p] + (x[q] - x[p]) * (j - z[p]) / (z[q] - z[p])
        const end = Math.ceil(Math.max(u, v))
        for (let i = Math.ceil(Math.min(u, v)); i < end; i++) pixels[j * width + i] = 255
      }
    }
    const mask = new THREE.DataTexture(pixels, width, height, THREE.RedFormat)
    mask.minFilter = THREE.LinearMipmapLinearFilter
    mask.magFilter = THREE.LinearFilter
    mask.generateMipmaps = true
    mask.needsUpdate = true
    const geometry = new THREE.PlaneGeometry(size + 1, 9)
    const vertices = geometry.attributes.position
    for (let k = 0; k < 4; k++) {
      const depth = vertices.getY(k) + 4
      vertices.setXYZ(k, vertices.getX(k) + first + (size - 1) / 2 + slope * depth, .002, depth)
    }
    const material = new THREE.ShaderMaterial({
      uniforms: { mask: { value: mask }, fade, texel: { value: new THREE.Vector2(1 / width, 1 / height) } },
      transparent: true, depthWrite: false, side: THREE.BackSide,
      vertexShader: `
        varying vec2 st;
        void main() {
          st = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }
      `,
      fragmentShader: `
        uniform sampler2D mask;
        uniform vec2 texel;
        uniform float fade;
        varying vec2 st;
        void main() {
          vec2 d = texel * (.34 + .93 * st.y);
          float cover = .4 * texture2D(mask, st).r
            + .15 * (texture2D(mask, st + d).r + texture2D(mask, st - d).r
                   + texture2D(mask, st + vec2(d.x,-d.y)).r + texture2D(mask, st - vec2(d.x,-d.y)).r);
          gl_FragColor = vec4(.004, .0045, .005, cover * (.62 - .17 * st.y) * fade);
          #include <colorspace_fragment>
        }
      `
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.renderOrder = -1
    group.add(mesh)
  }

  function batch(first, size) {
    const xyz = [], colors = [], motion = [], indices = []
    let phase
    // Each cross section is [x, y, z, half-width, half-depth, folds, wind].
    // Arm sections follow the tangent of the limb so the wrists meet at any height.
    function loft(rows, colour, sides = 12, arm = false, hairline = false) {
      const tint = new THREE.Color(colour)
      const start = xyz.length / 3
      rows.forEach(([x, y, z, rx, rz, fold = 0, wind = 0], i) => {
        const lo = rows[Math.max(0, i - 1)], hi = rows[Math.min(rows.length - 1, i + 1)]
        const angle = arm ? Math.atan2(hi[0] - lo[0], hi[1] - lo[1]) : 0
        const weight = arm ? 1 - i / (rows.length - 1) : Math.min(1, Math.max(0, (y - .91) * 2))
        for (let j = 0; j < sides; j++) {
          const a = j * 2 * PI / sides
          const pleat = sin(7 * a + phase + y) + .6 * sin(11 * a - phase + 4 * y)
          const r = 1 + fold * pleat
          const u = rx * cos(a) * r
          const rise = hairline && i < 2 ? -.062 * sin(a) : .029 * wind * sin(3 * a + phase)
          xyz.push(x + cos(angle) * u, y - sin(angle) * u + rise, z + rz * sin(a) * r)
          const shade = 1 + fold * 2 * pleat
          colors.push(tint.r * shade, tint.g * shade, tint.b * shade)
          motion.push(phase, weight, wind)
          if (i) {
            const p = start + (i - 1) * sides + j, q = p + (j + 1 === sides ? 1 - sides : 1)
            indices.push(p, p + sides, q, q, p + sides, q + sides)
          }
        }
      })
      const end = start + (rows.length - 1) * sides
      for (let k = 1; k < sides - 1; k++) {
        indices.push(start, start + k, start + k + 1, end, end + k + 1, end + k)
      }
    }

    for (let id = first; id < first + size; id++) {
      const generation = count - id - 1, today = generation === 0
      let seed = 1000 * generation
      const rand = (a, b) => a + (b - a) * noise(seed++)
      const pick = list => list[Math.floor(rand(0, list.length))]
      phase = rand(0, 2 * PI)
      const slim = today || rand(0, 1) < .52
      const h = today ? .971 : slim ? rand(.876, 1.039) : rand(.945, 1.114)
      const width = today ? .97 : rand(.87, 1.13)
      const hip = rand(-.041, .041), lean = rand(-.033, .033), z = rand(-.055, .055)
      const shoulder = (slim ? .171 : .193) * width
      const waist = (slim ? .136 : .155) * width
      const seat = (slim ? .192 : .178) * width
      const headZ = rand(-.075, -.014)
      const fabric = today ? 0x582411 : pick(cloth), legs = pick(cloth), flesh = pick(skin)
      const locks = today ? 0x1c110f : pick(hair)
      const robe = today || rand(0, 1) < (generation > 8 ? .81 : slim ? .63 : .21)
      const hem = today ? .253 : robe ? rand(.105, .573) : rand(.69, .945)
      const stance = rand(.082, .158), stride = rand(-.101, .101)
      const boot = rand(.123, .261)
      const wide = rand(.041, .082)
      for (const side of [-1, 1]) {
        const foot = id + side * stance, hipJoint = id + hip + side * seat * .47
        const step = z + side * stride
        const knee = (foot + hipJoint) / 2
        const shin = (foot + knee) / 2
        const bend = (z + step) / 2 - rand(.024, .075)
        loft([[foot + side * .013, .002, step - .046, .054, .136],
          [foot + side * .013, .049, step - .046, .056, .136],
          [foot, .096, step, .048, .072], [foot, boot, step, .054, .059]], 0x100e0d, 10)
        loft([[foot, .081, step, wide, wide], [foot, .123, step, wide + .006, wide],
          [shin, .307 * h, step, .067, .073], [knee, .483 * h, bend, .062, .068],
          [knee, .55 * h, bend, .065, .075], [hipJoint, .805 * h, z, seat * .53, .102],
          [hipJoint, .96 * h, z, seat * .49, .102]], legs)
      }
      const trunk = (y, radius, depth, folds, wind = 0) => {
        const t = Math.min(1, Math.max(0, (y - .93) * 2.1))
        return [id + hip + t * (lean - hip), y * h, z - t * .016, radius, depth, folds, wind]
      }
      const flare = today ? .124 : robe ? rand(.06, .151) : .014
      loft([trunk(hem, seat + flare, .147 + flare * .38, .083, 1),
        trunk(hem + .048, seat + flare * .92, .147 + flare * .35, .075, .9),
        trunk(.996, seat + .007, .141, .038), trunk(1.085, waist, .104, .041),
        trunk(1.136, waist + .01, .114, .054), trunk(1.28, shoulder, .129, .029),
        trunk(1.366, shoulder + .022, .113, .017), trunk(1.408, shoulder + .005, .092, .017),
        trunk(1.446, .087, .081, .012), trunk(1.466, .073, .073, .013)], fabric, 28)
      if (generation > 5 && rand(0, 1) < .44) {
        const length = rand(.633, 1.181)
        loft([trunk(length, .314, .218, .071, 1.1),
          trunk(1.256, shoulder + .098, .173, .048), trunk(1.389, shoulder + .07, .131, .053),
          trunk(1.465, .128, .118, .067), trunk(1.5, .103, .102, .04)], pick(cloth), 28)
      }

      // Independent heights and fore/aft poses, but a single shared point per clasp.
      const sleeve = today ? 2 : pick([2, 4, 5, 5, 5])
      for (const side of [-1, 1]) {
        const sx = id + lean + side * shoulder, sy = 1.368 * h
        const hand = id + .5 * side
        const joint = 2 * generation - side
        const hy = .825 + .116 * noise(700001 + joint)
        const hz = .122 * noise(800001 + joint) - .061
        const ex = sx + .34 * (hand - sx), ey = sy + .53 * (hy - sy)
        const ez = z + rand(.024, .087)
        const wrist = hand - .054 * side, wy = hy + .14 * (sy - hy)
        const arm = [[sx - side * .024, sy + .014, z, .046, .061],
          [sx, sy, z, .064, .075], [(sx + ex) / 2, (sy + ey) / 2, (z + ez) / 2, .056, .061],
          [ex, ey, ez, .043, .047], [ex + .31 * (wrist - ex), ey + .31 * (wy - ey),
            ez + .31 * (hz - ez), .046, .051],
          [wrist, wy, hz, .029, .033], [hand - .02 * side, hy + .012, hz, .037, .043],
          [hand + .015 * side, hy - .011, hz, .022, .031]]
        loft(arm.slice(sleeve - 1), flesh, 10, true)
        loft(arm.slice(0, sleeve + 1).map(([x, y, d, w, r]) =>
          [x, y, d, w + .014, r + .012, .037]), fabric, 12, true)
      }
      const cx = id + lean, cy = 1.58 * h
      const tilt = rand(-.035, .035)
      const head = (y, w, r, d = 0, f = 0, wind = 0) =>
        [cx + tilt * (y + .16) * 5, cy + y, z + headZ + d, w, r, f, wind]
      loft([[cx, 1.395 * h, z, .071, .069], head(-.08, .061, .072, .02),
        head(-.02, .065, .067)], flesh)
      loft([head(-.102, .043, .066, -.038), head(-.06, .067, .087, -.02),
        head(-.008, .081, .097), head(.055, .081, .1, .006),
        head(.099, .065, .079, .01), head(.121, .027, .037)], flesh, 16)
      const style = today ? 5 : Math.floor(rand(0, slim ? 8 : 5))
      if (style) {
        const puff = style === 4 ? .032 : rand(.007, .017)
        loft([head(-.046, .060 + puff, .079 + puff, .012, .052),
          head(.01, .088 + puff, .101 + puff, .012, .062),
          head(.063 + puff, .078 + puff, .097 + puff, .006, .048),
          head(.108 + puff, .050 + puff, .061 + puff, .004, .048),
          head(.127 + puff, .015, .026)], locks, 20, false, true)
      }
      if (style === 3 || style === 7) {
        const y = style === 3 ? .098 : .015
        loft([head(y - .055, .023, .028, .096), head(y, .064, .063, .106, .05),
          head(y + .037, .055, .052, .11), head(y + .057, .026, .024, .105)], locks)
      } else if (style === 5 || style === 6) {
        const length = rand(.215, .444)
        const tail = style === 5 ? .113 : .046
        loft([head(-length, tail * .44, .023, .181, .127, 1.5),
          head(-.18, tail, .052, .154, .088, .75), head(-.104, tail, .07, .109, .07),
          head(.007, .086, .081, .057, .05), head(.075, .061, .056, .043)], locks, 20)
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geometry.setAttribute('motion', new THREE.Float32BufferAttribute(motion, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    group.add(new THREE.Mesh(geometry, body))
    castShadow(xyz, indices, first, size)
  }

  for (let i = 0; i < count; i += 16) batch(i, Math.min(16, count - i))
  function update(time, firstX, opacity) {
    group.position.x = firstX
    group.visible = opacity > 0
    fade.value = opacity
    clock.value = time
  }
  return { group, update }
}
