// The road becomes a nerve. A travelling glint passes down the original
// strand, through its branches, then across the gap to the second bundle.
function makeStrand(THREE) {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x040b11)
  const camera = new THREE.PerspectiveCamera(34, 1920 / 816, 0.08, 70)
  const { sin, cos, PI } = Math
  const { smoothstep, lerp } = THREE.MathUtils
  let seed = 91
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const signed = () => random() * 2 - 1
  const amber = [1, .46, .12], pearl = [1, .84, .59], ice = [.32, .71, 1]
  const xyz = [], light = [], optics = []
  function mote(x, y, z, tint, size, power, kind = 0) {
    xyz.push(x, y, z)
    light.push(tint[0] * power, tint[1] * power, tint[2] * power)
    optics.push(size, kind)
  }

  // Two fine fibres twist between the regularly spaced generations.
  const axisY = x => .18 * sin(.83 * (x - 12))
  const axisZ = x => .29 * sin(.56 * (x - 12))
  for (let i = -6400; i <= 4780; i++) {
    const x = i / 400, y = axisY(x), z = axisZ(x)
    const twist = .009 * sin(17 * x)
    const weight = 1 - .65 * smoothstep(x, -2, 2)
    mote(x, y + twist, z, amber, .0034, .31 * weight)
    mote(x, y - twist, z, pearl, .002, .18 * weight)
    if (i % 36 === 0) {
      mote(x, y, z, amber, .015, 1.4 * weight)
      mote(x, y, z, amber, .054, .032 * weight)
    }
  }

  // A fan is a pleated sheet of capillaries in space. The sheet twists,
  // turning edge-on into a bright seam, then opening out into a veil.
  function fan(root, tip, lift, depth, phase, tint) {
    const count = Math.ceil(Math.abs(tip - root) * 170)
    for (let j = 0; j < 19; j++) {
      const lane = signed(), bend = signed(), offset = random() * 6
      const size = .004 + random() * .004
      for (let i = 0; i < count; i++) {
        const q = (i + random()) / count, x = lerp(root, tip, q)
        const envelope = sin(PI * q), angle = phase + q * 6.5
        const rib = .6 * lane + .2 * bend * sin(9 * q + offset)
        const y = axisY(x) + envelope * (lift + .86 * cos(angle) +
          rib * sin(1.6 * angle) + .08 * sin(19 * q + offset))
        const z = axisZ(x) + envelope * (depth + sin(angle) + rib * cos(1.6 * angle))
        const strength = (.055 + .945 * envelope) * (.45 + random())
        const knot = random() < .045
        mote(x, y, z, tint, size * (knot ? 2.3 : 1), strength * (knot ? .62 : .12))
        if (random() < .32) {
          const spread = envelope * random() ** 3 * .42
          mote(x, y + spread * signed(), z + spread * signed(), tint,
            .002 + .011 * random() ** 3, strength * .25)
        }
      }
    }
  }
  fan(-3.1, 11.95,  .8,  -.9, 2.6, amber)
  fan(-1.8, 11.95, -.2,   .5,  .6, pearl)
  fan(-1.1, 11.95, -.9, -1.7, 4.1, ice)
  fan( 1.4, 11.95,  .6,  1.4,  .1, ice)
  fan( 3.5, 11.95, -.3,   .4, 2.9, amber)
  fan(21.4, 12.05,  .5,  -.7, 1.1, ice)
  fan(19.2, 12.05, -.2,   .6, 2.8, pearl)
  fan(17.6, 12.05, -.8, -1.4, 4.7, ice)

  for (let i = 0; i < 800; i++) {
    const x = 12 + .05 * signed()
    mote(x, axisY(x) + signed() * random() ** 4 * .022, axisZ(x), pearl, .0023, .14, 1)
  }
  // Suspended dust extends in front of and behind the focal plane.
  for (let i = 0; i < 32000; i++) {
    mote(40 * random() - 19, 7 * signed(), 17 * random() - 11,
      random() < .4 ? pearl : ice, .003 + .016 * random() ** 4, .035 + .6 * random() ** 6, -1)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('light', new THREE.Float32BufferAttribute(light, 3))
  geometry.setAttribute('optics', new THREE.Float32BufferAttribute(optics, 2))
  const uniforms = { time: { value: 0 }, focus: { value: 0 }, wave: { value: 0 } }
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float time, focus, wave;
      attribute vec3 light;
      attribute vec2 optics;
      varying vec3 energy;
      varying float blur;
      void main(){
        vec3 p = position;
        float t = time * 15.;
        float d = p.x - wave;
        float pulse = exp(-d*d*6.) + 1.6*exp(-d*d*1900.);
        float gain = .88 + 2.5*pulse;
        if(optics.y < 0.){
          p.xy += .18 * vec2(sin(.23*t+p.z), cos(.3*t+p.x));
          gain = .62 + .35*sin(13.*p.y+t);
        }else{
          // Smooth advection moves neighbouring fibres together.
          p.y += .08*sin(1.1*p.x + .47*t + p.z) * sin(p.y + .6*p.z);
          p.z += .11*cos(.6*p.x - .26*t) * sin(p.y - p.z);
          if(optics.y > 0.) gain *= smoothstep(.88, .945, time);
        }
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * eye;
        float depth = max(.08, -eye.z);
        float diameter = 408. * projectionMatrix[1][1] * optics.x / depth;
        float coc = (6. + 6./focus) * abs(1.-focus/depth);
        float area = diameter*diameter + coc*coc + .8;
        gl_PointSize = min(110., 5.3*sqrt(area));
        blur = coc*coc / area;
        energy = light * gain * diameter*diameter / area * smoothstep(.12,.7,depth);
      }`,
    fragmentShader: `
      varying vec3 energy;
      varying float blur;
      void main(){
        vec2 v = 2.*gl_PointCoord - 1.;
        float r2 = dot(v,v);
        float core = exp(-24.*r2);
        float bokeh = .47*(1.-smoothstep(.055,.12,r2));
        float glow = mix(core, bokeh, blur) + .035*exp(-5.*r2);
        gl_FragColor = vec4(energy * glow, 1.);
        #include <colorspace_fragment>
      }`
  })
  scene.add(new THREE.Points(geometry, material))

  function update(u) {
    const eased = smoothstep(u, 0, 1)
    const x = lerp(-10.5, 12, .7 * eased + .3 * u * (2 - u))
    const distance = 3.6 + 4.7 * sin(PI * u) ** 2 - 2 * eased
    const yaw = .61 * (1 - u) ** 2 - .19 * sin(PI * u)
    const y = axisY(x) - .055 * distance, z = axisZ(x)
    camera.position.set(x - sin(yaw) * distance, y, z + cos(yaw) * distance)
    camera.lookAt(x, y, z)
    camera.rotateZ(.048 * sin(2 * PI * u))
    uniforms.time.value = u
    uniforms.focus.value = distance
    uniforms.wave.value = lerp(x - .6 + 1.2 * sin(PI * u), 12 + 2 * (u - .95), smoothstep(u, .78, .9))
  }
  return { scene, camera, update }
}
