// Store light falling on the branches in a 5 cm grid in the fir's unscaled
// coordinates. Cost per fragment is one filtered lookup, however many lamps
// are on a string. The alpha channel holds soft occlusion under the baubles.
function lightGrid() {
  const width = 44,
    height = 52,
    cell = 0.05;
  const pixels = new Uint8Array(width * height * width * 4);
  const shadow = new Uint8Array(pixels.length);
  let sources = [],
    dirty = true;

  function around(at, radius, visit) {
    const cx = at.x / cell + (width - 1) / 2;
    const cy = at.y / cell - 0.5;
    const cz = at.z / cell + (width - 1) / 2;
    const r = radius / cell;
    for (let z = Math.max(0, Math.ceil(cz - r)); z < width && z <= cz + r; z++) {
      for (let y = Math.max(0, Math.ceil(cy - r)); y < height && y <= cy + r; y++) {
        const d = (z - cz) ** 2 + (y - cy) ** 2;
        for (let x = Math.max(0, Math.ceil(cx - r)); x < width && x <= cx + r; x++) {
          const d2 = d + (x - cx) ** 2;
          if (d2 < r * r) visit(4 * (x + width * (y + height * z)), d2 / (r * r));
        }
      }
    }
  }
  function arrange({ lamps, reflectors }) {
    dirty = true;
    shadow.fill(0);
    for (const { centre, radius } of reflectors) {
      around(centre, radius * 2.6, (i, d) => {
        shadow[i + 3] = Math.max(shadow[i + 3], 255 * (1 - d) ** 2);
      });
    }
    // Bound the amount of cached falloff data even on densely packed trees.
    const radius = Math.max(0.09, 0.2 * Math.min(1, Math.cbrt(768 / Math.max(1, lamps.length))));
    sources = lamps.map((lamp) => {
      const offsets = [],
        weights = [];
      around(lamp.at, radius, (i, d) => {
        offsets.push(i);
        weights.push((255 * (1 - d) ** 2) / (1 + 7 * d));
      });
      return { lamp, offsets: Uint32Array.from(offsets), weights: Float32Array.from(weights), power: -1 };
    });
  }
  function update() {
    if (!dirty && sources.every((s) => s.power === s.lamp.power)) return false;
    dirty = false;
    pixels.set(shadow);
    for (const source of sources) {
      const { lamp, offsets, weights } = source;
      const { r, g, b } = lamp.color;
      source.power = lamp.power;
      if (!source.power) continue;
      for (let k = 0; k < offsets.length; k++) {
        const i = offsets[k],
          w = weights[k] * source.power;
        pixels[i] = Math.min(255, pixels[i] + w * r + 0.5);
        pixels[i + 1] = Math.min(255, pixels[i + 1] + w * g + 0.5);
        pixels[i + 2] = Math.min(255, pixels[i + 2] + w * b + 0.5);
      }
    }
    return true;
  }
  return { pixels, width, height, cell, arrange, update };
}

function illuminateBranches(foliage) {
  const grid = lightGrid();
  const { width, height, cell } = grid;
  const volume = new THREE.Data3DTexture(grid.pixels, width, height, width);
  volume.magFilter = volume.minFilter = THREE.LinearFilter;
  const extent = new THREE.Vector3(width, height, width).multiplyScalar(cell);
  for (const surface of foliage) {
    surface.onBeforeCompile = (shader) => {
      shader.uniforms.bulbLight = { value: volume };
      shader.uniforms.extent = { value: extent };
      shader.vertexShader =
        'varying vec3 localPoint;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nlocalPoint = position;',
        );
      shader.fragmentShader =
        `
        varying vec3 localPoint;
        uniform highp sampler3D bulbLight;
        uniform vec3 extent;
      ` +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec4 field = texture(bulbLight, localPoint / extent + vec3(.5, 0., .5));
        // Light scatters through the thin blades, particularly at grazing angles.
        float grazing = 1. - abs(dot(normal, normalize(vViewPosition)));
        vec3 scatter = mix(diffuseColor.rgb, vec3(.34), .16 + .23 * grazing);
        vec3 spill = field.rgb * (0.32 + 0.58 * max(field.r, max(field.g,field.b)));
        outgoingLight += spill * scatter * vec3(1.36, .96, 1.18);
        outgoingLight *= 1. - .78 * field.a;
        #include <opaque_fragment>
      `,
        );
    };
  }
  return {
    volume,
    extent,
    arrange: grid.arrange,
    update() {
      if (grid.update()) volume.needsUpdate = true;
    },
    dispose() {
      volume.dispose();
    },
  };
}
if (typeof module !== 'undefined') module.exports = lightGrid;
