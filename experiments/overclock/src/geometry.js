// An Amiga horizon extruded into real triangles. The same 20 faces come
// back in silhouette as debris above the disc, two movements later.
const sunset = `
vec3 scene(vec2 p){
 float tm=t-45.;
 float beat=exp(-fract(tm*128./60.)*5.);
 vec2 q=p-vec2(0.,.072);
 float shift=smoothstep(0.,3.5,tm);
 q.x-=.21*sin(tm*.55)*shift;
 q.y-=.126*shift;
 float radius=.231-.025*shift+.007*beat;
 float r=length(q);
 vec3 violet=vec3(.057,.026,.17), coral=vec3(1.,.21,.38);
 vec3 col=mix(violet,vec3(.82,.082,.422),exp(-4.6*abs(p.y-.056)));
 col+=vec3(.8,.204,.05)*exp(-4.7*r);
 col+=vec3(.58,.177,.055)*exp(-15.*abs(r-radius));
 vec2 cell=vec2(p.x+sin(tm*.31)*.16,p.y)*117.;
 vec4 k=texture(noiseTex,(floor(cell)+.5)/256.);
 col+=step(.941,k.x)*smoothstep(.07,.27,p.y)*exp(-85.*pow(length(fract(cell)-.5),2.))*(.6+.44*sin(3.*tm+k.y*80.));
 if(r<radius&&fract(32.*q.y-.38*tm)>clamp(.17-q.y*2.4,0.,.9)){
   col=mix(coral,vec3(1.35,1.12,.46),smoothstep(-radius,radius,q.y));
 }
 return col;
}`;

const meshVS = `
in vec3 vertex;
in vec3 face;
out vec3 pos;
out vec3 bary;
flat out float object;
uniform int mode;
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float hash(float n){return fract(sin(mod(n,329.3)*12.365)*5621.24);}
float elev(vec2 a){
 float m=smoothstep(2.,10.,abs(a.x-1.9*sin(.26*a.y)));
 return m*(2.4*sin(a.y*.19+a.x*.35)+4.25*hash(a.x*22.+a.y*14.)+2.9);
}
void main(){
 float u=t-45.;
 float kick=strike+.36*energy.x;
 int index=gl_VertexID%3;
 bary=vec3(index==0,index==1,index==2);
 vec3 p;
 float cam=.77-.083*boost;
 float roll=.1*sin(u*1.12)+mouse.x*.095;
 if(mode==0){
   int i=gl_VertexID/6;
   vec2 c=vec2(i%48-24,i/48);
   int j=gl_VertexID%6;
   if(j==1||j==3||j==4)c.x+=1.;
   if(j==2||j==4||j==5)c.y+=1.;
   float speed=u*(6.+u*.23)+boost;
   vec2 world=(c+vec2(0.,floor(speed)))*1.25;
   float z=(c.y-fract(speed))*1.25;
   float y=elev(world);
   y+=(.062+.19*max(0.,sin(u*2.2)))*sin(world.x*1.54+world.y*.62-u*4.);
   p=vec3(world.x-1.67*sin(u*1.2)-mouse.x*1.53,y-1.4-.5*sin(u*1.87)+.48*mouse.y,z);
   object=0.;
 }else if(mode==1){
   float id=float(gl_InstanceID);
   float rise=smoothstep(.44,2.66,u);
   float scatter=smoothstep(4.,6.,u)*(1.-smoothstep(9.4,11.,u));
   float end=smoothstep(12.25,14.85,u);
   float size=1.+kick*.107+.24*boost;
   float a=u*1.43+id*6.283185/12.;
   vec3 center=vec3(sin(u*.98)*.83+mouse.x*1.73,.26*sin(u*2.4)-.061-mouse.y*.7,4.72+.58*sin(u*1.5));
   center.y-=(1.-rise)*4.3;center.z-=end*5.54;
   vec3 off=vec3(0.);
   if(id>0.){
     float orbit=2.26+sin(u*1.77)*.58+kick*.23;
     off=vec3(sin(a),sin(2.*a+u*.25)*.43,cos(a))*orbit;
     off.xy=rot(.44*sin(u*1.4))*off.xy;
     off*=smoothstep(2.2,3.8,u)+end*1.35;
     size*=.194+.07*sin(6.*u+id);
   }
   vec3 point=vertex;
   if(id<.5){
     float pulse=scatter*(.77+.24*sin(2.*u)+kick*.21);
     point*=1.-pulse*.37;
     point+=face*pulse*.93;
   }
   point.yz=rot(u*.88+id)*point.yz;
   point.xy=rot(sin(u*1.5)+a*.4)*point.xy;
   point.xz=rot(u*1.72+.26*kick)*point.xz;
   p=point*size+center+off;
   object=id+1.;
 }else{
   float tm=t-90.;
   float id=float(gl_InstanceID)+1.;
   float alpha=hash(id)*6.28;
   float z=mod(hash(id+3.)*39.-tm*4.88-tm*tm*.25,39.);
   float rad=1.1+pow(hash(id*1.7),2.)*11.;
   float r=.013+.087*pow(hash(id*5.7),10.);
   vec3 v=vertex*(.75+.36*hash(dot(vertex,vec3(1.,5.,17.))+id));
   v.y*=.56;
   v.xz=rot(alpha+tm*1.7)*v.xz;v.xy=rot(alpha)*v.xy;
   vec3 loc=vec3(cos(alpha)*rad,sin(alpha)*rad*.63,z);
   loc.xy=rot(.33-.49*sin(tm*.42)+tm*.24+mouse.x*.4)*loc.xy;
   loc.x+=.16*sin(.56*tm);
   p=v*r+loc;
   cam=.92;roll=0.;object=100.;
 }
 if(mode!=2){
  p.xy=rot(roll)*p.xy;
  p.y+=p.z*.092;
 }
 pos=p;
 gl_Position=vec4(p.xy*vec2(1.125,2.)*cam,p.z*1.001-.2,p.z);
}`;
const meshFS = `
in vec3 pos;
in vec3 bary;
flat in float object;
uniform int mode;
out vec4 outColor;
void main(){
 vec3 normal=normalize(cross(dFdx(pos),dFdy(pos)));
 vec3 v=normalize(pos);
 vec3 ref=reflect(v,normal);
 vec3 fwidths=fwidth(bary);
 float edges=min(bary.x/fwidths.x,min(bary.y/fwidths.y,bary.z/fwidths.z));
 float line=1.-smoothstep(.23,1.35,edges);
 float tm=t-45.;
 float beat=exp(-fract(tm*128./60.)*7.);
 vec3 rose=vec3(1.,.16,.55),cyan=vec3(.34,1.,.84),lilac=vec3(.33,.22,1.);
 vec3 col;
 if(mode==0){
   float lit=max(0.,dot(normal,normalize(vec3(.34,.47,-.82))));
   vec3 dark=vec3(.042,.017,.14);
   float h=smoothstep(-.82,3.5,pos.y);
   col=mix(dark,vec3(.43,.042,.25),h)*(.35+.91*lit);
   float neon=max(0.,1.-abs(.5-fract(pos.z/16.+tm*.8))*14.);
   vec3 lines=mix(lilac,rose,smoothstep(-1.4,2.,pos.y));
   col+=lines*line*(.63+.57*neon+.22*beat+.24*energy.z);
   col+=rose*pow(max(0.,ref.z),62.)*.57;
   col=mix(col,vec3(.85,.17,.414),smoothstep(9.,48.,pos.z)*.93);
 }else if(mode==1){
   float a=ref.y+.31*ref.x;
   float rim=pow(1.-abs(dot(normal,v)),2.);
   col=mix(vec3(.06,.018,.14),vec3(.27,.11,.46),sin(4.*a)*.5+.5);
   col+=mix(rose,vec3(.9,.98,1.),smoothstep(-.06,.47,a))*smoothstep(-.12,.09,a)*(1.-smoothstep(.12,.42,a));
   col+=vec3(1.,.68,.43)*pow(max(0.,ref.x),9.);
   col+=lilac*pow(max(0.,-ref.x),4.);
   col+=mix(rose,cyan,step(1.1,object))*(rim+.8*line+.87*smoothstep(.25,.94,abs(a)));
   col+=vec3(1.,.87,.8)*pow(max(0.,cos(a*13.+.45*sin(tm))),29.)*.81;
   col+=vec3(.25,.06,.14)*beat;
   if(object>1.) col=col.bgr*.78;
 }else{
   vec3 l=normalize(vec3(-pos.xy,6.-pos.z));
   float lit=max(dot(normal,l),0.);
   col=vec3(.017,.008,.022)+vec3(1.,.36,.14)*lit*lit*(.84+.34*energy.x)+rose*pow(abs(ref.z),16.)*.45;
 }
 outColor=vec4(col*.44,1.);
}`;
function installIco(gl,program){
 const g=(1+Math.sqrt(5))/2;
 const points=[],verts=[],faces=[];
 for(let a of [-1,1])for(let b of [-g,g]) points.push([0,a,b],[a,b,0],[b,0,a]);
 const close=(a,b)=>Math.hypot(...a.map((x,k)=>x-b[k]))<2.01;
 for(let i=0;i<12;i++)for(let j=i+1;j<12;j++)for(let k=j+1;k<12;k++){
   const p=points[i],q=points[j],r=points[k];
   if(!close(p,q)||!close(q,r)||!close(r,p))continue;
   const mid=p.map((x,k)=>x+q[k]+r[k]);
   for(const vertex of [p,q,r]){
     verts.push(...vertex.map(x=>x/Math.hypot(1,g)));
     faces.push(...mid.map(x=>x/Math.hypot(...mid)));
   }
 }
 const vao=gl.createVertexArray();
 gl.bindVertexArray(vao);
 for(let [key,array] of [['vertex',verts],['face',faces]]){
   const i=gl.getAttribLocation(program,key);
   gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(array),gl.STATIC_DRAW);
   gl.enableVertexAttribArray(i);
   gl.vertexAttribPointer(i,3,gl.FLOAT,false,0,0);
 }
 gl.bindVertexArray(null);
 return vao;
}
