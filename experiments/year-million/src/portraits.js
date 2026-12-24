// Filmed tableaux. Keep faces, anatomy and architecture intact. Light and
// weather move independently of the plate on the far side of a volume of air.
function makePortraits(THREE, images) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(32,film.width/film.height,.05,16)
  // Angles of view given as ratios. The last pair is the optical centre.
  const setups = {
    clasp:       [1.35,1.013,.52,.48],
    century:     [1.12,1.012,.51,.51],
    river:       [1.22,1.013,.72,.3],
    clay:        [1.035,1.28,.48,.62],
    ochre:       [1.19,1.012,.55,.42],
    ice:         [1.24,1.013,.76,.58],
    ancestor:    [1.015,1.18,.54,.4],
    palm:        [1.13,1.005,.19,.52],
    city:        [1.21,1.012,.22,.83],
    orbit:       [1.008,1.35,.89,.36],
    descendants: [1.27,1.004,.56,.39],
    echo:        [1.12,1.15,.54,.4],
    newborn:     [1.012,1.17,.52,.44],
    shell:       [1.008,1.185,.51,.65]
  }
  const uniforms = {
    plate:{value:null}, id:{value:0}, u:{value:0}, t:{value:0}, exposure:{value:1}
  }
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D plate;
      uniform float t,u,exposure;
      uniform int id;
      varying vec2 st;
      float hash(vec2 p) {
        vec3 s=fract(p.xyx*vec3(.1031,.103,.0973));
        s+=dot(s,s.yzx+33.33);
        return fract((s.x+s.y)*s.z);
      }
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      float turbulence(vec2 p) {
        return .54*noise(p)+.26*noise(p*2.2)+.13*noise(p*4.7)+.07*noise(p*9.9);
      }
      float pool(vec2 p,vec2 c,vec2 r) {
        vec2 q=(p-c)/r;
        return exp(-dot(q,q));
      }
      void main(){
        vec2 p=vec2(st.x,1.-st.y);
        float defocus=id==0 ? 3.5*(1.-smoothstep(.04,.32,u)) : 0.;
        if(id==3) defocus=1.9*(1.-smoothstep(.0,.29,u));
        vec3 c=textureLod(plate,st,defocus).rgb;
        vec3 gold=vec3(1.,.52,.16);
        if(id==0 || id==1 || id==7 || id==12){
          float shafts=turbulence(vec2(p.x*2.+p.y*.61-t*.16,p.y*.74+t*.05));
          c*=.68+shafts*.65;
          if(id==1) {
            float mist=turbulence(p*vec2(12.,6.)-vec2(t*.36,0.));
            c+=vec3(1.,.72,.48)*mist*.39*pool(p,vec2(.23,.52),vec2(.36,.078))*smoothstep(.07,.2,c.r);
          } else {
            c+=.17*gold*pool(p,vec2(.77-u*.4,.03),vec2(.26,.27))*shafts;
          }
        } else if(id==2 || id==8) {
          // Moving glints only on the bright channel of water, plus steam.
          float river=id==2 ? pool(p,vec2(.85,.73),vec2(.087,.41)) :
                              pool(p,vec2(.76,.68),vec2(.094,.42));
          float light=noise(p*vec2(109.,401.)+vec2(t*.85,-t*2.3));
          c+=vec3(1.,.89,.69)*river*smoothstep(.26,.68,c.r)*light*light*1.8;
          vec2 a=id==2?vec2(.3,.39):vec2(.61,.24);
          float haze=turbulence(p*vec2(12.,8.)+vec2(.33*t,.83*t));
          c+=vec3(.19,.14,.105)*pool(p,a,vec2(.11,.28))*haze*haze;
        } else if(id==3) {
          float light=smoothstep(.02,.44,p.x+.2*p.y-u*.49);
          c*=.43+.69*light;
        } else if(id==4 || id==6 || id==11) {
          float flutter=noise(vec2(t*7.,1.))+.38*noise(vec2(t*15.,6.));
          vec2 fire=id==4?vec2(.29+.51*u,.41+.36*u):vec2(.56+.077*sin(t*2.),.73);
          float warm=pool(p,fire,vec2(.4,.63));
          c*=.33+(.83+.44*flutter)*warm;
          c+=gold*warm*flutter*.013;
        } else if(id==5) {
          float spindrift=turbulence(p*vec2(6.,23.)+vec2(-t*1.5,t*.14));
          c+=vec3(.5,.53,.57)*spindrift*spindrift*pool(p,vec2(.37,.75),vec2(.93,.07));
        } else if(id==9){
          float glint=pool(p,vec2(.2+u*.8,.26+.36*pow(abs(p.x-.4),2.)),vec2(.05,.27));
          c+=c*gold*glint*1.5;
          c+=vec3(.51,.7,.85)*pool(p,vec2(.05+.49*u,.45),vec2(.24,.035))*.055;
        } else if(id==13) {
          // Light from the sea plays across the two hands. The bright
          // reflections fall out of focus behind the narrow plane of the cord.
          float surf=turbulence(vec2(p.x*4.-t*.64,p.y*16.+t*.23));
          float sea=pool(p,vec2(.447,.102),vec2(.108,.19));
          c*=.82+.32*surf+sea*(.37*sin(t*3.1+p.y*38.)+.4);
          float sheen=pool(p,vec2(.35+.29*u,.51),vec2(.055,.26));
          c+=gold*.31*sheen*smoothstep(.2,.65,c.r);
        } else if(id==10) {
          // One slow pulse passes from parent to child. A second answers it.
          float phase=smoothstep(.11,.48,u)-smoothstep(.57,.93,u);
          float front=.438+.246*phase;
          float pulse=exp(-pow(abs(p.x-front)*31.,2.));
          float contact=pool(p,vec2(front,.385+.52*(front-.57)),vec2(.085,.128));
          float tissue=turbulence(16.*p+vec2(t*.18,.23*t));
          c*=.78+.62*tissue;
          c+=vec3(.41,.69,.77)*tissue*pulse*.43*pool(p,vec2(.555,.4),vec2(.11,.16));
          c+=gold*2.7*contact*pulse*smoothstep(.08,.43,c.r);
          c+=gold*pow(tissue,2.)*smoothstep(.22,.53,c.r)*(.55+.45*cos(8.*u-13.*p.x));
        }
        gl_FragColor=vec4(c*exposure,1.);
      }`
  }))
  scene.add(plane)

  // Independent layers of windblown snow, airborne dust, sparks and plankton.
  const geom=new THREE.BufferGeometry()
  const seeds=new Float32Array(2200*3)
  let seed=12673
  for(let i=0;i<seeds.length;i++) seeds[i]=(seed=seed*16807%2147483647)/2147483647
  geom.setAttribute('position',new THREE.Float32BufferAttribute(seeds,3))
  const air=new THREE.Points(geom,new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float t;
      uniform int id;
      varying vec3 tint;
      varying float blur;
      void main() {
        vec3 p=position;
        float s=p.z;
        float a=6.28*p.x;
        float wind=.033;
        float rise=.024;
        float gain=.17;
        tint=vec3(1.,.63,.23);
        if(id==5) {wind=.89; rise=-.34; tint=vec3(.8,.9,1.);gain=.42;}
        if(id==6 || id==11){wind=.06; rise=.52;gain=1.35;}
        if(id==10){wind=-.06; rise=.045; tint=vec3(.38,.77,.93);gain=.45;}
        p.z=.8+s*8.5;
        p.xy=fract(p.xy+vec2(wind,rise)*t*(.1+s*.08)+.015*vec2(sin(a+t),cos(a*8.+t*.8)));
        p.xy=(p.xy-.5)*p.z*vec2(1.97,.88);
        vec4 mv=modelViewMatrix*vec4(p.xy,10.-p.z,1.);
        gl_Position=projectionMatrix*mv;
        blur=abs(mv.z+8.)/max(.2,-mv.z);
        float diameter=1.5+2.*fract(17.*s);
        gl_PointSize=min(98.,diameter+5.*blur);
        tint*=gain*pow(diameter/gl_PointSize,1.3)*(.45+.55*pow(abs(sin(a*7.+t*.84)),2.));
      }`,
    fragmentShader:`
      varying vec3 tint;
      varying float blur;
      void main() {
        vec2 q=gl_PointCoord*2.-1.;
        float r=dot(q,q);
        gl_FragColor=vec4(tint*mix(exp(-3.*r),.66*(1.-smoothstep(.54,.91,r)),min(1.,blur)),1.);
      }`
  }))
  air.frustumCulled=false
  scene.add(air)
  // A flock crosses the two waterfronts in opposite directions. The small
  // offset between inner wing and tip lets each wing flex on the downstroke.
  const birds=new THREE.Group()
  const charcoal=new THREE.MeshBasicMaterial({color:0x31292a,side:THREE.DoubleSide})
  const body=new THREE.SphereGeometry(1,8,5)
  const wing=new THREE.BufferGeometry()
  wing.setAttribute('position',new THREE.Float32BufferAttribute([
    -.19,0,0, .22,0,0, -.13,.018,.49, .22,0,0, .145,.078,.44, -.13,.018,.49,
    -.13,.018,.49, .145,.078,.44, -.16,.02,1
  ],3))
  for(let i=0;i<24;i++){
    const bird=new THREE.Group()
    const core=new THREE.Mesh(body,charcoal)
    core.scale.set(.34,.084,.092)
    bird.add(core)
    for(const sign of [-1,1]){
      const w=new THREE.Mesh(wing,charcoal)
      w.scale.z=sign
      bird.add(w)
    }
    bird.scale.setScalar(.024+.037*seeds[i])
    birds.add(bird)
  }
  scene.add(birds)
  function flight(u,t,reverse){
    birds.children.forEach((bird,i)=>{
      const k=i*3
      const x=.14+.66*u+seeds[k]*.24
      const y=.755+.12*seeds[k+1]+.052*Math.sin(4*u+seeds[k]*5)
      bird.position.set((reverse?x-.5:.5-x)*view*camera.aspect,(y-.5)*view,.25+seeds[k+2])
      bird.rotation.set(.43,reverse?-.69:2.45,.24*Math.cos(u*7+i))
      const beat=Math.sin((15+3*seeds[k+1])*t+i)
      const angle=.26+.77*beat*THREE.MathUtils.smoothstep(Math.sin(i+4*u),-.95,.18)
      bird.children[1].rotation.x=angle
      bird.children[2].rotation.x=-angle
    })
  }
  const view=20*Math.tan(camera.fov*Math.PI/360)
  function update(name,u,t) {
    const [from,to,x,y]=setups[name]
    const id=Object.keys(setups).indexOf(name)
    const plate=images[name==='echo'?'ancestor':name]
    const aspect=plate.image.width/plate.image.height
    const zoom=THREE.MathUtils.lerp(from,to,.68*u+.32*u*u*(3-2*u))
    const dist=10/zoom
    const h=view*Math.max(1,camera.aspect/aspect)
    plane.scale.set(h*aspect,h,1)
    camera.position.set((x-.5)*(h*aspect-view*camera.aspect/zoom),(.5-y)*(h-view/zoom),dist)
    birds.visible=name==='city' || name==='river'
    if (birds.visible) flight(u,t,name==='city')
    uniforms.plate.value=plate
    uniforms.id.value=id
    uniforms.u.value=u
    uniforms.t.value=t
    uniforms.exposure.value=name==='palm'?1.18:1
    geom.setDrawRange(0,[110,260,110,90,220,2200,105,85,110,0,1750,65,90,55][id])
  }
  return {scene,camera,update}
}
