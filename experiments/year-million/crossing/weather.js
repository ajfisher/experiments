// Cross two altitudes of broken cloud. Leave the saddle in the middle
// clear for the line. The drift and the lighting live in valley coordinates.
function makeWeather(THREE,scene){
  const seconds={value:0}
  const deck=new THREE.Group()
  const geometry=new THREE.PlaneGeometry(1,1)
  for(const [level,span,scale] of [[540,30000,380],[2600,53000,1310]]){
    const haze=new THREE.Mesh(geometry,new THREE.ShaderMaterial({
      transparent:true, depthWrite:false,
      uniforms:{seconds,scale:{value:scale}},
      vertexShader:`
        varying vec3 world;
        void main(){
          world=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }`,
      fragmentShader:`
        uniform float seconds,scale;
        varying vec3 world;
        float rand(vec2 p){
          vec3 k=fract(p.xyx*.1031);
          k+=dot(k,k.zxy+32.17);
          return fract((k.x+k.y)*k.z);
        }
        float noise(vec2 p){
          vec2 a=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(rand(a),rand(a+vec2(1,0)),f.x),
                     mix(rand(a+vec2(0,1)),rand(a+1.),f.x),f.y);
        }
        float density(vec2 p) {
          mat2 m=mat2(1.74,1.23,-1.23,1.74);
          float d=noise(p);
          for(int i=0;i<4;i++){
            p=m*p+vec2(14.,7.)+d*.37;
            d+=noise(p)*exp2(-1.-float(i));
          }
          return smoothstep(.91,1.43,d);
        }
        void main(){
          vec2 p=world.xz*vec2(.63,1.1)/scale;
          p.x+=.29*p.y-seconds*.093;
          p.y+=.23*sin(p.x*1.7);
          float d=density(p);
          float front=clamp(.5+2.8*(d-density(p-vec2(.062,.09))),0.,1.);
          vec3 c=mix(vec3(.19,.23,.26),vec3(1.,.78,.54),front);
          float depth=cameraPosition.y-world.y;
          float near=smoothstep(.05,.54,depth/scale);
          float thin=1.-smoothstep(2.,13.,depth/scale);
          float bank=smoothstep(.19,1.15,abs(world.z)/scale);
          gl_FragColor=vec4(c,d*bank*near*(.07+.54*thin));
        }`
    }))
    haze.rotation.x=-Math.PI/2
    haze.scale.set(span,span*.6,1)
    haze.position.set(-span*.37,level,0)
    deck.add(haze)
  }
  scene.add(deck)
  return t=>{
    seconds.value=t-33
    deck.visible=t>=33
  }
}
