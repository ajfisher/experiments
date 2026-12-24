// One Metre. Expose the moving scenes at sub-frame intervals. Keep the
// contacts, the silhouettes and the texture of the land in linear light.
async function makeFilm(canvas,clean) {
  const {width,height,fps}=film
  const renderer=new THREE.WebGLRenderer({canvas,alpha:false,preserveDrawingBuffer:true})
  renderer.setSize(width,height,false)
  const gl=renderer.getContext()
  if(!renderer.capabilities.isWebGL2 || !gl.getExtension('EXT_color_buffer_float'))
    throw Error('WebGL 2 and floating point colour buffers required')
  const images={}, loader=new THREE.TextureLoader()
  const plates=cast.slice(0,presentIndex+2).flatMap(row=>row.slice(0,2))
  for(const key of new Set([...plates,'clasp','shell','palm','steppe','ranges'])){
    const texture=await loader.loadAsync('assets/'+key+'.webp')
    texture.colorSpace=THREE.SRGBColorSpace
    images[key]=texture
  }
  const portrait=makePortraits(THREE,images)
  const rail=makeTravelling(THREE,images,{gesture:relay,join:cuff})
  const road=makeRoad(THREE,images,{crane,gesture})
  const flight=makeFlock(THREE,road.scene)
  const weather=makeWeather(THREE,road.scene)
  const cord=makeCord(THREE)
  const orthographic=new THREE.OrthographicCamera(-1,1,1,-1,0,2)
  function screen(uniforms,fragmentShader,settings={}) {
    const scene=new THREE.Scene()
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
      uniforms,vertexShader:`varying vec2 st;
        void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader,depthTest:false,depthWrite:false,...settings
    })))
    return scene
  }
  const shot=new THREE.WebGLRenderTarget(width,height,{type:THREE.HalfFloatType,samples:4})
  const negative=()=>new THREE.WebGLRenderTarget(width,height,{
    type:THREE.HalfFloatType,depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter
  })
  const sum=negative(), overlay=negative()
  const weight={value:1}
  const shutter=screen({photo:{value:shot.texture},weight},`
    varying vec2 st;
    uniform sampler2D photo;
    uniform float weight;
    void main(){gl_FragColor=vec4(texture2D(photo,st).rgb*weight,1.);}
  `,{transparent:true,blending:THREE.AdditiveBlending})

  function expose(name,start,duration,t,target) {
    const tracking=Object.hasOwn(tracks,name)
    const craneShot=name==='road'||name==='forty'
    const stage=tracking?rail:craneShot?road:name==='cord'?cord:portrait
    const count={first:5,walk:9,home:18,forty:4,road:8,cord:12}[name]||1
    const angle={first:.36,walk:.38,home:.55,cord:.28}[name]||.48
    weight.value=1/count
    for(let j=0;j<count;j++){
      const time=Math.max(start,Math.min(start+duration,t+((j+.5)/count-.5)*angle/fps))
      const u=(time-start)/duration
      if(tracking) rail.update(u,time,name)
      else if(craneShot) {
        road.update(u,time,name)
        flight(time)
        weather(time)
      } else if(name==='cord') cord.update(u,j)
      else {
        portrait.update(name,u,time)
        if(name==='clasp'){
          // The camera settles lower with each touch. The plate itself
          // stays rigid, with the movement carried by light and the lens.
          const breath=(centre,w)=>Math.exp(-(((time-centre)/w)**2))
          const hold=breath(1.78,.51)+.84*breath(3.04,.204)
          portrait.camera.position.y-=.069*hold
          portrait.camera.position.z-=.13*hold
          portrait.camera.rotation.z=.009*hold
        } else portrait.camera.rotation.z=0
      }
      renderer.setRenderTarget(shot)
      renderer.render(stage.scene,stage.camera)
      renderer.setRenderTarget(target)
      renderer.autoClear=j===0
      renderer.render(shutter,orthographic)
      renderer.autoClear=true
    }
    return target.texture
  }

  const type=document.createElement('canvas')
  type.width=width
  type.height=height
  const ctx=type.getContext('2d')
  const title=new THREE.CanvasTexture(type)
  title.generateMipmaps=false
  title.minFilter=THREE.LinearFilter
  await Promise.all(['54px Cormorant','23px Schibsted'].map(f=>document.fonts.load(f)))
  function lettering(t){
    const cue=film.cues.find(([a,b])=>a<=t && t<b)
    if(!cue || (clean && t<41))return 0
    const [a,b,label,words,x,y]=cue
    function line(s,px,py,size,space,alpha=1,serif=true){
      ctx.font=size+'px '+(serif?'Cormorant':'Schibsted')
      ctx.textAlign='center'
      ctx.letterSpacing=space+'px'
      ctx.fillStyle=serif?'#fff7e9':'#ffdbab'
      ctx.shadowColor='#000'
      ctx.shadowBlur=8
      ctx.shadowOffsetY=2
      ctx.globalAlpha=alpha
      ctx.fillText(s,px,py)
    }
    ctx.clearRect(0,0,width,height)
    if(label) line(label,width*x,height*y-65,23,5,1,false)
    if(a===1.1) {
      line(words,width*.443,height*y,53,.25)
      line('One short.',width*.605,height*y,53,.25,ease((t-2.8)/.38))
    } else if(!clean) {
      line(words,width*x,height*y,53,.25)
    }
    if(a===41){
      const opacity=ease((t-41.35)/.52)
      line(film.credit,width*x,height*(clean ? .493 : .795),31,.4,opacity)
      line('ATLAS & CO.   ·   2008',width*x,height*(clean ? .556 : .858),19,3,opacity,false)
    }
    title.needsUpdate=true
    return ease((t-a)/.46)*ease((b-t)/.46)
  }

  const lens={a:{value:sum.texture},b:{value:overlay.texture},blend:{value:0},
    t:{value:0},ink:{value:0},letters:{value:title},light:{value:1}}
  const finish=screen(lens,`
    varying vec2 st;
    uniform sampler2D a,b,letters;
    uniform float t,ink,blend,light;
    float grain(vec2 p){
      vec3 v=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
      v+=dot(v,v.yzx+33.33);
      return fract((v.x+v.y)*v.z);
    }
    float oval(vec2 p,vec2 r){
      vec2 q=p/r;
      return exp(-dot(q,q));
    }
    float beat(float dt,float width){return exp(-dt*dt/(width*width));}
    vec3 printLight(sampler2D src){
      vec3 raw=texture2D(src,st).rgb;
      vec3 fine=textureLod(src,st,1.25).rgb;
      vec3 soft=.45*textureLod(src,st,3.).rgb+.35*textureLod(src,st,4.5).rgb+
                .2*textureLod(src,st,6.).rgb;
      vec3 halation=vec3(.24,.145,.077)*max(soft-.143,0.);
      return max(vec3(0.),raw+.115*(raw-fine))+.081*soft+halation;
    }
    void main(){
      vec3 col=printLight(a);
      if(blend>0.)col=mix(col,printLight(b),blend);
      vec2 p=st-.5;
      vec3 amber=vec3(1.,.52,.19);
      if(t<4.5){
        // Two catches of raking light on the creases below the thumb.
        float change=beat(t-1.78,.51)+.88*beat(t-3.04,.204);
        vec2 thumb=st-vec2(.602,.59);
        col*=1.+change*(.49*oval(thumb,vec2(.095,.061))-.37*oval(thumb+vec2(.016,.074),vec2(.081,.057)));
        col+=amber*.047*change*oval(thumb,vec2(.119,.077));
      }
      if(t>=14. && t<22.){
        float sun=1.-smoothstep(14.,17.95,t);
        vec2 q=st-vec2(.84-.1*(t-14.),.5+.073*(t-14.));
        col+=amber*sun*(.21*oval(q,vec2(.31,.43))+.056*oval(q,vec2(.65,.041)));
        col+=.046*sun*vec3(1.,.42,.12)*oval(q+vec2(.62,-.17),vec2(.24,.39));
      }
      if(t>36.28 && t<38.5){
        // The two touches cross the valley in the same direction as
        // the lifted wrists, still separated once the faces disappear.
        float q=(.939-st.x)/.878;
        float d=t-36.43-1.29*q;
        float pulse=beat(d,.097)+.82*beat(d-.56,.043);
        float onLine=smoothstep(-.01,.006,q)*(1.-smoothstep(.994,1.01,q));
        col+=pulse*onLine*amber*(.101*beat(p.y,.022)+.86*beat(p.y,.0036));
      }
      // Vignetting and a low-contrast toe keep the planes of the valley
      // apart while compressing the highlights around the setting sun.
      col*=1.083-.79*dot(p,p);
      float l=dot(col,vec3(.2126,.7152,.0722));
      col=mix(vec3(l),col,1.052);
      col+=vec3(.001,.0022,.0033)*(1.-smoothstep(.0,.092,l));
      col=mix(col,.63+.37*(1.-exp(-max(col-.63,0.)/.37)),step(.63,col));
      col=linearToOutputTexel(vec4(max(vec3(0.),col),1.)).rgb;
      col*=.988;
      float shade=(1.-smoothstep(.02,.36,st.y))*(.19+.53*ink);
      if(t>=41.)shade=.25*ink*smoothstep(.42,.8,st.x);
      col*=light*(1.-shade);
      vec4 type=texture2D(letters,st);
      col=mix(col,type.rgb,type.a*ink);
      vec2 px=gl_FragCoord.xy+mod(t*24.,181.)*vec2(17.31,113.09);
      col+=.018*(grain(px)-grain(px+5.81))*smoothstep(0.,.14,col.g);
      gl_FragColor=vec4(col,1.);
    }
  `)
  return function draw(t){
    const {name,start,end}=shotAt(t)
    lens.blend.value=0
    if(t>=31.5 && t<33.3){
      expose('cord',31.5,1.8,t,sum)
      if(t>32.55) {
        expose('road',33,5.5,t,overlay)
        lens.blend.value=ease((t-32.55)/.75)
      }
    }else expose(name,start,end-start,t,sum)
    lens.ink.value=lettering(t)
    lens.t.value=t
    lens.light.value=ease(t/.8)*ease((45-t)/.73)
    renderer.setRenderTarget(null)
    renderer.render(finish,orthographic)
    if(gl.isContextLost() || gl.getError())throw Error('GL failure at '+t)
  }
}
