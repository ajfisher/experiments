// Photograph the antialiased, tone-mapped scene. A pair of complementary depth
// tests uses the existing depth buffer to keep the needles and pins in focus.
// The UI is ordinary HTML and never goes through the lens.
function createLens(renderer) {
  const T = THREE;
  const origin = new T.Vector2();
  const pass = new T.Scene();
  const camera = new T.Camera();
  const plane = new T.PlaneGeometry(2, 2);
  const uniforms = {
    picture: { value: null },
    pixel: { value: new T.Vector2() },
    focus: { value: 0 },
    softness: { value: 1 },
  };
  for (const background of [false, true]) {
    const material = new T.ShaderMaterial({
      uniforms,
      defines: background ? { DISTANT: 1 } : {},
      depthFunc: background ? T.LessEqualDepth : T.GreaterDepth,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `
        uniform float focus;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, focus, 1.);
        }`,
      fragmentShader: `
        uniform sampler2D picture;
        uniform vec2 pixel;
        uniform float softness;
        varying vec2 vUv;
        void main() {
          vec2 uv = vUv;
          vec3 sharp = texture2D(picture, uv).rgb;
          vec3 colour = sharp;
          // A lightly diffused print. Gather in linear light so bright lamps
          // retain their glow and the blurred background doesn't turn grey.
          vec3 scattered = vec3(0.);
          vec2 axis = vec2(.0, 1.);
          float scale = clamp(1. / (900. * pixel.y), .65, 2.);
          for (int i = 0; i < 12; i++) {
            axis = mat2(-.73737, .67549, -.67549, -.73737) * axis;
            float radius = sqrt(float(i) + .5);
            #ifdef DISTANT
              vec2 offset = axis * radius * .78 * softness;
            #else
              vec2 offset = axis * radius * 1.36;
            #endif
            vec3 c = texture2D(picture, uv + pixel * scale * offset).rgb;
            scattered += c * c;
          }
          vec3 soft = sqrt(scattered / 12.);
          #ifdef DISTANT
            colour = mix(sharp, soft, .84);
          #else
            colour = mix(sharp, soft, .12);
          #endif
          vec3 glow = max(soft - .46, 0.) * vec3(.20,.124,.076);
          colour += glow * (1. - colour);
          float y = dot(colour, vec3(.299,.587,.114));
          colour = mix(vec3(y), colour, .885);
          // A gentle toe in the shadows, amber highlights and fine print grain.
          colour += vec3(.019,.024,.035) * (1. - smoothstep(.0,.40,y));
          colour *= vec3(1.015, 1.0, .962);
          vec2 off = uv - .5;
          colour *= 1. - .41 * dot(off, off);
          float grain = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
          colour += (grain - .5) * (.018 + .015 * sin(3.14 * y));
          gl_FragColor = vec4(colour, 1.);
        }`,
    });
    const quad = new T.Mesh(plane, material);
    quad.frustumCulled = false;
    pass.add(quad);
  }
  function resize(width, height) {
    const image = uniforms.picture;
    if (image.value?.image.width === width && image.value.image.height === height) return;
    image.value?.dispose();
    image.value = null;
    if (!width || !height) return;
    image.value = new T.FramebufferTexture(width, height);
    image.value.minFilter = image.value.magFilter = T.LinearFilter;
    uniforms.pixel.value.set(1 / width, 1 / height);
  }
  const forward = new T.Vector3();
  function expose(view, height, walking) {
    const { x, z } = view.position;
    const radius = Math.hypot(x, z);
    let distance = radius + 0.48 * height;
    if (walking) {
      // As the tree leaves the centre of the frame, ease the focus past
      // the furniture. Use the horizontal angle so looking up still works.
      view.getWorldDirection(forward);
      const alignment =
        -(forward.x * x + forward.z * z) / Math.max(0.001, radius * Math.hypot(forward.x, forward.z));
      distance += (view.far - distance) * (1 - THREE.MathUtils.smoothstep(alignment, 0.65, 0.99));
    }
    const depth = new T.Vector3(0, 0, -distance).applyMatrix4(view.projectionMatrix);
    uniforms.focus.value = depth.z;
    // Narrow angles and close focus soften distant fittings more strongly.
    uniforms.softness.value = T.MathUtils.clamp(
      0.35 + view.projectionMatrix.elements[5] / distance,
      0.59,
      1.95,
    );
    renderer.copyFramebufferToTexture(origin, uniforms.picture.value);
    renderer.autoClear = false;
    renderer.render(pass, camera);
    renderer.autoClear = true;
  }
  return { resize, expose };
}
