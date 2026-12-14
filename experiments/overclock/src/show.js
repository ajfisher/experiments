'use strict';
// The entire demo is sampled at a musical time, including the first four notes.
function drawBoot(c,t,x,y,drive){
 const s=t;
 const {floor,sin,cos,round,PI,exp}=Math;
 const smooth=(a,b,n)=>{let q=Math.min(1,Math.max(0,(n-a)/(b-a)));return q*q*(3-2*q)};
 c.fillStyle='#09090b';c.fillRect(0,0,480,270);
 c.fillStyle='#f9f6ed';
 function dot(x,y,w=2,h=w){c.fillRect(round(x-w/2),round(y-h/2),w,h)}
 const notes=[0,8,16,24,32,38,42,48,54,56,60,63];
 const tick=s/.1171875;
 let last=0;
 if(tick<64) last=notes.filter(n=>n<=tick).at(-1);
 else last=floor(tick/16)*16+[0,3,6,8,12,15].filter(n=>n<=tick%16).at(-1);
 const hit=exp(-(tick-last)*.8);
 const qx=x*34, qy=y*21;
 if(s<3.75){
   const step=floor(tick/8);
   const sz=4+round(hit*2);
   const a=240+qx, b=135+qy;
    dot(a-9,b-5,sz,sz+3);
    if(step>=1)dot(a+9,b-5,sz,sz+3);
    if(step>=2){dot(a-13,b+5,4);dot(a+13,b+5,4);dot(a,b+9,22,4);}
    if(step>=3){dot(a,b+9,32,4);dot(a-13,b+5,4);dot(a+13,b+5,4);}
   return;
 }
 const amp=1.+drive*.54;
 const w=smooth(3.75,7.5,s);
 const phase=(s-3.75)*3.351032;
 const spread=smooth(8.,12.,s);
 const narrow=smooth(11.7,14.9,s);
 const count=4+floor(w*60+spread*96);
 const trails=floor(9*smooth(5.6,10.,s)*(1-narrow));
 for(let trail=trails;trail>=0;trail--){
   let u=phase-.125*trail;
   c.globalAlpha=trail? .45/(1+trail*.39):1;
   for(let i=0;i<count;i++){
    const f=i/(count-1)-.5;
    const shape=sin(f*PI*(2+2*w)-u*1.5);
    const wave=sin(f*PI*4-u*1.75);
    const tx=(f*(37+415*w)+cos(u+f*6.28)*64*spread*(1-narrow));
    const ty=(shape*(12+36*w+18*hit)+sin(u*1.5+f*PI*6)*spread*42);
    const bend=sin(phase*.5)*spread*(1-narrow)*.62+x*.35;
    const px=tx*cos(bend)-ty*sin(bend);
    const py=tx*sin(bend)+ty*cos(bend);
    dot(240+qx+px*(1-narrow)+f*480*narrow,135+qy+amp*(py*(1-narrow)+wave*28*narrow),round(4-w*2+hit));
   }
 }
 c.globalAlpha=1;
}
// Syncopations are in sixteenths from the start of each tracker bar.
const accents=[
 [0,6,11],[0,7,10,13],[0,6,11],[0,7,10,13],[0,3,6,11,14],[0,3,6,10,13],
 [],[],[0,3,6,8,11,14],[0,3,6,8,11]
];
function attackAt(t){
 const ticks=t*128/15,bar=Math.floor(ticks/16),i=ticks%16;
 if(bar<48||bar>=58)return bar>=62?0:Math.exp(-1.39*(i%4));
 const last=accents[bar-48].findLast(hit=>i>=hit);
 return last===undefined?0:Math.exp(-1.33*(i-last));
}
const commonGL=`#version 300 es
precision highp float;
precision highp int;
uniform float t,boost;
uniform vec3 energy;
uniform float strike;
uniform vec2 mouse,res;
uniform sampler2D noiseTex;
`;
const fullscreenVS=`
out vec2 uv;
void main(){
 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
const mainGL=`
in vec2 uv;
out vec4 outColor;
void main(){
 vec2 p=(uv-.5)*vec2(1.77777778,1.);
 outColor=vec4(max(scene(p),vec3(0.))*.44,1.);
}`;
const vintage=`
uniform sampler2D picture;
vec3 scene(vec2 p){
 vec2 uv=p*vec2(.5625,-1.)+.5;
 float phase=smoothstep(2.,12.,t)*(1.-smoothstep(44.,45.,t));
 vec2 q=uv*2.-1.;
 uv+=.006*phase*q*dot(q,q);
 vec2 pixel=uv*vec2(480.,270.);
 vec2 snap=floor(pixel)+.5;
 // One display pixel of footprint at each edge prevents crawl on scaling.
 vec2 st=(snap+clamp((pixel-snap)/fwidth(pixel),-.5,.5));
 vec3 base=texture(picture,st/vec2(480.,270.)).rgb;
 float scan=cos(6.283185*pixel.y);
 base*=1.-smoothstep(520.,900.,res.y)*(.075+.08*phase)*(.5+.5*scan);
 return base;
}`;
const downFS=`
in vec2 uv;
uniform sampler2D src;
uniform float first;
out vec4 outColor;
void main(){
 vec2 p=1./vec2(textureSize(src,0));
 vec3 c=texture(src,uv).rgb*.25;
 c+=.125*(texture(src,uv+p*vec2(1.,1.)).rgb+texture(src,uv-p*vec2(1.,1.)).rgb+
    texture(src,uv+p*vec2(1.,-1.)).rgb+texture(src,uv-p*vec2(1.,-1.)).rgb);
 c+=.0625*(texture(src,uv+p*vec2(2.,0.)).rgb+texture(src,uv-p*vec2(2.,0.)).rgb+
    texture(src,uv+p*vec2(0.,2.)).rgb+texture(src,uv-p*vec2(0.,2.)).rgb);
 outColor=vec4(max(vec3(0.),c-.185*first)*mix(1.,1.75,first),1.);
}`;
const compositeFS=`
in vec2 uv;
uniform sampler2D src,small,mid,wide,huge;
out vec4 outColor;
vec3 shoulder(vec3 c){
 vec3 hi=max(c-.78,0.);
 return min(c,vec3(.78))+.22*(1.-exp(-hi*4.54545));
}
void main(){
 vec2 q=(uv-.5)*2.;
 float rad=dot(q,q);
 float show=step(45.,t)*(1.-step(116.25,t));
 float end=step(105.,t)*show;
 float hot=step(60.,t)*show;
 float beat=strike;
 float plunge=step(105.,t)*(1.-smoothstep(105.02,105.35,t));
 float orbit=step(90.,t)*(1.-step(101.25,t));
 float boom=orbit*exp(-3.1*max(0.,t-90.));
 float wave=sqrt(rad);
 vec2 at=uv;
 if(orbit>0.||end>0.){
   // Concentric refractive waves travel through the debris on impact.
   float a=max(0.,t-90.);
   float b=max(0.,t-105.);
   float ring=exp(-115.*pow(abs(wave-1.95*a),2.))*boom;
   float thump=exp(-70.*pow(abs(wave-2.8*b),2.))*end*exp(-1.6*b);
   at-=q*(ring*.093+thump*.079);
   float kick=(end*.017+orbit*.01)*beat;
   at-=q*kick;
 }
 vec2 offset=q*(.00015+.00062*show+.00048*hot+.00183*boost+.0029*end*beat+.006*plunge+.0014*orbit*energy.z)*rad;
 vec3 c=texture(src,at).rgb;
 c.r=texture(src,at+offset).r;
 c.b=texture(src,at-offset).b;
 if(end>0.){
    vec3 trail=vec3(0.);
    for(int i=1;i<=5;i++){
     trail+=texture(src,at-q*(.0019+.005*plunge+.003*strike)*float(i)*rad).rgb;
    }
    c=mix(c,trail*.2,min(.63,rad*.31)*(.43+.57*strike));
 }
 c/=.44;
 vec3 bloom=texture(small,uv).rgb*.43+texture(mid,uv).rgb*.65+
   texture(wide,uv).rgb*.79+texture(huge,uv).rgb*1.11;
 float glow=t<15.||t>=116.25?.49:t<45.?.21:t<60.?.64:t<75.?.48:t<90.?.54:.75;
 c+=bloom*glow*(1.+.13*energy.z);
 if(t>103.2&&t<105.){
    // A pinprick of light remains during the suspended beat.
    float k=smoothstep(103.25,104.3,t);
    float pin=exp(-wave*235.)*1.8+.15*exp(-wave*24.);
    vec3 core=pin*vec3(1.8,.62,.32)+vec3(1.,.34,.5)*.34*exp(-abs(q.y)*670.-abs(q.x)*15.);
    c=mix(c,core,k);
 }
 if(t>=116.25)c*=1.-smoothstep(127.08,127.42,t);
 c*=1.-rad*(.082+.064*hot);
 // Hard stops in the score, one beat before each new movement.
 float local=mod(t,15.);
 if((t>=30.&&t<45.)||(t>=75.&&t<90.)){
   c*=1.-smoothstep(14.53,14.75,local)*.95;
 }
 float grain=texture(noiseTex,(gl_FragCoord.xy+floor(t*60.)*vec2(91.,47.))/256.).x-.5;
 c=shoulder(c)+grain*(.015+.017*hot)*(1.-smoothstep(126.,127.,t));
 outColor=vec4(c,1.);
}`;
function makeShow(canvas){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false});
 if(!gl)throw Error('WebGL 2 is unavailable. Enable hardware acceleration and reload.');
 const pixel=document.createElement('canvas');
 pixel.width=480;pixel.height=270;
 const ctx=pixel.getContext('2d',{alpha:false});
 const flat=gl.createVertexArray();
 gl.bindVertexArray(flat);
 function shader(type,code){
  const obj=gl.createShader(type);
  gl.shaderSource(obj,commonGL+code);gl.compileShader(obj);return obj;
 }
 function compile(fs,vs=fullscreenVS){
  const p=gl.createProgram();
  const vertex=shader(gl.VERTEX_SHADER,vs),fragment=shader(gl.FRAGMENT_SHADER,fs);
  gl.attachShader(p,vertex);gl.attachShader(p,fragment);gl.linkProgram(p);
  return {p,vertex,fragment,u:{}};
 }
 const programs=[vintage,sunset,reactor,water,gravity,cathedral,afterglow].map(s=>compile(s+mainGL));
 const points=compile(motesFS,motesVS);
 const mesh=compile(meshFS,meshVS), down=compile(downFS),post=compile(compositeFS);
 for(const o of [...programs,mesh,down,post,points]){
  if(!gl.getProgramParameter(o.p,gl.LINK_STATUS)){
   throw Error('Shader '+programs.indexOf(o)+' '+gl.getShaderInfoLog(o.vertex)+' '+gl.getShaderInfoLog(o.fragment)+' '+gl.getProgramInfoLog(o.p));
  }
  gl.deleteShader(o.vertex);gl.deleteShader(o.fragment);
  for(let i=0;i<gl.getProgramParameter(o.p,gl.ACTIVE_UNIFORMS);i++){
    const name=gl.getActiveUniform(o.p,i).name;
    o.u[name]=gl.getUniformLocation(o.p,name);
  }
 }
 const ico=installIco(gl,mesh.p);
 const ship=installInterceptor(gl);
 function tex(w,h,bytes=null,repeat=false){
  const o=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,o);
  for(let id of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,id,gl.LINEAR);
  for(let id of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,id,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
  return o;
 }
 let seed=0x1234567;
 const noise=tex(256,256,Uint8Array.from({length:256*256*4},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed>>>24}),true);
 const screen=tex(480,270);
 let targets=[],depth,w,h;
 function resize(width,height){
  if(w===width&&h===height)return;
  for(const r of targets){gl.deleteFramebuffer(r.fbo);gl.deleteTexture(r.img)}
  if(depth)gl.deleteRenderbuffer(depth);
  canvas.width=w=width;canvas.height=h=height;
  targets=[];
  for(let i=0;i<6;i++){
    const tw=w>>i,th=h>>i,img=tex(tw,th);
    const fbo=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,img,0);
    if(!i){
      depth=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    }
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error('Failed to allocate frame');
    targets.push({fbo,img,tw,th});
  }
 }
 function draw(t,mx=0,my=0,boost=0){
  const stage=t<45?0:t<60?1:t<75?2:t<90?3:t<105?4:t<116.25?5:6;
  const frame=Math.min(bands.length-3,Math.floor(t*60)*3);
  const bass=bands.charCodeAt(frame)/255,level=bands.charCodeAt(frame+1)/255,treble=bands.charCodeAt(frame+2)/255;
  const hit=attackAt(t);
  function use({p,u},r){
   gl.bindFramebuffer(gl.FRAMEBUFFER,r?r.fbo:null);
   gl.viewport(0,0,r?r.tw:w,r?r.th:h);
   gl.useProgram(p);
   if(u.t)gl.uniform1f(u.t,t);
   if(u.energy)gl.uniform3f(u.energy,bass,level,treble);
   if(u.strike)gl.uniform1f(u.strike,hit);
   if(u.res) gl.uniform2f(u.res,w,h);
   if(u.mouse)gl.uniform2f(u.mouse,mx,my);
   if(u.boost)gl.uniform1f(u.boost,boost);
   return u;
  }
  function bind(location,num,texture){
   gl.activeTexture(gl.TEXTURE0+num);gl.bindTexture(gl.TEXTURE_2D,texture);
   gl.uniform1i(location,num);
  }
  function quad(){gl.drawArrays(gl.TRIANGLES,0,3)}
  gl.bindVertexArray(flat);
  let u=use(programs[stage],targets[0]);
  if(stage===0){
    ctx.save();
    if(t<15)drawBoot(ctx,t,mx,my,boost);
    else drawPixels(ctx,t,mx,my,boost,treble);
    ctx.restore();
    bind(u.picture,1,screen);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
  }
  if(u.noiseTex)bind(u.noiseTex,0,noise);
  quad();
  if(stage===1||stage===4){
    u=use(mesh,targets[0]);
    gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);
    if(stage===1){
      gl.uniform1i(u.mode,0);
      gl.drawArrays(gl.TRIANGLES,0,48*52*6);
    }
    gl.bindVertexArray(ico);
    gl.uniform1i(u.mode,stage===1?1:2);
    gl.drawArraysInstanced(gl.TRIANGLES,0,60,stage===1?13:2300);
    gl.bindVertexArray(flat);
    gl.disable(gl.DEPTH_TEST);
  }
  if(stage===1||stage===2){
    ship(t,mx,my,boost,w,h,level);
    gl.bindVertexArray(flat);
  }
  if(stage===6&&t<123.81){
    use(points,targets[0]);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    gl.drawArraysInstanced(gl.POINTS,0,53120,t>119.65&&t<123.67?6:1);
    gl.disable(gl.BLEND);
  }
  for(let i=1;i<targets.length;i++){
    u=use(down,targets[i]);gl.uniform1f(u.first,i===1?1:0);
    bind(u.src,0,targets[i-1].img);quad();
  }
  u=use(post,null);
  bind(u.src,0,targets[0].img);
  bind(u.small,1,targets[1].img);bind(u.mid,2,targets[2].img);
  bind(u.wide,3,targets[3].img);bind(u.huge,4,targets[5].img);bind(u.noiseTex,5,noise);
  quad();
 }
 return {gl,resize,draw};
}
