// A procession in shallow relief. The camera rides a rail in front of it.
// A unit here is one registration pixel, with a 160-unit pitch per person.
function makeTravelling(THREE, images, {gesture = '', join = ''} = {}) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(17, film.width / film.height, 5, 6000)
  const { lerp, smoothstep, degToRad } = THREE.MathUtils
  const { exp, sin, cos, floor } = Math
  const clock = { value: 0 }, focus = { value: 0 }, place = { value: 0 }
  const snow = { value: 0 }, water = { value: 0 }
  const left = { value: null }, right = { value: null }
  const weather = { clock, snow, water, place }
  const zoneOf = name => cast.findIndex(row => row[0] === name).toFixed(1)
  const light = `
    uniform float clock, snow, water, place;
    vec3 airColour(){
      return mix(mix(vec3(1.,.59,.27),vec3(.64,.81,1.),snow),vec3(.29,.67,.93),water);
    }
    // Shadows of high clouds, then refracted light below the surface.
    float waves(vec2 p) {
      float a=p.x*.017+p.y*.024;
      float b=p.y*.073-p.x*.03;
      return sin(a+clock*1.3+sin(b+clock*.62))*.5+.5;
    }
    float beam(vec2 p) {
      float e=.009*p.x+.004*p.y+.59*clock;
      return .5+.28*sin(e)+.22*sin(2.54*e+.87*clock);
    }`

  // Two successive settings are visible through the people. A long lens
  // keeps their relative motion small. Keep the occupied banks of the canals
  // and the line on the glacier below the sight line.
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { ...weather, left, right, offset: { value:new THREE.Vector2() } },
    depthTest:false, depthWrite:false,
    vertexShader:`varying vec2 st;
      void main(){ st=uv; gl_Position=vec4(position.xy, .999, 1.); }`,
    fragmentShader: light + `
      varying vec2 st;
      uniform sampler2D left,right;
      uniform vec2 offset;
      vec3 distanceView(sampler2D plate, vec2 p, float zone) {
        float city = float(zone==${zoneOf('silk')} || zone==${zoneOf('tide')});
        float high = float(zone==${zoneOf('winter')});
        vec2 frame=mix(vec2(.78,.77),vec2(.54,.53),high);
        vec2 centre=vec2(.5+.12*city,.54+.17*high);
        vec2 uv=centre+(p-.5)*frame+offset;
        vec3 c=textureLod(plate,uv,3.45).rgb;
        float cold=smoothstep(${zoneOf('tide')},${zoneOf('pelagic')},zone);
        float sun=exp(-3.1*length((p-vec2(.11,.88))*vec2(1.,.77)));
        c=mix(c,c*vec3(.38,.76,1.),cold*.47);
        c=mix(c,c*vec3(.5,.91,1.19)+vec3(.044,.095,.15),snow*.74);
        return c*(1.03+sun)+airColour()*(.009+.22*sun)*(1.-.88*cold);
      }
      void main(){
        float zone=clamp(place/3.+${presentIndex}.,0.,${cast.length-1}.);
        float k=smoothstep(.11,.89,fract(zone));
        vec3 c=mix(distanceView(left,st,floor(zone)),distanceView(right,st,floor(zone)+1.),k);
        gl_FragColor=vec4(c,1.);
      }`
  }))
  backdrop.renderOrder=-1
  backdrop.frustumCulled=false
  scene.add(backdrop)

  // Model a convex mantle and head around the measured eyes. A separate
  // depth profile carries the knuckles forward. At every meeting point the
  // depth, velocity and projected scale agree, even between photographs.
  // Offsets to the space between sleeves, measured a forearm and a
  // shoulder above each clasp. They keep the next person's costume out
  // of the negative space between two arms.
  const hems = {
    coast: [0,-5,4,11], winter: [7,4,16,15],
    harvest: [7,11,4,8], reed: [8,1,-4,-4], silk: [8,10,13,17],
    mill: [6,7,0,0], today: [0,-1,9,11], tide: [15,17,12,7],
    orbitals: [0,0,0,0], pelagic: [-12,-14,-4,-9], kin: [0,0,0,0]
  }
  function sculpture(index) {
    const [name,, a, b, eyes] = cast[index]
    const centre = (index - presentIndex) * 480
    const first = centre - 240
    const geo = new THREE.PlaneGeometry(1, 1, 216, 112)
    const pos = geo.attributes.position, tex = geo.attributes.uv
    const weights = []
    const bell = (x,y) => exp(-x*x-y*y)
    for (let i=0; i<pos.count; i++) {
      const u = tex.getX(i), v = tex.getY(i)
      const x = 800*u, y = 315*(1-v)
      const q = (x-a[0])/(b[0]-a[0])
      const side = Math.min(q,1-q)
      const joint = lerp(a[1],b[1],q)
      const h = joint-y
      const along = first+480*q
      let z = 0, breath = 0, phase = 0
      for (const [j, [ex,ey]] of eyes.entries()) {
        const dx = x-ex
        const dy = y-ey
        const front = sin((centre/160+j)*13.82)
        const chest = bell(dx/67,(dy-147)/130)
        const head = bell(dx/48,dy/65)
        const nose = bell(dx/20,(dy-13)/19)
        z += 32*chest + 29*head + 4*nose + 11*front*(chest+head)
        const lift = head+.68*chest
        breath += lift
        // Anchor the phase to the woman in the present so that adding or
        // removing a group at the far end leaves everyone else's breath alone.
        phase += lift*(j*2+8.4+(index-presentIndex)*1.2)
      }
      const wrist = bell(80*sin(3*Math.PI*q)/39,h/48)
      const anchored = smoothstep(side,0,.12)
      z = z*anchored + 38*wrist
      weights.push(breath*anchored, phase/Math.max(.001,breath), wrist)
      pos.setXYZ(i,along,h,z)
    }
    geo.setAttribute('body',new THREE.Float32BufferAttribute(weights,3))
    geo.computeVertexNormals()
    const uniforms = { ...weather, focus, tint:{value:images[name]}, centre:{value:centre},
      seams:{value:new THREE.Vector4(...hems[name])},
      ends:{value:new THREE.Vector2(index===0 ? 160 : 0,index===cast.length-1 ? 160 : 0)} }
    const mesh = new THREE.Mesh(geo,new THREE.ShaderMaterial({
      uniforms, transparent:true, depthWrite:false,
      vertexShader:`
        varying vec2 st;
        varying vec3 world, n;
        varying float distanceToLens;
        attribute vec3 body;
        uniform float clock;
        void main() {
          st=uv;
          world=position;
          float breath=sin(clock*1.69+body.y);
          world.y+=body.x*1.09*breath+body.z*.79*sin(clock*1.45+world.x*.01);
          world.z+=body.x*1.38*breath;
          ${gesture}
          n=normal;
          vec4 eye=viewMatrix*vec4(world,1.);
          distanceToLens=-eye.z;
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader: light + `
        varying vec2 st;
        varying vec3 world, n;
        varying float distanceToLens;
        uniform float focus, centre;
        uniform vec4 seams;
        uniform vec2 ends;
        uniform sampler2D tint;
        // Filaments follow the last pair of sleeves. Signed arc distance
        // takes one pulse down to the knuckles and up the next arm.
        vec3 exchange(vec2 p){
          vec2 q=p-vec2(2000.,2.);
          float s=sign(q.x)*(q.y+abs(q.x)*.44);
          float front=mix(-146.,91.,smoothstep(145.36,148.,clock));
          float r=abs(q.x)-(.282*q.y+6.);
          float pool=exp(-.003*dot(q,q));
          float pulse=exp(-.0026*(s-front)*(s-front));
          float light=0.;
          for(int i=0;i<12;i++){
            float f=float(i);
            float d=r-5.6*sin(f*8.37+.08*s+sin(.05*s+clock+f))
                     -2.7*cos(.24*s+f+clock*.63);
            light+=exp(-13.*d*d)*(.34+.66*pow(abs(cos(1.26*f+1.39*s)),5.));
          }
          float join=exp(-.002*front*front);
          vec3 hue=mix(vec3(1.,.52,.18),vec3(.37,.74,1.),smoothstep(-13.,16.,q.x));
          return smoothstep(144.,146.,clock)*hue*
                 ((1.-pool)*(.09+pulse)*(light+.21*exp(-.012*r*r))+
                   pool*(.035+join*.41+.31*light));
        }
        void main() {
          float edge=world.x-centre;
          // Overlap by a few pixels at the palms. Keep the light between
          // necks and shoulders completely transparent.
          float h=world.y;
          float band=mix(6.,1.5,smoothstep(10.,50.,h));
          vec2 margins=mix(seams.xz,seams.yw,smoothstep(70.,112.,h))*smoothstep(10.,67.,h);
          float l=edge+240.-margins.x+ends.x;
          float r=edge-240.-margins.y-ends.y;
          ${join}
          float feather=smoothstep(-band,band,l)*(1.-smoothstep(0.,band,r));
          if(feather<=0.) discard;
          float blur=min(3.5,log2(1.+max(0.,abs(1.-focus/distanceToLens)-.025)*12.));
          vec4 photo=textureLod(tint,st,blur);
          float mask=smoothstep(.042,.88,photo.a);
          if(mask<=.002) discard;
          vec3 c=photo.rgb;
          float cold=smoothstep(3.,9.,place);
          vec3 key=mix(vec3(1.12,.99,.89),vec3(.74,.98,1.11),cold);
          key=mix(key,vec3(.84,.98,1.06),.7*snow);
          float daylight=beam(world.xy);
          float graze=dot(normalize(n),normalize(vec3(-.85,.52,.43)));
          float light=.49+.51*graze+.48*daylight;
          light*=mix(1.,.72+.56*waves(world.xy),water);
          // Hold detail in pale tunics against deep water.
          float veil=1.-smoothstep(85.,211.,world.y);
          c=c*key*light*(1.-.12*veil);
          c+=vec3(.002,.004,.008)+airColour()*(1.-mask)*.095;
          c+=water*airColour()*.026*pow(waves(world.xy),4.);
          float shimmer=exp(-abs(world.x-place*160.+45.)*.012);
          c+=vec3(1.,.65,.25)*shimmer*water*smoothstep(.26,.57,c.r)*.38;
          if(clock>144. && abs(world.x-2000.)<95.) c+=exchange(world.xy);
          gl_FragColor=vec4(c,mask*feather);
        }`
    }))
    mesh.renderOrder=index+1
    scene.add(mesh)
    return mesh
  }
  const rows = cast.map((_,i)=>sculpture(i))
  // Windblown flecks on the near side of the line. Depth controls both
  // parallax and the size of the circle of confusion.
  const flecks = new THREE.BufferGeometry()
  const seeds = new Float32Array(4800*3)
  let seed=1756
  for(let i=0;i<seeds.length;i++) seeds[i]=(seed=seed*16807%2147483647)/2147483647
  flecks.setAttribute('position',new THREE.Float32BufferAttribute(seeds,3))
  const motes = new THREE.Points(flecks,new THREE.ShaderMaterial({
    uniforms: { ...weather, focus }, transparent:true, depthWrite:false,
    blending:THREE.AdditiveBlending,
    vertexShader:light+`
      uniform float focus;
      varying vec3 energy;
      varying float haze;
      void main(){
        vec3 p=position;
        float w=sin(6.28*p.x+clock*.74);
        float x=p.x*1410.+clock*(14.+snow*93.-24.*water)+12.*w;
        x=mod(x-cameraPosition.x+705.,1410.)+cameraPosition.x-705.;
        float y=mod(p.y*540.+clock*(8.+9.*water-snow*66.)+13.*sin(5.*p.x+clock),540.)-106.;
        vec4 eye=viewMatrix*vec4(x,y,75.+720.*p.z*p.z,1.);
        gl_Position=projectionMatrix*eye;
        float d=max(10.,-eye.z);
        float size=(1.6+3.9*fract(p.z*114.))*(1.+.72*snow);
        float blur=42.*abs(1.-focus/d);
        gl_PointSize=min(115.,size+blur);
        haze=clamp(blur*.12,0.,1.);
        float fade=smoothstep(55.,255.,d)*(1.-smoothstep(.38,.5,abs(p.y-.5)));
        float fleck=mix(.29,.84,max(snow,water*.55));
        energy=airColour()*fade*fleck*(.27+.73*w*w)*pow(size/gl_PointSize,1.42);
      }`,
    fragmentShader:`
      varying vec3 energy;
      varying float haze;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float r=dot(q,q);
        gl_FragColor=vec4(energy*mix(exp(-3.6*r),.43*(1.-smoothstep(.55,.91,r)),haze),1.);
      }`
  }))
  motes.renderOrder=cast.length+1
  motes.frustumCulled=false
  scene.add(motes)

  function update(u,t,name) {
    const [x,y,height,angle] = carriage(name,u)
    const yaw = degToRad(angle)
    const distance = height/(2*Math.tan(degToRad(camera.fov)*.5))
    const aim = x*160
    camera.position.set(aim-distance*sin(yaw),y+6*sin(.51*t),distance*cos(yaw)+29)
    camera.lookAt(aim,y,29)
    focus.value=distance
    place.value=x
    clock.value=t
    water.value=smoothstep(x,6.8,10.5)
    snow.value=1-smoothstep(Math.abs(x+15),.5,2.9)
    const zone=Math.max(0,Math.min(cast.length-1,presentIndex+x/3))
    const i=floor(zone)
    left.value=images[cast[i][1]]
    right.value=images[cast[Math.min(i+1,cast.length-1)][1]]
    backdrop.material.uniforms.offset.value.set(.061*sin(x*.43)+yaw*.17,.026*(y-126)/75)
    rows.forEach((mesh,k)=>{ mesh.visible=Math.abs(k-zone)<1.8 })
  }
  return { scene, camera, update }
}
