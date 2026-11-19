(() => {
  'use strict';
  const G = window.Godbelly;
  const {clamp, mix, TAU, CHAPTERS, pose} = G;
  const path = z => [3.8*Math.sin(z*.023)+1.8*Math.sin(z*.051+.9),2.6*Math.sin(z*.031+.8)+1.6*Math.cos(z*.048)];
  const tangent = z => [.0874*Math.cos(z*.023)+.0918*Math.cos(z*.051+.9),.0806*Math.cos(z*.031+.8)-.0768*Math.sin(z*.048)];
  function wallRadius(a,z,t,bio){
    const ridge=.5+.5*Math.cos(z*.60+1.44*Math.cos(2*a+z*.052)+.46*Math.sin(5*a-z*.03));
    const acid=Math.max(0,1-Math.abs(bio-1)),vault=Math.max(0,1-Math.abs(bio-2)),out=Math.max(0,bio-2);
    return 8.45+.56*Math.sin(3*a+z*.12)+.46*Math.sin(7*a-z*.10)+.30*Math.sin(z*.29+a)-.86*ridge**5
      +.23*Math.sin(t*2.3-z*.21)*(.6+.4*Math.cos(a*3)) + acid*(.78+1.12*Math.cos(4*a+.065*z))
      +vault*(1.18+.92*Math.cos(6*a+.12*z)) +out*.63*Math.sin(z*.30-t*2.5);
  }
  const cameraGL = `
    uniform vec3 uCamera;
    uniform vec4 uLens;
    vec2 path(float z){return vec2(3.8*sin(z*.023)+1.8*sin(z*.051+.9),2.6*sin(z*.031+.8)+1.6*cos(z*.048));}
    vec2 tangent(float z){return vec2(.0874*cos(z*.023)+.0918*cos(z*.051+.9),.0806*cos(z*.031+.8)-.0768*sin(z*.048));}
    vec4 project(vec3 p){
      float d = p.z-uCamera.z;
      vec2 xy = p.xy+path(p.z)-path(uCamera.z)-uCamera.xy-tangent(uCamera.z)*d*.63;
      float c=cos(uLens.z),s=sin(uLens.z);
      xy=mat2(c,s,-s,c)*xy;
      return vec4(xy.x*uLens.x/uLens.y,xy.y*uLens.x,d*1.002-.32,d);
    }`;
  const noiseGL=`
    float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
    float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
  `;
  const skyVertex=`attribute vec2 aPos; varying vec2 vUv; void main(){vUv=aPos;gl_Position=vec4(aPos,.9999,1.);}`;
  const skyFragment=`precision highp float;varying vec2 vUv;uniform float uTime,uBiome,uOut,uHome;uniform vec2 uSize;uniform sampler2D uHorizon;`+noiseGL+`
    void main(){
      vec2 uv=vUv;uv.x*=uSize.x/uSize.y;
      float rad=length(uv);
      vec3 far=mix(vec3(.36,.20,.45),vec3(.12,.46,.39),smoothstep(.2,.9,uBiome));
      far=mix(far,vec3(.62,.28,.18),smoothstep(1.15,1.85,uBiome));
      far=mix(far,vec3(.51,.18,.40),smoothstep(2.15,2.82,uBiome));
      float neb=noise2(uv*3.+uTime*.035)*noise2(uv*8.-uTime*.018);
      vec3 ink=mix(vec3(.033,.019,.069),far,exp(-rad*3.)*(.78+neb));
      vec2 grid=(uv+vec2(uTime*.002,0.))*150.;
      float star=(1.-smoothstep(.012,.14,length(fract(grid)-.5)))*step(.982,hash(floor(grid)));
      ink+=star*vec3(.83,.73,.75)+neb*.12;
      ink=mix(ink,vec3(.065,.027,.12)+vec3(.40,.23,.37)*neb+star, uOut*.72);
      float ar=uSize.x/uSize.y;
      vec2 crop=vec2(min(1.,ar/1.7778),min(1.,1.7778/ar));
      vec2 skyUv=.5+vUv*.5*crop*(.975+.01*sin(uTime*.19));
      ink=mix(ink,texture2D(uHorizon,skyUv).rgb,uHome);
      gl_FragColor=vec4(ink,1.);
    }`;
  const tunnelVertex=`attribute vec2 aParam;uniform float uBase,uTime,uBiome;varying vec3 vNormal;varying vec4 vSkin;`+cameraGL+`
    float ridge(float a,float z){return .5+.5*cos(z*.60+1.44*cos(2.*a+z*.052)+.46*sin(5.*a-z*.03));}
    vec3 surface(float a,float z){
      float r=8.45+.56*sin(3.*a+z*.12)+.46*sin(7.*a-z*.10)+.30*sin(z*.29+a)
        -.86*pow(ridge(a,z),5.)+.23*sin(uTime*2.3-z*.21)*(.6+.4*cos(a*3.));
      r+=max(0.,1.-abs(uBiome-1.))*(.78+1.12*cos(4.*a+.065*z))
        +max(0.,1.-abs(uBiome-2.))*(1.18+.92*cos(6.*a+.12*z)) +max(0.,uBiome-2.)*.63*sin(z*.30-uTime*2.5);
      r+=smoothstep(1418.,1504.,z)*34.;
      return vec3(cos(a)*r*1.09,sin(a)*r*.91,z);
    }
    void main(){
      float a=aParam.x, z=aParam.y+uBase;
      vec3 p=surface(a,z);
      vNormal=normalize(cross(surface(a,z+.06)-p,surface(a+.009,z)-p));
      vSkin=vec4(a,z,ridge(a,z),p.z-uCamera.z);
      gl_Position=project(p);
    }`;
  const tunnelFragment=`precision highp float;varying vec3 vNormal;varying vec4 vSkin;
    uniform float uTime,uBiome,uReverse,uReduced,uPrinted; uniform vec3 uFog; uniform sampler2D uPrint;`+noiseGL+`
    void main(){
      float a=vSkin.x,z=vSkin.y,d=vSkin.w;
      vec2 tube=vec2(a*6.,z*.42);
      float n=noise2(tube), detail=noise2(tube*3.13);
      float vein=.5+.5*sin(z*.70+1.82*cos(2.*a+z*.052)+.49*sin(5.*a-z*.03)+n*.8);
      float ridge=smoothstep(.64,.99,vSkin.z);
      float muscle=.5+.5*sin(11.*a+.088*z+1.74*sin(z*.061+3.*a)+n*1.5);
      vec3 skin=vec3(.185,.076,.215), enamel=vec3(.73,.565,.63), blood=vec3(.95,.28,.19);
      float acid=smoothstep(.15,.88,uBiome), furnace=smoothstep(1.18,1.87,uBiome), exitHue=smoothstep(2.13,2.86,uBiome);
      skin=mix(skin,vec3(.040,.197,.205),acid);enamel=mix(enamel,vec3(.38,.69,.54),acid);blood=mix(blood,vec3(.41,.94,.55),acid);
      skin=mix(skin,vec3(.265,.062,.135),furnace);enamel=mix(enamel,vec3(.93,.62,.39),furnace);blood=mix(blood,vec3(1.,.49,.22),furnace);
      skin=mix(skin,vec3(.25,.047,.18),exitHue);enamel=mix(enamel,vec3(.84,.47,.68),exitHue);
      vec3 nrm=normalize(vNormal+vec3(.12*(n-.5),.13*(detail-.5),.05*sin(a*26.+z*.51)));
      float key=max(0.,dot(nrm,normalize(vec3(-.51,.72,-.66))));
      float rim=max(0.,dot(nrm,normalize(vec3(.8,-.52,.3))));
      float cap=smoothstep(.57,.94,muscle*.47+ridge*.60+n*.16);
      vec3 paint=mix(skin,enamel,cap*.91+ridge*.06);
      float engraving=.5+.5*sin(z*8.+a*63.+3.*sin(a*14.+z*.69)+n*5.);
      float hatch=1.-smoothstep(.68,.94,engraving)*(.23+.12*(1.-key))*(1.-smoothstep(28.,85.,d));
      float fine=(.84+.16*detail)*hatch;
      vec2 paperUv=vec2(a*.795775+.079*sin(z*.09)+.028*sin(3.*a-z*.045),z*.063+.083*sin(3.*a+.058*z));
      float gill=texture2D(uPrint,paperUv).r;
      float emboss=texture2D(uPrint,paperUv+vec2(.0039,-.0031)).r-gill;
      float printWeight=uPrinted*(1.-smoothstep(59.,141.,d)*.63);
      fine=mix(fine,(.49+.90*gill)*(.87+.13*detail),printWeight*.88);
      vec3 color=paint*(.49+.80*key+.23*rim)*fine;
      float pulse=.48+.52*sin(z*.24-uTime*3.)*(1.-uReduced*.7);
      float vessel=pow(vein,18.)*(.3+.7*pow(muscle,2.));
      color+=blood*vessel*(.13+.21*pulse)+enamel*pow(ridge,6.)*key*.19;
      color+=enamel*printWeight*(.17*smoothstep(.57,.96,gill)+.16*emboss)*(.48+.6*key);
      float lumen=pow(max(0.,sin(a*8.+z*.092+n*3.)),9.)*(.5+.5*cos(z*.71+a*2.));
      color+=vec3(.06,.35,.21)*lumen*max(0.,1.-abs(uBiome-1.));
      // Rows of enamel sockets open into eyes on the inner wall.
      vec2 cell=vec2(a/6.2831853*7.+.24*sin(floor((z+6.)/22.)),(z+6.)/22.);
      vec2 eye=(fract(cell)-.5)*vec2(3.2,7.7);
      float socket=length(vec2(eye.x,eye.y*(1.+.52*abs(eye.x))));
      float show=step(.53,hash(floor(cell)))*(1.-smoothstep(40.,94.,d));
      vec3 sclera=mix(enamel,blood,.24)*(.99-.53*min(1.,socket))*(.93+.11*gill);
      vec2 iris=eye-vec2(.10*sin(uTime*.8),.045*cos(uTime));
      float irisR=length(iris),irisFib=.54+.46*sin(atan(iris.y,iris.x)*38.+gill*2.5);
      sclera=mix(sclera,blood*(.52+.32*irisFib)+enamel*.16,(1.-smoothstep(.36,.45,irisR)));
      sclera+=enamel*.28*(1.-smoothstep(0.,.033,abs(irisR-.40)));
      sclera=mix(sclera,vec3(.046,.016,.075),(1.-smoothstep(.10,.19,length(iris*vec2(1.88,.69)))));
      sclera+=vec3(.75)*(1.-smoothstep(.04,.11,length(iris-vec2(-.12,.12))));
      color=mix(color,enamel*(.23+.32*gill),show*(1.-smoothstep(1.02,1.12,socket)));
      color=mix(color,sclera,show*(1.-smoothstep(.89,.99,socket)));
      color=mix(color,uFog,smoothstep(20.,143.,d)*.86);
      color=mix(color,vec3(.18,.47,.67)+color.bgr*.48,uReverse*.56);
      gl_FragColor=vec4(color,1.);
    }`;
  const meshVertex=`attribute vec3 aPos,aNormal,aColor;attribute float aGlow;
    uniform vec3 uAt,uScale,uRot; varying vec3 vNorm,vColor,vLocal;varying float vGlow,vDepth;`+cameraGL+`
    vec3 rot(vec3 p){
      vec3 c=cos(uRot),s=sin(uRot);
      p=vec3(p.x,c.x*p.y-s.x*p.z,s.x*p.y+c.x*p.z);
      p=vec3(c.y*p.x+s.y*p.z,p.y,-s.y*p.x+c.y*p.z);
      return vec3(c.z*p.x-s.z*p.y,s.z*p.x+c.z*p.y,p.z);
    }
    void main(){
      vec3 p=rot(aPos*uScale)+uAt;
      vNorm=rot(aNormal/uScale);vColor=aColor;vGlow=aGlow;vDepth=p.z-uCamera.z;vLocal=aPos;
      gl_Position=project(p);
    }`;
  const meshFragment=`precision highp float;
    varying vec3 vNorm,vColor,vLocal;varying float vGlow,vDepth;
    uniform vec3 uTint,uFog;uniform float uStyle,uAlpha,uTime;
    `+noiseGL+`
    void main(){
      vec3 n=normalize(vNorm);
      float light=max(0.,dot(n,normalize(vec3(-.48,.79,-.50))));
      float edge=pow(1.-abs(n.z),3.);
      vec3 base=vColor;
      if(uStyle>.5 && uStyle<1.5){
        vec3 p=normalize(vLocal);
        float rock=.93+.11*noise2(p.xy*40.+p.z*12.)-.24*noise2(p.yz*7.+p.x*4.);
        for(int i=0;i<23;i++){
          float fi=float(i), y=1.-(fi+.5)*2./23.,r=sqrt(1.-y*y), a=fi*2.39996;
          float cd=distance(p,vec3(r*cos(a),y,r*sin(a)))/(.12+.15*fract(fi*.618));
          rock-=.29*(1.-smoothstep(.66,1.,cd));rock+=.21*(1.-smoothstep(0.,.26,abs(cd-.92)));
        }
        base*=rock;
      }
      vec3 lit=base*(.43+.71*light)+vec3(.31,.22,.34)*edge*.46;
      vec3 color=mix(lit,base*(.96+.12*light),vGlow)*uTint;
      if(uStyle>1.5 && uStyle<2.5) color=vec3(.61,.47,.98)*(.65+.35*light)+vec3(.25,.21,.37)*step(.70,fract(vLocal.z*7.+uTime*2.));
      if(uStyle>2.5) color=mix(color,vec3(.99,.93,.78),.45);
      color=mix(color,uFog,smoothstep(41.,148.,vDepth)*.83);
      gl_FragColor=vec4(color,uAlpha);
    }`;
  function program(gl,vert,frag,attrs,uniforms) {
    function compile(type,src) {
      const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);
      if (!gl.getShaderParameter(sh,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      return sh;
    }
    const a=compile(gl.VERTEX_SHADER,vert),b=compile(gl.FRAGMENT_SHADER,frag);
    const p=gl.createProgram();gl.attachShader(p,a);gl.attachShader(p,b);gl.linkProgram(p);
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.deleteShader(a);gl.deleteShader(b);
    const result={id:p};
    for (const v of attrs) result[v]=gl.getAttribLocation(p,v);
    for (const v of uniforms) result[v]=gl.getUniformLocation(p,v);
    return result;
  }
  function setupGL(gl) {
    const common=['uCamera','uLens','uTime','uFog'];
    const sky=program(gl,skyVertex,skyFragment,['aPos'],['uTime','uBiome','uSize','uOut','uHome','uHorizon']);
    const walls=program(gl,tunnelVertex,tunnelFragment,['aParam'],common.concat(['uBase','uBiome','uReverse','uReduced','uPrint','uPrinted']));
    const solid=program(gl,meshVertex,meshFragment,['aPos','aNormal','aColor','aGlow'],common.concat(['uAt','uScale','uRot','uTint','uAlpha','uStyle']));
    const buffer=(target,data) => {const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);return b;};
    const quad=buffer(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]));
    const tube=[],indices=[],segs=80,rows=125;
    for(let j=0;j<=rows;j++) for(let i=0;i<=segs;i++) {
      tube.push(i*TAU/segs,j*1.2);
      if(j<rows && i<segs) {const a=j*(segs+1)+i,b=a+segs+1;indices.push(a,b,b+1,a,b+1,a+1);}
    }
    const wall=buffer(gl.ARRAY_BUFFER,new Float32Array(tube)), index=buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices));
    const meshes={};
    for(const [name,mesh] of Object.entries(G.meshData)) meshes[name]={buf:buffer(gl.ARRAY_BUFFER,new Float32Array(mesh.data)),count:mesh.data.length/10};
    const print=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,print);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([154,154,154,255]));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    const horizon=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,horizon);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([26,14,34,255]));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    const gpu={sky,walls,solid,quad,wall,index,count:indices.length,meshes,print,horizon,printed:false,homeReady:false};
    const art=document.getElementById('wall-print');
    const home=document.getElementById('home-print');
    const canUpload=image=>!gl.isContextLost()&&(image.src.startsWith('data:')||location.protocol!=='file:');
    const upload=()=>{
      if(!canUpload(art))return;
      const tile=document.createElement('canvas');tile.width=tile.height=512;
      tile.getContext('2d').drawImage(art,0,0,512,512);
      gl.bindTexture(gl.TEXTURE_2D,print);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,tile);
      gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gpu.printed=true;
    };
    if(art.complete&&art.naturalWidth)upload();else art.addEventListener('load',upload,{once:true});
    const hangHorizon=()=>{
      if(!canUpload(home))return;
      gl.bindTexture(gl.TEXTURE_2D,horizon);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,home);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gpu.homeReady=true;
    };
    if(home.complete&&home.naturalWidth)hangHorizon();else home.addEventListener('load',hangHorizon,{once:true});
    return gpu;
  }
  const fogs=[[.23,.13,.31],[.10,.29,.245],[.38,.185,.17],[.33,.13,.255]];
  const one=[1,1,1], zero=[0,0,0];
  class Scene {
    constructor(canvas, overlay) {
      this.canvas=canvas;this.overlay=overlay;this.pen=overlay.getContext('2d');
      this.gl=null;this.gpu=null;
      try {
        this.gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:true,stencil:false,powerPreference:'high-performance'});
        if(this.gl)this.gpu=setupGL(this.gl);
      } catch(e) {console.warn('Flight renderer switched to the illustrated cockpit.',e);}
      canvas.dataset.renderer=this.gpu?'webgl':'canvas';
      canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.gpu=null;canvas.dataset.renderer='canvas';});
      canvas.addEventListener('webglcontextrestored',()=>{try{this.gpu=setupGL(this.gl);canvas.dataset.renderer='webgl';}catch(e){console.warn(e);}});
      this.dust=Array.from({length:104},(_,i)=> {
        const r=G.random(8871+i*431);return {x:(r()-.5)*16,y:(r()-.5)*13,z:r()*112,w:r(),a:r()*TAU};
      });
      this.fx=[];this.waves=[];this.shock=0;this.flash=0;this.flashColor='255,84,68';this.quality=1;this.slowFrames=0;
      this.w=0;this.h=0;
    }
    resize() {
      const w=this.overlay.clientWidth,h=this.overlay.clientHeight;if(!w||!h)return;
      const dpr=Math.max(.65,Math.min(1.65,window.devicePixelRatio||1,Math.sqrt(1750000/(w*h)))*this.quality);
      const ow=Math.round(w*Math.min(1.6,window.devicePixelRatio||1)),oh=Math.round(h*Math.min(1.6,window.devicePixelRatio||1));
      if(this.canvas.width!==Math.round(w*dpr)||this.canvas.height!==Math.round(h*dpr)){
        this.canvas.width=Math.round(w*dpr);this.canvas.height=Math.round(h*dpr);
      }
      if(this.overlay.width!==ow||this.overlay.height!==oh){this.overlay.width=ow;this.overlay.height=oh;}
      this.w=w;this.h=h;this.pen.setTransform(ow/w,0,0,oh/h,0,0);
    }
    observeFrame(seconds) {
      if(seconds>.034&&seconds<.18) this.slowFrames++; else this.slowFrames=Math.max(0,this.slowFrames-2);
      if(this.slowFrames>=32&&this.quality>.62) {this.quality=Math.max(.62,this.quality*.83);this.slowFrames=0;}
    }
    reset(){this.fx.length=0;this.waves.length=0;this.shock=0;this.flash=0;}
    event(e) {
      if(e.type==='rewind') {this.fx.length=0;this.waves.length=0;this.flash=.24;this.flashColor='173,141,255';return;}
      const types={ring:['#88ffd4',15],duet:['#dcc0ff',42],hit:['#ff715c',43],smash:['#ffba77',36],moon:['#fff0c4',56],graze:['#ffc397',8]};
      const spec=types[e.type];if(!spec)return;
      if(e.type==='hit'||e.type==='moon'){this.shock=.40;this.flash=e.type==='hit'?.32:.23;this.flashColor=e.type==='hit'?'255,58,49':'244,207,122';}
      if(e.type==='ring'||e.type==='smash'||e.type==='moon')this.waves.push({x:e.x,y:e.y,z:e.z,age:0,color:e.ghost?'#ac8aff':spec[0]});
      for(let i=0;i<spec[1]&&this.fx.length<260;i++){
        const a=Math.random()*TAU,r=1+Math.random()*5;
        this.fx.push({x:e.x,y:e.y,z:e.z,vx:Math.cos(a)*r,vy:Math.sin(a)*r,vz:4+Math.random()*14,age:0,life:.32+Math.random()*.72,color:e.ghost?'#bd9aff':spec[0]});
      }
    }
    camera(s, reduced) {
      const aspect=this.w/this.h;
      const shake=reduced?0:this.shock*this.shock;
      this.cam={x:s.x*.52+Math.sin(s.time*100)*shake,y:1.68+s.y*.50+Math.cos(s.time*117)*shake,
        z:s.z-7.85,bank:reduced?0:s.roll*.105,f:Math.min(1.46,aspect*1.54)*(1-s.hot*.105),aspect};
      this.cam.path=path(this.cam.z);this.cam.tan=tangent(this.cam.z);
    }
    project(x,y,z) {
      const c=this.cam,d=z-c.z;
      if(d<.29)return null;
      const p=path(z),a=x+p[0]-c.path[0]-c.x-c.tan[0]*d*.63,b=y+p[1]-c.path[1]-c.y-c.tan[1]*d*.63;
      const co=Math.cos(c.bank),si=Math.sin(c.bank),scale=this.h*.5*c.f/d;
      return {x:this.w*.5+(co*a-si*b)*scale,y:this.h*.5-(si*a+co*b)*scale,k:scale,d};
    }
    render(flight, dt, reduced) {
      this.resize();if(!this.w)return;
      const s=flight.state;
      this.camera(s,reduced);
      const i=flight.chapter,next=CHAPTERS[i+1];
      const travel=i+(next?clamp((s.z-next.z+28)/28,0,1):0);
      const a=Math.floor(travel),b=Math.min(3,a+1);
      this.fog=fogs[a].map((v,j)=>mix(v,fogs[b][j],travel-a));
      this.reverse=flight.mode==='rewind';
      if(this.gpu)this.drawGL(flight,travel,reduced);
      const ctx=this.pen;ctx.clearRect(0,0,this.w,this.h);
      if(!this.gpu)this.fallback(flight);
      this.overlayFX(flight,dt,reduced);
      this.shock=Math.max(0,this.shock-dt);this.flash=Math.max(0,this.flash-dt*.85);
    }
    common(p,s) {
      const gl=this.gl,c=this.cam;
      gl.uniform3f(p.uCamera,c.x,c.y,c.z);gl.uniform4f(p.uLens,c.f,c.aspect,c.bank,0);
      gl.uniform1f(p.uTime,s.time);gl.uniform3fv(p.uFog,this.fog);
    }
    sky(time,travel,out,home) {
      const gl=this.gl,g=this.gpu;
      gl.viewport(0,0,this.canvas.width,this.canvas.height);
      gl.clearColor(.046,.024,.065,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
      const sky=g.sky;gl.useProgram(sky.id);gl.bindBuffer(gl.ARRAY_BUFFER,g.quad);
      gl.enableVertexAttribArray(sky.aPos);gl.vertexAttribPointer(sky.aPos,2,gl.FLOAT,false,0,0);
      gl.uniform1f(sky.uTime,time);gl.uniform1f(sky.uBiome,travel);gl.uniform1f(sky.uOut,out);
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,g.horizon);gl.uniform1i(sky.uHorizon,1);gl.uniform1f(sky.uHome,g.homeReady?home:0);
      gl.uniform2f(sky.uSize,this.w,this.h);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.disableVertexAttribArray(sky.aPos);
      gl.enable(gl.DEPTH_TEST);gl.depthMask(true);
    }
    drawGL(flight,travel,reduced) {
      const gl=this.gl,g=this.gpu,s=flight.state,c=this.cam,out=clamp((s.z-1415)/80,0,1);
      this.sky(s.time,travel,out,out);
      const w=g.walls;gl.useProgram(w.id);this.common(w,s);gl.uniform1f(w.uBase,Math.floor((c.z-2)/1.2)*1.2);
      gl.uniform1f(w.uBiome,travel);gl.uniform1f(w.uReverse,this.reverse?1:0);gl.uniform1f(w.uReduced,reduced?1:0);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,g.print);gl.uniform1i(w.uPrint,0);gl.uniform1f(w.uPrinted,g.printed?1:0);
      gl.bindBuffer(gl.ARRAY_BUFFER,g.wall);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,g.index);
      gl.enableVertexAttribArray(w.aParam);gl.vertexAttribPointer(w.aParam,2,gl.FLOAT,false,0,0);
      gl.drawElements(gl.TRIANGLES,g.count,gl.UNSIGNED_SHORT,0);gl.disableVertexAttribArray(w.aParam);
      const p=g.solid;gl.useProgram(p.id);this.common(p,s);
      for(const a of [p.aPos,p.aNormal,p.aColor,p.aGlow])gl.enableVertexAttribArray(a);
      this.boundMesh=null;
      const first=Math.floor(c.z/11.2);
      for(let j=first;j<first+11;j++){
        const z=j*11.2+3;if(z>1443)continue;
        const sector=G.chapterAt(z), n=sector===1?6:9;
        for(let k=0;k<n;k++){
          const ang=k*TAU/n+.26*Math.sin(j*1.73)+j*.17;
          const rootZ=z+Math.sin(k*2+j)*.78;
          const rad=wallRadius(ang,rootZ,s.time,travel)+.16;
          const h=.64+.65*(.5+.5*Math.sin(k*8.7+j*3.9));
          const jelly=sector===1 || (sector===3 && (j+k)%3===0);
          this.mesh(jelly?'medusa':'tooth',Math.cos(ang)*rad*1.09,Math.sin(ang)*rad*.91,rootZ,
            [h,h*(jelly?1.48:1.1),h],[.09*Math.sin(j),0,ang-Math.PI/2],one,0);
        }
      }
      const moon=flight.course.find(e=>e.kind==='moon'&&!flight.seen.has(e.id));
      for(const e of flight.course){
        const d=e.z-c.z;if(d>132)break;if(d<.45||flight.seen.has(e.id))continue;
        const o=pose(e,s.time);
        if(e.kind==='ring'){
          const tint=e.pair!==undefined?[1.03,.92,1.14]:one;
          this.mesh('ring',o.x,o.y,e.z,one,[0,0,s.time*.19+e.phase],tint,0);
        } else if(e.kind==='spore') this.mesh('spore',o.x,o.y,e.z,[e.r,e.r,e.r],[o.a*.55,o.a*.76,o.a],one,0);
        else if(e.kind==='valve') this.mesh('valve',-Math.sin(o.a)*e.offset,Math.cos(o.a)*e.offset,e.z,one,[0,0,o.a],one,0);
        else if(e===moon && !s.cargo) {
          this.mesh('moon',o.x,o.y,e.z,[1.46,1.46,1.46],[.17,o.a,.13],one,1);
          this.mesh('ring',o.x,o.y,e.z,[1.48,1.48,.65],[0,0,-s.time*.34],[1.28,1.05,.63],0);
        }
      }
      if(s.cargo){
        const tether=this.cargoPose(s);
        this.mesh('moon',...tether,[.52,.52,.52],[.27,s.time*.44,.16],one,1);
      }
      if(flight.echo && flight.echo.current){
        const e=flight.echo.current;gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
        this.mesh('ship',e.x,e.y,e.z+.40,[.96,.96,.96],[e.pitch,0,e.roll],[.73,.52,1.2],2,.54);
        gl.depthMask(true);gl.disable(gl.BLEND);
      }
      const flash=s.invuln>.3&&Math.sin(s.time*28)>.15;
      this.mesh('ship',s.x,s.y,s.z,one,[s.pitch,0,s.roll],one,flash?3:0);
      const f=.96+.07*Math.sin(s.time*48)+s.hot*.68;
      this.mesh('exhaust',s.x,s.y,s.z+(f-1)*1.15,[1,1,f],[s.pitch,0,s.roll],one,0);
      for(const attr of [p.aPos,p.aNormal,p.aColor,p.aGlow])gl.disableVertexAttribArray(attr);
    }
    mesh(name,x,y,z,scale,rot,tint,style,alpha=1) {
      const gl=this.gl,p=this.gpu.solid,m=this.gpu.meshes[name];
      if(this.boundMesh!==m){
        this.boundMesh=m;gl.bindBuffer(gl.ARRAY_BUFFER,m.buf);
        gl.vertexAttribPointer(p.aPos,3,gl.FLOAT,false,40,0);gl.vertexAttribPointer(p.aNormal,3,gl.FLOAT,false,40,12);
        gl.vertexAttribPointer(p.aColor,3,gl.FLOAT,false,40,24);gl.vertexAttribPointer(p.aGlow,1,gl.FLOAT,false,40,36);
      }
      gl.uniform3f(p.uAt,x,y,z);gl.uniform3fv(p.uScale,scale);gl.uniform3fv(p.uRot,rot);
      gl.uniform3fv(p.uTint,tint);gl.uniform1f(p.uStyle,style);gl.uniform1f(p.uAlpha,alpha);gl.drawArrays(gl.TRIANGLES,0,m.count);
    }
    cargoPose(s){return [s.x-.96-s.vx*.074+.11*Math.sin(s.time*3),s.y-.41-s.vy*.06+.12*Math.cos(s.time*2.7),s.z-1.32];}
    fallback(flight) {
      const ctx=this.pen,s=flight.state,w=this.w,h=this.h;
      ctx.fillStyle='#100d20';ctx.fillRect(0,0,w,h);
      const col=CHAPTERS[flight.chapter].color;
      for(let d=104;d>1;d-=2.5){
        const z=Math.floor((this.cam.z+d)/2.5)*2.5;
        const q=this.project(0,0,z);if(!q)continue;
        ctx.globalAlpha=.28+.52*(1-d/110);ctx.strokeStyle=col;ctx.lineWidth=Math.max(.5,q.k*.065);ctx.beginPath();
        for(let k=0;k<=48;k++){
          const a=k*TAU/48,r=8+.6*Math.sin(a*5+z*.1)+.68*Math.cos(z*.58+2*Math.sin(a*2));
          const v=this.project(r*1.09*Math.cos(a),r*.91*Math.sin(a),z);
          if(k===0)ctx.moveTo(v.x,v.y);else ctx.lineTo(v.x,v.y);
        }
        ctx.closePath();ctx.stroke();
      }
      ctx.globalAlpha=1;
      const nextMoon=flight.course.find(e=>e.kind==='moon'&&!flight.seen.has(e.id));
      for(let i=flight.course.length-1;i>=0;i--){
        const e=flight.course[i];if(flight.seen.has(e.id)||e.z-s.z>114)continue;
        const v=pose(e,s.time),q=this.project(v.x,v.y,e.z);if(!q||q.d<2)continue;
        ctx.save();ctx.translate(q.x,q.y);
        if(e.kind==='ring'){
          ctx.strokeStyle='#87ffd3';ctx.lineWidth=Math.max(1,q.k*.10);ctx.beginPath();ctx.arc(0,0,q.k*1.43,0,TAU);ctx.stroke();
          ctx.setLineDash([q.k*.42,q.k*.22]);ctx.lineWidth=Math.max(1,q.k*.07);ctx.beginPath();ctx.arc(0,0,q.k*1.57,0,TAU);ctx.stroke();
        }else if(e.kind==='moon'){
          if(!s.cargo&&e===nextMoon)this.flatMoon(0,0,q.k*1.5);
        }else if(e.kind==='spore'){
          ctx.rotate(v.a);ctx.fillStyle='#ff8050';ctx.beginPath();
          for(let j=0;j<26;j++){const a=j*TAU/26,r=q.k*e.r*(j%2?.67:1.41);const x=Math.cos(a)*r,y=Math.sin(a)*r;j?ctx.lineTo(x,y):ctx.moveTo(x,y);}
          ctx.closePath();ctx.fill();ctx.fillStyle='#8e3349';ctx.beginPath();ctx.arc(0,0,q.k*e.r*.58,0,TAU);ctx.fill();
        }else if(e.kind==='valve'){
          ctx.rotate(-v.a-this.cam.bank);ctx.fillStyle='#ff6b43';ctx.fillRect(-q.k*8,(-e.offset-.20)*q.k,q.k*16,.40*q.k);
        }
        ctx.restore();
      }
      const drawShip=(x,y,z,roll,ghost)=>{
        const p=this.project(x,y,z);if(!p)return;
        ctx.save();ctx.translate(p.x,p.y);ctx.rotate(-roll);ctx.scale(p.k,p.k);
        ctx.fillStyle=ghost?'#a585ef':'#ff6d36';ctx.beginPath();ctx.moveTo(0,-.54);ctx.lineTo(1.48,.28);ctx.lineTo(.52,.20);ctx.lineTo(.29,.42);ctx.lineTo(-.29,.42);ctx.lineTo(-.52,.20);ctx.lineTo(-1.48,.28);ctx.closePath();ctx.fill();
        ctx.fillStyle=ghost?'#e3d5ff':'#eadfbd';ctx.beginPath();ctx.moveTo(0,-.62);ctx.lineTo(.23,.20);ctx.lineTo(-.23,.20);ctx.fill();
        ctx.fillStyle='#24203a';ctx.beginPath();ctx.ellipse(0,-.12,.13,.23,0,0,TAU);ctx.fill();ctx.restore();
      };
      if(flight.echo){const e=flight.echo.current;drawShip(e.x,e.y,e.z+.4,e.roll,true);}
      drawShip(s.x,s.y,s.z,s.roll,false);
      if(s.cargo){const q=this.project(...this.cargoPose(s));if(q)this.flatMoon(q.x,q.y,q.k*.52);}
    }
    flatMoon(x,y,r){
      const c=this.pen;c.fillStyle='#eddfb8';c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
      c.fillStyle='#b5a293';for(const [a,b,n] of [[-.21,-.43,.24],[.36,.17,.29],[-.42,.28,.13],[.42,-.4,.12]]){c.beginPath();c.arc(x+a*r,y+b*r,r*n,0,TAU);c.fill();}
    }
    line(a,b,color,width=1){
      if(!a||!b)return;const c=this.pen;c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();
    }
    overlayFX(flight,dt,reduced){
      const ctx=this.pen,s=flight.state,w=this.w,h=this.h;
      ctx.save();ctx.globalCompositeOperation='lighter';
      for(const p of this.dust){
        const z=this.cam.z+1+((p.z-this.cam.z%112+112)%112);
        const q=this.project(p.x+.33*Math.sin(p.a+s.time*.6),p.y,z);
        if(!q||q.x<0||q.y<0||q.x>w||q.y>h)continue;
        ctx.globalAlpha=clamp((1-q.d/120)*.56+.12,0,.8);
        const col=p.w>.83?'#ffb682':p.w>.46?'#bca9fc':'#b6e9e2';
        if((s.hot>.17||this.reverse)&&!reduced){
          this.line(q,this.project(p.x,p.y,z+1.5+s.hot*2),col,Math.max(.65,q.k*.018));
        }else{
          ctx.fillStyle=col;const size=clamp(q.k*.025, .7, 2.7);ctx.fillRect(q.x,q.y,size,size);
        }
      }
      ctx.globalAlpha=1;
      if(!reduced&&s.hot>.18&&flight.history.length>4){
        const length=Math.min(16,flight.history.length-1);
        for(const side of [-1,1]){
          let last=null;
          for(let i=0;i<length;i++){
            const h=flight.history[flight.history.length-1-i];
            const q=this.project(h.x+side*.54,h.y+.015,h.z-1.78);
            if(!q||q.d<2.0)break;
            ctx.globalAlpha=(1-i/length)*s.hot*.68;
            this.line(last,q,'#fd975f',clamp(q.k*.067,1.3,7));
            this.line(last,q,'#ffdbaf',clamp(q.k*.019,1,2.8));last=q;
          }
        }
        ctx.globalAlpha=1;
      }
      for(let i=this.waves.length-1;i>=0;i--){
        const wave=this.waves[i];wave.age+=dt;
        if(wave.age>.45){this.waves.splice(i,1);continue;}
        if(reduced)continue;
        const q=this.project(wave.x,wave.y,wave.z+wave.age*13);
        if(!q||q.d<1.6)continue;
        ctx.globalAlpha=.42*(1-wave.age/.45);ctx.strokeStyle=wave.color;ctx.lineWidth=Math.max(1,q.k*.035);
        ctx.beginPath();ctx.arc(q.x,q.y,q.k*(1.43+wave.age*3.4),0,TAU);ctx.stroke();
      }
      ctx.globalAlpha=1;
      if(flight.echo){
        const e=flight.echo;let last=null;ctx.globalAlpha=.52;ctx.setLineDash([4,5]);
        for(let j=e.index;j<e.path.length;j+=4){const p=e.path[j],q=this.project(p.x,p.y,p.z+.42);this.line(last,q,'#bc9dff',1.6);last=q;}
        ctx.setLineDash([]);ctx.globalAlpha=1;
      }
      if(s.cargo){
        const q=this.project(...this.cargoPose(s)),ship=this.project(s.x-.44,s.y,s.z-.65);
        ctx.setLineDash([3,3]);this.line(q,ship,'#ffdac3',1.45);ctx.setLineDash([]);
      }
      for(let i=this.fx.length-1;i>=0;i--){
        const p=this.fx[i];p.age+=dt;if(p.age>=p.life){this.fx.splice(i,1);continue;}
        const t=p.age;const q=this.project(p.x+p.vx*t,p.y+p.vy*t,p.z+p.vz*t);
        if(!q)continue;
        ctx.globalAlpha=1-t/p.life;
        const t0=Math.max(0,t-.041);const old=this.project(p.x+p.vx*t0,p.y+p.vy*t0,p.z+p.vz*t0);
        this.line(q,old,p.color,clamp(q.k*.05,.8,3.2));
      }
      ctx.globalAlpha=1;
      // The flight director projects the current line onto the next target's
      // plane. Lining up the small white sight with a ring guarantees a catch.
      const next=flight.course.find(e=>e.z>s.z+.1&&!flight.seen.has(e.id)&&(e.kind==='ring'||(e.kind==='moon'&&!s.cargo)));
      if(next&&next.z-s.z<112&&!this.reverse){
        const q=this.project(s.x,s.y,next.z);
        if(q){
          const size=clamp(q.k*.22,4,10);ctx.globalAlpha=.83;ctx.strokeStyle='#f9ebd8';ctx.lineWidth=1.4;
          for(let k=0;k<4;k++){const a=k*Math.PI/2;ctx.beginPath();ctx.arc(q.x,q.y,size,a+.23,a+1.04);ctx.stroke();}
          ctx.fillStyle='#fff0d6';ctx.fillRect(q.x-1,q.y-1,2,2);
        }
        if(next.kind==='moon'){
          const p=pose(next,s.time),t=this.project(p.x,p.y,next.z),r=clamp(t.k*1.96,18,100);
          ctx.globalAlpha=.93;ctx.strokeStyle='#ffe0a1';ctx.lineWidth=1.5;
          for(let k=0;k<4;k++){const a=k*Math.PI/2;ctx.beginPath();ctx.arc(t.x,t.y,r,a+.20,a+1.13);ctx.stroke();}
          ctx.fillStyle='#ffdfae';ctx.font='12px "Space Mono", monospace';ctx.textAlign='center';ctx.fillText('LUNA  /  '+next.pass,t.x,t.y-r-9);
        }
      }
      ctx.restore();
      if(this.flash>0){ctx.fillStyle='rgba('+this.flashColor+','+this.flash*(reduced?.16:.60)+')';ctx.fillRect(0,0,w,h);}
      if(this.reverse){
        ctx.fillStyle='rgba(127,96,199,.10)';ctx.fillRect(0,0,w,h);
        if(!reduced&&flight.rewind){
          const t=flight.rewind.elapsed/flight.rewind.duration;
          const centre=this.project(s.x,s.y,s.z+8);
          for(let i=0;i<3;i++){
            const r=((1-t+i/3)%1)*Math.hypot(w,h)*.68;
            ctx.strokeStyle='rgba(192,162,245,'+(.16*(1-t))+')';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(centre.x,centre.y,r,0,TAU);ctx.stroke();
          }
        }
      }
    }
    outro(seconds,reduced){
      this.resize();
      const t=reduced?.60:clamp(seconds/4.6,0,1),smooth=t*t*(3-2*t);
      const c=this.cam={x:0,y:0,z:0,bank:0,f:Math.min(1.45,this.w/this.h*1.7),aspect:this.w/this.h,path:path(0),tan:tangent(0)};
      this.fog=[.15,.10,.18];
      const fromScreen=(x,y,z)=>{
        const p=path(z);return [(x-.5)*2*z*c.aspect/c.f-p[0]+c.path[0]+c.tan[0]*z*.63,(.5-y)*2*z/c.f-p[1]+c.path[1]+c.tan[1]*z*.63,z];
      };
      const sx=.25+.55*smooth, sy=.63-.22*smooth-.055*Math.sin(t*Math.PI);
      const ship=fromScreen(sx,sy,8.9+4.2*smooth);
      const orb=fromScreen(sx-.13-.024*Math.sin(t*5),sy+.088+.017*Math.sin(t*8.4),ship[2]+.35);
      const ctx=this.pen;ctx.clearRect(0,0,this.w,this.h);
      if(this.gpu&&this.gpu.homeReady){
        this.sky(seconds,3,1,1);
        const gl=this.gl,p=this.gpu.solid;gl.useProgram(p.id);this.common(p,{time:seconds});
        for(const a of [p.aPos,p.aNormal,p.aColor,p.aGlow])gl.enableVertexAttribArray(a);
        this.boundMesh=null;
        this.mesh('moon',...orb,[.66,.66,.66],[.4,t*1.7,.22],one,1);
        const rotation=[-.04,1.13,-.31+.09*Math.sin(t*7)];
        this.mesh('ship',...ship,one,rotation,one,0);this.mesh('exhaust',...ship,one,rotation,one,0);
        for(const a of [p.aPos,p.aNormal,p.aColor,p.aGlow])gl.disableVertexAttribArray(a);
      }else{
        const img=document.getElementById('home-print');
        ctx.fillStyle='#190e21';ctx.fillRect(0,0,this.w,this.h);
        if(img.naturalWidth){const s=Math.max(this.w/img.naturalWidth,this.h/img.naturalHeight);ctx.drawImage(img,(this.w-img.naturalWidth*s)/2,(this.h-img.naturalHeight*s)/2,img.naturalWidth*s,img.naturalHeight*s);}
        const moon=this.project(...orb),rocket=this.project(...ship);this.flatMoon(moon.x,moon.y,moon.k*.66);
        ctx.save();ctx.translate(rocket.x,rocket.y);ctx.rotate(-.18);ctx.scale(rocket.k,rocket.k);
        ctx.fillStyle='#ff784d';ctx.beginPath();ctx.moveTo(1.6,0);ctx.lineTo(-.8,-.21);ctx.lineTo(-1.3,.60);ctx.lineTo(-.45,.22);ctx.closePath();ctx.fill();
        ctx.fillStyle='#edddbd';ctx.beginPath();ctx.moveTo(1.6,0);ctx.lineTo(.08,-.28);ctx.lineTo(-.85,-.14);ctx.closePath();ctx.fill();ctx.restore();
      }
      const a=this.project(...ship),b=this.project(...orb);
      ctx.save();ctx.strokeStyle='rgba(255,218,154,.78)';ctx.lineWidth=1.4;ctx.setLineDash([4,3]);ctx.beginPath();
      ctx.moveTo(a.x-a.k*.5,a.y+a.k*.12);ctx.quadraticCurveTo((a.x+b.x)/2,(a.y+b.y)/2+8,b.x+b.k*.60,b.y);ctx.stroke();ctx.restore();
    }
  }
  G.Scene=Scene;
})();
