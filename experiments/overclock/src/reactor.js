// 60–75 s. A curving, expanding bore. World units are metres. Each 20 m
// stator carries a counter-rotating set of shoes, suspended in the open hall.
const reactor = `
const vec3 sodium = vec3(1., .231, .054);
const vec3 ruby   = vec3(1., .044, .266);
const vec3 ice    = vec3(.15, .91, .88);

vec2 axisAt(float z) {
  return (1.-smoothstep(348., 452., z)) *
    (vec2(8., 7.) * sin(z*vec2(.038,.032)+vec2(-.5,1.)) +
     vec2(2.7, 2.4) * sin(z*vec2(.074,.062)+vec2(1.,.5)));
}

float chamber(float z) {
  return smoothstep(175.,229.,z) * (1.-smoothstep(312.,371.,z));
}

// Fold the tube onto half of a single octagon face. X measures the
// distance from the middle of the panel, Y the distance to its plane.
vec2 octant(vec2 p) {
  vec2 a = abs(p);
  a = vec2(min(a.x,a.y), max(a.x,a.y));
  vec2 b = vec2(a.y-a.x, a.y+a.x)*.70710678;
  return a.y > b.y ? a : b;
}

vec2 rotor(vec2 p, float bay) {
  float a = (mod(bay,2.)-.5)*(.85*(t-60.)+bay*.39);
  vec2 cs = vec2(cos(a), sin(a));
  return octant(vec2(dot(p,cs), dot(p,vec2(-cs.y,cs.x))));
}

float bevel(float a, float b, float radius) {
  return max(max(a,b), (a+b+radius)*.70710678);
}

void nearer(inout vec2 h, float d, float id) {
  if(d < h.x) h = vec2(d,id);
}

vec2 bore(vec3 pt) {
  vec2 q = pt.xy - axisAt(pt.z);
  vec2 a = octant(q);
  float bay = floor(pt.z*.05+.5), z = abs(pt.z-bay*20.);
  float g = chamber(pt.z), w = 1.+g;
  float shell = 9.*w, rib = 6.33+5.2*g;

  vec2 h = vec2(shell-a.y, 0.);
  // Paired armoured slabs; a luminous feeder runs in the channel between.
  float plate = bevel(abs(a.x-1.1*w)-.90*w, shell-.82-a.y, .14);
  nearer(h, bevel(plate, abs(z-5.3)-4.4, .23), 1.);
  // Load-bearing arch and ceramic clamps.
  nearer(h, bevel(rib-a.y, z-1.21, .47), 2.);
  nearer(h, bevel(max(a.x-.83*w,rib+.58-a.y), z-2.24, .29), 2.);
  nearer(h, bevel(max(.8*w-a.x,shell-1.35-a.y), abs(z-7.8)-.22, .14), 2.);
  // Polished parallel conductors.
  nearer(h, length(a-vec2(2.39*w, shell-1.64))-.305, 3.);
  nearer(h, length(a-vec2(2.9*w, shell-1.4))-.124, 3.);

  vec2 r = rotor(q,bay);
  float pole = 5.13+.52*g;
  // Slotted rotor pads and their radial supports. Leave a real air gap
  // between the inner races and the stators where the bore opens up.
  float shoe = bevel(r.x-1.32, abs(r.y-pole-.49)-.49, .21);
  nearer(h, bevel(shoe, z-.73, .19), 4.);
  nearer(h, bevel(max(r.x-.34,abs(r.y-pole-1.26-1.6*g)-.65-1.6*g),z-.41,.14), 5.);
  nearer(h, bevel(abs(r.y-pole-1.02)-.14,z-.42,.06), 5.);
  if(g>.03) {
    float hoop = length(q)-8.1;
    nearer(h, bevel(abs(hoop)-.21, z-.92, .12) + max(0.,.48-g)*8., 6.);
  }
  return h;
}

vec3 normalAt(vec3 p, float e) {
  vec2 k=vec2(1.,-1.);
  return normalize(k.xyy*bore(p+e*k.xyy).x + k.yyx*bore(p+e*k.yyx).x
                 + k.yxy*bore(p+e*k.yxy).x + k.xxx*bore(p+e*k.xxx).x);
}

float cut(float d, float size, float aa) {
  return 1.-smoothstep(size-aa,size+aa,abs(d));
}

// Approximate a second bounce by intersecting the reflection with the
// light cage. Its width broadens on sandblasted sections of the plating.
vec3 bounce(vec3 p, vec3 v, float w, float blur) {
  float b=dot(p.xy,v.xy), a=dot(v.xy,v.xy)+.0001;
  float d=(sqrt(max(0.,b*b+a*(84.*w*w-dot(p.xy,p.xy))))-b)/a;
  vec3 r=p+v*d;
  vec2 uv=octant(r.xy);
  float x=uv.x/w;
  float z=abs(mod(r.z+10.,20.)-10.);
  float l=.075+blur*min(d,18.);
  float neon=1./(1.+x*x/(l*l));
  float band=1./(1.+z*z/(l*l*8.));
  float white=cut(x-2.7,.13+l,l)*cut(z-5.,2.5,l);
  return (.22*white*vec3(.75,.82,1.) + .75*neon*ruby + .88*band*sodium)
       / (1.+3.*l);
}

vec3 metal(vec3 pt, vec3 v, float id, float dist, float beat, float flare) {
  vec3 q=pt-vec3(axisAt(pt.z),0.);
  float g=chamber(q.z), w=1.+g;
  float bay=floor(q.z*.05+.5);
  float dz=q.z-bay*20., z=abs(dz);
  vec2 a=octant(q.xy), r=rotor(q.xy,bay);
  float x=a.x/w;
  float aa=clamp(dist/res.y*.66,.003,.12);
  vec3 n=normalAt(pt, .002+aa*.3);
  float ao=clamp(.23+1.25*bore(pt+n*.72).x,.18,1.);

  // Staggered machine panels, rebates, perforations and brushed grain.
  vec2 u=id>=4.?r:a;
  vec2 st=vec2(u.x, abs(n.z)>.76 ? u.y : q.z);
  if(id==3.) st.x=u.x+u.y;
  vec2 tile=st*vec2(1.11,.58);
  tile.y+=.5*mod(floor(tile.x),2.);
  vec4 rnd=textureLod(noiseTex,(floor(tile)+.5)/256.,0.);
  vec3 grain=textureLod(noiseTex,st*vec2(.09,.021),0.).rgb;
  vec2 f=abs(fract(tile)-.5);
  float edge=min(.5-f.x,.5-f.y);
  float plate=smoothstep(.008,.018+aa,edge);
  float lip=cut(edge-.034,.008,aa)*plate;
  float vent=cut(f.x,.3,aa)*cut(f.y,.31,aa)*step(.74,rnd.y);
  float slots=vent*cut(fract(st.y*6.)-.5,.27,.03+4.*aa);
  float stud=cut(length(f-vec2(.39,.41)),.032,aa);
  float fine=1.-smoothstep(.025,.095,aa);
  float graininess=mix(.5, grain.x, fine);
  float base=(.42+.58*rnd.x)*(.76+.5*graininess);
  base*=mix(1., .2+.8*plate+lip*1.4-.6*slots-.61*stud, fine);
  if(id==3.) base=.91;
  if(id==4.) base*=.65;
  if(id==0.) base*=.48;
  base=max(.036,base);

  vec3 refl=reflect(v,n);
  float fres=pow(1.-clamp(dot(-v,n),0.,1.),3.);
  float side=.5+.5*sin(atan(q.y,q.x)*4.+.48);
  float cycle=.5+.5*cos(bay*1.75+floor((t-60.)/1.875)*.8);
  vec3 strip=mix(ruby,sodium,smoothstep(.2,.8,side));
  vec3 key=mix(ruby,sodium,clamp(.09+.21*cycle+g*.7,0.,1.));
  vec3 cold=mix(vec3(.42,.47,.8),ice,g*.72);
  float approach=exp(-.38*z);
  float line=exp(-1.45*x);
  // Specular strip lights and moving pools of reflected light.
  vec3 lamp=normalize(vec3(-q.xy, -6.-dz));
  vec3 back=normalize(vec3(-q.xy, 9.-dz));
  float l=max(0.,dot(n,lamp)), b=max(0.,dot(n,back));
  float s=max(0.,dot(refl,lamp)), h=max(0.,dot(refl,back));
  float rough=id==3.?.002:.009+.019*graininess;
  vec3 light=vec3(.009,.009,.019)+cold*(.023+.058*l)+.055*key*b;
  light+=.29*strip*line*(.33+.67*l)+key*(.32+.11*beat)*approach*(.24+.76*l);
  light+=cold*(.1*pow(s,10.)+.63*pow(s,85.));
  light+=key*(.33*pow(h,14.)+1.03*pow(h,111.));
  light+=(.14+.74*fres+(id==3.?.74:0.))*bounce(q,refl,w,rough);
  light+=flare*(.2*b+1.6*pow(h,6.))*vec3(1.,.72,.53);
  vec3 color=light*base*ao;

  // Self-lit details sit in the actual slots of the mechanism.
  vec3 white=vec3(1.,.82,.77);
  if(id==0.) {
    color+=strip*(1.8+.45*beat)*cut(x,.152,aa);
    color+=.8*white*cut(x, .046, aa);
    color+=.15*strip*cut(x-2.71,.17,aa);
  } else if(id==1.) {
    float pad=cut(x-.48,.096,aa)*cut(z-4.75,1.58,aa);
    color+=mix(white,ice,g)*pad*(.55+.3*beat);
    color+=strip*cut(x-1.89,.038,aa)*cut(z-5.2,3.4,aa)*1.5;
    color+=ice*step(.7,rnd.b)*cut(f.x-.24,.09,aa)*cut(f.y-.28,.03,aa);
  } else if(id==2.) {
    color+=key*cut(z,.18,aa)*1.12;
    color+=white*cut(x-.52,.13,aa)*cut(z-2.16,.12,aa)*.82;
    color+=.45*sodium*cut(z-1.2,.06,aa)*cut(a.y-7.-g*5.2,.2,aa);
  } else if(id==3.) {
    color+=.37*strip*cut(a.y-(9.*w-1.68),.045,aa);
  } else if(id==4.) {
    float y=r.y-5.13-.52*g;
    float slot=cut(y-.5,.145,aa)*cut(r.x,.92,aa);
    float rim=cut(z,.115,aa);
    color+=(slot+rim)*mix(key,white,.18)*(1.6+.52*beat);
    color+=key*.65*cut(r.x-1.08,.034,aa);
  } else if(id==5.) {
    color+=mix(key,ice,g)*cut(r.y-6.15-.52*g,.055,aa)*1.28;
  } else {
    color+=sodium*cut(z-.59,.15,aa)*1.6;
    color+=white*cut(z,.036,aa);
  }
  return color;
}

// Thin sparks of ionised dust stream outward from the flight vector.
vec3 ions(vec2 uv, float s, float drive) {
  float radius=length(uv)+1e-5;
  float a=atan(uv.y,uv.x)*39.1521;
  float seed=fract(sin(floor(a)*37.14)*1748.34);
  float age=fract(s*(.51+.38*seed)+seed*64.);
  float pos=.045+age*age*age*(.43+.77*seed);
  float along=1.-smoothstep(.0,.007+drive*pos*.13,abs(radius-pos));
  float d=abs(fract(a)-.5)*radius;
  float thin=1.-smoothstep(.0,44./res.y,d);
  return mix(ruby,vec3(1.,.8,.6),seed)*along*thin*age*age*drive;
}

vec3 scene(vec2 p) {
  float s=t-60.;
  float bars=s/1.875;
  float beat=.74*strike+.51*energy.x;
  float z=16.*s+(4./3.)*s*s;
  float g=chamber(z);
  float drive=.28+.72*smoothstep(1.,14.,s)+.6*boost;
  float straighten=1.-smoothstep(11.5,13.9,s);
  float roll=.36*sin(.76*s)-.23*cos(1.46*s)
    + 3.14159265*smoothstep(2.7,5.85,s)
    + 3.14159265*smoothstep(7.55,11.53,s);
  roll+=.19*mouse.x;
  vec2 up=vec2(sin(roll),cos(roll)), right=vec2(up.y,-up.x);
  vec2 steer=right*mouse.x-up*mouse.y;
  vec2 lean=vec2(2.26*sin(.98*s),1.81*cos(.88*s+.84));
  lean*=.67+.47*smoothstep(1.,5.,s);
  vec2 eye=straighten*(lean+1.21*steer);
  eye*=min(1.,4.04/max(.01,length(eye)));
  vec3 ro=vec3(axisAt(z)+eye,z);
  vec3 target=vec3(axisAt(z+15.)+eye*.48+steer*1.23*straighten,z+15.);
  vec3 fw=normalize(target-ro);
  vec3 rt=normalize(cross(vec3(up,0.),fw));
  vec3 ud=cross(fw,rt);
  float lens=.723-.096*drive-.04*g-.013*beat-.065*boost;
  vec3 v=normalize(fw*lens+rt*p.x+ud*p.y);
  vec2 vp=vec2(dot(rt,vec3(0.,0.,1.)),dot(ud,vec3(0.,0.,1.)))*lens/fw.z;

  float d=0.;
  vec2 hit=vec2(1.,0.);
  float eps=.001;
  float end=538.;
  for(int i=0;i<76;i++) {
    vec3 q=ro+v*d;
    if(d>135. || q.z>end) break;
    hit=bore(q);
    eps=.0016+.49*d/res.y;
    if(hit.x<eps) break;
    d+=hit.x*.73;
  }
  float flare=smoothstep(11.7,14.86,s);
  vec3 haze=mix(vec3(.18,.034,.113),vec3(.265,.072,.044),g);
  haze+=vec3(1.,.72,.49)*flare*flare;
  vec3 color=haze;
  if(hit.x<eps && d<135. && ro.z+d*v.z<=end) {
    color=metal(ro+v*d,v,hit.y,d,beat,flare);
    float mist=1.-exp(-d*(.009+.002*g)-.00021*d*d);
    color=mix(color,haze,mist);
  } else if(ro.z+d*v.z>end) {
    color=vec3(2.4,2.01,1.9);
  }
  color+=ions(p-vp,s,drive)*(.84+.64*energy.z);
  float radius=length(p-vp);
  float corona=.04+.045*flare+.44*pow(flare,7.);
  color+=vec3(1.,.65,.41)*flare*flare*1.7/(1.+radius*radius/(corona*corona));
  color+=vec3(1.,.92,.86)*smoothstep(14.57,14.95,s);
  return sqrt(max(color,vec3(0.)));
}
`;
