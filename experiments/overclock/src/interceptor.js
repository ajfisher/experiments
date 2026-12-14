// The pink-and-white sprite from the waterfront, rebuilt from cross sections.
// Camera space looks down +Z. All four shots sample the same static vertex array.
function installInterceptor(gl) {
  const data = [];
  const paint = (hex, kind=0) => [(hex>>16)/255, (hex>>8&255)/255, (hex&255)/255, kind];
  const white=paint(0xffeff5), pearl=paint(0xb7adc9), pink=paint(0xff2774);
  const rouge=paint(0xa61157), navy=paint(0x17102e), black=paint(0x09081a);
  const metal=paint(0x564a72,2), titanium=paint(0x9684a2,2), glass=paint(0x123460,1);
  const fire=paint(0xff1b5b,3), amber=paint(0xff7723,3), cold=paint(0x4affd0,3);
  const hot=paint(0xffd5aa,3);
  const vert=(p,c,u=0,v=0)=>data.push(...p,...c,u,v);
  function tri(c,a,b,d) {vert(a,c);vert(b,c);vert(d,c)}
  function quad(c,a,b,d,e) {tri(c,a,b,d);tri(c,a,d,e)}
  const sides=[-1,1];

  // Each fuselage station describes a keel, hard chine, shoulder and top ridge.
  function hull(x, stations, paints) {
    for(const sign of sides) {
      let prev;
      for(const [z,w,top,bottom] of stations) {
        const edge=[[0,0],[.55,.05],[.91,.28],[1,.38],[.97,.51],[.79,.78],[.42,1],[0,1]]
          .map(([u,v])=>[x+sign*u*w, top+(bottom-top)*v, z]);
        for(let i=0;i<7;i++) {
          if(prev)quad(paints[i],prev[i],edge[i],edge[i+1],prev[i+1]);
          if(!prev||z===stations[stations.length-1][0])tri(navy,[x,(top+bottom)/2,z],edge[i],edge[i+1]);
        }
        prev=edge;
      }
    }
  }
  hull(0,[[-1.93,.47,.31,-.36],[-1.51,.70,.418,-.43],[-.89,.8,.46,-.47],
    [.38,.78,.39,-.37],[1.39,.55,.235,-.24],[2.95,.13,.061,-.1],[3.37,.022,.017,-.038]],
    [white,white,pearl,pink,rouge,metal,navy]);
  // Brass polarisation line on the blue glass, and a shadowed canopy surround.
  hull(0,[[-.84,.38,.48,.3],[-.46,.48,.728,.31],[.39,.455,.748,.28],[1.57,.32,.23,.16]],
    [navy,navy,metal,navy,black,black,black]);
  hull(0,[[-.51,.29,.715,.48],[-.31,.448,.777,.38],[.32,.446,.793,.36],
    [1.438,.31,.298,.22]], [glass,glass,glass,cold,metal,black,black]);
  hull(0,[[-1.94,.25,.405,.15],[-1.54,.34,.524,.22],[-.79,.24,.523,.36],[-.5,.16,.468,.37]],
    [metal,navy,white,pink,navy,navy,black]);

  // Swept wings and outward-canted vertical stabilisers share a faceted
  // aerofoil. The racing stripes and their bevels continue around the tips.
  function foil(side, ribs, fin) {
    let prev;
    for(const [x,y,lead,trail,h] of ribs) {
      const profile=[[0,0],[.07,.48],[.19,.96],[.46,1],[.68,.74],[.74,.69],[.9,.44],
        [1,.18],[1,-.32],[.8,-.73],[.4,-1],[.1,-.53],[0,0]];
      const strip=[pearl,white,white,pink,rouge,metal,navy,fire,black,metal,navy,pearl];
      const pts=profile.map(([k,j])=>[side*(x+(fin?j*h:0)),y+(fin?0:j*h),lead+(trail-lead)*k]);
      if(prev)for(let i=0;i<strip.length;i++)quad(strip[i],prev[i],pts[i],pts[i+1],prev[i+1]);
      if(!prev||x===ribs[ribs.length-1][0])for(let i=0;i<strip.length;i++)
        tri(i===3?fire:navy,[side*x,y,(lead+trail)/2],pts[i],pts[i+1]);
      prev=pts;
    }
  }
  for(const s of sides) {
    foil(s,[[.42,-.14,1.22,-1.47,.155],[1.07,-.138,.68,-1.9,.14],
      [1.92,-.285,-.65,-2.23,.102],[2.55,-.255,-1.34,-2.35,.06]],false);
    foil(s,[[.54,.158,-.39,-1.69,.074],[.84,.585,-1.02,-1.88,.055],
      [1.31,1.111,-1.94,-2.49,.025]],true);
    const p=(x,y,z)=>[x*s,y,z];
    // Side fairing with louvres, cheek lamp and service stripe.
    hull(.788*s,[[-1.76,.18,.064,-.304],[-1.45,.265,.19,-.25],[-.68,.213,.155,-.22],
      [.43,.061,.002,-.18]], [navy,metal,titanium,navy,black,rouge,navy]);
    for(let i=0;i<5;i++) {
      const z=-1.39+.134*i, y=.194-.0057*i;
      quad(i===0?amber:titanium,p(.676,y,z),p(.897,y,z-.064),p(.897,y,z),p(.676,y,z+.064));
    }
    quad(amber,p(.75,-.046,.51),p(.65,-.039,1.08),p(.65,-.077,1.08),p(.75,-.091,.51));
    for(let i=0;i<4;i++) {
      const z=-1.72+.155*i;
      quad(i===3?cold:navy,p(.125,.538,z),p(.215,.497,z),p(.215,.497,z+.053),p(.125,.538,z+.053));
    }
    // Raised outboard engine spines.
    hull(2.127*s,[[-2.31,.224,-.074,-.422],[-2.116,.275,.006,-.446],
      [-1.554,.245,.017,-.412],[-.586,.076,-.228,-.326]],
      [white,pink,pearl,rouge,navy,metal,navy]);
    quad(amber,p(2.083,.022,-1.994),p(2.159,.022,-1.994),p(2.159,.024,-1.63),p(2.083,.024,-1.63));
    tri(fire,p(2.55,-.242,-2.3),p(2.55,-.2,-1.76),p(2.53,-.25,-1.4));
  }

  const jets=[[0,-.024,-2.397,.505,.352],[-2.127,-.252,-2.54,.251,.19],[2.127,-.252,-2.54,.251,.19]];
  for(const [x,y,z,w,h] of jets) {
    // Deep, stepped octagonal sockets with a dark recess behind the lip.
    const ring=(r,d)=>[[-.61,1],[.61,1],[1,.5],[1,-.54],[.6,-1],[-.6,-1],[-1,-.54],[-1,.5]]
      .map(([a,b])=>[x+w*a*r,y+h*b*r,z+d*w]);
    let prev=ring(.92,1.29);
    for(const [radius,offset,color] of [[1.12,.846,metal],[1.12,.716,white],[1.03,.68,navy],
      [1.03,.35,metal],[1.08,.29,titanium],[1.08,.09,navy],[.97,0,pink],[.802,0,fire],
      [.73,.088,black],[.73,.21,rouge],[.6,.23,amber],[0,.28,hot]]) {
      const r=ring(radius,offset);
      for(let i=0;i<8;i++)quad(color,prev[i],r[i],r[(i+1)%8],prev[(i+1)%8]);
      prev=r;
    }
  }
  const solid=data.length/9;
  // The translucent pass draws a projected, tapered plume from each emitter.
  // Each strip has enough stations to curl into the previous part of the turn.
  for(const [x,y,z,w] of jets) {
    const tail=[w,0,0,4], flare=[w,0,0,5], p=[x,y,z-.014];
    for(let i=0;i<20;i++) {
      const a=i/20,b=(i+1)/20;
      vert(p,tail,a,-1);vert(p,tail,b,-1);vert(p,tail,a,1);
      vert(p,tail,b,1);vert(p,tail,a,1);vert(p,tail,b,-1);
    }
    for(const [u,v] of [[-1,-1],[1,-1],[-1,1],[-1,1],[1,-1],[1,1]])vert(p,flare,u,v);
  }

  const vs=`#version 300 es
    precision highp float;
    layout(location=0) in vec3 point;
    layout(location=1) in vec4 paint;
    layout(location=2) in vec2 param;
    uniform vec3 pose, center;
    uniform float aspect, drive, t;
    out vec3 pos, objectP;
    out vec2 st;
    flat out vec4 material;
    mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
    vec3 orient(vec3 p){
      p.xy=turn(pose.x)*p.xy;
      p.zy=turn(pose.y)*p.zy;
      p.zx=turn(pose.z)*p.zx;
      return p;
    }
    void main(){
      objectP=point;
      pos=orient(point)+vec3(0.,0.,center.z);
      material=paint; st=param;
      if(paint.w==4.){
        vec3 dir=orient(vec3(0.,0.,-1.));
        float u=param.x;
        float len=min((2.44+drive*3.64)*(.76+paint.x),.68*pos.z/max(.12,-dir.z));
        vec2 side=normalize(vec2(-dir.y,dir.x)+vec2(.0001));
        pos+=dir*u*len;
        pos.xy+=side*(.18*sin(pose.x)*len*u*u +
          paint.x*param.y*1.14*(1.-.83*u)*(1.+.071*sin(65.*u-39.*t)));
      }else if(paint.w==5.){
        pos.xy+=param*paint.x*vec2(4.9,1.76);
        pos.z-=.018;
      }
      gl_Position=vec4((pos.xy*.718+center.xy*pos.z)*vec2(2./aspect,2.),pos.z-.2,pos.z);
    }`;
  const fs=`#version 300 es
    precision highp float;
    in vec3 pos, objectP;
    in vec2 st;
    flat in vec4 material;
    uniform float t, drive;
    out vec4 outColor;
    void main(){
      vec3 c;
      float kind=material.w;
      if(kind==4.){
        float u=st.x, d=abs(st.y);
        float shock=.78+.22*cos(57.*u-19.*t);
        float core=exp(-d*d*13.)*shock;
        float edge=pow(max(0.,1.-d*d),3.);
        c=(vec3(1.,.036,.238)*edge+vec3(1.,.79,.49)*core*(1.7-u))*
          (1.-smoothstep(.03,1.,u))*(.9+.62*drive);
      }else if(kind==5.){
        float a=exp(-10.*dot(st,st));
        float streak=exp(-abs(st.y)*39.-st.x*st.x*4.8);
        c=(vec3(1.,.03,.214)*a+vec3(1.,.36,.2)*streak)*(.75+.65*drive);
      }else if(kind==3.){
        c=material.rgb*(1.57+.37*drive);
      }else{
        vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
        vec3 view=normalize(pos);
        if(dot(n,view)>0.)n=-n;
        vec3 r=reflect(view,n);
        float fres=pow(1.-clamp(-dot(view,n),0.,1.),3.);
        float inside=step(60.,t);
        float phase=(t-60.)*4.2+objectP.z*.49;
        vec3 light=normalize(mix(vec3(-.55,.89,.28),vec3(cos(phase),sin(phase),.39),inside));
        float diff=max(0.,dot(n,light));
        float gloss=pow(max(0.,dot(r,light)),31.);
        float line=pow(max(0.,cos(11.*r.y+2.*r.x+t*1.5)),18.);
        float metal=step(1.5,kind);
        vec3 lamp=mix(vec3(1.,.78,.72),vec3(1.,.36,.44),inside);
        c=material.rgb*(vec3(.36,.315,.51)+.32*n.y+lamp*diff*.49);
        c+=vec3(.34,.13,.37)*max(-n.y,0.)*.44;
        c+=lamp*(gloss*.7+fres*.27+line*(.054+.32*metal));
        c+=vec3(.87,.08,.32)*pow(max(0.,-r.y),9.)*(.12+.24*metal);
        if(kind==1.){
          float bank=smoothstep(-.15,.85,r.y+.23*r.x);
          c=vec3(.037,.047,.19)+bank*vec3(.061,.49,.52)+
            vec3(.42,1.,.9)*(line*.31+gloss+.42*fres);
        }
        c+=vec3(.34,.012,.061)*smoothstep(1.85,2.6,-objectP.z)*(.45+drive);
      }
      outColor=vec4(max(c,vec3(0.))*.44,kind>=4.?0.:1.);
    }`;
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error('Racer: '+gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Racer: '+gl.getProgramInfoLog(program));
  const loc={};
  for(const name of ['center','pose','drive','t','aspect'])loc[name]=gl.getUniformLocation(program,name);
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
  for(const [slot,size,offset] of [[0,3,0],[1,4,3],[2,2,7]]) {
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot,size,gl.FLOAT,false,36,offset*4);
  }
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER,null);

  // Song second, lens shift X/Y, range, bank, pitch, yaw, throttle.
  const shots=[
    [[45,-.99,-.235,8.1,-.32,.12,1.19,.69],
     [45.62,-.285,-.196,8.78,-.48,.26,.64,.52],
     [46.29,.115,-.175,10.43,-.24,.31,.22,.31],
     [46.99,.364,-.228,9.26,.48,.34,-.09,.2],
     [47.67,.119,-.275,10.65,.29,.26,-.32,.46],
     [48.29,-.345,-.19,12.74,.63,.29,-.65,.94],
     [48.88,-1.88,.11,14.53,.95,.15,-1.13,1]],
    [[56.25,1.62,-.22,8.2,.58,.12,-1.15,.77],
     [56.88,.415,-.25,9.38,.38,.23,-.77,.61],
     [57.48,-.082,-.253,10.51,.14,.31,-.21,.44],
     [58.13,-.308,-.25,11.77,-.38,.26,.185,.21],
     [58.96,.063,-.251,8.92,-.37,.3,.44,.57],
     [59.58,.236,-.173,10.49,.26,.35,-.14,.77],
     [60,.105,-.082,16.7,.48,.28,-.25,1],
     [60.44,.015,.005,32,.91,.12,-.14,.87],
     [60.81,-.009,.019,88,1.38,.09,-.13,.1]],
    [[63.75,-1.47,.16,7.16,-.28,.07,1.27,.93],
     [64.23,-.373,.174,8.44,-.41,.21,.91,.6],
     [64.76,.242,.225,11.75,-.65,.13,.51,.4],
     [65.15,.51,.191,9.44,-1.06,.1,.83,.88],
     [65.72,2.43,.27,8.15,-.63,.15,1.32,1]],
    [[68.35,1.57,-.279,7.14,.43,.21,-1.21,.92],
     [68.96,.345,-.187,8.42,.62,.261,-.73,.49],
     [69.53,-.115,-.207,9.7,1.12,.247,-.296,.44],
     [70.09,-.351,-.089,10.26,3.75,.173,.065,.55],
     [70.65,-.177,.151,13.77,6.08,.19,.279,.84],
     [71.17,.369,.165,11.03,5.83,.43,.71,.88],
     [71.87,2.48,.397,7.76,6.04,.39,1.21,1]]
  ];
  return (t,mx,my,boost,width,height,level)=>{
    const path=shots.find(a=>a[0][0]<=t&&a[a.length-1][0]>=t);
    if(!path)return;
    // Hermite interpolation with derivatives in seconds, including the roll.
    let i=1;
    while(path[i][0]<t)i++;
    const a=path[Math.max(0,i-2)],b=path[i-1],c=path[i],d=path[Math.min(path.length-1,i+1)];
    const dt=c[0]-b[0],u=(t-b[0])/dt;
    const key=j=>b[j]+(c[j]-b[j])*u*u*(3-2*u)+dt*u*(1-u)*
      ((1-u)*(c[j]-a[j])/(c[0]-a[0])-u*(d[j]-b[j])/(d[0]-b[0]));
    const kick=Math.exp(-6*(t*32/15%1));
    const thrust=key(7)+.56*boost+.105*kick+.164*level;
    const z=key(3)+(t>60.49&&t<=60.81?Math.pow((t-60.49)/.32,5)*590:0);
    const steer=Math.min(1,12/z);
    gl.bindVertexArray(vao);
    gl.useProgram(program);
    gl.uniform1f(loc.aspect,width/height);
    gl.uniform1f(loc.t,t);
    gl.uniform1f(loc.drive,thrust);
    gl.uniform3f(loc.pose,key(4)-mx*.43,key(5)-my*.22,key(6)+mx*.24);
    gl.uniform3f(loc.center,key(1)+.184*mx*steer,key(2)-.104*my*steer,z*(1+.12*boost));
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES,0,solid);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES,solid,data.length/9-solid);
    gl.depthMask(true);
    gl.blendFunc(gl.ONE,gl.ZERO);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(null);
  };
}
