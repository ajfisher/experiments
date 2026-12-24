// Two independent exposures let us dissolve between spaces without carrying
// UI, letterboxing or the player's timing into a frame.
async function makeFilm(canvas) {
  const {width,height} = film
  const renderer = new THREE.WebGLRenderer({canvas,alpha:false,preserveDrawingBuffer:true})
  renderer.setSize(width,height,false)
  const gl=renderer.getContext()
  if (!renderer.capabilities.isWebGL2 || !gl.getExtension('EXT_color_buffer_float')) {
    throw Error('The film renderer needs WebGL 2 and floating point colour buffers.')
  }
  const images={}
  const loader=new THREE.TextureLoader()
  for(const key of new Set([...film.shots.map(s=>s[1]),...generationPlates,'steppe','ranges'])){
    if (Object.hasOwn(moves,key) || roadShots.includes(key) || ['strand','echo','credit'].includes(key)) continue
    const texture=await loader.loadAsync('assets/'+key+'.webp')
    texture.colorSpace=THREE.SRGBColorSpace
    images[key]=texture
  }
  const family=makeRoad(THREE,images)
  const strand=makeStrand(THREE)
  const rail=makeTravelling(THREE,images)
  const credits=film.shots.at(-1)[0]
  const portraits=makePortraits(THREE,images)
  const buffers=[0,1].map(()=>new THREE.WebGLRenderTarget(width,height,{
    type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter
  }))
  const roadBuffer=new THREE.WebGLRenderTarget(width,height,{
    type:THREE.HalfFloatType,samples:4,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter
  })
  // Average shutter exposures in linear light during crane and tracking shots.
  // This softens the travelling ground without blurring the type.
  const shutter=new THREE.Scene()
  const sum=new THREE.WebGLRenderTarget(width,height,{
    type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter
  })
  const weight={value:0}
  shutter.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms:{photo:{value:roadBuffer.texture},weight},
    depthTest:false,depthWrite:false,transparent:true,blending:THREE.AdditiveBlending,
    vertexShader:`varying vec2 st;
      void main(){st=uv; gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 st; uniform sampler2D photo; uniform float weight;
      void main(){gl_FragColor=vec4(texture2D(photo,st).rgb*weight,1.);}`
  })))
  function movingCamera(name,t,buffer){
    const tracking=Object.hasOwn(moves,name)
    const samples=name==='retrace'?15:tracking?4:5
    const exposure=tracking && name!=='retrace' ? .32 : .5
    const stage=tracking?rail:family
    const target=tracking?buffer:roadBuffer
    shutter.children[0].material.uniforms.photo.value=target.texture
    weight.value=1/samples
    for(let i=0;i<samples;i++){
      const time=t+(i/(samples-1)-.5)*exposure/film.fps
      const layer=cutAt(time).find(s=>s.name===name) || cutAt(t).find(s=>s.name===name)
      stage.update(layer.u,time,name)
      renderer.setRenderTarget(target)
      renderer.render(stage.scene,stage.camera)
      renderer.setRenderTarget(sum)
      renderer.autoClear=i===0
      renderer.render(shutter,orthographic)
      renderer.autoClear=true
    }
    return sum.texture
  }
  const type=document.createElement('canvas')
  type.width=width
  type.height=height
  const ctx=type.getContext('2d')
  const title=new THREE.CanvasTexture(type)
  title.generateMipmaps=false
  title.minFilter=THREE.LinearFilter
  await Promise.all(['48px Cormorant','24px Schibsted'].map(font=>document.fonts.load(font)))

  let last
  function textAt(t) {
    const cue=film.cues.find(c=>t>=c[0] && t<c[1])
    const credit=t>=credits
    if(last!==cue || credit!==lastCredit){
      last=cue
      lastCredit=credit
      ctx.clearRect(0,0,width,height)
      ctx.textAlign='center'
      function line(text,x,y,size,spacing,serif=true){
        ctx.font=size+'px '+(serif?'Cormorant':'Schibsted')
        ctx.letterSpacing=spacing+'px'
        ctx.fillStyle=serif?'#fff8ea':'#f8d6a5'
        ctx.shadowColor='#010203'
        ctx.shadowBlur=9
        ctx.shadowOffsetY=2
        ctx.fillText(text,x,y)
      }
      if(credit){
        line(film.title,width/2,330,101,2)
        line('AFTER THE INTRODUCTION TO',width/2,438,22,5,false)
        line(film.source,width/2,507,53,.4)
        line(film.credit,width/2,575,32,.6,false)
      } else if(cue) {
        const [,,label,copy,x=.5,y=.88]=cue
        if(label) line(label,width*x,height*y-66,24,5,false)
        line(copy,width*x,height*y,54,.28)
      }
      title.needsUpdate=true
    }
    const smooth=THREE.MathUtils.smoothstep
    if(credit) return smooth(t,credits,credits+1)*(1-smooth(t,film.duration-1.2,film.duration))
    if(!cue) return 0
    return smooth(t,cue[0],cue[0]+.52)*(1-smooth(t,cue[1]-.52,cue[1]))
  }
  let lastCredit=false
  const lens={
    a:{value:null},b:{value:null},blend:{value:0},t:{value:0},
    title:{value:title},ink:{value:0},light:{value:1},shade:{value:0}
  }
  const finish=new THREE.Scene()
  const orthographic=new THREE.OrthographicCamera(-1,1,1,-1,0,2)
  finish.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    uniforms:lens,
    vertexShader:`varying vec2 st;
      void main(){st=uv; gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D a,b,title;
      uniform float t,ink,blend,light,shade;
      float grain(vec2 p){
        vec3 v=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
        v+=dot(v,v.yzx+33.33);
        return fract((v.x+v.y)*v.z);
      }
      vec3 filmLight(sampler2D src){
        vec3 base=texture2D(src,st).rgb;
        vec3 soft=.46*textureLod(src,st,3.).rgb+.34*textureLod(src,st,4.5).rgb+
                  .20*textureLod(src,st,6.).rgb;
        return base+.23*max(soft-.09,0.)+.084*soft;
      }
      void main(){
        vec3 col=filmLight(a);
        if(blend>0.)col=mix(col,filmLight(b),blend);
        if(t>=23. && t<31.) {
          float dawn=1.-smoothstep(23.,28.,t);
          vec2 q=(st-vec2(.84,.55))*vec2(3.4,4.7);
          col=mix(col,textureLod(a,st,2.5).rgb,dawn*.15);
          col+=vec3(1.,.54,.18)*.21*dawn*exp(-dot(q,q));
        }
        // Keep the shadows cool and give highlights a soft shoulder.
        vec2 p=st-.5;
        col*=1.04-.73*dot(p,p);
        col=mix(col,.69+.31*(1.-exp(-max(col-.69,0.)/.31)),step(.69,col));
        col=linearToOutputTexel(vec4(col,1.)).rgb;
        col=col*vec3(.985,.989,.99)+vec3(.004,.012,.018);
        col*=light*(1.-shade*(1.-smoothstep(.02,.38,st.y)));
        vec4 letters=texture2D(title,st);
        col=mix(col,letters.rgb,ink*letters.a);
        vec2 pixel=gl_FragCoord.xy+mod(t*24.,181.)*vec2(17.31,113.09);
        col+=.018*(grain(pixel)-grain(pixel+5.81))*smoothstep(0.,.12,col.g);
        gl_FragColor=vec4(col,1.);
      }`
  })))
  function expose(layer,i,t) {
    const {name,u}=layer
    let stage=portraits
    let target=buffers[i]
    if((roadShots.includes(name) && name!=='forty') || Object.hasOwn(moves,name)) return movingCamera(name,t,target)
    if(name==='forty'){
      stage=family
      stage.update(u,t,name)
      target=roadBuffer
    } else if(name==='strand'){
      stage=strand
      stage.update(u)
    } else if(name!=='credit') stage.update(name,u,t)
    renderer.setRenderTarget(target)
    if(name==='credit') renderer.clear()
    else renderer.render(stage.scene,stage.camera)
    return target.texture
  }
  const smooth=THREE.MathUtils.smoothstep
  return function draw(t) {
    const layers=cutAt(t)
    lens.a.value=expose(layers[0],0,t)
    lens.b.value=layers[1]?expose(layers[1],1,t):lens.a.value
    lens.blend.value=layers[0].fade
    lens.ink.value=textAt(t)
    lens.shade.value=(t>=100&&t<105 || t>=credits)?0:.32+.33*lens.ink.value
    lens.t.value=t
    lens.light.value=smooth(t,0,1.65)*(1-smooth(t,99.2,100))+
                     smooth(t,100,101)*(1-smooth(t,171.35,credits))
    renderer.setRenderTarget(null)
    renderer.render(finish,orthographic)
    if(gl.isContextLost()||gl.getError()) throw Error('GL failure at '+t)
  }
}
