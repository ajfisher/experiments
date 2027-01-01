// Two loose flights of terns bank over the line. The camera overtakes them
// vertically, so we see the pale undersides first and the dark mantles last.
function makeFlock(THREE, scene) {
  const geometry = new THREE.InstancedBufferGeometry()
  const points = [], surface = [], triangles = []
  function vertex(x, y, z, wing, down) {
    points.push(x, y, z)
    surface.push(wing, down)
  }
  function join(start, count) {
    for (let i = start; i < start + count - 1; i++)
      triangles.push(i, i + 1, i + count, i + count, i + 1, i + count + 1)
  }

  // Breast, narrow neck, cap and bill. Lengths in metres.
  const body = [
    [-.119,.003,.009], [-.054,.002,.028], [.008,0,.035], [.066,0,.031],
    [.094,.011,.021], [.116,.016,.024], [.137,.013,.018], [.14,.01,.006], [.187,.007,0]
  ]
  body.forEach(([x, y, r], i) => {
    for (let j = 0; j <= 10; j++) {
      const a = j * Math.PI / 5
      vertex(x, y + r * Math.cos(a), r * .86 * Math.sin(a), 0,
        i >= 7 ? 0 : Math.cos(a) < .1 ? 1 : .15)
    }
    if (i) join((i - 1) * 11, 11)
  })
  // Span, leading edge, trailing edge, camber height. The wrist is a
  // shared cross-section, allowing the primaries to trail on the upstroke.
  const wing = [
    [.018,.048,-.067,.008], [.094,.088,-.054,.019], [.16,.091,-.037,.014],
    [.224,.066,-.039,.008], [.297,.008,-.062,.008], [.345,-.052,-.085,.016],
    [.377,-.111,-.112,.023]
  ]
  for (const side of [-1, 1]) {
    vertex(-.079, 0, 0, 0, .48)
    vertex(-.094, .007, side * .023, 0, .48)
    vertex(-.149, .004, 0, 0, .68)
    vertex(-.217, .015, side * .047, 0, .75)
    join(points.length / 3 - 4, 2)
    wing.forEach(([z, front, back, y], i) => {
      vertex(front, y, side * z, 1, i >= 5 ? .13 : .93)
      vertex(front * .63 + back * .37, y + (front - back) * .094, side * z, 1, i >= 5 ? .09 : .57)
      vertex(back, y - .007, side * z, 1, i >= 4 ? .04 : .37)
      if (i) join(points.length / 3 - 6, 3)
    })
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setAttribute('plumage', new THREE.Float32BufferAttribute(surface, 2))
  // Staggered axial offsets, height and individual phase. Each wingbeat
  // is evaluated at the time of the exposure, including shutter subsamples.
  const flight = [
    -1,2.1,.45,5, 1.4,2.7,.28,2, 3.6,3.1,-.34,7, 5,1.5,-.56,3, 5.4,-.3,.39,1,
    5.8,-1.8,.12,6, 6.8,-3.5,-.45,4, -5,.6,.81,9, -3,1.5,.22,10, -2,0,-.64,12,
    -1.5,-1.3,-.47,8, -1,-3.5,.02,14, -.6,-5,-.68,11, -10,-2,-.48,15,
    -8,-1,.27,17, -6,-1.7,.16,13, -5,-3.6,-.41,16
  ]
  geometry.setIndex(triangles)
  geometry.instanceCount = flight.length / 4
  geometry.setAttribute('flight', new THREE.InstancedBufferAttribute(new Float32Array(flight), 4))
  const seconds = { value: 0 }
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { seconds },
    vertexShader: `
      uniform float seconds;
      attribute vec2 plumage;
      attribute vec4 flight;
      varying vec3 world;
      varying float pearl;
      mat2 turn(float r) { return mat2(cos(r), sin(r), -sin(r), cos(r)); }
      void main() {
        float t = seconds, id = flight.w;
        float beat = id * 3.15 + t * (22.1 + 2.1 * sin(id));
        float flap = smoothstep(-.4,.58,sin(t*2.26 + id*.61));
        vec3 p = position;
        if (plumage.x > .5) {
          float side = sign(p.z);
          p.z = abs(p.z);
          vec2 wrist = vec2(.014, .16);
          float fold = .15 + flap * (.28 + .34*cos(beat));
          if (p.z > .16) p.yz = wrist + turn(fold) * (p.yz - wrist);
          p.yz = turn(-.14 - .71 * flap * sin(beat)) * p.yz;
          p.z *= side;
        }
        p *= .86 + .13 * sin(2.6 * id);
        // Tangent to a curving flight path, with a shallow dive and climb.
        float dip = t - 4.08, drift = t * 1.3 + id;
        vec3 path = vec3(-60.+t*(10.-.2*t), 3.32+.22*dip*dip, -19.+t*(2.+.46*t));
        path += flight.xzy + vec3(.36*sin(drift),.19*cos(drift)-.013*flap*sin(beat),.32*cos(drift));
        vec3 f = normalize(vec3(10.-.4*t+.468*cos(drift),.44*dip-.247*sin(drift),2.+.92*t-.416*sin(drift)));
        vec3 r = normalize(cross(f,vec3(0.,1.,0.)));
        vec3 up = cross(r,f);
        p.yz = turn(.12 + .21*sin(.95*t+id)) * p.yz;
        world = path + p.x*f + p.y*up + p.z*r;
        pearl = plumage.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }`,
    fragmentShader: `
      varying vec3 world;
      varying float pearl;
      void main() {
        vec3 n = normalize(cross(dFdx(world),dFdy(world)));
        float sun = dot(n,normalize(vec3(-.7,1.,-3.8)));
        float wash = .026 + .026 * max(0.,-n.y);
        float rim = .46*max(sun,0.) + .15*pow(max(0.,-sun),3.);
        vec3 c = vec3(.009,.008,.008) + pearl * (vec3(wash) + vec3(1.,.59,.24)*rim);
        gl_FragColor = vec4(c,1.);
      }`
  })
  const birds = new THREE.Mesh(geometry, material)
  birds.frustumCulled = false
  birds.visible = false
  scene.add(birds)
  return function update(t) {
    seconds.value = t - 14
    birds.visible = t >= 14 && t < 22
  }
}
