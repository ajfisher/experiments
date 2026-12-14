// Forty bars in. A low, fast pass over a displaced sea at totality.
const water = `
const float PI=3.14159265;
float time, totality;
vec3 sun, moon;
vec3 peach=vec3(1.,.43,.19);
vec3 rose=vec3(1.,.086,.25);
mat2 turn(float a){vec2 q=vec2(cos(a),sin(a));return mat2(q.x,q.y,-q.y,q.x);}
float n(vec2 p){
 vec2 b=floor(p), f=fract(p);
 return textureLod(noiseTex,(b+f*f*(3.-2.*f)+.5)/256.,0.).x;
}
float fb(vec2 p){
 float g=0., w=.55;
 for(int i=0;i<6;i++){g+=n(p)*w; p=mat2(1.62,1.21,-1.21,1.62)*p+3.8;w*=.5;}
 return g;
}
float surf(vec2 p, int detail) {
 p*=vec2(.64,.88);
 float a=.27,h=0.;
 float drift=t*.83;
 for (int i=0; i<8;i++) {
   if(i>=detail) break;
   vec2 q=p+vec2(drift*.41,drift);
   float v=n(q*.72);
   vec2 z=abs(sin(q+v*3.2));
   vec2 y=abs(cos(p-vec2(drift,-drift*.52)+v*2.));
   vec2 crest=1.-mix(z,1.-sqrt(1.-z*z+.00001),z);
   float swell=1.-pow(clamp(1.-crest.x*crest.y,0.,1.),.66);
   h+=a*(swell+ .32*y.x*y.y +.55*v-.63);
   p=mat2(1.87,1.28,-1.28,1.87)*p;
   a*=.435; drift*=1.37;
 }
 return h;
}
vec3 sky(vec3 r, bool rich) {
 float y=max(0.,r.y);
 float ds=length(r-sun), dm=length(r-moon), a=atan(r.y-sun.y,r.x-sun.x);
 float corona=n(vec2(8.,a*105.)+ds*vec2(.42,14.))* .52+n(vec2(ds*6.+time*.2,a*17.));
 float haze=exp(-y*5.);
 vec3 col=mix(vec3(.018,.017,.053),vec3(.315,.082,.18),haze);
 col+=vec3(.29,.095,.11)*exp(-10.*y);
 float horizon=exp(-y*24.);
 col+=vec3(.23,.105,.044)*horizon;
 col+=peach*(.089/(.028+ds*ds))*.42;
 col+=rose*pow(max(0.,1.-ds),3.)*.36;
 vec2 s=r.xy*vec2(1.,1.12)/(abs(r.z)+.35);
 float st=textureLod(noiseTex,s*3.1,0.).y;
 col+=pow(st,58.)*smoothstep(.08,.46,y)*1.8;
 float rad=.116;
 float pen=1.-smoothstep(rad-.001,rad+.001,dm);
 float edge=abs(ds-rad);
 float k=smoothstep(.03,.98,totality);
 float rays=.7+corona*.34;
 col=mix(col,vec3(.026,.011,.032)+rose*.082*pow(dm/rad,4.),pen);
 float blaze=exp(-edge*30.)*(.57+.43*cos(a-time*.65));
 col+=peach*(rays*exp(-edge*17.)*.53+blaze*.5)*(1.-pen*.82);
 col+=vec3(1.,.84,.6)*exp(-edge*360.)*1.92*(1.-pen*.75);
 col+=vec3(2.5,1.82,1.03)*(1.-smoothstep(rad,rad+.002,ds))*(1.-pen);
 col+=peach*exp(-abs(dm-rad)*180.)*k*.53;
 float spark=distance((r-sun).xy,vec2(.113,.021));
 col+=vec3(1.,.74,.46)*.003/(.0018+spark*spark*14.)*k;
 if(rich){
   vec2 cloud=r.xz/(y+.042)*vec2(1.,.62);
   cloud.x+=time*.15;
   float layer=fb(cloud*1.33+6.);
   float occ=smoothstep(.45,.79,layer)*smoothstep(.015,.06,y)*(1.-smoothstep(.065,.38,y)*.72);
   float light=fb(cloud*1.33+6.+vec2(.02,.11));
   vec3 cc=mix(vec3(.105,.04,.123),vec3(.47,.135,.19),exp(-y*6.));
   cc+=peach*(smoothstep(.0,.165,layer-light)*.38+.08)*(.74/(.26+ds*ds));
   cc+=rose*.13*exp(-y*6.);
   col=mix(col,cc,occ*.95);
   col+=peach*exp(-72.*abs(r.y-sun.y-.016))*.23*k/(.6+abs(r.x-sun.x));
 }
 return col;
}
// Tapering basalt sea stacks cut the horizon at three distances.
vec3 coast(vec3 col,vec3 r,vec3 ro) {
 for(int i=0;i<3;i++){
   float f=float(i);
   float x=r.x/(abs(r.z)+.12);
   float q=x*(5.+f)+ro.x*.024+ro.z*x*(.008+.009*f)+12.3*f;
   float h=fb(vec2(q*2.2,3.1))* .32 + n(vec2(q*.62,5.1))*.18-.13;
   h*=smoothstep(.068+.097*f,.64,abs(x-sun.x))*(1.22-.21*f);
   float hm=max(0.,h)*(abs(r.z)+.1);
   float m=smoothstep(-.001,.001,hm-r.y);
   vec3 c=vec3(.045,.029,.086)+vec3(.38,.087,.109)*(1.-f*.391);
   c+=peach*.15*exp(-r.y*24.)+peach*.018/(.033+abs(r.x-sun.x));
   col=mix(col,c,m);
 }
 return col;
}
vec3 scene(vec2 p){
 time=t-75.; totality=smoothstep(1.,10.2,time);
 float fly=smoothstep(11.,15.,time);
 float clock=time*.35;
 vec3 ro=vec3(sin(clock)*2.+mouse.x*1.8,1.17+.32*sin(time*1.12)+.56*pow(sin(clock),2.)+fly*6.,time*5.3+2.*boost);
 sun=normalize(vec3(.18-.013*time,.22+.012*sin(clock)+.025*fly,1.));
 moon=normalize(sun+vec3(-.36,.039,-.001)*(1.-totality)+vec3(-.002,.0003,0.));
 float roll=.027*cos(time*.58)+.037*mouse.x+.23*fly;
 p=turn(roll)*p;
 float focal=.92+.14*cos(clock)+.56*fly-.14*boost;
 vec3 rd=normalize(vec3(p,focal));
 rd.yz=turn(-(.047+.027*cos(clock)+fly*.177-.075*mouse.y))*rd.yz;
 rd.xz=turn(-.07*cos(time*.33)-.11*mouse.x+.025)*rd.xz;
 vec3 col;
 if(rd.y>=-.001){
    col=sky(rd,true);
    if(rd.y<.31) col=coast(col,rd,ro);
 }else{
    float inv=1./-rd.y;
    float d=inv*ro.y;
    vec3 hit;
    for(int i=0;i<5;i++){
       hit=ro+d*rd;
       float h=surf(hit.xz,4);
       d=mix(d,(ro.y-h)*inv,.72);
    }
    hit=ro+d*rd;
    float ep=.002+.00063*d;
    int detail=d>80.?4:d>29.?6:8;
    float c=surf(hit.xz,detail);
    vec2 g=vec2(c-surf(hit.xz+vec2(ep,0.),detail),c-surf(hit.xz+vec2(0.,ep),detail))/ep;
    vec3 normal=normalize(vec3(g.x,1.6+d*.021,g.y));
    vec3 rr=reflect(rd,normal);
    rr.y=abs(rr.y);
    float fr=pow(1.-max(0.,dot(-rd,normal)),3.4);
    vec3 refl=sky(rr,false);
    float light=pow(max(dot(rr,sun),0.),230.);
    vec3 deep=vec3(.008,.014,.05)+vec3(.058,.036,.075)*(.5+c);
    col=mix(deep,refl,.115+.66*fr);
    col+=vec3(1.,.55,.22)*light*(.75+fr);
    col+=vec3(.078,.14,.15)*smoothstep(.17,.40,c)*max(0.,normal.z);
    col=mix(col,vec3(.48,.13,.17)+.43*peach*exp(-abs(rd.x-sun.x)*4.),smoothstep(60.,590.,d)*.72);
 }
 float dist=length(sun-rd);
 col+=peach*.13*exp(-dist*3.)+rose*.029*exp(-abs(rd.y)*18.);
 col*=1.-.25*totality+.1*boost;
 return mix(col,vec3(2.,1.54,1.29),exp(-time*3.)+smoothstep(14.64,15.,time));
}`
