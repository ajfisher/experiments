// The last chord releases the tunnel into a cloud. At the five chimes
// the field coalesces into the ten-by-seven-pixel grin on the case.
const homeGL=`
float ease(float a,float b,float x){return smoothstep(a,b,x);}
mat2 spin(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
const float impactTime=116.25;
float magnify(float u){return 1.+3.15*(1.-ease(6.46,9.12,u));}
vec2 look(float u){return mouse*vec2(.087,-.06)*(1.-ease(5.,7.5,u));}
vec2 screenScale(float u){
 return vec2(1.-.985*ease(10.12,10.3125,u),1.-.974*ease(9.973,10.135,u));
}
`;
const afterglow=homeGL+`
float hashNoise(vec2 p){
 vec2 f=fract(p);
 return textureLod(noiseTex,(floor(p)+f*f*(3.-2.*f)+.5)/256.,0.).g;
}
float filament(vec2 p){
 float c=0.,g=.52;
 for(int i=0;i<6;i++){
  c+=hashNoise(p)*g;
  p=mat2(1.65,1.33,-1.33,1.65)*p+vec2(3.1,2.4);
  g*=.51;
 }
 return c;
}
float box(vec2 q,vec2 sz){vec2 v=abs(q)-sz;return max(v.x,v.y);}
vec3 grin(vec2 p,float u){
 float wink=ease(9.32,9.375,u)*(1.-ease(9.49,9.59,u));
 vec2 z=screenScale(u);
 vec2 a=(p-look(u))*270./magnify(u)/z;
 float eye=box(vec2(abs(a.x)-9.,a.y-5.),vec2(2.45,4.45-3.45*wink*step(0.,a.x)));
 float mouth=min(box(vec2(abs(a.x)-13.,a.y+5.),vec2(2.)),box(a+vec2(0.,9.),vec2(11.,2.)));
 float d=min(eye,mouth);
 float op=1.-smoothstep(-.12,.14,d);
 float dim=1.-ease(9.99,10.1,u);
 float bright=dim*(.95*op+.17*exp(-abs(d)*.74));
 vec3 col=mix(vec3(1.,.32,.63),vec3(1.,.985,.94),ease(7.25,8.85,u))*bright;
 float scan=abs(p.y)*res.y;
 float lin=(1.-ease(0.,.064*z.x,abs(p.x)))*exp(-scan*.82);
 col+=vec3(1.32,.86,1.16)*lin*ease(9.97,10.11,u);
 float dotLum=exp(-length(p)*279.)*ease(10.1,10.31,u)*(1.-ease(10.39,10.98,u));
 col+=vec3(2.12,1.1,1.48)*dotLum;
 return col;
}
vec3 scene(vec2 p){
 float u=t-impactTime;
 vec2 q=p-look(u);
 float r=length(q);
 float a=atan(q.y,q.x);
 float rad=.045+.68*(1.-exp(-u*1.41))+.135*u;
 float fall=exp(-u*.56);
 vec3 hot=vec3(1.,.185,.27),ice=vec3(.18,.57,.96);
 vec3 col=vec3(.013,.006,.032);
 if(u<7.47){
   vec2 b=spin(-.28)*q;
   b.y*=1.54;
   float d=length(b);
   float field=0.;
   vec3 vapour=vec3(0.);
   // Filaments wind up in depth, with an expanding spherical blast front.
   for(int i=0;i<4;i++){
     float fi=float(i);
     vec2 cell=spin(1.85*d-u*.21+fi*.117)*b;
     cell*=4.37/(.32+.69*rad+.14*fi);
     vec2 warp=vec2(filament(cell+fi*22.19),filament(cell+5.74-fi*.57));
     float gas=filament(cell*1.75+warp*3.45+vec2(21.,7.34*fi));
     float dust=abs(gas-.52);
     vec3 tint=mix(hot,ice,ease(.22,.73,warp.y));
     float arc=abs(d-rad*(.46+.62*(warp.x-.22))+.021*fi);
     float w=exp(-arc*5.7);
     vapour+=tint*w*(.18+1.17*pow(gas,3.)+.22*exp(-dust*47.))*(.46+.54*fall);
     field+=w*warp.x;
   }
   col+=vapour;
   col+=vec3(1.,.46,.16)*field*field*.069*fall;
   float front=abs(r-rad+.015*sin(11.*a)+.006*cos(31.*a-u*4.));
   col+=vec3(1.,.48,.26)*fall*(.57*exp(-front*68.)+.34*exp(-front*11.));
   // Diffraction streak and the hot central afterimage.
   col+=vec3(1.,.53,.4)*(.014+.042*fall)*exp(-u*.95)/(.012+r*r*5.);
   col+=vec3(1.,.4,.57)*exp(-abs(q.y)*210.-abs(q.x)*2.-u*1.18);
   col+=vec3(1.66,1.47,1.35)*exp(-u*5.4);
 }
 col*=1.-ease(3.68,7.45,u);
 col+=vec3(.031,.027,.04)*(1.-ease(9.4,10.56,u));
 col+=grin(p,u)*ease(6.96,7.52,u);
 return col*(1.-ease(10.89,11.16,u));
}`;

// Every point has both a 3D orbit and an address in the original bitmap.
// No feedback buffers, so a seek and a continuous performance match.
const motesVS=homeGL+`
out vec3 ink;
out float shape;
float random(uint n){
 n^=n>>16;n*=0x7feb352du;n^=n>>15;n*=0x846ca68bu;n^=n>>16;
 return float(n>>8)/16777216.;
}
void main(){
 uint i=uint(gl_VertexID)*7u;
 float x=random(i+1u),y=random(i+2u),z=random(i+3u),v=random(i+4u),w=random(i+5u),f=random(i+6u);
 float u=t-impactTime;
 // The brightest motes leave a curved afterimage across the five chimes.
 float index=float(gl_InstanceID);
 float trail=ease(3.4,4.4,u)*(1.-ease(6.44,7.42,u));
 if(index>0. && (w<.64 || trail==0.)){
   gl_Position=vec4(2.,2.,0.,1.);gl_PointSize=1.;ink=vec3(0.);shape=0.;return;
 }
 float now=u;
 u-=index*.019*trail;
 float age=max(0.,u+.12*v);
 float twinkle=.67+.33*cos(11.*u+v*137.);
 float radial=(.07+.89*pow(x,.68))*(1.-exp(-age*(1.94-.85*w)));
 float a=floor(y*9.)*.69813+radial*2.98+2.5*exp(-age*1.2)-age*.21;
 a+=(z-.5)*(.23+1.23*y)+1.2*exp(-age*.94)*w;
 float e=sin(2.1*a+4.*radial);
 vec3 r=vec3(cos(a),sin(a),.7*(v-.5)+.16*e)*radial;
 r.yz=spin(.89+.11*sin(u*.61)+mouse.y*.31)*r.yz;
 r.xz=spin(.12*cos(u*.44)+mouse.x*.4)*r.xz;
 r.xy=spin(.3+.075*u)*r.xy;
 float depth=1.19-r.z;
 vec2 p=r.xy/depth*(1.+.17*u+.22*boost)+look(u);
 float side=step(.5,f)*2.-1.;
 vec2 target;
 if(y<.427)target=vec2(side*(9.+5.*(x-.5)),5.+9.*(z-.5));
 else if(y<.58)target=vec2(side*(13.+4.*(x-.5)),-5.+4.*(z-.5));
 else target=vec2(22.*(x-.5),-9.+4.*(z-.5));
 target*=magnify(u)/270.;
 target+=look(u);
 float gather=ease(3.66+.85*w,5.99+1.47*v,u);
 float answers=mod(max(0.,u-3.75),.9375);
 float chime=exp(-answers*6.)*ease(3.7,3.76,u);
 vec2 delta=p-target;
 p=target+spin((.65+.77*f)*sin(3.14159*gather))*delta*(1.-gather);
 p+=.026*vec2(sin(5.*u+z*31.),cos(5.*u+v*71.))*gather*(1.-gather);
 gl_Position=vec4(p*vec2(1.125,2.),0.,1.);
 float spark=pow(w,17.);
 float luminance=(.30+.64*twinkle)*(.26+.27*y+1.1*spark);
 vec3 color=mix(vec3(1.,.18,.32),vec3(1.,.71,.36),x);
 color=mix(color,vec3(.36,.63,1.),ease(.32,.76,v));
 color=mix(color,vec3(1.,.34,.58),gather);
 float thin=1.-ease(6.78,7.54,now);
 float fade=ease(-.04,.28,u)*thin;
 float size=mix((1.37+v*1.45+spark*3.5)/depth,3.58+spark*1.48,gather);
 size+=.53*chime;
 gl_PointSize=clamp(size*res.y/900.,1.,14.);
 float opacity=index==0.?1.:.41*exp(-index*.46)*trail;
 ink=color*luminance*fade*mix(1.09,.96,gather)*opacity*(1.+.32*chime);
 shape=spark;
}`;
const motesFS=`
in vec3 ink;
in float shape;
out vec4 outColor;
void main(){
 vec2 p=gl_PointCoord-.5;
 float d=dot(p,p);
 float amp=exp(-d*20.)+shape*.34*exp(-d*4.);
 outColor=vec4(.44*ink*amp,1.);
}`;
