// Each edition embeds the same build-time bake. Decode once, upload only
// the current room in high detail. Older browsers retain the direct lights.
async function decodeBakes({ width, height, rooms }) {
  if (typeof DecompressionStream === 'undefined') return null;
  const pixels = await Promise.all(
    rooms.map(async (encoded) => {
      const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
      const data = new Uint8Array(await new Response(stream).arrayBuffer());
      if (data.length !== width * width * height * 4) throw Error('Invalid room lighting volume');
      for (let i = 4; i < data.length; i++) data[i] += data[i - 4];
      return data;
    }),
  );
  return { width, height, pixels };
}

function roomLight({ width, height, pixels }, room) {
  const texture = new THREE.Data3DTexture(pixels[room], width, height, width);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const levels = new THREE.Vector3();

  // The merged room geometry is already in world space. Offset the probe
  // slightly along the normal to keep the sample out of the furniture.
  function apply(material) {
    const compile = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + ':bounce';
    material.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer);
      shader.uniforms.roomLight = { value: texture };
      shader.uniforms.levels = { value: levels };
      shader.vertexShader =
        'varying vec3 probeUV;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          probeUV = (position + .125 * normal) / vec3(12., 5.4, 12.) + vec3(.5,0.,.5);
        `,
        );
      shader.fragmentShader =
        `
        varying vec3 probeUV;
        uniform highp sampler3D roomLight;
        uniform vec3 levels;
      ` +
        shader.fragmentShader.replace(
          '#include <aomap_fragment>',
          `
        #include <aomap_fragment>
        vec4 probe = texture(roomLight,probeUV);
        vec3 root = probe.rgb * (255. / 55.);
        vec3 energy = root * root * levels;
        vec3 fill = energy.x * vec3(.42, .66, 1.0)
                  + energy.y * vec3(1., .49, .19)
                  + energy.z * vec3(1., .255, .053);
        float occlusion = mix(.35, 1., smoothstep(.16, .9, probe.a));
        reflectedLight.indirectDiffuse = occlusion * (
          .36 * reflectedLight.indirectDiffuse + fill * BRDF_Lambert(material.diffuseColor));
        reflectedLight.directDiffuse *= mix(.56,.8,probe.a);
        reflectedLight.indirectSpecular *= mix(.46,1.,probe.a);
      `,
        );
    };
  }
  return {
    texture,
    apply,
    update(sun, brightness, fire) {
      levels.set(0.94 * sun, 0.18 + 2.7 * brightness, 1.67 * fire);
    },
  };
}
if (typeof module !== 'undefined') module.exports = decodeBakes;
