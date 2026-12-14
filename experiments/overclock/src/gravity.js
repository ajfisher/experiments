// A geodesic-like integration bending the rays through a turbulent accretion disc.
const gravity = `
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float n(vec2 p){
 vec2 f=fract(p);
 return textureLod(noiseTex,(floor(p)+f*f*(3.-2.*f)+.5)/256.,0.).r;
}
float cloud(vec2 p){
 float f=0.,w=.56;
 for(int j=0;j<6;j++){ f+=n(p)*w; p=mat2(1.72,1.13,-1.13,1.72)*p; w*=.51; }
 return f;
}
float tm;
vec3 amber=vec3(1.,.384,.106);
vec3 fire=vec3(.94,.077,.235);
vec3 sky(vec3 v){
 vec2 q=vec2(atan(v.z,v.x),asin(clamp(v.y,-1.,1.)));
 vec3 c=vec3(.01,.004,.021);
 vec3 m=v;
 m.yz=rot(.6)*m.yz;
 float d=cloud(m.xy*2.1+m.z*1.3+11.);
 float l=cloud(v.xy*8.+v.z*2.3+d*1.6);
 float g=pow(clamp(1.-abs(m.y+.44*d),0.,1.),3.);
 c+=mix(vec3(.085,.045,.17),vec3(.78,.083,.22),l)*g*d*(l+.22);
 c+=vec3(.16,.225,.35)*l*l;
 c*=.44+.7*smoothstep(.22,.77,d);
 for(int j=0;j<3;j++){
    float i=float(j);
    vec2 p=q*(94.+90.*i);
    vec4 z=textureLod(noiseTex,(floor(p)+.5)/256.,0.);
    vec2 delta=fract(p)-.22-.56*z.xy;
    float str=exp(-dot(delta,delta)*(68.+32.*i))*smoothstep(.922,1.,z.z);
    c+=str*mix(vec3(1.,.43,.27),vec3(.57,.79,1.),z.w)*(1.42-i*.38);
 }
 return c;
}
vec4 disk(vec3 p,float dis){
 float r=length(p.xz);
 float a=atan(p.x,p.z);
 float orbit=tm*.92;
 vec2 dir=rot(orbit*.72+3.2*log(r)+orbit*1.8/r)*(p.xz/r);
 float turbulence=cloud(dir*2.+r*.63+1.3);
 vec2 band=vec2(r*8.+turbulence*1.18,0.)+dir*1.18;
 float lumps=cloud(band);
 float grains=n(band*vec2(9.,3.));
 float grit=n(band*vec2(22.,16.));
 float plasma=mix(.36,1.52,lumps)*(.54+.34*grains+.16*grit)+.31*turbulence;
 float streak=sin(41.*r+9.*turbulence+4.*lumps+sin(a*16.+tm*1.8)*.16);
 plasma*=.86+streak*.14;
 float inner=smoothstep(1.68,1.89,r);
 float edge=1.-smoothstep(3.3,8.,r+2.*turbulence);
 float doppler=1.-p.x/r*.46;
 float heat=clamp((4.55-r)*.33,0.,1.)*doppler;
 vec3 glow=mix(vec3(.48,.025,.153),fire,heat);
 glow=mix(glow,amber,smoothstep(.28,.96,heat));
 glow=mix(glow,vec3(1.,.86,.67),smoothstep(.81,1.42,heat)*plasma);
 float ripple=exp(-3.25*abs(r-1.9-6.8*fract(tm/1.875)));
 float amount=plasma*plasma*(.38+heat)*(1.+.32*energy.x+.21*strike+.53*ripple);
 vec3 col=glow*amount;
 col+=vec3(1.,.71,.47)*exp(-abs(1.94-r)*9.)*1.08;
 col+=fire*exp(-abs(2.68-r)*7.)*.29;
 return vec4(col,clamp(edge*inner*(.64+.56*plasma),0.,1.));
}
vec3 scene(vec2 p){
 tm=t-90.;
 float bar=tm/1.875;
 float plunge=smoothstep(11.24,14.28,tm);
 float pulse=.79*strike+.21*energy.x;
 float bank=-.33+.49*sin(tm*.42)-plunge*2.2+mouse.x*.45;
 float snap=exp(-tm*4.65);
 p*=1.+snap*.95;
 p.y*=1.+1.72*plunge*plunge;
 bank+=.052*strike*sin(2.7*tm);
 float tilt=.22+.35*sin(.53*tm+.8)+mouse.y*.29;
 p=rot(bank)*p;
 p.x+=.21*sin(tm*.44)*(1.-plunge);
 p.y-=.078*cos(tm*.62);
 vec3 ro=vec3(0.,0.,-mix(8.15+2.*cos(tm*.66),2.4,plunge));
 vec3 rd=normalize(vec3(p,1.0-.071*pulse-.17*boost+.14*sin(tm*1.4)));
 ro.yz=rot(tilt)*ro.yz;rd.yz=rot(tilt)*rd.yz;
 ro.xz=rot(tm*.16)*ro.xz;rd.xz=rot(tm*.16)*rd.xz;
 vec3 v=ro;
 float visibility=1.,halo=0.,nearest=100.;
 vec3 col=vec3(0.);
 for(int i=0;i<64;i++){
   float d=length(v);
   nearest=min(nearest,d);
   if(d<.89){visibility=0.;nearest=.89;break;}
   if(d>15.||visibility<.01)break;
   float stepSize=.135*d;
   vec3 dir=v/d;
   vec3 acc=dir-dot(dir,rd)*rd;
   rd=normalize(rd-acc*.83*stepSize/(d*d));
   vec3 next=v+stepSize*rd;
   if(next.y*v.y<=0.){
      vec3 pos=mix(v,next,abs(v.y)/(abs(v.y)+abs(next.y)+.000001));
      vec4 hit=disk(pos,d);
      col+=hit.rgb*hit.a*visibility;
      visibility*=1.-hit.a;
   }
   float haze=exp(-abs(v.y)*5.-abs(d-2.52)*.83)*smoothstep(.9,1.45,d);
   halo+=haze*stepSize*visibility;
   col+=visibility*stepSize*.052*fire*exp(-abs(d-1.04)*6.)*smoothstep(.92,1.2,d);
   v=next;
 }
 col+=visibility*sky(rd);
 col+=halo*vec3(.36,.053,.023)*(.86+boost+energy.x*.38);
 col+=amber*exp(-abs(nearest-1.02)*9.)*.25;
 col+=vec3(.31,.027,.071)*exp(-abs(p.y)*15.)*smoothstep(.18,.4,abs(p.x))*.35;
 col+=vec3(1.,.32,.16)*snap*.63;
 col+=vec3(1.,.53,.16)*exp(-abs(p.y)*110.)*(.08+.18*energy.z)*(.3+abs(p.x));
 col=mix(col,vec3(.045,.004,.065),smoothstep(14.85,15.,tm));
 return col;
}`;

// At bar 56 the camera goes through the singularity. Each fold of the
// distance field is lit by its own travelling wavefront.
const cathedral = `
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float clock, bass, phase, screw;
vec2 path(float z){return vec2(.72*sin(z*.34)+.42*cos(z*.65),1.06*cos(z*.25));}
vec3 flare;
vec3 map(vec3 p){
 float section=floor(p.z/2.+.5);
 p.xy-=path(p.z);
 p.xy=rot(screw+sin(p.z*.28+clock)*.33+section*.087)*p.xy;
 float r=length(p.xy);
 float sector=3.14159265/(6.+phase*2.);
 float a=abs(mod(atan(p.y,p.x)+sector,sector*2.)-sector);
 p.xy=r*vec2(cos(a),sin(a));
 p.x-=2.58+.34*sin(section*.47+clock*1.4)+.15*bass;
 p.z=mod(p.z+1.,2.)-1.;
 p.y=abs(p.y)-.35;
 vec3 q=p;
 float sc=1.;
 float trap=8.;
 for(int i=0;i<4;i++){
   q=abs(q);
   if(q.x<q.y)q.xy=q.yx;
   if(q.y<q.z)q.zy=q.yz;
   if(q.x<q.y)q.xy=q.yx;
   q=q*2.19-vec3(1.18,.755,.54);
   q.yz=rot(.39+.175*sin(clock*1.5)+.2*phase)*q.yz;
   trap=min(trap,abs(q.x)+.28*abs(q.y));
   sc*=2.19;
 }
 float d=(max(max(abs(q.x),abs(q.y)),abs(q.z))-.63)/sc;
 float edge=abs(max(abs(p.y),abs(p.z))-.68)-.011;
 float beam=max(edge,abs(p.x+.97)-.012);
 float band=max(abs(r-1.31)-.013,abs(p.z)-.017);
 beam=min(beam,band);
 float led=step(beam,d);
 float id=trap+led*4.;
 float shine=exp(-max(beam,0.)*27.);
 return vec3(min(beam,d),id,shine);
}
vec3 scene(vec2 p){
 clock=t-105.;
 float bt=clock*(128./60.);
 phase=step(8.,bt)+step(16.,bt);
 float rush=smoothstep(7.,11.25,clock);
 bass=strike;
 float launch=exp(-clock*6.);
 float roll=sin(bt*1.57)*bass*.072*(1.-smoothstep(7.,8.,bt));
 p=rot(roll)*p*(1.+.83*launch);
 float z=clock*5.15+clock*clock*.52+boost*1.3+1.4*(1.-launch);
 screw=.37*sin(clock*.81);
 vec3 ro=vec3(path(z)+mouse*vec2(.35,-.35),z);
 vec3 f=normalize(vec3(path(z+1.45)-ro.xy,1.45));
 vec3 right=normalize(cross(vec3(0.,1.,0.),f)), up=cross(f,right);
 p=rot(.57*clock+sin(clock*1.62)*.44+2.5*rush+mouse.x*.44)*p;
 vec3 dir=normalize(f*(.75-.116*bass-.153*boost-.184*rush)+right*p.x+up*p.y);
 vec3 sum=vec3(0.);
 float d=.03;
 vec3 h;
 vec3 hit;
 float ramp=clock*.84+phase*2.;
 vec3 hot=mix(vec3(1.,.032,.25),vec3(1.,.34,.054),.5+.5*sin(ramp));
 vec3 cold=mix(vec3(.18,.22,1.),vec3(.21,1.,.72),.5+.5*sin(ramp*1.5));
 for(int i=0;i<66;i++){
    hit=ro+d*dir; h=map(hit);
    float wave=.5+.5*cos(hit.z*1.5-clock*12.);
    vec3 ink=mix(hot,cold,wave*wave);
    sum+=ink*(.018*h.z*(.68+.92*wave)+.006*exp(-abs(h.x)*9.))*exp(-d*.06);
    if(h.x<.001+d*.0005||d>23.) break;
    d+=max(.001,.72*h.x);
 }
 vec3 col=vec3(.027,.008,.063);
 if(d<23.&&h.x<.008+d*.0006){
  vec2 e=vec2(.002+d*.00034,0.);
  vec3 n=normalize(vec3(map(hit+e.xyy).x,map(hit+e.yxy).x,map(hit+e.yyx).x)-h.x+1e-6);
  float rim=pow(1.-abs(dot(n,dir)),3.);
  float flow=.5+.5*sin(hit.z*1.49-clock*12.);
  vec3 c=mix(hot,cold,flow);
  vec3 refl=reflect(dir,n);
  vec3 l=normalize(vec3(path(hit.z+1.),hit.z+1.)-hit);
  float diff=max(dot(n,l),0.);
  float spec=pow(max(dot(refl,l),0.),13.);
  col=c*(.052+diff*.28+.53*rim)+vec3(.7,.74,.84)*spec*1.65;
  col+=c*pow(abs(refl.y),12.)*.36;
  if(h.y>3.)col=(c+.37)*(.67+bass+.61*flow);
  else if(h.y<.065)col+=c*(.45+flow)*.76;
  col*=exp(-.058*d);
 }
 col+=sum*(.93+.76*bass+.34*energy.z);
 col*=.80+.21*energy.x;
 float r=length(p);
 float streaks=atan(p.y,p.x);
 vec2 scatter=vec2(streaks*108.,floor(r*2.));
 float rays=textureLod(noiseTex,(floor(scatter)+.5)/256.,0.).x;
 float streak=smoothstep(.84,.998,rays)*smoothstep(.25,.71,r)*(.18+energy.z);
 col+=mix(hot,cold,rays)*streak*(bass+launch+.71*rush);
 col+=mix(hot,cold,rush)*pow(min(1.,d/18.),2.)*(.52+.33*bass);
 col+=vec3(1.,.72,.84)*(.007+.012*rush)/(.02+dot(p,p));
 col+=hot*exp(-abs(p.y)*22.)*.13;
 // Let the last beat close up around a white core, which bursts on 116.25.
 float pull=smoothstep(10.78,11.25,clock);
 col*=1.+rush*.09-pull*.76;
 col+=vec3(1.,.66,.76)*pull*exp(-r*r*5.)*1.45;
 return col;
}`;
