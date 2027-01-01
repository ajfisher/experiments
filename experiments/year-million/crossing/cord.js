// A macro insert. The last turn of the necklace straightens into the road.
// Lay three plies around the core, spinning the individual fibres the other
// way. Everything here, including the stray hairs, is in millimetres.
function makeCord(THREE) {
  const scene=new THREE.Scene()
  const camera=new THREE.PerspectiveCamera(19,film.width/film.height,.2,1300)
  const xyz=[], tangent=[], tint=[], indices=[]
  let seed=1985
  const random=()=>(seed=seed*16807%2147483647)/2147483647
  const {sin,cos,PI,pow}=Math
  const turn=2*PI
  function strand(start,end,ply,rad,angle,r,fuzz) {
    const k=xyz.length/3
    const n=Math.ceil((end-start)*20)
    const base=.46+.76*random()
    const phase=random()*turn, freq=4+3*random()
    const twist=1.68+.16*random()
    for(let j=0;j<=n;j++) {
      const s=j/n
      const x=start+s*(end-start)
      const a=ply*turn/3+x*1.075+.036*sin(2.6*x)
      const b=angle-x*twist+.15*sin(3*x+phase)
      const q=rad*(1+.07*sin(x*freq+phase))+(fuzz ? .22*pw(s) : 0)
      const y=.293*cos(a)+q*cos(b)
      const z=.293*sin(a)+q*sin(b)
      const w=r*(1+.11*sin(x*15+phase))*(fuzz?pw(s):1)
      const shade=base*(.91+.09*sin(13*x+phase))*(.15+.85*ease((Math.hypot(y,z)-.26)/.28))
      for(const side of [-1,1]) {
        xyz.push(x,y+side*w,z)
        tangent.push(-.315*sin(a)+q*twist*sin(b),.315*cos(a)-q*twist*cos(b))
        tint.push(shade,side)
      }
      const v=k+j*2
      if(j) indices.push(v-2,v-1,v,v,v-1,v+1)
    }
  }
  function pw(u){return pow(Math.max(0,sin(PI*u)),.82)}
  for(let i=0;i<3;i++) {
    for(let j=0;j<42;j++)
      strand(-29,29,i,.249*Math.sqrt(j/42),j*2.39996,.034+random()*.018,false)
    for(let j=0;j<450;j++){
      const x=40*random()-20
      strand(x,x+.36+random()*2.6,i,.23,random()*turn,.003+.007*random(),true)
    }
  }
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3))
  g.setAttribute('slope',new THREE.Float32BufferAttribute(tangent,2))
  g.setAttribute('tone',new THREE.Float32BufferAttribute(tint,2))
  g.setIndex(indices)
  const time={value:0}
  const rope=new THREE.Mesh(g,new THREE.ShaderMaterial({
    uniforms:{time},side:THREE.DoubleSide,
    vertexShader:`
      attribute vec2 slope,tone;
      varying vec3 colour;
      varying float edge;
      uniform float time;
      void main() {
        vec3 p=position;
        float x=p.x;
        float pulse=sin(x*.52+time*5.)*exp(-.03*x*x);
        p.y+=.19*(1.-time)*pulse;
        vec3 T=normalize(vec3(1.,slope));
        vec3 L=normalize(vec3(.24,.86,-.41));
        vec3 H=normalize(L+normalize(cameraPosition-p));
        vec3 N=normalize(vec3(0.,p.yz));
        float key=.14+.87*max(dot(N,L),0.);
        float shine=pow(max(0.,1.-pow(abs(dot(T,H)),2.)),23.);
        float scatter=pow(abs(N.y),4.)*max(0.,N.y);
        vec3 gold=mix(vec3(.45,.182,.061),vec3(1.,.56,.20),key*.6);
        colour=tone.x*gold*(key+.81*shine+1.75*scatter);
        edge=tone.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 colour;
      varying float edge;
      void main(){
        gl_FragColor=vec4(colour*(.98-.62*edge*edge),1.);
      }`
  }))
  scene.add(rope)
  const background=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms:{time},depthWrite:false,
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,.999,1.);}`,
    fragmentShader:`varying vec2 st;
      uniform float time;
      void main(){
        vec3 c=vec3(.008,.014,.019)*(.3+st.y);
        for(int i=0;i<11;i++){
          float k=float(i);
          vec2 q=st-vec2(.32+.29*sin(k*9.)+.19*time,.88+.23*cos(k*4.1));
          float d=length(q*vec2(2.35,1.));
          c+=vec3(1.,.46,.118)*(.073*exp(-6.*d)+.23*exp(-23.*d));
        }
        gl_FragColor=vec4(c*(1.-.68*time),1.);
      }`
  }))
  background.frustumCulled=false
  background.renderOrder=-3
  scene.add(background)
  function update(u,lens) {
    time.value=u
    const travel=ease(u)
    const distance=5.6*10.8**(ease(u/.88)**2)
    const x=2.8-5*travel
    const aperture=.48*(1-travel)
    const ray=lens*2.4
    camera.position.set(x+aperture*Math.cos(ray),aperture*Math.sin(ray),distance)
    camera.lookAt(x,0,.41)
    camera.rotateZ(-.478*(1-ease(u/.736)))
    rope.position.y=.037*distance*ease(u/.755)
    rope.rotation.x=.83*travel
  }
  return {scene,camera,update}
}
