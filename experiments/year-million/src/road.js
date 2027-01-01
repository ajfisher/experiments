// Metres in world space. The camera first sees a family on the road,
// then, from above, the line becomes a seam of light in the landscape.
function makeRoad(THREE, images, direction = {}) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, film.width / film.height, .15, 2500)
  const { lerp, smoothstep } = THREE.MathUtils
  const family = makePeople(THREE, 40, direction.gesture)
  const crowd = makePeople(THREE, 360)
  scene.add(family.group, crowd.group)
  const uniforms = {
    meadow: { value: images.steppe }, sky: {value: images.horizon}, ranges:{value:images.ranges},
    clock: {value: 0}, height: {value: 0}, future:{value:0}, span:{value:1}
  }
  images.steppe.wrapS = images.steppe.wrapT = THREE.MirroredRepeatWrapping
  images.steppe.anisotropy = 8
  const weather = `
    uniform sampler2D meadow, sky, ranges;
    uniform float clock, height, future;
    float hash(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx)*.1031);
      p3 += dot(p3,p3.yzx+33.33);
      return fract((p3.x+p3.y)*p3.z);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                 mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
    }
    vec3 horizon(vec3 ray) {
      vec2 uv = vec2(.5+.42*ray.x, .266+1.44*ray.y);
      return texture2D(sky,uv).rgb;
    }
  `
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms,
    vertexShader: `varying vec3 ray;
      void main(){ray=position; gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.);}`,
    fragmentShader: weather + `varying vec3 ray;
      void main(){gl_FragColor=vec4(horizon(normalize(ray)),1.);}`
  }))
  dome.renderOrder = -10
  scene.add(dome)

  // A nested grid keeps triangles small at the kerb but reaches far beyond the
  // 40 km line. The central strip is level for the contact shadows.
  const relief = `
    float elevation(vec2 p) {
      float d=abs(p.y);
      vec2 q=p*.00021;
      float ridge = .64*noise(q)+.28*noise(q*3.1)+.12*noise(q*8.2)+.055*noise(q*19.5);
      float mountain = (ridge-.36)*min(2900.,d*.53);
      return (mountain+(noise(p*.032)-.4)*min(6.,d*.09))*smoothstep(7.,80.,d);
    }
  `
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 420, 230), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: weather + relief + `
      varying vec3 world;
      void main() {
        vec2 p = vec2(position.x,-position.y);
        float scale = min(68000., 1000.+height*5.);
        p *= vec2(90.,38.) + scale * pow(abs(p),vec2(3.4));
        p.x += cameraPosition.x;
        world = vec3(p.x, elevation(p), p.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }`,
    fragmentShader: weather + `
      varying vec3 world;
      void main() {
        vec2 p=world.xz;
        vec3 v=world-cameraPosition;
        float d=length(v);
        vec2 q=p*vec2(1.,-1.);
        // Three scales of weathered grass and folds in the land.
        vec3 soil=texture2D(meadow,q/vec2(85.,36.)).rgb;
        vec3 scrub=texture2D(meadow,q/vec2(640.,274.)).rgb;
        vec3 moor=texture2D(meadow,q/vec2(9900.,4200.)).rgb;
        vec3 field=soil*.65+scrub*.35;
        field=mix(field,moor,.25+.47*smoothstep(120.,2400.,d));
        vec3 n=normalize(cross(dFdx(world),dFdy(world)));
        n=normalize(mix(n,vec3(0.,1.,0.),.88*smoothstep(110.,600.,height)));
        float sun=max(0.,dot(n,normalize(vec3(-.7,.33,-1.9))));

        vec3 c=field*(.5+2.7*sun);

        // A pale road edge, two worn tyre runs and a grazing specular on the tar.
        float dist=abs(p.y);
        float pixel=max(.01,fwidth(dist));
        float tar=1.-smoothstep(3.45-pixel,3.55+pixel,dist+.08*noise(p*4.));
        float sunlit=pow(max(0.,dot(normalize(v),normalize(vec3(-.7,-1.,-3.8)))),9.);
        vec3 asphalt=vec3(.051,.038,.029)*(.54+noise(p*34.)*.63+.3*noise(p*.4));
        asphalt+=vec3(.42,.25,.12)*sunlit*(.35+.65*noise(p*vec2(18.,84.)));
        asphalt+=.037*exp(-4.*abs(dist-1.6));
        asphalt+=.28*(1.-smoothstep(.036,.066+pixel,abs(dist-3.19)))*min(1.,.1/pixel);
        c=mix(c,asphalt,tar);
        vec3 air=mix(horizon(normalize(v)),vec3(.48,.43,.37),smoothstep(1.,15.,height));
        float fog=1.-exp(-d/(108.+height*3.9));
        c=mix(c,air,fog*fog);
        // At altitude show the last warm light on the hills through cloud shadow.
        float cloud=noise(q*.00037+vec2(clock*.009,0.))+.36*noise(q*.0012);
        c=mix(c, mix(vec3(.008,.022,.033),c*vec3(.62,.82,.96),.42+.44*cloud),
              smoothstep(36.,2800.,height));
        // Register the summit texture to the valley floor, not to the camera.
        vec3 peaks=texture2D(ranges,(q+vec2(20000.,0.))/vec2(46800.,19900.)+.5).rgb;
        float detail=clamp(.54+3.6*field.r,.61,1.6);
        c=mix(c,peaks*mix(detail,1.,smoothstep(4400.,30000.,height)),smoothstep(400.,9500.,height));
        // The same valley by moonlight, wide enough for a second line.
        vec3 night = texture2D(ranges,q/vec2(94800.,40300.)+.5).rgb;
        night = mix(night,field*.3,(1.-smoothstep(800.,3200.,height))*.68);
        night = vec3(.12,.34,.64)*dot(night,vec3(.23,.68,.09))+.32*night;
        c=mix(c,night*vec3(.51,.62,.8),future);
        gl_FragColor=vec4(max(c,vec3(.001)),1.);
      }`
  }))
  ground.frustumCulled = false
  scene.add(ground)

  // Backlit seed heads along the verges. Each blade bends from a fixed root.
  const blades = new THREE.InstancedBufferGeometry()
  blades.setAttribute('position', new THREE.Float32BufferAttribute([
    -1,0,0, 1,0,0, -.65,.6,0, -.65,.6,0, 1,0,0, .65,.6,0, -.65,.6,0, .65,.6,0, 0,1,0
  ],3))
  let seed = 848
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const roots = []
  for (let i=0; i<95000; i++) {
    roots.push(-56 + 70*random(), (3.57+14*random()**2)*(random()>.41?-1:1), random(), random())
  }
  blades.setAttribute('root', new THREE.InstancedBufferAttribute(new Float32Array(roots),4))
  const grass = new THREE.Mesh(blades,new THREE.ShaderMaterial({
    uniforms, side:THREE.DoubleSide,
    vertexShader: `
      attribute vec4 root;
      varying vec3 col;
      uniform float clock;
      void main(){
        float h=position.y;
        float gust=.17*sin(root.x*.84+root.y*.26-clock*1.7);
        float m=(.05+.35*root.w*root.w)*smoothstep(3.57,4.25,abs(root.y));
        vec3 p=vec3(root.x,0.,root.y);
        p.x+=position.x*.009+h*h*m*(gust+root.z-.28);
        p.y+=m*h;
        col=vec3(.51,.278,.079)*(.023+root.z*.17+.84*h*h*root.w);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 col; void main(){gl_FragColor=vec4(col,1.);}`
  }))
  grass.frustumCulled = false
  scene.add(grass)

  // Keep exactly one sample per generation as the people become subpixel.
  const dots = new THREE.BufferGeometry()
  const positions = new Float32Array(80000*3)
  for (let i=0; i<40000; i++) {
    positions[3*i]=-i
    positions[3*i+1]=1.1+.5*random()
    positions[3*(i+40000)]=i+1
    positions[3*(i+40000)+1]=positions[3*i+1]
  }
  dots.setAttribute('position',new THREE.BufferAttribute(positions,3))
  const lights = new THREE.Points(dots,new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float height, span;
      varying vec3 light;
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        float ppm=1522./gl_Position.w;
        gl_PointSize=clamp(ppm*.88,5.,13.);
        float power=min(.72,ppm*.67)*smoothstep(70.,235.,height);
        // The future contracts to a thousand lights. The past stays fixed.
        light=power*(position.x>0.?vec3(.37,.81,1.):vec3(1.,.49,.14));
        float end=position.x>0. ? span : -39999.;
        float edge=abs(position.x-end)*ppm;
        float hot=exp(-edge/3.)+exp(-abs(position.x)*ppm/3.);
        gl_PointSize+=hot*27.;
        light*=1.+hot*1.4;
      }`,
    fragmentShader:`
      varying vec3 light;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        gl_FragColor=vec4(light*exp(-dot(q,q)*5.),1.);
      }`
  }))
  scene.add(lights)

  function update(u, t, name) {
    // Revisit the entire span on the way back, from the high plateau
    // of the crane move down to the individual shadows on the road.
    if (name==='descent') u=.81*(1-u)
    const long=name!=='forty'
    const future=name==='return'
    const span=40000-Math.round(39000*smoothstep(u,.16,.59))
    uniforms.future.value=future?1:0
    uniforms.span.value=span
    dots.setDrawRange(0,future?40000+span:40000)
    const ease = smoothstep(u,0,long ? .81 : 1)
    let x,y,z,aim
    const pose = direction.crane?.(u, name)
    if (pose) {
      [x,y,z,aim] = pose
    } else if (future) {
      const dive=smoothstep(u,.62,1)
      y=71200*Math.pow(.0135,dive)
      z=y*.04
      x=aim=500*dive
    } else if (long) {
      // Crane straight up, keeping the present at the right of the frame.
      y=65*Math.pow(560,.994*ease+.006*u)
      x=-.55*y
      z=y*(.76*(1-ease)+.02)
      aim=x-14*(1-ease)
    } else {
      const travel=.32*u+.68*ease
      // Track the first few links at shoulder height before lifting away.
      y=1.47+42*travel*travel
      z=6.4+16*Math.sin(Math.PI*travel)+2*travel**3
      aim=lerp(-9.6,-19.5,travel)
      x=aim+8*(1-ease)
    }
    camera.position.set(x,y,z)
    camera.near=Math.max(.2,y*.025)
    camera.far=3600+y*6
    camera.updateProjectionMatrix()
    camera.lookAt(aim, pose?.[4] ?? (long ? 0 : .98), pose?.[5] ?? (long ? 0 : 2.6*ease))
    dome.position.copy(camera.position)
    dome.scale.setScalar(camera.far*.86)
    family.update(t,-39,long?0:1)
    crowd.update(t,-359,long?1-smoothstep(y,130,270):0)
    lights.visible=long
    grass.visible=!long
    uniforms.clock.value=t
    uniforms.height.value=y
  }
  return {scene,camera,update}
}
